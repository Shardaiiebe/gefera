import type { TFunction } from 'i18next';
import { featureGroups, shownFeatures, sourceName } from '@/characters/automationText';
import type { LibraryEntryOf } from '@/domain/pack';
import { entryFacts, entrySummary, nameLookup, sourceText, type NamedPack, type NameLookup } from '@/library/libraryView';
import { spellGroups } from '@/spells/spellView';
import type { PrintInput } from './printInput';
import { entry as printEntry, section, type PrintPage, type PrintSection } from './sheetModel';
import { spellEntryOf } from './spellsPage';

function spellSection(entry: LibraryEntryOf<'spell'>, nameOf: NameLookup, packs: readonly NamedPack[], t: TFunction): PrintSection {
  return section(
    `spell:${entry.id}`,
    entry.entry.name,
    [
      {
        kind: 'entries',
        entries: [...entryFacts(entry, t, nameOf).map((fact) => printEntry(fact.label, fact.value, t)), printEntry(t('print.details.source'), sourceText(entry, packs, t), t)],
      },
      { kind: 'text', blocks: entry.entry.text },
    ],
    entrySummary(entry, t, nameOf),
  );
}

export function spellDetailsPage({ character, library, packs, t }: PrintInput): PrintPage | null {
  if (library === null) {
    return null;
  }
  const nameOf = nameLookup(library.entries);
  const entries = new Map<string, LibraryEntryOf<'spell'>>();
  for (const spell of spellGroups(character.spells).flatMap((group) => group.spells)) {
    const entry = spellEntryOf(spell, library);
    if (entry !== null && !entries.has(entry.id)) {
      entries.set(entry.id, entry);
    }
  }
  const sections = [...entries.values()].map((entry) => spellSection(entry, nameOf, packs, t));
  return sections.length === 0 ? null : { id: 'spellDetails', title: t('print.pages.spellDetails'), sections };
}

export function featureDetailsPage({ sheet, t }: PrintInput): PrintPage | null {
  if (sheet === null) {
    return null;
  }
  const sections = featureGroups(shownFeatures(sheet.features), [])
    .flatMap((group) => group.features)
    .filter((feature) => feature.text.length > 0)
    .map((feature, index) =>
      section(`feature:${String(index)}:${feature.id}`, feature.name, [{ kind: 'text', blocks: feature.text }], sourceName(feature.source, t)),
    );
  return sections.length === 0 ? null : { id: 'featureDetails', title: t('print.pages.featureDetails'), sections };
}
