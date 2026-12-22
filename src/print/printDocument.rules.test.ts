import { describe, expect, it } from 'vitest';
import { newBuild, newCharacter, type Build, type BuildLevel, type Character } from '@/domain/character';
import type { Item } from '@/domain/inventory';
import { spellFromEntry } from '@/domain/libraryCopy';
import type { Effect } from '@/domain/effects';
import { libraryOf } from '@/domain/library';
import { listSpellId } from '@/domain/listSpells';
import { CUSTOM_ORIGIN_RULE_ID, FEATS_RULE_ID, type EntryType } from '@/domain/pack';
import type { Spell } from '@/domain/play';
import { i18n } from '@/i18n/i18n';
import { coreRules, refIn } from '@/levelup/testRules';
import { TEST_FEATS_RULE_ID, testItem, testName } from '@/rules/testLibrary';
import { layoutDocument } from './pdf/pageFlow';
import { availablePages, buildPrintDocument } from './printDocument';
import { printInputOf, type PrintInput } from './printInput';
import { PRINT_PAGES, type PrintBlock, type PrintPageId } from './sheetModel';
import { manual, manualInput } from './testInputs';

const rules = coreRules();
const refOf = (type: EntryType, slug: string) => refIn(rules, type, slug);

function levels(count: number): BuildLevel[] {
  return Array.from({ length: count }, (_, index) => ({
    characterLevel: index + 1,
    hitPoints: index === 0 ? { kind: 'max' } : { kind: 'average' },
    improvement: null,
  }));
}

function automated(className: string, count: number, patch: Partial<Build> = {}): Character {
  const build: Build = {
    ...newBuild({ str: 15, dex: 14, con: 13, int: 10, wis: 12, cha: 8 }),
    classes: [{ class: refOf('class', className), subclass: null, levels: levels(count), spellsKnown: [] }],
    ...patch,
  };
  return { ...newCharacter({ id: 'pc', campaignId: 'k1', name: testName('Rules test'), now: 1 }), build };
}

function inputOf(character: Character, items: readonly Item[] = []): PrintInput {
  return printInputOf({ character, items, notes: [], companions: [], library: rules.library, packs: [], levelling: 'milestone', t: i18n.t });
}

function blocksOf(input: PrintInput, page: PrintPageId, sectionId: string): PrintBlock[] {
  const document = buildPrintDocument(input, { pages: PRINT_PAGES });
  return document.pages.find((candidate) => candidate.id === page)?.sections.find((found) => found.id === sectionId)?.blocks ?? [];
}

// The spell rows of every level as [prepared mark, name, from].
function spellRowsOf(input: PrintInput): string[][] {
  const page = buildPrintDocument(input, { pages: ['spells'] }).pages[0];
  return (page?.sections ?? [])
    .filter((found) => found.id.startsWith('spells:') && found.id !== 'spells:0')
    .flatMap((found) => found.blocks)
    .flatMap((block) => (block.kind === 'table' ? block.rows : []))
    .map((tableRow) => tableRow.cells.slice(0, 3).map((cell) => (cell.kind === 'text' ? cell.text : cell.mark)));
}

function cleric(count: number, patch: Partial<Character> = {}): Character {
  const classes = [{ class: refOf('class', 'cleric'), subclass: refOf('subclass', 'life'), levels: levels(count), spellsKnown: [] }];
  return { ...automated('cleric', count, { classes }), ...patch };
}

function listCopy(slug: string, prepared: boolean): Spell {
  const entry = rules.library.bySlug('spell', slug);
  if (entry === undefined) {
    throw new Error(`No spell ${slug} in the library.`);
  }
  return { ...spellFromEntry(entry, listSpellId(slug)), prepared };
}

describe('the printed sheet against the core rules', () => {
  it('builds the sheet and the materialised character together', () => {
    const input = inputOf(automated('fighter', 1));
    expect(input.sheet?.classLine).toBe('Fighter 1');
    expect(input.character.hitPoints.max).toBe(input.sheet?.maxHitPoints.value);
    expect(input.character.resources.map(({ name }) => name)).toEqual(input.sheet?.resources.map(({ name }) => name));
    const manual = newCharacter({ id: 'pc', campaignId: 'k1', name: testName('Manual'), now: 1 });
    expect(printInputOf({ character: manual, items: [], notes: [], companions: [], library: rules.library, packs: [], levelling: 'milestone', t: i18n.t }).sheet).toBeNull();
  });

  it('offers no Spells page for a fighter without spells', () => {
    expect(availablePages(inputOf(automated('fighter', 3)))).toEqual(['main', 'gear', 'features', 'featureDetails']);
  });

  it('prints a pool such as Lay on Hands as a tally of its maximum, not as boxes', () => {
    const [boxes] = blocksOf(inputOf(automated('paladin', 5)), 'main', 'resources');
    expect(boxes?.kind === 'boxes' && boxes.rows.find((boxRow) => boxRow.label === 'Lay on Hands')).toMatchObject({ count: 25, tally: true });
  });

  it('prints an unlimited resource without boxes and says so on its action', () => {
    const input = inputOf(automated('barbarian', 20));
    const [boxes] = blocksOf(input, 'main', 'resources');
    expect(boxes?.kind === 'boxes' && boxes.rows).toContainEqual({ label: 'Rage', count: 0, tally: false, note: 'Unlimited' });
    const actions = blocksOf(input, 'main', 'actions').flatMap((block) => (block.kind === 'list' ? block.items : []));
    expect(actions.find((item) => item.text === 'Rage')?.detail).toBe('Rage damage: +4 · Unlimited');
  });

  it('prints what a line gives back in its details', () => {
    const input = inputOf(automated('barbarian', 1));
    const [rage] = input.sheet?.actions ?? [];
    if (input.sheet === null || rage === undefined) {
      throw new Error('A barbarian rages.');
    }
    const regain = { kind: 'slots', of: 'spell', all: false, count: null, levels: 2, maxLevel: 5, rolled: null, price: null, optional: false, afterShortRest: true } as const;
    const recovery = { ...rage, name: 'Arcane Recovery', costs: [], starts: null, notes: [], regain };
    const actions = blocksOf({ ...input, sheet: { ...input.sheet, actions: [recovery] } }, 'main', 'actions').flatMap((block) => (block.kind === 'list' ? block.items : []));
    expect(actions.find((item) => item.text === 'Arcane Recovery')?.detail).toBe('Up to 2 slot levels · Level 5 at most · After a short rest');
  });

  it('prints when a line given on initiative gives back in its details', () => {
    const input = inputOf(automated('barbarian', 1));
    const [rage] = input.sheet?.actions ?? [];
    if (input.sheet === null || rage === undefined) {
      throw new Error('A barbarian rages.');
    }
    const regain = { kind: 'resource', resource: 'bard#bardic-inspiration', amount: 1, afterShortRest: false, onInitiative: true } as const;
    const superior = { ...rage, name: 'Superior Inspiration', costs: [], starts: null, notes: [], regain };
    const actions = blocksOf({ ...input, sheet: { ...input.sheet, actions: [superior] } }, 'main', 'actions').flatMap((block) => (block.kind === 'list' ? block.items : []));
    expect(actions.find((item) => item.text === 'Superior Inspiration')?.detail).toBe('Bardic Inspiration +1 · When you roll initiative with none left');
  });

  it('prints a raging barbarian out of the rage, with how long it lasts and what it gives as text, and its advantages that always hold in a field of their own', () => {
    const calm = inputOf(automated('barbarian', 9));
    const raging = inputOf({ ...automated('barbarian', 9), states: [`${refOf('feature', 'rage').entryId}#raging`] });
    expect(raging.character.states).toEqual([]);
    expect(raging.sheet?.resistances).toEqual([]);
    expect(raging.sheet?.armorClass.value).toBe(calm.sheet?.armorClass.value);
    const entries = blocksOf(raging, 'main', 'combat').flatMap((block) => (block.kind === 'entries' ? block.entries : []));
    expect(raging.sheet?.advantages.map((marker) => marker.source.name)).toEqual(['Danger Sense', 'Feral Instinct']);
    expect(entries).toEqual([
      { label: 'Advantage:', text: "Dexterity saves against effects you can see, unless you're blinded, deafened or incapacitated · Initiative", indent: 0 },
      {
        label: 'Raging:',
        text: '1 minute · Resistance to bludgeoning, piercing and slashing · Damage +3 with Strength melee weapons · Advantage on Strength checks and saves',
        indent: 0,
      },
      { label: 'Reckless Attack:', text: 'This turn · Advantage on melee weapon attacks using Strength', indent: 0 },
    ]);
  });

  it('prints a state with the duration a held state change gives it: Riptide with the "Gloam Cloak" cloak', () => {
    const ring = rules.library.bySlug('magic-item', 'ring-of-swimming');
    if (ring === undefined) {
      throw new Error('The SRD has a ring of swimming.');
    }
    const id = 'homebrew-dm:magic-item:gloam-cloak';
    const change: Effect = { kind: 'stateChange', of: 'tide-channel-divinity-riptide#riptide', lasts: '10 minutes', drops: ['Steer the current'] };
    const cloak = { ...ring, id, packId: 'homebrew-dm', entry: { ...ring.entry, id, name: 'Gloam Cloak', attunement: { required: true, by: null }, effects: [change] } };
    const library = libraryOf([...rules.entries, cloak], [FEATS_RULE_ID, TEST_FEATS_RULE_ID, CUSTOM_ORIGIN_RULE_ID]);
    const classes = [{ class: refOf('class', 'cleric'), subclass: refOf('subclass', 'tide'), levels: levels(3), spellsKnown: [] }];
    const character = automated('cleric', 3, { classes });
    const riptide = (attuned: boolean) => {
      const items = [testItem(library, 'gloam-cloak', 'pc', true, { attuned })];
      const input = printInputOf({ character, items, notes: [], companions: [], library, packs: [], levelling: 'milestone', t: i18n.t });
      const entries = blocksOf(input, 'main', 'combat').flatMap((block) => (block.kind === 'entries' ? block.entries : []));
      return entries.find((entry) => entry.label === 'Riptide:')?.text.split(' · ')[0];
    };
    expect(riptide(true)).toBe('10 minutes');
    expect(riptide(false)).toBe('3 rounds');
  });

  it("prints a note in the details of the line it goes with, and one going with no line on the entry's first line only", () => {
    const ring = rules.library.bySlug('magic-item', 'ring-of-swimming');
    if (ring === undefined) {
      throw new Error('The SRD has a ring of swimming.');
    }
    const id = 'homebrew-dm:magic-item:gloam-cloak';
    const effects: Effect[] = [
      { kind: 'action', type: 'bonus', name: 'Turn the weave' },
      { kind: 'action', type: 'action', name: 'Draw the hood' },
      { kind: 'note', label: 'Cloak', perLevel: ['Woven from dusk.'] },
      { kind: 'note', label: 'Restyle', perLevel: ['Change its style.'], line: 'Turn the weave' },
    ];
    const cloak = { ...ring, id, packId: 'homebrew-dm', entry: { ...ring.entry, id, name: 'Gloam Cloak', attunement: { required: true, by: null }, effects } };
    const library = libraryOf([...rules.entries, cloak], [FEATS_RULE_ID, TEST_FEATS_RULE_ID, CUSTOM_ORIGIN_RULE_ID]);
    const items = [testItem(library, 'gloam-cloak', 'pc', true, { attuned: true })];
    const input = printInputOf({ character: automated('fighter', 1), items, notes: [], companions: [], library, packs: [], levelling: 'milestone', t: i18n.t });
    const actions = blocksOf(input, 'main', 'actions').flatMap((block) => (block.kind === 'list' ? block.items : []));
    expect(actions.filter((item) => ['Draw the hood', 'Turn the weave'].includes(item.text))).toEqual([
      { text: 'Draw the hood', detail: 'Cloak: Woven from dusk.' },
      { text: 'Turn the weave', detail: 'Restyle: Change its style.' },
    ]);
  });

  it('prints pact slots with their level', () => {
    const [boxes] = blocksOf(inputOf(automated('warlock', 3)), 'spells', 'slots');
    expect(boxes).toEqual({ kind: 'boxes', rows: [{ label: 'Pact slots, level 2', count: 2, tally: false, note: null }] });
  });

  it("prints a wizard's spellbook count next to what it prepares, and its book spells as unprepared rows", () => {
    const book = ['shield', 'magic-missile', 'sleep', 'mage-armor', 'detect-magic', 'burning-hands', 'identify'];
    const input = inputOf(automated('wizard', 1, { classes: [{ class: refOf('class', 'wizard'), subclass: null, levels: levels(1), spellsKnown: ['light', ...book] }] }));
    const [table] = blocksOf(input, 'spells', 'spellcasting');
    expect(table?.kind === 'table' && table.rows[0]?.cells.at(-1)).toMatchObject({ kind: 'text', text: 'Spellbook 7 · Prepares 1 · 3 cantrips' });
    expect(input.character.spells.filter((spell) => spell.level > 0 && spell.prepared)).toEqual([]);
  });

  it('prints the resistances a race gives', () => {
    const input = inputOf(automated('fighter', 1, { race: { race: refOf('race', 'tiefling'), subrace: null, label: '' } }));
    const entries = blocksOf(input, 'main', 'combat').flatMap((block) => (block.kind === 'entries' ? block.entries : []));
    expect(entries).toContainEqual({ label: 'Resistances:', text: 'Fire', indent: 0 });
  });

  it('prints the immunities a class gives', () => {
    const entries = blocksOf(inputOf(automated('paladin', 3)), 'main', 'combat').flatMap((block) => (block.kind === 'entries' ? block.entries : []));
    expect(entries).toContainEqual({ label: 'Immunities:', text: 'Disease', indent: 0 });
  });

  it('prints the other speeds an item gives', () => {
    const input = inputOf(automated('fighter', 1), [testItem(rules.library, 'ring-of-swimming', 'pc', true)]);
    const entries = blocksOf(input, 'main', 'combat').flatMap((block) => (block.kind === 'entries' ? block.entries : []));
    expect(entries).toContainEqual({ label: 'Other speeds:', text: 'Swimming speed 40 ft', indent: 0 });
  });

  it('names the weapon of an advantage on attacks with this weapon', () => {
    const input = inputOf(automated('fighter', 1), [testItem(rules.library, 'oathbow', 'pc', true, { attuned: true })]);
    const entries = blocksOf(input, 'main', 'combat').flatMap((block) => (block.kind === 'entries' ? block.entries : []));
    expect(entries).toContainEqual({ label: 'Advantage:', text: 'Attacks with Oathbow against your sworn enemy', indent: 0 });
  });

  it('prints the Stealth disadvantage of worn plate', () => {
    const input = inputOf(automated('fighter', 1), [testItem(rules.library, 'plate-armor', 'pc', true)]);
    const entries = blocksOf(input, 'main', 'combat').flatMap((block) => (block.kind === 'entries' ? block.entries : []));
    expect(entries).toContainEqual({ label: 'Disadvantage:', text: 'Stealth checks', indent: 0 });
  });

  it('marks a held pick whose requirement no longer holds', () => {
    const invocations = `${refOf('feature', 'eldritch-invocations').entryId}#invocations`;
    const warlock = automated('warlock', 4, { picks: { [invocations]: ['eldritch-invocation-thirsting-blade'] } });
    const group = blocksOf(inputOf(warlock), 'features', `features:${refOf('class', 'warlock').entryId}`);
    const details = group.flatMap((block) => (block.kind === 'list' ? block.items.map((item) => item.detail) : []));
    expect(details).toContainEqual(expect.stringContaining('Eldritch Invocation: Thirsting Blade not working, needs Warlock level 5 and Pact of the Blade'));
  });

  it('leaves class cantrips and spells off the Features page while one is still to pick', () => {
    const clericId = refOf('class', 'cleric').entryId;
    const classes = [{ class: refOf('class', 'cleric'), subclass: refOf('subclass', 'life'), levels: levels(4), spellsKnown: ['guidance', 'sacred-flame', 'thaumaturgy'] }];
    const clericCard = (input: PrintInput) =>
      blocksOf(input, 'features', `features:${clericId}`).flatMap((block) => (block.kind === 'list' ? block.items.filter((item) => item.text === 'Cleric') : []));
    const skilled = inputOf(automated('cleric', 4, { classes, picks: { [`${clericId}#skills`]: ['history', 'insight'] } }));
    expect(skilled.sheet?.choices.map((choice) => choice.classSpells)).toEqual(['cantrips']);
    expect(clericCard(skilled)).toEqual([]);
    expect(clericCard(inputOf(automated('cleric', 4, { classes })))).toEqual([{ text: 'Cleric', detail: 'Skills: nothing picked yet' }]);
  });

  it('marks a feat taken at an improvement level whose requirement no longer holds', () => {
    const grappler = refOf('feat', 'grappler');
    const fighterLevels = levels(4).map((level) => (level.characterLevel === 4 ? { ...level, improvement: { kind: 'feat' as const, feat: grappler } } : level));
    const fighter = automated('fighter', 4, {
      baseScores: { str: 12, dex: 14, con: 13, int: 10, wis: 12, cha: 8 },
      classes: [{ class: refOf('class', 'fighter'), subclass: null, levels: fighterLevels, spellsKnown: [] }],
    });
    const group = blocksOf(inputOf(fighter), 'features', `features:${grappler.entryId}`);
    const details = group.flatMap((block) => (block.kind === 'list' ? block.items.map((item) => item.detail) : []));
    expect(details).toEqual(['Grappler not working, needs Strength 13']);
  });

  it('leaves the stored spells of a pick whose requirement fails off the printed sheet', () => {
    const riteKeeper = refOf('feat', 'rite-keeper');
    const spellsKey = `${refOf('feature', 'rite-keeper-wizard').entryId}#rites`;
    const fighterLevels = levels(4).map((level) => (level.characterLevel === 4 ? { ...level, improvement: { kind: 'feat' as const, feat: riteKeeper } } : level));
    const working = inputOf(
      automated('fighter', 4, {
        baseScores: { str: 15, dex: 14, con: 13, int: 13, wis: 12, cha: 8 },
        classes: [{ class: refOf('class', 'fighter'), subclass: null, levels: fighterLevels, spellsKnown: [] }],
        picks: { [`${riteKeeper.entryId}#option`]: ['rite-keeper-wizard'], [spellsKey]: ['detect-magic'] },
      }),
    );
    expect(spellRowsOf(working).map((row) => row[1])).toContain('Detect Magic');
    const lapsed = inputOf({ ...working.character, overrides: { ...working.character.overrides, abilityScores: { int: 12 } } });
    expect(lapsed.sheet?.lapsedRows.spells).toEqual(new Set([`${spellsKey}:detect-magic`]));
    expect(lapsed.character.spells.map((spell) => spell.name)).not.toContain('Detect Magic');
    expect(spellRowsOf(lapsed).map((row) => row[1])).not.toContain('Detect Magic');
  });

  describe("a cleric's whole spell list", () => {
    it('prints every spell the cleric can prepare, the domain spells ticked and the rest with an empty box', () => {
      const input = inputOf(cleric(5));
      const rows = spellRowsOf(input);
      expect(input.sheet?.listSpells.length).toBeGreaterThan(30);
      expect(rows.map(([, name]) => name).sort()).toEqual([...new Set(input.sheet?.listSpells.map(({ name }) => name))].sort());
      expect(rows.filter(([prepared]) => prepared === 'double')).toEqual([
        ['double', 'Bless', 'Life'],
        ['double', 'Cure Wounds', 'Life'],
        ['double', 'Lesser Restoration', 'Life'],
        ['double', 'Spiritual Weapon', 'Life'],
        ['double', 'Beacon of Hope', 'Life'],
        ['double', 'Revivify', 'Life'],
      ]);
      expect(rows.filter(([prepared]) => prepared !== 'double').every(([prepared, , from]) => prepared === 'empty' && from === 'Cleric')).toBe(true);
      expect(blocksOf(input, 'spells', 'spells:4')).toEqual([]);
      const [guidingBolt] = blocksOf(input, 'spells', 'spells:1').flatMap((block) =>
        block.kind === 'table' ? block.rows.filter((tableRow) => tableRow.cells.some((cell) => cell.kind === 'text' && cell.text === 'Guiding Bolt')) : [],
      );
      expect(guidingBolt?.cells.slice(3).map((cell) => (cell.kind === 'text' ? cell.text : cell.mark))).toEqual([
        '1 action',
        '120 feet',
        'V, S',
        '1 round',
        '+4 to hit · 4d6 radiant · +1d6 per slot level',
      ]);
    });

    it('prints a prepared list spell and a spell the player added once each, with an empty box like the rest', () => {
      const command = { ...listCopy('command', true), id: 'player-command' };
      const input = inputOf(cleric(5, { spells: [listCopy('guiding-bolt', true), command] }));
      expect(input.character.spells.map(({ id }) => id)).toEqual(expect.arrayContaining([listSpellId('guiding-bolt'), 'player-command']));
      const rows = spellRowsOf(input);
      expect(rows.filter(([, name]) => name === 'Guiding Bolt')).toEqual([['empty', 'Guiding Bolt', 'Cleric']]);
      expect(rows.filter(([, name]) => name === 'Command')).toEqual([['empty', 'Command', 'Cleric']]);
    });

    it('names the class a prepared spell counts for in a multiclass, and the list classes of any other row', () => {
      const druidLevels: BuildLevel[] = [{ characterLevel: 2, hitPoints: { kind: 'average' }, improvement: null }];
      const classes = [
        { class: refOf('class', 'cleric'), subclass: null, levels: levels(1), spellsKnown: [] },
        { class: refOf('class', 'druid'), subclass: null, levels: druidLevels, spellsKnown: [] },
      ];
      const spells = [
        { ...listCopy('cure-wounds', true), countsFor: refOf('class', 'druid').entryId },
        { ...listCopy('detect-magic', false), notes: 'Mine' },
      ];
      const rows = spellRowsOf(inputOf({ ...automated('cleric', 2, { classes }), spells }));
      const fromOf = (name: string) => rows.filter(([, found]) => found === name).map(([, , from]) => from);
      expect(fromOf('Cure Wounds')).toEqual(['Druid']);
      expect(fromOf('Detect Magic')).toEqual(['Cleric · Druid']);
      expect(fromOf('Healing Word')).toEqual(['Cleric · Druid']);
      expect(fromOf('Bless')).toEqual(['Cleric']);
      expect(fromOf('Entangle')).toEqual(['Druid']);
    });

    it("names the class a spellbook spell counts for in a multiclass, else the book's class, and a domain spell its source", () => {
      const wizardId = refOf('class', 'wizard').entryId;
      const wizardLevels: BuildLevel[] = [{ characterLevel: 2, hitPoints: { kind: 'average' }, improvement: null }];
      const classes = [
        { class: refOf('class', 'cleric'), subclass: refOf('subclass', 'life'), levels: levels(1), spellsKnown: [] },
        { class: refOf('class', 'wizard'), subclass: null, levels: wizardLevels, spellsKnown: ['detect-magic', 'shield'] },
      ];
      const bookRow = (slug: string, countsFor: string | null): Spell => ({
        ...listCopy(slug, true),
        id: `${wizardId}#spellsKnown:${slug}`,
        source: `${wizardId}#spellsKnown`,
        countsFor,
      });
      const spells = [bookRow('detect-magic', refOf('class', 'cleric').entryId), bookRow('shield', null)];
      const rows = spellRowsOf(inputOf({ ...automated('cleric', 2, { classes }), spells }));
      const fromOf = (name: string) => rows.filter(([, found]) => found === name).map(([, , from]) => from);
      expect(fromOf('Detect Magic')).toEqual(['Cleric']);
      expect(fromOf('Shield')).toEqual(['Wizard']);
      expect(fromOf('Bless')).toEqual(['Life']);
    });

    it('names the list spells of a spell set that are not stored', () => {
      const spellSets = [{ id: 'set-1', name: 'Morning', spellIds: [listSpellId('guiding-bolt'), listSpellId('sanctuary'), listSpellId('no-such-spell'), 'gone'] }];
      const [list] = blocksOf(inputOf(cleric(5, { spells: [listCopy('guiding-bolt', true)], spellSets })), 'spells', 'sets');
      expect(list?.kind === 'list' && list.items).toEqual([{ text: 'Morning', detail: 'Guiding Bolt, Sanctuary' }]);
    });

    it('flows a level 17 list over more than one page with every spell on it', () => {
      const input = inputOf(cleric(17));
      expect(input.sheet?.spellcasting[0]?.listUpTo).toBe(9);
      const names = spellRowsOf(input).map(([, name = '']) => name);
      expect(names).toHaveLength(input.sheet?.listSpells.length ?? 0);
      expect(names.length).toBeGreaterThan(90);
      const pages = layoutDocument(buildPrintDocument(input, { pages: ['spells'] }), { width: (value, _font, size) => value.length * size * 0.25 }, {
        style: { headingScale: 1 },
        notices: [],
      });
      expect(pages.length).toBeGreaterThan(1);
      const texts = new Set(pages.flat().flatMap((op) => (op.kind === 'text' ? [op.text] : [])));
      expect(names.filter((name) => !texts.has(name))).toEqual([]);
    });

    it("leaves a wizard's and a manual character's spells as they are", () => {
      const book = ['shield', 'magic-missile', 'sleep'];
      const wizard = inputOf(automated('wizard', 1, { classes: [{ class: refOf('class', 'wizard'), subclass: null, levels: levels(1), spellsKnown: book }] }));
      expect(wizard.sheet?.listSpells).toEqual([]);
      expect(spellRowsOf(wizard).map(([prepared, name]) => [prepared, name])).toEqual([
        ['empty', 'Magic Missile'],
        ['empty', 'Shield'],
        ['empty', 'Sleep'],
      ]);
      expect(spellRowsOf(manualInput(manual(), { library: rules.library }))).toEqual([['empty', 'Shield', '']]);
    });
  });
});
