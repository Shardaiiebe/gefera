import type { TFunction } from 'i18next';
import { slugLabel } from '@/characters/automationText';
import type { Library } from '@/domain/library';
import { slugOfId } from '@/domain/library';
import { ABILITIES, type Ability } from '@/rules/abilities';
import { holdsOnlyChoices, type OpenChoice } from '@/rules/derive';
import type { LevelUpPlan } from './levelUpPlan';

export type SummaryRow =
  | { kind: 'maxHitPoints'; from: number; to: number }
  | { kind: 'features'; names: string[] }
  | { kind: 'spells'; names: string[] }
  | { kind: 'slots'; slots: { level: number; count: number }[] }
  | { kind: 'pactSlots'; count: number; level: number }
  | { kind: 'cantrips' | 'spellsKnown' | 'spellbook'; name: string; from: number; to: number }
  | { kind: 'resource'; name: string; from: number; to: number }
  | { kind: 'improvement'; bonuses: { ability: Ability; bonus: number }[] }
  | { kind: 'feat'; name: string }
  | { kind: 'choice'; choice: OpenChoice }
  | { kind: 'swap'; choice: OpenChoice; out: string; in: string }
  | { kind: 'spellSwap'; name: string; out: string; in: string }
  | { kind: 'proficiencyBonus'; value: number }
  | { kind: 'prepare' };

export interface LevelUpSummary {
  level: number;
  classLine: string;
  rows: SummaryRow[];
}

const unique = (names: readonly string[]) => [...new Set(names)];

// What the level-up changes, from the sheets before and after it, in the order of design 3.1's summary.
export function levelUpSummary(plan: LevelUpPlan, library: Library, t: TFunction): LevelUpSummary {
  const { before, after, levelUp, steps, classEntry, swapped } = plan;
  const rows: SummaryRow[] = [];
  const swappedIn = new Set(swapped.map((swap) => `${swap.choice.key}#${swap.in}`));
  const choices = steps.flatMap((step) => {
    if (step.kind !== 'choice') {
      return [];
    }
    const held = before.allChoices.find((choice) => choice.key === step.choice.key)?.picked ?? [];
    const picked = step.choice.picked.filter((pick) => !held.includes(pick) && !swappedIn.has(`${step.choice.key}#${pick}`));
    return picked.length > 0 ? [{ ...step.choice, picked }] : [];
  });
  const isOption = (choice: OpenChoice) => choice.spec.type === 'feature' || choice.spec.type === 'feat';
  const pickedOptions = new Set([
    ...choices.flatMap((choice) => (isOption(choice) ? choice.picked : [])),
    ...swapped.flatMap((swap) => (isOption(swap.choice) ? [swap.in] : [])),
  ]);

  if (after.maxHitPoints.value !== before.maxHitPoints.value) {
    rows.push({ kind: 'maxHitPoints', from: before.maxHitPoints.value, to: after.maxHitPoints.value });
  }
  const heldFeatures = new Set(before.features.map((feature) => feature.id));
  // A card that holds only choices shows while one is open, so it is no new feature.
  const features = after.features.filter(
    (feature) => !heldFeatures.has(feature.id) && !pickedOptions.has(slugOfId(feature.id)) && !holdsOnlyChoices(feature),
  );
  if (features.length > 0) {
    rows.push({ kind: 'features', names: unique(features.map((feature) => feature.name)) });
  }
  const spellSwaps = [levelUp?.spellsKnown.swapped ?? null, levelUp?.spellsKnown.cantripSwapped ?? null].filter((swap) => swap !== null);
  const swappedInSpells = new Set([
    ...swapped.flatMap((swap) => (swap.choice.spec.type === 'spell' ? [swap.in] : [])),
    ...spellSwaps.map((swap) => swap.in),
  ]);
  const heldSpells = new Set(before.spells.map((spell) => spell.id));
  const spells = after.spells.filter((spell) => !heldSpells.has(spell.id) && !swappedInSpells.has(spell.slug));
  if (spells.length > 0) {
    rows.push({ kind: 'spells', names: unique(spells.map((spell) => spell.name)) });
  }
  const slots = after.spellSlots.flatMap((count, index) => (count !== (before.spellSlots[index] ?? 0) ? [{ level: index + 1, count }] : []));
  if (slots.length > 0) {
    rows.push({ kind: 'slots', slots });
  }
  if (after.pactSlots.count !== before.pactSlots.count || after.pactSlots.level !== before.pactSlots.level) {
    rows.push({ kind: 'pactSlots', ...after.pactSlots });
  }
  for (const line of after.spellcasting) {
    const was = before.spellcasting.find((candidate) => candidate.key === line.key);
    for (const kind of ['cantrips', 'spellsKnown'] as const) {
      const now = kind === 'cantrips' ? line.cantripsKnown : line.spellsKnown;
      const then = kind === 'cantrips' ? was?.cantripsKnown : was?.spellsKnown;
      if (now !== null && now.max !== (then?.max ?? 0)) {
        rows.push({ kind, name: line.name, from: then?.max ?? 0, to: now.max });
      }
    }
    if (line.book !== null && line.book.have !== (was?.book?.have ?? 0)) {
      rows.push({ kind: 'spellbook', name: line.name, from: was?.book?.have ?? 0, to: line.book.have });
    }
  }
  for (const resource of after.resources) {
    const was = before.resources.find((candidate) => candidate.id === resource.id);
    if (was !== undefined && was.max !== resource.max) {
      rows.push({ kind: 'resource', name: resource.name, from: was.max, to: resource.max });
    }
  }
  const improvement = levelUp?.improvement ?? null;
  if (improvement?.kind === 'asi') {
    rows.push({ kind: 'improvement', bonuses: ABILITIES.flatMap((ability) => {
      const bonus = improvement.bonuses[ability];
      return bonus === undefined ? [] : [{ ability, bonus }];
    }) });
  } else if (improvement?.kind === 'feat') {
    rows.push({ kind: 'feat', name: library.get(improvement.feat)?.entry.name ?? slugLabel(slugOfId(improvement.feat.entryId), t) });
  }
  rows.push(...swapped.map((swap): SummaryRow => ({ kind: 'swap', ...swap })));
  const spellName = (slug: string) => library.bySlug('spell', slug)?.entry.name ?? slugLabel(slug, t);
  if (classEntry !== null) {
    rows.push(...spellSwaps.map((swap): SummaryRow => ({ kind: 'spellSwap', name: classEntry.entry.name, out: spellName(swap.out), in: spellName(swap.in) })));
  }
  rows.push(...choices.map((choice): SummaryRow => ({ kind: 'choice', choice })));
  if (after.proficiencyBonus !== before.proficiencyBonus) {
    rows.push({ kind: 'proficiencyBonus', value: after.proficiencyBonus });
  }
  if (after.spellcasting.some((line) => line.key === classEntry?.id && line.prepared !== null)) {
    rows.push({ kind: 'prepare' });
  }
  return { level: after.level, classLine: after.classLine, rows };
}
