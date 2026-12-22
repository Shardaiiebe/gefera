import type { Campaign } from './campaign';
import type { Character } from './character';
import type { CharacterFile, SharedPack, SharedRule } from './characterFile';
import type { Companion } from './companion';
import { isPackNameTaken } from './homebrewPack';
import type { Item } from './inventory';
import type { Note } from './note';
import {
  HOMEBREW_PACKS_MAX,
  isCorePackId,
  PACK_LIMITS,
  packIdOf,
  type HomebrewEntry,
  type HomebrewPack,
  type PackHeader,
} from './pack';

const UUIDS = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;

function remapText(text: string, ids: ReadonlyMap<string, string>): string {
  return text.replace(UUIDS, (id) => ids.get(id) ?? id);
}

function remapValue(value: unknown, ids: ReadonlyMap<string, string>): unknown {
  if (typeof value === 'string') {
    return remapText(value, ids);
  }
  if (Array.isArray(value)) {
    return value.map((each: unknown) => remapValue(each, ids));
  }
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(
      Object.entries(value).map(([key, each]: [string, unknown]) => [remapText(key, ids), remapValue(each, ids)]),
    );
  }
  return value;
}

// Ids hide inside keys and strings too (`item:<id>#daily`), so every UUID in the map is replaced wherever it appears.
export function remapIds<T>(value: T, ids: ReadonlyMap<string, string>): T {
  return remapValue(value, ids) as T;
}

function cutTo(text: string, maxLength: number): string {
  let kept = '';
  for (const char of text) {
    if (kept.length + char.length > maxLength) {
      break;
    }
    kept += char;
  }
  return kept.trimEnd();
}

function numbered(name: string, number: number): string {
  const suffix = ` ${String(number)}`;
  return `${cutTo(name, PACK_LIMITS.nameMaxLength - suffix.length)}${suffix}`;
}

export function freePackName(name: string, takenNames: readonly string[]): string {
  if (!isPackNameTaken(name, takenNames)) {
    return name;
  }
  let number = 2;
  while (isPackNameTaken(numbered(name, number), takenNames)) {
    number += 1;
  }
  return numbered(name, number);
}

export interface MissingPacks {
  lacking: SharedPack[];
  off: Pick<PackHeader, 'id' | 'name'>[];
  rulesOff: SharedRule[];
}

// The core rules are on every device and in every campaign. Any version of a pack counts as having it.
export function missingPacks(
  file: Pick<CharacterFile, 'packs' | 'rules'>,
  installed: readonly Pick<PackHeader, 'id' | 'name'>[],
  campaign: Pick<Campaign, 'packIds' | 'optionalRules'>,
): MissingPacks {
  const installedById = new Map(installed.map((pack) => [pack.id, pack]));
  const onDevice = (packId: string) => isCorePackId(packId) || installedById.has(packId);
  return {
    lacking: file.packs.filter((pack) => !onDevice(pack.id)),
    off: file.packs.flatMap((pack) => {
      const own = installedById.get(pack.id);
      return own === undefined || campaign.packIds.includes(pack.id) ? [] : [{ id: own.id, name: own.name }];
    }),
    rulesOff: file.rules.filter((rule) => onDevice(packIdOf(rule.id)) && !campaign.optionalRules.includes(rule.id)),
  };
}

export interface ImportDevice {
  campaign: Campaign;
  characterNames: readonly string[];
  installedPacks: readonly Pick<PackHeader, 'id' | 'name'>[];
  homebrewPacks: readonly HomebrewPack[];
  homebrewEntryIds: ReadonlySet<string>;
}

export interface ImportRecords {
  character: Character;
  items: Item[];
  notes: Note[];
  companions: Companion[];
  homebrewPacks: HomebrewPack[];
  homebrew: HomebrewEntry[];
}

export interface PackAddition {
  name: string;
  entries: number;
}

export interface ImportFacts {
  name: string;
  campaignName: string;
  items: number;
  notes: number;
  companions: number;
  newPacks: PackAddition[];
  addedTo: PackAddition[];
  keptEntries: number;
  lacking: string[];
  switchOn: string[];
  nameTaken: boolean;
}

export type ImportRefusal = 'packLimit';

export type ImportPlan =
  | { ok: true; records: ImportRecords; facts: ImportFacts }
  | { ok: false; reason: ImportRefusal; facts: ImportFacts };

function sameName(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

export function planImport(file: CharacterFile, device: ImportDevice, newId: () => string, now: number): ImportPlan {
  const { campaign } = device;
  const ownPacks = new Map(device.homebrewPacks.map((pack) => [pack.id, pack]));
  const takenNames = device.homebrewPacks.map((pack) => pack.name);
  const newPacks: HomebrewPack[] = [];
  for (const pack of file.homebrewPacks) {
    if (!ownPacks.has(pack.id)) {
      const name = freePackName(pack.name, takenNames);
      takenNames.push(name);
      newPacks.push({ ...pack, name });
    }
  }
  const homebrew = file.homebrew.filter((entry) => !device.homebrewEntryIds.has(entry.id));
  const addedIn = (packId: string) => homebrew.filter((entry) => entry.packId === packId).length;
  const packName = (packId: string) => (ownPacks.get(packId) ?? newPacks.find((pack) => pack.id === packId))?.name ?? [];
  const missing = missingPacks(file, device.installedPacks, campaign);
  const facts: ImportFacts = {
    name: file.character.name,
    campaignName: campaign.name,
    items: file.items.length,
    notes: file.notes.length,
    companions: file.companions.length,
    newPacks: newPacks.map((pack) => ({ name: pack.name, entries: addedIn(pack.id) })),
    addedTo: file.homebrewPacks.flatMap((pack) => {
      const own = ownPacks.get(pack.id);
      const entries = addedIn(pack.id);
      return own === undefined || entries === 0 ? [] : [{ name: own.name, entries }];
    }),
    keptEntries: file.homebrew.length - homebrew.length,
    lacking: missing.lacking.map((pack) => pack.name),
    switchOn: [
      ...missing.off.map((pack) => pack.name),
      ...file.homebrewPacks.flatMap((pack) => (campaign.packIds.includes(pack.id) ? [] : packName(pack.id))),
      ...missing.rulesOff.map((rule) => rule.name),
    ],
    nameTaken: device.characterNames.some((name) => sameName(name, file.character.name)),
  };
  if (device.homebrewPacks.length + newPacks.length > HOMEBREW_PACKS_MAX) {
    return { ok: false, reason: 'packLimit', facts };
  }
  const ids = new Map([file.character, ...file.items, ...file.notes, ...file.companions].map((record) => [record.id, newId()]));
  const inCampaign = { campaignId: campaign.id };
  return {
    ok: true,
    facts,
    records: {
      character: { ...remapIds(file.character, ids), ...inCampaign, archived: false, createdAt: now, updatedAt: now },
      items: file.items.map((item) => ({ ...remapIds(item, ids), ...inCampaign })),
      notes: file.notes.map((note) => ({ ...remapIds(note, ids), ...inCampaign })),
      companions: file.companions.map((companion) => ({ ...remapIds(companion, ids), ...inCampaign })),
      homebrewPacks: newPacks,
      homebrew,
    },
  };
}
