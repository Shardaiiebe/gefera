import { ABILITIES, type Ability } from '@/rules/abilities';
import type { Range } from '../character';
import { parseBonusField, parseNumberField, parseOptionalNumberField, type FieldIssue, type FieldResult } from '../characterInput';
import { CREATURE_TERM_KINDS, type CreatureNumber, type CreatureTerm } from '../creature';
import { CREATURE_LIMITS, termKey } from '../packSchema';

export type CreatureTermKind = CreatureTerm['kind'];

// `ability` counts only for an ability modifier, `above` only for spell levels.
export interface TermForm {
  kind: CreatureTermKind;
  ability: Ability;
  above: string;
  times: string;
}

// A typed base and what the owner adds to it. With terms a blank base is 0.
export interface NumberForm {
  base: string;
  terms: TermForm[];
}

type TermPart = 'termKind' | 'termAbove' | 'termTimes';

export type TermField<F extends string> = `${F}:${TermPart}.${string}`;

export type NumberIssues<F extends string> = Partial<Record<F | TermField<F>, FieldIssue>>;

export type NumberResult<F extends string> = { ok: true; value: CreatureNumber } | { ok: false; issues: NumberIssues<F> };

export function termFields<F extends string>(field: F, index: number): readonly [TermField<F>, TermField<F>, TermField<F>] {
  const at = String(index);
  return [`${field}:termKind.${at}`, `${field}:termAbove.${at}`, `${field}:termTimes.${at}`];
}

// The number's own field, then the fields of its term rows.
export function numberFields<F extends string>(field: F, form: NumberForm): (F | TermField<F>)[] {
  return [field, ...form.terms.flatMap((_, index) => termFields(field, index))];
}

export const plainNumberForm = (base: string): NumberForm => ({ base, terms: [] });

export const isBlankNumber = (form: NumberForm) => form.base.trim() === '' && form.terms.length === 0;

function termForm(term: CreatureTerm): TermForm {
  return {
    kind: term.kind,
    ability: term.kind === 'abilityModifier' ? term.ability : ABILITIES[0],
    above: term.kind === 'spellLevel' ? String(term.above) : '0',
    times: term.times === undefined ? '' : String(term.times),
  };
}

export function numberForm(number: CreatureNumber): NumberForm {
  return typeof number === 'number'
    ? plainNumberForm(String(number))
    : { base: number.base === 0 ? '' : String(number.base), terms: number.plus.map(termForm) };
}

const otherKeys = (terms: readonly TermForm[], index: number | null) => terms.filter((_, at) => at !== index).map(termKey);

// `index`: the row asking, null for a new one.
export function termAbilities(terms: readonly TermForm[], index: number | null): Ability[] {
  const taken = otherKeys(terms, index);
  return ABILITIES.filter((ability) => !taken.includes(termKey({ kind: 'abilityModifier', ability })));
}

// The kinds no other row adds, an ability modifier while an ability is left.
export function termKinds(terms: readonly TermForm[], index: number | null): CreatureTermKind[] {
  const taken = otherKeys(terms, index);
  return CREATURE_TERM_KINDS.filter((kind) => (kind === 'abilityModifier' ? termAbilities(terms, index).length > 0 : !taken.includes(kind)));
}

export function newTerm(terms: readonly TermForm[]): TermForm | undefined {
  const kind = termKinds(terms, null)[0];
  return kind === undefined ? undefined : { kind, ability: termAbilities(terms, null)[0] ?? ABILITIES[0], above: '0', times: '' };
}

// A row turned into an ability modifier takes an ability no other row adds.
export function withTermKind(terms: readonly TermForm[], index: number, kind: CreatureTermKind): TermForm[] {
  const abilities = termAbilities(terms, index);
  return terms.map((term, at) =>
    at === index ? { ...term, kind, ability: abilities.includes(term.ability) ? term.ability : (abilities[0] ?? term.ability) } : term,
  );
}

function parseTerm<F extends string>(form: TermForm, fields: readonly [TermField<F>, TermField<F>, TermField<F>], issues: NumberIssues<F>): CreatureTerm | null {
  const [, aboveField, timesField] = fields;
  const times = parseOptionalNumberField(form.times, CREATURE_LIMITS.termTimes);
  if (!times.ok) {
    issues[timesField] = times.issue;
  }
  const extra = times.ok && times.value !== null ? { times: times.value } : {};
  if (form.kind === 'spellLevel') {
    const above = parseNumberField(form.above, CREATURE_LIMITS.spellLevelAbove);
    if (!above.ok) {
      issues[aboveField] = above.issue;
      return null;
    }
    return times.ok ? { kind: form.kind, above: above.value, ...extra } : null;
  }
  if (!times.ok) {
    return null;
  }
  return form.kind === 'abilityModifier' ? { kind: form.kind, ability: form.ability, ...extra } : { kind: form.kind, ...extra };
}

// A term twice is refused on the later row. With terms the base may go down to 0, as the pack schema takes it.
export function parseCreatureNumber<F extends string>(
  form: NumberForm,
  range: Range,
  field: F,
  parse: (text: string, range: Range) => FieldResult<number> = parseNumberField,
): NumberResult<F> {
  const issues: NumberIssues<F> = {};
  if (form.terms.length === 0) {
    const plain = parse(form.base, range);
    if (plain.ok) {
      return plain;
    }
    issues[field] = plain.issue;
    return { ok: false, issues };
  }
  const base = form.base.trim() === '' ? { ok: true as const, value: 0 } : parse(form.base, { min: Math.min(range.min, 0), max: range.max });
  if (!base.ok) {
    issues[field] = base.issue;
  }
  const plus = form.terms.map((term, index) => {
    const fields = termFields(field, index);
    if (form.terms.slice(0, index).some((earlier) => termKey(earlier) === termKey(term))) {
      issues[fields[0]] = { kind: 'duplicate' };
    }
    return parseTerm(term, fields, issues);
  });
  return base.ok && Object.keys(issues).length === 0
    ? { ok: true, value: { base: base.value, plus: plus.filter((term) => term !== null) } }
    : { ok: false, issues };
}

export function parseBonusNumber<F extends string>(form: NumberForm, range: Range, field: F): NumberResult<F> {
  return parseCreatureNumber(form, range, field, parseBonusField);
}

export const addsSpellAttack = (form: NumberForm) => form.terms.some((term) => term.kind === 'spellAttack');
