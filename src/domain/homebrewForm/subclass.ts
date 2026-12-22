import { parseNumberField } from '../characterInput';
import { parseEffectList } from '../effectForm';
import type { Effect, SpellGrant } from '../effects';
import { textFromBlocks } from '../homebrewText';
import { PACK_LIMITS, type SubclassEntry } from '../pack';
import { spellcastingFields } from './class';
import { FEATURE_LEVEL } from '../packSchema';
import { blankSpellcastingForm, parseSpellcastingForm, spellcastingFormFrom, type SpellcastingForm } from './spellcastingForm';
import {
  entryBase,
  issuesOf,
  made,
  parseDescription,
  parseName,
  parseOptionalText,
  refused,
  type HomebrewField,
  type HomebrewFormIssues,
  type HomebrewRow,
  type HomebrewStamp,
  type Parsed,
  type RowField,
} from './shared';

interface AlwaysPreparedRow {
  spell: string;
  from: string;
}

// `class`: the slug of the class it belongs to. `title`: the full name ("Trickery Domain"), empty for the name.
export interface SubclassHomebrewForm {
  type: 'subclass';
  name: string;
  title: string;
  class: string | null;
  spellcasting: SpellcastingForm;
  alwaysPrepared: AlwaysPreparedRow[];
  expanded: string[];
  // The others: the two effects the rows above stand for go back on Save where they were (`rowsAt`).
  effects: Effect[];
  rowsAt: { always: number | null; expanded: number | null };
  description: string;
}

export const ALWAYS_PREPARED_MAX = PACK_LIMITS.spellsPerEffectMax;
export const EXPANDED_MAX = PACK_LIMITS.spellListMax;

// A subclass casts as a third caster from its 3rd level (Eldritch Knight, Arcane Trickster).
function blankSubclassSpellcasting(): SpellcastingForm {
  return blankSpellcastingForm('third', 3);
}

export function alwaysField(index: number): RowField {
  return `always.${String(index)}`;
}

export function subclassFields(form: SubclassHomebrewForm): HomebrewField[] {
  return [
    'name',
    'title',
    'ownerClass',
    ...spellcastingFields(form.spellcasting),
    ...form.alwaysPrepared.map((_, index) => alwaysField(index)),
    'always.add',
    'effects',
    'description',
  ];
}

export function blankSubclassForm(): SubclassHomebrewForm {
  return {
    type: 'subclass',
    name: '',
    title: '',
    class: null,
    spellcasting: blankSubclassSpellcasting(),
    alwaysPrepared: [],
    expanded: [],
    effects: [],
    rowsAt: { always: null, expanded: null },
    description: '',
  };
}

type SpellsEffect = Extract<Effect, { kind: 'spells' }>;
type SpellListEffect = Extract<Effect, { kind: 'spellList' }>;

const isPlainGrant = (grant: SpellGrant) => grant.prepared === 'always' && grant.freeCasts === undefined && grant.castLevel === undefined;

// The effect the always prepared rows stand for: always prepared spells cast with the class's ability, as the book
// domains have them.
function isAlwaysPrepared(effect: Effect): effect is SpellsEffect {
  return effect.kind === 'spells' && effect.ability === 'spellcasting' && effect.from === undefined && effect.spells.every(isPlainGrant);
}

// The effect the expanded rows stand for: spells added to the class's list. One adding whole lists is an Effects card.
function isExpandedList(effect: Effect): effect is SpellListEffect {
  return effect.kind === 'spellList' && effect.from === undefined && effect.lists === undefined;
}

const indexOrNull = (index: number) => (index === -1 ? null : index);

export function subclassFormFrom(entry: SubclassEntry): SubclassHomebrewForm {
  const alwaysAt = entry.effects.findIndex(isAlwaysPrepared);
  const expandedAt = entry.effects.findIndex(isExpandedList);
  const always = entry.effects.find(isAlwaysPrepared);
  return {
    type: 'subclass',
    name: entry.name,
    title: entry.title === entry.name ? '' : entry.title,
    class: entry.class,
    spellcasting: spellcastingFormFrom(entry.spellcasting, entry.class, blankSubclassSpellcasting()),
    alwaysPrepared: (always?.spells ?? []).map((grant) => ({ spell: grant.spell, from: grant.from === undefined ? '' : String(grant.from) })),
    expanded: [...(entry.effects.find(isExpandedList)?.spells ?? [])],
    effects: entry.effects.filter((_, index) => index !== alwaysAt && index !== expandedAt),
    rowsAt: { always: indexOrNull(alwaysAt), expanded: indexOrNull(expandedAt) },
    description: textFromBlocks(entry.text),
  };
}

interface RowEffect {
  effect: Effect | null;
  at: number | null;
  isIt: (effect: Effect) => boolean;
}

// Each row effect goes back where it was and a new one last, so no other effect's index moves: a granted spell's id
// holds its effect's index. It always goes before another effect of its shape, so the rows edit it again next time.
function withRowEffects(others: readonly Effect[], rows: readonly RowEffect[]): Effect[] {
  const effects = [...others];
  for (const { effect, at, isIt } of [...rows].sort((a, b) => (a.at ?? Number.MAX_SAFE_INTEGER) - (b.at ?? Number.MAX_SAFE_INTEGER))) {
    if (effect === null) {
      continue;
    }
    const sameShape = effects.findIndex(isIt);
    effects.splice(Math.min(at ?? effects.length, sameShape === -1 ? effects.length : sameShape), 0, effect);
  }
  return effects;
}

// The Effects group's room: a pack's limit less the effects the rows write.
export function subclassEffectsMax(form: SubclassHomebrewForm): number {
  return PACK_LIMITS.effectsMax - [form.alwaysPrepared, form.expanded].filter((rows) => rows.length > 0).length;
}

type GrantsResult = { ok: true; grants: SpellGrant[] } | { ok: false; issues: HomebrewFormIssues };

// An empty level is from the subclass's first level.
function parseAlwaysPrepared(rows: readonly AlwaysPreparedRow[]): GrantsResult {
  const issues: HomebrewFormIssues = {};
  const grants: SpellGrant[] = [];
  rows.forEach((row, index) => {
    const from = row.from.trim() === '' ? null : parseNumberField(row.from, FEATURE_LEVEL);
    if (from !== null && !from.ok) {
      issues[alwaysField(index)] = from.issue;
    } else {
      grants.push({ spell: row.spell, ...(from === null ? {} : { from: from.value }), prepared: 'always' });
    }
  });
  return Object.keys(issues).length > 0 ? { ok: false, issues } : { ok: true, grants };
}

export function parseSubclassForm(form: SubclassHomebrewForm, stamp: HomebrewStamp, kept: SubclassEntry | null): Parsed<HomebrewRow<'subclass'>> {
  const results = {
    name: parseName(form.name),
    title: parseOptionalText(form.title, PACK_LIMITS.nameMaxLength),
    effects: parseEffectList(form.effects, 'subclass'),
    description: parseDescription(form.description),
  };
  const spellcasting = parseSpellcastingForm(form.spellcasting, form.class ?? '');
  const always = parseAlwaysPrepared(form.alwaysPrepared);
  const { name, title, effects: listed, description } = results;
  if (!name.ok || !title.ok || !listed.ok || !description.ok || !spellcasting.ok || !always.ok || form.class === null) {
    return refused({
      ...issuesOf(results),
      ...(form.class === null ? { ownerClass: { kind: 'noClass' } } : {}),
      ...(spellcasting.ok ? {} : spellcasting.issues),
      ...(always.ok ? {} : always.issues),
    });
  }
  const base = entryBase(stamp, name.value, description.value, kept);
  const alwaysEffect: SpellsEffect | null = always.grants.length === 0 ? null : { kind: 'spells', ability: 'spellcasting', spells: always.grants };
  const expandedEffect: SpellListEffect | null = form.expanded.length === 0 ? null : { kind: 'spellList', spells: [...form.expanded] };
  const effects = withRowEffects(listed.value, [
    { effect: alwaysEffect, at: form.rowsAt.always, isIt: isAlwaysPrepared },
    { effect: expandedEffect, at: form.rowsAt.expanded, isIt: isExpandedList },
  ]);
  if (effects.length > PACK_LIMITS.effectsMax) {
    return refused({ 'always.add': { kind: 'tooMany', max: PACK_LIMITS.effectsMax } });
  }
  return made('subclass', stamp, {
    ...base,
    effects,
    class: form.class,
    title: title.value ?? name.value,
    spellcasting: spellcasting.spellcasting,
  });
}
