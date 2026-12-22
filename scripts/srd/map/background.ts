import type { Coins } from '@/domain/coins';
import type { BackgroundEntry, FeatureEntry, TextBlock } from '@/domain/pack';
import { entryBase, fact, joinList, sentenceCase } from '../common.ts';
import type { ApiRef, RawBackground, RawProficiency } from '../source.ts';
import { cleanText, toBlocks } from '../text.ts';
import { backgroundEffects } from './effects.ts';

const NUMBER_WORDS = ['None', 'One', 'Two', 'Three', 'Four'] as const;

// SRD 5.1 tags each ideal with the part of the alignment it leans to: (Lawful), (Good), (Any).
function idealTag(alignments: readonly ApiRef[]): string {
  const indexes = alignments.map((alignment) => alignment.index);
  for (const part of ['lawful', 'chaotic', 'good', 'evil'] as const) {
    if (indexes.length > 0 && indexes.every((index) => index.split('-').includes(part))) {
      return sentenceCase(part);
    }
  }
  if (indexes.length === 3 && indexes.every((index) => index.split('-').includes('neutral'))) {
    return 'Neutral';
  }
  return 'Any';
}

function rollTable(title: string, entries: readonly string[]): TextBlock {
  return {
    kind: 'table',
    caption: null,
    header: [`d${String(entries.length)}`, title],
    rows: entries.map((entry, index) => [String(index + 1), cleanText(entry)]),
  };
}

export function backgroundFeatureSlug(raw: RawBackground): string {
  return `${raw.index}-${raw.feature.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
}

export function mapBackground(raw: RawBackground, proficiencies: ReadonlyMap<string, RawProficiency>): BackgroundEntry {
  const languages = raw.language_options?.choose ?? 0;
  const coins: Coins = { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };
  coins[raw.starting_gold.unit] = raw.starting_gold.quantity;
  const equipment = raw.starting_equipment.map(({ equipment: item, quantity }) => ({
    name: item.name,
    item: item.index,
    quantity,
  }));
  const gold = `${String(raw.starting_gold.quantity)} ${raw.starting_gold.unit}`;
  return {
    ...entryBase(
      'background',
      raw.index,
      raw.name,
      [
        fact(
          'Skill Proficiencies',
          raw.starting_proficiencies.map((skill) => skill.name.replace(/^Skill: /, '')).join(', '),
        ),
        ...(languages === 0
          ? []
          : [fact('Languages', `${NUMBER_WORDS[languages] ?? String(languages)} of your choice`)]),
        fact('Equipment', sentenceCase(joinList([...equipment.map((item) => item.name.toLowerCase()), gold]))),
      ],
      [
        rollTable(
          'Personality Trait',
          raw.personality_traits.from.options.map((option) => option.string),
        ),
        rollTable(
          'Ideal',
          raw.ideals.from.options.map((option) => `${option.desc} (${idealTag(option.alignments)})`),
        ),
        rollTable(
          'Bond',
          raw.bonds.from.options.map((option) => option.string),
        ),
        rollTable(
          'Flaw',
          raw.flaws.from.options.map((option) => option.string),
        ),
      ],
    ),
    effects: backgroundEffects(raw, proficiencies, backgroundFeatureSlug(raw)),
    startingEquipment: equipment,
    startingCoins: coins,
  };
}

export function mapBackgroundFeature(raw: RawBackground): FeatureEntry {
  return {
    ...entryBase('feature', backgroundFeatureSlug(raw), raw.feature.name, [], toBlocks(raw.feature.desc)),
    owner: { type: 'background', slug: raw.index },
    level: null,
    parent: null,
    requires: null,
  };
}
