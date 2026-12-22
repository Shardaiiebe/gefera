import { describe, expect, it } from 'vitest';
import { shownFeatures } from '@/characters/automationText';
import { draftSheet, partChoices, prunedBuild, withClass, withPick, withRace, withSubrace } from '@/creation/draftBuild';
import { newBuild, newCharacter, type BuildLevel, type Character } from '@/domain/character';
import { emptyDraftBuild, newDraft, type Draft, type DraftBuild } from '@/domain/draft';
import type { EntryType } from '@/domain/pack';
import { i18n } from '@/i18n/i18n';
import { buildPrintDocument } from '@/print/printDocument';
import { printInputOf } from '@/print/printInput';
import { derive, type OpenChoice, type Sheet } from '@/rules/derive';
import { testName } from '@/rules/testLibrary';
import { levelUpPlan, newLevelUpDraft, withDraftPick, type LevelUpDraft, type LevelUpStep } from './levelUpPlan';
import { coreRules, refIn } from './testRules';

const rules = coreRules();
const { library } = rules;
const ref = (type: EntryType, slug: string) => refIn(rules, type, slug);
const piercerId = ref('feat', 'spellpiercer').entryId;
const TYPES = ['spellpiercer-necrotic', 'spellpiercer-poison', 'spellpiercer-psychic', 'spellpiercer-radiant'];
const firstKey = `${piercerId}#option`;
const secondKey = `${piercerId}#option#2`;

function levels(count: number, feats: readonly number[]): BuildLevel[] {
  return Array.from({ length: count }, (_, index) => ({
    characterLevel: index + 1,
    hitPoints: index === 0 ? { kind: 'max' } : { kind: 'average' },
    improvement: feats.includes(index + 1) ? { kind: 'feat', feat: ref('feat', 'spellpiercer') } : null,
  }));
}

function wizard(count: number, feats: readonly number[], picks: Record<string, string[]> = {}): Character {
  const build = {
    ...newBuild({ str: 8, dex: 14, con: 13, int: 16, wis: 12, cha: 10 }),
    race: { race: ref('race', 'human'), subrace: null, label: null },
    classes: [{ class: ref('class', 'wizard'), subclass: null, levels: levels(count, feats), spellsKnown: [] }],
    picks,
  };
  return { ...newCharacter({ id: 'pc', campaignId: 'k1', name: testName('Pell'), now: 1 }), build };
}

const sheetOf = (character: Character): Sheet => {
  if (character.build === null) {
    throw new Error('Should be automated.');
  }
  return derive({ ...character, build: character.build }, library, []);
};
const choiceOf = (sheet: Sheet, key: string): OpenChoice | undefined => sheet.allChoices.find((choice) => choice.key === key);
const names = (sheet: Sheet) => sheet.features.map((feature) => feature.name);

describe('Spellpiercer in creation', () => {
  const draft: Draft = { ...newDraft({ id: 'd1', campaignId: 'k1', now: 1 }), name: 'Veylan', abilityMethod: 'standardArray' };
  const saved = (build: DraftBuild, ...changes: ((build: DraftBuild) => DraftBuild)[]) =>
    changes.reduce((current, change) => prunedBuild(change(current), library), build);
  const human = saved(
    emptyDraftBuild(),
    (build) => withRace(build, ref('race', 'human')),
    (build) => withSubrace(build, ref('subrace', 'freeborn')),
    (build) => withClass(build, ref('class', 'wizard')),
  );
  const basics = (build: DraftBuild) => partChoices(draftSheet({ ...draft, build }, build, library), build, 'basics');
  const featChoice = basics(human).find((choice) => choice.spec.type === 'feat');

  it("asks for the damage type on the race part once the feat is picked, and shows it as the feat's option", () => {
    if (featChoice === undefined) {
      throw new Error('Should offer a feat.');
    }
    expect(featChoice.options).toContain('spellpiercer');
    const withFeat = saved(human, (build) => withPick(build, featChoice.key, 'spellpiercer', true));
    const typeChoice = basics(withFeat).find((choice) => choice.key === firstKey);
    expect(typeChoice).toMatchObject({ count: 1, picked: [], options: TYPES });

    const withType = saved(withFeat, (build) => withPick(build, firstKey, 'spellpiercer-radiant', true));
    const sheet = draftSheet({ ...draft, build: withType }, withType, library);
    expect(names(sheet)).toEqual(expect.arrayContaining(['Spellpiercer', 'Spellpiercer: Radiant']));
    expect(choiceOf(sheet, firstKey)).toMatchObject({ picked: ['spellpiercer-radiant'] });
  });
});

describe('Spellpiercer on level-up', () => {
  const plan = (character: Character, draft: (start: LevelUpDraft) => LevelUpDraft) => {
    const before = sheetOf(character);
    const build = character.build;
    if (build === null) {
      throw new Error('Should be automated.');
    }
    return levelUpPlan({ character: { ...character, build }, before, draft: draft(newLevelUpDraft(build)), rules, items: [] });
  };
  const takingPiercer = (start: LevelUpDraft): LevelUpDraft => ({ ...start, improvement: { kind: 'feat', feat: ref('feat', 'spellpiercer') } });
  const choiceSteps = (steps: readonly LevelUpStep[]) =>
    steps.flatMap((step) => (step.kind === 'choice' ? [{ key: step.choice.key, options: step.choice.options }] : []));

  it('asks for the type after the feat is taken', () => {
    expect(choiceSteps(plan(wizard(3, []), takingPiercer).steps)).toEqual([{ key: firstKey, options: TYPES }]);
  });

  it('asks a second take for its own type, without the first one', () => {
    const once = wizard(7, [4], { [firstKey]: ['spellpiercer-radiant'] });
    const levelled = plan(once, (start) => withDraftPick(takingPiercer(start), secondKey, ['spellpiercer-necrotic']));
    expect(choiceSteps(levelled.steps)).toEqual([{ key: secondKey, options: TYPES.filter((type) => type !== 'spellpiercer-radiant') }]);
    expect(levelled.build.picks).toMatchObject({ [firstKey]: ['spellpiercer-radiant'], [secondKey]: ['spellpiercer-necrotic'] });
    expect(names(levelled.after).filter((name) => name.startsWith('Spellpiercer'))).toEqual([
      'Spellpiercer',
      'Spellpiercer: Radiant',
      'Spellpiercer',
      'Spellpiercer: Necrotic',
    ]);
  });

  it('numbers the takes in the order they were taken, whichever class gains the level', () => {
    const atLevels = (from: number, count: number, feat: number | null): BuildLevel[] =>
      levels(count, []).map((level) => ({
        ...level,
        characterLevel: level.characterLevel + from - 1,
        improvement: level.characterLevel + from - 1 === feat ? { kind: 'feat', feat: ref('feat', 'spellpiercer') } : null,
      }));
    const base = wizard(0, [], { [firstKey]: ['spellpiercer-radiant'] });
    if (base.build === null) {
      throw new Error('Should be automated.');
    }
    const fighterThreeWizardFour: Character = {
      ...base,
      build: {
        ...base.build,
        classes: [
          { class: ref('class', 'fighter'), subclass: null, levels: atLevels(1, 3, null), spellsKnown: [] },
          { class: ref('class', 'wizard'), subclass: null, levels: atLevels(4, 4, 7), spellsKnown: [] },
        ],
      },
    };
    const levelled = plan(fighterThreeWizardFour, (start) => withDraftPick(takingPiercer(start), secondKey, ['spellpiercer-necrotic']));
    expect(levelled.levelUp?.class.entryId).toBe(ref('class', 'fighter').entryId);
    expect(choiceSteps(levelled.steps)).toEqual([{ key: secondKey, options: TYPES.filter((type) => type !== 'spellpiercer-radiant') }]);
    expect(choiceOf(levelled.after, firstKey)?.picked).toEqual(['spellpiercer-radiant']);
    expect(choiceOf(levelled.after, secondKey)?.picked).toEqual(['spellpiercer-necrotic']);
  });
});

describe('Spellpiercer on the sheet', () => {
  it('shows an open pick for a feat held from before the type was a pick', () => {
    const sheet = sheetOf(wizard(4, [4]));
    expect(sheet.choices).toContainEqual(expect.objectContaining({ key: firstKey, picked: [], options: TYPES }));
    expect(sheet.features.find((feature) => feature.id === piercerId)?.choices.map((choice) => choice.key)).toEqual([firstKey]);
  });

  it('keeps each take to its own type, offering neither take the type the other holds', () => {
    const sheet = sheetOf(wizard(8, [4, 8], { [firstKey]: ['spellpiercer-radiant'], [secondKey]: ['spellpiercer-necrotic'] }));
    expect(choiceOf(sheet, firstKey)?.options).toEqual(TYPES.filter((type) => type !== 'spellpiercer-necrotic'));
    expect(choiceOf(sheet, secondKey)?.options).toEqual(TYPES.filter((type) => type !== 'spellpiercer-radiant'));
    expect(sheet.features.filter((feature) => feature.id === piercerId).map((feature) => feature.choices.map((choice) => choice.key))).toEqual([
      [firstKey],
      [secondKey],
    ]);
    expect(shownFeatures(sheet.features).filter((feature) => feature.id === piercerId).flatMap((feature) => feature.choices)).toEqual([]);
  });

  it('prints the chosen types on the Features page', () => {
    const character = wizard(8, [4, 8], { [firstKey]: ['spellpiercer-radiant'], [secondKey]: ['spellpiercer-necrotic'] });
    const input = printInputOf({ character, items: [], notes: [], companions: [], library, packs: [], levelling: 'milestone', t: i18n.t });
    const page = buildPrintDocument(input, { pages: ['features'] }).pages[0];
    const items = (page?.sections.find((section) => section.id === `features:${piercerId}`)?.blocks ?? []).flatMap((block) =>
      block.kind === 'list' ? block.items.map((item) => item.text) : [],
    );
    expect(items).toEqual(['Spellpiercer', 'Spellpiercer: Radiant', 'Spellpiercer', 'Spellpiercer: Necrotic']);
  });
});
