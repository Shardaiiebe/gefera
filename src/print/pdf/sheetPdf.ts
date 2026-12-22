import type { PrintDocument } from '../sheetModel';
import { codePointsOf } from './fontFaces';
import { loadSheetFonts } from './fontLoader';
import { renderSheetPdf, type SheetPdf } from './pdfRender';

// The sheet as an A4 PDF in the active Looks fonts. `fontFallback` is set when those fonts couldn't be embedded and
// the built-in PDF fonts stand in. `notices` are the attributions of the packs whose text the sheet prints.
export async function makeSheetPdf(document: PrintDocument, notices: readonly string[]): Promise<SheetPdf> {
  const fonts = await loadSheetFonts(window.document, codePointsOf([document, notices]));
  return renderSheetPdf(document, fonts, { notices, compress: true });
}
