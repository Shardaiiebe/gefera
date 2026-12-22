import { describe, expect, it } from 'vitest';
import { shownFeatures } from '@/characters/automationText';
import { choicePickCount, choicePickReplaced, choicePickToggled, withPicks, type Rules } from '@/creation/draftBuild';
import { newBuild, newCharacter, type BuildClass, type BuildLevel } from '@/domain/character';
import type { Effect } from '@/domain/effects';
import type { Item } from '@/domain/inventory';
import { libraryOf } from '@/domain/library';
import { FEATS_RULE_ID, type EntryType, type FeatureEntry, type LibraryEntry, type LibraryEntryOf } from '@/domain/pack';
import { derive, type AutomatedCharacter, type Sheet } from '@/rules/derive';
import { anyTimeChoices } from '@/rules/swaps';
import { TEST_FEATS_RULE_ID, testItem, testName } from '@/rules/testLibrary';
import { levelUpPlan, newLevelUpDraft, withDraftSwap, type LevelUpDraft, type LevelUpPlan, type LevelUpStep } from './levelUpPlan';
import { coreRules, refIn } from './testRules';

const PACK = 'test-options';
const SOURCE = { book: 'Test options', page: null };
const core = coreRules();
const one = { kind: 'fixed', value: 1 } as const;

interface FeatureMade {
  slug: string;
  name: string;
  owner: string;
  level: number;
  parent: string | null;
  effects: Effect[];
}

function feature({ slug, name, owner, level, parent, effects }: FeatureMade): LibraryEntry {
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

function subclass(slug: string, name: string, className: string, effects: Effect[]): LibraryEntry {
  const id = `${PACK}:subclass:${slug}`;
  return {
    id,
    packId: PACK,
    type: 'subclass',
    entry: { id, name, edition: '2014', source: SOURCE, facts: [], text: [], rule: null, class: className, title: name, effects, spellcasting: null },
  };
}

const hearthKinds: [string, string, string[], string][] = [
  ['ember', 'Ember', ['faerie-fire', 'flaming-sphere', 'daylight', 'wall-of-fire', 'flame-strike'], 'radiant'],
  ['frost', 'Frost', ['grease', 'hold-person', 'slow', 'ice-storm', 'hold-monster'], 'cold'],
  ['iron', 'Iron', ['shield', 'heat-metal', 'protection-from-energy', 'stoneskin', 'wall-of-stone'], 'piercing'],
  ['smoke', 'Smoke', ['fog-cloud', 'darkness', 'stinking-cloud', 'dimension-door', 'mislead'], 'poison'],
];
const hearth = [
  subclass('hearth', 'The Hearth', 'warlock', [
    { kind: 'spellList', spells: ['sanctuary', 'locate-object', 'tongues', 'stoneskin', 'scrying', 'meteor-swarm'] },
    { kind: 'choose', id: 'option', count: one, of: { type: 'feature', from: hearthKinds.map(([slug]) => `hearth-kind-${slug}`) } },
  ]),
  ...hearthKinds.map(([slug, name, spells, damage]) =>
    feature({
      slug: `hearth-kind-${slug}`,
      name: `Hearth Kind: ${name}`,
      owner: 'hearth',
      level: 1,
      parent: null,
      effects: [
        { kind: 'spellList', spells },
        { kind: 'note', label: 'Hearth Brand damage type', perLevel: [damage] },
        { kind: 'resistance', damage, from: 6 },
      ],
    }),
  ),
];

const seasonFeature = (slug: string, name: string, effects: Effect[]) =>
  feature({ slug, name, owner: 'seasons', level: 3, parent: 'seasons-season-aura', effects });
const seasons = [
  subclass('seasons', 'Path of Seasons', 'barbarian', []),
  feature({
    slug: 'seasons-season-aura',
    name: 'Season Aura',
    owner: 'seasons',
    level: 3,
    parent: null,
    effects: [
      { kind: 'action', type: 'bonus', state: 'rage#raging' },
      { kind: 'choose', id: 'option', count: one, of: { type: 'feature', from: 'children' }, swap: 'eachLevel' },
    ],
  }),
  seasonFeature('seasons-season-aura-summer', 'Season Aura: Summer', [
    { kind: 'note', label: 'Aura fire damage', perLevel: ['1', '1', '1', '1', '2', '2', '2', '2', '2', '2', '3', '3', '3', '3', '3', '3', '4', '4', '4', '4'] },
    { kind: 'resistance', damage: 'fire', from: 6 },
    { kind: 'action', type: 'action', name: 'Kindle a torch', from: 6 },
    { kind: 'action', type: 'reaction', name: 'Summer Flare', state: 'rage#raging', from: 14 },
    { kind: 'note', label: 'Summer Flare fire damage', perLevel: ['6', '6', '6', '6', '6', '6', '6', '6', '6', '6', '6', '6', '6', '6', '6', '6', '7', '7', '8', '8'], from: 14 },
  ]),
  seasonFeature('seasons-season-aura-autumn', 'Season Aura: Autumn', [
    { kind: 'note', label: 'Aura thunder damage', perLevel: ['1d4', '1d4', '1d4', '1d4', '1d4', '1d4', '1d4', '1d4', '2d4', '2d4', '2d4', '2d4', '2d4', '2d4', '2d4', '2d4', '3d4', '3d4', '3d4', '3d4'] },
    { kind: 'resistance', damage: 'thunder', from: 6 },
    { kind: 'speed', mode: 'climb', set: 25, from: 6 },
  ]),
  seasonFeature('seasons-season-aura-spring', 'Season Aura: Spring', [
    { kind: 'note', label: 'Aura temporary hit points', perLevel: ['1', '1', '1', '1', '1', '1', '2', '2', '2', '2', '2', '2', '3', '3', '3', '3', '3', '3', '4', '4'] },
    { kind: 'resistance', damage: 'poison', from: 6 },
    { kind: 'action', type: 'action', name: 'Make a seed sprout', from: 6 },
  ]),
];

const wizard = core.library.bySlug('class', 'wizard');
if (wizard === undefined) {
  throw new Error('The SRD has no wizard.');
}
// The tinker's own data matters only for its subclass level here.
const tinker: LibraryEntryOf<'class'> = {
  ...wizard,
  id: `${PACK}:class:tinker`,
  packId: PACK,
  entry: { ...wizard.entry, id: `${PACK}:class:tinker`, name: 'Tinker', effects: [], progression: { ...wizard.entry.progression, subclassLevel: 3 } },
};
const frameFeature = (slug: string, name: string, effects: Effect[]) =>
  feature({ slug, name, owner: 'rigger', level: 3, parent: 'rigger-frame', effects });
const longRest = { on: 'longRest', amount: { kind: 'all' }, onShortRest: null } as const;
const rigger = [
  tinker,
  subclass('rigger', 'Rigger', 'tinker', []),
  feature({
    slug: 'rigger-frame',
    name: 'Frame',
    owner: 'rigger',
    level: 3,
    parent: null,
    effects: [{ kind: 'choose', id: 'option', count: one, of: { type: 'feature', from: 'children' }, swap: 'anyTime' }],
  }),
  frameFeature('rigger-frame-bulwark', 'Frame: Bulwark', [
    { kind: 'note', label: 'Shock Fist damage', perLevel: ['1d6 thunder'] },
    { kind: 'resource', id: 'brace-field', name: 'Brace Field', max: { kind: 'proficiencyBonus' }, recovery: longRest },
    { kind: 'note', label: 'Brace Field temporary hit points', perLevel: Array.from({ length: 20 }, (_, index) => String((index + 1) * 2)) },
    { kind: 'action', type: 'bonus', name: 'Brace Field', uses: '#brace-field' },
    { kind: 'resource', id: 'iron-will', name: 'Iron Will', max: { kind: 'proficiencyBonus' }, recovery: longRest, from: 13 },
    { kind: 'action', type: 'reaction', name: 'Iron Will', uses: '#iron-will', from: 13 },
  ]),
  frameFeature('rigger-frame-prowler', 'Frame: Prowler', [
    { kind: 'note', label: 'Spark Dart damage', perLevel: ['1d4 lightning'] },
    { kind: 'speed', mode: 'walk', bonus: { kind: 'fixed', value: 10 }, when: 'armor' },
  ]),
];

const giftFeature = (slug: string, name: string, effects: Effect[]) =>
  feature({ slug, name, owner: 'pelt', level: 5, parent: 'pelt-hide-gift', effects });
const pelt = [
  subclass('pelt', 'Path of the Pelt', 'barbarian', []),
  feature({
    slug: 'pelt-hide-gift',
    name: 'Hide Gift',
    owner: 'pelt',
    level: 5,
    parent: null,
    effects: [{ kind: 'choose', id: 'option', count: one, of: { type: 'feature', from: 'children' }, swap: 'anyTime' }],
  }),
  giftFeature('pelt-hide-gift-otter', 'Hide Gift: Otter', [{ kind: 'speed', mode: 'swim', set: 'walk' }]),
  giftFeature('pelt-hide-gift-lynx', 'Hide Gift: Lynx', [{ kind: 'speed', mode: 'climb', set: 'walk' }]),
  giftFeature('pelt-hide-gift-hare', 'Hide Gift: Hare', []),
];
const gravewit = [
  subclass('gravewit', 'Gravewit', 'rogue', []),
  feature({
    slug: 'gravewit-borrowed-knack',
    name: 'Borrowed Knack',
    owner: 'gravewit',
    level: 3,
    parent: null,
    effects: [{ kind: 'choose', id: 'skills', count: one, of: { type: 'skill', from: 'any' }, swap: 'anyTime' }],
  }),
];
const steel = [
  subclass('steel', 'College of Steel', 'bard', []),
  feature({
    slug: 'steel-fighting-style',
    name: 'Fighting Style',
    owner: 'steel',
    level: 3,
    parent: null,
    effects: [
      {
        kind: 'choose',
        id: 'option',
        count: one,
        of: { type: 'feature', from: ['fighter-fighting-style-dueling', 'fighter-fighting-style-defense'] },
      },
    ],
  }),
];

const entries = [...core.entries, ...hearth, ...seasons, ...rigger, ...pelt, ...gravewit, ...steel];
const rules: Rules = { entries, library: libraryOf(entries, [FEATS_RULE_ID, TEST_FEATS_RULE_ID]) };
const ref = (type: EntryType, slug: string) => refIn(rules, type, slug);
const key = (type: EntryType, slug: string) => `${ref(type, slug).entryId}#option`;

function levels(count: number): BuildLevel[] {
  return Array.from({ length: count }, (_, index) => ({
    characterLevel: index + 1,
    hitPoints: index === 0 ? { kind: 'max' } : { kind: 'average' },
    improvement: null,
  }));
}

function character(className: string, subclassSlug: string, count: number, picks: Record<string, string[]>): AutomatedCharacter {
  const buildClass: BuildClass = { class: ref('class', className), subclass: ref('subclass', subclassSlug), levels: levels(count), spellsKnown: [] };
  return {
    ...newCharacter({ id: 'hero', campaignId: 'k1', name: testName('Hero'), now: 1 }),
    build: {
      ...newBuild({ str: 15, dex: 14, con: 13, int: 16, wis: 10, cha: 12 }),
      race: { race: ref('race', 'human'), subrace: null, label: null },
      classes: [buildClass],
      picks,
    },
  };
}

const sheetOf = (hero: AutomatedCharacter, items: Item[] = []) => derive(hero, rules.library, items);
const featureNamed = (sheet: Sheet, name: string) => sheet.features.find((each) => each.name === name);
const planOf = (hero: AutomatedCharacter, draft: (start: LevelUpDraft) => LevelUpDraft = (start) => start): LevelUpPlan =>
  levelUpPlan({ character: hero, before: sheetOf(hero), draft: draft(newLevelUpDraft(hero.build)), rules, items: [] });
const swapStep = (plan: LevelUpPlan, choiceKey: string) =>
  plan.steps.find((step): step is Extract<LevelUpStep, { kind: 'swap' }> => step.kind === 'swap' && step.choice.key === choiceKey);

describe("the Hearth's kind", () => {
  const kind = key('subclass', 'hearth');
  const warlock = (count: number, picked: string[]) => character('warlock', 'hearth', count, { [kind]: picked });
  const listed = (sheet: Sheet) => sheet.spellcasting.find((line) => line.name === 'Warlock')?.list?.spells ?? [];

  it('offers the four kinds on the subclass', () => {
    const choice = sheetOf(warlock(1, [])).choices.find((each) => each.key === kind);
    expect(choice?.options).toEqual(['hearth-kind-ember', 'hearth-kind-frost', 'hearth-kind-iron', 'hearth-kind-smoke']);
  });

  it("adds the picked kind's spells to the warlock list and its Hearth Brand type", () => {
    const sheet = sheetOf(warlock(1, ['hearth-kind-ember']));
    expect(listed(sheet)).toEqual(expect.arrayContaining(['meteor-swarm', 'faerie-fire', 'daylight', 'flame-strike']));
    expect(listed(sheet)).not.toContain('fog-cloud');
    expect(listed(sheetOf(warlock(1, [])))).not.toContain('faerie-fire');
    expect(featureNamed(sheet, 'Hearth Kind: Ember')?.notes).toEqual([{ label: 'Hearth Brand damage type', value: 'radiant' }]);
    expect(featureNamed(sheet, 'Hearth Kind: Iron')).toBeUndefined();
  });

  it("gives the kind's resistance from 6th level", () => {
    const resistances = (count: number) => sheetOf(warlock(count, ['hearth-kind-frost'])).resistances.map((each) => each.damage);
    expect(resistances(5)).not.toContain('cold');
    expect(resistances(6)).toContain('cold');
  });
});

describe('the Path of Seasons season', () => {
  const aura = key('feature', 'seasons-season-aura');
  const barbarian = (count: number, picked: string[]) => character('barbarian', 'seasons', count, { [aura]: picked });

  it("shows the picked season's aura at this level", () => {
    const sheet = sheetOf(barbarian(5, ['seasons-season-aura-summer']));
    expect(featureNamed(sheet, 'Season Aura: Summer')?.notes).toEqual([{ label: 'Aura fire damage', value: '2' }]);
    expect(sheet.resistances.map((each) => each.damage)).not.toContain('fire');
  });

  it('lets the season change at the next level, and gives the new one its benefits from 6th', () => {
    const atFive = barbarian(5, ['seasons-season-aura-summer']);
    const step = swapStep(planOf(atFive), aura);
    expect(step?.held).toEqual(['seasons-season-aura-summer']);
    expect(step?.choice.options).toEqual(expect.arrayContaining(['seasons-season-aura-autumn', 'seasons-season-aura-spring']));

    const plan = planOf(atFive, (draft) => withDraftSwap(draft, aura, { out: 'seasons-season-aura-summer', in: 'seasons-season-aura-autumn' }));
    expect(plan.levelUp?.picks[aura]).toEqual(['seasons-season-aura-autumn']);
    expect(featureNamed(plan.after, 'Season Aura: Summer')).toBeUndefined();
    expect(featureNamed(plan.after, 'Season Aura: Autumn')?.notes).toEqual([{ label: 'Aura thunder damage', value: '1d4' }]);
    expect(plan.after.resistances.map((each) => each.damage)).toEqual(['thunder']);
    expect(plan.after.speeds).toEqual([expect.objectContaining({ mode: 'climb', value: 25 })]);
  });

  it("gives Summer's Summer Flare from 14th, its reaction only while raging", () => {
    const raging = `${ref('feature', 'rage').entryId}#raging`;
    const summer = (count: number, states: string[] = []) =>
      sheetOf({ ...barbarian(count, ['seasons-season-aura-summer']), states });
    const reactions = (sheet: Sheet) => sheet.actions.filter((action) => action.name === 'Summer Flare').map((action) => action.type);
    expect(reactions(summer(13, [raging]))).toEqual([]);
    expect(reactions(summer(14))).toEqual([]);
    expect(reactions(summer(14, [raging]))).toEqual(['reaction']);
    expect(featureNamed(summer(13), 'Season Aura: Summer')?.notes).toEqual([{ label: 'Aura fire damage', value: '3' }]);
    expect(featureNamed(summer(14), 'Season Aura: Summer')?.notes).toEqual([
      { label: 'Aura fire damage', value: '3' },
      { label: 'Summer Flare fire damage', value: '6' },
    ]);
  });
});

describe("the Rigger's frame", () => {
  const frame = key('feature', 'rigger-frame');
  const bulwark = character('tinker', 'rigger', 3, { [frame]: ['rigger-frame-bulwark'] });
  const resourceNames = (sheet: Sheet) => sheet.resources.map((each) => each.name);

  it('keeps a complete frame choice changeable on the sheet, and asks nothing on level-up', () => {
    const sheet = sheetOf(bulwark);
    const changeable = anyTimeChoices(sheet.swaps);
    expect(changeable).toEqual(new Set([frame]));
    const parent = shownFeatures(sheet.features, changeable).find((each) => each.name === 'Frame');
    expect(parent?.choices.map((each) => each.key)).toEqual([frame]);
    expect(shownFeatures(sheet.features).find((each) => each.name === 'Frame')?.choices).toEqual([]);
    expect(swapStep(planOf(bulwark), frame)).toBeUndefined();
  });

  it("swaps the Bulwark's benefits for the Prowler's when the pick changes", () => {
    expect(resourceNames(sheetOf(bulwark))).toContain('Brace Field');
    const prowler = { ...bulwark, build: withPicks(bulwark.build, frame, ['rigger-frame-prowler']) };
    const armour = testItem(rules.library, 'chain-mail', 'hero', true);
    const sheet = sheetOf(prowler, [armour]);
    expect(resourceNames(sheet)).not.toContain('Brace Field');
    expect(featureNamed(sheet, 'Frame: Prowler')).toBeDefined();
    expect(featureNamed(sheet, 'Frame: Bulwark')).toBeUndefined();
    expect(sheet.speed.value).toBe(40);
    expect(sheetOf(prowler).speed.value).toBe(30);
  });

  it("gives the Bulwark's Iron Will from 13th, and Brace Field's temporary hit points at twice the tinker level", () => {
    const at = (count: number) => sheetOf(character('tinker', 'rigger', count, { [frame]: ['rigger-frame-bulwark'] }));
    const reactions = (sheet: Sheet) => sheet.actions.filter((action) => action.name === 'Iron Will').map((action) => action.type);
    expect(resourceNames(at(12))).not.toContain('Iron Will');
    expect(reactions(at(12))).toEqual([]);
    expect(resourceNames(at(13))).toContain('Iron Will');
    expect(reactions(at(13))).toEqual(['reaction']);
    expect(featureNamed(at(3), 'Frame: Bulwark')?.notes).toContainEqual({ label: 'Brace Field temporary hit points', value: '6' });
    expect(featureNamed(at(15), 'Frame: Bulwark')?.notes).toContainEqual({ label: 'Brace Field temporary hit points', value: '30' });
  });

  it('replaces the frame with one tick on Change, and counts two frames as one too many', () => {
    const choice = sheetOf(bulwark).allChoices.find((each) => each.key === frame);
    if (choice === undefined) {
      throw new Error('The Rigger has no frame choice.');
    }
    const none = new Map<string, string>();
    expect(choicePickReplaced(choice, none, 'rigger-frame-prowler', true)).toEqual(['rigger-frame-prowler']);
    expect(choicePickReplaced(choice, none, 'rigger-frame-bulwark', false)).toEqual([]);
    expect(choicePickReplaced({ ...choice, picked: [] }, none, 'rigger-frame-prowler', true)).toEqual(['rigger-frame-prowler']);
    expect(choicePickReplaced({ ...choice, count: 2 }, none, 'rigger-frame-prowler', true)).toEqual([
      'rigger-frame-bulwark',
      'rigger-frame-prowler',
    ]);
    const both = choicePickToggled(choice, none, 'rigger-frame-prowler', true);
    expect(choicePickCount({ ...choice, picked: both }, none).over).toBe(1);
  });
});

describe('Hide Gift', () => {
  const gift = key('feature', 'pelt-hide-gift');
  const barbarian = (picked: string[]) => character('barbarian', 'pelt', 5, { [gift]: picked });

  it('gives the picked speed, keeps the pick changeable on the sheet, and asks nothing on level-up', () => {
    const lynx = sheetOf(barbarian(['pelt-hide-gift-lynx']));
    expect(lynx.speeds).toEqual([expect.objectContaining({ mode: 'climb', value: lynx.speed.value })]);
    expect(anyTimeChoices(lynx.swaps)).toEqual(new Set([gift]));
    expect(swapStep(planOf(barbarian(['pelt-hide-gift-lynx'])), gift)).toBeUndefined();
    const otter = sheetOf(barbarian(['pelt-hide-gift-otter']));
    expect(otter.speeds).toEqual([expect.objectContaining({ mode: 'swim', value: otter.speed.value })]);
    expect(sheetOf(barbarian(['pelt-hide-gift-hare'])).speeds).toEqual([]);
  });
});

describe('Borrowed Knack', () => {
  const knack = `${ref('feature', 'gravewit-borrowed-knack').entryId}#skills`;
  const rogue = character('rogue', 'gravewit', 3, { [knack]: ['arcana'] });

  it('gives the picked skill and keeps its line changeable on the sheet', () => {
    const sheet = sheetOf(rogue);
    expect(sheet.skills.arcana.level).toBe('proficient');
    const changeable = anyTimeChoices(sheet.swaps);
    expect(changeable).toEqual(new Set([knack]));
    const line = shownFeatures(sheet.features, changeable).find((each) => each.name === 'Borrowed Knack');
    expect(line?.choices.map((each) => each.key)).toEqual([knack]);
    expect(swapStep(planOf(rogue), knack)).toBeUndefined();
  });

  it('changes the skill with one tick', () => {
    const choice = sheetOf(rogue).allChoices.find((each) => each.key === knack);
    if (choice === undefined) {
      throw new Error('Borrowed Knack has no skill choice.');
    }
    const picks = choicePickReplaced(choice, new Map(), 'history', true);
    expect(picks).toEqual(['history']);
    const changed = sheetOf({ ...rogue, build: withPicks(rogue.build, knack, picks) });
    expect(changed.skills.arcana.level).toBe('none');
    expect(changed.skills.history.level).toBe('proficient');
  });
});

describe("the College of Steel bard's Fighting Style", () => {
  const style = key('feature', 'steel-fighting-style');
  const fighterStyle = key('feature', 'fighter-fighting-style');
  const dueling = 'fighter-fighting-style-dueling';
  const defense = 'fighter-fighting-style-defense';
  const bardFighter = (picks: Record<string, string[]>): AutomatedCharacter => {
    const bard = character('bard', 'steel', 3, picks);
    const fighter: BuildClass = { class: ref('class', 'fighter'), subclass: null, levels: [{ characterLevel: 4, hitPoints: { kind: 'average' }, improvement: null }], spellsKnown: [] };
    return { ...bard, build: { ...bard.build, classes: [...bard.build.classes, fighter] } };
  };
  const options = (sheet: Sheet) => sheet.allChoices.find((each) => each.key === style)?.options;
  const longswordDamage = (hero: AutomatedCharacter) =>
    sheetOf(hero, [testItem(rules.library, 'longsword', 'hero', true)]).attacks.find((attack) => attack.source.kind === 'weapon')?.damage?.modifier;

  it("offers the fighter's styles, less one the fighter's Fighting Style holds", () => {
    expect(options(sheetOf(character('bard', 'steel', 3, {})))).toEqual([dueling, defense]);
    expect(options(sheetOf(bardFighter({ [fighterStyle]: [dueling] })))).toEqual([defense]);
  });

  it('adds Dueling once when both picks name it', () => {
    const both = bardFighter({ [style]: [dueling], [fighterStyle]: [dueling] });
    const plain = longswordDamage(bardFighter({}));
    expect(plain).toBe(3);
    expect(longswordDamage(character('bard', 'steel', 3, { [style]: [dueling] }))).toBe(5);
    expect(longswordDamage(both)).toBe(5);
    expect(sheetOf(both).features.filter((each) => each.name === 'Fighting Style: Dueling')).toHaveLength(1);
  });
});
