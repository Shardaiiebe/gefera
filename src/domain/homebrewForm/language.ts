import type { FieldResult } from '../characterInput';
import { plainLine, textFromBlocks } from '../homebrewText';
import { PACK_LIMITS, type LanguageEntry } from '../pack';
import {
  entryBase,
  issuesOf,
  made,
  parseDescription,
  parseName,
  parseOptionalText,
  refused,
  type HomebrewField,
  type HomebrewRow,
  type HomebrewStamp,
  type Parsed,
} from './shared';

export interface LanguageHomebrewForm {
  type: 'language';
  name: string;
  kind: LanguageEntry['kind'];
  script: string;
  speakers: string;
  description: string;
}

export const LANGUAGE_FIELDS = ['name', 'script', 'speakers', 'description'] as const satisfies readonly HomebrewField[];

export function blankLanguageForm(): LanguageHomebrewForm {
  return { type: 'language', name: '', kind: 'standard', script: '', speakers: '', description: '' };
}

export function languageFormFrom(language: LanguageEntry): LanguageHomebrewForm {
  return {
    type: 'language',
    name: language.name,
    kind: language.kind,
    script: language.script ?? '',
    speakers: language.speakers,
    description: textFromBlocks(language.text),
  };
}

// Speakers may stay empty: the pack keeps an empty text rather than none.
function parseSpeakers(text: string): FieldResult<string> {
  const value = plainLine(text);
  return value.length > PACK_LIMITS.textMaxLength
    ? { ok: false, issue: { kind: 'tooLong', max: PACK_LIMITS.textMaxLength } }
    : { ok: true, value };
}

export function parseLanguageForm(
  form: LanguageHomebrewForm,
  stamp: HomebrewStamp,
  kept: LanguageEntry | null,
): Parsed<HomebrewRow<'language'>> {
  const results = {
    name: parseName(form.name),
    script: parseOptionalText(form.script, PACK_LIMITS.shortTextMaxLength),
    speakers: parseSpeakers(form.speakers),
    description: parseDescription(form.description),
  };
  const { name, script, speakers, description } = results;
  if (!name.ok || !script.ok || !speakers.ok || !description.ok) {
    return refused(issuesOf(results));
  }
  return made('language', stamp, {
    ...entryBase(stamp, name.value, description.value, kept),
    kind: form.kind,
    script: script.value,
    speakers: speakers.value,
  });
}
