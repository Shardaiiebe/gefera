import type { CreatureFilter, CreatureRule } from './creature';
import {
  effectListsOf,
  WEAPON_CLASSES,
  type ChoiceSpec,
  type Effect,
  type EquipmentOption,
  type Requirement,
  type StatePick,
} from './effects';
import { SLUG_PATTERN, type EntryType, type LibraryEntry } from './pack';

// options: the named feature's children are offered. listed: a spell a list names, left out when no pack has it.
// creature: a creature a companion, a form or a summons can be.
export type ReferenceKind = 'grant' | 'options' | 'list' | 'listed' | 'bonus' | 'gear' | 'requirement' | 'creature';

export interface EntryReference {
  // Looked up in this order: the first type that has the slug is the one meant.
  types: readonly [EntryType, ...EntryType[]];
  slug: string;
  kind: ReferenceKind;
}

export type DataReference = EntryReference & { kind: 'list' | 'gear' | 'requirement' | 'creature' };

// As starting gear finds a piece: an item, else a tool.
export const GEAR_TYPES = ['item', 'tool'] as const;

const isWeaponClass = (weapon: string) => WEAPON_CLASSES.some((weaponClass) => weaponClass === weapon);

function referencesTo<K extends ReferenceKind>(type: EntryType, values: readonly string[], kind: K): (EntryReference & { kind: K })[] {
  return values.map((slug) => ({ types: [type], slug, kind }));
}

// Tool and weapon values that are not slugs are names kept as text.
function slugReferences<K extends ReferenceKind>(type: EntryType, values: readonly string[], kind: K): (EntryReference & { kind: K })[] {
  return referencesTo(type, values.filter((value) => SLUG_PATTERN.test(value)), kind);
}

function choiceReferences(spec: ChoiceSpec): EntryReference[] {
  switch (spec.type) {
    case 'expertise':
      return spec.from === 'proficient'
        ? []
        : slugReferences(
            'tool',
            spec.from.flatMap((option) => (typeof option === 'string' ? [] : [option.tool])),
            'grant',
          );
    case 'tool':
      return Array.isArray(spec.from) ? slugReferences('tool', spec.from, 'grant') : [];
    case 'language':
      return Array.isArray(spec.from) ? slugReferences('language', spec.from, 'grant') : [];
    case 'weapon':
      return Array.isArray(spec.from) ? slugReferences('item', spec.from, 'grant') : [];
    case 'feature':
      if (Array.isArray(spec.from)) {
        return slugReferences('feature', spec.from, 'grant');
      }
      return spec.from === 'children' ? [] : referencesTo('feature', [spec.from.childrenOf], 'options');
    case 'feat':
      return Array.isArray(spec.from) ? slugReferences('feat', spec.from, 'grant') : [];
    case 'spell':
      if (Array.isArray(spec.from)) {
        return slugReferences('spell', spec.from, 'grant');
      }
      return spec.from.list === undefined ? [] : referencesTo('class', [spec.from.list], 'list');
    case 'skill':
    case 'ability':
    case 'size':
      return [];
  }
}

function creatureReferences(filter: CreatureFilter): (EntryReference & { kind: 'creature' })[] {
  return referencesTo('creature', filter.slugs ?? [], 'creature');
}

function ruleReferences(rule: CreatureRule): (EntryReference & { kind: 'creature' })[] {
  return rule.rule === 'widen' ? creatureReferences(rule.creatures) : [];
}

function pickReferences(pick: StatePick): EntryReference[] {
  return pick.of.type === 'feature' ? choiceReferences(pick.of) : creatureReferences(pick.of.creatures);
}

export function effectReferences(effect: Effect): EntryReference[] {
  switch (effect.kind) {
    case 'proficiency':
      switch (effect.type) {
        case 'tool':
          return slugReferences('tool', [effect.tool], 'grant');
        case 'language':
          return referencesTo('language', [effect.language], 'grant');
        case 'weapon':
          return isWeaponClass(effect.weapon) ? [] : slugReferences('item', [effect.weapon], 'grant');
        default:
          return [];
      }
    case 'choose':
      return choiceReferences(effect.of);
    case 'state':
      return effect.pick === undefined ? [] : pickReferences(effect.pick);
    case 'spells':
      return referencesTo('spell', effect.spells.map(({ spell }) => spell), 'grant');
    case 'spellList':
      return [...referencesTo('class', effect.lists ?? [], 'list'), ...referencesTo('spell', effect.spells ?? [], 'listed')];
    case 'feature':
      return referencesTo('feature', [effect.feature], 'grant');
    case 'bonus':
      return effect.spell === undefined ? [] : referencesTo('spell', [effect.spell], 'bonus');
    case 'companion':
      return creatureReferences(effect.creatures);
    case 'creatureRule':
      return ruleReferences(effect);
    case 'action':
      return effect.creatures === undefined ? [] : creatureReferences(effect.creatures);
    default:
      return [];
  }
}

function equipmentItems(options: readonly EquipmentOption[]): string[] {
  return options.flatMap((option) => {
    if (option.kind === 'bundle') {
      return equipmentItems(option.items);
    }
    return option.kind === 'item' ? [option.item] : [];
  });
}

function requirementReferences(requires: Requirement | null): DataReference[] {
  if (requires === null) {
    return [];
  }
  return [
    ...slugReferences('feature', requires.features ?? [], 'requirement'),
    ...slugReferences('spell', requires.spells ?? [], 'requirement'),
    ...(requires.origin?.races ?? []).map((slug) => ({ types: ['race', 'subrace'] as const, slug, kind: 'requirement' as const })),
  ];
}

// The references outside the effect lists: spell lists, starting gear, requirements and a spell's summons.
export function dataReferences(libraryEntry: LibraryEntry): DataReference[] {
  switch (libraryEntry.type) {
    case 'class': {
      const { spellcasting, startingEquipment } = libraryEntry.entry.progression;
      const gear = equipmentItems([...startingEquipment.fixed, ...startingEquipment.choices.flatMap((choice) => choice.options)]);
      return [
        ...referencesTo('class', spellcasting === null ? [] : [spellcasting.list], 'list'),
        ...gear.map((slug) => ({ types: GEAR_TYPES, slug, kind: 'gear' as const })),
      ];
    }
    case 'subclass': {
      const { spellcasting } = libraryEntry.entry;
      return referencesTo('class', spellcasting === null ? [] : [spellcasting.list], 'list');
    }
    case 'feat':
    case 'feature':
      return requirementReferences(libraryEntry.entry.requires);
    case 'spell': {
      const { summons } = libraryEntry.entry;
      return summons === undefined ? [] : [...creatureReferences(summons.creatures), ...(summons.rules ?? []).flatMap(ruleReferences)];
    }
    default:
      return [];
  }
}

export function referencesOf(libraryEntry: LibraryEntry): EntryReference[] {
  return [...effectListsOf(libraryEntry.entry).flat().flatMap(effectReferences), ...dataReferences(libraryEntry)];
}
