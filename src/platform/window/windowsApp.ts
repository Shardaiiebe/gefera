import { isTauri } from '@tauri-apps/api/core';

const TITLE_BAR_ATTRIBUTE = 'data-title-bar';
const WINDOWS_USER_AGENT = /Windows NT/;

export function isWindowsAppFor(tauri: boolean, userAgent: string): boolean {
  return tauri && WINDOWS_USER_AGENT.test(userAgent);
}

export function isWindowsApp(): boolean {
  return isWindowsAppFor(isTauri(), navigator.userAgent);
}

export function markTitleBar(): void {
  if (isWindowsApp()) {
    document.documentElement.setAttribute(TITLE_BAR_ATTRIBUTE, '');
  }
}

export function hasTitleBar(): boolean {
  return document.documentElement.hasAttribute(TITLE_BAR_ATTRIBUTE);
}

// Runs in <head> before the first paint, so it is plain ES5 and repeats the check of isWindowsAppFor.
export const TITLE_BAR_SCRIPT = `(function(){try{if(window.isTauri&&${WINDOWS_USER_AGENT.toString()}.test(navigator.userAgent)){document.documentElement.setAttribute(${JSON.stringify(TITLE_BAR_ATTRIBUTE)},"")}}catch(e){}})()`;
