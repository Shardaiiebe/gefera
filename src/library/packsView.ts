import type { TFunction } from 'i18next';
import type { Campaign } from '@/domain/campaign';
import {
  CORE_PACK_IDS,
  isCorePackId,
  type HomebrewPack,
  type LibraryEntry,
  type OptionalRule,
  type PackFile,
  type PackHeader,
} from '@/domain/pack';
import { planImport, type ImportRefusal } from '@/domain/packImport';

function coreRank(id: string): number {
  return isCorePackId(id) ? CORE_PACK_IDS.indexOf(id) : CORE_PACK_IDS.length;
}

export function sortPacks<T extends Pick<PackHeader, 'id' | 'name'>>(packs: readonly T[]): T[] {
  return [...packs].sort(
    (a, b) => coreRank(a.id) - coreRank(b.id) || a.name.localeCompare(b.name, 'en') || a.id.localeCompare(b.id, 'en'),
  );
}

export function entryCount(entries: readonly LibraryEntry[], packId: string): number {
  return entries.reduce((count, entry) => (entry.packId === packId ? count + 1 : count), 0);
}

export function packMeta(pack: PackHeader, count: number, t: TFunction): string {
  return t('library.packs.meta', {
    version: pack.version,
    edition: pack.edition,
    entries: t('library.packs.entries', { count }),
  });
}

export type PackOutcome =
  | { kind: 'refused'; reason: ImportRefusal }
  | { kind: 'installed' | 'removed'; name: string }
  | { kind: 'updated'; name: string; version: number };

export function packOutcomeText(outcome: PackOutcome, t: TFunction): string {
  switch (outcome.kind) {
    case 'refused':
      return t(`library.packs.refused.${outcome.reason}`);
    case 'installed':
      return t('library.packs.installed', { name: outcome.name });
    case 'removed':
      return t('library.packs.removed', { name: outcome.name });
    case 'updated':
      return t('library.packs.updated', { name: outcome.name, version: outcome.version });
  }
}

export function staleInstallOutcome(pack: PackFile, installedVersion: number | null): PackOutcome | null {
  const installed = installedVersion === null ? [] : [{ id: pack.id, version: installedVersion }];
  const plan = planImport({ ok: true, pack }, installed);
  return plan.kind === 'refused' ? { kind: 'refused', reason: plan.reason } : null;
}

export interface PackSwitch {
  id: string;
  name: string;
  on: boolean;
}

export interface CampaignPackRow extends PackSwitch {
  homebrew: boolean;
  rules: PackSwitch[];
}

type SwitchedPack = Pick<PackHeader, 'id' | 'name' | 'optionalRules'>;

function ruleSwitches(
  rules: readonly Pick<OptionalRule, 'id' | 'name'>[],
  campaign: Pick<Campaign, 'optionalRules'>,
): PackSwitch[] {
  return rules.map((rule) => ({ id: rule.id, name: rule.name, on: campaign.optionalRules.includes(rule.id) }));
}

export function coreRuleSwitches(
  corePacks: readonly Pick<PackHeader, 'optionalRules'>[],
  campaign: Pick<Campaign, 'optionalRules'>,
): PackSwitch[] {
  return ruleSwitches(corePacks.flatMap((pack) => pack.optionalRules), campaign);
}

export function campaignPackRows(
  packs: readonly SwitchedPack[],
  homebrewPacks: readonly Pick<HomebrewPack, 'id' | 'name'>[],
  campaign: Pick<Campaign, 'packIds' | 'optionalRules'>,
): CampaignPackRow[] {
  const imported = sortPacks(packs).map((pack) => {
    const on = campaign.packIds.includes(pack.id);
    return {
      id: pack.id,
      name: pack.name,
      on,
      homebrew: false,
      rules: on ? ruleSwitches(pack.optionalRules, campaign) : [],
    };
  });
  const homebrew = sortPacks(homebrewPacks).map((pack) => ({
    id: pack.id,
    name: pack.name,
    on: campaign.packIds.includes(pack.id),
    homebrew: true,
    rules: [],
  }));
  return [...imported, ...homebrew];
}

export function copyTargets(homebrewPacks: readonly HomebrewPack[], packId: string): HomebrewPack[] {
  return sortPacks(homebrewPacks.filter((pack) => pack.id !== packId));
}
