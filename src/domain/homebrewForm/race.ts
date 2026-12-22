import { parseEffectList } from '../effectForm';
import type { Effect, Size } from '../effects';
import { textFromBlocks } from '../homebrewText';
import type { RaceEntry } from '../pack';
import {
  entryBase,
  issuesOf,
  made,
  parseDescription,
  parseName,
  refused,
  type HomebrewField,
  type HomebrewRow,
  type HomebrewStamp,
  type Parsed,
} from './shared';

// An empty size: the race has none of its own (the player picks, or for a subrace the race's counts).
export interface RaceHomebrewForm {
  type: 'race';
  name: string;
  size: Size | '';
  effects: Effect[];
  description: string;
}

export const RACE_FIELDS = ['name', 'effects', 'description'] as const satisfies readonly HomebrewField[];

export function blankRaceForm(): RaceHomebrewForm {
  return { type: 'race', name: '', size: 'medium', effects: [], description: '' };
}

export function raceFormFrom(race: RaceEntry): RaceHomebrewForm {
  return { type: 'race', name: race.name, size: race.size ?? '', effects: [...race.effects], description: textFromBlocks(race.text) };
}

export function parseRaceForm(form: RaceHomebrewForm, stamp: HomebrewStamp, kept: RaceEntry | null): Parsed<HomebrewRow<'race'>> {
  const results = { name: parseName(form.name), effects: parseEffectList(form.effects, 'race'), description: parseDescription(form.description) };
  const { name, effects, description } = results;
  if (!name.ok || !effects.ok || !description.ok) {
    return refused(issuesOf(results));
  }
  return made('race', stamp, {
    ...entryBase(stamp, name.value, description.value, kept),
    effects: effects.value,
    size: form.size === '' ? null : form.size,
  });
}
