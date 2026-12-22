import { describe, expect, it } from 'vitest';
import type { Character } from '@/domain/character';
import { newItem, type Item } from '@/domain/inventory';
import { newNote } from '@/domain/note';
import { emptyPlayFields, type Spell } from '@/domain/play';
import { testName } from '@/rules/testLibrary';
import { availablePages, buildPrintDocument, defaultPrintOptions } from './printDocument';
import { PRINT_PAGES, type PrintBlock, type PrintDocument, type PrintPageId } from './sheetModel';
import { manual, manualInput } from './testInputs';

function sectionIds(document: PrintDocument, page: PrintPageId): string[] {
  return document.pages.find((candidate) => candidate.id === page)?.sections.map((found) => found.id) ?? [];
}

function blocksOf(document: PrintDocument, page: PrintPageId, sectionId: string): PrintBlock[] {
  return document.pages.find((candidate) => candidate.id === page)?.sections.find((found) => found.id === sectionId)?.blocks ?? [];
}

describe('buildPrintDocument', () => {
  it('picks the main page, gear, spells, features and companions by default', () => {
    expect(defaultPrintOptions()).toEqual({ pages: ['main', 'gear', 'spells', 'features', 'companions'] });
  });

  it('prints the picked pages in the sheet order and nothing when none are picked', () => {
    const character = manual();
    expect(buildPrintDocument(manualInput(character), { pages: ['features', 'main'] }).pages.map((page) => page.id)).toEqual(['main', 'features']);
    expect(buildPrintDocument(manualInput(character), { pages: [] })).toEqual({ title: 'Brom', pages: [] });
  });

  it('leaves out picked pages with nothing to show, and does not offer them', () => {
    const character = { ...manual(), spells: [], spellSlots: emptyPlayFields().spellSlots };
    expect(buildPrintDocument(manualInput(character), { pages: PRINT_PAGES }).pages.map((page) => page.id)).toEqual(['main', 'gear', 'features']);
    expect(availablePages(manualInput(character))).toEqual(['main', 'gear', 'features']);
    expect(availablePages(manualInput(manual()))).toEqual(['main', 'gear', 'spells', 'features']);
  });

  describe('for a manual character', () => {
    const character = manual();
    const document = buildPrintDocument(manualInput(character), { pages: PRINT_PAGES });

    it('prints the stored fields as the screen shows them, without background, XP, actions or features', () => {
      expect(sectionIds(document, 'main')).toEqual(['identity', 'abilities', 'saves', 'skills', 'combat', 'hitDice', 'deathSaves', 'resources', 'proficiencies']);
      expect(blocksOf(document, 'main', 'identity')).toEqual([
        {
          kind: 'fields',
          fields: [
            { label: 'Name', value: 'Brom' },
            { label: 'Class', value: 'Fighter 3 / Level 1' },
            { label: 'Race', value: 'Hill dwarf' },
            { label: 'Background', value: '' },
          ],
        },
      ]);
    });

    it('works out saves, skills, initiative and passive Perception from the stored scores', () => {
      const [saves] = blocksOf(document, 'main', 'saves');
      expect(saves?.kind === 'table' && saves.rows.map((tableRow) => tableRow.cells)).toContainEqual([
        { kind: 'mark', mark: 'filled' },
        { kind: 'text', text: 'Strength' },
        { kind: 'text', text: '+5' },
      ]);
      const [skills] = blocksOf(document, 'main', 'skills');
      expect(skills?.kind === 'table' && skills.rows[3]?.cells).toEqual([
        { kind: 'mark', mark: 'double' },
        { kind: 'text', text: 'Athletics' },
        { kind: 'text', text: 'Str' },
        { kind: 'text', text: '+7' },
      ]);
      const [stats] = blocksOf(document, 'main', 'combat');
      expect(stats?.kind === 'stats' && stats.stats.map(({ value }) => value)).toEqual(['+2', '18', '+1', '25', '13', '34', '', '']);
    });

    it('leaves used hit dice, resources and slots blank and prints their maximums', () => {
      expect(blocksOf(document, 'main', 'hitDice')).toEqual([
        {
          kind: 'boxes',
          rows: [
            { label: '1 d8', count: 1, tally: false, note: null },
            { label: '3 d10', count: 3, tally: false, note: null },
          ],
        },
      ]);
      expect(blocksOf(document, 'main', 'resources')).toEqual([
        { kind: 'boxes', rows: [{ label: 'Second Wind', count: 1, tally: false, note: 'Short rest · All back' }] },
      ]);
      expect(sectionIds(document, 'spells')).toEqual(['slots', 'spells:1']);
      expect(blocksOf(document, 'spells', 'slots')).toEqual([{ kind: 'boxes', rows: [{ label: 'Level 1', count: 2, tally: false, note: null }] }]);
    });

    it('prints a hand-made spell without facts and an empty prepared mark', () => {
      const [table] = blocksOf(document, 'spells', 'spells:1');
      expect(table?.kind === 'table' && table.rows[0]?.cells.map((cell) => (cell.kind === 'text' ? cell.text : cell.mark))).toEqual([
        'empty',
        'Shield',
        '',
        '',
        '',
        '',
        '',
        '',
      ]);
    });

    it('prints the tools, languages, armour and weapons as stored, blank when empty', () => {
      expect(blocksOf(document, 'main', 'proficiencies')).toEqual([
        {
          kind: 'fields',
          fields: [
            { label: 'Tools', value: "Smith's tools +2" },
            { label: 'Languages', value: 'Common, Dwarvish' },
            { label: 'Armour', value: '' },
            { label: 'Weapons', value: 'Martial weapons' },
          ],
        },
      ]);
    });

    it('prints every detail field and the backstory, but no details pages without rules', () => {
      expect(sectionIds(document, 'features')).toEqual(['details', 'backstory']);
      const [fields] = blocksOf(document, 'features', 'details');
      expect(fields?.kind === 'fields' && fields.fields.map(({ label }) => label)).toEqual([
        'Alignment',
        'Personality traits',
        'Ideals',
        'Bonds',
        'Flaws',
        'Age',
        'Height',
        'Weight',
        'Eyes',
        'Skin',
        'Hair',
        'Deity',
      ]);
      expect(blocksOf(document, 'features', 'backstory')).toEqual([
        {
          kind: 'text',
          blocks: [
            { kind: 'paragraph', lead: null, text: 'Born under the hill.' },
            { kind: 'paragraph', lead: null, text: 'Left at twenty.' },
          ],
        },
      ]);
      expect(document.pages.map((page) => page.id)).toEqual(['main', 'gear', 'spells', 'features']);
    });

    it('prints a filled detail field as text and an empty one as a blank to fill in', () => {
      const traits = 'Speaks slowly and means every word. Never turns down a drink or a dare.';
      const filled = { ...character, details: { ...character.details, alignment: 'Lawful good', personalityTraits: traits, bonds: '  ' } };
      const blocks = blocksOf(buildPrintDocument(manualInput(filled), { pages: ['features'] }), 'features', 'details');
      expect(blocks[0]).toEqual({
        kind: 'entries',
        entries: [
          { label: 'Alignment:', text: 'Lawful good', indent: 0 },
          { label: 'Personality traits:', text: traits, indent: 0 },
        ],
      });
      expect(blocks[1]?.kind === 'fields' && blocks[1].fields.slice(0, 2)).toEqual([
        { label: 'Ideals', value: '' },
        { label: 'Bonds', value: '  ' },
      ]);
      expect(blocks).toHaveLength(2);
    });
  });

  it('prints only the notes about this character, oldest first, a title without text as a lead', () => {
    const about = { kind: 'character', id: 'brom' } as const;
    const notes = [
      newNote({ id: 'n2', campaignId: 'k1', about, title: '', text: 'Owes Hesk 5 gp.\nPay her back.', now: 3 }),
      newNote({ id: 'n1', campaignId: 'k1', about, title: 'Oath', text: '', now: 2 }),
      newNote({ id: 'n3', campaignId: 'k1', about: { kind: 'character', id: 'other' }, title: 'Not his', text: 'Elsewhere.', now: 1 }),
      newNote({ id: 'n4', campaignId: 'k1', about: { kind: 'campaign' }, title: 'Campaign', text: 'Not his either.', now: 1 }),
    ];
    const document = buildPrintDocument(manualInput(manual(), { notes }), { pages: ['features'] });
    expect(blocksOf(document, 'features', 'notes')).toEqual([
      { kind: 'text', blocks: [{ kind: 'paragraph', lead: 'Oath', text: '' }] },
      {
        kind: 'text',
        blocks: [
          { kind: 'paragraph', lead: null, text: 'Owes Hesk 5 gp.' },
          { kind: 'paragraph', lead: null, text: 'Pay her back.' },
        ],
      },
    ]);
  });
  it('marks only always prepared spells and prints the player notes after concentration', () => {
    const spell = (patch: Partial<Spell>): Spell => ({
      id: 'x',
      name: '',
      level: 1,
      prepared: false,
      alwaysPrepared: false,
      concentration: false,
      ritual: false,
      notes: '',
      libraryRef: null,
      source: null,
      countsFor: null,
      ...patch,
    });
    const character = {
      ...manual(),
      spells: [
        spell({ id: 's1', name: 'Bless', prepared: true, concentration: true, notes: 'Hesk and Bryn.\n\nNot the mule.' }),
        spell({ id: 's2', name: 'Command', alwaysPrepared: true, prepared: true, ritual: true }),
        spell({ id: 's3', name: 'Detect Magic', concentration: true, ritual: true }),
      ],
    };
    const [table] = blocksOf(buildPrintDocument(manualInput(character), { pages: ['spells'] }), 'spells', 'spells:1');
    expect(table?.kind === 'table' && table.rows.map(({ cells }) => [cells[0], cells[1], cells.at(-1)])).toEqual([
      [{ kind: 'mark', mark: 'empty' }, { kind: 'text', text: 'Bless' }, { kind: 'text', text: 'Concentration · Hesk and Bryn. · Not the mule.' }],
      [{ kind: 'mark', mark: 'double' }, { kind: 'text', text: 'Command' }, { kind: 'text', text: 'Ritual' }],
      [{ kind: 'mark', mark: 'empty' }, { kind: 'text', text: 'Detect Magic' }, { kind: 'text', text: 'Concentration, Ritual' }],
    ]);
  });

  it('prints the normal slot maximum and leaves extra slots out', () => {
    const character: Character = { ...manual(), extraSlots: [1, 0, 0, 2, 0, 0, 0, 0, 0] };
    const document = buildPrintDocument(manualInput(character), { pages: PRINT_PAGES });
    expect(blocksOf(document, 'spells', 'slots')).toEqual([{ kind: 'boxes', rows: [{ label: 'Level 1', count: 2, tally: false, note: null }] }]);
  });

  it('prints a pool as a tally of its maximum and pact slots with their level', () => {
    const base = manual();
    const character: Character = {
      ...base,
      resources: [{ id: 'r2', name: 'Healing pool', max: 50, used: 10, pool: true, recovery: { on: 'longRest', amount: { kind: 'all' }, onShortRest: null }, source: null }],
      pactSlots: { count: 2, level: 3, used: 1 },
    };
    const document = buildPrintDocument(manualInput(character), { pages: PRINT_PAGES });
    expect(blocksOf(document, 'main', 'resources')).toEqual([
      { kind: 'boxes', rows: [{ label: 'Healing pool', count: 50, tally: true, note: 'Long rest · All back · Any amount at once' }] },
    ]);
    expect(blocksOf(document, 'spells', 'slots')).toEqual([
      {
        kind: 'boxes',
        rows: [
          { label: 'Level 1', count: 2, tally: false, note: null },
          { label: 'Pact slots, level 3', count: 2, tally: false, note: null },
        ],
      },
    ]);
  });

  it('prints the gear of a manual character, its marks as the Gear tab offers them and its item notes', () => {
    const item = (id: string, name: string, now: number, patch: Partial<Item> = {}): Item => ({
      ...newItem({
        id,
        campaignId: 'k1',
        holder: { kind: 'character', id: 'brom' },
        fields: {
          name: testName(name),
          quantity: 1,
          weightHundredths: 100,
          value: { amount: 0, coin: 'gp' },
          notes: '',
          needsAttunement: false,
          isContainer: false,
          contentsWeightless: false,
        },
        libraryRef: null,
        now,
      }),
      ...patch,
    });
    const inSack = { holder: { kind: 'container', id: 'sack' } } as const;
    const items = [
      item('ring', 'Ring of the hill', 1, { needsAttunement: true, attuned: true }),
      item('sack', 'Sack', 2, { isContainer: true }),
      item('charm', 'Lucky charm', 3, { ...inSack, needsAttunement: true, notes: 'Rub it before a roll.' }),
      item('stone', 'Stone', 4, { ...inSack, notes: 'From home.\nWarm to the touch.' }),
      item('other', 'Not his', 5, { holder: { kind: 'character', id: 'other' }, notes: 'Elsewhere.' }),
    ];
    const document = buildPrintDocument(manualInput(manual(), { items }), { pages: ['gear'] });
    const [table] = blocksOf(document, 'gear', 'items');
    expect(table?.kind === 'table' && table.rows.map(({ cells, indent }) => [indent, ...cells.map((cell) => (cell.kind === 'text' ? cell.text : cell.mark))])).toEqual([
      [0, 'Ring of the hill', '1', '1 lb', 'empty', 'filled'],
      [0, 'Sack', '1', '3 lb', '', ''],
      [1, 'Lucky charm', '1', '1 lb', '', 'empty'],
      [1, 'Stone', '1', '1 lb', '', ''],
    ]);
    expect(sectionIds(document, 'gear')).toEqual(['coins', 'carrying', 'items', 'itemNotes']);
    expect(blocksOf(document, 'gear', 'itemNotes')).toEqual([
      { kind: 'text', blocks: [{ kind: 'paragraph', lead: 'Lucky charm', text: 'Rub it before a roll.' }] },
      {
        kind: 'text',
        blocks: [
          { kind: 'paragraph', lead: 'Stone', text: 'From home.' },
          { kind: 'paragraph', lead: null, text: 'Warm to the touch.' },
        ],
      },
    ]);
  });

  it('leaves the items out of the gear page of a character without items', () => {
    const document = buildPrintDocument(manualInput(manual()), { pages: ['gear'] });
    expect(sectionIds(document, 'gear')).toEqual(['coins', 'carrying']);
  });
});
