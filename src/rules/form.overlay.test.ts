import { describe, expect, it } from 'vitest';
import { actionGroups, activeParts } from '@/actions/actionsView';
import { applyChange } from '@/domain/applyChange';
import { newBuild, newCharacter, type BuildLevel, type Character } from '@/domain/character';
import { serializeCharacterFile } from '@/domain/characterFile';
import { playStateOf } from '@/domain/play';
import { testCreature } from '@/domain/testPacks';
import { i18n } from '@/i18n/i18n';
import { coreRules, refIn } from '@/levelup/testRules';
import { printInputOf } from '@/print/printInput';
import type { AutomatedCharacter, DerivedCreatureRule, Sheet } from './derive';
import { applyForm, formMaxHitPoints, formRules, startForm } from './form';
import { materialize, materializeWithSheet } from './materialize';
import { testItem, testName } from './testLibrary';

const t = i18n.t;
const rules = coreRules();
const { library } = rules;
const wildShape = refIn(rules, 'feature', 'wild-shape-cr-1-4-or-below-no-flying-or-swim-speed').entryId;
const shape = `${wildShape}#beast-shape`;

function levels(count: number): BuildLevel[] {
  return Array.from({ length: count }, (_, index) => ({
    characterLevel: index + 1,
    hitPoints: index === 0 ? { kind: 'max' } : { kind: 'average' },
    improvement: null,
  }));
}

// A 2nd-level elf druid (Dex 16, Con 14, Wis 16, darkvision, Keen Senses) with Dexterity saves and expertise in
// Stealth set by hand, and a shield equipped.
function elfDruid() {
  const base = newCharacter({ id: 'druid', campaignId: 'k1', name: testName('Druid'), now: 1 });
  const character: AutomatedCharacter = {
    ...base,
    hitPoints: { current: 99, max: 99, temporary: 0 },
    overrides: { ...base.overrides, saveProficiencies: { dex: true }, skills: { stealth: 'expertise' } },
    build: {
      ...newBuild({ str: 10, dex: 14, con: 14, int: 10, wis: 16, cha: 8 }),
      race: { race: refIn(rules, 'race', 'elf'), subrace: null, label: null },
      classes: [{ class: refIn(rules, 'class', 'druid'), subclass: null, levels: levels(2), spellsKnown: [] }],
    },
  };
  const items = [testItem(library, 'shield', 'druid', true)];
  const { character: stored, sheet } = materializeWithSheet(character, library, items);
  if (sheet === null) {
    throw new Error('The druid is filled in from the rules.');
  }
  return { character: stored, sheet, items };
}

const bear = testCreature('x', 'cave-bear', {
  name: 'Cave Bear',
  size: 'large',
  armorClass: { value: 12, note: 'natural armor' },
  speed: { walk: 40, climb: 30, swim: 20 },
  scores: { str: 16, dex: 12, con: 14, int: 2, wis: 13, cha: 7 },
  saves: [
    { ability: 'dex', bonus: 1 },
    { ability: 'con', bonus: 5 },
  ],
  skills: [
    { skill: 'perception', bonus: 3 },
    { skill: 'athletics', bonus: 5 },
    { skill: 'stealth', bonus: 4 },
  ],
  senses: [{ sense: 'blindsight', range: 10 }],
});
const bearSource = { id: bear.id, name: 'Cave Bear', level: null };

describe('applyForm', () => {
  const { character, sheet } = elfDruid();
  const { sheet: inForm, fromCreature, name } = applyForm(sheet, bear, character, []);

  it('starts from the druid the tests expect', () => {
    expect(sheet.abilityScores).toEqual({ str: 10, dex: 16, con: 14, int: 10, wis: 16, cha: 8 });
    expect(sheet.armorClass.value).toBe(15);
    expect(sheet.armorClass.parts.map((part) => part.kind)).toContain('shield');
    expect(sheet.skills.perception.level).toBe('proficient');
    expect(sheet.senses.map((sense) => sense.sense)).toEqual(['darkvision']);
    expect(sheet.attacks.length).toBeGreaterThan(0);
  });

  it("takes Strength, Dexterity and Constitution from the creature, with a plain breakdown, and keeps the druid's own mind", () => {
    expect(name).toBe('Cave Bear');
    expect(inForm.abilityScores).toEqual({ str: 16, dex: 12, con: 14, int: 10, wis: 16, cha: 8 });
    expect(inForm.abilityBreakdown.str).toEqual({ base: 16, parts: [], cap: null, minimum: null, edited: false });
    expect(inForm.abilityBreakdown.wis).toEqual(sheet.abilityBreakdown.wis);
  });

  it("swaps the creature's modifier into ability checks and initiative", () => {
    expect(inForm.checks.str.bonus).toBe(3);
    expect(inForm.checks.dex.bonus).toBe(1);
    expect(inForm.checks.wis).toEqual(sheet.checks.wis);
    expect(inForm.initiative).toMatchObject({ value: 1, dexterity: 1 });
  });

  it("keeps the druid's own save with proficiency when it is better, and takes the printed one when that is", () => {
    // Dex: proficient, +1 from the bear's Dex and +2 proficiency beats its printed +1.
    expect(inForm.saves.dex).toEqual({ ...sheet.saves.dex, bonus: 3 });
    // Con: not proficient, +2 from the bear's Con loses to its printed +5.
    expect(inForm.saves.con).toEqual({ ...sheet.saves.con, bonus: 5, bonuses: [], source: bearSource });
    expect(inForm.saves.wis).toEqual(sheet.saves.wis);
    expect(fromCreature.saves).toEqual(['con']);
  });

  it('does the same for skills, expertise kept, and works passive Perception out again', () => {
    // Perception: Keen Senses gives Wis +3 and proficiency +2 over the printed +3.
    expect(inForm.skills.perception.bonus).toBe(5);
    // Stealth: expertise doubles proficiency, so Dex +1 and +4 beat the printed +4.
    expect(inForm.skills.stealth.bonus).toBe(5);
    expect(inForm.skills.athletics).toEqual({ ...sheet.skills.athletics, bonus: 5, bonuses: [], source: bearSource });
    expect(inForm.skills.acrobatics.bonus).toBe(1);
    expect(fromCreature.skills).toEqual(['athletics']);
    expect(inForm.passivePerception).toEqual({ ...sheet.passivePerception, value: 15, perception: 5 });
  });

  it('drops the edited mark where the printed bonus wins and keeps it where the own one does', () => {
    const edited: Sheet = {
      ...sheet,
      saves: { ...sheet.saves, con: { ...sheet.saves.con, edited: true } },
      skills: { ...sheet.skills, athletics: { ...sheet.skills.athletics, edited: true } },
    };
    const { sheet: shown } = applyForm(edited, bear, character, []);
    expect([shown.saves.con.edited, shown.skills.athletics.edited]).toEqual([false, false]);
    expect([shown.saves.dex.edited, shown.skills.stealth.edited]).toEqual([true, true]);
  });

  it("uses the creature's AC as one part, the shield left out", () => {
    expect(inForm.armorClass).toEqual({ value: 12, edited: false, parts: [{ kind: 'formula', source: 'Cave Bear', value: 12 }], warnings: [] });
  });

  it("uses the creature's speeds, senses and size only", () => {
    expect(inForm.speed).toEqual({ value: 40, edited: false, base: { source: bearSource, value: 40 }, bonuses: [] });
    expect(inForm.speeds).toEqual([
      { mode: 'swim', value: 20, source: bearSource },
      { mode: 'climb', value: 30, source: bearSource },
    ]);
    expect(inForm.senses).toEqual([{ sense: 'blindsight', range: 10, source: bearSource }]);
    expect(inForm.size).toEqual({ value: 'large', source: bearSource });
  });

  it("drops the druid's own attacks and keeps the rest of the sheet", () => {
    expect(inForm.attacks).toEqual([]);
    expect(inForm.proficiencyBonus).toBe(sheet.proficiencyBonus);
    expect(inForm.maxHitPoints).toEqual(sheet.maxHitPoints);
    expect(inForm.hitDice).toEqual(sheet.hitDice);
    expect(inForm.resources).toEqual(sheet.resources);
    expect(inForm.features).toEqual(sheet.features);
    expect(inForm.actions).toEqual(sheet.actions);
    expect(inForm.resistances).toEqual(sheet.resistances);
    expect(inForm.advantages).toEqual(sheet.advantages);
    expect(inForm.spellSlots).toEqual(sheet.spellSlots);
    expect(inForm.spellcasting).toEqual(sheet.spellcasting);
    expect(inForm.deathSave).toEqual(sheet.deathSave);
  });

  it('leaves the sheet it is given alone', () => {
    const { sheet: plain } = elfDruid();
    applyForm(plain, bear, character, []);
    expect(plain).toEqual(sheet);
  });

  it("makes the attacks magical and lets it cast only when the form's rules say so", () => {
    const source = { id: 'x:feature:hides', name: 'Hides', level: null };
    const creatureRules: DerivedCreatureRule[] = [
      { on: shape, rule: { rule: 'magicalAttacks' }, source },
      { on: shape, rule: { rule: 'canCast' }, source },
      { on: 'x:feature:other#form', rule: { rule: 'noAttacks' }, source },
    ];
    const plain = applyForm(sheet, bear, character, []).numbers;
    const ruled = applyForm(sheet, bear, character, formRules(shape, creatureRules)).numbers;
    expect([plain.magicalAttacks, plain.canCast]).toEqual([false, false]);
    expect([ruled.magicalAttacks, ruled.canCast, ruled.attacksHidden]).toEqual([true, true, false]);
  });
});

describe('the overlay never reaches stored data', () => {
  const { character, sheet, items } = elfDruid();
  const wolf = library.bySlug('creature', 'wolf');
  if (wolf === undefined) {
    throw new Error('The SRD has the wolf.');
  }
  const started = startForm(character, shape, [], 'wolf', formMaxHitPoints(wolf.entry, shape, character, sheet), sheet.states);
  if (!started.ok) {
    throw new Error('The druid can be a wolf.');
  }
  const held: Character = applyChange(character, { field: 'play', value: playStateOf(started.character) }, { library, items });
  const { sheet: plain } = materializeWithSheet(held, library, items);
  if (plain === null) {
    throw new Error('The druid is filled in from the rules.');
  }
  const view = applyForm(plain, wolf.entry, held, []);
  const own = (subject: Pick<Character, 'abilityScores' | 'armorClass' | 'speed' | 'saveProficiencies' | 'skills'>) => ({
    abilityScores: subject.abilityScores,
    armorClass: subject.armorClass,
    speed: subject.speed,
    saveProficiencies: subject.saveProficiencies,
    skills: subject.skills,
  });

  it('holds the form while the overlay shows the wolf', () => {
    expect(held).toMatchObject({ states: [shape], statePicks: { [shape]: 'wolf' }, formHitPoints: { current: 11 } });
    expect(view.sheet.abilityScores.str).toBe(12);
    expect(view.sheet.armorClass.value).toBe(13);
  });

  it('names the creature on the line that started the form', () => {
    const row = actionGroups(plain, held.resources, t, view)
      .flatMap((group) => group.rows)
      .find((each) => each.starts?.id === shape);
    expect(row?.starts === undefined || row.starts === null ? null : activeParts(row.starts, t)).toEqual(['Active', 'Wolf']);
  });

  it("stores and materializes the druid's own numbers", () => {
    expect(own(held)).toEqual(own(character));
    expect(own(materialize(held, library, items))).toEqual(own(character));
    expect(plain.abilityScores).toEqual(sheet.abilityScores);
    expect(plain.armorClass).toEqual(sheet.armorClass);
    expect(plain.attacks).toEqual(sheet.attacks);
  });

  it("writes the druid's own numbers to the character file", () => {
    const file = JSON.parse(
      serializeCharacterFile({ character: held, items, notes: [], companions: [], homebrewPacks: [], homebrew: [], packs: [], rules: [] }, 9),
    ) as { character: Character };
    expect(own(file.character)).toEqual(own(character));
  });

  it("prints the druid's own sheet", () => {
    const input = printInputOf({ character: held, items, notes: [], companions: [], library, packs: [], levelling: 'milestone', t });
    expect(input.sheet?.abilityScores).toEqual(sheet.abilityScores);
    expect(input.sheet?.armorClass).toEqual(sheet.armorClass);
    expect(input.sheet?.speed).toEqual(sheet.speed);
    expect(input.sheet?.senses).toEqual(sheet.senses);
    expect(own(input.character)).toEqual(own(character));
  });
});
