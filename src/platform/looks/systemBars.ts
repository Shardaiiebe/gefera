import { invoke } from '@tauri-apps/api/core';
import type { ThemeChoice } from '@/looks/looks';
import { isAndroidApp } from '@/platform/androidApp';

const SYSTEM_BARS_COMMAND = 'plugin:system-bars|set_theme';

export async function showThemeInSystemBars(theme: ThemeChoice): Promise<void> {
  if (isAndroidApp()) {
    await invoke(SYSTEM_BARS_COMMAND, { theme });
  }
}
