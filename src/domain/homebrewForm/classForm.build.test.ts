import { describe, expect, it } from 'vitest';
import { spellPicksOf } from '@/creation/draftBuild';
import {
  draftSheet,
  partChoices,
  prunedBuild,
  withBackground,
  withClass,
  withEquipmentChoice,
  withPick,
  withRace,
  withSpellKnown,
  withSubclass,
  type Rules,
} from '@/creation/draftBuild';
import { coreRules, refIn } from '@/levelup/testRules';
import { subclassesOf } from '@/characters/automateForm';
import { i18n } from '@/i18n/i18n';
import {
  levelUpPlan,
  newClassOptions,
  newLevelUpDraft,
  withDraftPick,
  withLevelClass,
  type LevelUpDraft,
  type LevelUpPlan,
} from '@/levelup/levelUpPlan';
import { prerequisitesText } from '@/levelup/levelUpText';
import { derive, type AutomatedCharacter, type Sheet } from '@/rules/derive';
import { onSpellList } from '@/rules/spellList';
import { testName } from '@/rules/testLibrary';
import { applyChange } from '../applyChange';
import { newBuild, newCharacter, type Character } from '../character';
import type { ChoiceIdStyle } from '../choiceIds';
import { blankEffectForm, parseEffectForm, type FormOf } from '../effectForm';
import type { Effect } from '../effects';
import { emptyDraftBuild, finishDraft, newDraft, type Draft, type DraftBuild } from '../draft';
import { libraryOf, slugOf } from '../library';
import { CUSTOM_ORIGIN_RULE_ID, FEATS_RULE_ID, homebrewEntryId, libraryRefOf, type LibraryEntry } from '../pack';
import { blankClassForm } from './class';
import { blankSpellForm } from './spell';
import { blankSubclassForm } from './subclass';
import { parseHomebrewForm, type EditableHomebrewEntry, type HomebrewForm } from '.';

const PACK = 'homebrew-mine';
const CLASS = '7f1c2a3b-4d5e-4f60-8a71-92b3c4d5e6f7';

function made(form: HomebrewForm, slug: string): EditableHomebrewEntry {
  const result = parseHomebrewForm(form, { id: homebrewEntryId(PACK, form.type, slug), packId: PACK, createdAt: 1, updatedAt: 1 });
  if (!result.ok) {
    throw new Error(`The form did not parse: ${JSON.stringify(result)}`);
  }
  return result.entry;
}

// A choice of skills made in the choice form, its id generated where it sits.
function skillChoice(count: string, patch: Partial<FormOf<'choose'>>, style: ChoiceIdStyle): Effect {
  const blank = blankEffectForm('choose');
  if (blank.kind !== 'choose') {
    throw new Error('A blank choice form is a choice form.');
  }
  const parsed = parseEffectForm({ ...blank, count: { ...blank.count, fixed: count }, ...patch }, { taken: [], style, saved: [] });
  if (!parsed.ok) {
    throw new Error(`The choice did not parse: ${JSON.stringify(parsed)}`);
  }
  return parsed.effect;
}

const spell = (slug: string, name: string, level: number) =>
  made({ ...blankSpellForm(), name, level, castingTime: '1 action', range: '60 feet', duration: 'Instantaneous', classes: [CLASS] }, slug);

// A full caster with its own list, steps for its cantrips and known spells, and equipment with a bundle.
const emberKnight = made(
  {
    ...blankClassForm(),
    name: 'Ember Knight',
    hitDie: 'd10',
    subclassTitle: 'Ember Order',
    saves: ['str', 'cha'],
    prerequisites: [{ str: '', dex: '', con: '', int: '', wis: '', cha: '13' }],
    multiclassProficiencies: [
      { kind: 'proficiency', type: 'armor', armor: 'light' },
      { kind: 'proficiency', type: 'save', ability: 'wis' },
      skillChoice('1', { anySkill: true }, 'multiclass'),
    ],
    proficiencies: [
      ...(['light', 'medium', 'shield'] as const).map((armor): Effect => ({ kind: 'proficiency', type: 'armor', armor })),
      ...(['simple', 'martial'] as const).map((weapon): Effect => ({ kind: 'proficiency', type: 'weapon', weapon })),
      skillChoice('2', { skills: ['athletics', 'history', 'insight', 'religion'] }, 'entry'),
    ],
    spellcasting: {
      ...blankClassForm().spellcasting,
      ability: 'cha',
      cantrips: [
        { level: '1', value: '2' },
        { level: '3', value: '3' },
      ],
      known: [
        { level: '1', value: '2' },
        { level: '3', value: '3' },
      ],
    },
    equipment: {
      fixed: [{ kind: 'item', item: 'dagger', quantity: '2' }],
      choices: [
        {
          id: null,
          options: [
            { pieces: [{ kind: 'item', item: 'longsword', quantity: '1' }] },
            {
              pieces: [
                { kind: 'item', item: 'shortbow', quantity: '1' },
                { kind: 'item', item: 'arrow', quantity: '20' },
              ],
            },
          ],
        },
      ],
    },
    goldDice: '5d4',
    goldTimes: '10',
  },
  CLASS,
);

const ashOrder = made(
  { ...blankSubclassForm(), name: 'Ash', title: 'Order of Ash', class: CLASS, alwaysPrepared: [{ spell: 'burning-hands', from: '3' }] },
  'ash-order',
);

// A homebrew domain for the SRD cleric.
const ashDomain = made(
  {
    ...blankSubclassForm(),
    name: 'Ash',
    title: 'Ash Domain',
    class: 'cleric',
    alwaysPrepared: [
      { spell: 'burning-hands', from: '1' },
      { spell: 'flaming-sphere', from: '3' },
      { spell: 'fireball', from: '5' },
    ],
  },
  'ash-domain',
);

const homebrew: LibraryEntry[] = [
  emberKnight,
  ashOrder,
  ashDomain,
  spell('ember-spark', 'Ember Spark', 0),
  spell('ember-flick', 'Ember Flick', 0),
  spell('ember-flare', 'Ember Flare', 0),
  spell('ember-ward', 'Ember Ward', 1),
  spell('ember-veil', 'Ember Veil', 1),
  spell('ember-lash', 'Ember Lash', 1),
];
const core = coreRules();
const entries = [...core.entries, ...homebrew];
const library = libraryOf(entries, [FEATS_RULE_ID, CUSTOM_ORIGIN_RULE_ID]);
const rules: Rules = { entries, library };
const knightId = emberKnight.id;

function ids(): () => string {
  let next = 0;
  return () => {
    next += 1;
    return `i${String(next)}`;
  };
}

const saved = (build: DraftBuild, ...changes: ((build: DraftBuild) => DraftBuild)[]) =>
  changes.reduce((current, change) => prunedBuild(change(current), library), build);

const draft: Draft = {
  ...newDraft({ id: 'd1', campaignId: 'k1', now: 1 }),
  name: 'Bryn',
  abilityMethod: 'standardArray',
  abilityScores: { str: 15, dex: 13, con: 14, int: 8, wis: 10, cha: 12 },
};

const picked = saved(
  emptyDraftBuild(),
  (build) => withRace(build, refIn(rules, 'race', 'human')),
  (build) => withClass(build, libraryRefOf(emberKnight)),
  (build) => withBackground(build, refIn(rules, 'background', 'acolyte')),
);
const [skills] = partChoices(draftSheet({ ...draft, build: picked }, picked, library), picked, 'class').filter((choice) => choice.spec.type === 'skill');
const build = saved(
  picked,
  (current) => withPick(current, skills?.key ?? '', 'athletics', true),
  (current) => withPick(current, skills?.key ?? '', 'history', true),
  (current) => withEquipmentChoice(current, knightId, 'equipment-1', 1),
  (current) => withSpellKnown(current, 'ember-spark', true),
  (current) => withSpellKnown(current, 'ember-flick', true),
  (current) => withSpellKnown(current, 'ember-ward', true),
  (current) => withSpellKnown(current, 'ember-veil', true),
);

function created(): Character {
  const result = finishDraft({ ...draft, build }, library, 9, ids());
  if (!result.ok) {
    throw new Error(`Should finish: ${[...result.missing, ...result.unavailable].join(', ')}`);
  }
  return result.character;
}

function automated(character: Character): AutomatedCharacter {
  if (character.build === null) {
    throw new Error('Automated.');
  }
  return { ...character, build: character.build };
}

const sheetOf = (character: Character): Sheet => derive(automated(character), library, []);
const planOf = (character: Character, levelDraft: LevelUpDraft): LevelUpPlan =>
  levelUpPlan({ character: automated(character), before: sheetOf(character), draft: levelDraft, rules, items: [] });

function levelledUp(character: Character, plan: LevelUpPlan, at: number): Character {
  if (plan.levelUp === null) {
    throw new Error('No class picked.');
  }
  return applyChange(character, { field: 'levelUp', value: plan.levelUp, at }, { library, items: [] });
}

const start = (character: Character) => newLevelUpDraft(character.build ?? { classes: [] });

describe('a homebrew class with a homebrew subclass', () => {
  it('offers its skill choice and takes its picks, its equipment choice and its spells in creation', () => {
    expect(skills).toMatchObject({ count: 2, spec: { type: 'skill', from: ['athletics', 'history', 'insight', 'religion'] } });
    expect(spellPicksOf(draftSheet({ ...draft, build }, build, library))).toEqual({ open: 0, picked: 4, over: 0 });
    const result = finishDraft({ ...draft, build }, library, 9, ids());
    if (!result.ok) {
      throw new Error('Should finish.');
    }
    const { character, items } = result;
    expect(character.classes).toEqual([{ name: 'Ember Knight', level: 1 }]);
    expect(character.hitPoints.max).toBe(12);
    expect(character.saveProficiencies).toMatchObject({ str: true, cha: true, dex: false });
    expect(character.skills).toMatchObject({ athletics: 'proficient', history: 'proficient', insight: 'proficient', religion: 'proficient' });
    expect(items.map((item) => [item.name, item.quantity])).toEqual(
      expect.arrayContaining([
        ['Dagger', 2],
        ['Shortbow', 1],
        ['Arrow', 20],
      ]),
    );
    expect(items.some((item) => item.name === 'Longsword')).toBe(false);
  });

  it('levels up to 3 with its subclass, slots from its factor and cantrips from its steps, from its own list', () => {
    const one = created();
    const two = levelledUp(one, planOf(one, start(one)), 2);
    const threeStart = planOf(two, start(two));
    const subclassStep = threeStart.steps.find((step) => step.kind === 'subclass');
    expect(subclassStep).toMatchObject({ title: 'Ember Order' });
    expect(subclassStep?.kind === 'subclass' && subclassStep.options.map((option) => option.id)).toEqual([ashOrder.id]);

    const threeDraft: LevelUpDraft = { ...start(two), subclass: libraryRefOf(ashOrder), added: ['ember-flare', 'ember-lash'] };
    const threePlan = planOf(two, threeDraft);
    const spells = threePlan.steps.find((step) => step.kind === 'spells');
    if (spells?.kind !== 'spells') {
      throw new Error('No spells step.');
    }
    expect(spells.spells).toMatchObject({ list: { classes: [CLASS], spells: [] }, maxLevel: 2, cantrips: { have: 3, max: 3 }, known: { have: 3, max: 3 } });
    expect(threeStart.steps.find((step) => step.kind === 'spells')).toMatchObject({ spells: { cantrips: { have: 2, max: 3 }, known: { have: 2, max: 3 } } });
    const offered = (slug: string) => {
      const entry = library.bySlug('spell', slug);
      return entry !== undefined && onSpellList(spells.spells.list, entry);
    };
    expect(offered('ember-lash')).toBe(true);
    expect(offered('cure-wounds')).toBe(false);

    const sheet = sheetOf(levelledUp(two, threePlan, 3));
    expect(sheet.classLine).toBe('Ember Knight (Ash) 3');
    expect(sheet.spellSlots).toEqual([4, 2, 0, 0, 0, 0, 0, 0, 0]);
    expect(sheet.spellcasting[0]).toMatchObject({ cantripsKnown: { have: 3, max: 3 } });
    expect(sheet.spells.map((each) => each.slug)).toEqual(expect.arrayContaining(['ember-flare', 'ember-lash', 'burning-hands']));
  });
});

describe('multiclassing into a homebrew class', () => {
  const fighter = (cha: number): Character => ({
    ...newCharacter({ id: 'f', campaignId: 'k', name: testName('Fighter'), now: 1 }),
    build: {
      ...newBuild({ str: 15, dex: 12, con: 14, int: 10, wis: 10, cha }),
      race: { race: refIn(rules, 'race', 'human'), subrace: null, label: null },
      classes: [
        {
          class: refIn(rules, 'class', 'fighter'),
          subclass: null,
          levels: [{ characterLevel: 1, hitPoints: { kind: 'max' }, improvement: null }],
          spellsKnown: [],
        },
      ],
    },
  });

  it('is offered with its prerequisites as text', () => {
    const offered = newClassOptions(rules, automated(fighter(14)).build);
    expect(offered.map((entry) => entry.id)).toContain(knightId);
    if (emberKnight.type !== 'class') {
      throw new Error('Not a class.');
    }
    expect(prerequisitesText(emberKnight.entry.progression.multiclass.prerequisites, i18n.t)).toBe('Charisma 13');
  });

  it('asks for its multiclass skill and gives its multiclass proficiencies, not its level 1 saves', () => {
    const one = fighter(14);
    const draft = withLevelClass(start(one), true, libraryRefOf(emberKnight));
    const key = `${knightId}#multiclass-skill`;
    const plan = planOf(one, draft);
    expect(plan.steps.find((step) => step.kind === 'choice')).toMatchObject({ choice: { key, count: 1, spec: { type: 'skill', from: 'any' } } });

    const two = levelledUp(one, planOf(one, withDraftPick(draft, key, ['arcana'])), 2);
    const sheet = sheetOf(two);
    expect(sheet.classLine).toBe('Fighter 1 / Ember Knight 1');
    expect(sheet.skills.arcana.level).toBe('proficient');
    expect(sheet.saves.wis.proficient).toBe(true);
    expect(sheet.saves.cha.proficient).toBe(false);
    expect(sheet.saves.str.proficient).toBe(true);
  });
});

describe('a homebrew subclass of the SRD cleric', () => {
  it('is offered in creation to a level 1 cleric and gives its level 1 spells there', () => {
    const cleric = refIn(rules, 'class', 'cleric');
    expect(subclassesOf(entries, cleric.entryId).map((entry) => entry.id)).toContain(ashDomain.id);
    const withDomain = saved(
      emptyDraftBuild(),
      (current) => withRace(current, refIn(rules, 'race', 'human')),
      (current) => withClass(current, cleric),
      (current) => withSubclass(current, libraryRefOf(ashDomain)),
    );
    expect(withDomain.classes[0]?.subclass).toEqual(libraryRefOf(ashDomain));
    const spells = draftSheet({ ...draft, build: withDomain }, withDomain, library).spells.map((each) => each.slug);
    expect(spells).toContain('burning-hands');
    expect(spells).not.toContain('flaming-sphere');
  });

  const cleric = (level: number): AutomatedCharacter => ({
    ...newCharacter({ id: 'c', campaignId: 'k', name: testName('Cleric'), now: 1 }),
    build: {
      ...newBuild({ str: 10, dex: 12, con: 14, int: 10, wis: 16, cha: 10 }),
      race: { race: refIn(rules, 'race', 'human'), subrace: null, label: null },
      classes: [
        {
          class: refIn(rules, 'class', 'cleric'),
          subclass: libraryRefOf(ashDomain),
          levels: Array.from({ length: level }, (_, index) => ({
            characterLevel: index + 1,
            hitPoints: { kind: index === 0 ? 'max' : 'average' },
            improvement: null,
          })),
          spellsKnown: [],
        },
      ],
    },
  });
  const always = (level: number) => derive(cleric(level), library, []).spells.map((each) => each.slug);

  it('is offered for the cleric and gets its always prepared spells at their levels', () => {
    expect(slugOf(ashDomain)).toBe('ash-domain');
    expect(always(1)).toContain('burning-hands');
    expect(always(1)).not.toContain('flaming-sphere');
    expect(always(3)).toEqual(expect.arrayContaining(['burning-hands', 'flaming-sphere']));
    expect(always(3)).not.toContain('fireball');
    expect(always(5)).toContain('fireball');
  });
});
