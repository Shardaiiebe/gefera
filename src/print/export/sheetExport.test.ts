import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { newCampaign } from '@/domain/campaign';
import { newCompanion } from '@/domain/companion';
import { libraryOf } from '@/domain/library';
import { FEATS_RULE_ID, packHeaderOf, SRD_PACK_ID, type LibraryEntry, type PackHeader } from '@/domain/pack';
import { packFilePath, testCreature, testExtrasPack } from '@/domain/testPacks';
import { parsePack } from '@/domain/packSchema';
import { emptyPlayFields } from '@/domain/play';
import { i18n } from '@/i18n/i18n';
import { coreRules } from '@/levelup/testRules';
import { PrintPdfError } from '@/platform/files/pdfPrint';
import { TEST_FEATS_RULE_ID, testName, testRulesPack } from '@/rules/testLibrary';
import { printInputOf } from '../printInput';
import { manual, manualInput, veylanInput } from '../testInputs';
import {
  pageChoices,
  printJobName,
  printOutcomeText,
  sheetActions,
  sheetFailureKey,
  sheetFileName,
  sheetNotices,
  sheetOutcome,
  sheetPrintInput,
} from './sheetExport';

const t = i18n.t;

function header(id: string): PackHeader {
  const result = parsePack(readFileSync(packFilePath(id), 'utf8'));
  if (!result.ok) {
    throw new Error(`The ${id} pack is ${result.reason}.`);
  }
  return packHeaderOf(result.pack);
}

const srd = header(SRD_PACK_ID);
const extras = packHeaderOf(testExtrasPack());
const testPack = packHeaderOf(testRulesPack());
const packs = [srd, extras, testPack];

const lore = { id: 'lore-test', attribution: 'Lore for tests.' };
const loreWolf = testCreature(lore.id, 'lore-wolf');
const companion = newCompanion({
  id: 'companion-1',
  owner: { id: 'brom', campaignId: 'k1' },
  fields: {
    grant: null,
    role: 'companion',
    state: null,
    nickname: null,
    creature: loreWolf,
    libraryRef: { packId: lore.id, entryId: loreWolf.id },
    castLevel: null,
    creatureType: null,
    maxHitPoints: 11,
  },
  now: 1,
});

describe('sheetFileName', () => {
  it.each([
    ['Veylan Ostré', 'Veylan Ostré.pdf'],
    ['Veylan Ostré', 'Veylan Ostré.pdf'],
    ['A/B: "C"? <D>|*\\E', 'A B C D E.pdf'],
    ['  .Brom the Bold.. ', 'Brom the Bold.pdf'],
    ['Line\tone\ntwo\u007f', 'Line one two.pdf'],
    ['Conan', 'Conan.pdf'],
  ])('makes %j safe as %j', (name, file) => {
    expect(sheetFileName(name, 'Character sheet', 'pdf')).toBe(file);
  });

  it.each(['', ' ... ', '???', 'CON', 'nul', 'Com1', 'lpt9.notes'])('falls back for %j', (name) => {
    expect(sheetFileName(name, 'Character sheet', 'pdf')).toBe('Character sheet.pdf');
  });

  it('takes the extension it is given', () => {
    expect(sheetFileName('Veylan Ostré', 'Character', 'json')).toBe('Veylan Ostré.json');
    expect(sheetFileName('CON', 'Character', 'json')).toBe('Character.json');
  });
});

describe('pageChoices', () => {
  it('offers every page that prints something and picks the default ones', () => {
    expect(pageChoices(veylanInput)).toEqual({
      offered: ['main', 'gear', 'spells', 'features', 'spellDetails', 'featureDetails'],
      picked: ['main', 'gear', 'spells', 'features'],
    });
  });

  it('leaves out pages a manual character has nothing for', () => {
    expect(pageChoices(manualInput(manual()))).toEqual({
      offered: ['main', 'gear', 'spells', 'features'],
      picked: ['main', 'gear', 'spells', 'features'],
    });
    const noSpells = { ...manual(), spells: [], spellSlots: emptyPlayFields().spellSlots };
    expect(pageChoices(manualInput(noSpells))).toEqual({ offered: ['main', 'gear', 'features'], picked: ['main', 'gear', 'features'] });
  });

  it('offers the Companions page ticked when the character has a companion', () => {
    const input = printInputOf({ character: manual(), items: [], notes: [], companions: [companion], library: null, packs: [], levelling: 'milestone', t });
    expect(pageChoices(input)).toEqual({
      offered: ['main', 'gear', 'spells', 'features', 'companions'],
      picked: ['main', 'gear', 'spells', 'features', 'companions'],
    });
  });
});

describe('sheetPrintInput', () => {
  const { entries } = coreRules();
  const loaded = { library: { entries: [...entries], packs, homebrewPacks: [] }, items: veylanInput.items, notes: veylanInput.notes, companions: [] };
  const campaign = { ...newCampaign({ id: 'k1', name: testName('Brindlecombe'), now: 1, installedPackIds: [] }), levelling: 'xp' as const };

  it('derives an automated character from the campaign library', () => {
    const input = sheetPrintInput(veylanInput.character, campaign, loaded, t);
    expect(input.library).not.toBeNull();
    expect(input.sheet?.classLine).toBe(veylanInput.sheet?.classLine);
    expect(input.packs.map((pack) => pack.name)).toEqual(['SRD 5.1', 'Test extras', 'Test rules']);
    expect(input.levelling).toBe('xp');
    expect(input.notes).toBe(veylanInput.notes);
  });

  it('prints a manual character without the library, as its sheet shows it', () => {
    const input = sheetPrintInput(manual(), campaign, loaded, t);
    expect(input.library).toBeNull();
    expect(input.sheet).toBeNull();
  });

  it('passes the companions on', () => {
    const input = sheetPrintInput(manual(), campaign, { ...loaded, companions: [companion] }, t);
    expect(input.companions.map((printed) => printed.companion)).toEqual([companion]);
  });
});

describe('sheetNotices', () => {
  it('gives the attribution of each pack the character draws on, in pack order', () => {
    expect(sheetNotices(veylanInput, packs)).toEqual([srd.attribution, extras.attribution]);
  });

  it('gives none for a manual character without library content', () => {
    expect(sheetNotices(manualInput(manual()), packs)).toEqual([]);
  });

  it("gives the attribution of a companion's creature pack", () => {
    const input = printInputOf({ character: manual(), items: [], notes: [], companions: [companion], library: null, packs: [], levelling: 'milestone', t });
    expect(sheetNotices(input, [...packs, lore])).toEqual(['Lore for tests.']);
  });

  it('gives the attribution of a pack the character reaches only through a known spell slug', () => {
    const { build } = veylanInput.character;
    if (build === null) {
      throw new Error('Veylan is filled in from the rules.');
    }
    const id = 'lore-test:spell:lore-hex';
    const hex: LibraryEntry = {
      id,
      packId: 'lore-test',
      type: 'spell',
      entry: {
        id,
        name: 'Lore Hex',
        edition: '2014',
        source: { book: 'Lore', page: null },
        facts: [],
        text: [],
        rule: null,
        level: 0,
        school: 'enchantment',
        castingTime: '1 action',
        range: '30 feet',
        duration: 'Instantaneous',
        components: { verbal: true, somatic: false, material: null },
        concentration: false,
        ritual: false,
        classes: ['cleric'],
        effects: [],
      },
    };
    const classes = build.classes.map((buildClass) => ({ ...buildClass, spellsKnown: [...buildClass.spellsKnown, 'lore-hex'] }));
    const input = {
      ...veylanInput,
      character: { ...veylanInput.character, build: { ...build, classes } },
      library: libraryOf([...coreRules().entries, hex], [FEATS_RULE_ID, TEST_FEATS_RULE_ID]),
    };
    expect(sheetNotices(veylanInput, [...packs, lore])).not.toContain('Lore for tests.');
    expect(sheetNotices(input, [...packs, lore])).toEqual([srd.attribution, extras.attribution, 'Lore for tests.']);
  });

  it('follows a manual character copied spell to its pack, once per attribution', () => {
    const character = manual();
    const shield = { packId: SRD_PACK_ID, entryId: `${SRD_PACK_ID}:spell:shield` };
    const input = manualInput({ ...character, spells: character.spells.map((spell) => ({ ...spell, libraryRef: shield })) });
    expect(sheetNotices(input, [srd, { id: 'copy', attribution: srd.attribution }, { id: SRD_PACK_ID, attribution: ' ' }])).toEqual([srd.attribution]);
  });
});

describe('printOutcomeText', () => {
  it('says where the sheet went, when a plain font stood in and when letters were replaced', () => {
    expect(printOutcomeText({ result: 'downloaded', fontFallback: false, replacedCharacters: false }, t)).toBe('Sheet downloaded.');
    expect(printOutcomeText({ result: 'saved', fontFallback: true, replacedCharacters: false }, t)).toBe(
      "Sheet saved. It uses a plain font because your chosen font can't go in a PDF yet.",
    );
    expect(printOutcomeText({ result: 'downloaded', fontFallback: false, replacedCharacters: true }, t)).toBe(
      "Sheet downloaded. Some letters were changed because the font can't print them.",
    );
    expect(printOutcomeText({ result: 'saved', fontFallback: true, replacedCharacters: true }, t)).toBe(
      "Sheet saved. It uses a plain font because your chosen font can't go in a PDF yet. Some letters were changed because the font can't print them.",
    );
  });

  it('says the sheet went to the printer, with the font notes', () => {
    expect(printOutcomeText({ result: 'printed', fontFallback: false, replacedCharacters: false }, t)).toBe('Sheet sent to the printer.');
    expect(printOutcomeText({ result: 'printed', fontFallback: true, replacedCharacters: true }, t)).toBe(
      "Sheet sent to the printer. It uses a plain font because your chosen font can't go in a PDF yet. Some letters were changed because the font can't print them.",
    );
  });
});

describe('sheetActions', () => {
  it('makes Print the main button and Save PDF the extra one where printing works, without the hint', () => {
    const actions = sheetActions(true);
    expect(actions).toEqual({
      main: { action: 'print', label: 'print.export.print' },
      extra: { action: 'save', label: 'print.export.savePdf' },
      hint: false,
    });
    expect([t(actions.main.label), actions.extra === null ? '' : t(actions.extra.label)]).toEqual(['Print', 'Save PDF']);
  });

  it('keeps Make PDF and the hint elsewhere', () => {
    const actions = sheetActions(false);
    expect(actions).toEqual({ main: { action: 'save', label: 'print.export.submit' }, extra: null, hint: true });
    expect(t(actions.main.label)).toBe('Make PDF');
  });
});

describe('printJobName', () => {
  it('uses the character name, trimmed', () => {
    expect(printJobName('  Veylan Ostré ', 'Veylan Ostré.pdf')).toBe('Veylan Ostré');
  });

  it('falls back to the file name without .pdf when the name is blank', () => {
    expect(printJobName(' ', 'Character sheet.pdf')).toBe('Character sheet');
    expect(printJobName('', sheetFileName('', 'Character sheet', 'pdf'))).toBe('Character sheet');
  });
});

describe('sheetFailureKey', () => {
  it('reports a failed save as not saved, whatever the error', () => {
    expect(sheetFailureKey('save', new Error('disk full'))).toBe('errors.sheetNotSaved');
    expect(sheetFailureKey('save', new PrintPdfError('noPrinting', ''))).toBe('errors.sheetNotSaved');
  });

  it('says the phone cannot print only when printing is missing', () => {
    expect(sheetFailureKey('print', new PrintPdfError('noPrinting', ''))).toBe('errors.noPrinting');
  });

  it('reports any other print failure as not printed', () => {
    expect(sheetFailureKey('print', new PrintPdfError('failed', 'No activity.'))).toBe('errors.sheetNotPrinted');
    expect(sheetFailureKey('print', new Error('The PDF could not be encoded.'))).toBe('errors.sheetNotPrinted');
    expect(sheetFailureKey('print', 'odd')).toBe('errors.sheetNotPrinted');
  });
});

describe('sheetOutcome', () => {
  const pdf = { fontFallback: true, replacedCharacters: false };

  it('keeps the dialog open after a cancelled save or print', () => {
    expect(sheetOutcome('cancelled', pdf)).toBeNull();
  });

  it.each(['saved', 'downloaded', 'printed'] as const)('closes with the outcome after %s', (result) => {
    expect(sheetOutcome(result, pdf)).toEqual({ result, fontFallback: true, replacedCharacters: false });
  });
});
