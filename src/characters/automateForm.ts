import { choicePickCount, grantsOf } from '@/creation/draftBuild';
import { applyChange, type ChangeContext } from '@/domain/applyChange';
import type { Build, Character, ManualToggle } from '@/domain/character';
import { ownerPart } from '@/domain/draft';
import { slugOf, subraceChain, subraceLevels, subracesUnder, type Library } from '@/domain/library';
import { libraryRefOf, type EntryType, type LibraryEntry, type LibraryEntryOf } from '@/domain/pack';
import { derive, type OpenChoice, type Sheet } from '@/rules/derive';
import { alsoFrom } from '@/rules/deriveProficiencies';

// Entry ids, an empty string for none, and the race text the sheet shows now.
export interface AutomateForm {
  raceText: string;
  race: string;
  subrace: string;
  background: string;
  classes: { class: string; subclass: string }[];
}

const nameKey = (name: string) => name.trim().toLocaleLowerCase('en');

export function entriesOfType<T extends EntryType>(entries: readonly LibraryEntry[], type: T): LibraryEntryOf<T>[] {
  return entries
    .filter((entry): entry is LibraryEntryOf<T> => entry.type === type)
    .sort((a, b) => a.entry.name.localeCompare(b.entry.name, 'en') || a.id.localeCompare(b.id, 'en'));
}

// The subraces under the race or subrace with this id.
export function subracesOf(entries: readonly LibraryEntry[], parentId: string): LibraryEntryOf<'subrace'>[] {
  const parent = entries.find((entry) => entry.id === parentId);
  return parent?.type === 'race' || parent?.type === 'subrace' ? subracesUnder(entriesOfType(entries, 'subrace'), parent) : [];
}

function subraceChainOf(entries: readonly LibraryEntry[], subraceId: string): LibraryEntryOf<'subrace'>[] {
  const subrace = entries.find((entry) => entry.id === subraceId);
  return subrace?.type === 'subrace'
    ? subraceChain(subrace, (slug) => entries.find((entry): entry is LibraryEntryOf<'subrace'> => entry.type === 'subrace' && slugOf(entry) === slug))
    : [];
}

interface SubraceRow {
  parent: LibraryEntryOf<'race' | 'subrace'>;
  options: LibraryEntryOf<'subrace'>[];
  // An entry id, an empty string for none, or null when the subrace is stored but this row leads to none of it.
  picked: string | null;
  // The id picking none stores.
  none: string;
}

// The subraces under the race, then under each picked subrace that has subraces of its own.
export function subraceRows(entries: readonly LibraryEntry[], form: Pick<AutomateForm, 'race' | 'subrace'>): SubraceRow[] {
  const race = entries.find((entry) => entry.id === form.race);
  if (race?.type !== 'race') {
    return [];
  }
  const chain = form.subrace === '' ? null : subraceChainOf(entries, form.subrace);
  return subraceLevels(race, chain, (parent) => subracesOf(entries, parent.id)).map(({ parent, options, picked, none }) => ({
    parent,
    options,
    picked: picked === 'notFound' ? null : (picked?.id ?? ''),
    none: none?.id ?? '',
  }));
}

export function subclassesOf(entries: readonly LibraryEntry[], classId: string): LibraryEntryOf<'subclass'>[] {
  const cls = entries.find((entry) => entry.id === classId);
  return cls === undefined ? [] : entriesOfType(entries, 'subclass').filter((subclass) => subclass.entry.class === slugOf(cls));
}

function idNamed(entries: readonly LibraryEntry[], name: string): string {
  return entries.find((entry) => nameKey(entry.entry.name) === nameKey(name))?.id ?? '';
}

// Starts from what the hand-entered sheet says: a race or subrace and the class rows by name.
export function automateFormFrom(character: Pick<Character, 'race' | 'classes'>, entries: readonly LibraryEntry[]): AutomateForm {
  const subrace = entriesOfType(entries, 'subrace').find((entry) => nameKey(entry.entry.name) === nameKey(character.race));
  const parent = subrace === undefined ? undefined : subraceChainOf(entries, subrace.id)[0]?.entry.parent;
  const race =
    parent?.type === 'race'
      ? (entriesOfType(entries, 'race').find((entry) => slugOf(entry) === parent.slug)?.id ?? '')
      : idNamed(entriesOfType(entries, 'race'), character.race);
  return {
    raceText: character.race.trim(),
    race,
    subrace: race === '' ? '' : (subrace?.id ?? ''),
    background: '',
    classes: character.classes.map((row) => ({ class: idNamed(entriesOfType(entries, 'class'), row.name), subclass: '' })),
  };
}

export type AutomatedToggle = Extract<ManualToggle, { to: 'automated' }>;

export type AutomateResult = { ok: true; toggle: AutomatedToggle } | { ok: false; missingClasses: number[] };

export function parseAutomateForm(form: AutomateForm, entries: readonly LibraryEntry[]): AutomateResult {
  const refOf = (id: string) => {
    const entry = id === '' ? undefined : entries.find((candidate) => candidate.id === id);
    return entry === undefined ? null : libraryRefOf(entry);
  };
  const missingClasses = form.classes.flatMap((row, index) => (refOf(row.class) === null ? [index] : []));
  if (missingClasses.length > 0) {
    return { ok: false, missingClasses };
  }
  const race = refOf(form.race);
  const named = [entries.find((entry) => entry.id === form.race), ...subraceChainOf(entries, form.subrace)].map((entry) => nameKey(entry?.entry.name ?? ''));
  const text = nameKey(form.raceText);
  const fits = race === null || named.some((name) => name !== '' && text.includes(name));
  const label = text === '' || named.includes(text) || !fits ? null : form.raceText;
  return {
    ok: true,
    toggle: {
      to: 'automated',
      race: race === null ? null : { race, subrace: refOf(form.subrace), label },
      background: refOf(form.background),
      classes: form.classes.flatMap((row) => {
        const cls = refOf(row.class);
        return cls === null ? [] : [{ class: cls, subclass: refOf(row.subclass), spellsKnown: [] }];
      }),
      picks: {},
    },
  };
}

export interface FillInStep {
  build: Build;
  sheet: Sheet;
}

// The build and sheet the toggle would make, for the picks step.
export function fillInStep(character: Character, toggle: AutomatedToggle, context: ChangeContext): FillInStep | null {
  const { build, ...automated } = applyChange(character, { field: 'manualToggle', value: toggle }, context);
  return build === null ? null : { build, sheet: derive({ ...automated, build }, context.library, context.items) };
}

const PART_ORDER = ['basics', 'background', 'class'] as const;

// The choices of the entries filled in and of the feats they pick, in the order the first step asks for the entries,
// then each class's cantrips and spells known from `start`, the choices open before any pick, so they stay listed once
// complete.
export function fillInChoices({ build, sheet }: FillInStep, start: readonly OpenChoice[], library: Library): OpenChoice[] {
  const owned = PART_ORDER.flatMap((part) =>
    sheet.allChoices.filter((choice) => choice.count > 0 && ownerPart(build, choice.source.id, sheet.allChoices) === part),
  );
  const classSpells = start
    .filter((choice) => choice.classSpells !== null)
    .map((choice) => {
      const cantrips = choice.classSpells === 'cantrips';
      const known = build.classes.find((buildClass) => buildClass.class.entryId === choice.classId)?.spellsKnown ?? [];
      const picked = known.filter((slug) => {
        const level = library.bySlug('spell', slug)?.entry.level;
        return level !== undefined && (level === 0) === cantrips;
      });
      return { ...choice, picked };
    });
  return [...owned, ...classSpells];
}

export function picksOver(choices: readonly OpenChoice[], build: Build, library: Library): boolean {
  const grants = grantsOf(build, library);
  return choices.some((choice) => choicePickCount(choice, alsoFrom(choice, grants)).over > 0);
}

// The picks of a build the step changed, carried by the toggle so the build starts with them.
export function withStepPicks(toggle: AutomatedToggle, build: Pick<Build, 'picks' | 'classes'>): AutomatedToggle {
  return {
    ...toggle,
    picks: build.picks,
    classes: toggle.classes.map((row, index) => ({ ...row, spellsKnown: build.classes[index]?.spellsKnown ?? row.spellsKnown })),
  };
}
