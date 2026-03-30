import * as vscode from 'vscode';

const SECRET_KEY = 'koalr.apiKey';

export async function getApiKey(context: vscode.ExtensionContext): Promise<string | undefined> {
  return context.secrets.get(SECRET_KEY);
}

export async function setApiKey(context: vscode.ExtensionContext): Promise<void> {
  const key = await vscode.window.showInputBox({
    title: 'Koalr: Set API Key',
    prompt: 'Enter your Koalr API key',
    password: true,
    placeHolder: 'koalr_...',
    ignoreFocusOut: true,
  });

  if (key === undefined) {
    // user cancelled
    return;
  }

  if (key.trim() === '') {
    await context.secrets.delete(SECRET_KEY);
    vscode.window.showInformationMessage('Koalr: API key cleared.');
    return;
  }

  await context.secrets.store(SECRET_KEY, key.trim());
  vscode.window.showInformationMessage('Koalr: API key saved.');
}
