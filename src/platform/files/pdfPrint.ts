import { invoke } from '@tauri-apps/api/core';
import { isAndroidApp } from '@/platform/androidApp';

export type PrintResult = 'printed' | 'cancelled';

export type PrintFailure = 'noPrinting' | 'failed';

const PRINT_COMMAND = 'plugin:print|print_pdf';
const NO_PRINTING_CODE = 'noPrinting';
const BASE64_MARKER = ';base64,';

export class PrintPdfError extends Error {
  constructor(
    readonly failure: PrintFailure,
    message: string,
  ) {
    super(message);
    this.name = 'PrintPdfError';
  }
}

export function canPrintPdf(): boolean {
  return isAndroidApp();
}

export async function printPdf(name: string, fileName: string, bytes: Uint8Array): Promise<PrintResult> {
  // Blob takes only views over a plain ArrayBuffer.
  const pdf = base64FromDataUrl(await readAsDataUrl(new Blob([new Uint8Array(bytes)])));
  let result: unknown;
  try {
    result = await invoke<unknown>(PRINT_COMMAND, { name, fileName, pdf });
  } catch (reason) {
    throw printPdfErrorFrom(reason);
  }
  return printResultFrom(result);
}

export function base64FromDataUrl(dataUrl: string): string {
  const marker = dataUrl.indexOf(BASE64_MARKER);
  if (!dataUrl.startsWith('data:') || marker === -1) {
    throw new Error('The PDF could not be encoded.');
  }
  return dataUrl.slice(marker + BASE64_MARKER.length);
}

export function printPdfErrorFrom(reason: unknown): PrintPdfError {
  if (isRecord(reason) && reason.code === NO_PRINTING_CODE) {
    return new PrintPdfError('noPrinting', '');
  }
  const message =
    typeof reason === 'string' ? reason : isRecord(reason) && typeof reason.message === 'string' ? reason.message : '';
  return new PrintPdfError('failed', message);
}

export function printResultFrom(value: unknown): PrintResult {
  if (isRecord(value) && (value.outcome === 'printed' || value.outcome === 'cancelled')) {
    return value.outcome;
  }
  throw new Error('The print result could not be read.');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('The PDF could not be encoded.'));
      }
    });
    reader.addEventListener('error', () => {
      reject(reader.error ?? new Error('The PDF could not be encoded.'));
    });
    reader.readAsDataURL(blob);
  });
}
