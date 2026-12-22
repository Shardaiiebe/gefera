import { describe, expect, it } from 'vitest';
import { applyChange, type ChangeContext } from '@/domain/applyChange';
import type { Build, BuildClass, Character } from '@/domain/character';
import type { EntryType } from '@/domain/pack';
import { i18n } from '@/i18n/i18n';
import { derive, type Sheet } from '@/rules/derive';
import { materialize } from '@/rules/materialize';
import { veylan, veylanCoreBuild, veylanItems } from '@/rules/testLibrary';
import { levelUpPlan, newLevelUpDraft, withDraftPick, type LevelUpDraft, type LevelUpPlan } from './levelUpPlan';
import { levelUpSummary } from './levelUpSummary';
import { coreRules, refIn } from './testRules';

const rules = coreRules();
const items = veylanItems(rules.library);
const context: ChangeContext = { library: rules.library, items };
const refOf = (type: EntryType, slug: string) => refIn(rules, type, slug);
const idOf = (type: EntryType, slug: string) => refOf(type, slug).entryId;

// Section 0's level 4 build, as derive.veylan.test.ts checks it.
const target = veylanCoreBuild(rules.library);

function targetCleric(): BuildClass {
  const [cleric] = target.classes;
  if (cleric === undefined) {
    throw new Error('Veylan is a cleric.');
  }
  return cleric;
}
const cleric = targetCleric();

const levelOnePicks = {
  [`${idOf('feature', 'high-elf-cantrip')}#cantrip`]: ['mage-hand'],
  [`${idOf('feature', 'high-elf-extra-language')}#languages`]: ['celestial'],
  [`${idOf('background', 'dockhand')}#gaming-set`]: ['playing-card-set'],
};

function buildAt(levels: Build['classes'][number]['levels'], spellsKnown: string[], picks: Record<string, string[]>): Build {
  return { ...target, classes: [{ ...cleric, levels, spellsKnown }], picks };
}

function levelOne(): Character {
  const build = buildAt([{ characterLevel: 1, hitPoints: { kind: 'max' }, improvement: null }], ['guidance', 'spare-the-dying', 'thaumaturgy'], levelOnePicks);
  const created = materialize({ ...veylan(), build, xp: 0 }, rules.library, items);
  return { ...created, hitPoints: { ...created.hitPoints, current: created.hitPoints.max } };
}

function sheetOf(character: Character): Sheet {
  if (character.build === null) {
    throw new Error('Veylan is automated.');
  }
  return derive({ ...character, build: character.build }, rules.library, items);
}

function planOf(character: Character, draft: LevelUpDraft): LevelUpPlan {
  if (character.build === null) {
    throw new Error('Veylan is automated.');
  }
  return levelUpPlan({ character: { ...character, build: character.build }, before: sheetOf(character), draft, rules, items });
}

function levelledUp(character: Character, plan: LevelUpPlan, at: number): Character {
  if (plan.levelUp === null) {
    throw new Error('No class picked.');
  }
  return applyChange(character, { field: 'levelUp', value: plan.levelUp, at }, context);
}

const stepKinds = (plan: LevelUpPlan) => plan.steps.map((step) => step.kind);
const start = (character: Character) => newLevelUpDraft(character.build ?? { classes: [] });

const one = levelOne();
const twoPlan = planOf(one, start(one));
const two = levelledUp(one, twoPlan, 2);
const threePlan = planOf(two, start(two));
const three = levelledUp(two, threePlan, 3);

const featDraft: LevelUpDraft = { ...start(three), improvement: { kind: 'feat', feat: refOf('feat', 'gift-of-the-deep') } };
const abilityKey = `${idOf('feature', 'gift-of-the-deep-ability')}#ability`;
const spellKey = `${idOf('feature', 'gift-of-the-deep-wis')}#spell`;
const withAbility = withDraftPick(featDraft, abilityKey, ['gift-of-the-deep-wis']);
const fourDraft = { ...withDraftPick(withAbility, spellKey, ['guiding-bolt']), added: ['brine-spark'] };
const fourPlan = planOf(three, fourDraft);
const four = levelledUp(three, fourPlan, 4);

describe('Veylan from level 1 to 4 through the guided level-up', () => {
  it('asks only for the class and hit points at levels 2 and 3', () => {
    expect(stepKinds(twoPlan)).toEqual(['class', 'hitPoints']);
    expect(stepKinds(threePlan)).toEqual(['class', 'hitPoints']);
  });

  it('asks for the improvement and the cantrip at level 4, then the feat choices as they open', () => {
    expect(stepKinds(planOf(three, start(three)))).toEqual(['class', 'hitPoints', 'improvement', 'spells']);
    expect(stepKinds(planOf(three, featDraft))).toEqual(['class', 'hitPoints', 'improvement', 'choice', 'spells']);
    expect(stepKinds(fourPlan)).toEqual(['class', 'hitPoints', 'improvement', 'choice', 'choice', 'spells']);
    expect(fourPlan.steps.find((step) => step.kind === 'spells')).toMatchObject({
      spells: { list: { classes: ['cleric'], spells: [] }, maxLevel: 2, cantrips: { have: 4, max: 4 }, known: null, replaceable: [] },
    });
  });

  it('ends with the build of section 0', () => {
    expect(four.build).toEqual(target);
  });

  it('shows the numbers of section 0', () => {
    const sheet = sheetOf(four);
    expect(sheet.classLine).toBe('Cleric (Tide) 4');
    expect(sheet.abilityScores).toEqual({ str: 8, dex: 16, con: 13, int: 10, wis: 17, cha: 12 });
    expect(sheet.maxHitPoints.value).toBe(27);
    expect(sheet.proficiencyBonus).toBe(2);
    expect(sheet.spellSlots).toEqual([4, 3, 0, 0, 0, 0, 0, 0, 0]);
    expect(sheet.spellcasting[0]).toMatchObject({ attack: 5, dc: 13, cantripsKnown: { have: 4, max: 4 }, prepared: { max: 7 } });
    expect(sheet.armorClass.value).toBe(14);
    expect(sheet.spells.map((spell) => spell.name)).toEqual([
      'Guidance',
      'Spare the Dying',
      'Thaumaturgy',
      'Brine Spark',
      'Entangle',
      'Silent Image',
      'Blur',
      'Darkvision',
      'Mage Hand',
      'Web',
      'Guiding Bolt',
    ]);
    expect(sheet.warnings).toEqual([]);
  });

  it('heals by the hit points each level gains', () => {
    expect([one, two, three, four].map((character) => [character.hitPoints.current, character.hitPoints.max])).toEqual([
      [9, 9],
      [15, 15],
      [21, 21],
      [27, 27],
    ]);
  });

  it('sums up each level', () => {
    expect(levelUpSummary(twoPlan, rules.library, i18n.t)).toEqual({
      level: 2,
      classLine: 'Cleric (Tide) 2',
      rows: [
        { kind: 'maxHitPoints', from: 9, to: 15 },
        { kind: 'features', names: ['Channel Divinity', 'Channel Divinity: Turn Undead', 'Divine Domain feature', 'Channel Divinity: Riptide'] },
        { kind: 'slots', slots: [{ level: 1, count: 3 }] },
        { kind: 'prepare' },
      ],
    });
    expect(levelUpSummary(threePlan, rules.library, i18n.t).rows).toEqual([
      { kind: 'maxHitPoints', from: 15, to: 21 },
      { kind: 'features', names: ['Domain Spells'] },
      { kind: 'spells', names: ['Blur', 'Darkvision'] },
      { kind: 'slots', slots: [{ level: 1, count: 4 }, { level: 2, count: 2 }] },
      { kind: 'prepare' },
    ]);
    const four = levelUpSummary(fourPlan, rules.library, i18n.t);
    expect(four.rows.map((row) => row.kind)).toEqual(['maxHitPoints', 'features', 'spells', 'slots', 'cantrips', 'feat', 'choice', 'choice', 'prepare']);
    expect(four.rows).toContainEqual({ kind: 'features', names: ['Ability Score Improvement', 'Gift of the Deep'] });
    expect(four.rows).toContainEqual({ kind: 'spells', names: ['Brine Spark', 'Web', 'Guiding Bolt'] });
    expect(four.rows).toContainEqual({ kind: 'cantrips', name: 'Cleric', from: 3, to: 4 });
    expect(four.rows).toContainEqual({ kind: 'feat', name: 'Gift of the Deep' });
  });

  it('undoes the last level-up exactly', () => {
    expect(four.lastLevelUp).toMatchObject({ level: 4, at: 4 });
    expect(applyChange(four, { field: 'undoLevelUp' }, context)).toEqual({ ...three, lastLevelUp: null });
  });
});
