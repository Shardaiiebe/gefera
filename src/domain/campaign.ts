import type { Name } from './name';
import { FEATS_RULE_ID, HOMEBREW_PACK_ID, PHB_PACK_ID, SRD_PACK_ID } from './pack';

export const LEVELLING = ['milestone', 'xp'] as const;

export type Levelling = (typeof LEVELLING)[number];

export interface Campaign {
  id: string;
  name: string;
  packIds: string[];
  optionalRules: string[];
  levelling: Levelling;
  // Darts without an attack (magic missile) share one roll, as in the 2014 rules, or roll one each.
  rollEachDart: boolean;
  createdAt: number;
  updatedAt: number;
}

export type CampaignV3 = Omit<Campaign, 'rollEachDart'>;

export type CampaignV2 = Omit<CampaignV3, 'levelling'>;

export type CampaignV1 = Omit<CampaignV2, 'packIds' | 'optionalRules'>;

export const CAMPAIGN_LIMITS = { packIdsMax: 100, optionalRulesMax: 100 } as const;

export const DEFAULT_OPTIONAL_RULES: readonly string[] = [FEATS_RULE_ID];

export function newCampaign({
  id,
  name,
  now,
  installedPackIds,
}: {
  id: string;
  name: Name;
  now: number;
  installedPackIds: readonly string[];
}): Campaign {
  return {
    id,
    name,
    packIds: installedPackIds.includes(PHB_PACK_ID) ? [PHB_PACK_ID] : [],
    optionalRules: [...DEFAULT_OPTIONAL_RULES],
    levelling: 'milestone',
    rollEachDart: false,
    createdAt: now,
    updatedAt: now,
  };
}

// The SRD was switched on per campaign then. The core rules are always on now, so the id is ignored.
export function upgradeCampaignV1(row: CampaignV1 & Partial<Pick<CampaignV2, 'packIds' | 'optionalRules'>>): CampaignV2 {
  return { ...row, packIds: row.packIds ?? [SRD_PACK_ID], optionalRules: row.optionalRules ?? [] };
}

export function upgradeCampaignV2(row: CampaignV2 & Partial<Pick<Campaign, 'levelling'>>): Campaign {
  return upgradeCampaignV3({ ...row, levelling: row.levelling ?? 'milestone' });
}

export function lacksRollEachDart(row: object): boolean {
  return !('rollEachDart' in row);
}

export function upgradeCampaignV3(row: CampaignV3 & Partial<Pick<Campaign, 'rollEachDart'>>): Campaign {
  return { ...row, rollEachDart: row.rollEachDart ?? false };
}

export function withLevelling(campaign: Campaign, levelling: Levelling, now: number): Campaign {
  return campaign.levelling === levelling ? campaign : { ...campaign, levelling, updatedAt: now };
}

export function withRollEachDart(campaign: Campaign, rollEachDart: boolean, now: number): Campaign {
  return campaign.rollEachDart === rollEachDart ? campaign : { ...campaign, rollEachDart, updatedAt: now };
}

export function withDefaultRules(campaign: Campaign): Campaign {
  const missing = DEFAULT_OPTIONAL_RULES.filter((rule) => !campaign.optionalRules.includes(rule));
  return missing.length === 0 ? campaign : { ...campaign, optionalRules: [...campaign.optionalRules, ...missing] };
}

// Homebrew was on in every campaign before it came in packs, so its first pack stays on.
export function withFirstHomebrewPack<C extends Pick<Campaign, 'packIds'>>(campaign: C): C {
  return campaign.packIds.includes(HOMEBREW_PACK_ID)
    ? campaign
    : { ...campaign, packIds: [...campaign.packIds, HOMEBREW_PACK_ID] };
}

// The PHB was built in and on in every campaign before it became a pack, so it stays on.
export function withPhbPack<C extends Pick<Campaign, 'packIds'>>(campaign: C): C {
  return campaign.packIds.includes(PHB_PACK_ID) ? campaign : { ...campaign, packIds: [...campaign.packIds, PHB_PACK_ID] };
}

export function lacksPackFields(row: object): boolean {
  return !('packIds' in row) || !('optionalRules' in row);
}

function toggled(values: readonly string[], value: string, on: boolean): string[] | null {
  const has = values.includes(value);
  if (has === on) {
    return null;
  }
  return on ? [...values, value] : values.filter((entry) => entry !== value);
}

export function withPack(campaign: Campaign, packId: string, on: boolean, now: number): Campaign {
  const packIds = toggled(campaign.packIds, packId, on);
  return packIds === null ? campaign : { ...campaign, packIds, updatedAt: now };
}

export function withOptionalRule(campaign: Campaign, ruleId: string, on: boolean, now: number): Campaign {
  const optionalRules = toggled(campaign.optionalRules, ruleId, on);
  return optionalRules === null ? campaign : { ...campaign, optionalRules, updatedAt: now };
}
