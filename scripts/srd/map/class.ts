import type { ClassEntry, Fact, FeatureEntry, SubclassEntry, TextBlock } from '@/domain/pack';
import type { HitDie } from '@/domain/play';
import { abilityName, entryBase, fact, joinList, sentenceCase } from '../common.ts';
import type { RawClass, RawFeature, RawProficiency, RawSpellcasting, RawSubclass } from '../source.ts';
import { cleanText, toBlocks } from '../text.ts';
// Relative, since the script runs under plain Node, which doesn't resolve the @ alias.
import { CLASS_DEFAULTS } from '../../../src/rules/classDefaults.ts';
import { featureRequirement, subclassSpells } from './effects.ts';

const HIT_DICE = ['d6', 'd8', 'd10', 'd12'] as const satisfies readonly HitDie[];
const TOOL_TYPES = new Set(["Artisan's Tools", 'Gaming Sets', 'Musical Instruments', 'Other']);

function hitDieOf(raw: RawClass): HitDie {
  const die = HIT_DICE.find((candidate) => candidate === `d${String(raw.hit_die)}`);
  if (die === undefined) {
    throw new Error(`Unknown hit die for ${raw.index}.`);
  }
  return die;
}

// "Crossbows, light" reads "light crossbows" in the SRD's class lists.
function proficiencyName(name: string): string {
  return name.replace(/^([^,]+), (\w+)$/, '$2 $1').toLowerCase();
}

function proficiencyList(names: readonly string[]): string {
  return names.length === 0 ? 'None' : sentenceCase(names.map(proficiencyName).join(', '));
}

export function ordinal(level: number): string {
  const tens = level % 100;
  const suffix = tens >= 11 && tens <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][level % 10] ?? 'th');
  return `${String(level)}${suffix}`;
}

function classFacts(raw: RawClass, proficiencies: ReadonlyMap<string, RawProficiency>): Fact[] {
  const owned = raw.proficiencies.flatMap((ref) => proficiencies.get(ref.index) ?? []);
  const ofType = (types: (type: string) => boolean) => owned.filter((p) => types(p.type)).map((p) => p.name);
  const isSkillChoice = (choice: RawClass['proficiency_choices'][number]) =>
    (choice.from.options ?? []).some((option) => option.item?.index.startsWith('skill-') === true);
  const skillChoice = raw.proficiency_choices.find(isSkillChoice);
  const toolChoices = raw.proficiency_choices.filter((choice) => !isSkillChoice(choice));
  const tools = [
    ...ofType((type) => TOOL_TYPES.has(type)).map(proficiencyName),
    ...toolChoices.map((c) => c.desc ?? ''),
  ];
  const die = String(raw.hit_die);
  const level = `${raw.name.toLowerCase()} level`;
  return [
    fact('Hit Dice', `1d${die} per ${level}`),
    fact('Hit Points at 1st Level', `${die} + your Constitution modifier`),
    fact(
      'Hit Points at Higher Levels',
      `1d${die} (or ${String(raw.hit_die / 2 + 1)}) + your Constitution modifier per ${level} after 1st`,
    ),
    fact('Armor', proficiencyList(ofType((type) => type === 'Armor'))),
    fact('Weapons', proficiencyList(ofType((type) => type === 'Weapons'))),
    fact('Tools', tools.length === 0 ? 'None' : sentenceCase(cleanText(tools.join(', ')))),
    fact('Saving Throws', raw.saving_throws.map((ability) => abilityName(ability.index)).join(', ')),
    fact('Skills', cleanText(skillChoice?.desc ?? 'None')),
  ];
}

function equipmentText(raw: RawClass, toolNames: ReadonlyMap<string, string>): TextBlock[] {
  const items = [
    ...raw.starting_equipment_options.map((option) => sentenceCase(cleanText(option.desc))),
    ...raw.starting_equipment.map(({ equipment, quantity }) => {
      const name = toolNames.get(equipment.index) ?? equipment.name;
      return quantity === 1 ? name : `${name} (${String(quantity)})`;
    }),
  ];
  return [
    {
      kind: 'paragraph',
      lead: 'Equipment.',
      text: 'You start with the following equipment, in addition to the equipment granted by your background:',
    },
    { kind: 'list', items },
  ];
}

export function mapClass(
  raw: RawClass,
  subclassTitle: string,
  proficiencies: ReadonlyMap<string, RawProficiency>,
  toolNames: ReadonlyMap<string, string>,
): ClassEntry {
  const progression = CLASS_DEFAULTS[raw.index];
  if (progression === undefined) {
    throw new Error(`No progression for class ${raw.index}.`);
  }
  return {
    ...entryBase('class', raw.index, raw.name, classFacts(raw, proficiencies), equipmentText(raw, toolNames)),
    hitDie: hitDieOf(raw),
    subclassTitle,
    progression: structuredClone(progression),
  };
}

// SRD 5.1 captions for the subclass spell tables (Life Domain Spells, Circle Spells, ...).
const SPELL_TABLE_CAPTIONS: Readonly<Record<string, string>> = {
  life: 'Life Domain Spells',
  land: 'Circle Spells',
  devotion: 'Oath of Devotion Spells',
  fiend: 'Fiend Expanded Spells',
};

function spellTables(raw: RawSubclass): TextBlock[] {
  const groups = new Map<string, Map<number, string[]>>();
  for (const { prerequisites, spell } of raw.spells ?? []) {
    const levelIndex = prerequisites.find((p) => p.type === 'level')?.index ?? '';
    const level = Number(/(\d+)$/.exec(levelIndex)?.[1] ?? '0');
    const group = prerequisites.find((p) => p.type === 'feature')?.name ?? '';
    const levels = groups.get(group) ?? new Map<number, string[]>();
    levels.set(level, [...(levels.get(level) ?? []), spell.name.toLowerCase()]);
    groups.set(group, levels);
  }
  // The Fiend's table lists spell levels; 5e-bits stores the warlock level that unlocks each.
  const bySpellLevel = raw.class.index === 'warlock';
  const caption = SPELL_TABLE_CAPTIONS[raw.index] ?? `${raw.name} Spells`;
  return [...groups].map(([group, levels]) => ({
    kind: 'table',
    caption: group === '' ? caption : `${caption} (${group.replace(/^.*: /, '')})`,
    header: [bySpellLevel ? 'Spell Level' : `${raw.class.name} Level`, 'Spells'],
    rows: [...levels].map(([level, spells]) => [ordinal(bySpellLevel ? (level + 1) / 2 : level), spells.join(', ')]),
  }));
}

// SRD 5.1 subclass headings: Path of the Berserker page 9, College of Lore 13, Life Domain 17, Circle of the Land
// 21, Champion 25, Way of the Open Hand 28, Oath of Devotion 32, Hunter 37, Thief 40, Draconic Bloodline 44, The
// Fiend 50, School of Evocation 54.
const SUBCLASS_TITLES: Readonly<Record<string, string>> = {
  berserker: 'Path of the Berserker',
  lore: 'College of Lore',
  life: 'Life Domain',
  land: 'Circle of the Land',
  champion: 'Champion',
  'open-hand': 'Way of the Open Hand',
  devotion: 'Oath of Devotion',
  hunter: 'Hunter',
  thief: 'Thief',
  draconic: 'Draconic Bloodline',
  fiend: 'The Fiend',
  evocation: 'School of Evocation',
};

export function mapSubclass(raw: RawSubclass): SubclassEntry {
  const title = SUBCLASS_TITLES[raw.index];
  if (title === undefined) {
    throw new Error(`No SRD heading for subclass ${raw.index}.`);
  }
  const spells = subclassSpells(raw).subclass;
  return {
    ...entryBase('subclass', raw.index, raw.name, [], [...toBlocks(raw.desc), ...spellTables(raw)]),
    effects: spells === null ? [] : [spells],
    class: raw.class.index,
    title,
    spellcasting: null,
  };
}

const MINOR_WORDS = new Set(['of', 'the', 'and']);

function titleCase(slug: string): string {
  return slug
    .split('-')
    .map((word, index) => (index > 0 && MINOR_WORDS.has(word) ? word : sentenceCase(word)))
    .join(' ');
}

function prerequisiteText(prerequisite: RawFeature['prerequisites'][number]): string {
  switch (prerequisite.type) {
    case 'level':
      return `${ordinal(prerequisite.level)} level`;
    case 'spell':
      return `${prerequisite.spell.replace(/^.*\//, '').replace(/-/g, ' ')} cantrip`;
    case 'feature':
      return `${titleCase(prerequisite.feature.replace(/^.*\//, ''))} feature`;
  }
}

function spellcastingText(spellcasting: RawSpellcasting): TextBlock[] {
  return spellcasting.info.flatMap(({ name, desc }) => {
    const [first, ...rest] = toBlocks(desc);
    if (first === undefined) {
      return [];
    }
    const lead = `${cleanText(name)}.`;
    return [first.kind === 'paragraph' ? { ...first, lead } : first, ...rest];
  });
}

export function mapFeature(raw: RawFeature, spellcasting: RawSpellcasting | null): FeatureEntry {
  const prerequisites = raw.prerequisites.filter((p) => p.type !== 'level').map(prerequisiteText);
  const facts = prerequisites.length === 0 ? [] : [fact('Prerequisite', joinList(prerequisites))];
  return {
    ...entryBase('feature', raw.index, raw.name, facts, [
      ...toBlocks(raw.desc),
      ...(spellcasting === null ? [] : spellcastingText(spellcasting)),
    ]),
    owner:
      raw.subclass === undefined
        ? { type: 'class', slug: raw.class.index }
        : { type: 'subclass', slug: raw.subclass.index },
    level: raw.level,
    parent: raw.parent?.index ?? null,
    requires: featureRequirement(raw),
  };
}
