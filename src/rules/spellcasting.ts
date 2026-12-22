import type { Character } from "@/domain/character";
import {
  SPELL_LEVELS,
  extraSlotsAt,
  slotsLeftAt,
  type PlayResult,
  type Spell,
} from "@/domain/play";
import { spendResource } from "./resources";

export type SlotChoice =
  { kind: "slot"; level: number } | { kind: "pact" } | { kind: "none" };

export type SlotRef = number | "pact";

export interface CastInput {
  spell: Spell;
  slot: SlotChoice;
  resource: { id: string; amount: number } | null;
  // A flat number of temporary hit points the spell gives its caster. Null when it gives none or rolls them after.
  temporary: number | null;
}

// `temporary` is what the character has after the cast.
export type TemporaryGain = { kind: "gained" | "kept"; amount: number; temporary: number };

export type CastRefusal =
  "cantripUsesNoSlot" | "slotTooLow" | "noSlotLeft" | "notEnoughResource";

export type CastResult =
  | {
      ok: true;
      character: Character;
      castLevel: number;
      endedConcentration: string | null;
      temporary: TemporaryGain | null;
    }
  | { ok: false; reason: CastRefusal };

function hasSlotLeft(character: Character, slot: SlotRef): boolean {
  if (slot === "pact") {
    return character.pactSlots.used < character.pactSlots.count;
  }
  return slotsLeftAt(character, slot) > 0;
}

function withSlotUsed(
  character: Character,
  slot: SlotRef,
  delta: 1 | -1,
): Character {
  if (slot === "pact") {
    const { pactSlots } = character;
    return {
      ...character,
      pactSlots: { ...pactSlots, used: Math.max(0, pactSlots.used + delta) },
    };
  }
  return {
    ...character,
    spellSlots: character.spellSlots.map((count, index) =>
      index === slot - 1
        ? { ...count, used: Math.max(0, count.used + delta) }
        : count,
    ),
  };
}

// An extra slot is spent before a normal one, as a long rest would take it away unused.
export function expendSlot(
  character: Character,
  slot: SlotRef,
): PlayResult<"noSlotLeft"> {
  if (!hasSlotLeft(character, slot)) {
    return { ok: false, reason: "noSlotLeft" };
  }
  if (slot !== "pact" && extraSlotsAt(character.extraSlots, slot) > 0) {
    return {
      ok: true,
      character: {
        ...character,
        extraSlots: character.extraSlots.map((extra, index) =>
          index === slot - 1 ? extra - 1 : extra,
        ),
      },
    };
  }
  return { ok: true, character: withSlotUsed(character, slot, 1) };
}

export function regainSlot(character: Character, slot: SlotRef): Character {
  return withSlotUsed(character, slot, -1);
}

export function endConcentration(character: Character): Character {
  return { ...character, concentration: null };
}

export type SlotSpent = Exclude<SlotChoice, { kind: "none" }>;

export function slotRefOf(slot: SlotSpent): SlotRef {
  return slot.kind === "pact" ? "pact" : slot.level;
}

// Slots of this level or higher left now, lowest first, then the pact slot.
export function slotsFrom(character: Character, level: number): SlotSpent[] {
  const slots: SlotSpent[] = [];
  for (let slot = level; slot <= SPELL_LEVELS; slot += 1) {
    if (hasSlotLeft(character, slot)) {
      slots.push({ kind: "slot", level: slot });
    }
  }
  if (character.pactSlots.level >= level && hasSlotLeft(character, "pact")) {
    slots.push({ kind: "pact" });
  }
  return slots;
}

// Slots that can cast a spell of this level now; casting without a slot is always possible (cantrips, rituals, or a
// spell cast some other way).
export function slotChoices(character: Character, level: number): SlotChoice[] {
  return level === 0 ? [{ kind: "none" }] : [...slotsFrom(character, level), { kind: "none" }];
}

function spendSlot(
  character: Character,
  spell: Spell,
  slot: SlotChoice,
):
  | { ok: true; character: Character; castLevel: number }
  | { ok: false; reason: CastRefusal } {
  if (slot.kind === "none") {
    return { ok: true, character, castLevel: spell.level };
  }
  if (spell.level === 0) {
    return { ok: false, reason: "cantripUsesNoSlot" };
  }
  const ref = slotRefOf(slot);
  const castLevel =
    slot.kind === "pact" ? character.pactSlots.level : slot.level;
  if (castLevel < spell.level) {
    return { ok: false, reason: "slotTooLow" };
  }
  const expended = expendSlot(character, ref);
  return expended.ok
    ? { ok: true, character: expended.character, castLevel }
    : expended;
}

// SRD 5.1, Combat, Temporary Hit Points: they don't add together. The higher is kept, where the SRD lets the player
// choose.
export function gainTemporary(current: number, amount: number): TemporaryGain {
  return amount > current
    ? { kind: "gained", amount, temporary: amount }
    : { kind: "kept", amount, temporary: current };
}

export function withTemporary(
  character: Character,
  amount: number,
): { character: Character; gain: TemporaryGain } {
  const gain = gainTemporary(character.hitPoints.temporary, amount);
  return {
    character: {
      ...character,
      hitPoints: { ...character.hitPoints, temporary: gain.temporary },
    },
    gain,
  };
}

// A new concentration spell ends the one before (SRD 5.1 page 102). Prepared is not checked.
export function castSpell(
  character: Character,
  { spell, slot, resource, temporary }: CastInput,
): CastResult {
  const spent = spendSlot(character, spell, slot);
  if (!spent.ok) {
    return spent;
  }
  let result = spent.character;
  if (resource !== null) {
    const used = spendResource(result, resource.id, resource.amount);
    if (!used.ok) {
      return { ok: false, reason: "notEnoughResource" };
    }
    result = used.character;
  }
  let gain: TemporaryGain | null = null;
  if (temporary !== null) {
    const gained = withTemporary(result, temporary);
    result = gained.character;
    gain = gained.gain;
  }
  if (!spell.concentration) {
    return {
      ok: true,
      character: result,
      castLevel: spent.castLevel,
      endedConcentration: null,
      temporary: gain,
    };
  }
  return {
    ok: true,
    character: { ...result, concentration: spell.name },
    castLevel: spent.castLevel,
    endedConcentration:
      character.concentration === spell.name ? null : character.concentration,
    temporary: gain,
  };
}
