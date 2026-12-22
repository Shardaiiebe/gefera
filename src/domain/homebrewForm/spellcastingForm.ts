import { MAX_LEVEL } from '@/rules/level';
import type { Ability } from '@/rules/abilities';
import { parseNumberField, type FieldResult } from '../characterInput';
import { PREPARES, type Spellcasting, type SpellcastingFactor } from '../effects';
import { tableFromSteps } from '../levelSteps';
import { SPELL_SCHOOLS, PACK_LIMITS, type SpellSchool } from '../pack';
import { FEATURE_LEVEL } from '../packSchema';
import { KNOWN_COUNT, parseLevelSteps, stepFormsFrom, type LevelStepForm } from './levelSteps';
import { NONE, parseOptionalText, type HomebrewFormIssues } from './shared';

export const LEARNS = ['known', ...PREPARES] as const;

type Learns = (typeof LEARNS)[number];

// `ability` empty: no spellcasting. `list` null: the class's own list, or for a subclass its class's.
export interface SpellcastingForm {
  ability: Ability | '';
  factor: SpellcastingFactor;
  startsAt: string;
  list: string | null;
  cantrips: LevelStepForm[];
  learns: Learns;
  known: LevelStepForm[];
  ritual: boolean;
  focus: string;
  bookStart: string;
  bookPerLevel: string;
  schools: SpellSchool[];
  anySchoolAt: number[];
}

export const LEVEL_CHOICES = Array.from({ length: MAX_LEVEL }, (_, index) => index + 1);

export function blankSpellcastingForm(factor: SpellcastingFactor = 'full', startsAt = 1): SpellcastingForm {
  return {
    ability: '',
    factor,
    startsAt: String(startsAt),
    list: null,
    cantrips: [],
    learns: 'known',
    known: [],
    ritual: false,
    focus: '',
    bookStart: '',
    bookPerLevel: '',
    schools: [],
    anySchoolAt: [],
  };
}

export function spellcastingFormFrom(casting: Spellcasting | null, ownList: string | null, blank: SpellcastingForm): SpellcastingForm {
  if (casting === null) {
    return blank;
  }
  return {
    ability: casting.ability,
    factor: casting.factor,
    startsAt: String(casting.startsAt),
    list: casting.list === ownList ? null : casting.list,
    cantrips: stepFormsFrom(casting.cantripsKnown),
    learns: casting.prepares ?? 'known',
    known: stepFormsFrom(casting.spellsKnown),
    ritual: casting.ritual,
    focus: casting.focus ?? '',
    bookStart: casting.book === undefined ? '' : String(casting.book.start),
    bookPerLevel: casting.book === undefined ? '' : String(casting.book.perLevel),
    schools: [...(casting.schools?.only ?? [])],
    anySchoolAt: [...(casting.schools?.anyAt ?? [])],
  };
}

// The other fields show only with an ability, and without one they are not saved.
export function spellcastingFilled(form: SpellcastingForm): boolean {
  return form.ability !== '';
}

type SpellcastingResult = { ok: true; spellcasting: Spellcasting | null } | { ok: false; issues: HomebrewFormIssues };

function parseBook(form: SpellcastingForm): { start: FieldResult<number | null>; perLevel: FieldResult<number | null> } {
  if (form.bookStart.trim() === '' && form.bookPerLevel.trim() === '') {
    return { start: NONE, perLevel: NONE };
  }
  return { start: parseNumberField(form.bookStart, KNOWN_COUNT), perLevel: parseNumberField(form.bookPerLevel, KNOWN_COUNT) };
}

// Only zeros is still a table, for a class whose spells all come from its features.
function parseKnown(rows: readonly LevelStepForm[]): { ok: true; table: number[] } | { ok: false; issues: HomebrewFormIssues } {
  const parsed = parseLevelSteps(rows, 'known');
  if (!parsed.ok) {
    return parsed;
  }
  if (parsed.table !== null) {
    return { ok: true, table: parsed.table };
  }
  return rows.some((row) => row.level.trim() !== '' || row.value.trim() !== '')
    ? { ok: true, table: tableFromSteps([]) }
    : { ok: false, issues: { known: { kind: 'noSteps' } } };
}

// A spellbook holds spells the class prepares, so it never comes with spells known (the pack schema's rule).
export function parseSpellcastingForm(form: SpellcastingForm, ownList: string): SpellcastingResult {
  if (form.ability === '') {
    return { ok: true, spellcasting: null };
  }
  const startsAt = parseNumberField(form.startsAt, FEATURE_LEVEL);
  const focus = parseOptionalText(form.focus, PACK_LIMITS.shortTextMaxLength);
  const cantrips = parseLevelSteps(form.cantrips, 'cantrips');
  const known = form.learns === 'known' ? parseKnown(form.known) : ({ ok: true, table: null } as const);
  const book = parseBook(form);
  const issues: HomebrewFormIssues = {
    ...(startsAt.ok ? {} : { startsAt: startsAt.issue }),
    ...(focus.ok ? {} : { castingFocus: focus.issue }),
    ...(cantrips.ok ? {} : cantrips.issues),
    ...(known.ok ? {} : known.issues),
    ...(book.start.ok ? {} : { bookStart: book.start.issue }),
    ...(book.perLevel.ok ? {} : { bookPerLevel: book.perLevel.issue }),
  };
  if (book.start.ok && book.start.value !== null && known.ok && known.table !== null) {
    issues.bookStart = { kind: 'bookWithKnown' };
  }
  if (!startsAt.ok || !focus.ok || !cantrips.ok || !known.ok || !book.start.ok || !book.perLevel.ok || Object.keys(issues).length > 0) {
    return { ok: false, issues };
  }
  const start = book.start.value;
  const perLevel = book.perLevel.value;
  return {
    ok: true,
    spellcasting: {
      ability: form.ability,
      factor: form.factor,
      startsAt: startsAt.value,
      list: form.list ?? ownList,
      cantripsKnown: cantrips.table,
      spellsKnown: known.table,
      prepares: form.learns === 'known' ? null : form.learns,
      ritual: form.ritual,
      focus: focus.value,
      ...(start === null || perLevel === null ? {} : { book: { start, perLevel } }),
      ...(form.schools.length === 0
        ? {}
        : {
            schools: {
              only: SPELL_SCHOOLS.filter((school) => form.schools.includes(school)),
              anyAt: LEVEL_CHOICES.filter((level) => form.anySchoolAt.includes(level)),
            },
          }),
    },
  };
}
