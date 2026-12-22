import { CHARACTER_LIMITS } from '@/domain/character';
import { parseBonusField, parseNumberField, parseOptionalNumberField, type FieldIssue, type FieldResult } from '@/domain/characterInput';
import { WEAPON_PROPERTIES, type ArmorClass, type ArmorData, type WeaponClass, type WeaponData } from '@/domain/effects';
import { plainLine } from '@/domain/homebrewText';
import type { ItemGear } from '@/domain/inventory';
import { PACK_LIMITS } from '@/domain/pack';
import { DICE_PATTERN, GEAR_LIMITS } from '@/domain/packSchema';
import { SHIELD_BONUS } from '@/rules/armorClass';

export type WeaponProperty = (typeof WEAPON_PROPERTIES)[number];

export interface WeaponForm {
  on: boolean;
  class: WeaponClass;
  range: WeaponData['range'];
  dice: string;
  damageType: string;
  versatile: string;
  properties: WeaponProperty[];
  normal: string;
  long: string;
  bonus: string;
  // The plain weapon a magic one is made from, kept as it was.
  base: string | null;
}

export interface ArmorForm {
  on: boolean;
  category: ArmorClass;
  base: string;
  dexBonus: boolean;
  maxDex: string;
  strength: string;
  stealthDisadvantage: boolean;
  bonus: string;
}

export interface GearForm {
  weapon: WeaponForm;
  armor: ArmorForm;
}

export const GEAR_FORM_TEXT_FIELDS = [
  'dice',
  'damageType',
  'versatile',
  'normal',
  'long',
  'weaponBonus',
  'armorBase',
  'maxDex',
  'strength',
  'armorBonus',
] as const;

export type GearFormTextField = (typeof GEAR_FORM_TEXT_FIELDS)[number];

export type GearFormIssues = Partial<Record<GearFormTextField, FieldIssue>>;

export type GearFormResult = { ok: true; gear: ItemGear | null } | { ok: false; issues: GearFormIssues };

const numberText = (value: number | null | undefined) => (value === null || value === undefined ? '' : String(value));
const bonusText = (value: number) => (value === 0 ? '' : String(value));

export function gearFormFrom(gear: ItemGear | null): GearForm {
  const weapon = gear?.weapon ?? null;
  const armor = gear?.armor ?? null;
  return {
    weapon: {
      on: weapon !== null,
      class: weapon?.class ?? 'simple',
      range: weapon?.range ?? 'melee',
      dice: weapon?.damage?.dice ?? '',
      damageType: weapon?.damage?.type ?? '',
      versatile: weapon?.versatile ?? '',
      properties: [...(weapon?.properties ?? [])],
      normal: numberText(weapon?.reach?.normal),
      long: numberText(weapon?.reach?.long),
      bonus: bonusText(weapon?.bonus ?? 0),
      base: weapon?.base ?? null,
    },
    armor: {
      on: armor !== null,
      category: armor?.category ?? 'light',
      base: numberText(armor?.base),
      dexBonus: armor?.dexBonus ?? true,
      maxDex: numberText(armor?.maxDex),
      strength: numberText(armor?.strength),
      stealthDisadvantage: armor?.stealthDisadvantage ?? false,
      bonus: bonusText(armor?.bonus ?? 0),
    },
  };
}

function parseDice(text: string, optional: boolean): FieldResult<string | null> {
  const trimmed = text.trim().toLowerCase();
  if (trimmed === '' && optional) {
    return { ok: true, value: null };
  }
  return DICE_PATTERN.test(trimmed) ? { ok: true, value: trimmed } : { ok: false, issue: { kind: 'dice' } };
}

function parseDamageType(text: string, dice: string): FieldResult<string> {
  const cleaned = plainLine(text);
  if (dice.trim() === '') {
    return { ok: true, value: '' };
  }
  if (cleaned === '') {
    return { ok: false, issue: { kind: 'damageType' } };
  }
  return cleaned.length > PACK_LIMITS.shortTextMaxLength
    ? { ok: false, issue: { kind: 'tooLong', max: PACK_LIMITS.shortTextMaxLength } }
    : { ok: true, value: cleaned };
}

function parseRange(text: string, other: string): FieldResult<number | null> {
  if (text.trim() === '' && other.trim() !== '') {
    return { ok: false, issue: { kind: 'rangePair' } };
  }
  return parseOptionalNumberField(text, GEAR_LIMITS.feet);
}

function parseBonus(text: string): FieldResult<number> {
  return text.trim() === '' ? { ok: true, value: 0 } : parseBonusField(text, GEAR_LIMITS.magicBonus);
}

type Parsed<T> = { ok: true; data: T | null } | { ok: false; issues: GearFormIssues };

function issuesOf(results: Partial<Record<GearFormTextField, FieldResult<unknown>>>): GearFormIssues {
  const issues: GearFormIssues = {};
  for (const field of GEAR_FORM_TEXT_FIELDS) {
    const result = results[field];
    if (result?.ok === false) {
      issues[field] = result.issue;
    }
  }
  return issues;
}

// An empty damage is a weapon that deals none (a net); a magic bonus left empty is 0.
function parseWeapon(form: WeaponForm): Parsed<WeaponData> {
  if (!form.on) {
    return { ok: true, data: null };
  }
  const dice = parseDice(form.dice, true);
  const damageType = parseDamageType(form.damageType, form.dice);
  const versatile = parseDice(form.versatile, true);
  const normal = parseRange(form.normal, form.long);
  const long = parseRange(form.long, form.normal);
  const bonus = parseBonus(form.bonus);
  if (dice.ok && damageType.ok && versatile.ok && normal.ok && long.ok && bonus.ok) {
    return {
      ok: true,
      data: {
        class: form.class,
        range: form.range,
        damage: dice.value === null ? null : { dice: dice.value, type: damageType.value },
        versatile: versatile.value,
        properties: [...new Set(form.properties)],
        reach: normal.value === null || long.value === null ? null : { normal: normal.value, long: long.value },
        bonus: bonus.value,
        base: form.base,
      },
    };
  }
  return { ok: false, issues: issuesOf({ dice, damageType, versatile, normal, long, weaponBonus: bonus }) };
}

// A shield always adds the same, so its form has no base to fill in.
function parseArmor(form: ArmorForm): Parsed<ArmorData> {
  if (!form.on) {
    return { ok: true, data: null };
  }
  const base = form.category === 'shield' ? { ok: true as const, value: SHIELD_BONUS } : parseNumberField(form.base, GEAR_LIMITS.armorClassBase);
  const maxDex = form.dexBonus ? parseOptionalNumberField(form.maxDex, GEAR_LIMITS.maxDex) : { ok: true as const, value: null };
  const strength = parseOptionalNumberField(form.strength, CHARACTER_LIMITS.abilityScore);
  const bonus = parseBonus(form.bonus);
  if (base.ok && maxDex.ok && strength.ok && bonus.ok) {
    return {
      ok: true,
      data: {
        category: form.category,
        base: base.value,
        dexBonus: form.dexBonus,
        maxDex: maxDex.value,
        strength: strength.value,
        stealthDisadvantage: form.stealthDisadvantage,
        bonus: bonus.value,
      },
    };
  }
  return { ok: false, issues: issuesOf({ armorBase: base, maxDex, strength, armorBonus: bonus }) };
}

export function parseGearForm(form: GearForm): GearFormResult {
  const weapon = parseWeapon(form.weapon);
  const armor = parseArmor(form.armor);
  if (!weapon.ok || !armor.ok) {
    return { ok: false, issues: { ...(weapon.ok ? {} : weapon.issues), ...(armor.ok ? {} : armor.issues) } };
  }
  return { ok: true, gear: weapon.data === null && armor.data === null ? null : { weapon: weapon.data, armor: armor.data } };
}

export function firstGearIssueField(issues: GearFormIssues): GearFormTextField | undefined {
  return GEAR_FORM_TEXT_FIELDS.find((field) => issues[field] !== undefined);
}

export function withoutGearIssue(issues: GearFormIssues, field: GearFormTextField): GearFormIssues {
  return Object.fromEntries(Object.entries(issues).filter(([key]) => key !== field));
}
