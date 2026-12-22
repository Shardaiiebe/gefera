import { describe, expect, it } from "vitest";
import { newCharacter, type Character } from "@/domain/character";
import { parseName } from "@/domain/name";
import { emptyPlayFields, type Resource, type Spell } from "@/domain/play";
import {
  castSpell,
  endConcentration,
  expendSlot,
  gainTemporary,
  regainSlot,
  slotChoices,
  slotsFrom,
  withTemporary,
} from "./spellcasting";

const parsed = parseName("Veylan");
if (!parsed.ok) {
  throw new Error("Invalid test name");
}

function spell(name: string, level: number, concentration = false): Spell {
  return {
    id: name,
    name,
    level,
    prepared: true,
    alwaysPrepared: false,
    concentration,
    ritual: false,
    notes: "",
    libraryRef: null,
    source: null,
    countsFor: null,
  };
}

const bless = spell("Bless", 1, true);
const cure = spell("Cure wounds", 1);
const guidance = spell("Guidance", 0, true);
const fireball = spell("Fireball", 3);

const points: Resource = {
  id: "points",
  name: "Sorcery points",
  max: 5,
  used: 3,
  pool: true,
  source: null,
  recovery: { on: "longRest", amount: { kind: "all" }, onShortRest: null },
};

const slots = emptyPlayFields().spellSlots.map((slot, index) => {
  if (index === 0) {
    return { max: 4, used: 1 };
  }
  return index === 1
    ? { max: 3, used: 3 }
    : index === 2
      ? { max: 2, used: 0 }
      : slot;
});

const caster: Character = {
  ...newCharacter({ id: "c1", campaignId: "k1", name: parsed.name, now: 1 }),
  spells: [bless, cure, guidance, fireball],
  spellSlots: slots,
  pactSlots: { count: 2, level: 2, used: 1 },
  resources: [points],
};

describe("castSpell", () => {
  it("spends a slot of the spell level", () => {
    const result = castSpell(caster, {
      spell: cure,
      slot: { kind: "slot", level: 1 },
      resource: null,
      temporary: null,
    });

    expect(result).toEqual({
      ok: true,
      character: {
        ...caster,
        spellSlots: slots.map((slot, index) =>
          index === 0 ? { max: 4, used: 2 } : slot,
        ),
      },
      castLevel: 1,
      endedConcentration: null,
      temporary: null,
    });
  });

  it("upcasts with a higher slot", () => {
    const result = castSpell(caster, {
      spell: cure,
      slot: { kind: "slot", level: 3 },
      resource: null,
      temporary: null,
    });

    expect(result.ok && result.castLevel).toBe(3);
    expect(result.ok && result.character.spellSlots[2]).toEqual({
      max: 2,
      used: 1,
    });
    expect(result.ok && result.character.spellSlots[0]).toEqual({
      max: 4,
      used: 1,
    });
  });

  it("casts with a pact slot at the pact level", () => {
    const result = castSpell(caster, {
      spell: cure,
      slot: { kind: "pact" },
      resource: null,
      temporary: null,
    });

    expect(result.ok && result.castLevel).toBe(2);
    expect(result.ok && result.character.pactSlots).toEqual({
      count: 2,
      level: 2,
      used: 2,
    });
  });

  it("casts a cantrip or a ritual without a slot", () => {
    const cantrip = castSpell(caster, {
      spell: guidance,
      slot: { kind: "none" },
      resource: null,
      temporary: null,
    });
    const ritual = castSpell(caster, {
      spell: cure,
      slot: { kind: "none" },
      resource: null,
      temporary: null,
    });

    expect(cantrip.ok && cantrip.castLevel).toBe(0);
    expect(ritual.ok && ritual.castLevel).toBe(1);
    expect(ritual.ok && ritual.character.spellSlots).toEqual(slots);
  });

  it("does not check whether the spell is prepared", () => {
    const unprepared = { ...cure, prepared: false };

    expect(
      castSpell(caster, {
        spell: unprepared,
        slot: { kind: "slot", level: 1 },
        resource: null,
        temporary: null,
      }).ok,
    ).toBe(true);
  });

  it.each<[string, Spell, Parameters<typeof castSpell>[1]["slot"], string]>([
    [
      "a cantrip with a slot",
      guidance,
      { kind: "slot", level: 1 },
      "cantripUsesNoSlot",
    ],
    [
      "a cantrip with a pact slot",
      guidance,
      { kind: "pact" },
      "cantripUsesNoSlot",
    ],
    [
      "a slot below the spell level",
      fireball,
      { kind: "slot", level: 1 },
      "slotTooLow",
    ],
    [
      "a pact slot below the spell level",
      fireball,
      { kind: "pact" },
      "slotTooLow",
    ],
    [
      "a level without slots left",
      cure,
      { kind: "slot", level: 2 },
      "noSlotLeft",
    ],
    ["a level without slots", cure, { kind: "slot", level: 4 }, "noSlotLeft"],
  ])("refuses %s", (_label, chosen, slot, reason) => {
    expect(castSpell(caster, { spell: chosen, slot, resource: null, temporary: null })).toEqual({
      ok: false,
      reason,
    });
  });

  it("refuses when the pact slots are spent", () => {
    const spent = { ...caster, pactSlots: { count: 2, level: 2, used: 2 } };

    expect(
      castSpell(spent, { spell: cure, slot: { kind: "pact" }, resource: null, temporary: null }),
    ).toEqual({
      ok: false,
      reason: "noSlotLeft",
    });
  });

  it("can spend a resource as well", () => {
    const result = castSpell(caster, {
      spell: cure,
      slot: { kind: "none" },
      resource: { id: "points", amount: 2 },
      temporary: null,
    });

    expect(result.ok && result.character.resources[0]?.used).toBe(5);
    expect(
      castSpell(caster, {
        spell: cure,
        slot: { kind: "none" },
        resource: { id: "points", amount: 3 },
        temporary: null,
      }),
    ).toEqual({
      ok: false,
      reason: "notEnoughResource",
    });
  });

  it("starts concentration, and a new concentration spell ends the one before", () => {
    const first = castSpell(caster, {
      spell: bless,
      slot: { kind: "slot", level: 1 },
      resource: null,
      temporary: null,
    });
    if (!first.ok) {
      throw new Error("Bless should be cast.");
    }
    const second = castSpell(first.character, {
      spell: guidance,
      slot: { kind: "none" },
      resource: null,
      temporary: null,
    });

    expect(first.character.concentration).toBe("Bless");
    expect(first.endedConcentration).toBeNull();
    expect(second.ok && second.character.concentration).toBe("Guidance");
    expect(second.ok && second.endedConcentration).toBe("Bless");
  });

  it("does not end concentration when the same spell is cast again", () => {
    const concentrating = { ...caster, concentration: "Bless" };
    const result = castSpell(concentrating, {
      spell: bless,
      slot: { kind: "slot", level: 1 },
      resource: null,
      temporary: null,
    });

    expect(result.ok && result.character.concentration).toBe("Bless");
    expect(result.ok && result.endedConcentration).toBeNull();
  });

  it("keeps concentration for a spell without it", () => {
    const concentrating = { ...caster, concentration: "Bless" };
    const result = castSpell(concentrating, {
      spell: cure,
      slot: { kind: "slot", level: 1 },
      resource: null,
      temporary: null,
    });

    expect(result.ok && result.character.concentration).toBe("Bless");
    expect(result.ok && result.endedConcentration).toBeNull();
  });
});

describe("slotChoices", () => {
  it("lists the slots with one left at or above the level, the pact slot, and no slot", () => {
    expect(slotChoices(caster, 1)).toEqual([
      { kind: "slot", level: 1 },
      { kind: "slot", level: 3 },
      { kind: "pact" },
      { kind: "none" },
    ]);
    expect(slotChoices(caster, 3)).toEqual([
      { kind: "slot", level: 3 },
      { kind: "none" },
    ]);
  });

  it("offers only no slot for a cantrip", () => {
    expect(slotChoices(caster, 0)).toEqual([{ kind: "none" }]);
  });
});

describe("slotsFrom", () => {
  it("lists the slots left at or above the level and the pact slot, without no slot", () => {
    expect(slotsFrom(caster, 1)).toEqual([{ kind: "slot", level: 1 }, { kind: "slot", level: 3 }, { kind: "pact" }]);
    expect(slotsFrom(caster, 3)).toEqual([{ kind: "slot", level: 3 }]);
    expect(slotsFrom({ ...caster, spellSlots: emptyPlayFields().spellSlots, pactSlots: { count: 1, level: 1, used: 1 } }, 1)).toEqual([]);
  });
});

describe("expendSlot and regainSlot", () => {
  it("spend and give back a slot by hand", () => {
    const spent = expendSlot(caster, 3);
    if (!spent.ok) {
      throw new Error("A third-level slot is left.");
    }

    expect(spent.character.spellSlots[2]).toEqual({ max: 2, used: 1 });
    expect(regainSlot(spent.character, 3).spellSlots[2]).toEqual({
      max: 2,
      used: 0,
    });
  });

  it("refuse a level without slots left and give back no more than were used", () => {
    expect(expendSlot(caster, 2)).toEqual({ ok: false, reason: "noSlotLeft" });
    expect(regainSlot(caster, 3).spellSlots[2]).toEqual({ max: 2, used: 0 });
  });

  it("work on the pact slots", () => {
    const spent = expendSlot(caster, "pact");

    expect(spent.ok && spent.character.pactSlots.used).toBe(2);
    expect(spent.ok && expendSlot(spent.character, "pact")).toEqual({
      ok: false,
      reason: "noSlotLeft",
    });
    expect(regainSlot(caster, "pact").pactSlots.used).toBe(0);
  });

  it("spend an extra slot first, also on a level that is used up or has no maximum", () => {
    const extra = { ...caster, extraSlots: [0, 1, 0, 1, 0, 0, 0, 0, 0] };
    const second = expendSlot(extra, 2);
    const fourth = expendSlot(extra, 4);

    expect(second.ok && [second.character.spellSlots[1], second.character.extraSlots[1]]).toEqual([{ max: 3, used: 3 }, 0]);
    expect(fourth.ok && fourth.character.extraSlots[3]).toBe(0);
    expect(fourth.ok && expendSlot(fourth.character, 4)).toEqual({ ok: false, reason: "noSlotLeft" });
    const first = expendSlot({ ...caster, extraSlots: [1, 0, 0, 0, 0, 0, 0, 0, 0] }, 1);
    expect(first.ok && [first.character.spellSlots[0], first.character.extraSlots[0]]).toEqual([{ max: 4, used: 1 }, 0]);
  });
});

describe("casting with extra slots", () => {
  it("offers and spends an extra slot like a normal one", () => {
    const extra = { ...caster, extraSlots: [0, 1, 0, 0, 1, 0, 0, 0, 0] };
    expect(slotChoices(extra, 2)).toEqual([
      { kind: "slot", level: 2 },
      { kind: "slot", level: 3 },
      { kind: "slot", level: 5 },
      { kind: "pact" },
      { kind: "none" },
    ]);
    const result = castSpell(extra, { spell: fireball, slot: { kind: "slot", level: 5 }, resource: null, temporary: null });

    expect(result.ok && [result.castLevel, result.character.extraSlots[4], result.character.spellSlots[4]]).toEqual([
      5,
      0,
      { max: 0, used: 0 },
    ]);
  });
});

describe("endConcentration", () => {
  it("ends concentration", () => {
    expect(
      endConcentration({ ...caster, concentration: "Bless" }).concentration,
    ).toBeNull();
  });
});

describe("casting a spell that gives its caster a flat number of temporary hit points", () => {
  const ward = spell("Bone Ward", 1);
  const armoured = (temporary: number): Character => ({
    ...caster,
    hitPoints: { ...caster.hitPoints, temporary },
  });
  const cast = (character: Character, amount: number, chosen = ward) =>
    castSpell(character, {
      spell: chosen,
      slot: { kind: "slot", level: 1 },
      resource: null,
      temporary: amount,
    });

  it("takes a higher amount", () => {
    const result = cast(armoured(3), 7);

    expect(result.ok && result.character.hitPoints).toEqual({
      ...caster.hitPoints,
      temporary: 7,
    });
    expect(result.ok && result.temporary).toEqual({
      kind: "gained",
      amount: 7,
      temporary: 7,
    });
    expect(result.ok && result.character.spellSlots[0]).toEqual({
      max: 4,
      used: 2,
    });
  });

  it("keeps the temporary hit points it has when the amount is lower or equal", () => {
    const lower = cast(armoured(9), 6);
    const equal = cast(armoured(9), 9);

    expect(lower.ok && lower.character.hitPoints.temporary).toBe(9);
    expect(lower.ok && lower.temporary).toEqual({
      kind: "kept",
      amount: 6,
      temporary: 9,
    });
    expect(equal.ok && equal.temporary).toEqual({
      kind: "kept",
      amount: 9,
      temporary: 9,
    });
  });

  it("gives them with a concentration spell as well", () => {
    const result = cast(armoured(0), 5, spell("Long Ward", 1, true));

    expect(result.ok && result.character.hitPoints.temporary).toBe(5);
    expect(result.ok && result.character.concentration).toBe("Long Ward");
  });

  it("leaves hit points alone without an amount, as for dice rolled after the cast", () => {
    const result = castSpell(armoured(4), {
      spell: spell("False Life", 1),
      slot: { kind: "slot", level: 1 },
      resource: null,
      temporary: null,
    });

    expect(result.ok && result.character.hitPoints).toEqual(armoured(4).hitPoints);
    expect(result.ok && result.temporary).toBeNull();
  });

  it("gives nothing with a cast it refuses", () => {
    expect(
      castSpell(caster, {
        spell: ward,
        slot: { kind: "slot", level: 2 },
        resource: null,
        temporary: 7,
      }),
    ).toEqual({ ok: false, reason: "noSlotLeft" });
  });
});

describe("gainTemporary", () => {
  it("keeps the higher amount, as temporary hit points do not add together", () => {
    expect(gainTemporary(0, 6)).toEqual({ kind: "gained", amount: 6, temporary: 6 });
    expect(gainTemporary(8, 6)).toEqual({ kind: "kept", amount: 6, temporary: 8 });
    expect(gainTemporary(6, 6)).toEqual({ kind: "kept", amount: 6, temporary: 6 });
  });
});

describe("withTemporary", () => {
  const armoured = (temporary: number): Character => ({
    ...caster,
    hitPoints: { ...caster.hitPoints, temporary },
  });

  it("gives the character a higher amount and nothing else", () => {
    expect(withTemporary(armoured(2), 8)).toEqual({
      character: armoured(8),
      gain: { kind: "gained", amount: 8, temporary: 8 },
    });
  });

  it("keeps what the character has when it is higher", () => {
    expect(withTemporary(armoured(10), 8)).toEqual({
      character: armoured(10),
      gain: { kind: "kept", amount: 8, temporary: 10 },
    });
  });
});
