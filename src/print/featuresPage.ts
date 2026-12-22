import type { TFunction } from 'i18next';
import { choiceText, featureGroups, invalidPickText, shownFeatures, unmetFeatureText } from '@/characters/automationText';
import { DETAIL_FIELDS, type Details } from '@/domain/character';
import { libraryOf, type Library } from '@/domain/library';
import type { Note } from '@/domain/note';
import { hasOwnerRow, type DerivedFeature, type Sheet } from '@/rules/derive';
import type { PrintInput } from './printInput';
import { entry, paragraphs, section, type PrintBlock, type PrintListItem, type PrintPage, type PrintSection } from './sheetModel';

const NO_LIBRARY = libraryOf([], []);

function featureItem(feature: DerivedFeature, library: Library, t: TFunction): PrintListItem {
  const details = [
    ...(feature.level === null ? [] : [t('automation.features.level', { level: feature.level })]),
    ...feature.notes.map((note) => t('automation.features.note', { label: note.label, value: note.value })),
    ...[unmetFeatureText(feature, library, t)].filter((unmet) => unmet !== null),
    ...feature.choices.flatMap((choice) => [choiceText(choice, library, t), ...choice.invalid.map((invalid) => invalidPickText(choice, invalid, library, t))]),
  ];
  return { text: feature.name, detail: details.length === 0 ? null : details.join(t('automation.separator')) };
}

// The Spells page lists a class's cantrips and spells, picked or still open, so a class card shown only for them goes.
function printedFeatures(features: readonly DerivedFeature[]): DerivedFeature[] {
  return shownFeatures(features).flatMap((feature) => {
    const choices = feature.choices.filter((choice) => choice.classSpells === null);
    if (choices.length === feature.choices.length) {
      return [feature];
    }
    return hasOwnerRow('class', feature.notes, choices) ? [{ ...feature, choices }] : [];
  });
}

function featureSections(sheet: Sheet, library: Library, t: TFunction): PrintSection[] {
  return featureGroups(printedFeatures(sheet.features), []).map((group) =>
    section(`features:${group.source.id}`, group.source.name, [
      { kind: 'list', title: null, items: group.features.map((feature) => featureItem(feature, library, t)) },
    ]),
  );
}

function details(values: Details, t: TFunction): PrintSection[] {
  const { backstory } = values;
  const fields = DETAIL_FIELDS.filter((field) => field !== 'backstory').map((field) => ({
    label: t(`automation.basics.fields.${field}`),
    value: values[field],
  }));
  // The filled ones print as text to read, the empty ones after them as blanks to fill in by hand.
  const filled = fields.filter(({ value }) => value.trim() !== '').map(({ label, value }) => entry(label, value, t));
  const blank = fields.filter(({ value }) => value.trim() === '');
  const blocks: PrintBlock[] = [
    ...(filled.length === 0 ? [] : [{ kind: 'entries' as const, entries: filled }]),
    ...(blank.length === 0 ? [] : [{ kind: 'fields' as const, fields: blank }]),
  ];
  return [
    section('details', t('automation.basics.details'), blocks),
    ...(backstory === '' ? [] : [section('backstory', t('automation.basics.fields.backstory'), [{ kind: 'text', blocks: paragraphs(backstory) }])]),
  ];
}

function notes(characterId: string, all: readonly Note[], t: TFunction): PrintSection | null {
  const blocks = all
    .filter((note) => note.about.kind === 'character' && note.about.id === characterId)
    .sort((a, b) => a.createdAt - b.createdAt)
    .flatMap((note): PrintBlock[] => {
      const lead = note.title === '' ? null : note.title;
      const body = paragraphs(note.text, lead);
      if (body.length > 0) {
        return [{ kind: 'text', blocks: body }];
      }
      return lead === null ? [] : [{ kind: 'text', blocks: [{ kind: 'paragraph', lead, text: '' }] }];
    });
  return blocks.length === 0 ? null : section('notes', t('sheet.notes'), blocks);
}

export function featuresPage({ character, sheet, library, notes: all, t }: PrintInput): PrintPage {
  return {
    id: 'features',
    title: t('print.pages.features'),
    sections: [
      ...(sheet === null ? [] : featureSections(sheet, library ?? NO_LIBRARY, t)),
      ...details(character.details, t),
      ...[notes(character.id, all, t)].filter((candidate) => candidate !== null),
    ],
  };
}
