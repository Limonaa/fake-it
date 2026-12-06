import * as vscode from 'vscode';
import { getDiscreetMode } from './config';

const STATUS_MESSAGE_TIMEOUT_MS = 3000;

/**
 * Shows a short informational message. In discreet mode it appears briefly in
 * the status bar instead of as a pop-up notification. Errors are always shown
 * as regular notifications.
 */
export function notify(message: string): void {
  if (getDiscreetMode()) {
    vscode.window.setStatusBarMessage(message, STATUS_MESSAGE_TIMEOUT_MS);
  } else {
    void vscode.window.showInformationMessage(`Fake It: ${message}`);
  }
}
