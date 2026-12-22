import { companionsPage } from './companionsPage';
import { featureDetailsPage, spellDetailsPage } from './detailsPages';
import { featuresPage } from './featuresPage';
import { gearPage } from './gearPage';
import { mainPage } from './mainPage';
import type { PrintInput, PrintOptions } from './printInput';
import { PRINT_PAGES, PRINT_PAGE_DEFAULTS, type PrintDocument, type PrintPage, type PrintPageId } from './sheetModel';
import { spellsPage } from './spellsPage';

const BUILDERS: Readonly<Record<PrintPageId, (input: PrintInput) => PrintPage | null>> = {
  main: mainPage,
  gear: gearPage,
  spells: spellsPage,
  features: featuresPage,
  companions: companionsPage,
  spellDetails: spellDetailsPage,
  featureDetails: featureDetailsPage,
};

export function defaultPrintOptions(): PrintOptions {
  return { pages: PRINT_PAGES.filter((page) => PRINT_PAGE_DEFAULTS[page]) };
}

export function availablePages(input: PrintInput): PrintPageId[] {
  return PRINT_PAGES.filter((page) => BUILDERS[page](input) !== null);
}

// A picked page with nothing to show is left out.
export function buildPrintDocument(input: PrintInput, options: PrintOptions): PrintDocument {
  const pages = PRINT_PAGES.filter((page) => options.pages.includes(page))
    .map((page) => BUILDERS[page](input))
    .filter((page) => page !== null);
  return { title: input.character.name, pages };
}
