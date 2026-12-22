import { describe, expect, it } from 'vitest';
import { SKILL_IDS } from '@/rules/skills';
import { emptyBuildFields, type CharacterChange, type PlayBuildChange } from './character';
import {
  applyDraftChange,
  AUTOMATED_DRAFT_PARTS,
  DRAFT_PARTS,
  MANUAL_DRAFT_PARTS,
  draftProgress,
  finishDraft,
  newDraft,
  unfinishedParts,
  upgradeDraftV1,
  type Draft,
  type DraftChange,
  type DraftV1,
  type DraftPart,
  type MissingField,
  type PartState,
} from './draft';
import { parseName } from './name';

const parsed = parseName('Veylan');
if (!parsed.ok) {
  throw new Error('Invalid test name');
}

function ids(): () => string {
  let next = 0;
  return () => {
    next += 1;
    return `i${String(next)}`;
  };
}

const empty = newDraft({ id: 'd1', campaignId: 'k1', now: 1_000 });

const complete: Draft = {
  ...empty,
  name: 'Veylan',
  race: 'Half-elf',
  classes: [
    { name: 'Cleric', level: 3 },
    { name: 'Rogue', level: 2 },
  ],
  abilityScores: { str: 8, dex: 14, con: 12, int: 10, wis: 18, cha: 13 },
  saveProficiencies: { ...empty.saveProficiencies, wis: true, cha: true },
  skills: { ...empty.skills, medicine: 'proficient', stealth: 'expertise' },
  hitPoints: { max: 31 },
  armorClass: 16,
  speed: 25,
  updatedAt: 2_000,
};

const scores = complete.abilityScores;

const NO_PLAY = {
  spells: [],
  spellSlots: Array.from({ length: 9 }, () => ({ max: 0, used: 0 })),
  pactSlots: { count: 0, level: 1, used: 0 },
  resources: [],
  hitDice: { d6: { max: 0, used: 0 }, d8: { max: 0, used: 0 }, d10: { max: 0, used: 0 }, d12: { max: 0, used: 0 } },
  deathSaves: { successes: 0, failures: 0 },
  conditions: [],
  exhaustion: 0,
  concentration: null,
  states: [],
  statePicks: {},
  extraSlots: [0, 0, 0, 0, 0, 0, 0, 0, 0],
  formHitPoints: null,
  recentForms: [],
};

describe('DraftChange', () => {
  it('accepts every character change except current and temporary hit points, attunement, coins and play', () => {
    // The checks are the assignments; tsc fails the gate when one breaks.
    const fromCharacter = (
      change: Exclude<
        CharacterChange,
        | {
            field:
              | 'hitPoints'
              | 'attunementLimit'
              | 'coins'
              | 'play'
              | 'spellPrepared'
              | 'prepareListSpell'
              | 'xp'
              | 'spellSets'
              | 'prepareSet'
              | 'levelUp'
              | 'undoLevelUp'
              | 'build'
              | 'override'
              | 'details'
              | 'manualToggle';
          }
        | PlayBuildChange
      >,
    ): DraftChange => change;
    // @ts-expect-error A draft has no spells, slots, resources or hit dice.
    const fromPlayBuild = (change: PlayBuildChange): DraftChange => change;
    const fromMaxHitPoints = (
      change: Extract<CharacterChange, { field: 'hitPoints' }> & { part: 'max' },
    ): DraftChange => change;
    // @ts-expect-error Current and temporary hit points are not part of a draft.
    const fromHitPoints = (change: Extract<CharacterChange, { field: 'hitPoints' }>): DraftChange => change;
    type PlayChange = Extract<
      CharacterChange,
      { field: 'attunementLimit' | 'coins' | 'play' | 'spellPrepared' | 'prepareListSpell' }
    >;
    // @ts-expect-error A draft has no current or temporary hit points, attunement limit, coins or play values.
    const fromPlay = (change: PlayChange): DraftChange => change;

    expect([fromCharacter, fromPlayBuild, fromMaxHitPoints, fromHitPoints, fromPlay]).toHaveLength(5);
  });
});

describe('newDraft', () => {
  it('starts with every field empty', () => {
    expect(empty).toEqual({
      id: 'd1',
      campaignId: 'k1',
      name: '',
      race: '',
      classes: [{ name: '', level: null }],
      abilityMethod: 'manual',
      pointBuyBudget: 27,
      abilityScores: { str: null, dex: null, con: null, int: null, wis: null, cha: null },
      saveProficiencies: { str: false, dex: false, con: false, int: false, wis: false, cha: false },
      skills: Object.fromEntries(SKILL_IDS.map((skill) => [skill, 'none'])),
      hitPoints: { max: null },
      armorClass: null,
      speed: null,
      proficiencies: { tools: [], languages: [], armor: [], weapons: [] },
      build: null,
      createdAt: 1_000,
      updatedAt: 1_000,
    });
  });

  it('gives each draft its own nested objects', () => {
    const other = newDraft({ id: 'd2', campaignId: 'k1', now: 1_000 });
    expect(other.classes).not.toBe(empty.classes);
    expect(other.abilityScores).not.toBe(empty.abilityScores);
    expect(other.proficiencies.tools).not.toBe(empty.proficiencies.tools);
  });
});

describe('upgradeDraftV1', () => {
  it('enters scores by hand with the default budget, gives tools no ability and keeps everything else', () => {
    const row: DraftV1 = {
      id: 'd1',
      campaignId: 'k1',
      name: 'Veylan',
      race: '',
      classes: [{ name: 'Cleric', level: null }],
      abilityScores: { str: 8, dex: null, con: 12, int: null, wis: 18, cha: null },
      saveProficiencies: { ...empty.saveProficiencies, wis: true },
      skills: { ...empty.skills, insight: 'proficient' },
      hitPoints: { max: 24 },
      armorClass: null,
      speed: 30,
      proficiencies: { tools: [{ name: 'Lute', proficiency: 'expertise' }], languages: ['Elvish'], armor: [], weapons: [] },
      createdAt: 1_000,
      updatedAt: 2_000,
    };

    expect(upgradeDraftV1(row)).toEqual({
      ...row,
      abilityMethod: 'manual',
      pointBuyBudget: 27,
      proficiencies: {
        tools: [{ name: 'Lute', proficiency: 'expertise', ability: null }],
        languages: ['Elvish'],
        armor: [],
        weapons: [],
      },
    });
  });

  it('leaves a draft that already has a method, a budget and tool abilities as it is', () => {
    const draft: Draft = {
      ...empty,
      abilityMethod: 'pointBuy',
      pointBuyBudget: 30,
      proficiencies: { ...empty.proficiencies, tools: [{ name: 'Lute', proficiency: 'proficient', ability: 'cha' }] },
    };

    expect(upgradeDraftV1(draft)).toEqual(draft);
  });
});

describe('draftProgress per part', () => {
  const done: PartState = { status: 'done' };
  const notStarted: PartState = { status: 'notStarted' };
  const missing = (...fields: MissingField[]): PartState => ({ status: 'missing', missing: fields });

  it.each<[DraftPart, string, Partial<Draft>, PartState]>([
    ['basics', 'empty', {}, notStarted],
    ['basics', 'only spaces', { name: '', race: '   ' }, notStarted],
    ['basics', 'only a name', { name: 'Veylan' }, missing('race')],
    ['basics', 'only a race', { race: 'Elf' }, missing('name')],
    ['basics', 'name and race', { name: 'Veylan', race: 'Elf' }, done],
    ['classes', 'one blank row', {}, notStarted],
    ['classes', 'no rows', { classes: [] }, notStarted],
    ['classes', 'a name without a level', { classes: [{ name: 'Cleric', level: null }] }, missing('classLevel')],
    ['classes', 'a level without a name', { classes: [{ name: ' ', level: 3 }] }, missing('className')],
    [
      'classes',
      'both missing over two rows',
      {
        classes: [
          { name: 'Cleric', level: null },
          { name: '', level: 2 },
        ],
      },
      missing('className', 'classLevel'),
    ],
    ['classes', 'a full row', { classes: [{ name: 'Cleric', level: 3 }] }, done],
    [
      'classes',
      'a full row and a blank row',
      {
        classes: [
          { name: 'Cleric', level: 3 },
          { name: '', level: null },
        ],
      },
      done,
    ],
    ['abilities', 'no scores', {}, notStarted],
    ['abilities', 'some scores', { abilityScores: { ...scores, dex: null, cha: null } }, missing('dex', 'cha')],
    ['abilities', 'all scores', { abilityScores: scores }, done],
    ['saves', 'nothing chosen', {}, notStarted],
    ['saves', 'only a skill', { skills: { ...empty.skills, arcana: 'proficient' } }, missing('save')],
    ['saves', 'a save without skills', { saveProficiencies: { ...empty.saveProficiencies, con: true } }, done],
    ['combat', 'nothing set', {}, notStarted],
    ['combat', 'only max hit points', { hitPoints: { max: 31 } }, missing('armorClass', 'speed')],
    ['combat', 'all but max hit points', { armorClass: 16, speed: 30 }, missing('maxHitPoints')],
    ['combat', 'all set', { hitPoints: { max: 31 }, armorClass: 16, speed: 30 }, done],
    ['proficiencies', 'empty lists', {}, notStarted],
    [
      'proficiencies',
      'a tool',
      { proficiencies: { ...empty.proficiencies, tools: [{ name: "Thieves' tools", proficiency: 'proficient', ability: null }] } },
      done,
    ],
    ['proficiencies', 'a language', { proficiencies: { ...empty.proficiencies, languages: ['Elvish'] } }, done],
  ])('%s with %s', (part, _label, change, expected) => {
    expect(draftProgress({ ...empty, ...change }).parts[part]).toEqual(expected);
  });
});

describe('draftProgress totals', () => {
  it('counts nothing for an empty draft', () => {
    expect(draftProgress(empty)).toMatchObject({ doneCount: 0, ready: false });
  });

  it('is ready with five parts done and the proficiencies left empty', () => {
    expect(draftProgress(complete)).toMatchObject({ doneCount: 5, ready: true });
  });

  it('counts the proficiencies part', () => {
    const draft = { ...complete, proficiencies: { ...empty.proficiencies, armor: ['Shields'] } };
    expect(draftProgress(draft)).toMatchObject({ doneCount: 6, ready: true });
  });

  it('is not ready while one required part is missing', () => {
    const draft = { ...complete, speed: null, proficiencies: { ...empty.proficiencies, armor: ['Shields'] } };
    expect(draftProgress(draft)).toMatchObject({ doneCount: 5, ready: false });
  });
});

describe('finishDraft', () => {
  it('turns a complete draft into a character', () => {
    const draft: Draft = {
      ...complete,
      race: ' Half-elf ',
      classes: [...complete.classes, { name: '', level: null }],
      proficiencies: {
        tools: [{ name: "Thieves' tools", proficiency: 'expertise', ability: 'dex' }],
        languages: ['Common', 'Elvish'],
        armor: ['Light armor'],
        weapons: [],
      },
    };

    const result = finishDraft(draft, null, 9_000, ids());

    expect(result).toEqual({
      ok: true,
      character: {
        id: 'd1',
        campaignId: 'k1',
        name: 'Veylan',
        race: 'Half-elf',
        classes: [
          { name: 'Cleric', level: 3 },
          { name: 'Rogue', level: 2 },
        ],
        abilityScores: { str: 8, dex: 14, con: 12, int: 10, wis: 18, cha: 13 },
        saveProficiencies: { str: false, dex: false, con: false, int: false, wis: true, cha: true },
        skills: { ...empty.skills, medicine: 'proficient', stealth: 'expertise' },
        hitPoints: { current: 31, max: 31, temporary: 0 },
        armorClass: 16,
        speed: 25,
        archived: false,
        proficiencies: {
          tools: [{ name: "Thieves' tools", proficiency: 'expertise', ability: 'dex' }],
          languages: ['Common', 'Elvish'],
          armor: ['Light armor'],
          weapons: [],
        },
        attunementLimit: 3,
        coins: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
        ...NO_PLAY,
        ...emptyBuildFields(),
        createdAt: 1_000,
        updatedAt: 9_000,
      },
      items: [],
      levelUpTo: null,
    });
    if (!result.ok) {
      throw new Error('Draft should finish.');
    }
    expect(result.character.proficiencies.tools[0]).not.toBe(draft.proficiencies.tools[0]);
    expect(result.character.proficiencies.languages).not.toBe(draft.proficiencies.languages);
    expect(result.character.skills).not.toBe(draft.skills);
  });

  it('lists every required part of an empty draft', () => {
    expect(finishDraft(empty, null, 9_000, ids())).toEqual({
      ok: false,
      missing: ['basics', 'classes', 'abilities', 'saves', 'combat'],
      unavailable: [],
    });
  });

  it('lists only the required parts that are not done', () => {
    const draft = { ...complete, classes: [{ name: 'Cleric', level: null }], armorClass: null };
    expect(finishDraft(draft, null, 9_000, ids())).toEqual({ ok: false, missing: ['classes', 'combat'], unavailable: [] });
  });
});

describe('applyDraftChange', () => {
  it.each<[string, DraftChange, (draft: Draft) => unknown, unknown]>([
    ['name', { field: 'name', value: parsed.name }, (d) => d.name, 'Veylan'],
    ['an empty name', { field: 'name', value: '' }, (d) => d.name, ''],
    ['race', { field: 'race', value: 'Elf' }, (d) => d.race, 'Elf'],
    [
      'classes',
      { field: 'classes', value: [{ name: 'Cleric', level: null }] },
      (d) => d.classes,
      [{ name: 'Cleric', level: null }],
    ],
    ['pointBuyBudget', { field: 'pointBuyBudget', value: 32 }, (d) => d.pointBuyBudget, 32],
    ['abilityScore', { field: 'abilityScore', ability: 'wis', value: 18 }, (d) => d.abilityScores.wis, 18],
    [
      'a cleared abilityScore',
      { field: 'abilityScore', ability: 'str', value: null },
      (d) => d.abilityScores.str,
      null,
    ],
    [
      'saveProficiency',
      { field: 'saveProficiency', ability: 'cha', value: true },
      (d) => d.saveProficiencies.cha,
      true,
    ],
    ['skill', { field: 'skill', skill: 'perception', value: 'expertise' }, (d) => d.skills.perception, 'expertise'],
    ['max hit points', { field: 'hitPoints', part: 'max', value: 31 }, (d) => d.hitPoints, { max: 31 }],
    ['armorClass', { field: 'armorClass', value: 16 }, (d) => d.armorClass, 16],
    ['speed', { field: 'speed', value: null }, (d) => d.speed, null],
    [
      'tools',
      { field: 'tools', value: [{ name: 'Herbalism kit', proficiency: 'proficient', ability: 'wis' }] },
      (d) => d.proficiencies.tools,
      [{ name: 'Herbalism kit', proficiency: 'proficient', ability: 'wis' }],
    ],
    [
      'proficiencyList',
      { field: 'proficiencyList', list: 'weapons', value: ['Longswords'] },
      (d) => d.proficiencies,
      { ...empty.proficiencies, weapons: ['Longswords'] },
    ],
  ])('applies %s', (_label, change, read, expected) => {
    expect(read(applyDraftChange(complete, change))).toEqual(expected);
  });

  it('switches the method and keeps only the scores that fit it', () => {
    const rolled: Draft = { ...complete, abilityScores: { str: 15, dex: 17, con: 15, int: 10, wis: 8, cha: 15 } };

    expect(applyDraftChange(rolled, { field: 'abilityMethod', value: 'standardArray' })).toEqual({
      ...rolled,
      abilityMethod: 'standardArray',
      abilityScores: { str: 15, dex: null, con: null, int: 10, wis: 8, cha: null },
    });
    expect(applyDraftChange(rolled, { field: 'abilityMethod', value: 'pointBuy' }).abilityScores).toEqual({
      str: 15,
      dex: null,
      con: 15,
      int: 10,
      wis: 8,
      cha: null,
    });
  });

  it('keeps every score when switching to entering them by hand', () => {
    const array: Draft = { ...complete, abilityMethod: 'standardArray', abilityScores: { ...scores, str: 15 } };
    expect(applyDraftChange(array, { field: 'abilityMethod', value: 'manual' })).toEqual({
      ...array,
      abilityMethod: 'manual',
    });
  });

  it('fits the scores a method change brings back instead of the current ones', () => {
    const array: Draft = { ...complete, abilityMethod: 'standardArray', abilityScores: { ...scores, str: 15 } };
    const restored = { str: 17, dex: 12, con: 31, int: 10, wis: 8, cha: 13 };

    expect(applyDraftChange(array, { field: 'abilityMethod', value: 'pointBuy', scores: restored })).toEqual({
      ...array,
      abilityMethod: 'pointBuy',
      abilityScores: { str: null, dex: 12, con: null, int: 10, wis: 8, cha: 13 },
    });
  });

  it('switches to point buy within its own budget', () => {
    const lowered: Draft = { ...complete, pointBuyBudget: 25, abilityScores: { ...scores, str: 15, dex: 15, con: 15 } };
    expect(applyDraftChange(lowered, { field: 'abilityMethod', value: 'pointBuy' }).abilityScores).toEqual({
      str: 15,
      dex: 15,
      con: null,
      int: 10,
      wis: null,
      cha: 13,
    });
  });

  it('leaves the input untouched and copies what it was given', () => {
    const classes = [{ name: 'Wizard', level: 1 }];
    const result = applyDraftChange(complete, { field: 'classes', value: classes });

    expect(result.classes).toEqual(classes);
    expect(result.classes[0]).not.toBe(classes[0]);
    expect(complete.classes[0]).toEqual({ name: 'Cleric', level: 3 });
    expect(result.abilityScores).toBe(complete.abilityScores);
  });
});

describe('unfinishedParts', () => {
  it('lists every required part of an empty draft in order', () => {
    expect(unfinishedParts(draftProgress(empty))).toEqual(['basics', 'classes', 'abilities', 'saves', 'combat']);
  });

  it('is empty once the required parts are done', () => {
    expect(unfinishedParts(draftProgress(complete))).toEqual([]);
  });

  it('lists a part that is only partly filled in', () => {
    expect(unfinishedParts(draftProgress({ ...complete, speed: null }))).toEqual(['combat']);
  });
});

describe('draft parts', () => {
  it('leaves only the proficiencies of a manual draft optional', () => {
    const progress = draftProgress(empty);
    expect(progress.order).toEqual([...MANUAL_DRAFT_PARTS]);
    expect(progress.order.filter((part) => !progress.required.includes(part))).toEqual(['proficiencies']);
  });

  it('knows every part id once', () => {
    expect(DRAFT_PARTS).toEqual(['basics', 'classes', 'abilities', 'saves', 'combat', 'proficiencies', 'class', 'background', 'spells', 'equip']);
    expect(AUTOMATED_DRAFT_PARTS.every((part) => DRAFT_PARTS.includes(part))).toBe(true);
  });
});
