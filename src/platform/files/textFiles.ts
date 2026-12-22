import { isTauri } from '@tauri-apps/api/core';
import { downloadInBrowser, type SaveResult } from './download';

const JSON_FILTER = { name: 'JSON', extensions: ['json'] };

export async function saveTextFile(suggestedName: string, text: string): Promise<SaveResult> {
  if (!isTauri()) {
    downloadInBrowser(suggestedName, new Blob([text], { type: 'application/json' }));
    return 'downloaded';
  }
  const { save } = await import('@tauri-apps/plugin-dialog');
  const { writeTextFile } = await import('@tauri-apps/plugin-fs');
  const path = await save({ defaultPath: suggestedName, filters: [JSON_FILTER] });
  if (path === null) {
    return 'cancelled';
  }
  await writeTextFile(path, text);
  return 'saved';
}

export async function openTextFile(): Promise<string | null> {
  if (!isTauri()) {
    return pickInBrowser();
  }
  const { open } = await import('@tauri-apps/plugin-dialog');
  const { readTextFile } = await import('@tauri-apps/plugin-fs');
  // Android turns the extension filter into a MIME filter that can grey out generically labelled files.
  const filters = /Android/i.test(navigator.userAgent) ? undefined : [JSON_FILTER];
  const path = await open({ multiple: false, directory: false, ...(filters && { filters }) });
  return path === null ? null : readTextFile(path);
}

function pickInBrowser(): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.hidden = true;
    input.accept = 'application/json,.json';
    input.addEventListener('cancel', () => {
      input.remove();
      resolve(null);
    });
    input.addEventListener('change', () => {
      input.remove();
      const file = input.files?.[0];
      if (file === undefined) {
        resolve(null);
        return;
      }
      file.text().then(resolve, reject);
    });
    document.body.append(input);
    input.click();
  });
}
