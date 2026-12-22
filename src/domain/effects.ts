import type { Ability } from '@/rules/abilities';
import type { SkillId } from '@/rules/skills';
import type { CompanionRole, CreatureFilter, CreatureRule } from './creature';
import type { SpellSchool, ToolCategory } from './pack';
import type { Recovery } from './play';

export type Value =
  | { kind: 'fixed'; value: number }
  | { kind: 'perLevel'; values: number[] }
  | { kind: 'abilityModifier'; ability: Ability; plus?: number; min?: number }
  | { kind: 'level'; times?: number; divide?: 1 | 2 | 3; round?: 'down' | 'up'; min?: number }
  | { kind: 'proficiencyBonus'; times?: number; divide?: 1 | 2; round?: 'down' | 'up' };

export interface ValueContext {
  level: number;
  abilityModifiers: Record<Ability, number>;
  proficiencyBonus: number;
}

export const ARMOR_CLASSES = ['light', 'medium', 'heavy', 'shield'] as const;
export const WEAPON_CLASSES = ['simple', 'martial'] as const;
export const WHEN = [
  'always',
  'noArmor',
  'noArmorNoShield',
  'noHeavyArmor',
  'lightOrNoArmorNoShield',
  'armor',
  'shield',
  'notProficient',
  'oneWeapon',
  'conscious',
] as const;
// The `when` values of a state that body armour can fail, so armour made for the state can lift them (Dragon Wings).
export const MADE_FOR_WHEN = ['noArmor', 'noArmorNoShield', 'noHeavyArmor', 'lightOrNoArmorNoShield'] as const satisfies readonly (typeof WHEN)[number][];
// What ends a state the moment it holds: `incapacitated` is any incapacitating condition.
export const STATE_ENDS = ['incapacitated', 'unconscious', 'zeroHitPoints'] as const;
export const ACTION_TYPES = ['action', 'bonus', 'reaction', 'free'] as const;
export const SPEED_MODES = ['walk', 'fly', 'swim', 'climb', 'burrow'] as const;
export const SENSES = ['darkvision', 'blindsight', 'tremorsense', 'truesight'] as const;
export const BONUS_TARGETS = [
  'ac',
  'attack',
  'damage',
  'spellAttack',
  'spellDc',
  'save',
  'skill',
  'initiative',
  'passivePerception',
  'maxHitPoints',
  'attacksPerAction',
  'cantripDamage',
  'spellDamage',
  'spellHealing',
] as const;
// `strengthMelee`: a melee weapon attack made with Strength (Rage).
export const BONUS_WEAPON_SCOPES = ['melee', 'oneHandedMelee', 'strengthMelee', 'ranged', 'thisItem'] as const;
export const ADVANTAGE_KINDS = ['advantage', 'disadvantage'] as const;
// The rolls an advantage or disadvantage is on.
export const ADVANTAGE_ON = ['attack', 'save', 'check', 'skill', 'initiative', 'deathSave'] as const;
export const AC_FORMULA_WHEN = ['noArmor', 'noArmorNoShield'] as const;
// When a held pick may be replaced: on level-up at each level of the class, at its Ability Score Improvement levels, or
// at the levels where the choice takes more picks; or at any time on the sheet, for a pick the book changes at a rest.
export const SWAP_AT = ['eachLevel', 'asiLevels', 'newPicks', 'anyTime'] as const;
// A swap effect's target for the cantrips its holder's class knows, instead of "<slug>#<choose id>".
export const SWAP_CANTRIPS = 'cantrips';
// A natural weapon's dice that are the Martial Arts die (the Astral arms' unarmed strikes).
export const MARTIAL_ARTS_DICE = 'martialArts';

export type SpeedMode = (typeof SPEED_MODES)[number];
export const OTHER_SPEED_MODES = ['fly', 'swim', 'climb', 'burrow'] as const satisfies readonly SpeedMode[];
export type OtherSpeedMode = (typeof OTHER_SPEED_MODES)[number];

export type ProficiencyType = 'skill' | 'save' | 'tool' | 'language' | 'armor' | 'weapon';
export type ArmorClass = (typeof ARMOR_CLASSES)[number];
export type BodyArmorClass = Exclude<ArmorClass, 'shield'>;
export type WeaponClass = (typeof WEAPON_CLASSES)[number];
export type When = (typeof WHEN)[number];
// A state's or an action line's `when`: proficiency means nothing there, and a state ends on unconsciousness through `endsOn`.
export type LineWhen = Exclude<When, 'notProficient' | 'conscious'>;
export type StateEnd = (typeof STATE_ENDS)[number];
export type ActionType = (typeof ACTION_TYPES)[number];
export type BonusTarget = (typeof BONUS_TARGETS)[number];
export type WeaponScope = (typeof BONUS_WEAPON_SCOPES)[number];
export type AdvantageKind = (typeof ADVANTAGE_KINDS)[number];
export type AdvantageOn = (typeof ADVANTAGE_ON)[number];
export type SwapAt = (typeof SWAP_AT)[number];

// `castLevel`: cast at this level, not the spell's own (Infernal Legacy's hellish rebuke "as a 2nd-level spell").
export interface FreeCasts {
  max: Value;
  recovery: Recovery;
  castLevel?: number;
}

// `castLevel`: cast at will at this level, without a slot (Fiendish Vigor's false life "as a 1st-level spell").
export interface SpellGrant {
  spell: string;
  from?: number;
  prepared: 'always' | 'known';
  freeCasts?: FreeCasts;
  castLevel?: number;
}

// `state` names a state (`#id` of the entry's own, `<slug>#<id>` of another's) the effect holds in; it is not active
// while the state is off.
export interface StateBound {
  state?: string;
}

export type Effect = (
  | { kind: 'proficiency'; type: 'skill'; skill: SkillId; level?: 'proficient' | 'expertise' }
  | { kind: 'proficiency'; type: 'save'; ability: Ability }
  | { kind: 'proficiency'; type: 'tool'; tool: string }
  | { kind: 'proficiency'; type: 'language'; language: string }
  | { kind: 'proficiency'; type: 'armor'; armor: string }
  | { kind: 'proficiency'; type: 'weapon'; weapon: string }
  | { kind: 'choose'; id: string; count: Value; of: ChoiceSpec; swap?: SwapAt }
  | { kind: 'abilityBonus'; ability: Ability; bonus: number; max?: number }
  | { kind: 'abilityMinimum'; ability: Ability; value: number }
  // `set: 'walk'`: as fast as the walking speed (a climbing speed "equal to your walking speed").
  | ({ kind: 'speed'; mode: SpeedMode; set?: number | 'walk'; bonus?: Value; when?: When } & StateBound)
  // With a bonus: the larger of `range` and the range the character has from elsewhere plus `bonus` (Umbral Sight).
  | ({ kind: 'sense'; sense: (typeof SENSES)[number]; range: number; bonus?: number } & StateBound)
  | {
      kind: 'resource';
      id: string;
      name: string;
      max: Value;
      recovery: Recovery;
      pool?: boolean;
      recoveryFrom?: { level: number; recovery: Recovery }[];
      // Resources of one key are one pool: the largest maximum counts (SRD 5.1 p. 57, Channel Divinity).
      sharedAs?: string;
    }
  // A state an action starts (raging, Bladesong); it ends at any rest or by hand. `pick`: an option picked when it
  // starts, held while it holds. `within`: the state it holds in, whose end ends it (Form of the Beast in the rage).
  // `lasts`: the book's duration as text. It ends the moment its `when` fails or one of `endsOn` holds.
  // `unlessMadeFor`: body armour marked as made for the state doesn't count against its `when`.
  | {
      kind: 'state';
      id: string;
      name: string;
      pick?: StatePick;
      within?: string;
      lasts?: string;
      when?: LineWhen;
      unlessMadeFor?: true;
      endsOn?: StateEnd[];
    }
  | { kind: 'spells'; ability: Ability | 'spellcasting'; spells: SpellGrant[] }
  // Widens the spell list of the class holding it (its class entry, subclass or their features) by spells and lists.
  | { kind: 'spellList'; spells?: string[]; lists?: string[] }
  | { kind: 'feature'; feature: string }
  | { kind: 'armorClass'; base: number; add: Ability[]; shield: boolean; when: (typeof AC_FORMULA_WHEN)[number] }
  // `to: 'skill'` without a `skill` holds for plain ability checks too, those of `ability` only when it names one.
  | ({
      kind: 'bonus';
      to: BonusTarget;
      value: Value;
      when?: When;
      weapon?: WeaponScope;
      skill?: SkillId;
      ability?: Ability;
      // `spellDamage` names one spell, or a school whose spells the holding class casts.
      spell?: string;
      school?: SpellSchool;
      // `spellHealing` adds the level the spell is cast at too (Disciple of Life).
      plusSpellLevel?: true;
    } & StateBound)
  // `uses` and `amount` spend one resource; `costs` spends two or more at once (Harness Divine Power). `starts` names
  // the state one use begins, as `uses` names a resource. The line can't be used while its `when` fails. `regain`:
  // what one use gives back. `unlessState`: a state, named as `state` names one, the line is off in. `creatures`: the
  // creatures the started form can be from this line, in place of its pick's (Elemental Wild Shape). `bringsUp`: the
  // companion or spell summons one use brings up, named as a creature rule names one (Revive beast). `slot`: the lowest
  // level of the spell slot one use spends, a pact slot too. `heal`: the hit points one use gives the holder, `dice`
  // plus `plus`, the dice count times the spent slot's level with `perSlotLevel`.
  | ({
      kind: 'action';
      type: ActionType;
      name?: string;
      uses?: string;
      amount?: number;
      costs?: ActionCost[];
      starts?: string;
      when?: LineWhen;
      regain?: Regain;
      unlessState?: string;
      creatures?: CreatureFilter;
      bringsUp?: string;
      slot?: number;
      heal?: { dice: string; plus?: Value; perSlotLevel?: true };
    } & StateBound)
  | ({ kind: 'resistance'; damage: string; when?: When } & StateBound)
  // The holder's spells ignore resistance to this damage type (Elemental Adept).
  | { kind: 'ignoresResistance'; damage: string; on: 'spells' }
  // The dice of the holder's spells that restore hit points count at their highest (Supreme Healing).
  | { kind: 'maxHealingDice' }
  // Worn armour of this category gives no disadvantage on Stealth checks (Medium Armor Master).
  | { kind: 'quietArmor'; category: BodyArmorClass }
  // Weapon attacks score a critical hit on a d20 of `min` or higher (Improved Critical); the lowest held counts.
  | { kind: 'criticalRange'; min: number }
  // A critical hit with a melee weapon attack rolls `count` more of the weapon's damage dice (Brutal Critical).
  | { kind: 'criticalDice'; count: Value }
  // Each Hit Die rolled to regain hit points gives at least twice the Constitution modifier, and at least 2 (Durable).
  | { kind: 'hitDieMinimum' }
  // A damage type or a condition ("poison", "charmed").
  | ({ kind: 'immunity'; to: string; when?: When } & StateBound)
  // A marker on a kind of roll that changes no number, narrowed by at most one of `ability`, `skill` and `weapon`.
  // `against`: the part the sheet can't check, as text that follows the roll ("against being charmed", "in sunlight").
  | ({
      kind: AdvantageKind;
      on: AdvantageOn;
      ability?: Ability;
      skill?: SkillId;
      weapon?: WeaponScope;
      against?: string;
      when?: LineWhen;
    } & StateBound)
  // `line`: the name of the entry's action lines the note goes with (a line's own name, else the entry's). Without one
  // it goes with the entry's first line.
  | ({ kind: 'note'; label: string; perLevel: string[]; line?: string } & StateBound)
  // An attack of the character's own body, a melee line as a weapon's. `ability`: the best of a list, Strength without
  // one. `reach` in feet. `magical`: always, or from this level. `unarmed`: its attacks are unarmed strikes (the Astral
  // arms), so a critical adds no weapon dice.
  | ({
      kind: 'naturalWeapon';
      name: string;
      damage: { dice: string; type: string };
      ability?: Ability | Ability[];
      reach?: number;
      proficient?: boolean;
      magical?: boolean | number;
      unarmed?: true;
    } & StateBound)
  // Lets the holder replace a pick of another entry's choice ("<slug>#<choose id>") or a cantrip its class knows. The
  // swaps of one holder with the same group allow one replacement among them per level-up.
  | { kind: 'swap'; of: string; at: SwapAt; group?: string }
  // While the holder has it, another entry's state ("<slug>#<id>") lasts `lasts`, and that entry's action lines going
  // by one of the `drops` names (a line's own name, else the entry's) are off.
  | { kind: 'stateChange'; of: string; lasts: string; drops?: string[] }
  // A creature the holder gets, kept under the entry and its id. With a state it holds only while the state does, and
  // its 0 hit points end the state.
  | ({ kind: 'companion'; id: string; name: string; role: CompanionRole; creatures: CreatureFilter } & StateBound)
  // Changes the creature of a companion or a form (a state with a creature pick), named as a state is.
  | ({ kind: 'creatureRule'; on: string } & CreatureRule)
) & { from?: number };

export type EffectKind = Effect['kind'];

// The options of a state's pick are features, the declaring feature's children, or creatures, which make the state a
// form (Wild Shape). `change`: the pick may change while the state holds, always or from this level.
export interface StatePick {
  id: string;
  of: { type: 'feature'; from: FeatureChoiceFrom } | { type: 'creature'; creatures: CreatureFilter };
  change?: true | number;
}

export interface ActionCost {
  resource: string;
  amount?: number;
}

export const SLOT_KINDS = ['spell', 'pact'] as const;
export type SlotKind = (typeof SLOT_KINDS)[number];

// What each slot a regain gives costs of a resource, index 0 = 1st level; the table's length caps the level.
export interface SlotPrice {
  resource: string;
  perLevel: number[];
}

// The highest level as a die the player rolls and enters (Bolstering Magic's d3).
export interface RolledLevel {
  kind: 'rolled';
  die: number;
}

// `slots`: spent slots of `of` (spell slots by default) come back, every one with `all`, else up to `count` slots,
// `levels` slot levels in total, none above `maxLevel` (9 by default). With a `price` a slot is bought, refilling a
// spent one or else adding a temporary slot that a long rest takes away (Font of Magic). `optional`: the player may
// pick nothing back (Bolstering Magic used on someone else). `resource`: `amount` uses back (1 by default); with
// `onInitiative` they come back when the character rolls initiative with none left (Superior Inspiration), not on
// their own. `fromSlot`: expends a slot for uses of a resource, its level's entry in `perLevel` or else the level.
// With `afterShortRest` the line is used when a short rest ends (Arcane Recovery), not on its own.
export type Regain = (
  | {
      kind: 'slots';
      of?: SlotKind;
      all?: true;
      count?: number;
      levels?: Value;
      maxLevel?: Value | RolledLevel;
      price?: SlotPrice;
      optional?: true;
    }
  | { kind: 'resource'; resource: string; amount?: number | 'all'; onInitiative?: 'noneLeft' }
  | { kind: 'fromSlot'; of?: SlotKind; resource: string; perLevel?: number[] }
) & { afterShortRest?: true };

// What one use of an action spends, each resource as its `uses` names it.
export function actionCosts(effect: Extract<Effect, { kind: 'action' }>): { resource: string; amount: number }[] {
  if (effect.costs !== undefined) {
    return effect.costs.map((cost) => ({ resource: cost.resource, amount: cost.amount ?? 1 }));
  }
  return effect.uses === undefined ? [] : [{ resource: effect.uses, amount: effect.amount ?? 1 }];
}

// The name an action line shows: its own, else its entry's. A state change drops lines by it and a note goes with them by
// it.
export function lineName(line: Extract<Effect, { kind: 'action' }>, entryName: string): string {
  return line.name ?? entryName;
}

// The names the action lines of an entry's effects show, each once.
export function lineNames(entry: { name: string; effects: readonly Effect[] }): string[] {
  return [...new Set(entry.effects.flatMap((effect) => (effect.kind === 'action' ? [lineName(effect, entry.name)] : [])))];
}

// The state an effect holds in, or undefined when it holds regardless.
export function stateOf(effect: Effect): string | undefined {
  return 'state' in effect ? effect.state : undefined;
}

const EFFECT_KIND_FLAGS = {
  proficiency: true,
  choose: true,
  abilityBonus: true,
  abilityMinimum: true,
  speed: true,
  sense: true,
  resource: true,
  state: true,
  spells: true,
  spellList: true,
  feature: true,
  armorClass: true,
  bonus: true,
  action: true,
  resistance: true,
  ignoresResistance: true,
  maxHealingDice: true,
  quietArmor: true,
  criticalRange: true,
  criticalDice: true,
  hitDieMinimum: true,
  immunity: true,
  advantage: true,
  disadvantage: true,
  note: true,
  naturalWeapon: true,
  swap: true,
  stateChange: true,
  companion: true,
  creatureRule: true,
} as const satisfies Record<EffectKind, true>;

export const EFFECT_KINDS = Object.keys(EFFECT_KIND_FLAGS) as EffectKind[];

// What a subrace takes away from its race and the subraces above it: their own effects of these kinds, and their
// traits by name or slug.
export interface SubraceReplaces {
  effects?: EffectKind[];
  features?: string[];
}

export const LANGUAGE_CHOICE_KINDS = ['standard', 'exotic'] as const;

// `childrenOf`: the options of another feature, from every pack (Martial Adept's maneuvers).
export type FeatureChoiceFrom = string[] | 'children' | { childrenOf: string };

export type ChoiceSpec =
  | { type: 'skill'; from: SkillId[] | 'any' }
  | { type: 'expertise'; from: 'proficient' | (SkillId | { tool: string })[] }
  | { type: 'tool'; from: string[] | { category: ToolCategory } }
  | { type: 'language'; from: string[] | 'any' | { kind: (typeof LANGUAGE_CHOICE_KINDS)[number] } }
  | { type: 'weapon'; from: string[] | WeaponClass }
  | { type: 'ability'; from: Ability[] | 'any'; bonus: 1 | 2; distinct: boolean }
  | { type: 'feature'; from: FeatureChoiceFrom }
  | { type: 'feat'; from: string[] | 'any' }
  | { type: 'size'; from: Size[] }
  | {
      type: 'spell';
      // Without a list, the spells of any class. `ritual`: only spells with the ritual tag.
      from: { list?: string; minLevel?: number; maxLevel: number; school?: string[]; ritual?: boolean } | string[];
      prepared: 'known';
      ability: Ability | 'spellcasting';
      freeCasts?: FreeCasts;
    };

// Every part must hold.
export interface Requirement {
  level?: number;
  features?: string[];
  spells?: string[];
  abilities?: { ability: Ability; min: number }[];
  // At least one of these, as Intelligence or Wisdom 13.
  anyAbility?: { ability: Ability; min: number }[];
  // Proficiency with this armour, as medium armour.
  armor?: ArmorClass;
  // A spellcaster: any spell the character can cast.
  spellcaster?: true;
  // The race or subrace is one of `races`, or the size one of `sizes`, as one race or any Small race.
  origin?: { races?: string[]; sizes?: Size[] };
  text?: string;
}

export const SPELLCASTING_FACTORS = ['full', 'half', 'halfUp', 'third', 'pact'] as const;
export const PREPARES = ['abilityPlusLevel', 'abilityPlusHalfLevel'] as const;

export type SpellcastingFactor = (typeof SPELLCASTING_FACTORS)[number];

export interface Spellcasting {
  ability: Ability;
  factor: SpellcastingFactor;
  startsAt: number;
  list: string;
  cantripsKnown: number[] | null;
  spellsKnown: number[] | null;
  prepares: (typeof PREPARES)[number] | null;
  ritual: boolean;
  focus: string | null;
  book?: Spellbook;
  schools?: SpellSchools;
}

// The class's known spells of 1st level and up are a book: `start` at `startsAt`, `perLevel` more at each class level
// after, and any number copied in during play.
export interface Spellbook {
  start: number;
  perLevel: number;
}

// Spells of 1st level and up come from `only`, but one more may come from any school at each `anyAt` class level.
export interface SpellSchools {
  only: SpellSchool[];
  anyAt: number[];
}

export interface MulticlassRules {
  // Outer list: any of; inner list: all of.
  prerequisites: { ability: Ability; min: number }[][];
  proficiencies: Effect[];
}

export const EQUIPMENT_CATEGORIES = ['holy-symbol', 'arcane-focus', 'druidic-focus', 'instrument', 'artisan-tools'] as const;

export type EquipmentPiece =
  | { kind: 'item'; item: string; quantity: number }
  | { kind: 'category'; weapon: WeaponClass; range?: 'melee' | 'ranged'; quantity: number }
  | { kind: 'category'; category: (typeof EQUIPMENT_CATEGORIES)[number] }
  | { kind: 'text'; name: string };

export type EquipmentOption = EquipmentPiece | { kind: 'bundle'; items: EquipmentPiece[] };

export interface ClassProgression {
  saves: Ability[];
  proficiencies: Effect[];
  multiclass: MulticlassRules;
  spellcasting: Spellcasting | null;
  subclassLevel: number;
  asiLevels: number[];
  startingEquipment: { fixed: EquipmentOption[]; choices: { id: string; options: EquipmentOption[] }[] };
  startingGold: { dice: string; times: number } | null;
}

export const SIZES = ['small', 'medium'] as const;

export type Size = (typeof SIZES)[number];

export function isSize(value: string): value is Size {
  return SIZES.some((size) => size === value);
}

export const WEAPON_PROPERTIES = [
  'light',
  'finesse',
  'thrown',
  'two-handed',
  'versatile',
  'ammunition',
  'loading',
  'heavy',
  'reach',
  'special',
] as const;

export interface WeaponData {
  class: WeaponClass;
  range: 'melee' | 'ranged';
  damage: { dice: string; type: string } | null;
  versatile: string | null;
  properties: (typeof WEAPON_PROPERTIES)[number][];
  reach: { normal: number; long: number } | null;
  bonus: number;
  base: string | null;
}

export interface ArmorData {
  category: ArmorClass;
  base: number;
  dexBonus: boolean;
  maxDex: number | null;
  strength: number | null;
  stealthDisadvantage: boolean;
  bonus: number;
}

// Every effect list an entry carries: its own, and for a class the progression's grants.
export function effectListsOf(entry: { effects: readonly Effect[]; progression?: ClassProgression }): (readonly Effect[])[] {
  const { progression } = entry;
  return progression === undefined
    ? [entry.effects]
    : [entry.effects, progression.proficiencies, progression.multiclass.proficiencies];
}
