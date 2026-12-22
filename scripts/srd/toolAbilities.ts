import type { ToolEntryV1 } from '@/domain/pack';
import type { Ability } from '@/rules/abilities';

// SRD 5.2.1 pages 92-94, Tools: the Ability line of each tool. SRD 5.1 names no ability for tools.
const TOOL_ABILITIES: Readonly<Record<string, Ability>> = {
  'alchemists-supplies': 'int',
  'brewers-supplies': 'int',
  'calligraphers-supplies': 'dex',
  'carpenters-tools': 'str',
  'cartographers-tools': 'wis',
  'cobblers-tools': 'dex',
  'cooks-utensils': 'wis',
  'glassblowers-tools': 'int',
  'jewelers-tools': 'int',
  'leatherworkers-tools': 'dex',
  'masons-tools': 'str',
  'painters-supplies': 'wis',
  'potters-tools': 'int',
  'smiths-tools': 'str',
  'tinkers-tools': 'dex',
  'weavers-tools': 'dex',
  'woodcarvers-tools': 'dex',
  'disguise-kit': 'cha',
  'forgery-kit': 'dex',
  'herbalism-kit': 'int',
  'navigators-tools': 'wis',
  'poisoners-kit': 'int',
  'thieves-tools': 'dex',
};

// SRD 5.2.1 gives one entry each for Gaming Set and Musical Instrument, covering every kind.
const CATEGORY_ABILITIES: Partial<Record<ToolEntryV1['category'], Ability>> = {
  gaming: 'wis',
  instrument: 'cha',
};

export function toolAbility(slug: string, category: ToolEntryV1['category']): Ability | null {
  return TOOL_ABILITIES[slug] ?? CATEGORY_ABILITIES[category] ?? null;
}
