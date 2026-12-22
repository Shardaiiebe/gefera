import { describe, expect, it } from 'vitest';
import { activeParts, actionGroups, canChangePick } from '@/actions/actionsView';
import { stateOptionTexts } from '@/characters/stateText';
import { undoAfter, undoChange } from '@/characters/undo';
import type { Rules } from '@/creation/draftBuild';
import { applyChange } from '@/domain/applyChange';
import { newBuild, newCharacter, type BuildClass, type BuildLevel } from '@/domain/character';
import type { Effect } from '@/domain/effects';
import { libraryOf } from '@/domain/library';
import { FEATS_RULE_ID, type EntryType, type FeatureEntry, type LibraryEntry } from '@/domain/pack';
import { playStateOf } from '@/domain/play';
import { i18n } from '@/i18n/i18n';
import { coreRules, refIn } from '@/levelup/testRules';
import { buildPrintDocument } from '@/print/printDocument';
import { printInputOf } from '@/print/printInput';
import type { Ability } from './abilities';
import { derive, type AutomatedCharacter, type Sheet } from './derive';
import { materialize } from './materialize';
import { changeStatePick, endState, startState } from './states';
import { TEST_FEATS_RULE_ID, testName } from './testLibrary';

const t = i18n.t;
const PACK = 'test-options';
const SOURCE = { book: 'Test options', page: null };
const core = coreRules();
const children = { type: 'feature', from: 'children' } as const;
const perLevel = (before: string, after: string, at: number) => Array.from({ length: 20 }, (_, index) => (index + 1 < at ? before : after));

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

const omens = [
  subclass('omens', 'Circle of Omens', 'druid'),
  feature('omens-omen-form', 'Omen Form', 'omens', 2, null, [
    { kind: 'state', id: 'omen-form', name: 'Omen Form', lasts: '5 minutes', endsOn: ['incapacitated'], pick: { id: 'sign', of: children, change: 8 } },
    { kind: 'action', type: 'bonus', uses: 'wild-shape-cr-1-4-or-below-no-flying-or-swim-speed#wild-shape', starts: '#omen-form' },
  ]),
  feature('omens-omen-form-hawk', 'Omen Form: Hawk', 'omens', 2, 'omens-omen-form', [
    { kind: 'action', type: 'bonus', name: 'Hawk' },
    { kind: 'note', label: 'Hawk lightning damage', perLevel: perLevel('1d6 + Wisdom modifier', '2d6 + Wisdom modifier', 8) },
  ]),
  feature('omens-omen-form-moth', 'Omen Form: Moth', 'omens', 2, 'omens-omen-form', [{ kind: 'speed', mode: 'fly', set: 30, from: 8 }]),
  feature('omens-omen-form-spring', 'Omen Form: Spring', 'omens', 2, 'omens-omen-form', [
    { kind: 'note', label: 'Spring healing', perLevel: perLevel('1d4 + Wisdom modifier', '2d4 + Wisdom modifier', 8) },
  ]),
  feature('omens-many-omens', 'Many Omens', 'omens', 12, null, [
    { kind: 'resistance', damage: 'lightning', state: 'omens-omen-form#omen-form' },
    { kind: 'resistance', damage: 'thunder', state: 'omens-omen-form#omen-form' },
  ]),
];
const wyrm = [
  subclass('wyrm', 'Path of the Wyrm', 'barbarian'),
  feature('wyrm-wyrm-shape', 'Wyrm Shape', 'wyrm', 3, null, [
    { kind: 'state', id: 'shape', name: 'Wyrm Shape', within: 'rage#raging', pick: { id: 'weapon', of: children } },
    { kind: 'action', type: 'free', starts: '#shape', state: 'rage#raging' },
  ]),
  feature('wyrm-wyrm-shape-fangs', 'Wyrm Shape: Fangs', 'wyrm', 3, 'wyrm-wyrm-shape', [
    { kind: 'naturalWeapon', name: 'Fangs', damage: { dice: '1d10', type: 'piercing' }, magical: 5 },
    { kind: 'note', label: 'Fangs venom', perLevel: ['1d4 poison once per turn'] },
  ]),
  feature('wyrm-wyrm-shape-talons', 'Wyrm Shape: Talons', 'wyrm', 3, 'wyrm-wyrm-shape', [
    { kind: 'naturalWeapon', name: 'Talons', damage: { dice: '1d4', type: 'slashing' }, magical: 5 },
  ]),
  feature('wyrm-wyrm-shape-tail', 'Wyrm Shape: Tail', 'wyrm', 3, 'wyrm-wyrm-shape', [
    { kind: 'naturalWeapon', name: 'Tail', damage: { dice: '1d6', type: 'bludgeoning' }, reach: 15, magical: 5 },
    { kind: 'action', type: 'reaction', name: 'Tail' },
  ]),
];
const echo = [
  subclass('echo', 'Way of the Echo', 'monk'),
  feature('echo-echo-fists', 'Echo Fists', 'echo', 3, null, [
    { kind: 'state', id: 'fists', name: 'Echo Fists', lasts: '1 minute', endsOn: ['incapacitated'] },
    { kind: 'action', type: 'bonus', uses: 'ki#ki', amount: 2, starts: '#fists' },
    { kind: 'naturalWeapon', name: 'Echo fists', damage: { dice: 'martialArts', type: 'thunder' }, ability: ['dex', 'int'], reach: 15, magical: 7, unarmed: true, state: '#fists' },
  ]),
  feature('echo-resounding-echo', 'Resounding Echo', 'echo', 15, null, [
    { kind: 'action', type: 'bonus', uses: 'ki#ki', amount: 4, starts: 'echo-echo-fists#fists' },
  ]),
];

const entries = [...core.entries, ...omens, ...wyrm, ...echo];
const rules: Rules = { entries, library: libraryOf(entries, [FEATS_RULE_ID, TEST_FEATS_RULE_ID]) };
const ref = (type: EntryType, slug: string) => refIn(rules, type, slug);
const stateKey = (slug: string, id: string) => `${ref('feature', slug).entryId}#${id}`;
const omenForm = stateKey('omens-omen-form', 'omen-form');
const raging = stateKey('rage', 'raging');
const form = stateKey('wyrm-wyrm-shape', 'shape');
const fists = stateKey('echo-echo-fists', 'fists');

function levels(count: number): BuildLevel[] {
  return Array.from({ length: count }, (_, index) => ({
    characterLevel: index + 1,
    hitPoints: index === 0 ? { kind: 'max' } : { kind: 'average' },
    improvement: null,
  }));
}

interface Play {
  states?: string[];
  statePicks?: Record<string, string>;
  scores?: Record<Ability, number>;
}

function character(className: string, subclassSlug: string, count: number, { states = [], statePicks = {}, scores }: Play = {}): AutomatedCharacter {
  const buildClass: BuildClass = { class: ref('class', className), subclass: ref('subclass', subclassSlug), levels: levels(count), spellsKnown: [] };
  return {
    ...newCharacter({ id: 'hero', campaignId: 'k1', name: testName('Hero'), now: 1 }),
    states,
    statePicks,
    build: {
      ...newBuild(scores ?? { str: 15, dex: 14, con: 13, int: 10, wis: 15, cha: 8 }),
      race: { race: ref('race', 'human'), subrace: null, label: null },
      classes: [buildClass],
    },
  };
}

const sheetOf = (hero: AutomatedCharacter) => derive(hero, rules.library, []);
const stateOf = (sheet: Sheet, key: string) => sheet.states.find((state) => state.id === key);
const featureNames = (sheet: Sheet) => sheet.features.map((each) => each.name);
const actionNames = (sheet: Sheet) => sheet.actions.map((each) => each.name);
const naturalAttack = (sheet: Sheet, name: string) => sheet.attacks.find((attack) => attack.source.kind === 'natural' && attack.source.name === name);
const rowNamed = (hero: AutomatedCharacter, name: string) => {
  const sheet = sheetOf(hero);
  return actionGroups(sheet, materialize(hero, rules.library, []).resources, t)
    .flatMap((group) => group.rows)
    .find((row) => row.name === name);
};

describe("Omen Form's sign", () => {
  const hawk = 'omens-omen-form-hawk';
  const moth = 'omens-omen-form-moth';
  const druid = (count: number, play: Play = {}) => character('druid', 'omens', count, play);

  it('offers the three signs with what each gives, and holds none while the form is off', () => {
    const sheet = sheetOf(druid(8, { statePicks: { [omenForm]: hawk } }));
    expect(stateOf(sheet, omenForm)).toMatchObject({
      name: 'Omen Form',
      active: false,
      within: null,
      gives: [],
      pick: {
        options: [
          {
            slug: hawk,
            name: 'Hawk',
            gives: [
              { kind: 'action', type: 'bonus', name: 'Hawk' },
              { kind: 'note', label: 'Hawk lightning damage', value: '2d6 + Wisdom modifier' },
            ],
          },
          { slug: moth, name: 'Moth', gives: [{ kind: 'speed', mode: 'fly', set: 30, bonus: 0 }] },
          { slug: 'omens-omen-form-spring', name: 'Spring', gives: [{ kind: 'note', label: 'Spring healing', value: '2d4 + Wisdom modifier' }] },
        ],
        picked: null,
        change: true,
      },
    });
    expect(featureNames(sheet)).not.toContain('Omen Form: Hawk');
    expect(actionNames(sheet)).not.toContain('Hawk');
    expect(sheet.speeds).toEqual([]);
  });

  it('holds the picked sign as its own feature while the form is active', () => {
    const sheet = sheetOf(druid(2, { states: [omenForm], statePicks: { [omenForm]: hawk } }));
    expect(stateOf(sheet, omenForm)).toMatchObject({ active: true, pick: { picked: hawk } });
    expect(sheet.features.find((each) => each.name === 'Omen Form: Hawk')?.notes).toEqual([{ label: 'Hawk lightning damage', value: '1d6 + Wisdom modifier' }]);
    expect(featureNames(sheet)).not.toContain('Omen Form: Spring');
    expect(sheet.actions.filter((line) => line.name === 'Hawk').map((line) => line.type)).toEqual(['bonus']);
    expect(rowNamed(druid(2, { states: [omenForm], statePicks: { [omenForm]: hawk } }), 'Omen Form')?.starts?.active).toBe(true);
  });

  it('holds nothing for a form started without a pick, or with one that is no sign', () => {
    for (const statePicks of [{}, { [omenForm]: 'wyrm-wyrm-shape-fangs' }]) {
      const sheet = sheetOf(druid(2, { states: [omenForm], statePicks }));
      expect(stateOf(sheet, omenForm)).toMatchObject({ active: true, pick: { picked: null } });
      expect(featureNames(sheet).filter((name) => name.startsWith('Omen Form:'))).toEqual([]);
    }
  });

  it("gives the Moth's flying speed from 8th", () => {
    const mothAt = (count: number) => sheetOf(druid(count, { states: [omenForm], statePicks: { [omenForm]: moth } })).speeds;
    expect(mothAt(7)).toEqual([]);
    expect(mothAt(8).map(({ mode, value, source }) => [mode, value, source.name])).toEqual([['fly', 30, 'Circle of Omens']]);
  });

  it("keeps Many Omens' resistances on the form whatever the pick", () => {
    const resistances = (play: Play) => sheetOf(druid(12, play)).resistances.map((each) => each.damage);
    expect(resistances({ states: [omenForm], statePicks: { [omenForm]: moth } })).toEqual(['lightning', 'thunder']);
    expect(resistances({ states: [omenForm] })).toEqual(['lightning', 'thunder']);
    expect(resistances({ statePicks: { [omenForm]: moth } })).toEqual([]);
  });

  it("drops a stored pick once its state is off, and keeps the active one's", () => {
    expect(materialize(druid(2, { statePicks: { [omenForm]: hawk } }), rules.library, []).statePicks).toEqual({});
    expect(materialize(druid(2, { states: [omenForm], statePicks: { [omenForm]: hawk } }), rules.library, []).statePicks).toEqual({
      [omenForm]: hawk,
    });
  });

  it('reads "Active · Hawk · 5 minutes" on its line, and prints every sign as text', () => {
    const starts = rowNamed(druid(2, { states: [omenForm], statePicks: { [omenForm]: hawk } }), 'Omen Form')?.starts ?? null;
    expect(starts === null ? null : activeParts(starts, t)).toEqual(['Active', 'Hawk', '5 minutes']);
    const calm = stateOf(sheetOf(druid(8)), omenForm);
    expect(calm === undefined ? null : stateOptionTexts(calm, t)).toEqual([
      { name: 'Hawk', text: 'Bonus action: Hawk · Hawk lightning damage: 2d6 + Wisdom modifier' },
      { name: 'Moth', text: 'Flying speed 30 ft' },
      { name: 'Spring', text: 'Spring healing: 2d4 + Wisdom modifier' },
    ]);
    const young = stateOf(sheetOf(druid(2)), omenForm);
    expect(young === undefined ? null : stateOptionTexts(young, t)).toEqual([
      { name: 'Hawk', text: 'Bonus action: Hawk · Hawk lightning damage: 1d6 + Wisdom modifier' },
      { name: 'Moth', text: '' },
      { name: 'Spring', text: 'Spring healing: 1d4 + Wisdom modifier' },
    ]);
  });

  it('prints each sign on its own line under the Omen Form line, a name without text without its colon', () => {
    const printed = (count: number) => {
      const input = printInputOf({ character: druid(count), items: [], notes: [], companions: [], library: rules.library, packs: [], levelling: 'milestone', t });
      const combat = buildPrintDocument(input, { pages: ['main'] })
        .pages[0]?.sections.find((section) => section.id === 'combat');
      const entries = (combat?.blocks ?? []).flatMap((block) => (block.kind === 'entries' ? block.entries : []));
      const at = entries.findIndex((entry) => entry.label === 'Omen Form:');
      return entries.slice(at, at + 4);
    };
    expect(printed(8)).toEqual([
      { label: 'Omen Form:', text: '5 minutes', indent: 0 },
      { label: 'Hawk:', text: 'Bonus action: Hawk · Hawk lightning damage: 2d6 + Wisdom modifier', indent: 1 },
      { label: 'Moth:', text: 'Flying speed 30 ft', indent: 1 },
      { label: 'Spring:', text: 'Spring healing: 2d4 + Wisdom modifier', indent: 1 },
    ]);
    expect(printed(2)[2]).toEqual({ label: 'Moth', text: '', indent: 1 });
  });

  it('shows Change while the form holds from 8th', () => {
    const changeAt = (count: number, states: string[] = [omenForm]) => {
      const starts = rowNamed(druid(count, { states, statePicks: { [omenForm]: hawk } }), 'Omen Form')?.starts ?? null;
      return starts === null ? null : canChangePick(starts);
    };
    expect(changeAt(7)).toBe(false);
    expect(changeAt(8)).toBe(true);
    expect(changeAt(8, [])).toBe(false);
  });

  it('starts with its pick and changes it as play changes that Undo takes back', () => {
    const calm = materialize(druid(2), rules.library, []);
    const wildShape = calm.resources.find((resource) => resource.name === 'Wild Shape');
    const started = startState(calm, omenForm, wildShape === undefined ? [] : [{ id: wildShape.id, amount: 1 }], hawk);
    if (!started.ok || wildShape === undefined) {
      throw new Error('Wild Shape is left.');
    }
    const start = { field: 'play', value: playStateOf(started.character) } as const;
    const undoStart = undoAfter(calm, start, { kind: 'resource', name: 'Wild Shape' });
    const omened = applyChange(calm, start);
    expect([omened.states, omened.statePicks]).toEqual([[omenForm], { [omenForm]: hawk }]);
    expect(undoStart === null ? omened : applyChange(omened, undoChange(undoStart))).toEqual(calm);

    const change = { field: 'play', value: playStateOf(changeStatePick(omened, omenForm, moth)) } as const;
    const undoPick = undoAfter(omened, change, { kind: 'statePick', name: 'Omen Form' });
    const changed = applyChange(omened, change);
    expect(changed.statePicks).toEqual({ [omenForm]: moth });
    expect(changed.resources.find((resource) => resource.id === wildShape.id)?.used).toBe(1);
    expect(undoPick === null ? null : t('undo.statePick', { name: 'Omen Form' })).toBe('Undo changing Omen Form');
    expect(undoPick === null ? changed : applyChange(changed, undoChange(undoPick))).toEqual(omened);
  });
});

describe('Wyrm Shape', () => {
  const fangs = 'wyrm-wyrm-shape-fangs';
  const barbarian = (count: number, play: Play = {}) => character('barbarian', 'wyrm', count, play);
  const raged = (count: number, pick: string) => barbarian(count, { states: [raging, form], statePicks: { [form]: pick } });

  it('is a line in the rage that starts the form within it', () => {
    expect(rowNamed(barbarian(3), 'Wyrm Shape')).toBeUndefined();
    expect(rowNamed(barbarian(3, { states: [raging] }), 'Wyrm Shape')?.starts).toMatchObject({ id: form, active: false });
    expect(stateOf(sheetOf(barbarian(3)), form)?.within).toBe(raging);
  });

  it("is a weapon with Strength and the rage's damage, from Wyrm Shape", () => {
    // Strength 16 and proficiency +2; the rage adds 2 to Strength melee damage.
    const sheet = sheetOf(raged(3, fangs));
    expect(naturalAttack(sheet, 'Fangs')).toEqual({
      source: { kind: 'natural', name: 'Fangs', from: 'Wyrm Shape', unarmed: false },
      itemId: null,
      mode: 'melee',
      scopes: ['melee', 'strengthMelee'],
      ability: 'str',
      proficient: true,
      toHit: 5,
      damage: { dice: '1d10', versatile: null, modifier: 5, type: 'piercing' },
      range: null,
      reach: null,
      magical: false,
    });
    expect(sheet.features.find((each) => each.name === 'Wyrm Shape: Fangs')?.notes).toEqual([{ label: 'Fangs venom', value: '1d4 poison once per turn' }]);
    expect(rowNamed(raged(3, fangs), 'Fangs')?.details).toEqual(['+5 to hit', '1d10 + 5 piercing', 'From Wyrm Shape']);
    const starts = rowNamed(raged(3, fangs), 'Wyrm Shape')?.starts ?? null;
    expect(starts === null ? null : activeParts(starts, t)).toEqual(['Active', 'Fangs']);
  });

  it('never shows Change: the form is chosen each time you rage', () => {
    for (const count of [3, 20]) {
      const starts = rowNamed(raged(count, fangs), 'Wyrm Shape')?.starts ?? null;
      expect(starts === null ? null : [starts.active, canChangePick(starts)]).toEqual([true, false]);
    }
  });

  it('counts as magical from 5th, and the Tail has reach and its reaction', () => {
    expect(naturalAttack(sheetOf(raged(4, fangs)), 'Fangs')?.magical).toBe(false);
    expect(naturalAttack(sheetOf(raged(5, fangs)), 'Fangs')?.magical).toBe(true);
    const tail = sheetOf(raged(5, 'wyrm-wyrm-shape-tail'));
    expect(naturalAttack(tail, 'Tail')).toMatchObject({ reach: 15, magical: true, damage: { dice: '1d6', modifier: 5 } });
    expect(tail.actions.filter((line) => line.name === 'Tail').map((line) => line.type)).toEqual(['reaction']);
    // Proficiency +3 at 5th.
    expect(rowNamed(raged(5, 'wyrm-wyrm-shape-tail'), 'Tail')?.details).toEqual(['+6 to hit', '1d6 + 5 bludgeoning', 'Reach 15 ft', 'Magical', 'From Wyrm Shape']);
  });

  it('is off while the rage is, and ending the rage ends it with its pick', () => {
    const stray = sheetOf(barbarian(3, { states: [form], statePicks: { [form]: fangs } }));
    expect(stateOf(stray, form)).toMatchObject({ active: false, pick: { picked: null } });
    expect(naturalAttack(stray, 'Fangs')).toBeUndefined();
    expect(materialize(barbarian(3, { states: [form], statePicks: { [form]: fangs } }), rules.library, []).statePicks).toEqual({});

    const hero = raged(3, fangs);
    const ended = endState(hero, raging, sheetOf(hero).states);
    expect([ended.states, ended.statePicks]).toEqual([[], {}]);
    expect(naturalAttack(sheetOf({ ...hero, states: ended.states, statePicks: ended.statePicks }), 'Fangs')).toBeUndefined();
  });

  it('keeps the rage when only the form ends', () => {
    const hero = raged(3, 'wyrm-wyrm-shape-talons');
    expect(naturalAttack(sheetOf(hero), 'Talons')?.damage).toEqual({ dice: '1d4', versatile: null, modifier: 5, type: 'slashing' });
    const ended = endState(hero, form, sheetOf(hero).states);
    expect([ended.states, ended.statePicks]).toEqual([[raging], {}]);
  });
});

describe('Echo Fists', () => {
  // Dexterity 15 and Intelligence 17 with the human's +1: the fists take the Intelligence modifier.
  const scores = { str: 10, dex: 14, con: 13, int: 16, wis: 10, cha: 8 };
  const monk = (count: number, states: string[] = []) => character('monk', 'echo', count, { states, scores });

  it('strike with the better of Dexterity and Intelligence, the Martial Arts die, thunder damage and 10 feet more reach', () => {
    expect(naturalAttack(sheetOf(monk(3)), 'Echo fists')).toBeUndefined();
    expect(naturalAttack(sheetOf(monk(3, [fists])), 'Echo fists')).toMatchObject({
      source: { kind: 'natural', name: 'Echo fists', from: 'Echo Fists', unarmed: true },
      ability: 'int',
      toHit: 5,
      damage: { dice: '1d4', modifier: 3, type: 'thunder' },
      reach: 15,
    });
    expect(naturalAttack(sheetOf(monk(5, [fists])), 'Echo fists')?.damage?.dice).toBe('1d6');
  });

  it('count as magical from 7th', () => {
    expect(naturalAttack(sheetOf(monk(6, [fists])), 'Echo fists')?.magical).toBe(false);
    expect(naturalAttack(sheetOf(monk(7, [fists])), 'Echo fists')?.magical).toBe(true);
  });

  it('are started by their line for 2 ki, and by Resounding Echo', () => {
    const sheet = sheetOf(monk(15));
    expect(sheet.actions.filter((line) => line.starts === fists).map((line) => [line.name, line.costs.map((cost) => cost.amount)])).toEqual([
      ['Echo Fists', [2]],
      ['Resounding Echo', [4]],
    ]);
  });
});
