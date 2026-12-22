import { describe, expect, it } from 'vitest';
import { i18n } from '@/i18n/i18n';
import type { SlotGrowth, SpellLineAt, SpellLineContext, SpellLineData } from '@/rules/spellLine';
import { casterTemporary } from '@/rules/spellRolls';
import { castLevelOf, castLineAt, castLineParts, rowLineParts, spellLineParts, spellLinePieces, type SpellLineSource } from './spellLineText';

const t = i18n.t;

const line = (overrides: Partial<SpellLineAt>): SpellLineAt => ({
  attack: null,
  count: null,
  hitDamage: [],
  insteadDamage: [],
  anotherDamage: [],
  save: null,
  saveDamage: [],
  bonusToOne: 0,
  conditions: [],
  heal: null,
  ignoresResistance: null,
  ...overrides,
});

const text = (shown: SpellLineAt, growth: readonly SlotGrowth[] = []) => spellLineParts(shown, t, { growth }).join(' · ');

describe('spellLineParts', () => {
  it('reads a spell attack with its beams, the damage marked each', () => {
    const blast = line({ attack: { kind: 'spell', toHit: 7 }, count: { noun: 'beam', amount: 2 }, hitDamage: [{ dice: '1d10', modifier: 4, type: 'force' }] });
    expect(text(blast)).toBe('+7 to hit · 2 beams · 1d10 + 4 force each');
  });

  it('reads a save with its damage, half on a success, growth and ignored resistance', () => {
    const fireball = line({
      save: { dc: 15, ability: 'dex', half: true },
      saveDamage: [{ dice: '8d6', modifier: 0, type: 'fire' }],
      ignoresResistance: { kind: 'all' },
    });
    expect(text(fireball, [{ kind: 'damage', dice: '1d6', flat: 0, type: null, every: 1 }])).toBe(
      'DC 15 Dex · 8d6 fire · half on save · +1d6 per slot level · ignores resistance',
    );
    expect(text(fireball)).toBe('DC 15 Dex · 8d6 fire · half on save · ignores resistance');
  });

  it('names the type of a growing roll and of the resistance ignored when the spell has two', () => {
    const storm = line({
      save: { dc: 15, ability: 'dex', half: true },
      saveDamage: [
        { dice: '2d8', modifier: 0, type: 'bludgeoning' },
        { dice: '4d6', modifier: 0, type: 'cold' },
      ],
      ignoresResistance: { kind: 'some', types: ['cold'] },
    });
    expect(text(storm, [{ kind: 'damage', dice: '1d8', flat: 0, type: 'bludgeoning', every: 1 }])).toBe(
      'DC 15 Dex · 2d8 bludgeoning + 4d6 cold · half on save · +1d8 bludgeoning per slot level · ignores cold resistance',
    );
  });

  it('reads a save that causes a condition', () => {
    expect(text(line({ save: { dc: 13, ability: 'wis', half: false }, conditions: ['paralyzed'] }))).toBe('DC 13 Wis · paralysed');
    expect(text(line({ conditions: ['blinded', 'deafened'] }))).toBe('blinded, deafened');
  });

  it('reads damage on a weapon hit as added to it, two rolls with one sign', () => {
    const smite = line({ attack: { kind: 'weapon' }, hitDamage: [{ dice: '1d6', modifier: 0, type: 'psychic' }], save: { dc: 13, ability: 'wis', half: false }, conditions: ['frightened'] });
    expect(text(smite)).toBe('On a weapon hit · +1d6 psychic · DC 13 Wis · frightened');
    const twoRolls = line({ attack: { kind: 'weapon' }, hitDamage: [{ dice: '1d8', modifier: 0, type: 'fire' }, { dice: '1d8', modifier: 4, type: 'fire' }] });
    expect(text(twoRolls)).toBe('On a weapon hit · +1d8 fire + 1d8 + 4 fire');
  });

  it("reads damage in place of the weapon's without a sign, and damage to a second creature after the hit's", () => {
    const arrow = line({ attack: { kind: 'weapon' }, insteadDamage: [{ dice: '4d8', modifier: 0, type: 'lightning' }] });
    expect(text(arrow)).toBe('On a weapon hit · 4d8 lightning instead of weapon damage');
    const blade = line({ attack: { kind: 'weapon' }, hitDamage: [{ dice: '1d8', modifier: 0, type: 'fire' }], anotherDamage: [{ dice: '1d8', modifier: 4, type: 'fire' }] });
    expect(text(blade)).toBe('On a weapon hit · +1d8 fire · 1d8 + 4 fire to a second creature');
  });

  it('keeps a one-roll bonus apart from the darts, and counts the darts a slot adds', () => {
    const missile = line({ count: { noun: 'dart', amount: 3 }, hitDamage: [{ dice: '1d4', modifier: 1, type: 'force' }], bonusToOne: 4 });
    expect(text(missile, [{ kind: 'count', noun: 'dart', amount: 1, every: 1 }])).toBe('3 darts · 1d4 + 1 force each · +4 to one dart · +1 dart per slot level');
  });

  it('reads a step every two slot levels', () => {
    const weapon = line({ attack: { kind: 'spell', toHit: 5 }, hitDamage: [{ dice: '1d8', modifier: 3, type: 'force' }] });
    expect(text(weapon, [{ kind: 'damage', dice: '1d8', flat: 0, type: null, every: 2 }])).toBe('+5 to hit · 1d8 + 3 force · +1d8 per two slot levels');
  });

  it('reads each kind of healing', () => {
    expect(text(line({ heal: { kind: 'hitPoints', dice: '1d8', modifier: 3 } }), [{ kind: 'heal', dice: '1d8', flat: 0, every: 1 }])).toBe(
      '1d8 + 3 hit points · +1d8 per slot level',
    );
    expect(text(line({ heal: { kind: 'temporary', dice: '1d4', modifier: 4 } }), [{ kind: 'heal', dice: null, flat: 5, every: 1 }])).toBe(
      '1d4 + 4 temporary hit points · +5 per slot level',
    );
    expect(text(line({ heal: { kind: 'maximum', dice: null, modifier: 5 } }))).toBe('+5 hit point maximum');
    expect(text(line({ heal: { kind: 'hitPoints', dice: null, modifier: 70 } }))).toBe('70 hit points');
  });
});

describe('spellLinePieces', () => {
  it('tags each part with its kind, the damage with its rolls and the conditions with their names', () => {
    const smite = line({ attack: { kind: 'weapon' }, hitDamage: [{ dice: '1d6', modifier: 0, type: 'psychic' }], save: { dc: 13, ability: 'wis', half: false }, conditions: ['frightened'] });
    expect(spellLinePieces(smite, t, { growth: [] })).toEqual([
      { kind: 'attack', text: 'On a weapon hit' },
      { kind: 'damage', text: '+1d6 psychic', parts: [{ dice: '1d6', modifier: 0, type: 'psychic' }] },
      { kind: 'save', text: 'DC 13 Wis' },
      { kind: 'conditions', text: 'frightened', conditions: ['frightened'] },
    ]);
  });

  it('leaves out the to-hit and the DC without numbers', () => {
    const shown = line({ attack: { kind: 'spell', toHit: 0 }, save: { dc: 0, ability: 'con', half: false } });
    expect(spellLinePieces(shown, t, { growth: [], numbers: false }).map((piece) => piece.text)).toEqual(['Attack', 'CON save']);
  });
});

const BY_SLOT = <T>(first: number, value: (level: number) => T): Record<number, T> =>
  Object.fromEntries(Array.from({ length: 10 - first }, (_, index) => [first + index, value(first + index)]));

const HELLISH_REBUKE: SpellLineData = {
  level: 1,
  save: { ability: 'dex', success: 'half' },
  damage: { rolls: [{ type: 'fire', atSlotLevel: BY_SLOT(1, (level) => `${String(level + 1)}d10`) }] },
};
const FIRE_BOLT: SpellLineData = { level: 0, attack: 'ranged', damage: { rolls: [{ type: 'fire', atCharacterLevel: { 1: '1d10', 5: '2d10', 11: '3d10', 17: '4d10' } }] } };
const CURE_WOUNDS: SpellLineData = { level: 1, heal: { kind: 'hitPoints', atSlotLevel: BY_SLOT(1, (level) => `${String(level)}d8`), plusModifier: true } };

const source = (
  data: SpellLineData,
  context: Partial<SpellLineContext> = {},
  freeCastLevels: ReadonlyMap<string, number> = new Map(),
  fixedLevel: number | null = null,
  range = '60 feet',
): SpellLineSource => ({
  data,
  context: { attack: 7, dc: 15, modifier: 4, characterLevel: 5, bonus: { each: 0, once: 0 }, adeptTypes: [], baseLevel: data.level, higherSlots: true, healBonus: { flat: 0, perLevel: 0 }, maxHealDice: false, ...context },
  freeCastLevels,
  fixedLevel,
  range,
});

describe('rowLineParts', () => {
  it('reads the line at the base level, with the growth only when a higher slot can cast it', () => {
    expect(rowLineParts(source(HELLISH_REBUKE), t).join(' · ')).toBe('DC 15 Dex · 2d10 fire · half on save · +1d10 per slot level');
    expect(rowLineParts(source(HELLISH_REBUKE, { baseLevel: 3 }), t).join(' · ')).toBe('DC 15 Dex · 4d10 fire · half on save · +1d10 per slot level');
    expect(rowLineParts(source(HELLISH_REBUKE, { baseLevel: 2, higherSlots: false }), t).join(' · ')).toBe('DC 15 Dex · 3d10 fire · half on save');
  });

  it('reads a weapon-rider cantrip before its first roll as the weapon hit alone', () => {
    const thunderTap: SpellLineData = { level: 0, attack: 'weapon', damage: { rolls: [{ type: 'thunder', atCharacterLevel: { 5: '1d6', 11: '2d6', 17: '3d6' } }] } };
    expect(rowLineParts(source(thunderTap, { characterLevel: 4, bonus: { each: 2, once: 3 } }), t)).toEqual(['On a weapon hit']);
    expect(rowLineParts(source(thunderTap, { characterLevel: 5 }), t)).toEqual(['On a weapon hit', '+1d6 thunder']);
  });

  it('reads damage to a second creature apart from the rider', () => {
    const frostEdge: SpellLineData = {
      level: 0,
      attack: 'weapon',
      damage: {
        rolls: [
          { type: 'cold', atCharacterLevel: { 5: '1d6', 11: '2d6', 17: '3d6' } },
          { type: 'cold', atCharacterLevel: { 1: '0', 5: '1d6', 11: '2d6', 17: '3d6' }, plusModifier: true, another: true },
        ],
      },
    };
    expect(rowLineParts(source(frostEdge, { characterLevel: 1 }), t).join(' · ')).toBe('On a weapon hit · 4 cold to a second creature');
    expect(rowLineParts(source(frostEdge, { characterLevel: 5 }), t).join(' · ')).toBe('On a weapon hit · +1d6 cold · 1d6 + 4 cold to a second creature');
  });

  it("reads a roll in place of the weapon's damage without a sign, and the growth of both rolls once", () => {
    const arcShot: SpellLineData = {
      level: 2,
      attack: 'weapon',
      save: { ability: 'con', success: 'half' },
      damage: {
        rolls: [
          { type: 'lightning', atSlotLevel: BY_SLOT(2, (level) => `${String(level + 1)}d6`), instead: true },
          { type: 'lightning', atSlotLevel: BY_SLOT(2, (level) => `${String(level - 1)}d6`), save: true },
        ],
      },
    };
    expect(rowLineParts(source(arcShot, { higherSlots: false }), t).join(' · ')).toBe(
      'On a weapon hit · 3d6 lightning instead of weapon damage · DC 15 Con · 1d6 lightning · half on save',
    );
    expect(rowLineParts(source(arcShot, { higherSlots: true }), t).join(' · ')).toBe(
      'On a weapon hit · 3d6 lightning instead of weapon damage · DC 15 Con · 1d6 lightning · half on save · +1d6 lightning per slot level',
    );
  });

  it('reads Disciple of Life and Supreme Healing in the line and its growth (SRD 5.1, Life Domain)', () => {
    const disciple = { modifier: 3, healBonus: { flat: 2, perLevel: 1 } };
    expect(rowLineParts(source(CURE_WOUNDS, disciple), t).join(' · ')).toBe('1d8 + 6 hit points · +1d8 + 1 per slot level');
    expect(rowLineParts(source(CURE_WOUNDS, { ...disciple, maxHealDice: true }), t).join(' · ')).toBe('14 hit points · +9 per slot level');
  });

  it('is empty without a source or for a spell whose data gives nothing', () => {
    expect(rowLineParts(null, t)).toEqual([]);
    expect(rowLineParts(source({ level: 1 }), t)).toEqual([]);
  });
});

describe('castLevelOf', () => {
  it('casts at the slot, the pact slot, or without a slot at its own level or the free cast level', () => {
    expect(castLevelOf(1, { kind: 'slot', level: 3 }, 0, null)).toBe(3);
    expect(castLevelOf(1, { kind: 'pact' }, 5, null)).toBe(5);
    expect(castLevelOf(1, { kind: 'none' }, 5, null)).toBe(1);
    expect(castLevelOf(1, { kind: 'none' }, 5, 2)).toBe(2);
    expect(castLevelOf(1, { kind: 'slot', level: 4 }, 0, 2)).toBe(4);
  });
});

describe('castLineParts', () => {
  const rebuke = source(HELLISH_REBUKE, { baseLevel: 2, higherSlots: true }, new Map([['infernal-legacy', 2]]));
  const castText = (slot: Parameters<typeof castLevelOf>[1], resourceId: string | null = null, pactLevel = 3) =>
    castLineParts(rebuke, { slot, resourceId }, pactLevel, t).join(' · ');

  it('reads the line at the chosen slot without growth', () => {
    expect(castText({ kind: 'slot', level: 1 })).toBe('DC 15 DEX · 2d10 fire · half on save');
    expect(castText({ kind: 'slot', level: 4 })).toBe('DC 15 DEX · 5d10 fire · half on save');
    expect(castText({ kind: 'slot', level: 9 })).toBe('DC 15 DEX · 10d10 fire · half on save');
  });

  it('reads a pact slot at the pact slot level', () => {
    expect(castText({ kind: 'pact' })).toBe('DC 15 DEX · 4d10 fire · half on save');
    expect(castText({ kind: 'pact' }, null, 5)).toBe('DC 15 DEX · 6d10 fire · half on save');
  });

  it('reads No slot at the level a grant fixes (a spell made to cast at 3rd at will)', () => {
    const fixed = source(HELLISH_REBUKE, { baseLevel: 3, higherSlots: false }, new Map(), 3);
    expect(castLineParts(fixed, { slot: { kind: 'none' }, resourceId: null }, 5, t).join(' · ')).toBe('DC 15 DEX · 4d10 fire · half on save');
  });

  it('reads No slot at the spell level, or at the free cast level while its resource is chosen', () => {
    expect(castText({ kind: 'none' })).toBe('DC 15 DEX · 2d10 fire · half on save');
    expect(castText({ kind: 'none' }, 'infernal-legacy')).toBe('DC 15 DEX · 3d10 fire · half on save');
    expect(castText({ kind: 'none' }, 'channel-divinity')).toBe('DC 15 DEX · 2d10 fire · half on save');
    expect(castText({ kind: 'slot', level: 3 }, 'infernal-legacy')).toBe('DC 15 DEX · 4d10 fire · half on save');
  });

  it('reads a cantrip at the character level', () => {
    expect(castLineParts(source(FIRE_BOLT, { characterLevel: 11 }), { slot: { kind: 'none' }, resourceId: null }, 0, t).join(' · ')).toBe('+7 to hit · 3d10 fire');
  });

  it('reads Disciple of Life at the chosen slot, and Supreme Healing as a flat number (SRD 5.1, Life Domain)', () => {
    const disciple = source(CURE_WOUNDS, { modifier: 3, healBonus: { flat: 2, perLevel: 1 } });
    const cast = (from: SpellLineSource, level: number) => castLineParts(from, { slot: { kind: 'slot', level }, resourceId: null }, 0, t).join(' · ');
    expect(cast(disciple, 1)).toBe('1d8 + 6 hit points');
    expect(cast(disciple, 2)).toBe('2d8 + 7 hit points');
    const supreme = { ...disciple, context: { ...disciple.context, maxHealDice: true } };
    expect(cast(supreme, 1)).toBe('14 hit points');
    expect(cast(supreme, 2)).toBe('23 hit points');
  });

  it('is empty for a spell whose data gives nothing', () => {
    expect(castLineParts(source({ level: 2 }), { slot: { kind: 'slot', level: 3 }, resourceId: null }, 0, t)).toEqual([]);
  });
});

describe('castLineAt for the flat temporary hit points a spell gives its caster', () => {
  const WARD: SpellLineData = { level: 1, heal: { kind: 'temporary', atSlotLevel: BY_SLOT(1, (level) => String(level * 5 - 1)) } };
  const added = (from: SpellLineSource, slot: Parameters<typeof castLevelOf>[1], resourceId: string | null = null) => {
    const temporary = casterTemporary(from.range, castLineAt(from, { slot, resourceId }, 5).heal);
    return temporary?.kind === 'flat' ? temporary.amount : undefined;
  };

  it('reads the amount at the slot cast with, and at the pact slot level', () => {
    const ward = source(WARD, {}, new Map(), null, 'Self');
    expect(added(ward, { kind: 'slot', level: 1 })).toBe(4);
    expect(added(ward, { kind: 'slot', level: 3 })).toBe(14);
    expect(added(ward, { kind: 'pact' })).toBe(24);
  });

  it('reads a free cast at the level it is fixed at', () => {
    expect(added(source(WARD, {}, new Map([['free-cast', 2]]), null, 'Self'), { kind: 'none' }, 'free-cast')).toBe(9);
    expect(added(source(WARD, {}, new Map(), 3, 'Self'), { kind: 'none' })).toBe(14);
  });

  it('gives the caster nothing from a spell whose range is not Self', () => {
    expect(added(source(WARD, {}, new Map(), null, 'Touch'), { kind: 'slot', level: 1 })).toBeUndefined();
  });
});
