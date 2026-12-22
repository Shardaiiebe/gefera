import { parseEffectList } from '../effectForm';
import type { Effect } from '../effects';
import { textFromBlocks } from '../homebrewText';
import { PACK_LIMITS, type FeatEntry } from '../pack';
import { replacesFields, parseReplaces } from './replacesForm';
import { blankRequirementForm, parseRequirementForm, REQUIREMENT_FIELDS, requirementFormFrom, type RequirementForm } from './requirementForm';
import {
  entryBase,
  issuesOf,
  made,
  parseDescription,
  parseName,
  parseOptionalText,
  refused,
  slugOfStamp,
  type HomebrewField,
  type HomebrewRow,
  type HomebrewStamp,
  type Parsed,
} from './shared';

export interface FeatHomebrewForm {
  type: 'feat';
  name: string;
  prerequisite: string;
  requires: RequirementForm;
  repeatable: boolean;
  replaces: string[];
  effects: Effect[];
  description: string;
}

export function featFields(form: FeatHomebrewForm): HomebrewField[] {
  return ['name', 'prerequisite', ...REQUIREMENT_FIELDS, ...replacesFields(form.replaces), 'effects', 'description'];
}

export function blankFeatForm(): FeatHomebrewForm {
  return { type: 'feat', name: '', prerequisite: '', requires: blankRequirementForm(), repeatable: false, replaces: [], effects: [], description: '' };
}

export function featFormFrom(feat: FeatEntry): FeatHomebrewForm {
  return {
    type: 'feat',
    name: feat.name,
    prerequisite: feat.prerequisite ?? '',
    requires: requirementFormFrom(feat.requires),
    repeatable: feat.repeatable === true,
    replaces: [...(feat.replaces ?? [])],
    effects: [...feat.effects],
    description: textFromBlocks(feat.text),
  };
}

// An unticked Repeatable stays as the entry had it: false, or left out.
function repeatableOf(form: FeatHomebrewForm, kept: FeatEntry | null): { repeatable?: boolean } {
  if (form.repeatable) {
    return { repeatable: true };
  }
  return kept?.repeatable === false ? { repeatable: false } : {};
}

export function parseFeatForm(form: FeatHomebrewForm, stamp: HomebrewStamp, kept: FeatEntry | null): Parsed<HomebrewRow<'feat'>> {
  const results = {
    name: parseName(form.name),
    prerequisite: parseOptionalText(form.prerequisite, PACK_LIMITS.textMaxLength),
    effects: parseEffectList(form.effects, 'feat'),
    description: parseDescription(form.description),
  };
  const requires = parseRequirementForm(form.requires, kept?.requires ?? null);
  const replaces = parseReplaces(form.replaces, { slug: slugOfStamp(stamp, 'feat'), name: form.name });
  const { name, prerequisite, effects, description } = results;
  if (!name.ok || !prerequisite.ok || !effects.ok || !description.ok || !requires.ok || !replaces.ok) {
    return refused({
      ...issuesOf(results),
      ...(requires.ok ? {} : requires.issues),
      ...(replaces.ok ? {} : replaces.issues),
    });
  }
  return made('feat', stamp, {
    ...entryBase(stamp, name.value, description.value, kept),
    effects: effects.value,
    prerequisite: prerequisite.value,
    requires: requires.requirement,
    ...replaces.replaces,
    ...repeatableOf(form, kept),
  });
}
