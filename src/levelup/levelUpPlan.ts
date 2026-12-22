import { entriesOfType, subclassesOf } from '@/characters/automateForm';
import { spellHeldElsewhere, type Rules } from '@/creation/draftBuild';
import { applyChange } from '@/domain/applyChange';
import { parseNumberField } from '@/domain/characterInput';
import { BUILD_LIMITS, sameRef, type Build, type Improvement, type LevelUp, type SpellSwap } from '@/domain/character';
import type { Requirement, Spellcasting, SpellSchools } from '@/domain/effects';
import type { Item } from '@/domain/inventory';
import { slugOf, slugOfId } from '@/domain/library';
import type { Library } from '@/domain/library';
import { isEntryIdOf, packIdOf, type LibraryEntryOf, type LibraryRef } from '@/domain/pack';
import type { HitDie } from '@/domain/play';
import { abilityModifier, type Ability } from '@/rules/abilities';
import { derive, SCORE_CAP, sheetRequirements, type AutomatedCharacter, type OpenChoice, type Sheet } from '@/rules/derive';
import { choiceKeyParts } from '@/rules/deriveSources';
import { hitDieAverage, hitDieSize, type LevelHitPoints } from '@/rules/hitPointsPerLevel';
import type { SpellList } from '@/rules/spellList';
import { requirementMet } from '@/rules/requirements';
import { classMaxSpellLevel } from '@/rules/spellSlots';
import { sameGroup, swapApplies, swappedPicks, unswappedStepPicks, type PickSwap, type SwapGroup, type SwapLevel, type SwapRule } from '@/rules/swaps';

export type ImprovementDraft =
  | { kind: 'two'; first: Ability | null; second: Ability | null }
  | { kind: 'one'; ability: Ability | null }
  | { kind: 'feat'; feat: LibraryRef | null };

export type HitPointsDraft = { kind: 'average' } | { kind: 'rolled'; text: string };

// What the dialog holds while the player steps through it; nothing is saved until the level-up is done.
export interface LevelUpDraft {
  newClass: boolean;
  class: LibraryRef | null;
  subclass: LibraryRef | null;
  hitPoints: HitPointsDraft;
  improvement: ImprovementDraft;
  picks: Record<string, string[]>;
  added: string[];
  // Spells copied into a book, on top of the ones the level adds.
  copied: string[];
  swapOut: string | null;
  swapIn: string | null;
  cantripOut: string | null;
  cantripIn: string | null;
  // A replaced pick per choice key.
  swaps: Record<string, PickSwap>;
  // What each group step replaces, by its step id: a target id, or null to keep all.
  replacing: Record<string, string | null>;
}

export interface SpellsStep {
  classId: string;
  list: SpellList;
  maxLevel: number;
  cantrips: { have: number; max: number } | null;
  known: { have: number; max: number } | null;
  // The spells the level adds to the class's book for free; null when the class keeps no book.
  book: { free: number } | null;
  schools: SpellSchools | null;
  // The class's known spells of 1st level or higher before this level, one of which may be replaced.
  replaceable: string[];
  // The class's known cantrips before this level, when one may be replaced.
  cantripsReplaceable: string[];
  // The group whose step offers the cantrip swap in place of this step.
  cantripGroup: SwapGroup | null;
}

export type SwapGroupTarget =
  // `name`: the entry that makes the choice ("Fighting Style"), where the choice's source is its class.
  | { kind: 'choice'; name: string; choice: OpenChoice; held: string[] }
  | { kind: 'cantrips'; classId: string; list: SpellList; held: string[] };

export type LevelUpStep =
  | { kind: 'class'; id: 'class' }
  | { kind: 'hitPoints'; id: 'hitPoints'; die: HitDie; average: number; constitution: number }
  | { kind: 'subclass'; id: 'subclass'; title: string; options: LibraryEntryOf<'subclass'>[] }
  // `replace`: picks whose requirement fails that the step must replace before the level-up goes on.
  | { kind: 'choice'; id: string; choice: OpenChoice; replace: string[] }
  // One pick held before this level may be replaced: `held` are those picks, `choice` the choice after the level.
  | { kind: 'swap'; id: string; choice: OpenChoice; held: string[]; replace: string[] }
  // A Tasha's Versatility feature offers several replacements: one pick of one of the targets may be replaced.
  | { kind: 'swapGroup'; id: string; name: string; targets: SwapGroupTarget[] }
  // The scores an improvement lands on: the build's own, without items or edited scores.
  | { kind: 'improvement'; id: 'improvement'; scores: Record<Ability, number> }
  | { kind: 'spells'; id: 'spells'; spells: SpellsStep };

export interface PlanInput {
  character: AutomatedCharacter;
  before: Sheet;
  draft: LevelUpDraft;
  rules: Rules;
  items: readonly Item[];
}

export interface LevelUpPlan {
  before: Sheet;
  after: Sheet;
  // The build after the level, as the preview shows it.
  build: Build;
  // What Level up saves: null until a class is picked.
  levelUp: LevelUp | null;
  classEntry: LibraryEntryOf<'class'> | null;
  classLevel: number;
  steps: LevelUpStep[];
  // The picks the level replaces, each with its choice as it is after the level.
  swapped: PickSwapped[];
}

export interface PickSwapped {
  choice: OpenChoice;
  out: string;
  in: string;
}

export type StepRefusal =
  | { kind: 'pickClass' }
  | { kind: 'roll'; max: number }
  | { kind: 'pickSubclass' }
  | { kind: 'pickTwo' }
  | { kind: 'different' }
  | { kind: 'pickOne' }
  | { kind: 'pickFeat' }
  | { kind: 'overCap' }
  | { kind: 'replace'; choice: OpenChoice; pick: string }
  | { kind: 'onlyOne' }
  | { kind: 'notSaved' };

export function newLevelUpDraft(build: Pick<Build, 'classes'>): LevelUpDraft {
  const [first] = build.classes;
  return {
    newClass: false,
    class: first === undefined ? null : { ...first.class },
    subclass: null,
    hitPoints: { kind: 'average' },
    improvement: { kind: 'two', first: null, second: null },
    picks: {},
    added: [],
    copied: [],
    swapOut: null,
    swapIn: null,
    cantripOut: null,
    cantripIn: null,
    swaps: {},
    replacing: {},
  };
}

// The picks of a level belong to its class, so another class starts them over.
export function withLevelClass(draft: LevelUpDraft, newClass: boolean, ref: LibraryRef | null): LevelUpDraft {
  return { ...newLevelUpDraft({ classes: [] }), hitPoints: draft.hitPoints, newClass, class: ref === null ? null : { ...ref } };
}

// A choice step's picks show the swap of that choice, so they are stored without it and the swap applies on top.
export function withDraftPick(draft: LevelUpDraft, key: string, picks: readonly string[]): LevelUpDraft {
  const stored = unswappedStepPicks(picks, draft.swaps[key]);
  const swaps = Object.fromEntries(Object.entries(draft.swaps).filter(([held]) => held !== key));
  return { ...draft, picks: { ...draft.picks, [key]: stored.picks }, swaps: stored.swap === undefined ? swaps : { ...swaps, [key]: stored.swap } };
}

export function withDraftSwap(draft: LevelUpDraft, key: string, swap: PickSwap): LevelUpDraft {
  return { ...draft, swaps: { ...draft.swaps, [key]: { ...swap } } };
}

const CANTRIPS_TARGET = 'cantrips';

export function targetId(target: SwapGroupTarget): string {
  return target.kind === 'choice' ? target.choice.key : CANTRIPS_TARGET;
}

export function groupTarget(step: SwapGroupStep, draft: Pick<LevelUpDraft, 'replacing'>): SwapGroupTarget | null {
  const id = draft.replacing[step.id] ?? null;
  return step.targets.find((target) => targetId(target) === id) ?? null;
}

// Picking what a group step replaces drops what its other targets replace.
export function withGroupTarget(draft: LevelUpDraft, step: SwapGroupStep, id: string | null): LevelUpDraft {
  const others = step.targets.filter((target) => targetId(target) !== id);
  const keys = new Set(others.flatMap((target) => (target.kind === 'choice' ? [target.choice.key] : [])));
  return {
    ...draft,
    replacing: { ...draft.replacing, [step.id]: id },
    swaps: Object.fromEntries(Object.entries(draft.swaps).filter(([key]) => !keys.has(key))),
    ...(others.some((target) => target.kind === 'cantrips') ? { cantripOut: null, cantripIn: null } : {}),
  };
}

// The dialog's picks with each choice's swap applied.
function swappedDraftPicks(draft: LevelUpDraft, build: Pick<Build, 'picks'>): Record<string, string[]> {
  const picks = { ...draft.picks };
  for (const [key, swap] of Object.entries(draft.swaps)) {
    picks[key] = swappedPicks(draftPicks(draft, build, key), swap);
  }
  return picks;
}

// The picks a choice holds while the level-up is open: the dialog's own, else what the build already has.
export function draftPicks(draft: LevelUpDraft, build: Pick<Build, 'picks'>, key: string): string[] {
  return draft.picks[key] ?? build.picks[key] ?? [];
}

export function newClassOptions(rules: Rules, build: Pick<Build, 'classes'>): LibraryEntryOf<'class'>[] {
  return entriesOfType(rules.entries, 'class').filter((entry) => !build.classes.some((held) => held.class.entryId === entry.id));
}

function parsedRoll(text: string, die: HitDie): number | null {
  const parsed = parseNumberField(text, { min: 1, max: hitDieSize(die) });
  return parsed.ok ? parsed.value : null;
}

function hitPointsOf(draft: HitPointsDraft, die: HitDie): LevelHitPoints {
  if (draft.kind === 'average') {
    return { kind: 'average' };
  }
  const roll = parsedRoll(draft.text, die);
  return roll === null ? { kind: 'average' } : { kind: 'rolled', roll };
}

function improvementOf(draft: ImprovementDraft): Improvement | null {
  switch (draft.kind) {
    case 'two': {
      const bonuses: Partial<Record<Ability, 1 | 2>> = {};
      for (const ability of [draft.first, draft.second]) {
        if (ability !== null) {
          bonuses[ability] = bonuses[ability] === undefined ? 1 : 2;
        }
      }
      return Object.keys(bonuses).length === 0 ? null : { kind: 'asi', bonuses };
    }
    case 'one':
      return draft.ability === null ? null : { kind: 'asi', bonuses: { [draft.ability]: 2 } };
    case 'feat':
      return draft.feat === null ? null : { kind: 'feat', feat: { ...draft.feat } };
  }
}

// An improvement never takes a score above 20 (derive caps it there), so a bonus that would is refused.
export function improvementFits(scores: Record<Ability, number>, ability: Ability, bonus: number): boolean {
  return scores[ability] + bonus <= SCORE_CAP;
}

function buildScores(character: AutomatedCharacter, library: Library): Record<Ability, number> {
  return derive({ ...character, overrides: { ...character.overrides, abilityScores: {} } }, library, []).abilityScores;
}

// A choice the level brings: one the character didn't have, or one that now takes more picks.
export function gainedChoices(before: Sheet, after: Sheet): OpenChoice[] {
  return after.allChoices.filter((choice) => {
    const held = before.allChoices.find((candidate) => candidate.key === choice.key);
    return choice.count > 0 && (held === undefined || choice.count > held.count);
  });
}

interface SpellsInput {
  casting: Spellcasting | null;
  classId: string;
  classLevel: number;
  asiLevels: readonly number[];
  known: readonly string[];
  before: Sheet;
  after: Sheet;
  rules: Rules;
}

// Known casters pick the new cantrips and spells and may replace one spell; prepared casters only pick cantrips, and
// a book caster adds spells to its book. A swap rule for the class's cantrips lets one cantrip be replaced.
function spellsStep({ casting, classId, classLevel, asiLevels, known, before, after, rules }: SpellsInput): SpellsStep | null {
  const line = after.spellcasting.find((candidate) => candidate.key === classId);
  if (casting === null || line === undefined || line.list === null) {
    return null;
  }
  const was = before.spellcasting.find((candidate) => candidate.key === classId);
  const cantripGain = (line.cantripsKnown?.max ?? 0) - (was?.cantripsKnown?.max ?? 0);
  const knownGain = (line.spellsKnown?.max ?? 0) - (was?.spellsKnown?.max ?? 0);
  const levelOf = (slug: string) => rules.library.bySlug('spell', slug)?.entry.level ?? 0;
  const replaceable = line.spellsKnown === null ? [] : known.filter((slug) => levelOf(slug) > 0);
  const cantripRules = after.swaps.filter(
    (rule) =>
      rule.target.kind === 'cantrips' &&
      rule.target.classId === classId &&
      swapApplies(rule, { classId, classLevel, asiLevels, gained: cantripGain > 0 }),
  );
  const cantripsReplaceable = cantripRules.length > 0 ? known.filter((slug) => levelOf(slug) === 0) : [];
  if (cantripGain <= 0 && knownGain <= 0 && replaceable.length === 0 && cantripsReplaceable.length === 0 && line.book === null) {
    return null;
  }
  return {
    classId,
    list: line.list,
    maxLevel: classMaxSpellLevel(casting, classLevel),
    cantrips: cantripGain > 0 ? line.cantripsKnown : null,
    known: knownGain > 0 ? line.spellsKnown : null,
    book: line.book === null ? null : { free: line.book.free - (was?.book?.free ?? 0) },
    schools: line.schools,
    replaceable,
    cantripsReplaceable,
    cantripGroup: cantripRules.some((rule) => rule.group === null) ? null : (cantripRules[0]?.group ?? null),
  };
}

// Whether the spells step asks anything once a group step has taken its cantrip swap.
function spellsAsk(spells: SpellsStep): boolean {
  return (
    spells.cantrips !== null ||
    spells.known !== null ||
    spells.book !== null ||
    spells.replaceable.length > 0 ||
    (spells.cantripGroup === null && spells.cantripsReplaceable.length > 0)
  );
}

// The spells a class's spell pickers list: not one the class knows or one the level-up replaces.
export function spellFresh(plan: LevelUpPlan, draft: LevelUpDraft, classId: string): (slug: string) => boolean {
  const known = new Set(plan.build.classes.find((held) => held.class.entryId === classId)?.spellsKnown ?? []);
  return (slug) => !known.has(slug) && slug !== draft.swapOut && slug !== draft.cantripOut;
}

// The spells the sheet has from elsewhere than the dialog's own picks, which the pickers list but don't let you pick.
export function spellHeld(plan: LevelUpPlan, draft: LevelUpDraft): (slug: string) => boolean {
  const own = [...draft.added, ...draft.copied, ...[draft.swapIn, draft.cantripIn].filter((slug) => slug !== null)];
  return (slug) => spellHeldElsewhere(plan.after.spells, own, slug);
}

// What the spells step still offers of the dialog's spell picks: cantrips while it asks for cantrips, spells up to its
// level while it asks for spells or keeps a book, copied spells into a book, a replacement for a spell it lists, never
// a spell the class knows, and no more than the build's limit of known spells, the free picks first. A cantrip it lists
// may be replaced by a cantrip the class doesn't know.
export function offeredSpellsKnown(
  spells: SpellsStep | null,
  known: readonly string[],
  draft: Pick<LevelUpDraft, 'added' | 'copied' | 'swapOut' | 'swapIn' | 'cantripOut' | 'cantripIn'>,
  levelOf: (slug: string) => number | null,
): LevelUp['spellsKnown'] {
  if (spells === null) {
    return { added: [], swapped: null, cantripSwapped: null };
  }
  const withinLevel = (slug: string) => {
    const level = levelOf(slug);
    return level !== null && level >= 1 && level <= spells.maxLevel && !known.includes(slug);
  };
  const added = draft.added.filter((slug) =>
    levelOf(slug) === 0
      ? spells.cantrips !== null && !known.includes(slug)
      : (spells.known !== null || spells.book !== null) && withinLevel(slug),
  );
  const copied = spells.book === null ? [] : draft.copied.filter((slug) => withinLevel(slug) && !added.includes(slug));
  const { swapOut, swapIn } = draft;
  const swapped =
    swapOut !== null && swapIn !== null && spells.replaceable.includes(swapOut) && withinLevel(swapIn) && !added.includes(swapIn)
      ? { out: swapOut, in: swapIn }
      : null;
  const { cantripOut, cantripIn } = draft;
  const cantripSwapped =
    cantripOut !== null &&
    cantripIn !== null &&
    spells.cantripsReplaceable.includes(cantripOut) &&
    levelOf(cantripIn) === 0 &&
    !known.includes(cantripIn) &&
    !added.includes(cantripIn)
      ? { out: cantripOut, in: cantripIn }
      : null;
  return {
    added: [...added, ...copied].slice(0, Math.max(0, BUILD_LIMITS.spellsKnownMax - known.length)),
    swapped,
    cantripSwapped,
  };
}

function sameSwap(a: SpellSwap | null, b: SpellSwap | null): boolean {
  return a?.out === b?.out && a?.in === b?.in;
}

function sameSpellsKnown(a: LevelUp['spellsKnown'], b: LevelUp['spellsKnown']): boolean {
  return a.added.join() === b.added.join() && sameSwap(a.swapped, b.swapped) && sameSwap(a.cantripSwapped, b.cantripSwapped);
}

function requiresOf(choice: OpenChoice, pick: string, library: Library): Requirement | null {
  switch (choice.spec.type) {
    case 'feature':
      return library.bySlug('feature', pick)?.entry.requires ?? null;
    case 'feat':
      return library.bySlug('feat', pick)?.entry.requires ?? null;
    default:
      return null;
  }
}

const invalidPicks = (choice: OpenChoice | undefined) => (choice?.invalid ?? []).map(({ pick }) => pick);

// Picks held before the level whose requirement the level breaks, per choice key: still held and invalid, or replaced
// or dropped and no longer offered, since a feature or feat choice offers only options whose requirement holds.
export function lostPicks(before: Sheet, after: Sheet, library: Library): Map<string, string[]> {
  const lost = new Map<string, string[]>();
  for (const now of after.allChoices) {
    const was = before.allChoices.find((choice) => choice.key === now.key);
    const invalid = invalidPicks(now);
    const picks = (was?.picked ?? []).filter(
      (pick) =>
        !invalidPicks(was).includes(pick) &&
        (invalid.includes(pick) || (!now.picked.includes(pick) && requiresOf(now, pick, library) !== null && !(now.options ?? []).includes(pick))),
    );
    if (picks.length > 0) {
      lost.set(now.key, picks);
    }
  }
  return lost;
}

// Tasha's p. 70, Eldritch Versatility: invocations whose prerequisite the swap breaks are replaced too. A swap step
// asks for one lost pick to be replaced, and for its replacement to qualify.
function swapReplace(was: OpenChoice, now: OpenChoice, lost: readonly string[], swap: PickSwap | undefined): string[] {
  const out = swap?.out ?? null;
  const into = swap?.in ?? null;
  const replaced = out !== null && into !== null && lost.includes(out) && now.picked.includes(into) && !now.picked.includes(out);
  return [
    ...(replaced ? [] : lost.filter((pick) => now.picked.includes(pick))),
    ...(into !== null && !was.picked.includes(into) && invalidPicks(now).includes(into) ? [into] : []),
  ];
}

function choiceStep(before: Sheet, choice: OpenChoice, swap: PickSwap | undefined): LevelUpStep {
  const held = before.allChoices.find((candidate) => candidate.key === choice.key)?.picked ?? [];
  const replace = invalidPicks(choice).filter((pick) => !held.includes(pick) && pick !== swap?.in);
  return { kind: 'choice', id: `choice:${choice.key}`, choice, replace };
}

type SwapStep = Extract<LevelUpStep, { kind: 'swap' }>;
export type SwapGroupStep = Extract<LevelUpStep, { kind: 'swapGroup' }>;
type ReplaceStep = SwapStep | SwapGroupStep;

interface HeldPick {
  pick: string;
  spell: boolean;
  requires: Requirement | null;
}

function heldPicks(step: ReplaceStep, library: Library): HeldPick[] {
  const targets = step.kind === 'swap' ? [step] : step.targets;
  return targets.flatMap((target) =>
    target.held.map((pick) =>
      target.kind === 'cantrips' ? { pick, spell: true, requires: null } : { pick, spell: false, requires: requiresOf(target.choice, pick, library) },
    ),
  );
}

// A step whose picks another one's picks require comes first, so replacing a Pact Boon or a cantrip comes before the
// invocations it may break.
function requiredFirst(steps: readonly ReplaceStep[], library: Library): ReplaceStep[] {
  const held = steps.map((step) => heldPicks(step, library));
  const needs = held.map((picks) => ({
    features: new Set(picks.flatMap(({ requires }) => requires?.features ?? [])),
    spells: new Set(picks.flatMap(({ requires }) => requires?.spells ?? [])),
  }));
  const required = steps.map((_, index) =>
    needs.some((needed, other) => other !== index && (held[index] ?? []).some(({ pick, spell }) => (spell ? needed.spells : needed.features).has(pick))),
  );
  return [...steps.filter((_, index) => required[index]), ...steps.filter((_, index) => !required[index])];
}

interface SwapStepsInput {
  before: Sheet;
  after: Sheet;
  level: Omit<SwapLevel, 'gained'>;
  swaps: LevelUpDraft['swaps'];
  library: Library;
  spells: SpellsStep | null;
}

// A step for each choice held before the level whose picks a swap rule lets this level replace, or that the level
// leaves with a pick whose requirement fails, whatever the swap's timing. The choices of one group of swaps share one
// step, with the cantrip swap of the group, unless a rule outside the group or a lost pick gives a choice its own.
function swapSteps({ before, after, level, swaps, library, spells }: SwapStepsInput): ReplaceStep[] {
  const lost = lostPicks(before, after, library);
  const choicesOf = (key: string) => {
    const was = before.allChoices.find((choice) => choice.key === key);
    const now = after.allChoices.find((choice) => choice.key === key);
    return was === undefined || now === undefined ? null : { was, now };
  };
  const applies = (rule: SwapRule) => {
    if (rule.target.kind !== 'choice') {
      return null;
    }
    const choices = choicesOf(rule.target.key);
    return choices !== null && choices.was.picked.length > 0 && swapApplies(rule, { ...level, gained: choices.now.count > choices.was.count })
      ? { key: rule.target.key, ...choices }
      : null;
  };
  const alone = new Set([
    ...after.swaps.flatMap((rule) => {
      const found = rule.group === null ? applies(rule) : null;
      return found === null ? [] : [found.key];
    }),
    ...lost.keys(),
  ]);
  const single = [...alone].flatMap((key): SwapStep[] => {
    const choices = choicesOf(key);
    if (choices === null) {
      return [];
    }
    const { was, now } = choices;
    return [{ kind: 'swap', id: `swap:${key}`, choice: now, held: was.picked, replace: swapReplace(was, now, lost.get(key) ?? [], swaps[key]) }];
  });
  const groups = new Map<string, SwapGroupStep>();
  const placed = new Set<string>();
  const place = (group: SwapGroup, target: SwapGroupTarget) => {
    const id = `swapGroup:${group.holder}#${group.id}`;
    const step = groups.get(id) ?? { kind: 'swapGroup', id, name: group.name, targets: [] };
    placed.add(targetId(target));
    groups.set(id, { ...step, targets: [...step.targets, target] });
  };
  for (const rule of after.swaps) {
    if (rule.group === null) {
      continue;
    }
    if (rule.target.kind === 'cantrips') {
      if (spells !== null && spells.cantripsReplaceable.length > 0 && sameGroup(rule.group, spells.cantripGroup) && !placed.has(CANTRIPS_TARGET)) {
        place(rule.group, { kind: 'cantrips', classId: spells.classId, list: spells.list, held: spells.cantripsReplaceable });
      }
      continue;
    }
    const found = applies(rule);
    if (found !== null && !alone.has(found.key) && !placed.has(found.key)) {
      const { entryId } = choiceKeyParts(found.key);
      const name = library.get({ packId: packIdOf(entryId), entryId })?.entry.name ?? found.now.source.name;
      place(rule.group, { kind: 'choice', name, choice: found.now, held: found.was.picked });
    }
  }
  return requiredFirst([...single, ...groups.values()], library);
}

// The steps a level needs, in the order of design 3.1: class, hit points, subclass, the picks it may replace, the
// choices the level brings, the ability score improvement and the feat's own choices, then spells.
export function levelUpPlan({ character, before, draft, rules, items }: PlanInput): LevelUpPlan {
  const { build } = character;
  const { library } = rules;
  const steps: LevelUpStep[] = [];
  if (build.classes.length > 1 || newClassOptions(rules, build).length > 0) {
    steps.push({ kind: 'class', id: 'class' });
  }
  const found = draft.class === null ? undefined : library.get(draft.class);
  const classEntry = found?.type === 'class' ? found : null;
  if (draft.class === null || classEntry === null) {
    return { before, after: before, build, levelUp: null, classEntry, classLevel: 0, steps, swapped: [] };
  }
  const { progression } = classEntry.entry;
  const existing = build.classes.find((held) => draft.class !== null && sameRef(held.class, draft.class));
  const classLevel = (existing?.levels.length ?? 0) + 1;
  const subclassApplies = classLevel === progression.subclassLevel && (existing?.subclass ?? null) === null;
  const asiApplies = progression.asiLevels.includes(classLevel);
  const drafted: LevelUp = {
    class: { ...draft.class },
    subclass: subclassApplies && draft.subclass !== null ? { ...draft.subclass } : null,
    hitPoints: hitPointsOf(draft.hitPoints, classEntry.entry.hitDie),
    improvement: asiApplies ? improvementOf(draft.improvement) : null,
    picks: swappedDraftPicks(draft, build),
    spellsKnown: {
      added: [...draft.added, ...draft.copied],
      swapped: draft.swapOut !== null && draft.swapIn !== null ? { out: draft.swapOut, in: draft.swapIn } : null,
      cantripSwapped: draft.cantripOut !== null && draft.cantripIn !== null ? { out: draft.cantripOut, in: draft.cantripIn } : null,
    },
  };
  const levelledBy = (value: LevelUp) => {
    const levelled = applyChange(character, { field: 'levelUp', value, at: 0 });
    const levelledBuild = levelled.build ?? build;
    return { build: levelledBuild, after: derive({ ...levelled, build: levelledBuild }, library, items) };
  };
  const draftLevel = levelledBy(drafted);

  const { hitDie } = classEntry.entry;
  steps.push({ kind: 'hitPoints', id: 'hitPoints', die: hitDie, average: hitDieAverage(hitDie), constitution: abilityModifier(draftLevel.after.abilityScores.con) });
  if (subclassApplies) {
    steps.push({ kind: 'subclass', id: 'subclass', title: classEntry.entry.subclassTitle, options: subclassesOf(rules.entries, classEntry.id) });
  }
  const subclassRef = drafted.subclass ?? existing?.subclass ?? null;
  const subclass = subclassRef === null ? undefined : library.get(subclassRef);
  const known = existing?.spellsKnown ?? [];
  const spellsOf = (after: Sheet) =>
    spellsStep({
      casting: progression.spellcasting ?? (subclass?.type === 'subclass' ? subclass.entry.spellcasting : null),
      classId: classEntry.id,
      classLevel,
      asiLevels: progression.asiLevels,
      known,
      before,
      after,
      rules,
    });
  const draftSpells = spellsOf(draftLevel.after);
  steps.push(
    ...swapSteps({
      before,
      after: draftLevel.after,
      level: { classId: classEntry.id, classLevel, asiLevels: progression.asiLevels },
      swaps: draft.swaps,
      library,
      spells: draftSpells,
    }),
  );
  const featId = drafted.improvement?.kind === 'feat' ? drafted.improvement.feat.entryId : null;
  const gained = gainedChoices(before, draftLevel.after);
  const gainedStep = (choice: OpenChoice) => choiceStep(before, choice, draft.swaps[choice.key]);
  steps.push(...gained.filter((choice) => choice.source.id !== featId).map(gainedStep));
  if (asiApplies) {
    steps.push({ kind: 'improvement', id: 'improvement', scores: buildScores(character, library) });
  }
  steps.push(...gained.filter((choice) => choice.source.id === featId).map(gainedStep));
  const stepKeys = new Set(steps.flatMap(stepChoiceKeys));
  const levelUp: LevelUp = {
    ...drafted,
    picks: Object.fromEntries(Object.entries(drafted.picks).filter(([key]) => stepKeys.has(key))),
    spellsKnown: offeredSpellsKnown(draftSpells, known, draft, (slug) => library.bySlug('spell', slug)?.entry.level ?? null),
  };
  const saved = sameSpellsKnown(levelUp.spellsKnown, drafted.spellsKnown) ? null : levelledBy(levelUp);
  const spells = saved === null ? draftSpells : spellsOf(saved.after);
  if (spells !== null && spellsAsk(spells)) {
    steps.push({ kind: 'spells', id: 'spells', spells });
  }
  const { after, build: levelledBuild } = saved ?? draftLevel;
  const swappedOf = ({ choice: { key }, held }: { choice: OpenChoice; held: readonly string[] }): PickSwapped[] => {
    const { out, in: into } = draft.swaps[key] ?? { out: null, in: null };
    const choice = after.allChoices.find((candidate) => candidate.key === key);
    return choice !== undefined && out !== null && into !== null && held.includes(out) && !choice.picked.includes(out) && choice.picked.includes(into)
      ? [{ choice, out, in: into }]
      : [];
  };
  const swapped = steps.flatMap((step): PickSwapped[] => {
    switch (step.kind) {
      case 'swap':
        return swappedOf(step);
      case 'swapGroup':
        return step.targets.flatMap((target) => (target.kind === 'choice' ? swappedOf(target) : []));
      default:
        return [];
    }
  });
  return { before, after, build: levelledBuild, levelUp, classEntry, classLevel, steps, swapped };
}

function stepChoiceKeys(step: LevelUpStep): string[] {
  switch (step.kind) {
    case 'choice':
    case 'swap':
      return [step.choice.key];
    case 'swapGroup':
      return step.targets.flatMap((target) => (target.kind === 'choice' ? [target.choice.key] : []));
    default:
      return [];
  }
}

function targetReplaced(target: SwapGroupTarget, draft: LevelUpDraft): boolean {
  return target.kind === 'choice' ? (draft.swaps[target.choice.key]?.out ?? null) !== null : draft.cantripOut !== null;
}

export function stepRefusal(step: LevelUpStep, draft: LevelUpDraft): StepRefusal | null {
  switch (step.kind) {
    case 'class':
      return draft.class === null ? { kind: 'pickClass' } : null;
    case 'hitPoints':
      return draft.hitPoints.kind === 'rolled' && parsedRoll(draft.hitPoints.text, step.die) === null
        ? { kind: 'roll', max: hitDieSize(step.die) }
        : null;
    case 'subclass':
      return step.options.length > 0 && !step.options.some((option) => option.id === draft.subclass?.entryId) ? { kind: 'pickSubclass' } : null;
    case 'improvement':
      return improvementRefusal(draft.improvement, step.scores);
    case 'choice':
    case 'swap': {
      const [pick] = step.replace;
      return pick === undefined ? null : { kind: 'replace', choice: step.choice, pick };
    }
    case 'swapGroup':
      return step.targets.filter((target) => targetReplaced(target, draft)).length > 1 ? { kind: 'onlyOne' } : null;
    case 'spells':
      return null;
  }
}

// The first step that refuses, as Level up on the last step goes back to it: a later step can break an earlier one,
// as a cantrip replaced on the spells step can leave an invocation without its prerequisite.
export function firstRefusal(plan: Pick<LevelUpPlan, 'steps'>, draft: LevelUpDraft): { step: LevelUpStep; refusal: StepRefusal } | null {
  for (const step of plan.steps) {
    const refusal = stepRefusal(step, draft);
    if (refusal !== null) {
      return { step, refusal };
    }
  }
  return null;
}

function improvementRefusal(draft: ImprovementDraft, scores: Record<Ability, number>): StepRefusal | null {
  switch (draft.kind) {
    case 'two':
      if (draft.first === null || draft.second === null) {
        return { kind: 'pickTwo' };
      }
      if (draft.first === draft.second) {
        return { kind: 'different' };
      }
      return improvementFits(scores, draft.first, 1) && improvementFits(scores, draft.second, 1) ? null : { kind: 'overCap' };
    case 'one':
      if (draft.ability === null) {
        return { kind: 'pickOne' };
      }
      return improvementFits(scores, draft.ability, 2) ? null : { kind: 'overCap' };
    case 'feat':
      return draft.feat === null ? { kind: 'pickFeat' } : null;
  }
}

// Feats whose rule is on and whose requirements hold at the new level, less those already taken at a level or held through a pick unless
// they are repeatable (the SRD's Feats rule: "You can take each feat only once, unless the feat's description says
// otherwise").
export function featOptions(rules: Rules, build: Pick<Build, 'classes'>, before: Sheet): LibraryEntryOf<'feat'>[] {
  const taken = new Set(
    [
      ...build.classes.flatMap((held) => held.levels.flatMap((level) => (level.improvement?.kind === 'feat' ? [level.improvement.feat.entryId] : []))),
      ...before.features.map((feature) => feature.id).filter((id) => isEntryIdOf(id, packIdOf(id), 'feat')),
    ].map(slugOfId),
  );
  const requirements = sheetRequirements(before, before.level + 1);
  return entriesOfType(rules.entries, 'feat').filter(
    (feat) =>
      rules.library.ruleOn(feat.entry.rule) &&
      (!taken.has(slugOf(feat)) || feat.entry.repeatable === true) &&
      requirementMet(feat.entry.requires, requirements),
  );
}
