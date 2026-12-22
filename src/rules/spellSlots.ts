import type { Spellcasting } from '@/domain/effects';
import { SPELL_LEVELS } from '@/domain/play';

export interface PactSlotTable {
  count: number;
  level: number;
}

export interface CasterClass {
  spellcasting: Pick<Spellcasting, 'factor' | 'startsAt'>;
  level: number;
}

// SRD 5.1, "Multiclassing", Multiclass Spellcaster: Spell Slots per Spell Level. Row = caster level 1–20, entry =
// slots of spell level 1–9. The cleric, druid, bard, sorcerer and wizard tables are the same.
const FULL_CASTER_SLOTS: readonly (readonly number[])[] = [
  [2, 0, 0, 0, 0, 0, 0, 0, 0],
  [3, 0, 0, 0, 0, 0, 0, 0, 0],
  [4, 2, 0, 0, 0, 0, 0, 0, 0],
  [4, 3, 0, 0, 0, 0, 0, 0, 0],
  [4, 3, 2, 0, 0, 0, 0, 0, 0],
  [4, 3, 3, 0, 0, 0, 0, 0, 0],
  [4, 3, 3, 1, 0, 0, 0, 0, 0],
  [4, 3, 3, 2, 0, 0, 0, 0, 0],
  [4, 3, 3, 3, 1, 0, 0, 0, 0],
  [4, 3, 3, 3, 2, 0, 0, 0, 0],
  [4, 3, 3, 3, 2, 1, 0, 0, 0],
  [4, 3, 3, 3, 2, 1, 0, 0, 0],
  [4, 3, 3, 3, 2, 1, 1, 0, 0],
  [4, 3, 3, 3, 2, 1, 1, 0, 0],
  [4, 3, 3, 3, 2, 1, 1, 1, 0],
  [4, 3, 3, 3, 2, 1, 1, 1, 0],
  [4, 3, 3, 3, 2, 1, 1, 1, 1],
  [4, 3, 3, 3, 3, 1, 1, 1, 1],
  [4, 3, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 3, 2, 2, 1, 1],
];

// SRD 5.1, Warlock table, Spell Slots and Slot Level columns, by warlock level.
const PACT_SLOTS: readonly PactSlotTable[] = [
  { count: 1, level: 1 },
  { count: 2, level: 1 },
  { count: 2, level: 2 },
  { count: 2, level: 2 },
  { count: 2, level: 3 },
  { count: 2, level: 3 },
  { count: 2, level: 4 },
  { count: 2, level: 4 },
  { count: 2, level: 5 },
  { count: 2, level: 5 },
  { count: 3, level: 5 },
  { count: 3, level: 5 },
  { count: 3, level: 5 },
  { count: 3, level: 5 },
  { count: 3, level: 5 },
  { count: 3, level: 5 },
  { count: 4, level: 5 },
  { count: 4, level: 5 },
  { count: 4, level: 5 },
  { count: 4, level: 5 },
];

const NO_SLOTS: readonly number[] = Array.from({ length: SPELL_LEVELS }, () => 0);

export function slotsForCasterLevel(casterLevel: number): number[] {
  if (casterLevel < 1) {
    return [...NO_SLOTS];
  }
  return [...(FULL_CASTER_SLOTS[Math.min(casterLevel, FULL_CASTER_SLOTS.length) - 1] ?? NO_SLOTS)];
}

function hasSpellcasting({ spellcasting, level }: CasterClass): boolean {
  return spellcasting.factor !== 'pact' && level >= spellcasting.startsAt;
}

function factorLevel({ spellcasting, level }: CasterClass, round: (value: number) => number): number {
  switch (spellcasting.factor) {
    case 'full':
      return level;
    case 'half':
      return round(level / 2);
    case 'halfUp':
      return Math.ceil(level / 2);
    case 'third':
      return round(level / 3);
    case 'pact':
      return 0;
  }
}

export function casterLevel(classes: readonly CasterClass[]): number {
  const casters = classes.filter(hasSpellcasting);
  const [only] = casters;
  if (only === undefined) {
    return 0;
  }
  // One class reads the full table at ⌈L/2⌉ (half) or ⌈L/3⌉ (third). SRD 5.1, "Multiclassing", Spellcasting:
  // with more than one, the levels add up with half and third casters rounded down. Tasha's artificer (halfUp) rounds
  // up. Pact Magic stays separate.
  return casters.length === 1
    ? factorLevel(only, Math.ceil)
    : casters.reduce((sum, caster) => sum + factorLevel(caster, Math.floor), 0);
}

export function spellSlots(classes: readonly CasterClass[]): number[] {
  return slotsForCasterLevel(casterLevel(classes));
}

export function pactSlots(warlockLevel: number): PactSlotTable {
  if (warlockLevel < 1) {
    return { count: 0, level: 0 };
  }
  return PACT_SLOTS[Math.min(warlockLevel, PACT_SLOTS.length) - 1] ?? { count: 0, level: 0 };
}

// The highest spell level the class's own slots reach at this class level (SRD 5.1 Multiclassing: spells known and
// prepared follow each class on its own).
export function classMaxSpellLevel(casting: Pick<Spellcasting, 'factor' | 'startsAt'>, level: number): number {
  if (casting.factor === 'pact') {
    return pactSlots(level).level;
  }
  return spellSlots([{ spellcasting: casting, level }]).reduce((highest, count, index) => (count > 0 ? index + 1 : highest), 0);
}
