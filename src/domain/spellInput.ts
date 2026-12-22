import { parseTextField, type FieldIssue, type FieldResult } from './characterInput';
import { slugOfId } from './library';
import { PLAY_LIMITS, type Spell } from './play';

export interface SpellForm {
  name: string;
  level: number;
  prepared: boolean;
  alwaysPrepared: boolean;
  concentration: boolean;
  ritual: boolean;
  notes: string;
  countsFor: string | null;
}

export const SPELL_FORM_TEXT_FIELDS = ['name', 'notes'] as const;

export type SpellFormTextField = (typeof SPELL_FORM_TEXT_FIELDS)[number];

export type SpellFormIssues = Partial<Record<SpellFormTextField, FieldIssue>>;

export type SpellFormResult = { ok: true; spell: Spell } | { ok: false; issues: SpellFormIssues };

export const SPELL_LEVEL_CHOICES: readonly number[] = Array.from(
  { length: PLAY_LIMITS.spellLevel.max - PLAY_LIMITS.spellLevel.min + 1 },
  (_, index) => PLAY_LIMITS.spellLevel.min + index,
);

export function blankSpellForm(): SpellForm {
  return {
    name: '',
    level: 1,
    prepared: true,
    alwaysPrepared: false,
    concentration: false,
    ritual: false,
    notes: '',
    countsFor: null,
  };
}

export function spellFormFrom(spell: Spell): SpellForm {
  return {
    name: spell.name,
    level: spell.level,
    prepared: spell.prepared,
    alwaysPrepared: spell.alwaysPrepared,
    concentration: spell.concentration,
    ritual: spell.ritual,
    notes: spell.notes,
    countsFor: spell.countsFor,
  };
}

function parseSpellName(text: string): FieldResult<string> {
  const value = text.trim();
  if (value === '') {
    return { ok: false, issue: { kind: 'empty' } };
  }
  return value.length > PLAY_LIMITS.spellNameMaxLength
    ? { ok: false, issue: { kind: 'tooLong', max: PLAY_LIMITS.spellNameMaxLength } }
    : { ok: true, value };
}

export function parseSpellForm(form: SpellForm, base: Pick<Spell, 'id' | 'libraryRef' | 'source'>): SpellFormResult {
  const results = {
    name: parseSpellName(form.name),
    notes: parseTextField(form.notes, PLAY_LIMITS.spellNotesMaxLength),
  };
  const { name, notes } = results;
  if (name.ok && notes.ok) {
    return {
      ok: true,
      spell: {
        id: base.id,
        name: name.value,
        level: form.level,
        prepared: form.prepared,
        alwaysPrepared: form.alwaysPrepared,
        concentration: form.concentration,
        ritual: form.ritual,
        notes: notes.value,
        libraryRef: base.libraryRef,
        source: base.source,
        // As `preparedAs`: a rules row keeps the class picked for it.
        countsFor: form.prepared || base.source !== null ? form.countsFor : null,
      },
    };
  }
  const issues: SpellFormIssues = {};
  for (const field of SPELL_FORM_TEXT_FIELDS) {
    const result = results[field];
    if (!result.ok) {
      issues[field] = result.issue;
    }
  }
  return { ok: false, issues };
}

export function firstSpellIssue(issues: SpellFormIssues): SpellFormTextField | undefined {
  return SPELL_FORM_TEXT_FIELDS.find((field) => issues[field] !== undefined);
}

export function withoutSpellIssue(issues: SpellFormIssues, field: SpellFormTextField): SpellFormIssues {
  const rest: SpellFormIssues = {};
  for (const key of SPELL_FORM_TEXT_FIELDS) {
    const issue = issues[key];
    if (key !== field && issue !== undefined) {
      rest[key] = issue;
    }
  }
  return rest;
}

export function canAddSpell(spells: readonly Spell[]): boolean {
  return spells.length < PLAY_LIMITS.spellsMax;
}

export function withSpell(spells: readonly Spell[], spell: Spell): Spell[] {
  return spells.some((entry) => entry.id === spell.id)
    ? spells.map((entry) => (entry.id === spell.id ? spell : entry))
    : [...spells, spell];
}

export function withoutSpell(spells: readonly Spell[], id: string): Spell[] {
  return spells.filter((spell) => spell.id !== id);
}

// Matched by slug, like the rules match spells, so the same spell from another pack counts as held.
export function holdsSpell(spells: readonly Spell[], slug: string): boolean {
  return spells.some((spell) => spell.libraryRef !== null && slugOfId(spell.libraryRef.entryId) === slug);
}
