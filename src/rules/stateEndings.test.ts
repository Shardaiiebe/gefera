import { describe, expect, it } from 'vitest';
import { actionGroups, activeParts, usable, type ActionRow } from '@/actions/actionsView';
import { gearUndo, gearUndoContext, undoAfter, undoChange, undoLabel } from '@/characters/undo';
import type { Rules } from '@/creation/draftBuild';
import { applyChange } from '@/domain/applyChange';
import { newBuild, newCharacter, type BuildLevel, type Character } from '@/domain/character';
import type { Effect } from '@/domain/effects';
import type { Item } from '@/domain/inventory';
import { libraryOf } from '@/domain/library';
import { FEATS_RULE_ID, type EntryType, type FeatureEntry, type LibraryEntry } from '@/domain/pack';
import { playStateOf } from '@/domain/play';
import { i18n } from '@/i18n/i18n';
import { coreRules, refIn } from '@/levelup/testRules';
import { printInputOf } from '@/print/printInput';
import { buildPrintDocument } from '@/print/printDocument';
import { PRINT_PAGES } from '@/print/sheetModel';
import { setCondition, type Condition } from './conditions';
import { derive, type AutomatedCharacter, type Sheet } from './derive';
import { materialize, materializeWithSheet } from './materialize';
import { heldEnd, startState } from './states';
import { TEST_FEATS_RULE_ID, testItem, testName } from './testLibrary';

const t = i18n.t;
const PACK = 'test-options';
const SOURCE = { book: 'Test options', page: null };
const core = coreRules();

function feature(slug: string, name: string, owner: string, level: number, parent: string | null, effects: Effect[]): LibraryEntry {
  const id = `${PACK}:feature:${slug}`;
  const entry: FeatureEntry = {
    id,
    name,
    edition: '2014',
    source: SOURCE,
    facts: [],
    text: [],
    rule: null,
    effects,
    owner: { type: 'subclass', slug: owner },
    level,
    parent,
    requires: null,
  };
  return { id, packId: PACK, type: 'feature', entry };
}

function subclass(slug: string, name: string, className: string): LibraryEntry {
  const id = `${PACK}:subclass:${slug}`;
  return {
    id,
    packId: PACK,
    type: 'subclass',
    entry: { id, name, edition: '2014', source: SOURCE, facts: [], text: [], rule: null, class: className, title: name, effects: [], spellcasting: null },
  };
}

const spellblade = [
  subclass('spellblade', 'Spellblade', 'wizard'),
  feature('spellblade-steel-dance', 'Steel Dance', 'spellblade', 2, null, [
    { kind: 'resource', id: 'steel-dance', name: 'Steel Dance', max: { kind: 'proficiencyBonus' }, recovery: { on: 'longRest', amount: { kind: 'all' }, onShortRest: null } },
    { kind: 'state', id: 'dance', name: 'Steel Dance', lasts: '2 minutes', when: 'lightOrNoArmorNoShield', endsOn: ['incapacitated'] },
    { kind: 'action', type: 'bonus', uses: '#steel-dance', starts: '#dance' },
    { kind: 'bonus', to: 'ac', value: { kind: 'fixed', value: 2 }, state: '#dance' },
    { kind: 'speed', mode: 'walk', bonus: { kind: 'fixed', value: 5 }, state: '#dance' },
  ]),
];
const antler = [
  subclass('antler', 'Path of the Antler', 'barbarian'),
  feature('antler-antler-shape', 'Antler Shape', 'antler', 3, null, [
    { kind: 'state', id: 'shape', name: 'Antler Shape', within: 'rage#raging', pick: { id: 'weapon', of: { type: 'feature', from: 'children' } } },
    { kind: 'action', type: 'free', starts: '#shape', state: 'rage#raging' },
  ]),
  feature('antler-antler-shape-gore', 'Antler Shape: Gore', 'antler', 3, 'antler-antler-shape', [
    { kind: 'naturalWeapon', name: 'Gore', damage: { dice: '1d6', type: 'piercing' }, magical: 5 },
  ]),
];
const zephyr = [
  subclass('zephyr', 'The Zephyr', 'warlock'),
  feature('zephyr-wind-gift', 'Wind Gift', 'zephyr', 5, null, [
    { kind: 'resource', id: 'wind-gift', name: 'Wind Gift', max: { kind: 'proficiencyBonus' }, recovery: { on: 'longRest', amount: { kind: 'all' }, onShortRest: null } },
    { kind: 'state', id: 'flight', name: 'Wind Gift', lasts: '1 minute' },
    { kind: 'action', type: 'bonus', uses: '#wind-gift', starts: '#flight' },
    { kind: 'speed', mode: 'fly', set: 40, state: '#flight' },
  ]),
];

const entries = [...core.entries, ...spellblade, ...antler, ...zephyr];
const rules: Rules = { entries, library: libraryOf(entries, [FEATS_RULE_ID, TEST_FEATS_RULE_ID]) };
const { library } = rules;
const ref = (type: EntryType, slug: string) => refIn(rules, type, slug);
const stateKey = (slug: string, id: string) => `${ref('feature', slug).entryId}#${id}`;
const song = stateKey('spellblade-steel-dance', 'dance');
const raging = stateKey('rage', 'raging');
const form = stateKey('antler-antler-shape', 'shape');
const flight = stateKey('zephyr-wind-gift', 'flight');
const wings = stateKey('dragon-wings', 'wings');

function levels(count: number): BuildLevel[] {
  return Array.from({ length: count }, (_, index) => ({
    characterLevel: index + 1,
    hitPoints: index === 0 ? { kind: 'max' } : { kind: 'average' },
    improvement: null,
  }));
}

function hero(className: string, subclassSlug: string | null, count: number, play: Partial<Character> = {}, picks: Record<string, string[]> = {}): AutomatedCharacter {
  return {
    ...newCharacter({ id: 'hero', campaignId: 'k1', name: testName('Hero'), now: 1 }),
    ...play,
    build: {
      ...newBuild({ str: 16, dex: 14, con: 14, int: 16, wis: 10, cha: 14 }),
      race: { race: ref('race', 'human'), subrace: null, label: null },
      classes: [
        {
          class: ref('class', className),
          subclass: subclassSlug === null ? null : ref('subclass', subclassSlug),
          levels: levels(count),
          spellsKnown: [],
        },
      ],
      picks,
    },
  };
}

const worn = (...slugs: string[]): Item[] => slugs.map((slug) => testItem(library, slug, 'hero', true));
const stateIn = (sheet: Sheet, key: string) => sheet.states.find((state) => state.id === key);
const rowsOf = (character: Character, items: readonly Item[]) => {
  const { character: stored, sheet } = materializeWithSheet(character, library, items);
  if (sheet === null) {
    throw new Error('The hero is filled in from the rules.');
  }
  return actionGroups(sheet, stored.resources, t).flatMap((group) => group.rows);
};
const rowNamed = (rows: readonly ActionRow[], name: string) => {
  const row = rows.find((candidate) => candidate.name === name);
  if (row === undefined) {
    throw new Error(`No line ${name}.`);
  }
  return row;
};

// A condition switched on the Conditions card: a play change the sheet saves with the library, and its Undo.
function withCondition(character: Character, condition: Condition, items: readonly Item[]) {
  const change = { field: 'play', value: playStateOf(setCondition(character, condition, true)) } as const;
  const after = applyChange(character, change, { library, items });
  const undo = undoAfter(character, change, { kind: 'conditions' });
  if (undo === null) {
    throw new Error('A condition change can be undone.');
  }
  return { after, undone: applyChange(after, undoChange(undo), { library, items }) };
}

describe('heldEnd', () => {
  const at = (conditions: Condition[], current = 5) => ({ conditions, hitPoints: { current, max: 10, temporary: 0 } });

  it('counts every incapacitating condition as incapacitated, and only the condition as unconscious', () => {
    expect(heldEnd(['incapacitated'], at(['stunned']))).toBe('incapacitated');
    expect(heldEnd(['incapacitated'], at(['poisoned', 'prone']))).toBeNull();
    expect(heldEnd(['unconscious'], at(['stunned']))).toBeNull();
    expect(heldEnd(['unconscious'], at(['unconscious']))).toBe('unconscious');
    expect(heldEnd(['unconscious'], at([], 0))).toBeNull();
    expect(heldEnd(['unconscious', 'zeroHitPoints'], at([], 0))).toBe('zeroHitPoints');
    expect(heldEnd([], at(['unconscious'], 0))).toBeNull();
  });
});

describe('the Steel Dance ends in medium or heavy armour or with a shield', () => {
  const singer = (play: Partial<Character> = {}) => hero('wizard', 'spellblade', 2, play);

  it('holds in light armour and gives its armour class', () => {
    const calm = derive(singer(), library, worn('leather-armor'));
    const singing = derive(singer({ states: [song] }), library, worn('leather-armor'));
    expect(stateIn(singing, song)).toMatchObject({ active: true, lasts: '2 minutes', stop: null });
    expect(singing.armorClass.value).toBe(calm.armorClass.value + 2);
  });

  it.each([
    ['chain mail', ['chain-mail']],
    ['a breastplate', ['breastplate']],
    ['a shield', ['leather-armor', 'shield']],
  ])('ends with %s, and the key is dropped, so taking it off does not bring it back', (_, slugs) => {
    const sheet = derive(singer({ states: [song] }), library, worn(...slugs));
    expect(stateIn(sheet, song)).toMatchObject({ active: false, stop: { kind: 'needs', when: 'lightOrNoArmorNoShield' } });
    expect(sheet.armorClass.value).toBe(derive(singer(), library, worn(...slugs)).armorClass.value);
    const equipped = materialize(singer({ states: [song] }), library, worn(...slugs));
    expect(equipped.states).toEqual([]);
    expect(stateIn(derive({ ...singer(), ...equipped, build: singer().build }, library, []), song)?.active).toBe(false);
  });

  it('comes back as it was with Undo of equipping the shield', () => {
    const shield = testItem(library, 'shield', 'hero');
    const carried = [...worn('leather-armor'), shield];
    const singing = materialize(singer({ states: [song] }), library, carried);
    const spent = { ...singing, resources: singing.resources.map((resource) => ({ ...resource, used: 1 })) };
    const undo = gearUndo(spent, shield, 'equipped');
    const equipped = carried.map((item) => (item.id === shield.id ? { ...item, equipped: true } : item));
    const after = materialize(spent, library, equipped);
    expect(after.states).toEqual([]);
    expect(undoLabel(undo.action, t)).toBe('Undo equipping Shield');

    const undone = applyChange(after, undoChange(undo), gearUndoContext(undo, { library, items: equipped }));
    expect(undone).toEqual(spent);
    expect(undone.states).toEqual([song]);
  });

  it('shows no Use in heavy armour and says why', () => {
    const row = rowNamed(rowsOf(singer(), worn('chain-mail')), 'Steel Dance');
    expect(row.blocked).toEqual({ kind: 'needs', when: 'lightOrNoArmorNoShield' });
    expect(row.details).toEqual(['Needs light or no armour and no shield']);
    expect(usable(row)).toBe(false);
    const free = rowNamed(rowsOf(singer(), worn('leather-armor')), 'Steel Dance');
    expect([free.blocked, free.details, usable(free)]).toEqual([null, [], true]);
  });

  it('ends when incapacitated, and Undo of the condition brings it back', () => {
    const items = worn('leather-armor');
    const singing = materialize(singer({ states: [song] }), library, items);
    const { after, undone } = withCondition(singing, 'stunned', items);
    expect(after.states).toEqual([]);
    expect(undone.states).toEqual([song]);
    expect(undone.conditions).toEqual([]);
    const row = rowNamed(rowsOf(after, items), 'Steel Dance');
    expect([row.details, usable(row)]).toEqual([['Not while incapacitated'], false]);
  });

  it('reads "Active · 2 minutes" on its line', () => {
    const row = rowNamed(rowsOf(singer({ states: [song] }), worn('leather-armor')), 'Steel Dance');
    expect(row.starts === null ? null : activeParts(row.starts, t)).toEqual(['Active', '2 minutes']);
  });
});

describe("Dragon Wings can't be manifested in armour unless it is made for them (SRD 5.1 p. 45)", () => {
  const sorcerer = (play: Partial<Character> = {}) => hero('sorcerer', 'draconic', 14, play);
  const madeFor = (slug: string, keys: string[]) => testItem(library, slug, 'hero', true, { madeFor: keys });
  const flying = (sheet: Sheet) => sheet.speeds.find((speed) => speed.mode === 'fly')?.value ?? null;

  it('starts without armour or with only a shield, and gives a flying speed equal to the walking speed', () => {
    for (const items of [[], worn('shield')]) {
      const free = rowNamed(rowsOf(sorcerer(), items), 'Dragon Wings');
      expect([free.blocked, free.details, usable(free)]).toEqual([null, [], true]);
      const flown = derive(sorcerer({ states: [wings] }), library, items);
      expect(stateIn(flown, wings)).toMatchObject({ active: true, stop: null, unlessMadeFor: true });
      expect(flying(flown)).toBe(30);
    }
  });

  it('shows no Use in body armour and says why', () => {
    const row = rowNamed(rowsOf(sorcerer(), worn('leather-armor')), 'Dragon Wings');
    expect(row.blocked).toEqual({ kind: 'needs', when: 'noArmor' });
    expect(row.details).toEqual(['Needs no armour']);
    expect(usable(row)).toBe(false);
  });

  it('ends when body armour is equipped, and the key is dropped', () => {
    const sheet = derive(sorcerer({ states: [wings] }), library, worn('chain-mail'));
    expect(stateIn(sheet, wings)).toMatchObject({ active: false, stop: { kind: 'needs', when: 'noArmor' } });
    expect(flying(sheet)).toBeNull();
    expect(materialize(sorcerer({ states: [wings] }), library, worn('chain-mail')).states).toEqual([]);
  });

  it('holds in armour made for the wings, which neither blocks Use nor ends them', () => {
    const items = [madeFor('chain-mail', [wings]), ...worn('shield')];
    const row = rowNamed(rowsOf(sorcerer(), items), 'Dragon Wings');
    expect([row.blocked, usable(row)]).toEqual([null, true]);
    const flown = derive(sorcerer({ states: [wings] }), library, items);
    expect(stateIn(flown, wings)).toMatchObject({ active: true, stop: null });
    expect(flown.speeds).toEqual(derive(sorcerer({ states: [wings] }), library, []).speeds);
    expect(materialize(sorcerer({ states: [wings] }), library, items).states).toEqual([wings]);
  });

  it('still ends when other armour is worn too, or the armour is made for another state', () => {
    const both = derive(sorcerer({ states: [wings] }), library, [madeFor('chain-mail', [wings]), ...worn('leather-armor')]);
    expect(stateIn(both, wings)?.stop).toEqual({ kind: 'needs', when: 'noArmor' });
    const other = derive(sorcerer({ states: [wings] }), library, [madeFor('chain-mail', [song])]);
    expect(stateIn(other, wings)?.stop).toEqual({ kind: 'needs', when: 'noArmor' });
  });

  it('gives no exception to a state whose armour need has none (the Steel Dance)', () => {
    const singer = hero('wizard', 'spellblade', 2, { states: [song] });
    const sheet = derive(singer, library, [madeFor('chain-mail', [song])]);
    expect(stateIn(sheet, song)).toMatchObject({ active: false, unlessMadeFor: false, stop: { kind: 'needs', when: 'lightOrNoArmorNoShield' } });
  });
});

describe('the rage ends when knocked unconscious (SRD 5.1 p. 8), and Antler Shape with it', () => {
  const gore = 'antler-antler-shape-gore';
  const barbarian = (play: Partial<Character> = {}) => hero('barbarian', 'antler', 3, play);
  const inForm = () => materialize(barbarian({ states: [raging, form], statePicks: { [form]: gore } }), library, []);

  it('ends both states and the pick on the unconscious condition, and Undo brings them back', () => {
    const before = inForm();
    expect(before.states).toEqual([raging, form]);
    const { after, undone } = withCondition(before, 'unconscious', []);
    expect([after.states, after.statePicks]).toEqual([[], {}]);
    const sheet = derive({ ...after, build: barbarian().build }, library, []);
    expect(sheet.attacks.some((attack) => attack.source.kind === 'natural')).toBe(false);
    expect([undone.states, undone.statePicks]).toEqual([[raging, form], { [form]: gore }]);
  });

  it('keeps raging when stunned or at 0 hit points, as the book ends it only on unconscious', () => {
    expect(withCondition(inForm(), 'stunned', []).after.states).toEqual([raging, form]);
    const down = applyChange(inForm(), { field: 'play', value: { ...playStateOf(inForm()), hitPoints: { current: 0, temporary: 0 } } }, { library, items: [] });
    expect(down.states).toEqual([raging, form]);
  });

  it('reads "Active · 1 minute" on the Rage line', () => {
    const row = rowNamed(rowsOf(barbarian({ states: [raging] }), []), 'Rage');
    expect(row.starts === null ? null : activeParts(row.starts, t)).toEqual(['Active', '1 minute']);
  });
});

describe("the Ridgewalker's Wind mark needs no heavy armour", () => {
  const wind = (play: Partial<Character> = {}) =>
    hero('barbarian', 'ridgewalker', 3, play, { [`${ref('feature', 'ridgewalker-spirit-mark').entryId}#option`]: ['ridgewalker-spirit-mark-wind'] });

  it('is blocked in heavy armour while raging, and says why', () => {
    const plate = rowNamed(rowsOf(wind({ states: [raging] }), worn('plate-armor')), 'Spirit Mark: Wind');
    expect(plate.blocked).toEqual({ kind: 'needs', when: 'noHeavyArmor' });
    expect(plate.details).toEqual(['Needs no heavy armour']);
    const light = rowNamed(rowsOf(wind({ states: [raging] }), worn('leather-armor')), 'Spirit Mark: Wind');
    expect([light.blocked, light.details]).toEqual([null, []]);
  });
});

describe('the unarmed strike is a melee weapon attack (SRD 5.1 p. 95)', () => {
  const unarmed = (sheet: Sheet) => sheet.attacks.find((attack) => attack.source.kind === 'unarmed');

  it("takes the rage's +2", () => {
    const barbarian = (states: string[]) => derive(hero('barbarian', null, 1, { states }), library, []);
    expect(unarmed(barbarian([]))?.damage?.modifier).toBe(4);
    expect(unarmed(barbarian([raging]))?.damage?.modifier).toBe(6);
    const row = rowNamed(rowsOf(hero('barbarian', null, 1, { states: [raging] }), []), 'Unarmed strike');
    expect(row.details).toEqual(['+5 to hit', '6 bludgeoning']);
  });

  // SRD 5.1, Weapon Properties, Thrown: "you can throw the weapon to make a ranged attack".
  it("gives the rage's +2 to a javelin's melee line, not to its thrown line", () => {
    const rows = rowsOf(hero('barbarian', null, 1, { states: [raging] }), worn('javelin'));
    expect(rowNamed(rows, 'Javelin').details).toEqual(['+5 to hit', '1d6 + 5 piercing']);
    expect(rowNamed(rows, 'Javelin, thrown').details).toEqual(['+5 to hit', '1d6 + 3 piercing', '30/120 ft']);
  });

  it("doesn't take Dueling, which needs a melee weapon in one hand", () => {
    const fighter = hero('fighter', null, 1, {}, { [`${ref('feature', 'fighter-fighting-style').entryId}#option`]: ['fighter-fighting-style-dueling'] });
    const sheet = derive(fighter, library, worn('longsword'));
    expect(sheet.attacks.find((attack) => attack.source.kind === 'weapon')?.damage?.modifier).toBe(5);
    expect(unarmed(sheet)?.damage?.modifier).toBe(4);
  });
});

describe("the Zephyr's Wind Gift flight", () => {
  const warlock = (play: Partial<Character> = {}) => hero('warlock', 'zephyr', 5, play);

  it('starts a 1-minute state with a flying speed of 40 feet', () => {
    const calm = materialize(warlock(), library, []);
    const row = rowNamed(rowsOf(calm, []), 'Wind Gift');
    expect(row.starts).toMatchObject({ id: flight, name: 'Wind Gift', active: false, lasts: '1 minute' });
    const started = startState(calm, flight, row.costs.map(({ resource, amount }) => ({ id: resource.id, amount })));
    if (!started.ok) {
      throw new Error('Wind Gift has a use left.');
    }
    const flying = derive({ ...started.character, build: warlock().build }, library, []);
    expect(flying.speeds.map(({ mode, value }) => [mode, value])).toEqual([['fly', 40]]);
    expect(derive(warlock(), library, []).speeds).toEqual([]);
    const active = rowNamed(rowsOf(started.character, []), 'Wind Gift');
    expect(active.starts === null ? null : activeParts(active.starts, t)).toEqual(['Active', '1 minute']);
  });

  it('prints its duration first on its state line', () => {
    const input = printInputOf({ character: warlock(), items: [], notes: [], companions: [], library, packs: [], levelling: 'milestone', t });
    const combat = buildPrintDocument(input, { pages: PRINT_PAGES })
      .pages.find((page) => page.id === 'main')
      ?.sections.find((section) => section.id === 'combat');
    const entries = (combat?.blocks ?? []).flatMap((block) => (block.kind === 'entries' ? block.entries : []));
    expect(entries).toContainEqual({ label: 'Wind Gift:', text: '1 minute · Flying speed 40 ft', indent: 0 });
  });
});
