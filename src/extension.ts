import * as vscode from 'vscode';
import { execFile } from 'child_process';
import { getApiKey, setApiKey } from './auth';
import { findOpenPr, fetchRisk, RiskResult } from './riskClient';
import { KoalrStatusBar } from './statusBar';

const POLL_INTERVAL_MS = 60_000;

function getApiUrl(): string {
  const config = vscode.workspace.getConfiguration('koalr');
  return (config.get<string>('apiUrl') ?? 'https://api.koalr.com').replace(/\/+$/, '');
}

function getCurrentBranch(workspaceRoot: string): Promise<string | null> {
  return new Promise((resolve) => {
    execFile(
      'git',
      ['rev-parse', '--abbrev-ref', 'HEAD'],
      { cwd: workspaceRoot, timeout: 5000 },
      (err, stdout) => {
        if (err) {
          resolve(null);
          return;
        }
        const branch = stdout.trim();
        resolve(branch === 'HEAD' ? null : branch);
      },
    );
  });
}

function getWorkspaceRoot(): string | null {
  const folders = vscode.workspace.workspaceFolders;
  if (!folders || folders.length === 0) return null;
  return folders[0].uri.fsPath;
}

async function refreshRisk(
  context: vscode.ExtensionContext,
  statusBar: KoalrStatusBar,
): Promise<RiskResult | null> {
  const apiKey = await getApiKey(context);
  if (!apiKey) {
    statusBar.hide();
    return null;
  }

  const workspaceRoot = getWorkspaceRoot();
  if (!workspaceRoot) {
    statusBar.hide();
    return null;
  }

  const branch = await getCurrentBranch(workspaceRoot);
  if (!branch) {
    statusBar.hide();
    return null;
  }

  const apiUrl = getApiUrl();
  const pr = await findOpenPr(apiUrl, apiKey, branch);
  if (!pr) {
    statusBar.hide();
    return null;
  }

  const risk = await fetchRisk(apiUrl, apiKey, pr.id);
  if (!risk) {
    statusBar.hide();
    return null;
  }

  statusBar.show(risk);
  return risk;
}

export function activate(context: vscode.ExtensionContext): void {
  const statusBar = new KoalrStatusBar();
  context.subscriptions.push(statusBar);

  // Command: set API key
  context.subscriptions.push(
    vscode.commands.registerCommand('koalr.setApiKey', async () => {
      await setApiKey(context);
      // Immediately refresh after key is stored
      await refreshRisk(context, statusBar);
    }),
  );

  // Command: check PR risk on demand
  context.subscriptions.push(
    vscode.commands.registerCommand('koalr.checkPrRisk', async () => {
      const apiKey = await getApiKey(context);
      if (!apiKey) {
        const action = await vscode.window.showWarningMessage(
          'Koalr: No API key configured.',
          'Set API Key',
        );
        if (action === 'Set API Key') {
          await vscode.commands.executeCommand('koalr.setApiKey');
        }
        return;
      }

      const workspaceRoot = getWorkspaceRoot();
      if (!workspaceRoot) {
        vscode.window.showWarningMessage('Koalr: No workspace folder open.');
        return;
      }

      const branch = await getCurrentBranch(workspaceRoot);
      if (!branch) {
        vscode.window.showWarningMessage('Koalr: Could not determine current git branch.');
        return;
      }

      const apiUrl = getApiUrl();

      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: `Koalr: Checking risk for branch "${branch}"...`,
          cancellable: false,
        },
        async () => {
          const pr = await findOpenPr(apiUrl, apiKey, branch);
          if (!pr) {
            vscode.window.showInformationMessage(
              `Koalr: No open pull request found for branch "${branch}".`,
            );
            return;
          }

          const risk = await fetchRisk(apiUrl, apiKey, pr.id);
          if (!risk) {
            vscode.window.showWarningMessage(
              `Koalr: Could not fetch risk score for PR #${pr.number}.`,
            );
            return;
          }

          statusBar.show(risk);

          const factorLines =
            risk.topFactors.length > 0
              ? `\n\nTop risk factors:\n${risk.topFactors.map((f) => `• ${f}`).join('\n')}`
              : '';

          const message = `Koalr — PR #${pr.number}: ${risk.riskLabel} (${risk.riskScore}/100)${factorLines}`;

          if (risk.riskScore >= 75) {
            vscode.window.showErrorMessage(message);
          } else if (risk.riskScore >= 50) {
            vscode.window.showWarningMessage(message);
          } else {
            vscode.window.showInformationMessage(message);
          }
        },
      );
    }),
  );

  // Initial refresh (non-blocking)
  void refreshRisk(context, statusBar);

  // Poll every 60 seconds
  const timer = setInterval(() => {
    void refreshRisk(context, statusBar);
  }, POLL_INTERVAL_MS);

  context.subscriptions.push({
    dispose: () => clearInterval(timer),
  });

  // Refresh when the active editor changes (branch may differ per workspace folder)
  context.subscriptions.push(
    vscode.window.onDidChangeActiveTextEditor(() => {
      void refreshRisk(context, statusBar);
    }),
  );
}

export function deactivate(): void {
  // Cleanup handled via context.subscriptions
}
