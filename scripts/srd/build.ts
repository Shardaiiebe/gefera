import type { EntryBase, OptionalRule, PackFile, SpellEntry } from '@/domain/pack';
import { PACK_FORMAT_VERSION } from '../../src/domain/pack.ts';
import { SRD_ID } from './common.ts';
import { coverageProblems, magicItemGear, slugOf, unknownKeys, withEffects } from './effectChecks.ts';
import { FEAT_EFFECTS } from './effects/feats.ts';
import { featureEffects } from './effects/features.ts';
import { MAGIC_ITEM_BASES, MAGIC_ITEM_EFFECTS, PLUS_FAMILIES, plusVariantEffects } from './effects/magicItems.ts';
import { TEXT_ONLY } from './effects/textOnly.ts';
import { mapBackground, mapBackgroundFeature } from './map/background.ts';
import { mapClass, mapFeature, mapSubclass } from './map/class.ts';
import { mapCreature, selectCreatures } from './map/creature.ts';
import { classTables, featureChoices, subclassSpells, type FeatureTree } from './map/effects.ts';
import { mapFeat } from './map/feat.ts';
import { mapEquipment } from './map/item.ts';
import { mapLanguage } from './map/language.ts';
import { mapMagicItem } from './map/magicItem.ts';
import { mapRace, mapSubrace, mapTrait } from './map/race.ts';
import { conditionsNotInText, mapSpell, mapSpellDamage, mapSpellHeal, mapSpellHit, SPELL_SUMMONS } from './map/spell.ts';
import {
  BACKGROUND_OVERRIDES,
  CREATURE_OVERRIDES,
  CREATURE_TEXT_PATCHES,
  FEATURE_NAMES,
  FEATURE_PARENTS,
  FEATURE_SUBCLASSES,
  FOLDED_OPTIONS,
  GEAR_CONTAINERS,
  ITEM_OVERRIDES,
  MAGIC_CONTAINERS,
  MATERIAL_OVERRIDES,
  NO_CHARGES,
  OPTION_COUNTS,
  SPELL_CONDITIONS,
  SPELL_COUNT_OVERRIDES,
  SPELL_DAMAGE_OVERRIDES,
  SPELL_FIELD_OVERRIDES,
  SPELL_HEAL_OVERRIDES,
  SPELL_HIT_OVERRIDES,
  SUBCLASS_SPELL_ADDITIONS,
  TEXT_OVERRIDES,
  TEXT_PATCHES,
} from './overrides.ts';
import { SOURCE_COMMIT, SOURCE_REPOSITORY, type RawMonster, type RawSpell, type SourceData } from './source.ts';
import { patchBlocks, toBlocks } from './text.ts';

// Raise when the generated content changes, so an installed copy can tell versions apart.
export const SRD_PACK_VERSION = 31;

// SRD 5.1, Feats (page 75): the paragraph that makes feats an optional rule, verbatim. Every feat belongs to it.
const FEATS_RULE: OptionalRule = {
  id: `${SRD_ID}:rule:feats`,
  name: 'Feats',
  text: [
    {
      kind: 'paragraph',
      lead: null,
      text: "At certain levels, your class gives you the Ability Score Improvement feature. Using the optional feats rule, you can forgo taking that feature to take a feat of your choice instead. You can take each feat only once, unless the feat's description says otherwise.",
    },
  ],
};

// SRD 5.1, Legal Information (page 1): the attribution statement, verbatim.
const ATTRIBUTION =
  'This work includes material taken from the System Reference Document 5.1 ("SRD 5.1") by Wizards of the Coast LLC and available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at https://creativecommons.org/licenses/by/4.0/legalcode.';

// The MIT licence of 5e-bits/5e-srd-api (LICENSE.md at SOURCE_COMMIT), verbatim, one paragraph per notice.
const NOTICES = [
  'The SRD 5.1 material in this pack was converted and reformatted for Gefera: it was split into entries, its formatting was simplified and some wording was corrected against the SRD 5.1.',
  `The structure of this pack comes from ${SOURCE_REPOSITORY} (https://github.com/${SOURCE_REPOSITORY}, commit ${SOURCE_COMMIT.slice(0, 7)}), used under the MIT License:`,
  'MIT License',
  'Copyright (c) [2018-2020] [Adrian Padua, Christopher Ward]',
  'Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:',
  'The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.',
  'THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.',
];

const SPELLCASTING_REFERENCE = /^\/api\/2014\/classes\/([a-z-]+)\/spellcasting$/;

type SpellLineFields = Pick<SpellEntry, 'attack' | 'save' | 'damage' | 'count' | 'conditions' | 'heal'>;

function spellLine(raw: RawSpell): SpellLineFields {
  const damage = Object.hasOwn(SPELL_DAMAGE_OVERRIDES, raw.index) ? (SPELL_DAMAGE_OVERRIDES[raw.index] ?? null) : mapSpellDamage(raw);
  const heal = mapSpellHeal(raw);
  const healKind = Object.hasOwn(SPELL_HEAL_OVERRIDES, raw.index) ? (SPELL_HEAL_OVERRIDES[raw.index] ?? null) : heal?.kind;
  const count = SPELL_COUNT_OVERRIDES[raw.index];
  const conditions = SPELL_CONDITIONS[raw.index];
  return {
    ...(SPELL_HIT_OVERRIDES[raw.index] ?? mapSpellHit(raw)),
    ...(damage === null ? {} : { damage }),
    ...(count === undefined ? {} : { count }),
    ...(conditions === undefined ? {} : { conditions: [...conditions] }),
    ...(heal === null || healKind === null || healKind === undefined ? {} : { heal: { ...heal, kind: healKind } }),
  };
}

function patchedMonster(raw: RawMonster): RawMonster {
  const overridden = { ...raw, ...CREATURE_OVERRIDES[raw.index] };
  const actions = overridden.actions ?? [];
  const patches = CREATURE_TEXT_PATCHES[raw.index] ?? [];
  const patch = (text: string) => patches.reduce((patched, [from, to]) => patched.replaceAll(from, to), text);
  const missing = patches.filter(([from]) => !actions.some((action) => action.name.includes(from) || action.desc.includes(from)));
  if (missing.length > 0) {
    throw new Error(`Creature text patches for ${raw.index} match nothing: ${missing.map(([from]) => from).join(', ')}`);
  }
  return patches.length === 0
    ? overridden
    : { ...overridden, actions: actions.map((action) => ({ ...action, name: patch(action.name), desc: patch(action.desc) })) };
}

export function buildPack(source: SourceData): PackFile {
  const usedOverrides = new Set<string>();
  const withText = <E extends EntryBase>(entry: E): E => {
    const lines = TEXT_OVERRIDES[entry.id];
    const patches = TEXT_PATCHES[entry.id];
    if (lines === undefined && patches === undefined) {
      return entry;
    }
    usedOverrides.add(entry.id);
    const text = lines === undefined ? entry.text : toBlocks(lines);
    return { ...entry, text: patches === undefined ? text : patchBlocks(text, patches) };
  };
  const itemSlug = (id: string): string => id.slice(`${SRD_ID}:item:`.length);

  const equipment = source.equipment.map(mapEquipment);
  const items = equipment
    .flatMap((mapped) => (mapped.type === 'item' ? [mapped.entry] : []))
    .map((item) => ({
      ...item,
      ...ITEM_OVERRIDES[itemSlug(item.id)],
      isContainer: GEAR_CONTAINERS.includes(itemSlug(item.id)),
    }));
  const tools = equipment.flatMap((mapped) => (mapped.type === 'tool' ? [mapped.entry] : []));

  const parents = new Map(
    source.magicItems.flatMap((item) => item.variants.map((variant) => [variant.index, item.index])),
  );
  const magicItems = source.magicItems.map((raw) => {
    const mapped = {
      ...mapMagicItem(raw, parents.get(raw.index) ?? null),
      ...magicItemGear(raw.index, items, MAGIC_ITEM_BASES),
      effects: [...(plusVariantEffects(raw.index) ?? []), ...(MAGIC_ITEM_EFFECTS[raw.index] ?? [])],
    };
    const entry = NO_CHARGES.includes(raw.index) ? { ...mapped, charges: null } : mapped;
    const container = MAGIC_CONTAINERS[raw.index];
    return container === undefined
      ? entry
      : { ...entry, isContainer: true, contentsWeightless: true, weightHundredths: container.weightHundredths };
  });

  const proficiencies = new Map(source.proficiencies.map((proficiency) => [proficiency.index, proficiency]));
  const toolNames = new Map(tools.map((tool) => [tool.id.slice(`${SRD_ID}:tool:`.length), tool.name]));
  const classes = source.classes.map((raw) => {
    const subclass = source.subclasses.find((candidate) => candidate.class.index === raw.index);
    if (subclass === undefined) {
      throw new Error(`No subclass for ${raw.index}, so no subclass title.`);
    }
    return mapClass(raw, subclass.subclass_flavor, proficiencies, toolNames);
  });

  const subclasses = source.subclasses.map((raw) => {
    const additions = SUBCLASS_SPELL_ADDITIONS[raw.index];
    return additions === undefined ? raw : { ...raw, spells: [...(raw.spells ?? []), ...additions] };
  });
  const featureSpells = new Map(subclasses.flatMap((raw) => [...subclassSpells(raw).features]));
  const tables = classTables(source.levels);
  const checked = featureEffects(tables);
  const rawFeatures = source.features.map((raw) => {
    const parent = FEATURE_PARENTS[raw.index];
    const subclass = FEATURE_SUBCLASSES[raw.index];
    return {
      ...raw,
      name: FEATURE_NAMES[raw.index] ?? raw.name,
      ...(parent === undefined ? {} : { parent }),
      ...(subclass === undefined ? {} : { subclass }),
    };
  });
  const tree: FeatureTree = {
    children: (index) => rawFeatures.filter((feature) => feature.parent?.index === index).map((feature) => feature.index),
    parent: (index) => rawFeatures.find((feature) => feature.index === index)?.parent?.index,
  };

  const classFeatures = rawFeatures.map((raw) => {
    const spellcastingOf = SPELLCASTING_REFERENCE.exec(raw.reference ?? '')?.[1];
    const spellcasting = source.classes.find((candidate) => candidate.index === spellcastingOf)?.spellcasting ?? null;
    const spells = featureSpells.get(raw.index);
    return withEffects(mapFeature(raw, spellcasting), [
      ...(FOLDED_OPTIONS.includes(raw.index) ? [] : featureChoices(raw, tree, tables, OPTION_COUNTS[raw.index])),
      ...(spells === undefined ? [] : [spells]),
      ...(checked[raw.index] ?? []),
    ]);
  });
  const traits = source.traits
    .flatMap((raw) => mapTrait(raw, proficiencies))
    .map((feature) => withEffects(feature, checked[slugOf(feature.id)] ?? []));
  const features = [...classFeatures, ...traits, ...source.backgrounds.map(mapBackgroundFeature)];

  const backgrounds = source.backgrounds.map((raw) => {
    const entry = mapBackground(raw, proficiencies);
    const override = BACKGROUND_OVERRIDES[raw.index];
    return override === undefined
      ? entry
      : {
          ...entry,
          facts: entry.facts.map((fact) =>
            fact.label === override.equipmentFact.label ? override.equipmentFact : fact,
          ),
          startingEquipment: override.startingEquipment,
        };
  });

  const monsters = selectCreatures(source.monsters);

  const pack: PackFile = {
    format: 'gefera-pack',
    formatVersion: PACK_FORMAT_VERSION,
    id: SRD_ID,
    name: 'SRD 5.1',
    version: SRD_PACK_VERSION,
    edition: '2014',
    source: {
      name: 'System Reference Document 5.1',
      url: 'https://dnd.wizards.com/resources/systems-reference-document',
    },
    licence: { name: 'CC-BY-4.0', url: 'https://creativecommons.org/licenses/by/4.0/legalcode' },
    attribution: ATTRIBUTION,
    notices: NOTICES,
    optionalRules: [FEATS_RULE],
    entries: {
      classes: classes.map(withText),
      subclasses: subclasses.map(mapSubclass).map(withText),
      races: source.races.map(mapRace).map(withText),
      subraces: source.subraces.map(mapSubrace).map(withText),
      backgrounds: backgrounds.map(withText),
      feats: source.feats
        .map(mapFeat)
        .map(withText)
        .map((feat) => ({ ...withEffects(feat, FEAT_EFFECTS[slugOf(feat.id)] ?? []), rule: FEATS_RULE.id })),
      features: features.map(withText),
      spells: source.spells.map((raw) => {
        const spell = withText(mapSpell(raw));
        const material = MATERIAL_OVERRIDES[raw.index];
        const summons = SPELL_SUMMONS[raw.index];
        return {
          ...spell,
          ...SPELL_FIELD_OVERRIDES[raw.index],
          components: material === undefined ? spell.components : { ...spell.components, material },
          ...spellLine(raw),
          ...(summons === undefined ? {} : { summons }),
        };
      }),
      items: items.map(withText),
      magicItems: magicItems.map(withText),
      tools: tools.map(withText),
      languages: source.languages.map(mapLanguage).map(withText),
      creatures: monsters.map(patchedMonster).map(mapCreature),
      references: [],
    },
  };

  const uncited = pack.entries.spells.flatMap((spell) =>
    conditionsNotInText(spell).map((condition) => `${slugOf(spell.id)}: ${condition}`),
  );
  if (uncited.length > 0) {
    throw new Error(`Spell conditions the spell text doesn't name:\n${uncited.join('\n')}`);
  }
  const uncovered = coverageProblems(features, TEXT_ONLY);
  if (uncovered.length > 0) {
    throw new Error(`Features without effects or a text-only reason:\n${uncovered.join('\n')}`);
  }
  const featureSlugs = new Set(features.map((feature) => slugOf(feature.id)));
  const magicItemSlugs = new Set(source.magicItems.map((item) => item.index));
  const unused = [
    ...[...Object.keys(TEXT_OVERRIDES), ...Object.keys(TEXT_PATCHES)].filter((id) => !usedOverrides.has(id)),
    ...unknownKeys(
      [
        ...Object.keys(SPELL_FIELD_OVERRIDES),
        ...Object.keys(SPELL_HIT_OVERRIDES),
        ...Object.keys(SPELL_DAMAGE_OVERRIDES),
        ...Object.keys(SPELL_COUNT_OVERRIDES),
        ...Object.keys(SPELL_HEAL_OVERRIDES),
        ...Object.keys(SPELL_CONDITIONS),
        ...Object.keys(SPELL_SUMMONS),
      ],
      new Set(source.spells.map((spell) => spell.index)),
    ),
    ...unknownKeys(Object.keys(ITEM_OVERRIDES), new Set(items.map((item) => itemSlug(item.id)))),
    ...unknownKeys(
      [...Object.keys(checked), ...Object.keys(TEXT_ONLY), ...Object.keys(OPTION_COUNTS), ...FOLDED_OPTIONS, ...Object.keys(FEATURE_NAMES)],
      featureSlugs,
    ),
    ...unknownKeys(Object.keys(FEAT_EFFECTS), new Set(source.feats.map((feat) => feat.index))),
    ...unknownKeys(
      [...Object.keys(CREATURE_OVERRIDES), ...Object.keys(CREATURE_TEXT_PATCHES)],
      new Set(monsters.map((monster) => monster.index)),
    ),
    ...unknownKeys(
      [...Object.keys(MAGIC_ITEM_EFFECTS), ...Object.keys(MAGIC_ITEM_BASES), ...Object.keys(PLUS_FAMILIES)],
      magicItemSlugs,
    ),
  ];
  if (unused.length > 0) {
    throw new Error(`Overrides for missing entries: ${unused.join(', ')}`);
  }
  return pack;
}
