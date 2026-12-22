import { ABILITIES, type Ability } from '@/rules/abilities';
import {
  DEFAULT_POINT_BUY_BUDGET,
  keepFittingScores,
  type AbilityMethod,
  type AbilityScores,
} from '@/rules/abilityMethods';
import type { AutomatedCharacter, OpenChoice, Warning } from '@/rules/derive';
import { materializeWithSheet } from '@/rules/materialize';
import { SKILL_IDS, type SkillId, type SkillProficiency } from '@/rules/skills';
import { applyProficiencyChange } from './applyChange';
import {
  DEFAULT_ATTUNEMENT_LIMIT,
  emptyBuildFields,
  emptyOverrides,
  emptyProficiencies,
  PROFICIENCY_LISTS,
  recordOf,
  upgradeProficienciesV1,
  type Build,
  type BuildLevel,
  type Character,
  type CharacterChange,
  type CharacterClass,
  type Proficiencies,
  type ProficienciesV1,
  type ProficiencyChange,
} from './character';
import { addCoins, noCoins, type Coins } from './coins';
import type { ClassProgression, EquipmentOption, EquipmentPiece } from './effects';
import { newItem, type Holder, type Item, type ItemGear } from './inventory';
import { slugOfId, type Library } from './library';
import { gearFromEntry, itemFieldsFromEntry, type ItemLikeEntry } from './libraryCopy';
import { NAME_MAX_LENGTH, parseName, type Name } from './name';
import { isEntryIdOf, libraryRefOf, packIdOf } from './pack';
import { emptyPlayFields } from './play';

export interface DraftClass {
  name: string;
  level: number | null;
}

type CharacterBuildPart = Omit<Build, 'baseScores' | 'abilityMethod' | 'pointBuyBudget'>;

// The scores, method and budget live on the draft's own fields until Finish. equipAtStart holds the ticks the player
// changed on the starting armour and weapons, by gear key.
export type DraftBuild = CharacterBuildPart & { equipAtStart: Record<string, boolean> };

type DraftBuildV1 = CharacterBuildPart & Partial<Pick<DraftBuild, 'equipAtStart'>>;

export interface Draft {
  id: string;
  campaignId: string;
  name: string;
  race: string;
  classes: DraftClass[];
  abilityMethod: AbilityMethod;
  pointBuyBudget: number;
  abilityScores: Record<Ability, number | null>;
  saveProficiencies: Record<Ability, boolean>;
  skills: Record<SkillId, SkillProficiency>;
  hitPoints: { max: number | null };
  armorClass: number | null;
  speed: number | null;
  proficiencies: Proficiencies;
  build: DraftBuild | null;
  createdAt: number;
  updatedAt: number;
}

export type DraftV3 = Omit<Draft, 'build'> & { build: DraftBuildV1 | null };

export type DraftV2 = Omit<Draft, 'build'>;

export type DraftV1 = Omit<DraftV2, 'abilityMethod' | 'pointBuyBudget' | 'proficiencies'> & {
  proficiencies: ProficienciesV1;
};

export type DraftChange =
  | { field: 'name'; value: Name | '' }
  | { field: 'race'; value: string }
  | { field: 'classes'; value: readonly DraftClass[] }
  | { field: 'abilityMethod'; value: AbilityMethod; scores?: AbilityScores }
  | { field: 'pointBuyBudget'; value: number }
  | { field: 'abilityScore'; ability: Ability; value: number | null }
  | Extract<CharacterChange, { field: 'saveProficiency' | 'skill' }>
  | { field: 'hitPoints'; part: 'max'; value: number | null }
  | { field: 'armorClass' | 'speed'; value: number | null }
  | ProficiencyChange
  | { field: 'build'; value: DraftBuild | null };

export function emptyDraftBuild(): DraftBuild {
  return {
    race: null,
    background: null,
    classes: [],
    abilityBonusTargets: {},
    picks: {},
    equipmentChoices: {},
    startingGold: null,
    removed: [],
    equipAtStart: {},
  };
}

export function newDraft({ id, campaignId, now }: { id: string; campaignId: string; now: number }): Draft {
  return {
    id,
    campaignId,
    name: '',
    race: '',
    classes: [{ name: '', level: null }],
    abilityMethod: 'manual',
    pointBuyBudget: DEFAULT_POINT_BUY_BUDGET,
    abilityScores: recordOf<Ability, number | null>(ABILITIES, null),
    saveProficiencies: recordOf(ABILITIES, false),
    skills: recordOf<SkillId, SkillProficiency>(SKILL_IDS, 'none'),
    hitPoints: { max: null },
    armorClass: null,
    speed: null,
    proficiencies: emptyProficiencies(),
    build: null,
    createdAt: now,
    updatedAt: now,
  };
}

export function upgradeDraftV1(row: DraftV1 & Partial<Pick<DraftV2, 'abilityMethod' | 'pointBuyBudget'>>): DraftV2 {
  return {
    ...row,
    abilityMethod: row.abilityMethod ?? 'manual',
    pointBuyBudget: row.pointBuyBudget ?? DEFAULT_POINT_BUY_BUDGET,
    proficiencies: upgradeProficienciesV1(row.proficiencies),
  };
}

// Drafts from before the build stay manual.
export function upgradeDraftV2(row: DraftV2 & Partial<Pick<Draft, 'build'>>): Draft {
  return { ...row, build: row.build ?? null };
}

export function lacksEquipAtStart(row: DraftV3): boolean {
  return row.build !== null && !('equipAtStart' in row.build);
}

// Drafts from before the equip step take its defaults.
export function upgradeDraftV3(row: DraftV3): Draft {
  return { ...row, build: row.build === null ? null : { ...row.build, equipAtStart: row.build.equipAtStart ?? {} } };
}

export function applyDraftChange(draft: Draft, change: DraftChange): Draft {
  switch (change.field) {
    case 'name':
    case 'race':
    case 'armorClass':
    case 'speed':
    case 'pointBuyBudget':
      return { ...draft, [change.field]: change.value };
    case 'build': {
      const build = change.value === null ? null : structuredClone(change.value);
      if (draft.build !== null || build === null) {
        return { ...draft, build };
      }
      // Typed numbers and marks from the manual parts would become overrides that freeze what the rules work out.
      return {
        ...draft,
        build,
        saveProficiencies: recordOf(ABILITIES, false),
        skills: recordOf<SkillId, SkillProficiency>(SKILL_IDS, 'none'),
        hitPoints: { max: null },
        armorClass: null,
        speed: null,
      };
    }
    case 'classes':
      return { ...draft, classes: change.value.map((entry) => ({ ...entry })) };
    case 'abilityMethod': {
      const rules = { abilityMethod: change.value, pointBuyBudget: draft.pointBuyBudget };
      const abilityScores = keepFittingScores(rules, change.scores ?? draft.abilityScores);
      return { ...draft, abilityMethod: change.value, abilityScores };
    }
    case 'abilityScore':
      return { ...draft, abilityScores: { ...draft.abilityScores, [change.ability]: change.value } };
    case 'saveProficiency':
      return { ...draft, saveProficiencies: { ...draft.saveProficiencies, [change.ability]: change.value } };
    case 'skill':
      return { ...draft, skills: { ...draft.skills, [change.skill]: change.value } };
    case 'hitPoints':
      return { ...draft, hitPoints: { max: change.value } };
    case 'tools':
    case 'proficiencyList':
      return { ...draft, proficiencies: applyProficiencyChange(draft.proficiencies, change) };
    default:
      throw new Error(`Unhandled draft change: ${JSON.stringify(change satisfies never)}`);
  }
}

export const MANUAL_DRAFT_PARTS = ['basics', 'classes', 'abilities', 'saves', 'combat', 'proficiencies'] as const;

export const AUTOMATED_DRAFT_PARTS = ['basics', 'class', 'background', 'abilities', 'proficiencies', 'spells', 'combat', 'equip'] as const;

export type DraftPart = (typeof MANUAL_DRAFT_PARTS)[number] | (typeof AUTOMATED_DRAFT_PARTS)[number];

export const DRAFT_PARTS: readonly DraftPart[] = [...new Set<DraftPart>([...MANUAL_DRAFT_PARTS, ...AUTOMATED_DRAFT_PARTS])];

export type MissingField =
  | 'name'
  | 'race'
  | 'className'
  | 'classLevel'
  | 'spells'
  | Ability
  | 'save'
  | 'maxHitPoints'
  | 'armorClass'
  | 'speed';

// `choices` is a part that is done but for open or extra picks, which never block Finish (design 1.5).
export type PartState =
  | { status: 'done' }
  | { status: 'missing'; missing: readonly MissingField[] }
  | { status: 'choices'; open: number; over: number }
  | { status: 'notStarted' }
  | { status: 'unavailable' };

// The picks still open, and the picks past what a choice allows.
export interface PickCount {
  open: number;
  over: number;
}

// The spell picks an automated draft's level 1 offers, or null when it casts nothing.
export interface SpellPicks extends PickCount {
  picked: number;
}

// What the preview sheet tells the progress of an automated draft: its spell picks, the open and extra picks of the
// other parts, the parts whose picks name content the library lacks, and whether its starting gear holds armour or
// weapons to equip.
export interface DraftPreview {
  spellPicks: SpellPicks | null;
  choices: Partial<Record<DraftPart, PickCount>>;
  unavailable: readonly DraftPart[];
  hasArms: boolean;
}

export interface DraftProgress {
  order: readonly DraftPart[];
  required: readonly DraftPart[];
  parts: Partial<Record<DraftPart, PartState>>;
  doneCount: number;
  unavailable: readonly DraftPart[];
  ready: boolean;
}

interface PartRow {
  part: DraftPart;
  state: PartState;
  required: boolean;
}

function manualRows(draft: Draft): PartRow[] {
  return [
    { part: 'basics', state: basicsState(draft), required: true },
    { part: 'classes', state: classesState(draft.classes), required: true },
    { part: 'abilities', state: abilitiesState(draft.abilityScores), required: true },
    { part: 'saves', state: savesState(draft), required: true },
    { part: 'combat', state: combatState(draft), required: true },
    { part: 'proficiencies', state: startedOrDone(hasAnyProficiency(draft.proficiencies)), required: false },
  ];
}

// Race, class, background and the scores are all an automated draft needs: choices never block (design 1.5), and
// HP, AC and speed come from the rules.
function automatedRows(draft: Draft, build: DraftBuild, { spellPicks, choices, unavailable, hasArms }: DraftPreview): PartRow[] {
  const raceMissing: MissingField[] = [];
  if (isBlank(draft.name)) {
    raceMissing.push('name');
  }
  if (build.race === null) {
    raceMissing.push('race');
  }
  const available = (part: DraftPart, state: PartState): PartState => {
    if (unavailable.includes(part)) {
      return { status: 'unavailable' };
    }
    return state.status === 'done' ? choicesState(choices[part]) : state;
  };
  const hasClass = hasBuildClass(build);
  const abilities = abilitiesState(draft.abilityScores);
  const rows: PartRow[] = [
    { part: 'basics', state: available('basics', stateOf(raceMissing, 2)), required: true },
    { part: 'class', state: available('class', startedOrDone(hasClass)), required: true },
    { part: 'background', state: available('background', startedOrDone(build.background !== null)), required: true },
    { part: 'abilities', state: abilities, required: true },
    { part: 'proficiencies', state: startedOrDone(hasHandSetProficiency(draft, build)), required: false },
  ];
  if (spellPicks !== null || unavailable.includes('spells')) {
    rows.push({ part: 'spells', state: available('spells', spellPicks === null ? { status: 'done' } : spellsState(spellPicks)), required: false });
  }
  const resolved = !unavailable.includes('basics') && !unavailable.includes('class');
  const calculated = build.race !== null && hasClass && resolved && abilities.status === 'done';
  rows.push({ part: 'combat', state: startedOrDone(calculated), required: false });
  if (hasArms) {
    rows.push({ part: 'equip', state: { status: 'done' }, required: false });
  }
  return rows;
}

const NO_PREVIEW: DraftPreview = { spellPicks: null, choices: {}, unavailable: [], hasArms: false };

function settled(status: PartState['status'] | undefined): boolean {
  return status === 'done' || status === 'choices';
}

export function draftProgress(draft: Draft, preview: DraftPreview = NO_PREVIEW): DraftProgress {
  const rows = draft.build === null ? manualRows(draft) : automatedRows(draft, draft.build, preview);
  const required = rows.filter((row) => row.required);
  const unavailable = rows.filter((row) => row.state.status === 'unavailable').map((row) => row.part);
  return {
    order: rows.map((row) => row.part),
    required: required.map((row) => row.part),
    parts: Object.fromEntries(rows.map((row) => [row.part, row.state])),
    doneCount: rows.filter((row) => row.state.status === 'done').length,
    unavailable,
    ready: unavailable.length === 0 && required.every((row) => settled(row.state.status)),
  };
}

export function unfinishedParts(progress: DraftProgress): DraftPart[] {
  return progress.required.filter((part) => {
    const status = progress.parts[part]?.status;
    return !settled(status) && status !== 'unavailable';
  });
}

function classIds(build: CharacterBuildPart): string[] {
  return build.classes.flatMap((buildClass) => [buildClass.class.entryId, ...(buildClass.subclass === null ? [] : [buildClass.subclass.entryId])]);
}

// The part of the entry with this id; a feat a choice picked belongs to the part of that choice.
export function ownerPart(
  build: CharacterBuildPart,
  id: string,
  choices: readonly OpenChoice[],
  seen: ReadonlySet<string> = new Set(),
): 'basics' | 'class' | 'background' | null {
  // Any subrace id, since only the stored subrace and those above it reach the sheet.
  if (build.race?.race.entryId === id || isEntryIdOf(id, packIdOf(id), 'subrace')) {
    return 'basics';
  }
  if (classIds(build).includes(id)) {
    return 'class';
  }
  if (build.background?.entryId === id) {
    return 'background';
  }
  const picker = choices.find((choice) => choice.spec.type === 'feat' && !seen.has(choice.key) && choice.picked.includes(slugOfId(id)));
  return picker === undefined ? null : ownerPart(build, picker.source.id, choices, new Set([...seen, picker.key]));
}

// The parts whose picks name content the library lacks (a pack switched off or removed). Finish refuses them, since
// materialize keeps the stored values when any content is missing.
export function unavailableParts(build: DraftBuild, warnings: readonly Warning[], choices: readonly OpenChoice[]): DraftPart[] {
  const partOf = (id: string) => ownerPart(build, id, choices) ?? 'class';
  const parts = new Set<DraftPart>();
  for (const warning of warnings) {
    if (warning.kind === 'missingEntry') {
      parts.add(partOf(warning.ref.entryId));
    } else if (warning.kind === 'missingSlug') {
      parts.add(warning.type === 'spell' ? 'spells' : partOf(warning.source.id));
    }
  }
  return AUTOMATED_DRAFT_PARTS.filter((part) => parts.has(part));
}

// levelUpTo is the starting level an automated draft asked for: it finishes at level 1 and reaches that level
// through level-ups (D12).
export type FinishResult =
  | { ok: true; character: Character; items: Item[]; levelUpTo: number | null }
  | { ok: false; missing: readonly DraftPart[]; unavailable: readonly DraftPart[] };

function refusal(progress: DraftProgress): FinishResult {
  return { ok: false, missing: unfinishedParts(progress), unavailable: progress.unavailable };
}

function copiedProficiencies(proficiencies: Proficiencies): Proficiencies {
  return {
    tools: proficiencies.tools.map((tool) => ({ ...tool })),
    languages: [...proficiencies.languages],
    armor: [...proficiencies.armor],
    weapons: [...proficiencies.weapons],
  };
}

function finishManual(draft: Draft, now: number): FinishResult {
  const progress = draftProgress(draft);
  const classes = completeClasses(draft.classes);
  const abilityScores = completeScores(draft.abilityScores);
  const { armorClass, speed } = draft;
  const max = draft.hitPoints.max;
  if (
    !progress.ready ||
    classes === null ||
    abilityScores === null ||
    max === null ||
    armorClass === null ||
    speed === null
  ) {
    return refusal(progress);
  }
  return {
    ok: true,
    character: {
      id: draft.id,
      campaignId: draft.campaignId,
      name: draft.name.trim(),
      race: draft.race.trim(),
      classes,
      abilityScores,
      saveProficiencies: { ...draft.saveProficiencies },
      skills: { ...draft.skills },
      hitPoints: { current: max, max, temporary: 0 },
      armorClass,
      speed,
      archived: false,
      proficiencies: copiedProficiencies(draft.proficiencies),
      attunementLimit: DEFAULT_ATTUNEMENT_LIMIT,
      coins: noCoins(),
      ...emptyPlayFields(),
      ...emptyBuildFields(),
      createdAt: draft.createdAt,
      updatedAt: now,
    },
    items: [],
    levelUpTo: null,
  };
}

function defined<K extends string, V>(entries: readonly (readonly [K, V | false | null])[]): Partial<Record<K, V>> {
  return Object.fromEntries(entries.filter(([, value]) => value !== null && value !== false)) as Partial<Record<K, V>>;
}

// The class levels of an automated draft stand for its starting level; only level 1 is built at Finish.
export function startLevelOf(build: DraftBuild): number {
  return Math.max(1, build.classes[0]?.levels.length ?? 1);
}

export function levelsUpTo(level: number): BuildLevel[] {
  return Array.from({ length: level }, (_, index) => ({
    characterLevel: index + 1,
    hitPoints: index === 0 ? { kind: 'max' } : { kind: 'average' },
    improvement: null,
  }));
}

export function atLevelOne(build: DraftBuild): DraftBuild {
  return { ...build, classes: build.classes.map((buildClass) => ({ ...buildClass, levels: buildClass.levels.slice(0, 1) })) };
}

function hasBuildClass(build: DraftBuild): boolean {
  return build.classes.some((buildClass) => buildClass.levels.length > 0);
}

// An empty score counts as 10 in the preview, so the rest of the guide works before the scores are in.
export const PREVIEW_SCORE = 10;

export function previewScores(draft: Draft): Record<Ability, number> {
  return Object.fromEntries(ABILITIES.map((ability) => [ability, draft.abilityScores[ability] ?? PREVIEW_SCORE])) as Record<
    Ability,
    number
  >;
}

// The draft as an automated level 1 character: the hand-set marks and the HP, AC and speed fields are overrides, the
// proficiency lists the extras. The guide derives its preview from it, Finish materialises it. A typed Max HP counts
// only for a level 1 start, so the level-ups add their HP.
export function draftCharacter(draft: Draft, build: DraftBuild, baseScores: Record<Ability, number>, now: number): AutomatedCharacter {
  return {
    id: draft.id,
    campaignId: draft.campaignId,
    name: draft.name.trim(),
    race: '',
    classes: [{ name: '', level: 1 }],
    abilityScores: baseScores,
    saveProficiencies: { ...draft.saveProficiencies },
    skills: { ...draft.skills },
    hitPoints: { current: 0, max: 1, temporary: 0 },
    armorClass: 10,
    speed: 30,
    archived: false,
    proficiencies: copiedProficiencies(draft.proficiencies),
    attunementLimit: DEFAULT_ATTUNEMENT_LIMIT,
    coins: noCoins(),
    ...emptyPlayFields(),
    ...emptyBuildFields(),
    build: {
      ...structuredClone(characterBuildPart(atLevelOne(build))),
      baseScores,
      abilityMethod: draft.abilityMethod,
      pointBuyBudget: draft.pointBuyBudget,
    },
    overrides: {
      ...emptyOverrides(),
      maxHitPoints: startLevelOf(build) > 1 ? null : draft.hitPoints.max,
      armorClass: draft.armorClass,
      speed: draft.speed,
      skills: defined(SKILL_IDS.map((skill) => [skill, draft.skills[skill] === 'none' ? null : draft.skills[skill]] as const)),
      saveProficiencies: defined(ABILITIES.map((ability) => [ability, draft.saveProficiencies[ability]] as const)),
    },
    createdAt: draft.createdAt,
    updatedAt: now,
  };
}

function characterBuildPart({ race, background, classes, abilityBonusTargets, picks, equipmentChoices, startingGold, removed }: DraftBuild): CharacterBuildPart {
  return { race, background, classes, abilityBonusTargets, picks, equipmentChoices, startingGold, removed };
}

function finishAutomated(draft: Draft, build: DraftBuild, library: Library, now: number, nextId: () => string): FinishResult {
  const baseScores = completeScores(draft.abilityScores);
  const holder: Holder = { kind: 'character', id: draft.id };
  const gear = startingGear(build, library);
  const copy: Copy = { campaignId: draft.campaignId, library, now, nextId };
  const equipped = new Set(armsOf(gear.pieces, build, library).flatMap((arm) => (arm.equipped ? [arm.key] : [])));
  const items = gear.pieces.flatMap((piece) =>
    itemsOf(piece, holder, copy).map((item, index) => (index === 0 && equipped.has(piece.key) ? { ...item, equipped: true } : item)),
  );
  const { character, sheet } = materializeWithSheet(draftCharacter(draft, build, baseScores ?? previewScores(draft), now), library, items);
  const progress = draftProgress(draft, {
    spellPicks: null,
    choices: {},
    unavailable: sheet === null ? [] : unavailableParts(build, sheet.warnings, sheet.allChoices),
    hasArms: false,
  });
  if (!progress.ready || baseScores === null) {
    return refusal(progress);
  }
  const startLevel = startLevelOf(build);
  return {
    ok: true,
    character: {
      ...character,
      hitPoints: { ...character.hitPoints, current: character.hitPoints.max },
      coins: gear.coins,
    },
    items,
    levelUpTo: startLevel > 1 ? startLevel : null,
  };
}

export function finishDraft(draft: Draft, library: Library | null, now: number, nextId: () => string): FinishResult {
  if (draft.build === null) {
    return finishManual(draft, now);
  }
  if (library === null) {
    throw new Error('Finishing an automated draft needs the library.');
  }
  return finishAutomated(draft, draft.build, library, now, nextId);
}

// A piece's key names where it comes from: the class's slot, with the picked item for a category piece, or the
// background's line. A chosen piece is one the player picked: from a choice's option or for a category.
interface GearPiece {
  key: string;
  slug: string | null;
  name: string;
  quantity: number;
  chosen: boolean;
}

export type StartingEquipment = ClassProgression['startingEquipment'];

export interface EquipmentSlot {
  slot: string;
  piece: EquipmentPiece;
  chosen: boolean;
}

export function optionPieces(option: EquipmentOption): EquipmentPiece[] {
  return option.kind === 'bundle' ? option.items : [option];
}

// A slot names one piece: fixed option i piece j is "fixed.i.j", choice c option i piece j is "c.i.j".
export function equipmentSlot(group: string, optionIndex: number, pieceIndex: number): string {
  return `${group}.${String(optionIndex)}.${String(pieceIndex)}`;
}

function slotsOf(group: string, option: EquipmentOption, optionIndex: number, chosen: boolean): EquipmentSlot[] {
  return optionPieces(option).map((piece, pieceIndex) => ({ slot: equipmentSlot(group, optionIndex, pieceIndex), piece, chosen }));
}

// The fixed pieces and the chosen option of each choice.
export function chosenEquipment(equipment: StartingEquipment, choices: Readonly<Record<string, number>>): EquipmentSlot[] {
  const slots = equipment.fixed.flatMap((option, index) => slotsOf('fixed', option, index, false));
  for (const choice of equipment.choices) {
    const index = choices[choice.id];
    const option = index === undefined ? undefined : choice.options[index];
    if (index !== undefined && option !== undefined) {
      slots.push(...slotsOf(choice.id, option, index, true));
    }
  }
  return slots;
}

// The item picked for a category piece ("any simple weapon") lives with the build's picks, under the class.
export function equipmentPickKey(classEntryId: string, slot: string): string {
  return `${classEntryId}#equipment:${slot}`;
}

export function equipmentChoicePrefix(classEntryId: string, choiceId: string): string {
  return equipmentPickKey(classEntryId, `${choiceId}.`);
}

export function categoryQuantity(piece: Extract<EquipmentPiece, { kind: 'category' }>): number {
  return 'weapon' in piece ? piece.quantity : 1;
}

// Each item picked for a category piece is one of its quantity, the same item picked twice is two of it; what is left
// unpicked lands as a plain item named after the category.
function gearPieces({ slot, piece, chosen }: EquipmentSlot, picked: readonly string[]): GearPiece[] {
  const key = `class:${slot}`;
  switch (piece.kind) {
    case 'item':
      return [{ key, slug: piece.item, name: piece.item, quantity: piece.quantity, chosen }];
    case 'text':
      return [{ key, slug: null, name: piece.name, quantity: 1, chosen }];
    case 'category': {
      const quantity = categoryQuantity(piece);
      const taken = picked.slice(0, quantity);
      const pieces = [...new Set(taken)].map((slug) => ({
        key: `${key}#${slug}`,
        slug,
        name: slug,
        quantity: taken.filter((each) => each === slug).length,
        chosen: true,
      }));
      const left = quantity - taken.length;
      if (left === 0) {
        return pieces;
      }
      const name = 'weapon' in piece ? [piece.weapon, piece.range, 'weapon'].filter((word) => word !== undefined).join(' ') : piece.category.replaceAll('-', ' ');
      return [...pieces, { key, slug: null, name, quantity: left, chosen }];
    }
  }
}

// The class's equipment (the fixed pieces and the chosen option per choice) plus the background's gear and coins.
// Starting gold replaces both class and background equipment (SRD 5.1 Backgrounds > Equipment, PHB p. 143).
function startingGear(build: DraftBuild, library: Library): { pieces: GearPiece[]; coins: Coins } {
  if (build.startingGold !== null) {
    return { pieces: [], coins: { ...noCoins(), gp: build.startingGold } };
  }
  const pieces: GearPiece[] = [];
  const [firstClass] = build.classes;
  const classEntry = firstClass === undefined ? undefined : library.get(firstClass.class);
  if (classEntry?.type === 'class') {
    for (const equipment of chosenEquipment(classEntry.entry.progression.startingEquipment, build.equipmentChoices)) {
      pieces.push(...gearPieces(equipment, build.picks[equipmentPickKey(classEntry.id, equipment.slot)] ?? []));
    }
  }
  const background = build.background === null ? undefined : library.get(build.background);
  let coins = noCoins();
  if (background?.type === 'background') {
    background.entry.startingEquipment.forEach(({ name, item, quantity }, index) => {
      pieces.push({ key: `${background.id}#${String(index)}`, slug: item, name, quantity, chosen: false });
    });
    coins = addCoins(coins, background.entry.startingCoins);
  }
  return { pieces, coins };
}

interface Copy {
  campaignId: string;
  library: Library;
  now: number;
  nextId: () => string;
}

function itemName(name: string): Name {
  const parsed = parseName(name);
  if (parsed.ok) {
    return parsed.name;
  }
  const fallback = parseName(name.trim() === '' ? 'Item' : name.trim().slice(0, NAME_MAX_LENGTH));
  if (!fallback.ok) {
    throw new Error(`No item name from "${name}".`);
  }
  return fallback.name;
}

function plainItem(name: string, quantity: number, holder: Holder, { campaignId, now, nextId }: Copy): Item {
  return newItem({
    id: nextId(),
    campaignId,
    holder,
    fields: {
      name: itemName(name),
      quantity,
      weightHundredths: 0,
      value: { amount: 0, coin: 'gp' },
      notes: '',
      needsAttunement: false,
      isContainer: false,
      contentsWeightless: false,
    },
    libraryRef: null,
    now,
  });
}

function itemLike(library: Library, slug: string): ItemLikeEntry | undefined {
  return library.bySlug('item', slug) ?? library.bySlug('tool', slug);
}

export type ArmsKind = 'body' | 'shield' | 'melee' | 'ranged';

// A row of the equip step: a piece of starting gear that is armour or a weapon, a stack ("Javelin ×4") as one.
export interface StartingArm {
  key: string;
  name: string;
  quantity: number;
  kind: ArmsKind;
  equipped: boolean;
}

function armsKind(gear: ItemGear | null): ArmsKind | null {
  if (gear?.armor) {
    return gear.armor.category === 'shield' ? 'shield' : 'body';
  }
  return gear?.weapon ? gear.weapon.range : null;
}

export interface ArmCandidate {
  key: string;
  kind: ArmsKind;
  chosen: boolean;
  thrown: boolean;
}

function defaultRank({ kind, chosen, thrown }: ArmCandidate): number {
  return (kind === 'melee' && thrown ? 2 : 0) + (chosen ? 0 : 1);
}

// A character starts wearing one body armour and one shield, with one melee and one ranged weapon in hand. Of each
// kind the first the player chose comes before fixed gear, and a melee weapon that isn't thrown before a thrown one such
// as a dagger or javelin, which counts as melee.
export function equippedByDefault(arms: readonly ArmCandidate[]): Set<string> {
  const best = new Map<ArmsKind, ArmCandidate>();
  for (const arm of arms) {
    const held = best.get(arm.kind);
    if (held === undefined || defaultRank(arm) < defaultRank(held)) {
      best.set(arm.kind, arm);
    }
  }
  return new Set([...best.values()].map((arm) => arm.key));
}

function armsOf(pieces: readonly GearPiece[], build: DraftBuild, library: Library): StartingArm[] {
  const arms = pieces.flatMap(({ key, slug, quantity, chosen }) => {
    const entry = slug === null ? undefined : itemLike(library, slug);
    const gear = entry === undefined ? null : gearFromEntry(entry);
    const kind = armsKind(gear);
    const thrown = gear?.weapon?.properties.includes('thrown') ?? false;
    return entry === undefined || kind === null ? [] : [{ key, name: entry.entry.name, quantity, kind, chosen, thrown }];
  });
  const defaults = equippedByDefault(arms);
  return arms.map(({ key, name, quantity, kind }) => ({ key, name, quantity, kind, equipped: build.equipAtStart[key] ?? defaults.has(key) }));
}

// The armour and weapons of the starting gear, ticked as Finish equips them.
export function startingArms(build: DraftBuild, library: Library): StartingArm[] {
  return armsOf(startingGear(build, library).pieces, build, library);
}

// A pack item ("Explorer's pack") becomes a container holding its contents; a piece inside a pack never does.
function copiedItems(entry: ItemLikeEntry, quantity: number, holder: Holder, copy: Copy, nested: boolean): Item[] {
  const id = copy.nextId();
  const fields = itemFieldsFromEntry(entry);
  const holdsContents = entry.type === 'item' && entry.entry.contents.length > 0;
  const isContainer = !nested && (fields.isContainer || holdsContents);
  const item = newItem({
    id,
    campaignId: copy.campaignId,
    holder,
    fields: { ...fields, quantity: isContainer ? 1 : quantity, isContainer, contentsWeightless: isContainer && fields.contentsWeightless },
    libraryRef: libraryRefOf(entry),
    gear: gearFromEntry(entry),
    now: copy.now,
  });
  if (!isContainer || entry.type !== 'item') {
    return [item];
  }
  const inside: Holder = { kind: 'container', id };
  return [
    item,
    ...entry.entry.contents.flatMap(({ item: slug, quantity: count }) =>
      itemsOf({ slug, name: slug, quantity: count }, inside, copy, true),
    ),
  ];
}

function itemsOf(piece: Pick<GearPiece, 'slug' | 'name' | 'quantity'>, holder: Holder, copy: Copy, nested = false): Item[] {
  const entry = piece.slug === null ? undefined : itemLike(copy.library, piece.slug);
  return entry === undefined
    ? [plainItem(piece.name, piece.quantity, holder, copy)]
    : copiedItems(entry, piece.quantity, holder, copy, nested);
}

function stateOf(missing: readonly MissingField[], total: number): PartState {
  if (missing.length === 0) {
    return { status: 'done' };
  }
  return missing.length === total ? { status: 'notStarted' } : { status: 'missing', missing };
}

function isBlank(text: string): boolean {
  return text.trim() === '';
}

function basicsState(draft: Draft): PartState {
  const missing: MissingField[] = [];
  if (isBlank(draft.name)) {
    missing.push('name');
  }
  if (isBlank(draft.race)) {
    missing.push('race');
  }
  return stateOf(missing, 2);
}

function filledClassRows(classes: readonly DraftClass[]): DraftClass[] {
  return classes.filter((entry) => !isBlank(entry.name) || entry.level !== null);
}

function classesState(classes: readonly DraftClass[]): PartState {
  const rows = filledClassRows(classes);
  if (rows.length === 0) {
    return { status: 'notStarted' };
  }
  const missing: MissingField[] = [];
  if (rows.some((entry) => isBlank(entry.name))) {
    missing.push('className');
  }
  if (rows.some((entry) => entry.level === null)) {
    missing.push('classLevel');
  }
  return missing.length === 0 ? { status: 'done' } : { status: 'missing', missing };
}

function completeClasses(classes: readonly DraftClass[]): CharacterClass[] | null {
  const complete: CharacterClass[] = [];
  for (const { name, level } of filledClassRows(classes)) {
    if (isBlank(name) || level === null) {
      return null;
    }
    complete.push({ name: name.trim(), level });
  }
  return complete.length === 0 ? null : complete;
}

function abilitiesState(scores: Readonly<Record<Ability, number | null>>): PartState {
  return stateOf(
    ABILITIES.filter((ability) => scores[ability] === null),
    ABILITIES.length,
  );
}

function completeScores(scores: Readonly<Record<Ability, number | null>>): Record<Ability, number> | null {
  const complete: Partial<Record<Ability, number>> = {};
  for (const ability of ABILITIES) {
    const score = scores[ability];
    if (score === null) {
      return null;
    }
    complete[ability] = score;
  }
  return complete as Record<Ability, number>;
}

function savesState(draft: Draft): PartState {
  if (ABILITIES.some((ability) => draft.saveProficiencies[ability])) {
    return { status: 'done' };
  }
  return SKILL_IDS.every((skill) => draft.skills[skill] === 'none')
    ? { status: 'notStarted' }
    : { status: 'missing', missing: ['save'] };
}

function combatState(draft: Draft): PartState {
  const missing: MissingField[] = [];
  if (draft.hitPoints.max === null) {
    missing.push('maxHitPoints');
  }
  if (draft.armorClass === null) {
    missing.push('armorClass');
  }
  if (draft.speed === null) {
    missing.push('speed');
  }
  return stateOf(missing, 3);
}

function hasAnyProficiency(proficiencies: Proficiencies): boolean {
  return proficiencies.tools.length > 0 || PROFICIENCY_LISTS.some((list) => proficiencies[list].length > 0);
}

function hasHandSetProficiency(draft: Draft, build: DraftBuild): boolean {
  return (
    hasAnyProficiency(draft.proficiencies) ||
    build.removed.length > 0 ||
    SKILL_IDS.some((skill) => draft.skills[skill] !== 'none') ||
    ABILITIES.some((ability) => draft.saveProficiencies[ability])
  );
}

function startedOrDone(done: boolean): PartState {
  return done ? { status: 'done' } : { status: 'notStarted' };
}

function spellsState({ open, picked, over }: SpellPicks): PartState {
  if (open === 0) {
    return choicesState({ open, over });
  }
  return picked === 0 ? { status: 'notStarted' } : { status: 'missing', missing: ['spells'] };
}

function choicesState(count: PickCount | undefined): PartState {
  return count === undefined || (count.open === 0 && count.over === 0) ? { status: 'done' } : { status: 'choices', ...count };
}
