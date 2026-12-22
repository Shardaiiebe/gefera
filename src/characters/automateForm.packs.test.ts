import { describe, expect, it } from 'vitest';
import { choiceOptions, withChoicePicks } from '@/creation/draftBuild';
import { applyChange, type ChangeContext } from '@/domain/applyChange';
import { newCharacter, type Character } from '@/domain/character';
import { coreRules, refIn } from '@/levelup/testRules';
import { derive, type OpenChoice } from '@/rules/derive';
import { testName } from '@/rules/testLibrary';
import { fillInChoices, fillInStep, picksOver, withStepPicks, type AutomatedToggle, type FillInStep } from './automateForm';

const rules = coreRules();
const context: ChangeContext = { library: rules.library, items: [] };
const ulf: Character = {
  ...newCharacter({ id: 'u', campaignId: 'k1', name: testName('Ulf'), now: 1 }),
  race: 'Human',
  classes: [
    { name: 'Barbarian', level: 3 },
    { name: 'Bard', level: 2 },
  ],
};
const toggle: AutomatedToggle = {
  to: 'automated',
  race: { race: refIn(rules, 'race', 'human'), subrace: null, label: null },
  background: refIn(rules, 'background', 'wainwright'),
  classes: [
    { class: refIn(rules, 'class', 'barbarian'), subclass: refIn(rules, 'subclass', 'ridgewalker'), spellsKnown: [] },
    { class: refIn(rules, 'class', 'bard'), subclass: null, spellsKnown: [] },
  ],
  picks: {},
};
const barbarian = 'srd-5.1:class:barbarian';
const bard = 'srd-5.1:class:bard';
const wainwright = 'test-extras:background:wainwright';
const spiritMark = 'test-extras:feature:ridgewalker-spirit-mark#option';

function stepOf(from: AutomatedToggle): FillInStep {
  const step = fillInStep(ulf, from, context);
  if (step === null) {
    throw new Error('The fill-in made no build.');
  }
  return step;
}

function picked(from: AutomatedToggle, choice: OpenChoice, ids: readonly string[]): AutomatedToggle {
  return withStepPicks(from, withChoicePicks(stepOf(from).build, choice, ids));
}

function choiceIn(choices: readonly OpenChoice[], key: string): OpenChoice {
  const choice = choices.find((candidate) => candidate.key === key);
  if (choice === undefined) {
    throw new Error(`No choice ${key}.`);
  }
  return choice;
}

describe('the fill-in picks step', () => {
  const start = stepOf(toggle);

  it('lists the choices of the race, background, classes and subclass, then the class spells', () => {
    expect(fillInChoices(start, start.sheet.choices, rules.library).map((choice) => choice.key)).toEqual([
      'srd-5.1:race:human#languages',
      `${wainwright}#tools`,
      `${wainwright}#languages`,
      `${barbarian}#skills`,
      spiritMark,
      `${bard}#multiclass-skill`,
      `${bard}#multiclass-tool`,
      `${bard}#knownCantrips`,
      `${bard}#knownSpells`,
    ]);
  });

  it('stores the picks in the build it fills in, so those choices are no longer open', () => {
    let next = toggle;
    const choices = fillInChoices(start, start.sheet.choices, rules.library);
    next = picked(next, choiceIn(choices, `${wainwright}#tools`), ['smiths-tools']);
    next = picked(next, choiceIn(choices, `${wainwright}#languages`), ['dwarvish']);
    next = picked(next, choiceIn(choices, spiritMark), ['ridgewalker-spirit-mark-stone']);
    next = picked(next, choiceIn(choices, `${bard}#knownCantrips`), ['vicious-mockery']);
    expect(next.picks).toEqual({
      [`${wainwright}#tools`]: ['smiths-tools'],
      [`${wainwright}#languages`]: ['dwarvish'],
      [spiritMark]: ['ridgewalker-spirit-mark-stone'],
    });
    expect(next.classes.map((row) => row.spellsKnown)).toEqual([[], ['vicious-mockery']]);

    const filled = applyChange(ulf, { field: 'manualToggle', value: next }, context);
    if (filled.build === null) {
      throw new Error('The fill-in made no build.');
    }
    expect(filled.build.picks).toEqual(next.picks);
    expect(filled.build.classes.map((buildClass) => buildClass.spellsKnown)).toEqual([[], ['vicious-mockery']]);
    const sheet = derive({ ...filled, build: filled.build }, rules.library, []);
    expect(sheet.warnings.filter((warning) => warning.kind === 'missingSlug')).toEqual([]);
    expect(sheet.features.map((feature) => feature.name)).toContain('Spirit Mark: Stone');
    const open = sheet.choices.map((choice) => choice.key);
    expect(open).not.toContain(`${wainwright}#tools`);
    expect(open).not.toContain(`${wainwright}#languages`);
    expect(open).not.toContain(spiritMark);
    expect(open).toContain(`${barbarian}#skills`);
    expect(open).toContain(`${bard}#knownCantrips`);
    expect(filled.spells.map((spell) => spell.name)).toContain('Vicious Mockery');
  });

  it('leaves every choice open when nothing is picked', () => {
    const filled = applyChange(ulf, { field: 'manualToggle', value: toggle }, context);
    expect(filled.build?.picks).toEqual({});
    if (filled.build === null) {
      throw new Error('The fill-in made no build.');
    }
    expect(derive({ ...filled, build: filled.build }, rules.library, []).choices.map((choice) => choice.key)).toEqual(
      expect.arrayContaining([`${wainwright}#tools`, `${wainwright}#languages`, spiritMark]),
    );
  });

  it('keeps a full class spell choice listed with its picks', () => {
    const cantrips = choiceIn(fillInChoices(start, start.sheet.choices, rules.library), `${bard}#knownCantrips`);
    const full = picked(toggle, cantrips, ['vicious-mockery', 'minor-illusion']);
    const step = stepOf(full);
    expect(step.sheet.choices.map((choice) => choice.key)).not.toContain(`${bard}#knownCantrips`);
    expect(choiceIn(fillInChoices(step, start.sheet.choices, rules.library), `${bard}#knownCantrips`).picked).toEqual(['vicious-mockery', 'minor-illusion']);
  });

  it('lists the choices of a feat a choice picks', () => {
    const human = { ...toggle, race: { race: refIn(rules, 'race', 'human'), subrace: refIn(rules, 'subrace', 'freeborn'), label: null } };
    const first = stepOf(human);
    const feat = first.sheet.allChoices.find((choice) => choice.spec.type === 'feat');
    if (feat === undefined) {
      throw new Error('Freeborn has no feat choice.');
    }
    expect(fillInChoices(first, first.sheet.choices, rules.library).map((choice) => choice.key)).toContain(feat.key);
    const drilled = stepOf(picked(human, feat, ['arms-drill']));
    expect(fillInChoices(drilled, first.sheet.choices, rules.library).map((choice) => choice.source.name)).toContain('Arms Drill');
  });

  it('finds a choice with more picks than it takes', () => {
    const choices = fillInChoices(start, start.sheet.choices, rules.library);
    expect(picksOver(choices, start.build, rules.library)).toBe(false);
    const twice = picked(toggle, choiceIn(choices, `${wainwright}#languages`), ['dwarvish', 'elvish']);
    const step = stepOf(twice);
    expect(picksOver(fillInChoices(step, start.sheet.choices, rules.library), step.build, rules.library)).toBe(true);
  });

  describe('a Rogue with expertise set by hand', () => {
    const rogue: Character = {
      ...ulf,
      race: '',
      classes: [{ name: 'Rogue', level: 6 }],
      skills: { ...ulf.skills, stealth: 'expertise', deception: 'expertise', acrobatics: 'proficient', perception: 'proficient' },
    };
    const rogueToggle: AutomatedToggle = {
      to: 'automated',
      race: null,
      background: null,
      classes: [{ class: refIn(rules, 'class', 'rogue'), subclass: null, spellsKnown: [] }],
      picks: {},
    };
    const first = 'srd-5.1:feature:rogue-expertise-1#expertise';
    const second = 'srd-5.1:feature:rogue-expertise-2#expertise';
    const rogueStep = (from: AutomatedToggle) => {
      const step = fillInStep(rogue, from, context);
      if (step === null) {
        throw new Error('The fill-in made no build.');
      }
      return step;
    };
    const offered = (step: FillInStep, key: string) =>
      choiceOptions(choiceIn(fillInChoices(step, step.sheet.choices, rules.library), key), rules, step.sheet).map((option) => option.id);

    it('offers the skills set by hand for expertise', () => {
      expect(offered(rogueStep(rogueToggle), first)).toEqual(['acrobatics', 'deception', 'perception', 'stealth', 'tool:thieves-tools']);
    });

    it('does not offer a skill another expertise choice already gives expertise', () => {
      const start = rogueStep(rogueToggle);
      const skills = choiceIn(fillInChoices(start, start.sheet.choices, rules.library), 'srd-5.1:class:rogue#skills');
      const withSkills = withStepPicks(rogueToggle, withChoicePicks(start.build, skills, ['stealth', 'deception']));
      const skilled = rogueStep(withSkills);
      const withExpertise = withStepPicks(
        withSkills,
        withChoicePicks(skilled.build, choiceIn(fillInChoices(skilled, start.sheet.choices, rules.library), first), ['stealth']),
      );
      const step = rogueStep(withExpertise);
      expect(offered(step, first)).toContain('stealth');
      expect(offered(step, second)).not.toContain('stealth');
      expect(offered(step, second)).toContain('deception');
    });
  });
});
