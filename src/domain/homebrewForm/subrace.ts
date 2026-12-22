import type { FieldResult } from '../characterInput';
import { parseEffectList } from '../effectForm';
import type { Effect, EffectKind, Size, SubraceReplaces } from '../effects';
import { textFromBlocks } from '../homebrewText';
import type { SubraceEntry } from '../pack';
import { REPLACES_MAX } from './replacesForm';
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

export interface SubraceHomebrewForm {
  type: 'subrace';
  name: string;
  parent: SubraceEntry['parent'] | null;
  size: Size | '';
  replacesEffects: EffectKind[];
  replacesFeatures: string[];
  effects: Effect[];
  description: string;
}

export const SUBRACE_FIELDS = ['name', 'parent', 'replacesFeatures', 'effects', 'description'] as const satisfies readonly HomebrewField[];

export function blankSubraceForm(): SubraceHomebrewForm {
  return { type: 'subrace', name: '', parent: null, size: '', replacesEffects: [], replacesFeatures: [], effects: [], description: '' };
}

export function subraceFormFrom(subrace: SubraceEntry): SubraceHomebrewForm {
  return {
    type: 'subrace',
    name: subrace.name,
    parent: { ...subrace.parent },
    size: subrace.size ?? '',
    replacesEffects: [...(subrace.replaces?.effects ?? [])],
    replacesFeatures: [...(subrace.replaces?.features ?? [])],
    effects: [...subrace.effects],
    description: textFromBlocks(subrace.text),
  };
}

function parseTraits(traits: readonly string[]): FieldResult<string[]> {
  return traits.length > REPLACES_MAX
    ? { ok: false, issue: { kind: 'tooMany', max: REPLACES_MAX } }
    : { ok: true, value: [...traits] };
}

function replacesOf(effects: readonly EffectKind[], features: readonly string[]): { replaces?: SubraceReplaces } {
  const replaces: SubraceReplaces = {
    ...(effects.length === 0 ? {} : { effects: [...effects] }),
    ...(features.length === 0 ? {} : { features: [...features] }),
  };
  return Object.keys(replaces).length === 0 ? {} : { replaces };
}

export function parseSubraceForm(
  form: SubraceHomebrewForm,
  stamp: HomebrewStamp,
  kept: SubraceEntry | null,
): Parsed<HomebrewRow<'subrace'>> {
  const results = {
    name: parseName(form.name),
    replacesFeatures: parseTraits(form.replacesFeatures),
    effects: parseEffectList(form.effects, 'subrace'),
    description: parseDescription(form.description),
  };
  const { name, replacesFeatures, effects, description } = results;
  if (!name.ok || !replacesFeatures.ok || !effects.ok || !description.ok || form.parent === null) {
    return refused({ ...issuesOf(results), ...(form.parent === null ? { parent: { kind: 'noParent' } } : {}) });
  }
  return made('subrace', stamp, {
    ...entryBase(stamp, name.value, description.value, kept),
    effects: effects.value,
    parent: { ...form.parent },
    size: form.size === '' ? null : form.size,
    ...replacesOf(form.replacesEffects, replacesFeatures.value),
  });
}
