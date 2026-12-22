import { describe, expect, it } from 'vitest';
import { actionGroups } from '@/actions/actionsView';
import { sheetRulesProps } from '@/characters/sheetRulesProps';
import { NO_STORED_NAMES } from '@/characters/automationText';
import { stateBenefitsText } from '@/characters/stateText';
import type { Rules } from '@/creation/draftBuild';
import { newBuild, newCharacter, type BuildLevel, type Character } from '@/domain/character';
import type { Effect } from '@/domain/effects';
import type { Item } from '@/domain/inventory';
import { libraryOf } from '@/domain/library';
import { FEATS_RULE_ID, type EntryType, type FeatureEntry, type LibraryEntry } from '@/domain/pack';
import { i18n } from '@/i18n/i18n';
import { coreRules, refIn } from '@/levelup/testRules';
import { buildPrintDocument } from '@/print/printDocument';
import { printInputOf } from '@/print/printInput';
import { PRINT_PAGES } from '@/print/sheetModel';
import { derive, type AutomatedCharacter, type Sheet } from './derive';
import { materialize } from './materialize';
import { TEST_FEATS_RULE_ID, testItem, testName } from './testLibrary';

const t = i18n.t;
const core = coreRules();

function feature(slug: string, name: string, owner: { type: 'subclass'; slug: string }, level: number, effects: Effect[]): LibraryEntry {
  const id = `book:feature:${slug}`;
  const entry: FeatureEntry = {
    id,
    name,
    edition: '2014',
    source: { book: 'Test book', page: 1 },
    facts: [],
    text: [],
    rule: null,
    effects,
    owner,
    level,
    parent: null,
    requires: null,
  };
  return { id, packId: 'book', type: 'feature', entry };
}

function subclass(slug: string, name: string, className: string): LibraryEntry {
  const id = `book:subclass:${slug}`;
  return {
    id,
    packId: 'book',
    type: 'subclass',
    entry: { id, name, edition: '2014', source: { book: 'Test book', page: 1 }, facts: [], text: [], rule: null, class: className, title: name, effects: [], spellcasting: null },
  };
}

const spellweave = [
  subclass('spellweave', 'Spellweave', 'wizard'),
  feature('spellweave-weave-dance', 'Weave Dance', { type: 'subclass', slug: 'spellweave' }, 2, [
    { kind: 'resource', id: 'weave-dance', name: 'Weave Dance', max: { kind: 'fixed', value: 2 }, recovery: { on: 'shortRest', amount: { kind: 'all' } } },
    { kind: 'state', id: 'dance', name: 'Weave Dance', lasts: '10 rounds', when: 'lightOrNoArmorNoShield', endsOn: ['incapacitated'] },
    { kind: 'action', type: 'bonus', uses: '#weave-dance', starts: '#dance' },
    { kind: 'advantage', on: 'skill', skill: 'athletics', state: '#dance' },
  ]),
];
const ironwill = [
  subclass('ironwill', 'Ironwill', 'fighter'),
  feature('ironwill-battle-focus', 'Battle Focus', { type: 'subclass', slug: 'ironwill' }, 3, [
    { kind: 'resource', id: 'battle-focus', name: 'Battle Focus', max: { kind: 'fixed', value: 2 }, recovery: { on: 'longRest', amount: { kind: 'all' }, onShortRest: null } },
    { kind: 'state', id: 'focus', name: 'Battle Focus', lasts: '1 round' },
    { kind: 'action', type: 'bonus', uses: '#battle-focus', starts: '#focus' },
    { kind: 'advantage', on: 'attack', weapon: 'melee', state: '#focus' },
    { kind: 'advantage', on: 'attack', weapon: 'ranged', state: '#focus' },
  ]),
];

const entries = [...core.entries, ...spellweave, ...ironwill];
const rules: Rules = { entries, library: libraryOf(entries, [FEATS_RULE_ID, TEST_FEATS_RULE_ID]) };
const { library } = rules;
const ref = (type: EntryType, slug: string) => refIn(rules, type, slug);
const stateKey = (slug: string, id: string) => `${ref('feature', slug).entryId}#${id}`;
const raging = stateKey('rage', 'raging');
const dance = stateKey('spellweave-weave-dance', 'dance');
const focus = stateKey('ironwill-battle-focus', 'focus');

function levels(count: number): BuildLevel[] {
  return Array.from({ length: count }, (_, index) => ({
    characterLevel: index + 1,
    hitPoints: index === 0 ? { kind: 'max' } : { kind: 'average' },
    improvement: null,
  }));
}

interface Hero {
  className: string;
  subclass?: string;
  count?: number;
  race?: string;
  subrace?: string;
  states?: string[];
}

function hero({ className, subclass: subclassSlug, count = 1, race = 'human', subrace, states = [] }: Hero): AutomatedCharacter {
  return {
    ...newCharacter({ id: 'hero', campaignId: 'k1', name: testName('Hero'), now: 1 }),
    states,
    build: {
      ...newBuild({ str: 16, dex: 14, con: 14, int: 12, wis: 10, cha: 10 }),
      race: { race: ref('race', race), subrace: subrace === undefined ? null : ref('subrace', subrace), label: null },
      classes: [
        {
          class: ref('class', className),
          subclass: subclassSlug === undefined ? null : ref('subclass', subclassSlug),
          levels: levels(count),
          spellsKnown: [],
        },
      ],
    },
  };
}

const worn = (...slugs: string[]): Item[] => slugs.map((slug) => testItem(library, slug, 'hero', true, { attuned: true }));

function propsOf(character: AutomatedCharacter, items: readonly Item[] = []) {
  const stored = materialize(character, library, items);
  const sheet = derive({ ...character, ...stored, build: character.build }, library, items);
  const edits = { override: () => undefined, editBuild: () => undefined };
  return { sheet, props: sheetRulesProps({ library, entries, sheet, context: { library, items }, missing: [], storedNames: NO_STORED_NAMES }, { ...stored, build: character.build }, t, edits) };
}

const markersOf = (sheet: Sheet) => sheet.advantages.map(({ kind, on, ability, skill, weapon, against, source }) => ({ kind, on, ability, skill, weapon, against, source: source.name }));

function printedFields(character: Character, items: readonly Item[] = []) {
  const input = printInputOf({ character, items, notes: [], companions: [], library, packs: [], levelling: 'milestone', t });
  const document = buildPrintDocument(input, { pages: PRINT_PAGES });
  const combat = document.pages.find((page) => page.id === 'main')?.sections.find((section) => section.id === 'combat');
  return Object.fromEntries((combat?.blocks ?? []).flatMap((block) => (block.kind === 'entries' ? block.entries.map((entry) => [entry.label, entry.text]) : [])));
}

describe("a dwarf's saves against poison (SRD 5.1 p. 3, Dwarven Resilience)", () => {
  it('lists the advantage once, from the first source, and never changes the save', () => {
    const dwarf = hero({ className: 'fighter', race: 'dwarf', subrace: 'hill-dwarf' });
    const sheet = derive(dwarf, library, worn('belt-of-dwarvenkind'));
    expect(markersOf(sheet).filter((marker) => marker.against === 'against poison')).toEqual([
      { kind: 'advantage', on: 'save', ability: null, skill: null, weapon: null, against: 'against poison', source: 'Dwarven Resilience' },
    ]);
    expect(markersOf(sheet)).toContainEqual({
      kind: 'advantage',
      on: 'skill',
      ability: null,
      skill: 'persuasion',
      weapon: null,
      against: 'to interact with dwarves',
      source: 'Belt of Dwarvenkind',
    });
    expect(sheet.saves.con.bonuses).toEqual([]);
  });

  it('shows a muted line under the saves and no tag on any save', () => {
    const { props } = propsOf(hero({ className: 'fighter', race: 'dwarf', subrace: 'hill-dwarf' }));
    expect(props.abilities.advantages).toEqual(['Advantage on saves against poison · From Dwarven Resilience']);
    expect(Object.values(props.abilities.saves).map((save) => save.tags)).toEqual([[], [], [], [], [], []]);
  });

  it('prints it in the Advantage field after the immunities', () => {
    const fields = printedFields(hero({ className: 'fighter', race: 'dwarf', subrace: 'hill-dwarf' }));
    expect(fields['Advantage:']).toBe('Saves against poison');
  });
});

describe('a hollow elf in daylight (Daylight Glare)', () => {
  const hollowElf = hero({ className: 'rogue', race: 'elf', subrace: 'hollow-elf' });

  it('gives disadvantage on attacks and on Investigation that relies on sight, as text conditions', () => {
    const { sheet, props } = propsOf(hollowElf);
    expect(markersOf(sheet).filter((marker) => marker.kind === 'disadvantage')).toEqual([
      { kind: 'disadvantage', on: 'attack', ability: null, skill: null, weapon: null, against: 'in bright daylight', source: 'Daylight Glare' },
      {
        kind: 'disadvantage',
        on: 'skill',
        ability: null,
        skill: 'investigation',
        weapon: null,
        against: 'that rely on sight, in bright daylight',
        source: 'Daylight Glare',
      },
    ]);
    expect(props.skills.advantages).toEqual(['Disadvantage on Investigation checks that rely on sight, in bright daylight · From Daylight Glare']);
    expect(props.skills.skills.investigation.tags).toEqual([]);
    expect(props.abilities.advantages).toEqual(['Advantage on saves against being charmed · From Fey Ancestry']);
  });

  it('puts the attack line under the attacks on the Actions tab', () => {
    const { sheet } = propsOf(hollowElf);
    const [action] = actionGroups(sheet, [], t);
    expect(action?.notes).toEqual({
      after: `attack:${String(sheet.attacks.length - 1)}`,
      lines: ['Disadvantage on attacks in bright daylight · From Daylight Glare'],
    });
    expect(action?.rows.map((row) => row.key)).toContain(action?.notes?.after);
  });

  it('prints a Disadvantage field', () => {
    expect(printedFields(hollowElf)['Disadvantage:']).toBe('Attacks in bright daylight · Investigation checks that rely on sight, in bright daylight');
  });
});

describe('a raging barbarian (SRD 5.1 p. 8, Rage)', () => {
  it('has advantage on Strength checks and saves only while raging, and not in heavy armour', () => {
    const strength = (sheet: Sheet) => markersOf(sheet).filter((marker) => marker.ability === 'str');
    expect(strength(derive(hero({ className: 'barbarian' }), library, []))).toEqual([]);
    expect(strength(derive(hero({ className: 'barbarian', states: [raging] }), library, []))).toEqual([
      { kind: 'advantage', on: 'check', ability: 'str', skill: null, weapon: null, against: null, source: 'Rage' },
      { kind: 'advantage', on: 'save', ability: 'str', skill: null, weapon: null, against: null, source: 'Rage' },
    ]);
    expect(strength(derive(hero({ className: 'barbarian', states: [raging] }), library, worn('plate-armor')))).toEqual([]);
  });

  it('tags Athletics and the Strength save, and names the source on their lines', () => {
    const { props } = propsOf(hero({ className: 'barbarian', states: [raging] }));
    expect(props.skills.skills.athletics.tags).toEqual(['Advantage']);
    expect(props.skills.skills.athletics.text).toBe('Advantage from Rage');
    expect(props.skills.skills.acrobatics.tags).toEqual([]);
    expect(props.abilities.saves.str.tags).toEqual(['Advantage']);
    expect(props.abilities.saves.str.text).toBe('Save from Barbarian · Advantage from Rage');
    expect(props.skills.advantages).toEqual(['Advantage on Strength checks · From Rage']);
  });

  it('lists the advantage with what the rage gives', () => {
    const sheet = derive(hero({ className: 'barbarian' }), library, []);
    const rage = sheet.states.find((state) => state.id === raging);
    expect(rage === undefined ? null : stateBenefitsText(rage, t)).toBe(
      'Resistance to bludgeoning, piercing and slashing · Damage +2 with Strength melee weapons · Advantage on Strength checks and saves',
    );
  });

  it('puts Feral Instinct on the initiative line from 7th level', () => {
    expect(propsOf(hero({ className: 'barbarian', count: 6 })).props.combat.values.initiative.text).toBe('Dexterity +2');
    expect(propsOf(hero({ className: 'barbarian', count: 7 })).props.combat.values.initiative.text).toBe(
      'Dexterity +2 · Advantage from Feral Instinct',
    );
  });

  it('gives Reckless Attack its own state, whose attacks line shows only while it holds', () => {
    const notesOf = (states: string[]) => actionGroups(derive(hero({ className: 'barbarian', count: 2, states }), library, []), [], t)[0]?.notes;
    expect(notesOf([])).toBeNull();
    expect(notesOf([stateKey('reckless-attack', 'reckless')])?.lines).toEqual([
      'Advantage on melee weapon attacks using Strength · From Reckless Attack',
    ]);
  });
});

describe("the Weave Dance's Athletics", () => {
  it('holds only while dancing, with a tag on Athletics', () => {
    const dancer = (states: string[]) => hero({ className: 'wizard', subclass: 'spellweave', count: 2, states });
    expect(propsOf(dancer([])).props.skills.skills.athletics.tags).toEqual([]);
    const { props } = propsOf(dancer([dance]), worn('leather-armor'));
    expect(props.skills.skills.athletics.tags).toEqual(['Advantage']);
    expect(props.skills.skills.athletics.text).toBe('Advantage from Weave Dance');
    expect(propsOf(dancer([dance]), worn('chain-mail')).props.skills.skills.athletics.tags).toEqual([]);
  });
});

describe('Battle Focus', () => {
  it('reads as weapon attacks, under the attacks, while the state holds', () => {
    const ironwillOf = (states: string[]) => derive(hero({ className: 'fighter', subclass: 'ironwill', count: 3, states }), library, []);
    expect(ironwillOf([]).advantages).toEqual([]);
    expect(actionGroups(ironwillOf([focus]), [], t)[0]?.notes?.lines).toEqual(['Advantage on weapon attacks · From Battle Focus']);
  });
});

describe('Ember Brand', () => {
  it('gives a state its line starts, whose advantage holds only in it', () => {
    const paladin = (states: string[]) => derive(hero({ className: 'paladin', subclass: 'embers', count: 3, states }), library, []);
    const brand = stateKey('embers-channel-divinity-ember-brand', 'brand');
    expect(paladin([]).advantages.filter((marker) => marker.on === 'attack')).toEqual([]);
    expect(actionGroups(paladin([brand]), [], t)[0]?.notes?.lines).toEqual(['Advantage on attacks against the branded creature · From Channel Divinity: Ember Brand']);
    expect(paladin([]).actions.find((line) => line.name === 'Channel Divinity: Ember Brand')?.starts).toBe(brand);
  });
});
