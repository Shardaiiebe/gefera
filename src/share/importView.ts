import type { TFunction } from 'i18next';
import { listed } from '@/characters/automationText';
import type { CharacterFileRejection } from '@/domain/characterFile';
import type { ImportFacts } from '@/domain/characterImport';

const REFUSALS = {
  invalid: 'share.import.refused.invalid',
  'newer-version': 'share.import.refused.newerVersion',
  'too-large': 'share.import.refused.tooLarge',
  backup: 'share.import.refused.backup',
  pack: 'share.import.refused.pack',
} as const satisfies Record<CharacterFileRejection, string>;

export function fileRefusalText(reason: CharacterFileRejection, t: TFunction): string {
  return t(REFUSALS[reason]);
}

function contentLines(facts: ImportFacts, t: TFunction): string[] {
  const parts = [
    ...(facts.items > 0 ? [t('share.import.itemCount', { count: facts.items })] : []),
    ...(facts.notes > 0 ? [t('share.import.noteCount', { count: facts.notes })] : []),
    ...(facts.companions > 0 ? [t('share.import.companionCount', { count: facts.companions })] : []),
  ];
  return parts.length === 0 ? [] : [t('share.import.with', { parts: listed(parts, t) })];
}

export function importLines(facts: ImportFacts, t: TFunction): string[] {
  const { name } = facts;
  const campaign = facts.campaignName;
  return [
    t('share.import.joins', { name, campaign }),
    ...contentLines(facts, t),
    ...facts.newPacks.map((pack) => t('share.import.newPack', { name: pack.name, count: pack.entries })),
    ...facts.addedTo.map((pack) => t('share.import.addedTo', { name: pack.name, count: pack.entries })),
    ...(facts.keptEntries > 0 ? [t('share.import.kept', { count: facts.keptEntries })] : []),
    ...(facts.lacking.length > 0
      ? [
          t('share.import.lacks', { names: listed(facts.lacking, t) }),
          t('share.import.lacksAfter', { count: facts.lacking.length }),
        ]
      : []),
    ...(facts.switchOn.length > 0
      ? [
          t('share.import.switchOn', {
            names: facts.switchOn.join(t('share.import.namesSeparator')),
            count: facts.switchOn.length,
          }),
        ]
      : []),
    ...(facts.nameTaken ? [t('share.import.nameTaken', { name, campaign })] : []),
  ];
}
