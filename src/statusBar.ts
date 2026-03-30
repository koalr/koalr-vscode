import * as vscode from 'vscode';
import { RiskResult } from './riskClient';

export class KoalrStatusBar {
  private item: vscode.StatusBarItem;

  constructor() {
    this.item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
    this.item.command = 'koalr.checkPrRisk';
    this.item.tooltip = 'Click to check Koalr deployment risk';
  }

  show(risk: RiskResult): void {
    const { riskScore, riskLabel } = risk;

    if (riskScore >= 75) {
      this.item.text = `$(error) Risk: ${riskScore}`;
      this.item.backgroundColor = new vscode.ThemeColor('statusBarItem.errorBackground');
    } else if (riskScore >= 50) {
      this.item.text = `$(warning) Risk: ${riskScore}`;
      this.item.backgroundColor = new vscode.ThemeColor('statusBarItem.warningBackground');
    } else {
      this.item.text = `$(check) Risk: ${riskScore}`;
      this.item.backgroundColor = undefined;
    }

    this.item.tooltip = `Koalr deployment risk: ${riskLabel} (${riskScore})\nClick for details`;
    this.item.show();
  }

  hide(): void {
    this.item.hide();
  }

  dispose(): void {
    this.item.dispose();
  }
}
