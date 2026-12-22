import { describe, expect, it, vi } from 'vitest';
import { buildPrintDocument } from '../printDocument';
import { PRINT_PAGES } from '../sheetModel';
import { veylanInput } from '../testInputs';
import { BUILTIN_FONTS, renderSheetPdf } from './pdfRender';

// Node always matches pdfkit's "node" export condition, so the build the app ships is loaded by its path.
vi.mock('pdfkit', async () => {
  const { createRequire } = await import('node:module');
  const path = await import('node:path');
  const { pathToFileURL } = await import('node:url');
  const browserBuild = path.join(path.dirname(createRequire(import.meta.url).resolve('pdfkit')), 'pdfkit.browser.mjs');
  return (await import(pathToFileURL(browserBuild).href)) as typeof import('pdfkit');
});

describe('renderSheetPdf with the browser build of pdfkit', () => {
  it("renders Veylan's whole sheet", async () => {
    const pdf = await renderSheetPdf(buildPrintDocument(veylanInput, { pages: PRINT_PAGES }), BUILTIN_FONTS, { notices: [], compress: true });
    const source = Array.from(pdf.bytes.subarray(0, 8), (byte) => String.fromCharCode(byte)).join('');
    expect(source.startsWith('%PDF-')).toBe(true);
    expect(pdf.bytes.length).toBeGreaterThan(10_000);
  });
});
