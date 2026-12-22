import { isTauri } from '@tauri-apps/api/core';
import { downloadInBrowser, type SaveResult } from './download';

const PDF_FILTER = { name: 'PDF', extensions: ['pdf'] };

export async function savePdfFile(suggestedName: string, bytes: Uint8Array): Promise<SaveResult> {
  if (!isTauri()) {
    // Blob takes only views over a plain ArrayBuffer.
    downloadInBrowser(suggestedName, new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }));
    return 'downloaded';
  }
  const { save } = await import('@tauri-apps/plugin-dialog');
  const { writeFile } = await import('@tauri-apps/plugin-fs');
  const path = await save({ defaultPath: suggestedName, filters: [PDF_FILTER] });
  if (path === null) {
    return 'cancelled';
  }
  await writeFile(path, bytes);
  return 'saved';
}
