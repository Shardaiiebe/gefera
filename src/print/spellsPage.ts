import type { TFunction } from 'i18next';
import { sourceName } from '@/characters/automationText';
import type { Character } from '@/domain/character';
import { slugOfId, type Library } from '@/domain/library';
import { listSlugOf } from '@/domain/listSpells';
import type { LibraryEntryOf } from '@/domain/pack';
import type { Spell } from '@/domain/play';
import { holdsSpell } from '@/domain/spellInput';
import { componentNames } from '@/library/libraryView';
import type { Sheet, SpellcastingSource } from '@/rules/derive';
import { formatBonus } from '@/rules/format';
import { rowLineParts, spellLineSource } from '@/spells/spellLineText';
import { bookCountedFor, listRow, slotLines, spellGroups, spellLevelText, spellTags } from '@/spells/spellView';
import type { PrintInput } from './printInput';
import { boxRow, column, mark, row, section, text, type PrintCell, type PrintPage, type PrintRow, type PrintSection } from './sheetModel';

export function spellEntryOf(spell: Pick<Spell, 'libraryRef'>, library: Library | null): LibraryEntryOf<'spell'> | null {
  const entry = spell.libraryRef === null ? undefined : library?.get(spell.libraryRef);
  return entry?.type === 'spell' ? entry : null;
}

function classNames(sheet: Sheet, keys: readonly string[], t: TFunction): string {
  return keys.flatMap((key) => sheet.spellcasting.find((line) => line.key === key)?.name ?? []).join(t('automation.separator'));
}

// As on the Spells tab: in a multiclass a prepared spell names the class it counts for, any other its list's classes.
function listText(spell: Spell, sheet: Sheet | null, t: TFunction): string {
  if (sheet === null) {
    return '';
  }
  const slug = spell.libraryRef === null ? null : slugOfId(spell.libraryRef.entryId);
  const multiclass = sheet.spellcasting.filter((line) => line.prepared !== null).length > 1;
  const counted = multiclass && spell.prepared ? sheet.preparedFor.get(spell.id) : undefined;
  return classNames(sheet, counted === undefined ? (sheet.listSpells.find((candidate) => candidate.slug === slug)?.classes ?? []) : [counted], t);
}

// As on the Spells tab: a spellbook spell that counts for another class names that class instead of its source.
function fromText(spell: Spell, sheet: Sheet | null, t: TFunction): string {
  if (spell.source === null) {
    return listText(spell, sheet, t);
  }
  const derived = sheet === null ? undefined : sheet.spells.find((candidate) => candidate.id === spell.id);
  if (sheet === null || derived === undefined) {
    return '';
  }
  const counted = bookCountedFor(sheet, spell);
  return counted === null ? sourceName(derived.from, t) : classNames(sheet, [counted], t);
}

// Every spell the character can prepare, held or not, for the player to mark in pencil.
function printedSpells({ spells }: Character, sheet: Sheet | null): Spell[] {
  return [...spells, ...(sheet?.listSpells ?? []).filter(({ slug }) => !holdsSpell(spells, slug)).map(listRow)];
}

// The spell's line first, as on the Spells tab, then its tags and the player's notes.
function notesText(spell: Spell, { sheet, library, t }: PrintInput): string {
  const line = rowLineParts(sheet === null || library === null ? null : spellLineSource(spell, sheet, library), t);
  const tags = spellTags(spell, true)
    .filter((tag) => tag === 'concentration' || tag === 'ritual')
    .map((tag) => t(`spells.tags.${tag}`));
  const own = spell.notes
    .split(/\r?\n/)
    .map((note) => note.trim())
    .filter((note) => note !== '');
  return [...line, ...(tags.length === 0 ? [] : [tags.join(t('automation.namesSeparator'))]), ...own].join(t('automation.separator'));
}

// Preparing is a daily pencil choice, so only an always prepared spell comes marked.
function spellRow(spell: Spell, input: PrintInput): PrintRow {
  const { sheet, library, t } = input;
  const entry = spellEntryOf(spell, library)?.entry ?? null;
  const cells: PrintCell[] = [
    text(spell.name),
    text(fromText(spell, sheet, t)),
    text(entry?.castingTime ?? ''),
    text(entry?.range ?? ''),
    text(entry === null ? '' : componentNames(entry.components, t).join(t('automation.namesSeparator'))),
    text(entry?.duration ?? ''),
    text(notesText(spell, input)),
  ];
  return row(spell.level === 0 ? cells : [mark(spell.alwaysPrepared ? 'double' : 'empty'), ...cells]);
}

function spellTable(level: number, spells: readonly Spell[], input: PrintInput): PrintSection {
  const { t } = input;
  const columns = [
    column(t('print.columns.spell')),
    column(t('print.columns.source')),
    column(t('library.facts.castingTime')),
    column(t('library.facts.range')),
    column(t('library.facts.components')),
    column(t('library.facts.duration')),
    column(t('print.columns.notes')),
  ];
  return section(`spells:${String(level)}`, spellLevelText(level, t), [
    {
      kind: 'table',
      columns: level === 0 ? columns : [column(t('spells.prepared'), 'center'), ...columns],
      rows: spells.map((spell) => spellRow(spell, input)),
    },
  ]);
}

function countsText({ book, prepared, cantripsKnown, spellsKnown }: SpellcastingSource, t: TFunction): string {
  return [
    ...(book === null ? [] : [t('print.spells.book', { count: book.have })]),
    ...(prepared === null ? [] : [t('print.spells.prepares', { count: prepared.max })]),
    ...(cantripsKnown === null ? [] : [t('print.spells.cantrips', { count: cantripsKnown.max })]),
    ...(spellsKnown === null ? [] : [t('print.spells.known', { count: spellsKnown.max })]),
  ].join(t('automation.separator'));
}

function spellcasting(lines: readonly SpellcastingSource[], t: TFunction): PrintSection | null {
  if (lines.length === 0) {
    return null;
  }
  return section('spellcasting', t('print.spells.casting'), [
    {
      kind: 'table',
      columns: [
        column(t('print.columns.source')),
        column(t('print.columns.ability')),
        column(t('print.columns.attack'), 'end'),
        column(t('print.columns.saveDc'), 'end'),
        column(t('print.columns.spells')),
      ],
      rows: lines.map((line) =>
        row([text(line.name), text(t(`abilities.${line.ability}`)), text(formatBonus(line.attack)), text(String(line.dc)), text(countsText(line, t))]),
      ),
    },
  ]);
}

function slots({ character, t }: PrintInput): PrintSection | null {
  const rows = slotLines(character).flatMap(({ ref, level, max }) =>
    max > 0 ? [boxRow(ref === 'pact' ? t('print.spells.pact', { level }) : t('spells.level', { level }), max)] : [],
  );
  return rows.length === 0 ? null : section('slots', t('spells.slots'), [{ kind: 'boxes', rows }]);
}

function setSpellName(id: string, spells: readonly Spell[], library: Library | null): string | null {
  const held = spells.find((spell) => spell.id === id);
  if (held !== undefined) {
    return held.name;
  }
  const slug = listSlugOf(id);
  return (slug === null ? undefined : library?.bySlug('spell', slug))?.entry.name ?? null;
}

function sets({ character: { spellSets, spells }, library, t }: PrintInput): PrintSection | null {
  if (spellSets.length === 0) {
    return null;
  }
  const items = spellSets.map((set) => {
    const names = set.spellIds.flatMap((id) => setSpellName(id, spells, library) ?? []);
    return { text: set.name, detail: names.length === 0 ? null : names.join(t('automation.namesSeparator')) };
  });
  return section('sets', t('automation.sets.title'), [{ kind: 'list', title: null, items }]);
}

export function spellsPage(input: PrintInput): PrintPage | null {
  const { character, sheet, t } = input;
  const sections = [
    spellcasting(sheet?.spellcasting ?? [], t),
    slots(input),
    ...spellGroups(printedSpells(character, sheet)).map((group) => spellTable(group.level, group.spells, input)),
  ].filter((candidate) => candidate !== null);
  if (sections.length === 0) {
    return null;
  }
  const spellSets = sets(input);
  return { id: 'spells', title: t('print.pages.spells'), sections: spellSets === null ? sections : [...sections, spellSets] };
}
