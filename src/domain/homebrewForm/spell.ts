import { textFromBlocks } from '../homebrewText';
import { PACK_LIMITS, type SpellEntry } from '../pack';
import {
  entryBase,
  issuesOf,
  parseDescription,
  parseName,
  parseOptionalText,
  parseRequiredText,
  refused,
  made,
  type HomebrewField,
  type HomebrewStamp,
  type HomebrewRow,
  type Parsed,
} from './shared';
import { blankSpellLineForm, parseSpellLine, spellLineFields, spellLineFormFrom, type SpellLineForm } from './spellLineForm';
import { blankSummonsForm, parseSummons, summonsFields, summonsFormFrom, type SummonsForm } from './summonsForm';

export interface SpellHomebrewForm {
  type: 'spell';
  name: string;
  level: number;
  school: SpellEntry['school'];
  castingTime: string;
  range: string;
  duration: string;
  verbal: boolean;
  somatic: boolean;
  material: string;
  concentration: boolean;
  ritual: boolean;
  classes: string[];
  line: SpellLineForm;
  summons: SummonsForm;
  description: string;
}

export function spellFields(form: SpellHomebrewForm): HomebrewField[] {
  return ['name', 'level', 'castingTime', 'range', 'duration', 'material', ...spellLineFields(form.line), ...summonsFields(form.summons), 'description'];
}

export function blankSpellForm(): SpellHomebrewForm {
  return {
    type: 'spell',
    name: '',
    level: 1,
    school: 'abjuration',
    castingTime: '',
    range: '',
    duration: '',
    verbal: false,
    somatic: false,
    material: '',
    concentration: false,
    ritual: false,
    classes: [],
    line: blankSpellLineForm(),
    summons: blankSummonsForm(),
    description: '',
  };
}

export function spellFormFrom(spell: SpellEntry): SpellHomebrewForm {
  return {
    type: 'spell',
    name: spell.name,
    level: spell.level,
    school: spell.school,
    castingTime: spell.castingTime,
    range: spell.range,
    duration: spell.duration,
    verbal: spell.components.verbal,
    somatic: spell.components.somatic,
    material: spell.components.material ?? '',
    concentration: spell.concentration,
    ritual: spell.ritual,
    classes: [...spell.classes],
    line: spellLineFormFrom(spell),
    summons: summonsFormFrom(spell.summons),
    description: textFromBlocks(spell.text),
  };
}

export function parseSpellForm(form: SpellHomebrewForm, stamp: HomebrewStamp, kept: SpellEntry | null): Parsed<HomebrewRow<'spell'>> {
  const results = {
    name: parseName(form.name),
    castingTime: parseRequiredText(form.castingTime, PACK_LIMITS.shortTextMaxLength),
    range: parseRequiredText(form.range, PACK_LIMITS.shortTextMaxLength),
    duration: parseRequiredText(form.duration, PACK_LIMITS.shortTextMaxLength),
    material: parseOptionalText(form.material, PACK_LIMITS.materialMaxLength),
    description: parseDescription(form.description),
  };
  const line = parseSpellLine(form.line, form.level);
  const summons = parseSummons(form.summons);
  const { name, castingTime, range, duration, material, description } = results;
  const tooManyClasses = form.classes.length > PACK_LIMITS.referencesMax;
  if (!name.ok || !castingTime.ok || !range.ok || !duration.ok || !material.ok || !description.ok || !line.ok || !summons.ok || tooManyClasses) {
    return refused({ ...issuesOf(results), ...(line.ok ? {} : line.issues), ...(summons.ok ? {} : summons.issues) }, tooManyClasses ? 'tooManyClasses' : null);
  }
  const entry: SpellEntry = {
    ...entryBase(stamp, name.value, description.value, kept),
    level: form.level,
    school: form.school,
    castingTime: castingTime.value,
    range: range.value,
    duration: duration.value,
    components: { verbal: form.verbal, somatic: form.somatic, material: material.value },
    concentration: form.concentration,
    ritual: form.ritual,
    classes: [...form.classes],
    ...line.line,
    ...(summons.summons === null ? {} : { summons: summons.summons }),
  };
  return made('spell', stamp, entry);
}
