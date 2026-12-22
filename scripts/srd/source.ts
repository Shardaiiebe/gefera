export const SOURCE_REPOSITORY = '5e-bits/5e-srd-api';
export const SOURCE_COMMIT = 'a2a71c47850b401b1b125c3fddae12aa1e83e4f9';
const SOURCE_BASE = `https://raw.githubusercontent.com/${SOURCE_REPOSITORY}/${SOURCE_COMMIT}/packages/5e-database/src/2014/en/`;

export interface ApiRef {
  index: string;
  name: string;
}

export interface RawCost {
  quantity: number;
  unit: 'cp' | 'sp' | 'gp';
}

export interface RawDamage {
  damage_dice: string;
  damage_type: ApiRef;
}

// One part of a spell's `damage` list. Some parts have no `damage_type` (sleep's hit points, prismatic spray's rays).
export interface RawSpellDamage {
  damage_type?: ApiRef;
  damage_at_slot_level?: Record<string, string>;
  damage_at_character_level?: Record<string, string>;
}

export interface RawSpell {
  index: string;
  name: string;
  desc: string[];
  higher_level?: string[];
  range: string;
  components: ('V' | 'S' | 'M')[];
  material?: string;
  ritual: boolean;
  duration: string;
  concentration: boolean;
  casting_time: string;
  level: number;
  school: ApiRef;
  classes: ApiRef[];
  attack_type?: 'melee' | 'ranged';
  damage?: RawSpellDamage[];
  dc?: { dc_type: ApiRef; dc_success: 'none' | 'half' | 'other'; desc?: string };
  heal_at_slot_level?: Record<string, string>;
}

export interface RawEquipment {
  index: string;
  name: string;
  equipment_category: ApiRef;
  gear_category?: ApiRef;
  tool_category?: string;
  vehicle_category?: string;
  category_range?: string;
  weapon_category?: 'Simple' | 'Martial';
  weapon_range?: 'Melee' | 'Ranged';
  armor_category?: string;
  cost: RawCost;
  weight?: number;
  desc?: string[];
  special?: string[];
  quantity?: number;
  contents?: { item: ApiRef; quantity: number }[];
  damage?: RawDamage;
  two_handed_damage?: RawDamage;
  range?: { normal: number; long?: number };
  throw_range?: { normal: number; long: number };
  properties?: ApiRef[];
  armor_class?: { base: number; dex_bonus: boolean; max_bonus?: number };
  str_minimum?: number;
  stealth_disadvantage?: boolean;
  speed?: { quantity: number; unit: string };
  capacity?: string;
}

export interface RawMagicItem {
  index: string;
  name: string;
  equipment_category: ApiRef;
  rarity: { name: string };
  variants: ApiRef[];
  variant: boolean;
  desc: string[];
}

export interface RawReferenceOption {
  option_type?: 'reference';
  item: ApiRef;
}

export interface RawReferenceChoice {
  choose: number;
  from: { options: RawReferenceOption[] };
}

export interface RawAbilityBonus {
  ability_score: ApiRef;
  bonus: number;
}

export interface RawRace {
  index: string;
  name: string;
  speed: number;
  ability_bonuses: RawAbilityBonus[];
  ability_bonus_options?: { choose: number; from: { options: RawAbilityBonus[] } };
  alignment: string;
  age: string;
  size: string;
  size_description: string;
  languages: ApiRef[];
  language_options?: { choose: number };
  language_desc: string;
}

export interface RawSubrace {
  index: string;
  name: string;
  race: ApiRef;
  desc: string;
  ability_bonuses: RawAbilityBonus[];
}

export interface RawTrait {
  index: string;
  name: string;
  races: ApiRef[];
  subraces: ApiRef[];
  desc: string[];
  parent?: ApiRef;
  proficiencies?: ApiRef[];
  proficiency_choices?: RawReferenceChoice;
  language_options?: { choose: number };
  trait_specific?: {
    spell_options?: RawReferenceChoice;
    subtrait_options?: RawReferenceChoice;
    damage_type?: ApiRef;
    breath_weapon?: {
      area_of_effect: { size: number; type: string };
      dc: { dc_type: ApiRef };
    };
  };
}

export type RawPrerequisite =
  { type: 'level'; level: number } | { type: 'feature'; feature: string } | { type: 'spell'; spell: string };

export type RawProficiencyOption =
  | { option_type: 'reference'; item: ApiRef }
  | { option_type: 'choice'; choice: RawProficiencyChoice }
  | { option_type: 'multiple'; items: RawProficiencyOption[] };

export interface RawProficiencyChoice {
  choose: number;
  from: { options: RawProficiencyOption[] };
}

export interface RawFeature {
  index: string;
  name: string;
  class: ApiRef;
  subclass?: ApiRef;
  level: number;
  prerequisites: RawPrerequisite[];
  desc: string[];
  parent?: ApiRef;
  reference?: string;
  feature_specific?: {
    subfeature_options?: RawReferenceChoice;
    expertise_options?: RawProficiencyChoice;
    invocations?: ApiRef[];
  };
}

export interface RawChoice {
  desc?: string;
  choose: number;
  from: { options?: { item?: ApiRef }[] };
}

export interface RawSpellcasting {
  info: { name: string; desc: string[] }[];
}

export interface RawClass {
  index: string;
  name: string;
  hit_die: number;
  proficiency_choices: RawChoice[];
  proficiencies: ApiRef[];
  saving_throws: ApiRef[];
  starting_equipment: { equipment: ApiRef; quantity: number }[];
  starting_equipment_options: { desc: string }[];
  subclasses: ApiRef[];
  spellcasting?: RawSpellcasting;
}

export interface RawSubclass {
  index: string;
  name: string;
  class: ApiRef;
  subclass_flavor: string;
  desc: string[];
  spells?: { prerequisites: { index: string; type: string; name: string }[]; spell: ApiRef }[];
}

export interface RawBackground {
  index: string;
  name: string;
  starting_proficiencies: ApiRef[];
  language_options?: { choose: number };
  starting_equipment: { equipment: ApiRef; quantity: number }[];
  starting_gold: RawCost;
  feature: { name: string; desc: string[] };
  personality_traits: { choose: number; from: { options: { string: string }[] } };
  ideals: { choose: number; from: { options: { desc: string; alignments: ApiRef[] }[] } };
  bonds: { choose: number; from: { options: { string: string }[] } };
  flaws: { choose: number; from: { options: { string: string }[] } };
}

export interface RawFeat {
  index: string;
  name: string;
  prerequisites: { ability_score: ApiRef; minimum_score: number }[];
  desc: string[];
}

export interface RawLanguage {
  index: string;
  name: string;
  type: 'Standard' | 'Exotic';
  typical_speakers: string[];
  script?: string;
  desc?: string;
}

export interface RawProficiency {
  index: string;
  type: string;
  name: string;
  reference?: ApiRef;
}

export interface RawLevel {
  level: number;
  class: ApiRef;
  subclass?: ApiRef;
  class_specific?: Record<string, unknown>;
}

export interface RawMonsterUsage {
  type: string;
  times?: number;
  dice?: string;
  min_value?: number;
  rest_types?: string[];
}

export interface RawMonsterTrait {
  name: string;
  desc: string;
  usage?: RawMonsterUsage;
  spellcasting?: unknown;
}

// Some damage parts are a choice between parts, with no dice of their own.
export interface RawMonsterAction {
  name: string;
  desc: string;
  attack_bonus?: number;
  damage?: { damage_dice?: string; damage_type?: ApiRef }[];
  usage?: RawMonsterUsage;
}

export interface RawMonster {
  index: string;
  name: string;
  desc?: string;
  size: string;
  type: string;
  subtype?: string;
  alignment: string;
  armor_class: { type: string; value: number; armor?: ApiRef[] }[];
  hit_points: number;
  hit_dice: string;
  hit_points_roll: string;
  speed: Record<string, string | boolean>;
  strength: number;
  dexterity: number;
  constitution: number;
  intelligence: number;
  wisdom: number;
  charisma: number;
  proficiencies: { value: number; proficiency: ApiRef }[];
  damage_vulnerabilities: string[];
  damage_resistances: string[];
  damage_immunities: string[];
  condition_immunities: ApiRef[];
  senses: Record<string, string | number>;
  languages: string;
  challenge_rating: number;
  proficiency_bonus: number;
  special_abilities?: RawMonsterTrait[];
  actions?: RawMonsterAction[];
  reactions?: unknown[];
  legendary_actions?: unknown[];
  forms?: unknown[];
}

export interface SourceData {
  spells: RawSpell[];
  equipment: RawEquipment[];
  magicItems: RawMagicItem[];
  races: RawRace[];
  subraces: RawSubrace[];
  traits: RawTrait[];
  features: RawFeature[];
  classes: RawClass[];
  subclasses: RawSubclass[];
  backgrounds: RawBackground[];
  feats: RawFeat[];
  languages: RawLanguage[];
  proficiencies: RawProficiency[];
  levels: RawLevel[];
  monsters: RawMonster[];
}

const SOURCE_FILES = {
  spells: 'Spells',
  equipment: 'Equipment',
  magicItems: 'Magic-Items',
  races: 'Races',
  subraces: 'Subraces',
  traits: 'Traits',
  features: 'Features',
  classes: 'Classes',
  subclasses: 'Subclasses',
  backgrounds: 'Backgrounds',
  feats: 'Feats',
  languages: 'Languages',
  proficiencies: 'Proficiencies',
  levels: 'Levels',
  monsters: 'Monsters',
} as const satisfies Record<keyof SourceData, string>;

async function fetchList(name: string): Promise<unknown[]> {
  const url = `${SOURCE_BASE}5e-SRD-${name}.json`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${url} answered ${String(response.status)}.`);
  }
  const json: unknown = await response.json();
  if (!Array.isArray(json)) {
    throw new Error(`${url} is not a list.`);
  }
  return json as unknown[];
}

// The source is trusted to match these shapes; the generated pack is checked by parsePack in srdPack.test.ts.
export async function fetchSource(): Promise<SourceData> {
  const keys = Object.keys(SOURCE_FILES) as (keyof SourceData)[];
  const lists = await Promise.all(keys.map((key) => fetchList(SOURCE_FILES[key])));
  return Object.fromEntries(keys.map((key, index) => [key, lists[index]])) as unknown as SourceData;
}
