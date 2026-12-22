import type { Size } from '@/domain/effects';
import type { Fact, FeatureEntry, RaceEntry, SubraceEntry, TextBlock } from '@/domain/pack';
import { abilityName, entryBase, fact, joinList, sentenceCase } from '../common.ts';
import type { RawAbilityBonus, RawProficiency, RawRace, RawSubrace, RawTrait } from '../source.ts';
import { cleanText, toBlocks } from '../text.ts';
import { raceEffects, subraceEffects, traitEffects } from './effects.ts';

const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six'] as const;

function numberWord(count: number): string {
  return NUMBER_WORDS[count] ?? String(count);
}

interface AbilityIncrease {
  bonuses: readonly RawAbilityBonus[];
  choose: number;
}

function increaseFact({ bonuses, choose }: AbilityIncrease): Fact {
  const parts = bonuses.map((bonus) => `${abilityName(bonus.ability_score.index)} +${String(bonus.bonus)}`);
  if (choose > 0) {
    parts.push(`${numberWord(choose)} others of your choice +1`);
  }
  return fact('Ability Score Increase', parts.join(', '));
}

function increaseSentence({ bonuses, choose }: AbilityIncrease): string {
  const first = bonuses[0];
  if (bonuses.length === 6 && first !== undefined && bonuses.every((bonus) => bonus.bonus === first.bonus)) {
    return `Your ability scores each increase by ${String(first.bonus)}.`;
  }
  const parts = bonuses.map(
    (bonus) => `your ${abilityName(bonus.ability_score.index)} score increases by ${String(bonus.bonus)}`,
  );
  if (choose > 0) {
    parts.push(`${numberWord(choose)} other ability scores of your choice increase by 1`);
  }
  return `${sentenceCase(parts.join(', and '))}.`;
}

function paragraph(lead: string, text: string): TextBlock {
  return { kind: 'paragraph', lead, text: cleanText(text) };
}

export function mapRace(raw: RawRace): RaceEntry {
  const increase = { bonuses: raw.ability_bonuses, choose: raw.ability_bonus_options?.choose ?? 0 };
  const extra = raw.language_options?.choose ?? 0;
  const languages = raw.languages.map((language) => language.name);
  const languageFact =
    extra === 0
      ? joinList(languages)
      : joinList([...languages, `${numberWord(extra)} extra language${extra === 1 ? '' : 's'} of your choice`]);
  return {
    ...entryBase(
      'race',
      raw.index,
      raw.name,
      [
        increaseFact(increase),
        fact('Size', raw.size),
        fact('Speed', `${String(raw.speed)} feet`),
        fact('Languages', languageFact),
      ],
      [
        paragraph('Ability Score Increase.', increaseSentence(increase)),
        paragraph('Age.', raw.age),
        paragraph('Alignment.', raw.alignment),
        paragraph('Size.', raw.size_description),
        paragraph('Speed.', `Your base walking speed is ${String(raw.speed)} feet.`),
        paragraph('Languages.', raw.language_desc),
      ],
    ),
    effects: raceEffects(raw),
    size: sizeOf(raw.size),
  };
}

const SIZES: Readonly<Record<string, Size>> = { Small: 'small', Medium: 'medium' };

function sizeOf(size: string): Size {
  const found = SIZES[size];
  if (found === undefined) {
    throw new Error(`Unknown size ${size}.`);
  }
  return found;
}

export function mapSubrace(raw: RawSubrace): SubraceEntry {
  const increase = { bonuses: raw.ability_bonuses, choose: 0 };
  return {
    ...entryBase(
      'subrace',
      raw.index,
      raw.name,
      [increaseFact(increase)],
      [
        { kind: 'paragraph', lead: null, text: cleanText(raw.desc) },
        paragraph('Ability Score Increase.', increaseSentence(increase)),
      ],
    ),
    effects: subraceEffects(raw),
    parent: { type: 'race', slug: raw.race.index },
    size: null,
  };
}

export function traitSlug(owner: string, index: string): string {
  return index.startsWith(`${owner}-`) ? index : `${owner}-${index}`;
}

const SAVE_ABBREVIATIONS: Readonly<Record<string, string>> = { dex: 'Dex.', con: 'Con.' };

function traitFacts(raw: RawTrait): Fact[] {
  const specific = raw.trait_specific;
  const facts: Fact[] = [];
  if (specific?.damage_type !== undefined) {
    facts.push(fact('Damage type', specific.damage_type.name));
  }
  const breath = specific?.breath_weapon;
  if (breath !== undefined) {
    const { size, type } = breath.area_of_effect;
    const area = type === 'line' ? `5 by ${String(size)} ft. line` : `${String(size)} ft. ${type}`;
    const save = SAVE_ABBREVIATIONS[breath.dc.dc_type.index] ?? breath.dc.dc_type.name;
    facts.push(fact('Breath weapon', `${area} (${save} save)`));
  }
  return facts;
}

// A trait shared by several races (Darkvision) becomes one feature per race, so each can differ later.
export function mapTrait(raw: RawTrait, proficiencies: ReadonlyMap<string, RawProficiency>): FeatureEntry[] {
  const owners = [
    ...raw.races.map((race) => ({ type: 'race' as const, slug: race.index })),
    ...raw.subraces.map((subrace) => ({ type: 'subrace' as const, slug: subrace.index })),
  ];
  return owners.map((owner) => ({
    ...entryBase('feature', traitSlug(owner.slug, raw.index), raw.name, traitFacts(raw), toBlocks(raw.desc)),
    effects: traitEffects(raw, proficiencies),
    owner,
    level: null,
    parent: raw.parent === undefined ? null : traitSlug(owner.slug, raw.parent.index),
    requires: null,
  }));
}
