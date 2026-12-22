import { DRAFT_PARTS, type DraftPart } from '@/domain/draft';
import { MAX_LEVEL, MIN_LEVEL } from '@/rules/level';

export const HOME_HREF = '/';
export const SETTINGS_HREF = '/settings';
export const LIBRARY_HREF = '/library';

export function campaignHref(id: string): string {
  return `/campaign?${new URLSearchParams({ id }).toString()}`;
}

// levelUpTo: the starting level a new character still has to level up to, for the level-up dialog to pick up.
export function characterHref(id: string, levelUpTo: number | null = null): string {
  const params = levelUpTo === null ? { id } : { id, levelUpTo: String(levelUpTo) };
  return `/character?${new URLSearchParams(params).toString()}`;
}

export function levelUpToFrom(param: string | null): number | null {
  if (param === null || !/^\d{1,2}$/.test(param)) {
    return null;
  }
  const level = Number(param);
  return level >= MIN_LEVEL + 1 && level <= MAX_LEVEL ? level : null;
}

export const ALLY_PATH = '/ally';

export function allyHref(id: string): string {
  return `${ALLY_PATH}?${new URLSearchParams({ id }).toString()}`;
}

export const COMPANION_PATH = '/companion';

export function companionHref(id: string): string {
  return `${COMPANION_PATH}?${new URLSearchParams({ id }).toString()}`;
}

export function partyHref(campaignId: string): string {
  return `/party?${new URLSearchParams({ campaign: campaignId }).toString()}`;
}

export function partyMemberHref(id: string): string {
  return `/party-member?${new URLSearchParams({ id }).toString()}`;
}

export function placesHref(campaignId: string): string {
  return `/places?${new URLSearchParams({ campaign: campaignId }).toString()}`;
}

export function placeHref(id: string): string {
  return `/place?${new URLSearchParams({ id }).toString()}`;
}

export function notesHref(campaignId: string): string {
  return `/notes?${new URLSearchParams({ campaign: campaignId }).toString()}`;
}

export function creationHref(id: string, part?: DraftPart): string {
  return `/creation?${new URLSearchParams(part === undefined ? { id } : { id, part }).toString()}`;
}

export function creationPartFrom(param: string | null): DraftPart | null {
  return DRAFT_PARTS.find((part) => part === param) ?? null;
}
