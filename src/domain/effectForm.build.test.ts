import { describe, expect, it } from 'vitest';
import { draftSheet, partChoices, prunedBuild, withBackground, withClass, withRace } from '@/creation/draftBuild';
import { levelUpPlan, newLevelUpDraft, targetId } from '@/levelup/levelUpPlan';
import { coreRules, refIn } from '@/levelup/testRules';
import { abilityModifier } from '@/rules/abilities';
import { derive, type AutomatedCharacter } from '@/rules/derive';
import { rollOutcome } from '@/rules/dice';
import { hitDiceOutcome, hitDicePlan } from '@/rules/otherRolls';
import { testName } from '@/rules/testLibrary';
import { newBuild, newCharacter, type BuildLevel, type Improvement } from './character';
import { emptyDraftBuild, newDraft, type DraftBuild } from './draft';
import { blankEffectForm, blankValueForm, parseEffectForm, SWAP_GROUP, type EffectForm, type FormOf } from './effectForm';
import type { Effect } from './effects';
import { blankHomebrewForm, homebrewFormFrom, parseHomebrewForm, type EditableHomebrewEntry, type HomebrewForm } from './homebrewForm';
import { libraryOf } from './library';
import { CUSTOM_ORIGIN_RULE_ID, FEATS_RULE_ID, homebrewEntryId, libraryRefOf, type EntryType, type LibraryRef } from './pack';

const PACK = 'homebrew-mine';
const SCORES = { str: 10, dex: 14, con: 14, int: 10, wis: 12, cha: 8 };

function effect(form: EffectForm): Effect {
  const parsed = parseEffectForm(form);
  if (!parsed.ok) {
    throw new Error(`The effect form did not parse: ${JSON.stringify(parsed)}`);
  }
  return parsed.effect;
}

function made(form: HomebrewForm, slug: string, kept: EditableHomebrewEntry | null = null): EditableHomebrewEntry {
  const result = parseHomebrewForm(form, { id: homebrewEntryId(PACK, form.type, slug), packId: PACK, createdAt: 1, updatedAt: 1 }, kept);
  if (!result.ok) {
    throw new Error(`The form did not parse: ${JSON.stringify(result)}`);
  }
  return result.entry;
}

function blank<T extends HomebrewForm['type']>(type: T): Extract<HomebrewForm, { type: T }> {
  const form = blankHomebrewForm(type, []);
  if (form.type !== type) {
    throw new Error(`A blank ${type} form is a ${type} form.`);
  }
  return form as Extract<HomebrewForm, { type: T }>;
}

function hero(
  rules: ReturnType<typeof coreRules>,
  race: LibraryRef,
  levels: number,
  improvements: Partial<Record<number, Improvement>> = {},
): AutomatedCharacter {
  const buildLevels: BuildLevel[] = Array.from({ length: levels }, (_, index) => ({
    characterLevel: index + 1,
    hitPoints: { kind: index === 0 ? 'max' : 'average' },
    improvement: improvements[index + 1] ?? null,
  }));
  return {
    ...newCharacter({ id: 'hero', campaignId: 'k1', name: testName('Hero'), now: 1 }),
    build: {
      ...newBuild(SCORES),
      race: { race, subrace: null, label: null },
      classes: [{ class: refIn(rules, 'class', 'fighter'), subclass: null, levels: buildLevels, spellsKnown: [] }],
    },
  };
}

function withEntries(entries: readonly EditableHomebrewEntry[]) {
  const rules = coreRules();
  const all = [...rules.entries, ...entries];
  return { entries: all, library: libraryOf(all, [FEATS_RULE_ID, CUSTOM_ORIGIN_RULE_ID]) };
}

describe('a homebrew race with effects made in the forms', () => {
  const language = made({ ...blank('language'), name: 'Emberspeak' }, 'emberspeak');
  const sight = made({ ...blank('feature'), name: 'Ember Sight', ownerType: 'feat', owner: 'watchful', description: 'You see in smoke.' }, 'ember-sight');
  const race = made(
    {
      ...blank('race'),
      name: 'Emberkin',
      effects: [
        effect({ ...blankEffectForm('abilityBonus'), ability: 'dex', bonus: '2' } as EffectForm),
        effect({ ...blankEffectForm('speed'), mode: 'walk', how: 'set', set: '30' } as EffectForm),
        effect({ ...blankEffectForm('sense'), sense: 'darkvision', range: '60' } as EffectForm),
        effect({ ...blankEffectForm('proficiency'), type: 'language', language: 'emberspeak' } as EffectForm),
        effect({ ...blankEffectForm('feature'), feature: 'ember-sight' } as EffectForm),
      ],
    },
    'emberkin',
  );

  it('shows all of it on a new character', () => {
    const rules = withEntries([language, sight, race]);
    const sheet = derive(hero(rules, libraryRefOf(race), 1), rules.library, []);

    expect(sheet.abilityScores.dex).toBe(SCORES.dex + 2);
    expect(sheet.speed.base).toMatchObject({ value: 30, source: { name: 'Emberkin' } });
    expect(sheet.senses.map(({ sense, range, source }) => [sense, range, source.name])).toEqual([['darkvision', 60, 'Emberkin']]);
    expect(sheet.proficiencies.languages.map((entry) => entry.name)).toContain('Emberspeak');
    expect(sheet.features.map((feature) => feature.name)).toContain('Ember Sight');
  });
});

describe('a homebrew feat with a Hit Die minimum made in the forms', () => {
  it('raises the short rest hit die roll', () => {
    const tough = made({ ...blank('feat'), name: 'Tough Hide', effects: [effect(blankEffectForm('hitDieMinimum'))] }, 'tough-hide');
    const rules = withEntries([tough]);
    const human = refIn(rules, 'race', 'human');
    const sheet = derive(hero(rules, human, 4, { 4: { kind: 'feat', feat: libraryRefOf(tough) } }), rules.library, []);
    expect(sheet.hitDieMinimumFrom?.name).toBe('Tough Hide');

    const constitution = abilityModifier(sheet.abilityScores.con);
    const plan = hitDicePlan('d10', 1, constitution);
    const rolled = hitDiceOutcome(rollOutcome(plan.parts, () => 1, { critical: false }), constitution, sheet.hitDieMinimumFrom?.name ?? null);
    expect(rolled.outcome.total).toBe(4);
    expect(rolled.label).toEqual({ kind: 'hitDice', minimum: { name: 'Tough Hide', value: 4, raised: 1 } });
  });
});

describe('editing an entry with effects of kinds that have no form yet', () => {
  it('keeps them as they were, around an effect changed in its form', () => {
    const embers: Effect = {
      kind: 'resource',
      id: 'embers',
      name: 'Embers',
      max: { kind: 'proficiencyBonus' },
      recovery: { on: 'longRest', amount: { kind: 'all' }, onShortRest: null },
    };
    const later: Effect[] = [
      { kind: 'action', type: 'bonus', uses: '#embers', starts: '#burning' },
      { kind: 'state', id: 'burning', name: 'Burning', lasts: '1 minute', endsOn: ['incapacitated'] },
      { kind: 'bonus', to: 'damage', value: { kind: 'abilityModifier', ability: 'con' }, state: '#burning' },
      { kind: 'advantage', on: 'save', against: 'against fire' },
      { kind: 'choose', id: 'skills', count: { kind: 'fixed', value: 1 }, of: { type: 'skill', from: ['athletics', 'survival'] } },
      { kind: 'spells', ability: 'con', spells: [{ spell: 'burning-hands', prepared: 'known', freeCasts: { max: { kind: 'fixed', value: 1 }, recovery: { on: 'longRest', amount: { kind: 'all' }, onShortRest: null } } }] },
      { kind: 'naturalWeapon', name: 'Ember claws', damage: { dice: '1d6', type: 'fire' } },
    ];
    const resistance: Effect = { kind: 'resistance', damage: 'fire' };
    const feat = made({ ...blank('feat'), name: 'Ember Heart', effects: [embers, resistance, ...later] }, 'ember-heart');

    const unchanged = homebrewFormFrom(feat);
    expect(made(unchanged, 'ember-heart', feat).entry).toEqual(feat.entry);

    if (unchanged.type !== 'feat') {
      throw new Error('A feat fills a feat form.');
    }
    const cold = effect({ ...blankEffectForm('resistance'), damage: 'cold' } as EffectForm);
    const edited = made({ ...unchanged, effects: unchanged.effects.map((each) => (each.kind === 'resistance' ? cold : each)) }, 'ember-heart', feat);
    expect(edited.entry.effects).toEqual([embers, cold, ...later]);
  });
});

describe('homebrew choices made in the forms', () => {
  function chosen(patch: Partial<FormOf<'choose'>>, entryType?: EntryType): Effect {
    const blank = blankEffectForm('choose', entryType);
    if (blank.kind !== 'choose') {
      throw new Error('A blank choice form is a choice form.');
    }
    return effect({ ...blank, count: { ...blank.count, fixed: '1' }, ...patch });
  }

  const herald = made({ ...blank('background'), name: 'Ember Herald', effects: [chosen({ type: 'language', count: { ...blankValueForm(), fixed: '2' } })] }, 'ember-herald');
  const fighterFeature = (name: string, slug: string, patch: Partial<Extract<HomebrewForm, { type: 'feature' }>> = {}) =>
    made({ ...blank('feature'), name, ownerType: 'class', owner: 'fighter', level: '1', ...patch }, slug);
  // A feature with options of its own whose pick may change at each level, as Eldritch Invocations.
  const arts = fighterFeature('Ember Arts', 'ember-arts', { effects: [chosen({ type: 'feature', swap: 'eachLevel' }, 'feature')] });
  const flame = fighterFeature('Ember Arts: Flame', 'ember-arts-flame', { parent: 'ember-arts' });
  const smoke = fighterFeature('Ember Arts: Smoke', 'ember-arts-smoke', { parent: 'ember-arts' });
  const rules = withEntries([herald, arts, flame, smoke]);
  const artsKey = `${arts.id}#option`;

  it('give a background two languages to pick, with the book id', () => {
    expect(herald.entry.effects).toEqual([{ kind: 'choose', id: 'languages', count: { kind: 'fixed', value: 2 }, of: { type: 'language', from: 'any' } }]);
  });

  it('open the background languages in creation and on the sheet', () => {
    const build = [
      (current: DraftBuild) => withRace(current, refIn(rules, 'race', 'human')),
      (current: DraftBuild) => withClass(current, refIn(rules, 'class', 'fighter')),
      (current: DraftBuild) => withBackground(current, libraryRefOf(herald)),
    ].reduce((current, change) => prunedBuild(change(current), rules.library), emptyDraftBuild());
    const draft = { ...newDraft({ id: 'd1', campaignId: 'k1', now: 1 }), abilityScores: SCORES, build };
    const languages = partChoices(draftSheet(draft, build, rules.library), build, 'background');
    expect(languages).toMatchObject([{ key: `${herald.id}#languages`, count: 2, spec: { type: 'language', from: 'any' } }]);

    const character = hero(rules, refIn(rules, 'race', 'human'), 1);
    const sheet = derive({ ...character, build: { ...character.build, background: libraryRefOf(herald) } }, rules.library, []);
    expect(sheet.allChoices.find((choice) => choice.key === `${herald.id}#languages`)).toMatchObject({ count: 2, picked: [] });
  });

  it('offer the options of a homebrew feature, and grant the picked one', () => {
    const character = hero(rules, refIn(rules, 'race', 'human'), 1);
    const open = derive(character, rules.library, []);
    expect(open.allChoices.find((choice) => choice.key === artsKey)).toMatchObject({ count: 1, options: ['ember-arts-flame', 'ember-arts-smoke'] });

    const picked = derive({ ...character, build: { ...character.build, picks: { [artsKey]: ['ember-arts-smoke'] } } }, rules.library, []);
    expect(picked.features.map((feature) => feature.name)).toContain('Ember Arts: Smoke');
    expect(picked.features.map((feature) => feature.name)).not.toContain('Ember Arts: Flame');
  });

  it('offer Replace for a pick that may change at each level on level-up', () => {
    const character = hero(rules, refIn(rules, 'race', 'human'), 1);
    const holding: AutomatedCharacter = { ...character, build: { ...character.build, picks: { [artsKey]: ['ember-arts-flame'] } } };
    const plan = levelUpPlan({
      character: holding,
      before: derive(holding, rules.library, []),
      draft: newLevelUpDraft(holding.build),
      rules,
      items: [],
    });
    const swap = plan.steps.find((step) => step.kind === 'swap' && step.choice.key === artsKey);
    expect(swap?.kind === 'swap' && swap.held).toEqual(['ember-arts-flame']);
    expect(swap?.kind === 'swap' && swap.choice.options).toContain('ember-arts-smoke');
  });
  it('offer swaps made in the form that share one replacement as one group step on level-up', () => {
    const swap = (owner: string) => {
      const blank = blankEffectForm('swap', 'feature');
      if (blank.kind !== 'swap') {
        throw new Error('A blank swap form is a swap form.');
      }
      return effect({ ...blank, owner, choice: 'option', at: 'asiLevels', group: SWAP_GROUP });
    };
    const versatility = fighterFeature('Ember Versatility', 'ember-versatility', { level: '4', effects: [swap('fighter-fighting-style'), swap('ember-arts')] });
    expect(versatility.entry.effects).toEqual([
      { kind: 'swap', of: 'fighter-fighting-style#option', at: 'asiLevels', group: 'versatility' },
      { kind: 'swap', of: 'ember-arts#option', at: 'asiLevels', group: 'versatility' },
    ]);
    const grouped = withEntries([arts, flame, smoke, versatility]);
    const style = `${refIn(grouped, 'feature', 'fighter-fighting-style').entryId}#option`;
    const character = hero(grouped, refIn(grouped, 'race', 'human'), 3);
    const holding: AutomatedCharacter = {
      ...character,
      build: { ...character.build, picks: { [style]: ['fighter-fighting-style-defense'], [artsKey]: ['ember-arts-flame'] } },
    };
    const plan = levelUpPlan({ character: holding, before: derive(holding, grouped.library, []), draft: newLevelUpDraft(holding.build), rules: grouped, items: [] });
    const group = plan.steps.find((step) => step.kind === 'swapGroup' && step.id === `swapGroup:${versatility.id}#versatility`);
    expect(group?.kind === 'swapGroup' && group.targets.map(targetId)).toEqual([style]);
    expect(plan.steps.some((step) => step.kind === 'swap' && step.choice.key === artsKey)).toBe(true);
  });
});
