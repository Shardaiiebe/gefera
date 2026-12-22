import { z } from './zodConfig';
import { BACKUP_FORMAT, characterSchema, checkHolders, checkSubjects, itemSchema, noteSchema } from './backup';
import { CAMPAIGN_LIMITS } from './campaign';
import type { Character } from './character';
import { COMPANION_LIMITS, companionSchema, type Companion } from './companion';
import type { Item } from './inventory';
import type { Note } from './note';
import {
  HOMEBREW_PACKS_MAX,
  isHomebrewPackId,
  PACK_FORMAT,
  PACK_LIMITS,
  packIdOf,
  utf8ByteLength,
  type HomebrewEntry,
  type HomebrewPack,
} from './pack';
import { homebrewEntrySchema, homebrewPackSchema, optionalRuleIdSchema, packIdSchema } from './packSchema';
import { timestamp, unique } from './schemaParts';

export const CHARACTER_FILE_FORMAT = 'gefera-character';
// Its records are backup version 8 records, which version 9 left as they were. Version 2 added the character's
// companions; a version 1 file reads as one without. A backup version bump that changes records needs version 3 with
// the backup's upgraders.
export const CHARACTER_FILE_VERSION = 2;

export interface SharedPack {
  id: string;
  name: string;
  version: number;
}

export interface SharedRule {
  id: string;
  name: string;
}

export interface CharacterFile {
  format: typeof CHARACTER_FILE_FORMAT;
  version: typeof CHARACTER_FILE_VERSION;
  exportedAt: number;
  character: Character;
  items: Item[];
  notes: Note[];
  companions: Companion[];
  homebrewPacks: HomebrewPack[];
  homebrew: HomebrewEntry[];
  packs: SharedPack[];
  rules: SharedRule[];
}

export type CharacterFileData = Omit<CharacterFile, 'format' | 'version' | 'exportedAt'>;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const packName = z
  .string()
  .min(1)
  .max(PACK_LIMITS.nameMaxLength)
  .refine((value) => value === value.trim());

const v1Fields = {
  format: z.literal(CHARACTER_FILE_FORMAT),
  version: z.literal(1),
  exportedAt: timestamp,
  character: characterSchema,
  items: z.array(itemSchema),
  notes: z.array(noteSchema),
  homebrewPacks: z.array(homebrewPackSchema).max(HOMEBREW_PACKS_MAX),
  homebrew: z.array(homebrewEntrySchema).max(PACK_LIMITS.entriesMax),
  packs: z
    .array(z.strictObject({ id: packIdSchema, name: packName, version: z.int().min(1) }))
    .max(CAMPAIGN_LIMITS.packIdsMax),
  rules: z.array(z.strictObject({ id: optionalRuleIdSchema, name: packName })).max(CAMPAIGN_LIMITS.optionalRulesMax),
};

const characterFileFields = z.strictObject({
  ...v1Fields,
  version: z.literal(CHARACTER_FILE_VERSION),
  companions: z.array(companionSchema).max(COMPANION_LIMITS.perCharacter),
});

function issue(context: z.RefinementCtx, message: string, path: string): void {
  context.addIssue({ code: 'custom', message, path: [path] });
}

function checkCharacterFile(file: Omit<z.output<typeof characterFileFields>, 'version'>, context: z.RefinementCtx): void {
  const { character, items, notes, companions } = file;
  const ids = [character.id, ...[...items, ...notes, ...companions].map((record) => record.id)];
  if (!ids.every((id) => UUID_PATTERN.test(id)) || !unique(ids)) {
    issue(context, 'Record ids must be unique UUIDs.', 'character');
  }
  if (![...items, ...notes, ...companions].every((record) => record.campaignId === character.campaignId)) {
    issue(context, 'Records from more than one campaign.', 'items');
  }
  if (companions.some((companion) => companion.characterId !== character.id)) {
    issue(context, 'Companion of another character.', 'companions');
  }
  if (character.lastLevelUp !== null) {
    issue(context, 'The level-up snapshot does not travel.', 'character');
  }
  checkHolders({ characters: [character], places: [], items }, context);
  if (notes.some((note) => !('id' in note.about))) {
    issue(context, 'Note about the campaign or a session.', 'notes');
  }
  checkSubjects({ characters: [character], places: [], items, partyMembers: [], notes }, context);
  const homebrewPackIds = new Set(file.homebrewPacks.map((pack) => pack.id));
  if (homebrewPackIds.size !== file.homebrewPacks.length) {
    issue(context, 'Duplicate homebrew pack id.', 'homebrewPacks');
  }
  if (!unique(file.homebrew.map((entry) => entry.id)) || file.homebrew.some((entry) => !homebrewPackIds.has(entry.packId))) {
    issue(context, 'Duplicate homebrew or homebrew without its pack.', 'homebrew');
  }
  const packIds = file.packs.map((pack) => pack.id);
  if (!unique(packIds) || packIds.some(isHomebrewPackId)) {
    issue(context, 'Duplicate or homebrew pack id.', 'packs');
  }
  const ruleIds = file.rules.map((rule) => rule.id);
  if (!unique(ruleIds) || ruleIds.some((id) => !packIds.includes(packIdOf(id)))) {
    issue(context, 'Duplicate rule or rule without its pack.', 'rules');
  }
}

const characterFileSchema = characterFileFields.superRefine(checkCharacterFile);

const characterFileSchemaV1 = z.strictObject(v1Fields).superRefine((file, context) => {
  checkCharacterFile({ ...file, companions: [] }, context);
});

function upgradeCharacterFileV1(file: z.output<typeof characterFileSchemaV1>): CharacterFile {
  return { ...file, version: CHARACTER_FILE_VERSION, companions: [] };
}

export type CharacterFileRejection = 'invalid' | 'newer-version' | 'too-large' | 'backup' | 'pack';

export type CharacterFileResult = { ok: true; file: CharacterFile } | { ok: false; reason: CharacterFileRejection };

const formatSchema = z.object({ format: z.string() });

const versionSchema = z.object({ format: z.literal(CHARACTER_FILE_FORMAT), version: z.number() });

export function parseCharacterFile(input: string): CharacterFileResult {
  if (utf8ByteLength(input) > PACK_LIMITS.fileMaxBytes) {
    return { ok: false, reason: 'too-large' };
  }
  let json: unknown;
  try {
    json = JSON.parse(input);
  } catch {
    return { ok: false, reason: 'invalid' };
  }
  const format = formatSchema.safeParse(json);
  if (format.data?.format === BACKUP_FORMAT) {
    return { ok: false, reason: 'backup' };
  }
  if (format.data?.format === PACK_FORMAT) {
    return { ok: false, reason: 'pack' };
  }
  const header = versionSchema.safeParse(json);
  if (!header.success) {
    return { ok: false, reason: 'invalid' };
  }
  switch (header.data.version) {
    case 1: {
      const parsed = characterFileSchemaV1.safeParse(json);
      return parsed.success ? { ok: true, file: upgradeCharacterFileV1(parsed.data) } : { ok: false, reason: 'invalid' };
    }
    case CHARACTER_FILE_VERSION: {
      const parsed = characterFileSchema.safeParse(json);
      return parsed.success ? { ok: true, file: parsed.data } : { ok: false, reason: 'invalid' };
    }
    default:
      return { ok: false, reason: header.data.version > CHARACTER_FILE_VERSION ? 'newer-version' : 'invalid' };
  }
}

export function serializeCharacterFile(data: CharacterFileData, now: number): string {
  const file: CharacterFile = {
    format: CHARACTER_FILE_FORMAT,
    version: CHARACTER_FILE_VERSION,
    exportedAt: now,
    character: data.character,
    items: [...data.items],
    notes: [...data.notes],
    companions: [...data.companions],
    homebrewPacks: [...data.homebrewPacks],
    homebrew: [...data.homebrew],
    packs: [...data.packs],
    rules: [...data.rules],
  };
  return JSON.stringify(file, null, 2);
}
