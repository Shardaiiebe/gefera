import { isTauri } from '@tauri-apps/api/core';

const ANDROID_USER_AGENT = /Android/;

export function isAndroidAppFor(tauri: boolean, userAgent: string): boolean {
  return tauri && ANDROID_USER_AGENT.test(userAgent);
}

export function isAndroidApp(): boolean {
  return isAndroidAppFor(isTauri(), navigator.userAgent);
}
