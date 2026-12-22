import { parseNumberField } from '../characterInput';
import { parseEffectList } from '../effectForm';
import type { Effect } from '../effects';
import { textFromBlocks } from '../homebrewText';
import type { FeatureEntry, LibraryEntry } from '../pack';
import { FEATURE_LEVEL } from '../packSchema';
import { parseReplaces, replacesFields } from './replacesForm';
import { blankRequirementForm, parseRequirementForm, REQUIREMENT_FIELDS, requirementFormFrom, type RequirementForm } from './requirementForm';
import {
  entryBase,
  issuesOf,
  made,
  NONE,
  parseDescription,
  parseName,
  refused,
  slugOfStamp,
  type HomebrewField,
  type HomebrewRow,
  type HomebrewStamp,
  type Parsed,
} from './shared';
import { ownerOptions } from './owners';

export type FeatureOwnerType = FeatureEntry['owner']['type'];

export interface FeatureHomebrewForm {
  type: 'feature';
  name: string;
  ownerType: FeatureOwnerType;
  owner: string;
  level: string;
  parent: string | null;
  requires: RequirementForm;
  replaces: string[];
  effects: Effect[];
  description: string;
}

// A class or subclass feature comes at a level; the others have none.
export function isLevelled(ownerType: FeatureOwnerType): boolean {
  return ownerType === 'class' || ownerType === 'subclass';
}

export function featureFields(form: FeatureHomebrewForm): HomebrewField[] {
  return ['name', 'level', ...REQUIREMENT_FIELDS, ...replacesFields(form.replaces), 'effects', 'description'];
}

export function blankFeatureForm(entries: readonly LibraryEntry[]): FeatureHomebrewForm {
  return {
    type: 'feature',
    name: '',
    ownerType: 'class',
    owner: ownerOptions(entries, 'class')[0]?.slug ?? '',
    level: '',
    parent: null,
    requires: blankRequirementForm(),
    replaces: [],
    effects: [],
    description: '',
  };
}

// A new feature of a class or subclass at one of its levels, as Add feature on its page starts it.
export function featureFormAt(owner: FeatureEntry['owner'], level: number): FeatureHomebrewForm {
  return { ...blankFeatureForm([]), ownerType: owner.type, owner: owner.slug, level: String(level) };
}

export function featureFormFrom(feature: FeatureEntry): FeatureHomebrewForm {
  return {
    type: 'feature',
    name: feature.name,
    ownerType: feature.owner.type,
    owner: feature.owner.slug,
    level: feature.level === null ? '' : String(feature.level),
    parent: feature.parent,
    requires: requirementFormFrom(feature.requires),
    replaces: [...(feature.replaces ?? [])],
    effects: [...feature.effects],
    description: textFromBlocks(feature.text),
  };
}

export function parseFeatureForm(
  form: FeatureHomebrewForm,
  stamp: HomebrewStamp,
  kept: FeatureEntry | null,
): Parsed<HomebrewRow<'feature'>> {
  const results = {
    name: parseName(form.name),
    level: isLevelled(form.ownerType) ? parseNumberField(form.level, FEATURE_LEVEL) : NONE,
    effects: parseEffectList(form.effects, 'feature'),
    description: parseDescription(form.description),
  };
  const requires = parseRequirementForm(form.requires, kept?.requires ?? null);
  const replaces = parseReplaces(form.replaces, { slug: slugOfStamp(stamp, 'feature'), name: form.name });
  const { name, level, effects, description } = results;
  if (!name.ok || !level.ok || !effects.ok || !description.ok || !requires.ok || !replaces.ok || form.owner === '') {
    return refused(
      { ...issuesOf(results), ...(requires.ok ? {} : requires.issues), ...(replaces.ok ? {} : replaces.issues) },
      form.owner === '' ? 'noOwner' : null,
    );
  }
  return made('feature', stamp, {
    ...entryBase(stamp, name.value, description.value, kept),
    effects: effects.value,
    owner: { type: form.ownerType, slug: form.owner },
    level: level.value,
    parent: form.parent,
    requires: requires.requirement,
    ...replaces.replaces,
  });
}
