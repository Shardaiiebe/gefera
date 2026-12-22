import type { TFunction } from 'i18next';
import type { Campaign } from '@/domain/campaign';
import type { Character } from '@/domain/character';
import { packsUsedBy } from '@/domain/characterShare';
import type { Companion } from '@/domain/companion';
import type { Item } from '@/domain/inventory';
import { libraryOf } from '@/domain/library';
import type { Note } from '@/domain/note';
import type { PackHeader } from '@/domain/pack';
import type { ErrorMessageKey } from '@/errors/toReportableError';
import { namedPacks, rulesOnIn, shownInCampaign } from '@/library/libraryView';
import type { SaveResult } from '@/platform/files/download';
import { PrintPdfError, type PrintResult } from '@/platform/files/pdfPrint';
import type { Library as StoredLibrary } from '@/platform/storage/packs';
import { availablePages } from '../printDocument';
import { printInputOf, type PrintInput } from '../printInput';
import { PRINT_PAGE_DEFAULTS, type PrintPageId } from '../sheetModel';

export interface LoadedSheet {
  library: Pick<StoredLibrary, 'entries' | 'packs' | 'homebrewPacks'>;
  items: readonly Item[];
  notes: readonly Note[];
  companions: readonly Companion[];
}

// A manual character prints without the library, as its sheet shows it.
export function sheetPrintInput(
  character: Character,
  campaign: Pick<Campaign, 'packIds' | 'optionalRules' | 'levelling'>,
  { library, items, notes, companions }: LoadedSheet,
  t: TFunction,
): PrintInput {
  return printInputOf({
    character,
    items,
    notes,
    companions,
    library: character.build === null ? null : libraryOf(shownInCampaign(library.entries, campaign), rulesOnIn(campaign)),
    packs: namedPacks(library),
    levelling: campaign.levelling,
    t,
  });
}

export interface PageChoices {
  offered: PrintPageId[];
  picked: PrintPageId[];
}

export function pageChoices(input: PrintInput): PageChoices {
  const offered = availablePages(input);
  return { offered, picked: offered.filter((page) => PRINT_PAGE_DEFAULTS[page]) };
}

export function sheetNotices(input: PrintInput, packs: readonly Pick<PackHeader, 'id' | 'attribution'>[]): string[] {
  const used = packsUsedBy({ ...input, companions: input.companions.map(({ companion }) => companion) });
  const attributions = packs.filter((pack) => used.has(pack.id)).map((pack) => pack.attribution.trim());
  return [...new Set(attributions.filter((attribution) => attribution !== ''))];
}

const RESERVED_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;
const FORBIDDEN = /[<>:"/\\|?*\p{Cc}]/gu;

export function sheetFileName(name: string, fallback: string, extension: string): string {
  const stem = name
    .normalize('NFC')
    .replace(FORBIDDEN, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s.]+|[\s.]+$/g, '');
  return `${stem === '' || RESERVED_NAMES.test(stem) ? fallback : stem}.${extension}`;
}

export function printJobName(name: string, fileName: string): string {
  const trimmed = name.trim();
  return trimmed === '' ? fileName.replace(/\.pdf$/i, '') : trimmed;
}

export type SheetAction = 'save' | 'print';

export interface SheetButton {
  action: SheetAction;
  label: 'print.export.submit' | 'print.export.print' | 'print.export.savePdf';
}

export interface SheetActions {
  main: SheetButton;
  extra: SheetButton | null;
  hint: boolean;
}

export function sheetActions(canPrint: boolean): SheetActions {
  return canPrint
    ? {
        main: { action: 'print', label: 'print.export.print' },
        extra: { action: 'save', label: 'print.export.savePdf' },
        hint: false,
      }
    : { main: { action: 'save', label: 'print.export.submit' }, extra: null, hint: true };
}

export function sheetFailureKey(action: SheetAction, error: unknown): ErrorMessageKey {
  if (action === 'save') {
    return 'errors.sheetNotSaved';
  }
  return error instanceof PrintPdfError && error.failure === 'noPrinting' ? 'errors.noPrinting' : 'errors.sheetNotPrinted';
}

export interface PrintOutcome {
  result: 'saved' | 'downloaded' | 'printed';
  fontFallback: boolean;
  replacedCharacters: boolean;
}

export function sheetOutcome(
  result: SaveResult | PrintResult,
  { fontFallback, replacedCharacters }: Pick<PrintOutcome, 'fontFallback' | 'replacedCharacters'>,
): PrintOutcome | null {
  return result === 'cancelled' ? null : { result, fontFallback, replacedCharacters };
}

const OUTCOME_KEYS = {
  saved: 'print.export.saved',
  downloaded: 'print.export.downloaded',
  printed: 'print.export.printed',
} as const;

export function printOutcomeText({ result, fontFallback, replacedCharacters }: PrintOutcome, t: TFunction): string {
  return [
    t(OUTCOME_KEYS[result]),
    ...(fontFallback ? [t('print.export.fontFallback')] : []),
    ...(replacedCharacters ? [t('print.export.replacedCharacters')] : []),
  ].join(' ');
}
