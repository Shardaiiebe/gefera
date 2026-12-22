import type { ArmorData, WeaponData } from '@/domain/effects';
import type { Fact, FocusKind, ItemEntry, ToolEntry } from '@/domain/pack';
import { entryBase, fact, hundredths, sentenceCase, valueOf } from '../common.ts';
import type { RawEquipment } from '../source.ts';
import { toBlocks } from '../text.ts';
import { toolAbility } from '../toolAbilities.ts';
// Relative, since the script runs under plain Node, which doesn't resolve the @ alias.
import { WEAPON_PROPERTIES } from '../../../src/domain/effects.ts';

export type MappedEquipment = { type: 'item'; entry: ItemEntry } | { type: 'tool'; entry: ToolEntry };

// SRD 5.1 lists these kits with the tools (Tools table, page 70), while 5e-bits files them as gear.
const KITS_THAT_ARE_TOOLS = new Set(['disguise-kit', 'forgery-kit', 'herbalism-kit', 'poisoners-kit']);
const DRAWN_VEHICLES = new Set(['carriage', 'cart', 'chariot', 'sled', 'wagon']);

const TOOL_CATEGORIES: Readonly<Record<string, ToolEntry['category']>> = {
  "Artisan's Tools": 'artisan',
  'Gaming Sets': 'gaming',
  'Musical Instrument': 'instrument',
  'Other Tools': 'other',
};

// SRD 5.1 writes tool names in sentence case (Tools table, page 70), where 5e-bits capitalises some words.
function toolName(name: string): string {
  return sentenceCase(name.toLowerCase());
}

function toolCategory(raw: RawEquipment): ToolEntry['category'] | null {
  if (KITS_THAT_ARE_TOOLS.has(raw.index)) {
    return 'other';
  }
  if (raw.equipment_category.index !== 'tools') {
    return null;
  }
  const category = TOOL_CATEGORIES[raw.tool_category ?? ''];
  if (category === undefined) {
    throw new Error(`Unknown tool category for ${raw.index}.`);
  }
  return category;
}

const FOCUS_GEAR_CATEGORIES: Readonly<Record<string, FocusKind>> = {
  'holy-symbols': 'holy-symbol',
  'arcane-foci': 'arcane-focus',
  'druidic-foci': 'druidic-focus',
};

function focusKind(raw: RawEquipment): FocusKind | null {
  return FOCUS_GEAR_CATEGORIES[raw.gear_category?.index ?? ''] ?? null;
}

function gearCategory(raw: RawEquipment): ItemEntry['category'] {
  switch (raw.gear_category?.index) {
    case 'ammunition':
      return 'ammunition';
    case 'holy-symbols':
    case 'arcane-foci':
    case 'druidic-foci':
      return 'focus';
    case 'equipment-packs':
      return 'pack';
    case 'kits':
      return 'kit';
    default:
      return 'gear';
  }
}

function itemCategory(raw: RawEquipment): ItemEntry['category'] {
  switch (raw.equipment_category.index) {
    case 'weapon':
      return 'weapon';
    case 'armor':
      return 'armor';
    case 'adventuring-gear':
      return gearCategory(raw);
    case 'mounts-and-vehicles':
      if (raw.vehicle_category === 'Mounts and Other Animals') {
        return 'mount';
      }
      return raw.vehicle_category === 'Waterborne Vehicles' || DRAWN_VEHICLES.has(raw.index) ? 'vehicle' : 'tack';
    default:
      throw new Error(`Unknown equipment category for ${raw.index}.`);
  }
}

function weaponProperties(raw: RawEquipment): string | null {
  // 5e-bits marks monk weapons with a property that SRD 5.1 doesn't have.
  const properties = (raw.properties ?? []).filter(({ index }) => index !== 'monk').map(({ index, name }) => {
    switch (index) {
      case 'ammunition':
        return `ammunition (range ${String(raw.range?.normal)}/${String(raw.range?.long)})`;
      case 'thrown':
        return `thrown (range ${String(raw.throw_range?.normal)}/${String(raw.throw_range?.long)})`;
      case 'versatile':
        return `versatile (${raw.two_handed_damage?.damage_dice ?? ''})`;
      default:
        return name.toLowerCase();
    }
  });
  return properties.length === 0 ? null : sentenceCase(properties.join(', '));
}

function armorClass(armor: NonNullable<RawEquipment['armor_class']>, isShield: boolean): string {
  if (isShield) {
    return `+${String(armor.base)}`;
  }
  if (!armor.dex_bonus) {
    return String(armor.base);
  }
  const max = armor.max_bonus === undefined ? '' : ` (max ${String(armor.max_bonus)})`;
  return `${String(armor.base)} + Dex modifier${max}`;
}

function itemFacts(raw: RawEquipment, category: ItemEntry['category']): Fact[] {
  const facts: Fact[] = [];
  if (category === 'weapon') {
    facts.push(fact('Category', sentenceCase(`${raw.category_range?.toLowerCase() ?? ''} weapon`.trim())));
    if (raw.damage !== undefined) {
      facts.push(fact('Damage', `${raw.damage.damage_dice} ${raw.damage.damage_type.name.toLowerCase()}`));
    }
    const properties = weaponProperties(raw);
    if (properties !== null) {
      facts.push(fact('Properties', properties));
    }
  }
  if (category === 'armor' && raw.armor_class !== undefined) {
    const isShield = raw.armor_category === 'Shield';
    facts.push(fact('Category', isShield ? 'Shield' : `${raw.armor_category ?? ''} armor`));
    facts.push(fact('Armor Class', armorClass(raw.armor_class, isShield)));
    if ((raw.str_minimum ?? 0) > 0) {
      facts.push(fact('Strength', `Str ${String(raw.str_minimum)}`));
    }
    if (raw.stealth_disadvantage === true) {
      facts.push(fact('Stealth', 'Disadvantage'));
    }
  }
  if (raw.speed !== undefined) {
    const unit = raw.speed.unit === 'mph' ? 'mph' : 'ft.';
    facts.push(fact('Speed', `${String(raw.speed.quantity)} ${unit}`));
  }
  if (raw.capacity !== undefined) {
    facts.push(fact('Carrying capacity', raw.capacity));
  }
  return facts;
}

const WEAPON_PROPERTY_SET: ReadonlySet<string> = new Set(WEAPON_PROPERTIES);

const isWeaponProperty = (index: string): index is WeaponData['properties'][number] => WEAPON_PROPERTY_SET.has(index);

// SRD 5.1 Weapons table (pages 65-66). The reach is the thrown or ammunition range; 5e-bits' monk property is
// dropped as in the facts.
export function weaponData(raw: RawEquipment): WeaponData | null {
  if (raw.weapon_category === undefined || raw.weapon_range === undefined) {
    return null;
  }
  const properties = (raw.properties ?? []).map(({ index }) => index).filter(isWeaponProperty);
  const ranged = raw.weapon_range === 'Ranged';
  const reach = raw.throw_range ?? (ranged && raw.range?.long !== undefined ? raw.range : undefined);
  return {
    class: raw.weapon_category === 'Simple' ? 'simple' : 'martial',
    range: ranged ? 'ranged' : 'melee',
    damage:
      raw.damage === undefined
        ? null
        : { dice: raw.damage.damage_dice, type: raw.damage.damage_type.index },
    versatile: raw.two_handed_damage?.damage_dice ?? null,
    properties,
    reach: reach?.long === undefined ? null : { normal: reach.normal, long: reach.long },
    bonus: 0,
    base: null,
  };
}

const ARMOR_CATEGORIES: Readonly<Record<string, ArmorData['category']>> = {
  Light: 'light',
  Medium: 'medium',
  Heavy: 'heavy',
  Shield: 'shield',
};

// SRD 5.1 Armor table (page 63).
export function armorData(raw: RawEquipment): ArmorData | null {
  const category = ARMOR_CATEGORIES[raw.armor_category ?? ''];
  if (category === undefined || raw.armor_class === undefined) {
    return null;
  }
  const strength = raw.str_minimum ?? 0;
  return {
    category,
    base: raw.armor_class.base,
    dexBonus: raw.armor_class.dex_bonus,
    maxDex: raw.armor_class.max_bonus ?? null,
    strength: strength > 0 ? strength : null,
    stealthDisadvantage: raw.stealth_disadvantage === true,
    bonus: 0,
  };
}

export function mapEquipment(raw: RawEquipment): MappedEquipment {
  const text = toBlocks([...(raw.desc ?? []), ...(raw.special ?? [])]);
  const tool = toolCategory(raw);
  if (tool !== null) {
    return {
      type: 'tool',
      entry: {
        ...entryBase('tool', raw.index, toolName(raw.name), [], text),
        category: tool,
        ability: toolAbility(raw.index, tool),
        weightHundredths: hundredths(raw.weight),
        value: valueOf(raw.cost),
      },
    };
  }
  const category = itemCategory(raw);
  // 5e-bits prices the pack contents that the SRD gear tables don't list at 0.
  const isListed = raw.cost.quantity > 0;
  return {
    type: 'item',
    entry: {
      ...entryBase('item', raw.index, raw.name, itemFacts(raw, category), text),
      category,
      weightHundredths: isListed ? hundredths(raw.weight) : null,
      value: isListed ? valueOf(raw.cost) : null,
      bundle: raw.quantity ?? 1,
      isContainer: false,
      contentsWeightless: false,
      contents: (raw.contents ?? []).map(({ item, quantity }) => ({ item: item.index, quantity })),
      weapon: weaponData(raw),
      armor: armorData(raw),
      focus: focusKind(raw),
    },
  };
}
