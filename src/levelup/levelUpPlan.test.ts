import { describe, expect, it } from 'vitest';
import { spellcastingCountsText } from '@/characters/automationText';
import { schoolsText } from '@/creation/creationText';
import { knownSchools, spellHeldElsewhere, spellSchoolOffers } from '@/creation/draftBuild';
import { BUILD_LIMITS, newBuild, newCharacter, type BuildClass, type BuildLevel } from '@/domain/character';
import type { Requirement } from '@/domain/effects';
import { libraryOf } from '@/domain/library';
import { SRD_PACK_ID, type EntryType } from '@/domain/pack';
import { TEST_EXTRAS_PACK_ID } from '@/domain/testPacks';
import { i18n } from '@/i18n/i18n';
import type { Ability } from '@/rules/abilities';
import { derive, type AutomatedCharacter, type Sheet } from '@/rules/derive';
import { otherSchoolsLeft } from '@/rules/spellbook';
import { testName } from '@/rules/testLibrary';
import {
  draftPicks,
  featOptions,
  gainedChoices,
  improvementFits,
  levelUpPlan,
  newClassOptions,
  newLevelUpDraft,
  offeredSpellsKnown,
  spellFresh,
  spellHeld,
  stepRefusal,
  withDraftPick,
  withLevelClass,
  type LevelUpDraft,
  type LevelUpPlan,
  type LevelUpStep,
} from './levelUpPlan';
import { levelUpSummary } from './levelUpSummary';
import { summaryRowText } from './levelUpText';
import { coreRules, refIn } from './testRules';

const rules = coreRules();
const refOf = (type: EntryType, slug: string) => refIn(rules, type, slug);
const idOf = (type: EntryType, slug: string) => refOf(type, slug).entryId;

function levels(count: number): BuildLevel[] {
  return Array.from({ length: count }, (_, index) => ({
    characterLevel: index + 1,
    hitPoints: index === 0 ? { kind: 'max' } : { kind: 'average' },
    improvement: null,
  }));
}

// A human: the SRD human adds 1 to every score.
function hero(classes: readonly Omit<BuildClass, 'levels'>[], counts: readonly number[], scores: Partial<Record<Ability, number>> = {}): AutomatedCharacter {
  let next = 0;
  const built = classes.map((cls, index) => {
    const count = counts[index] ?? 1;
    const own = levels(next + count).slice(next);
    next += count;
    return { ...cls, levels: own };
  });
  return {
    ...newCharacter({ id: 'hero', campaignId: 'k1', name: testName('Hero'), now: 1 }),
    build: { ...newBuild({ str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8, ...scores }), race: { race: refOf('race', 'human'), subrace: null, label: null }, classes: built },
  };
}

const classOf = (slug: string, subclass: string | null = null, spellsKnown: string[] = []) => ({
  class: refOf('class', slug),
  subclass: subclass === null ? null : refOf('subclass', subclass),
  spellsKnown,
});

const sheetOf = (character: AutomatedCharacter): Sheet => derive(character, rules.library, []);
const planOf = (character: AutomatedCharacter, draft: LevelUpDraft = newLevelUpDraft(character.build)): LevelUpPlan =>
  levelUpPlan({ character, before: sheetOf(character), draft, rules, items: [] });
const stepOf = <K extends LevelUpStep['kind']>(plan: LevelUpPlan, kind: K) =>
  plan.steps.find((step): step is Extract<LevelUpStep, { kind: K }> => step.kind === kind);

describe('levelUpPlan', () => {
  const fighter = hero([classOf('fighter')], [2], { int: 11 });

  it('offers the subclass at the class level that gains it, and refuses Next without one', () => {
    const plan = planOf(fighter);
    const subclass = stepOf(plan, 'subclass');
    expect(plan.classLevel).toBe(3);
    expect(subclass?.title).toBe('Martial Archetype');
    const ownPacks = [SRD_PACK_ID, TEST_EXTRAS_PACK_ID];
    expect(subclass?.options.filter((option) => ownPacks.includes(option.packId)).map((option) => option.entry.name)).toEqual(['Champion', 'Runeguard', 'Tactician']);
    expect(subclass === undefined ? null : stepRefusal(subclass, newLevelUpDraft(fighter.build))).toEqual({ kind: 'pickSubclass' });
  });

  it('adds the steps the picked subclass brings after the subclass step', () => {
    const plan = planOf(fighter, { ...newLevelUpDraft(fighter.build), subclass: refOf('subclass', 'tactician') });
    expect(plan.steps.map((step) => (step.kind === 'choice' ? [step.choice.spec.type, step.choice.count] : step.kind))).toEqual([
      'class',
      'hitPoints',
      'subclass',
      ['tool', 2],
      ['feature', 2],
    ]);
    expect(plan.steps.flatMap((step) => (step.kind === 'choice' ? [step.choice.key] : []))).toEqual([
      `${idOf('feature', 'tactician-field-studies')}#tools`,
      `${idOf('feature', 'tactician-gambits')}#gambits`,
    ]);
    expect(plan.levelUp?.subclass).toEqual(refOf('subclass', 'tactician'));
  });

  it('gives a Runeguard cantrips and spells of 1st level', () => {
    const plan = planOf(fighter, { ...newLevelUpDraft(fighter.build), subclass: refOf('subclass', 'runeguard') });
    expect(stepOf(plan, 'spells')?.spells).toMatchObject({ list: { classes: ['wizard'], spells: [] }, maxLevel: 1, cantrips: { have: 0, max: 1 }, known: { have: 0, max: 4 } });
  });

  it('saves only the spells the spells step still offers', () => {
    const knight = { ...newLevelUpDraft(fighter.build), subclass: refOf('subclass', 'runeguard') };
    const picks = { added: ['fire-bolt', 'light', 'shield', 'magic-missile', 'misty-step'], swapOut: null, swapIn: null, cantripOut: null, cantripIn: null };
    expect(planOf(fighter, { ...knight, ...picks }).levelUp?.spellsKnown).toEqual({ added: ['fire-bolt', 'light', 'shield', 'magic-missile'], swapped: null, cantripSwapped: null });
    const champion = planOf(fighter, { ...knight, ...picks, subclass: refOf('subclass', 'champion') });
    expect(stepOf(champion, 'spells')).toBeUndefined();
    expect(champion.levelUp?.spellsKnown).toEqual({ added: [], swapped: null, cantripSwapped: null });
    expect(champion.after.spells).toEqual([]);
  });

  it('offers spells by the step: cantrips and spells while asked for, a swap for a listed spell, nothing known', () => {
    const levels: Record<string, number> = { light: 0, 'vicious-mockery': 0, sleep: 1, heroism: 1, 'hold-person': 2, 'faerie-fire': 1 };
    const levelOf = (slug: string) => levels[slug] ?? null;
    const spells = { classId: 'bard', list: { classes: ['bard'], spells: [] }, maxLevel: 1, cantrips: null, known: { have: 4, max: 5 }, book: null, schools: null, replaceable: ['sleep'], cantripsReplaceable: [], cantripGroup: null };
    const known = ['vicious-mockery', 'sleep'];
    const draft = { added: ['light', 'faerie-fire', 'hold-person', 'sleep'], copied: ['heroism'], swapOut: 'sleep', swapIn: 'heroism', cantripOut: null, cantripIn: null };
    expect(offeredSpellsKnown(spells, known, draft, levelOf)).toEqual({ added: ['faerie-fire'], swapped: { out: 'sleep', in: 'heroism' }, cantripSwapped: null });
    expect(offeredSpellsKnown({ ...spells, replaceable: [] }, known, draft, levelOf).swapped).toBeNull();
    expect(offeredSpellsKnown(spells, known, { ...draft, swapIn: 'hold-person' }, levelOf).swapped).toBeNull();
    expect(offeredSpellsKnown({ ...spells, cantrips: { have: 0, max: 1 }, known: null }, known, draft, levelOf).added).toEqual(['light']);
    expect(offeredSpellsKnown(null, known, draft, levelOf)).toEqual({ added: [], swapped: null, cantripSwapped: null });
  });

  it('offers a book caster its free spells and the copied ones within its level, after the free ones', () => {
    const levels: Record<string, number> = { shield: 1, sleep: 1, 'magic-missile': 1, 'mirror-image': 2 };
    const levelOf = (slug: string) => levels[slug] ?? null;
    const spells = { classId: 'wizard', list: { classes: ['wizard'], spells: [] }, maxLevel: 1, cantrips: null, known: null, book: { free: 2 }, schools: null, replaceable: [], cantripsReplaceable: [], cantripGroup: null };
    const draft = { added: ['shield', 'sleep'], copied: ['magic-missile', 'mirror-image', 'shield', 'sleep'], swapOut: null, swapIn: null, cantripOut: null, cantripIn: null };
    expect(offeredSpellsKnown(spells, ['sleep'], draft, levelOf)).toEqual({ added: ['shield', 'magic-missile'], swapped: null, cantripSwapped: null });
    expect(offeredSpellsKnown({ ...spells, book: null }, [], draft, levelOf).added).toEqual([]);
  });

  it('stops the free and copied spells at the limit of known spells a build can hold, the free ones first', () => {
    const levelOf = () => 1;
    const spells = { classId: 'wizard', list: { classes: ['wizard'], spells: [] }, maxLevel: 1, cantrips: null, known: null, book: { free: 2 }, schools: null, replaceable: [], cantripsReplaceable: [], cantripGroup: null };
    const known = Array.from({ length: BUILD_LIMITS.spellsKnownMax - 1 }, (_, index) => `spell-${String(index)}`);
    const draft = { added: ['shield', 'sleep'], copied: ['identify'], swapOut: null, swapIn: null, cantripOut: null, cantripIn: null };
    expect(offeredSpellsKnown(spells, known, draft, levelOf).added).toEqual(['shield']);
    expect(offeredSpellsKnown(spells, known.slice(2), draft, levelOf).added).toEqual(['shield', 'sleep', 'identify']);
    expect(offeredSpellsKnown(spells, [...known, 'light'], draft, levelOf).added).toEqual([]);
  });

  it('lets a known caster pick its new spell and replace one it knows', () => {
    const bard = hero([classOf('bard', null, ['vicious-mockery', 'light', 'healing-word', 'charm-person', 'sleep', 'thunderwave'])], [1]);
    const spells = stepOf(planOf(bard), 'spells')?.spells;
    expect(spells).toMatchObject({ list: { classes: ['bard'], spells: [] }, maxLevel: 1, cantrips: null, known: { have: 4, max: 5 } });
    expect(spells?.replaceable).toEqual(['healing-word', 'charm-person', 'sleep', 'thunderwave']);

    const draft = { ...newLevelUpDraft(bard.build), added: ['faerie-fire'], swapOut: 'sleep', swapIn: 'heroism', cantripOut: null, cantripIn: null };
    expect(planOf(bard, draft).levelUp?.spellsKnown).toEqual({ added: ['faerie-fire'], swapped: { out: 'sleep', in: 'heroism' }, cantripSwapped: null });
  });

  it('has the subclass prestidigitation on a Gloamthief sheet, so its cantrip picker lists it as held', () => {
    const rogue = hero([classOf('rogue')], [2]);
    const draft = { ...newLevelUpDraft(rogue.build), subclass: refOf('subclass', 'gloamthief'), added: ['fire-bolt'] };
    const plan = planOf(rogue, draft);
    expect(stepOf(plan, 'spells')?.spells).toMatchObject({ list: { classes: ['wizard'], spells: [] }, cantrips: { max: 3 } });
    expect(spellHeldElsewhere(plan.after.spells, draft.added, 'prestidigitation')).toBe(true);
    expect(spellHeldElsewhere(plan.after.spells, draft.added, 'fire-bolt')).toBe(false);
    expect(spellFresh(plan, draft, idOf('class', 'rogue'))('prestidigitation')).toBe(true);
    expect(spellHeld(plan, draft)('prestidigitation')).toBe(true);
    expect(spellHeld(plan, draft)('fire-bolt')).toBe(false);
    expect(spellHeld(plan, draft)('light')).toBe(false);
  });

  it('leaves out of the class spell pickers the spells the class knows and the ones the level-up replaces', () => {
    const bard = hero([classOf('bard', null, ['vicious-mockery', 'light', 'healing-word', 'charm-person', 'sleep', 'thunderwave'])], [1]);
    const draft = { ...newLevelUpDraft(bard.build), swapOut: 'sleep', swapIn: 'heroism' };
    const plan = planOf(bard, draft);
    const fresh = spellFresh(plan, draft, idOf('class', 'bard'));
    expect(fresh('healing-word')).toBe(false);
    expect(fresh('sleep')).toBe(false);
    expect(fresh('faerie-fire')).toBe(true);
    expect(spellHeld(plan, draft)('heroism')).toBe(false);
  });

  it('asks a wizard for two spells for the book at 2nd level, takes copied ones on top and prepares Int + level', () => {
    const book = ['shield', 'magic-missile', 'sleep', 'mage-armor', 'detect-magic', 'burning-hands'];
    const wizard = hero([classOf('wizard', null, ['fire-bolt', 'light', 'prestidigitation', ...book])], [1], { int: 15 });
    expect(stepOf(planOf(wizard), 'spells')?.spells).toMatchObject({
      list: { classes: ['wizard'], spells: [] },
      maxLevel: 1,
      cantrips: null,
      known: null,
      book: { free: 2 },
      schools: null,
      replaceable: [],
    });

    const draft = { ...newLevelUpDraft(wizard.build), added: ['feather-fall', 'thunderwave'], copied: ['identify', 'mirror-image'] };
    const plan = planOf(wizard, draft);
    expect(plan.levelUp?.spellsKnown).toEqual({ added: ['feather-fall', 'thunderwave', 'identify'], swapped: null, cantripSwapped: null });
    const line = plan.after.spellcasting.find((each) => each.key === idOf('class', 'wizard'));
    expect(line).toMatchObject({ book: { have: 9, free: 8, maxLevel: 1 }, prepared: { have: 0, max: 5 } });
    expect(line === undefined ? null : spellcastingCountsText(line, i18n.t)).toBe('Wizard · Spellbook 9 · 0 of 5 prepared · 3 of 3 cantrips');
    const rows = levelUpSummary(plan, rules.library, i18n.t).rows.map((row) => summaryRowText(row, rules.library, i18n.t));
    expect(rows).toEqual(expect.arrayContaining(['Spells: Feather Fall, Thunderwave, Identify', 'Wizard spellbook: 6 → 9']));
  });

  it('narrows a Runeguard to abjuration and divination once its spell from any school is taken, and warns past it', () => {
    const knight = { ...newLevelUpDraft(fighter.build), subclass: refOf('subclass', 'runeguard') };
    const schools = stepOf(planOf(fighter, knight), 'spells')?.spells.schools ?? null;
    expect(schools).toEqual({ only: ['abjuration', 'divination'], anyAt: [3, 9, 15] });
    const spell = (slug: string) => {
      const entry = rules.library.bySlug('spell', slug);
      if (entry === undefined) {
        throw new Error(`No spell ${slug}.`);
      }
      return entry;
    };
    const leftWith = (known: readonly string[], level = 3) =>
      schools === null ? 0 : otherSchoolsLeft(schools, level, knownSchools(known, rules.library));
    expect(leftWith([])).toBe(1);
    expect(spellSchoolOffers(schools, leftWith([]), spell('sleep'))).toBe(true);
    expect(spellSchoolOffers(schools, leftWith(['sleep']), spell('charm-person'))).toBe(false);
    expect(spellSchoolOffers(schools, leftWith(['sleep']), spell('shield'))).toBe(true);
    expect(spellSchoolOffers(schools, leftWith(['sleep']), spell('mage-hand'))).toBe(true);
    expect(leftWith(['sleep'], 8)).toBe(0);
    expect(leftWith(['sleep'], 9)).toBe(1);

    const plan = planOf(fighter, { ...knight, added: ['sleep', 'charm-person', 'shield'] });
    expect(plan.levelUp?.spellsKnown.added).toEqual(['sleep', 'charm-person', 'shield']);
    const left = leftWith(plan.build.classes[0]?.spellsKnown ?? []);
    expect(left).toBe(-1);
    expect(schools === null ? null : schoolsText(schools, left, i18n.t)).toBe('Abjuration or divination spells · 1 too many from other schools');
    expect(schools === null ? null : schoolsText(schools, 1, i18n.t)).toBe('Abjuration or divination spells · 1 may be from any school');
  });

  it('asks a sorcerer for one more Metamagic option at 10th and 17th on the 3rd-level choice', () => {
    const metamagic = `${idOf('feature', 'metamagic-1')}#option`;
    const steps = (level: number) =>
      planOf(hero([classOf('sorcerer')], [level])).steps.flatMap((step) =>
        step.kind === 'choice' && step.choice.key.includes('metamagic') ? [[step.choice.key, step.choice.count]] : [],
      );
    expect(steps(2)).toEqual([[metamagic, 2]]);
    expect(steps(9)).toEqual([[metamagic, 3]]);
    expect(steps(10)).toEqual([]);
    expect(steps(16)).toEqual([[metamagic, 4]]);
  });

  it('lists only the Metamagic option picked at 10th in the summary', () => {
    const metamagic = `${idOf('feature', 'metamagic-1')}#option`;
    const held = ['metamagic-quickened-spell', 'metamagic-subtle-spell'];
    const sorcerer = hero([classOf('sorcerer')], [9]);
    const character = { ...sorcerer, build: { ...sorcerer.build, picks: { [metamagic]: held } } };
    const plan = planOf(character, withDraftPick(newLevelUpDraft(character.build), metamagic, [...held, 'metamagic-twinned-spell']));
    const choiceRows = levelUpSummary(plan, rules.library, i18n.t).rows.flatMap((row) => (row.kind === 'choice' ? [summaryRowText(row, rules.library, i18n.t)] : []));
    expect(choiceRows).toEqual(['Sorcerer: Metamagic: Twinned Spell']);
  });

  it('asks for the improvement at an ASI level and refuses an incomplete one', () => {
    const plan = planOf(hero([classOf('fighter', 'champion')], [3]));
    const step = stepOf(plan, 'improvement');
    expect(step).toBeDefined();
    const refusal = (improvement: LevelUpDraft['improvement']) =>
      step === undefined ? null : stepRefusal(step, { ...newLevelUpDraft({ classes: [] }), improvement });
    expect(refusal({ kind: 'two', first: 'str', second: null })).toEqual({ kind: 'pickTwo' });
    expect(refusal({ kind: 'two', first: 'str', second: 'str' })).toEqual({ kind: 'different' });
    expect(refusal({ kind: 'two', first: 'str', second: 'con' })).toBeNull();
    expect(refusal({ kind: 'one', ability: null })).toEqual({ kind: 'pickOne' });
    expect(refusal({ kind: 'feat', feat: null })).toEqual({ kind: 'pickFeat' });
  });

  it('refuses an improvement that would take a score above 20', () => {
    const strong = hero([classOf('fighter', 'champion')], [3], { str: 19, con: 18 });
    const step = stepOf(planOf(strong), 'improvement');
    expect(step?.scores).toMatchObject({ str: 20, con: 19 });
    const refusal = (improvement: LevelUpDraft['improvement']) =>
      step === undefined ? null : stepRefusal(step, { ...newLevelUpDraft({ classes: [] }), improvement });
    expect(refusal({ kind: 'two', first: 'str', second: 'dex' })).toEqual({ kind: 'overCap' });
    expect(refusal({ kind: 'two', first: 'con', second: 'dex' })).toBeNull();
    expect(refusal({ kind: 'one', ability: 'con' })).toEqual({ kind: 'overCap' });
    expect(refusal({ kind: 'one', ability: 'dex' })).toBeNull();
    expect(improvementFits({ str: 18, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, 'str', 2)).toBe(true);
  });

  it('saves the improvement, and a feat takes the place of the scores', () => {
    const champion = hero([classOf('fighter', 'champion')], [3]);
    const two = planOf(champion, { ...newLevelUpDraft(champion.build), improvement: { kind: 'two', first: 'str', second: 'con' } });
    expect(two.levelUp?.improvement).toEqual({ kind: 'asi', bonuses: { str: 1, con: 1 } });
    expect(two.after.abilityScores).toMatchObject({ str: 17, con: 15 });
    const feat = planOf(champion, { ...newLevelUpDraft(champion.build), improvement: { kind: 'feat', feat: refOf('feat', 'grappler') } });
    expect(feat.levelUp?.improvement).toEqual({ kind: 'feat', feat: refOf('feat', 'grappler') });
  });

  it('takes a rolled hit die and refuses a roll the die cannot make', () => {
    const draft: LevelUpDraft = { ...newLevelUpDraft(fighter.build), hitPoints: { kind: 'rolled', text: '7' } };
    const plan = planOf(fighter, draft);
    expect(plan.levelUp?.hitPoints).toEqual({ kind: 'rolled', roll: 7 });
    const step = stepOf(plan, 'hitPoints');
    expect(step).toMatchObject({ die: 'd10', average: 6, constitution: 2 });
    expect(step === undefined ? null : stepRefusal(step, { ...draft, hitPoints: { kind: 'rolled', text: '11' } })).toEqual({ kind: 'roll', max: 10 });
    expect(step === undefined ? null : stepRefusal(step, draft)).toBeNull();
  });

  it('starts a new class at level 1 with its multiclass proficiencies and warns when the scores fall short', () => {
    expect(newClassOptions(rules, fighter.build).map((entry) => entry.entry.name)).not.toContain('Fighter');
    const draft = withLevelClass(newLevelUpDraft(fighter.build), true, refOf('class', 'wizard'));
    const plan = planOf(fighter, draft);
    expect(plan.classLevel).toBe(1);
    expect(plan.after.classLine).toBe('Fighter 2 / Wizard 1');
    expect(plan.after.warnings).toContainEqual({ kind: 'multiclassPrerequisite', className: 'Wizard' });
    expect(stepOf(plan, 'spells')?.spells).toMatchObject({ list: { classes: ['wizard'], spells: [] }, cantrips: { max: 3 }, known: null });
    expect(stepRefusal({ kind: 'class', id: 'class' }, withLevelClass(draft, true, null))).toEqual({ kind: 'pickClass' });
  });

  it('takes a Rogue as a second class with one skill and average hit points', () => {
    const draft = withLevelClass(newLevelUpDraft(fighter.build), true, refOf('class', 'rogue'));
    const plan = planOf(fighter, draft);
    const skills = plan.steps.filter((step) => step.kind === 'choice' && step.choice.spec.type === 'skill');
    expect(skills.map((step) => (step.kind === 'choice' ? step.choice.count : 0))).toEqual([1]);
    expect(stepOf(plan, 'hitPoints')).toMatchObject({ die: 'd8', average: 5, constitution: 2 });
    expect(plan.levelUp?.hitPoints).toEqual({ kind: 'average' });
    expect(plan.after.maxHitPoints.value - plan.before.maxHitPoints.value).toBe(7);
  });

  it('starts the picks over when the class changes', () => {
    const draft = withDraftPick(newLevelUpDraft(fighter.build), 'some#choice', ['a']);
    expect(withLevelClass(draft, true, refOf('class', 'wizard')).picks).toEqual({});
    expect(draftPicks(draft, { picks: { 'other#choice': ['b'] } }, 'other#choice')).toEqual(['b']);
    expect(draftPicks(draft, { picks: {} }, 'some#choice')).toEqual(['a']);
  });

  it('keeps only the picks of choices the level asks for', () => {
    const draft = withDraftPick(newLevelUpDraft(fighter.build), `${idOf('feature', 'fighter-fighting-style')}#option`, ['fighter-fighting-style-archery']);
    expect(planOf(fighter, draft).levelUp?.picks).toEqual({});
  });
});

describe('gainedChoices', () => {
  it('lists the choices that are new or take more picks', () => {
    const before = sheetOf(hero([classOf('fighter')], [1]));
    const choice = (key: string, count: number) => ({ key, count, source: { id: 'x', name: 'X', level: null }, classId: null, spec: { type: 'skill' as const, from: 'any' as const }, picked: [], wasted: [], invalid: [], options: null, classSpells: null });
    const after = { ...before, allChoices: [...before.allChoices, choice('new#one', 1), choice('none#zero', 0)] };
    expect(gainedChoices(before, after).map((each) => each.key)).toEqual(['new#one']);
    const grown = { ...before, allChoices: before.allChoices.map((each) => ({ ...each, count: each.count + 1 })) };
    expect(gainedChoices(before, grown).map((each) => each.key)).toEqual(before.allChoices.map((each) => each.key));
  });
});

describe('featOptions', () => {
  it('offers the feats whose requirements hold, not one already taken', () => {
    const strong = hero([classOf('fighter', 'champion')], [3], { str: 12 });
    const weak = hero([classOf('fighter', 'champion')], [3], { str: 11 });
    const names = (character: AutomatedCharacter) => featOptions(rules, character.build, sheetOf(character)).map((feat) => feat.entry.name);
    expect(names(strong)).toContain('Grappler');
    expect(names(weak)).not.toContain('Grappler');
    expect(names(weak)).toContain('Deep Reserves');

    const reserves = hero([classOf('fighter', 'champion')], [4]);
    const [fighterClass] = reserves.build.classes;
    const withReserves: AutomatedCharacter = {
      ...reserves,
      build: {
        ...reserves.build,
        classes: fighterClass === undefined ? [] : [{ ...fighterClass, levels: fighterClass.levels.map((level) => (level.characterLevel === 4 ? { ...level, improvement: { kind: 'feat', feat: refOf('feat', 'deep-reserves') } } : level)) }],
      },
    };
    expect(names(withReserves)).not.toContain('Deep Reserves');

    const reservesEntry = rules.library.bySlug('feat', 'deep-reserves');
    if (reservesEntry === undefined) {
      throw new Error('Should hold Deep Reserves.');
    }
    const withCopy = { ...rules, entries: [...rules.entries, { ...reservesEntry, id: 'other:feat:deep-reserves', packId: 'other' }] };
    const offered = featOptions(withCopy, withReserves.build, sheetOf(withReserves)).map((feat) => feat.id);
    expect(offered).not.toContain('other:feat:deep-reserves');
    expect(featOptions(withCopy, reserves.build, sheetOf(reserves)).map((feat) => feat.id)).toContain('other:feat:deep-reserves');

    const repeatable = { ...rules, entries: rules.entries.map((entry) => (entry.id === reservesEntry.id ? { ...reservesEntry, entry: { ...reservesEntry.entry, repeatable: true } } : entry)) };
    expect(featOptions(repeatable, withReserves.build, sheetOf(withReserves)).map((feat) => feat.id)).toContain(reservesEntry.id);
  });

  it('checks the ability to cast a spell and armour proficiency', () => {
    const reservesEntry = rules.library.bySlug('feat', 'deep-reserves');
    if (reservesEntry === undefined) {
      throw new Error('Should hold Deep Reserves.');
    }
    const requiring = (requires: Requirement) => ({
      ...rules,
      entries: rules.entries.map((entry) => (entry.id === reservesEntry.id ? { ...reservesEntry, entry: { ...reservesEntry.entry, requires } } : entry)),
    });
    const offers = (requires: Requirement, character: AutomatedCharacter) =>
      featOptions(requiring(requires), character.build, sheetOf(character)).some((feat) => feat.id === reservesEntry.id);
    const fighter = hero([classOf('fighter', 'champion')], [3]);
    const wizard = hero([classOf('wizard', 'evocation')], [3]);
    expect(offers({ spellcaster: true }, fighter)).toBe(false);
    expect(offers({ spellcaster: true }, wizard)).toBe(true);
    expect(offers({ armor: 'heavy' }, fighter)).toBe(true);
    expect(offers({ armor: 'heavy' }, wizard)).toBe(false);
  });

  it('offers no feat whose rule is off, though the library holds it for a choice that grants one', () => {
    const withoutFeats = { ...rules, library: libraryOf(rules.entries, []) };
    const fighter = hero([classOf('fighter', 'champion')], [3]);

    expect(withoutFeats.library.bySlug('feat', 'deep-reserves')).toBeDefined();
    expect(featOptions(withoutFeats, fighter.build, sheetOf(fighter))).toEqual([]);
  });
});
