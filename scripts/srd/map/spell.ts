import { textFromBlocks } from '../../../src/domain/homebrewText.ts';
import type { Summons } from '@/domain/creature';
import type { SpellDamage, SpellDamageRoll, SpellEntry, SpellHeal } from '@/domain/pack';
import type { Ability } from '@/rules/abilities';
import type { Condition } from '@/rules/conditions';
import { entryBase } from '../common.ts';
import type { RawSpell, RawSpellDamage } from '../source.ts';
import { cleanText, toBlocks } from '../text.ts';
import { FIND_FAMILIAR_FORMS, FIND_STEED_FORMS } from './creature.ts';

// The companion a spell summons, keyed by spell slug, with the rules the spell gives its creature. SRD 5.1 page 143.
export const SPELL_SUMMONS: Readonly<Record<string, Summons>> = {
  // "the familiar has the statistics of the chosen form, though it is a celestial, fey, or fiend (your choice) instead
  // of a beast" and "A familiar can't attack".
  'find-familiar': {
    id: 'familiar',
    role: 'familiar',
    creatures: { slugs: [...FIND_FAMILIAR_FORMS] },
    rules: [{ rule: 'types', types: ['celestial', 'fey', 'fiend'] }, { rule: 'noAttacks' }],
  },
  // "The steed has the statistics of the chosen form, though it is a celestial, fey, or fiend (your choice) instead of
  // its normal type." "If your steed has an Intelligence of 5 or less, its Intelligence becomes 6": a minimum of 6. The
  // language it understands stays text.
  'find-steed': {
    id: 'steed',
    role: 'steed',
    creatures: { slugs: [...FIND_STEED_FORMS] },
    rules: [
      { rule: 'types', types: ['celestial', 'fey', 'fiend'] },
      { rule: 'minScore', ability: 'int', value: 6 },
    ],
  },
};

const SCHOOLS = [
  'abjuration',
  'conjuration',
  'divination',
  'enchantment',
  'evocation',
  'illusion',
  'necromancy',
  'transmutation',
] as const satisfies readonly SpellEntry['school'][];

function schoolOf(index: string): SpellEntry['school'] {
  const school = SCHOOLS.find((candidate) => candidate === index);
  if (school === undefined) {
    throw new Error(`Unknown spell school ${index}.`);
  }
  return school;
}

// 5e-bits writes the spellcasting ability modifier as "MOD" (spiritual weapon: "1d8 + MOD"). The dice are checked by
// the pack schema.
const MODIFIER = ' + MOD';

const SAVES = ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const satisfies readonly Ability[];

function damageTable(values: Record<string, string>, spell: string): { table: Record<number, string>; plusModifier: boolean } {
  const cells = Object.entries(values);
  const plusModifier = cells.some(([, value]) => value.endsWith(MODIFIER));
  if (cells.some(([, value]) => value.endsWith(MODIFIER) !== plusModifier)) {
    throw new Error(`Spell ${spell} adds the modifier at some levels only.`);
  }
  return {
    table: Object.fromEntries(cells.map(([level, value]) => [level, plusModifier ? value.slice(0, -MODIFIER.length) : value])),
    plusModifier,
  };
}

function damageRoll(part: RawSpellDamage, spell: string): SpellDamageRoll[] {
  const { damage_type: type, damage_at_character_level: byCharacter, damage_at_slot_level: bySlot } = part;
  if (type === undefined) {
    return [];
  }
  const values = byCharacter ?? bySlot;
  if (values === undefined || (byCharacter !== undefined && bySlot !== undefined)) {
    throw new Error(`Spell ${spell} needs damage by character level or by slot level.`);
  }
  const { table, plusModifier } = damageTable(values, spell);
  return [
    {
      type: type.index,
      ...(byCharacter === undefined ? { atSlotLevel: table } : { atCharacterLevel: table }),
      ...(plusModifier ? { plusModifier: true as const } : {}),
    },
  ];
}

function saveOf(index: string, spell: string): Ability {
  const ability = SAVES.find((candidate) => candidate === index);
  if (ability === undefined) {
    throw new Error(`Spell ${spell} has the save ${index}.`);
  }
  return ability;
}

// `damage` at SOURCE_COMMIT; a part without a damage type deals none.
export function mapSpellDamage(raw: RawSpell): SpellDamage | null {
  const rolls = (raw.damage ?? []).flatMap((part) => damageRoll(part, raw.index));
  return rolls.length === 0 ? null : { rolls };
}

// `attack_type` and `dc` at SOURCE_COMMIT, with or without damage. A `dc_success` of "other" is no one outcome.
export function mapSpellHit(raw: RawSpell): Pick<SpellEntry, 'attack' | 'save'> {
  const success = raw.dc?.dc_success;
  return {
    ...(raw.attack_type === undefined ? {} : { attack: raw.attack_type }),
    ...(raw.dc === undefined
      ? {}
      : {
          save: {
            ability: saveOf(raw.dc.dc_type.index, raw.index),
            ...(success === 'half' || success === 'none' ? { success } : {}),
          },
        }),
  };
}

// `heal_at_slot_level` at SOURCE_COMMIT, as hit points regained.
export function mapSpellHeal(raw: RawSpell): SpellHeal | null {
  if (raw.heal_at_slot_level === undefined) {
    return null;
  }
  const { table, plusModifier } = damageTable(raw.heal_at_slot_level, raw.index);
  return { kind: 'hitPoints', atSlotLevel: table, ...(plusModifier ? { plusModifier: true as const } : {}) };
}

// The curated conditions are checked against the text, so a typo or a reworded spell can't keep one it doesn't name.
export function conditionsNotInText(spell: Pick<SpellEntry, 'conditions' | 'text'>): Condition[] {
  const words = new Set(textFromBlocks(spell.text).toLowerCase().split(/[^a-z]+/));
  return (spell.conditions ?? []).filter((condition) => !words.has(condition));
}

export function mapSpell(raw: RawSpell): SpellEntry {
  const higher = (raw.higher_level ?? []).map((line) => cleanText(line)).filter((line) => line !== '');
  return {
    ...entryBase(
      'spell',
      raw.index,
      raw.name,
      [],
      [
        ...toBlocks(raw.desc),
        ...higher.map((text) => ({ kind: 'paragraph' as const, lead: 'At Higher Levels.', text })),
      ],
    ),
    level: raw.level,
    school: schoolOf(raw.school.index),
    castingTime: cleanText(raw.casting_time),
    range: cleanText(raw.range),
    duration: cleanText(raw.duration),
    components: {
      verbal: raw.components.includes('V'),
      somatic: raw.components.includes('S'),
      material: raw.components.includes('M') && raw.material !== undefined ? cleanText(raw.material) : null,
    },
    concentration: raw.concentration,
    ritual: raw.ritual,
    classes: raw.classes.map((ref) => ref.index),
  };
}
