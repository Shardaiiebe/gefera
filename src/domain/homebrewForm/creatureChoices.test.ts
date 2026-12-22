import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALIGNMENTS } from '../alignment';
import { DAMAGE_TYPES } from '../creature';
import { PACK_LIMITS, type CreatureEntry, type LibraryEntry } from '../pack';
import { parsePack } from '../packSchema';
import { homebrewItem, testCreature } from '../testPacks';
import {
  creatureAlignmentForm,
  creatureTraitOptions,
  damageTraitsForm,
  damageTypeForm,
  damageTypeText,
  matchingTraits,
  nonmagicalDamageLines,
  parseCreatureAlignment,
  parseDamageTraits,
  TICKED_DAMAGE_TYPES,
  type WeaponDamageForm,
  type WeaponDamagePick,
} from './creatureChoices';

function srdCreatures(): CreatureEntry[] {
  const result = parsePack(readFileSync('public/packs/srd-5.1.json', 'utf8'));
  if (!result.ok) {
    throw new Error(`The SRD pack is ${result.reason}.`);
  }
  return result.pack.entries.creatures;
}

describe('the creature alignment choice', () => {
  it('stores a grid choice as a stat block prints it', () => {
    expect(parseCreatureAlignment({ alignment: 'chaoticEvil', otherAlignment: '' })).toEqual({ ok: true, value: 'chaotic evil' });
    expect(parseCreatureAlignment({ alignment: 'neutral', otherAlignment: 'kept' })).toEqual({ ok: true, value: 'neutral' });
    expect(parseCreatureAlignment({ alignment: 'unaligned', otherAlignment: '' })).toEqual({ ok: true, value: 'unaligned' });
    expect(parseCreatureAlignment({ alignment: 'none', otherAlignment: 'kept' })).toEqual({ ok: true, value: null });
  });

  it('stores Other as typed, and needs its text', () => {
    expect(parseCreatureAlignment({ alignment: 'other', otherAlignment: ' any alignment ' })).toEqual({ ok: true, value: 'any alignment' });
    expect(parseCreatureAlignment({ alignment: 'other', otherAlignment: ' ' })).toEqual({ ok: false, issue: { kind: 'noText' } });
    expect(parseCreatureAlignment({ alignment: 'other', otherAlignment: 'a'.repeat(PACK_LIMITS.shortTextMaxLength + 1) })).toEqual({
      ok: false,
      issue: { kind: 'tooLong', max: PACK_LIMITS.shortTextMaxLength },
    });
  });

  it('reads a stored alignment back, a text it does not know as Other', () => {
    expect(creatureAlignmentForm(null)).toEqual({ alignment: 'none', otherAlignment: '' });
    expect(creatureAlignmentForm('chaotic evil')).toEqual({ alignment: 'chaoticEvil', otherAlignment: '' });
    expect(creatureAlignmentForm('Unaligned')).toEqual({ alignment: 'unaligned', otherAlignment: '' });
    expect(creatureAlignmentForm('any alignment')).toEqual({ alignment: 'other', otherAlignment: 'any alignment' });
  });

  it('reads back every grid choice it stores', () => {
    for (const alignment of ALIGNMENTS) {
      const stored = parseCreatureAlignment({ alignment, otherAlignment: '' });
      expect(stored.ok && creatureAlignmentForm(stored.value)).toEqual({ alignment, otherAlignment: '' });
    }
  });
});

describe('the damage traits form', () => {
  const weapons = (bludgeoning: WeaponDamagePick, piercing: WeaponDamagePick, slashing: WeaponDamagePick): WeaponDamageForm => ({
    bludgeoning,
    piercing,
    slashing,
  });
  const NONMAGICAL = 'bludgeoning, piercing, and slashing from nonmagical attacks';
  const SILVERED = "bludgeoning, piercing, and slashing from nonmagical attacks that aren't silvered";

  it('joins one, two or three weapon types as the books do, for each nonmagical choice', () => {
    expect(nonmagicalDamageLines(weapons('nonmagical', 'nonmagical', 'nonmagical'))).toEqual([NONMAGICAL]);
    expect(nonmagicalDamageLines(weapons('silvered', 'silvered', 'silvered'))).toEqual([SILVERED]);
    expect(nonmagicalDamageLines(weapons('adamantine', 'adamantine', 'adamantine'))).toEqual([
      "bludgeoning, piercing, and slashing from nonmagical attacks that aren't adamantine",
    ]);
    expect(nonmagicalDamageLines(weapons('none', 'adamantine', 'adamantine'))).toEqual(["piercing and slashing from nonmagical attacks that aren't adamantine"]);
    expect(nonmagicalDamageLines(weapons('silvered', 'none', 'silvered'))).toEqual(["bludgeoning and slashing from nonmagical attacks that aren't silvered"]);
    expect(nonmagicalDamageLines(weapons('nonmagical', 'none', 'none'))).toEqual(['bludgeoning from nonmagical attacks']);
    expect(nonmagicalDamageLines(weapons('none', 'always', 'none'))).toEqual([]);
  });

  it('gives each nonmagical choice its own line, plain then silvered then adamantine', () => {
    expect(nonmagicalDamageLines(weapons('adamantine', 'silvered', 'nonmagical'))).toEqual([
      'slashing from nonmagical attacks',
      "piercing from nonmagical attacks that aren't silvered",
      "bludgeoning from nonmagical attacks that aren't adamantine",
    ]);
  });

  it('saves the ticked and Always types in their order, then the nonmagical lines, then the other lines', () => {
    const parsed = parseDamageTraits(
      { types: ['thunder', 'acid'], weapons: weapons('silvered', 'always', 'silvered'), other: 'damage from spells\n\n force of will ' },
      null,
    );

    expect(parsed).toEqual({
      ok: true,
      value: ['acid', 'piercing', 'thunder', "bludgeoning and slashing from nonmagical attacks that aren't silvered", 'damage from spells', 'force of will'],
    });
  });

  it('keeps a stored list in its order while it holds the same entries', () => {
    const stored = ['psychic', 'damage from spells', 'acid'];
    const form = damageTraitsForm(stored);

    expect(form).toEqual({ types: ['acid', 'psychic'], weapons: weapons('none', 'none', 'none'), other: 'damage from spells' });
    expect(parseDamageTraits(form, stored)).toEqual({ ok: true, value: stored });
    expect(parseDamageTraits({ ...form, types: ['acid', 'fire', 'psychic'] }, stored)).toEqual({
      ok: true,
      value: ['acid', 'fire', 'psychic', 'damage from spells'],
    });
  });

  it('reads a stored weapon type as Always and a nonmagical line as the choice of the types it names', () => {
    expect(damageTraitsForm(['slashing', 'fire'])).toEqual({ types: ['fire'], weapons: weapons('none', 'none', 'always'), other: '' });
    expect(damageTraitsForm([NONMAGICAL])).toEqual({ types: [], weapons: weapons('nonmagical', 'nonmagical', 'nonmagical'), other: '' });
    expect(damageTraitsForm([SILVERED]).weapons).toEqual(weapons('silvered', 'silvered', 'silvered'));
    expect(damageTraitsForm(["piercing and slashing from nonmagical attacks that aren't adamantine"]).weapons).toEqual(
      weapons('none', 'adamantine', 'adamantine'),
    );
    expect(damageTraitsForm(['bludgeoning from nonmagical attacks', "slashing from nonmagical attacks that aren't silvered"]).weapons).toEqual(
      weapons('nonmagical', 'none', 'silvered'),
    );
  });

  it('reads a line giving a weapon type a second choice, or any line it does not know, as an other line', () => {
    expect(damageTraitsForm([NONMAGICAL, 'slashing'])).toEqual({ types: [], weapons: weapons('none', 'none', 'always'), other: NONMAGICAL });
    expect(damageTraitsForm([SILVERED, 'piercing from nonmagical attacks'])).toEqual({
      types: [],
      weapons: weapons('silvered', 'silvered', 'silvered'),
      other: 'piercing from nonmagical attacks',
    });
    expect(damageTraitsForm(['slashing and piercing from nonmagical attacks', 'damage from spells'])).toEqual({
      types: [],
      weapons: weapons('none', 'none', 'none'),
      other: 'slashing and piercing from nonmagical attacks\ndamage from spells',
    });
  });

  it('saves every SRD list back unchanged', () => {
    for (const creature of srdCreatures()) {
      for (const stored of [creature.vulnerabilities, creature.resistances, creature.immunities]) {
        expect(parseDamageTraits(damageTraitsForm(stored), stored)).toStrictEqual({ ok: true, value: stored });
        expect(parseDamageTraits(damageTraitsForm(stored), null)).toStrictEqual({ ok: true, value: stored });
      }
    }
  });

  it('uses the nonmagical lines the SRD stores', () => {
    const stored = new Set(srdCreatures().flatMap((creature) => [...creature.vulnerabilities, ...creature.resistances, ...creature.immunities]));

    expect(stored.has(NONMAGICAL)).toBe(true);
    expect(stored.has(SILVERED)).toBe(true);
  });

  it('refuses an entry twice, too many entries and an other line that is too long', () => {
    const none = weapons('none', 'none', 'none');
    expect(parseDamageTraits({ types: ['fire'], weapons: none, other: 'fire' }, null)).toEqual({ ok: false, issue: { kind: 'duplicate' } });
    expect(parseDamageTraits({ types: [], weapons: weapons('none', 'none', 'always'), other: 'slashing' }, null)).toEqual({
      ok: false,
      issue: { kind: 'duplicate' },
    });
    expect(parseDamageTraits({ types: [], weapons: weapons('nonmagical', 'nonmagical', 'nonmagical'), other: NONMAGICAL }, null)).toEqual({
      ok: false,
      issue: { kind: 'duplicate' },
    });
    const all = weapons('always', 'always', 'always');
    const lines = Array.from({ length: PACK_LIMITS.creatureDamageTraitsMax - DAMAGE_TYPES.length + 1 }, (_, index) => `kind ${String(index)}`);
    expect(parseDamageTraits({ types: [...TICKED_DAMAGE_TYPES], weapons: all, other: lines.join('\n') }, null)).toEqual({
      ok: false,
      issue: { kind: 'tooMany', max: PACK_LIMITS.creatureDamageTraitsMax },
    });
    expect(parseDamageTraits({ types: [], weapons: none, other: 'a'.repeat(PACK_LIMITS.shortTextMaxLength + 1) }, null)).toEqual({
      ok: false,
      issue: { kind: 'tooLong', max: PACK_LIMITS.shortTextMaxLength },
    });
  });
});

describe('the damage type choice', () => {
  it('picks a known type and shows any other text as Other', () => {
    expect(damageTypeForm('piercing')).toEqual({ type: 'piercing', otherType: '' });
    expect(damageTypeForm('radiant or necrotic')).toEqual({ type: 'other', otherType: 'radiant or necrotic' });
    expect(damageTypeForm('Fire')).toEqual({ type: 'other', otherType: 'Fire' });
  });

  it('saves the picked type, or the Other text', () => {
    expect(damageTypeText({ type: 'cold', otherType: 'kept' })).toBe('cold');
    expect(damageTypeText({ type: 'other', otherType: ' radiant or necrotic ' })).toBe('radiant or necrotic');
    expect(damageTypeText({ type: 'other', otherType: ' ' })).toBe('');
  });

  it('reads back every SRD attack damage type', () => {
    for (const creature of srdCreatures()) {
      for (const part of creature.attacks.flatMap((attack) => attack.damage)) {
        expect(damageTypeText(damageTypeForm(part.type))).toBe(part.type);
      }
    }
  });
});

describe('the traits from library creatures', () => {
  const creature = (name: string, traits: { name: string; text: string }[]): LibraryEntry => {
    const entry = testCreature('pack', name.toLowerCase(), { name, traits });
    return { id: entry.id, packId: 'pack', type: 'creature', entry };
  };
  const entries = [
    creature('Wolf', [
      { name: 'Pack Tactics', text: 'Wolf text.' },
      { name: 'Keen Hearing and Smell', text: 'Wolf smell.' },
    ]),
    creature('Jackal', [{ name: 'Pack Tactics', text: 'Jackal text.' }]),
    creature('Ape', [{ name: 'Amphibious', text: 'Breathes water.' }]),
  ];

  it('names each trait once, sorted, with the first creature that has it', () => {
    expect(creatureTraitOptions(entries, [])).toEqual([
      { name: 'Amphibious', text: 'Breathes water.', creature: 'Ape' },
      { name: 'Keen Hearing and Smell', text: 'Wolf smell.', creature: 'Wolf' },
      { name: 'Pack Tactics', text: 'Wolf text.', creature: 'Wolf' },
    ]);
  });

  it('leaves out the traits the creature has already and entries that are not creatures', () => {
    expect(creatureTraitOptions([homebrewItem('lantern', 1, { name: 'Pack Tactics' }), ...entries], ['Pack Tactics']).map((option) => option.name)).toEqual(['Amphibious', 'Keen Hearing and Smell']);
  });

  it('searches the names', () => {
    const options = creatureTraitOptions(entries, []);
    expect(matchingTraits(options, ' pack ').map((option) => option.name)).toEqual(['Pack Tactics']);
    expect(matchingTraits(options, '')).toBe(options);
  });
});
