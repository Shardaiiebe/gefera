import { z } from './zodConfig';
import { ABILITIES } from '@/rules/abilities';
import { ABILITY_METHODS, POINT_BUY_BUDGET, scoresFit } from '@/rules/abilityMethods';
import { CONDITIONS, EXHAUSTION } from '@/rules/conditions';
import { SKILL_IDS } from '@/rules/skills';
import { ALLY_LIMITS, type Ally } from './ally';
import {
  CAMPAIGN_LIMITS,
  LEVELLING,
  upgradeCampaignV1,
  upgradeCampaignV2,
  withFirstHomebrewPack,
  withPhbPack,
  type Campaign,
} from './campaign';
import {
  BUILD_LIMITS,
  CHARACTER_LIMITS,
  DETAIL_FIELDS,
  upgradeCharacterV1,
  upgradeCharacterV2,
  upgradeCharacterV3,
  upgradeCharacterV5,
  upgradeProficienciesV1,
  type Character,
  type Range,
} from './character';
import { COIN_LIMITS, COINS } from './coins';
import { companionSchema, type Companion } from './companion';
import { upgradeDraftV1, upgradeDraftV2, type Draft } from './draft';
import {
  checkHolder,
  followsItemRules,
  HOLDER_KINDS,
  ITEM_LIMITS,
  upgradeItemV1,
  upgradeItemV2,
  type InventoryWorld,
  type Item,
  type ItemV2,
} from './inventory';
import { NAME_MAX_LENGTH } from './name';
import { NOTE_LIMITS, NOTE_SUBJECT_KINDS, parseSessionDate, type Note, type NoteSubjectKind } from './note';
import { PARTY_LIMITS, upgradePartyMemberV1, type PartyMember } from './party';
import type { Place } from './place';
import {
  firstHomebrewPack,
  HOMEBREW_PACK_ID,
  HOMEBREW_PACKS_MAX,
  isReservedPackId,
  PACK_LIMITS,
  SLUG_PATTERN,
  type HomebrewEntry,
  type HomebrewPack,
  type PackFile,
} from './pack';
import {
  armorDataSchema,
  homebrewEntrySchema,
  homebrewEntrySchemaV1,
  homebrewPackSchema,
  libraryRefSchema,
  optionalRuleIdSchema,
  packFileSchema,
  packIdSchema,
  weaponDataSchema,
} from './packSchema';
import { HIT_DICE, noExtraSlots, PLAY_LIMITS, SPELL_LEVELS, totalHitDice, upgradeSpellV1 } from './play';
import { ranged, recoverySchema, timestamp, unique } from './schemaParts';

export const BACKUP_FORMAT = 'gefera-backup';
export const BACKUP_VERSION = 9;

const id = z.string().min(1);
const name = z
  .string()
  .max(NAME_MAX_LENGTH)
  .refine((value) => value.length > 0 && value === value.trim());
const text = (maxLength: number) => z.string().max(maxLength);
const trimmedText = (maxLength: number) =>
  z
    .string()
    .max(maxLength)
    .refine((value) => value === value.trim());
const requiredText = (maxLength: number) => trimmedText(maxLength).min(1);
const uniqueIds = (records: readonly { id: string }[]) => unique(records.map((record) => record.id));
const usedWithinMax = (count: { max: number; used: number }) => count.used <= count.max;
const withinTotalLevel = (classes: readonly { level: number | null }[]) =>
  classes.reduce((sum, characterClass) => sum + (characterClass.level ?? 0), 0) <= CHARACTER_LIMITS.totalLevelMax;

const campaignFields = { id, name, createdAt: timestamp, updatedAt: timestamp };

const campaignSchemaV1 = z.strictObject(campaignFields);

const packIds = z.array(packIdSchema).max(CAMPAIGN_LIMITS.packIdsMax).refine(unique);
const optionalRules = z.array(optionalRuleIdSchema).max(CAMPAIGN_LIMITS.optionalRulesMax).refine(unique);

const campaignSchemaV2 = z.strictObject({
  ...campaignFields,
  packIds: packIds.refine((ids) => !ids.includes(HOMEBREW_PACK_ID)),
  optionalRules,
});

const campaignSchemaV3 = z.strictObject({ ...campaignFields, packIds, optionalRules });

const campaignSchema = z.strictObject({
  ...campaignFields,
  packIds,
  optionalRules,
  levelling: z.enum(LEVELLING),
  rollEachDart: z.boolean().default(false),
});

const saveProficiencies = z.record(z.enum(ABILITIES), z.boolean());
const skills = z.record(z.enum(SKILL_IDS), z.enum(['none', 'proficient', 'expertise']));

const characterFields = {
  id,
  campaignId: id,
  name,
  race: text(CHARACTER_LIMITS.raceMaxLength),
  classes: z
    .array(
      z.strictObject({
        name: text(CHARACTER_LIMITS.classNameMaxLength),
        level: ranged(CHARACTER_LIMITS.classLevel),
      }),
    )
    .min(1),
  abilityScores: z.record(z.enum(ABILITIES), ranged(CHARACTER_LIMITS.abilityScore)),
  saveProficiencies,
  skills,
  hitPoints: z.strictObject({
    current: ranged(CHARACTER_LIMITS.hitPoints.current),
    max: ranged(CHARACTER_LIMITS.hitPoints.max),
    temporary: ranged(CHARACTER_LIMITS.hitPoints.temporary),
  }),
  armorClass: ranged(CHARACTER_LIMITS.armorClass),
  speed: ranged(CHARACTER_LIMITS.speed),
  createdAt: timestamp,
  updatedAt: timestamp,
};

const proficiencyEntry = z
  .string()
  .min(1)
  .max(CHARACTER_LIMITS.proficiencyEntryMaxLength)
  .refine((value) => value === value.trim());
const proficiencyEntries = z.array(proficiencyEntry).max(CHARACTER_LIMITS.proficiencyEntriesMax);

const toolFieldsV1 = { name: proficiencyEntry, proficiency: z.enum(['proficient', 'expertise']) };
const proficiencyListFields = { languages: proficiencyEntries, armor: proficiencyEntries, weapons: proficiencyEntries };

const proficienciesSchemaV1 = z.strictObject({
  tools: z.array(z.strictObject(toolFieldsV1)).max(CHARACTER_LIMITS.proficiencyEntriesMax),
  ...proficiencyListFields,
});

const toolAbility = z.enum(ABILITIES).nullable();

const proficienciesSchema = z.strictObject({
  tools: z.array(z.strictObject({ ...toolFieldsV1, ability: toolAbility })).max(CHARACTER_LIMITS.proficiencyEntriesMax),
  ...proficiencyListFields,
});

// Early version 3 files lack tool abilities and draft ability methods, filled in as Dexie version 5 does.
const proficienciesSchemaV3 = z
  .strictObject({
    tools: z
      .array(z.strictObject({ ...toolFieldsV1, ability: toolAbility.exactOptional() }))
      .max(CHARACTER_LIMITS.proficiencyEntriesMax),
    ...proficiencyListFields,
  })
  .transform(upgradeProficienciesV1);

const characterSchemaV1 = z.strictObject(characterFields).refine((character) => withinTotalLevel(character.classes));

const characterSchemaV2 = z
  .strictObject({ ...characterFields, archived: z.boolean(), proficiencies: proficienciesSchemaV1 })
  .refine((character) => withinTotalLevel(character.classes));

const coinsSchema = z.record(z.enum(COINS), ranged(COIN_LIMITS.amount));

const characterSchemaV3 = z
  .strictObject({
    ...characterFields,
    archived: z.boolean(),
    proficiencies: proficienciesSchemaV3,
    attunementLimit: ranged(CHARACTER_LIMITS.attunementLimit),
    coins: coinsSchema,
  })
  .refine((character) => withinTotalLevel(character.classes));

const slotCount = (max: Range) =>
  z.strictObject({ max: ranged(max), used: z.int().nonnegative() }).refine(usedWithinMax);

const spellFields = {
  id,
  name: requiredText(PLAY_LIMITS.spellNameMaxLength),
  level: ranged(PLAY_LIMITS.spellLevel),
  prepared: z.boolean(),
  alwaysPrepared: z.boolean(),
  concentration: z.boolean(),
  ritual: z.boolean(),
  notes: trimmedText(PLAY_LIMITS.spellNotesMaxLength),
};

// Version 4 spells have no library link; they convert while parsing, as early version 3 tools do.
const spellSchemaV1 = z.strictObject(spellFields).transform(upgradeSpellV1);

const spellSchemaV2 = z.strictObject({ ...spellFields, libraryRef: libraryRefSchema.nullable() });

const source = { source: z.string().min(1).max(BUILD_LIMITS.keyMaxLength).nullable() };

const spellSchema = z.strictObject({
  ...spellFields,
  libraryRef: libraryRefSchema.nullable(),
  ...source,
  // A file written before a spell could count for a chosen class leaves it to the rules, as states take a default.
  countsFor: z.string().min(1).max(BUILD_LIMITS.keyMaxLength).nullable().default(null),
});

const resourceFields = {
  id,
  name: requiredText(PLAY_LIMITS.resourceNameMaxLength),
  max: ranged(PLAY_LIMITS.resourceMax),
  used: z.int().nonnegative(),
  pool: z.boolean(),
  recovery: recoverySchema,
};

const resourceSchemaV1 = z.strictObject(resourceFields).refine(usedWithinMax);

const resourceSchema = z.strictObject({ ...resourceFields, ...source }).refine(usedWithinMax);

const conditionsSchema = z.array(z.enum(CONDITIONS)).refine(unique);

const playFieldsWith = <R extends z.ZodType<{ id: string }>>(resource: R) => ({
  spellSlots: z.array(slotCount(PLAY_LIMITS.slotMax)).length(SPELL_LEVELS),
  pactSlots: z
    .strictObject({
      count: ranged(PLAY_LIMITS.pactCount),
      level: ranged(PLAY_LIMITS.pactLevel),
      used: z.int().nonnegative(),
    })
    .refine((pact) => pact.used <= pact.count),
  resources: z.array(resource).max(PLAY_LIMITS.resourcesMax).refine(uniqueIds),
  hitDice: z
    .record(z.enum(HIT_DICE), slotCount(PLAY_LIMITS.hitDiceMax))
    .refine((hitDice) => totalHitDice(hitDice) <= PLAY_LIMITS.hitDiceTotalMax),
  deathSaves: z.strictObject({
    successes: ranged(PLAY_LIMITS.deathSaves),
    failures: ranged(PLAY_LIMITS.deathSaves),
  }),
  conditions: conditionsSchema,
  exhaustion: ranged(EXHAUSTION),
  concentration: requiredText(PLAY_LIMITS.concentrationMaxLength).nullable(),
});

const characterV4Fields = {
  ...characterFields,
  archived: z.boolean(),
  proficiencies: proficienciesSchema,
  attunementLimit: ranged(CHARACTER_LIMITS.attunementLimit),
  coins: coinsSchema,
  ...playFieldsWith(resourceSchemaV1),
};

const deathSavesOnlyAtZero = ({ hitPoints, deathSaves }: Pick<Character, 'hitPoints' | 'deathSaves'>) =>
  hitPoints.current === 0 || (deathSaves.successes === 0 && deathSaves.failures === 0);

const characterSchemaV4 = z
  .strictObject({ ...characterV4Fields, spells: z.array(spellSchemaV1).max(PLAY_LIMITS.spellsMax).refine(uniqueIds) })
  .refine((character) => withinTotalLevel(character.classes))
  .refine(deathSavesOnlyAtZero);

const characterSchemaV5 = z
  .strictObject({ ...characterV4Fields, spells: z.array(spellSchemaV2).max(PLAY_LIMITS.spellsMax).refine(uniqueIds) })
  .refine((character) => withinTotalLevel(character.classes))
  .refine(deathSavesOnlyAtZero);

const buildKey = z.string().min(1).max(BUILD_LIMITS.keyMaxLength);
const slug = z.string().regex(SLUG_PATTERN);
const keyed = <V extends z.ZodType>(value: V) =>
  z.record(buildKey, value).refine((record) => Object.keys(record).length <= BUILD_LIMITS.keysMax);
const abilityBonus = z.union([z.literal(1), z.literal(2)]);

const buildLevelSchema = z.strictObject({
  characterLevel: ranged(CHARACTER_LIMITS.classLevel),
  hitPoints: z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('max') }),
    z.strictObject({ kind: z.literal('average') }),
    z.strictObject({ kind: z.literal('rolled'), roll: ranged(BUILD_LIMITS.rolledHitPoints) }),
  ]),
  improvement: z
    .discriminatedUnion('kind', [
      z.strictObject({ kind: z.literal('asi'), bonuses: z.partialRecord(z.enum(ABILITIES), abilityBonus) }),
      z.strictObject({ kind: z.literal('feat'), feat: libraryRefSchema }),
    ])
    .nullable(),
});

const buildClassSchema = z.strictObject({
  class: libraryRefSchema,
  subclass: libraryRefSchema.nullable(),
  levels: z.array(buildLevelSchema).max(CHARACTER_LIMITS.totalLevelMax),
  spellsKnown: z.array(slug).max(BUILD_LIMITS.spellsKnownMax),
});

// Across the classes the character levels are exactly 1 to the total, each once.
const levelsInOrder = (classes: readonly { levels: readonly { characterLevel: number }[] }[]) => {
  const levels = classes.flatMap((buildClass) => buildClass.levels.map((level) => level.characterLevel)).sort((a, b) => a - b);
  return levels.every((level, index) => level === index + 1);
};

const buildFields = {
  race: z
    .strictObject({
      race: libraryRefSchema,
      subrace: libraryRefSchema.nullable(),
      label: requiredText(CHARACTER_LIMITS.raceMaxLength).nullable(),
    })
    .nullable(),
  background: libraryRefSchema.nullable(),
  abilityBonusTargets: keyed(z.enum(ABILITIES)),
  picks: keyed(z.array(buildKey).max(BUILD_LIMITS.picksPerChoiceMax)),
  equipmentChoices: keyed(z.int().nonnegative().max(PACK_LIMITS.choiceOptionsMax)),
  startingGold: ranged(BUILD_LIMITS.startingGold).nullable(),
  removed: z.array(buildKey).max(BUILD_LIMITS.removedMax).refine(unique),
};

const buildSchema = z
  .strictObject({
    ...buildFields,
    classes: z.array(buildClassSchema).min(1).max(CHARACTER_LIMITS.totalLevelMax),
    baseScores: z.record(z.enum(ABILITIES), ranged(CHARACTER_LIMITS.abilityScore)),
    abilityMethod: z.enum(ABILITY_METHODS),
    pointBuyBudget: ranged(POINT_BUY_BUDGET),
  })
  .refine((build) => levelsInOrder(build.classes) && build.classes.every((buildClass) => buildClass.levels.length > 0));

const overridesSchema = z.strictObject({
  maxHitPoints: ranged(CHARACTER_LIMITS.hitPoints.max).nullable(),
  armorClass: ranged(CHARACTER_LIMITS.armorClass).nullable(),
  speed: ranged(CHARACTER_LIMITS.speed).nullable(),
  initiative: ranged(CHARACTER_LIMITS.initiative).nullable(),
  abilityScores: z.partialRecord(z.enum(ABILITIES), ranged(CHARACTER_LIMITS.abilityScore)),
  saveProficiencies: z.partialRecord(z.enum(ABILITIES), z.boolean()),
  skills: z.partialRecord(z.enum(SKILL_IDS), z.enum(['none', 'proficient', 'expertise'])),
  spellSlots: z.record(z.string().regex(/^[1-9]$/), ranged(PLAY_LIMITS.slotMax)),
  resources: keyed(ranged(PLAY_LIMITS.resourceMax)),
  spellAttack: keyed(z.int().min(-20).max(40)),
  spellDc: keyed(z.int().min(0).max(40)),
});

const detailsSchema = z.strictObject(
  Object.fromEntries(
    DETAIL_FIELDS.map((field) => [
      field,
      trimmedText(field === 'backstory' ? CHARACTER_LIMITS.backstoryMaxLength : CHARACTER_LIMITS.detailMaxLength),
    ]),
  ) as Record<(typeof DETAIL_FIELDS)[number], ReturnType<typeof trimmedText>>,
);

const spellSetsSchema = z
  .array(
    z.strictObject({
      id,
      name: requiredText(CHARACTER_LIMITS.spellSetNameMaxLength),
      spellIds: z.array(id).max(CHARACTER_LIMITS.spellSetIdsMax).refine(unique),
    }),
  )
  .max(CHARACTER_LIMITS.spellSetsMax)
  .refine(uniqueIds);

// A file written before states has none: nobody uses Gefera yet, so version 7 takes the field with a default.
const statesSchema = z.array(buildKey).max(PLAY_LIMITS.statesMax).refine(unique).default([]);
// Likewise for the options picked when a state started.
const statePicksSchema = z
  .record(buildKey, slug)
  .refine((picks) => Object.keys(picks).length <= PLAY_LIMITS.statesMax)
  .default({});
// Likewise for the temporary slots past the maximum.
const extraSlotsSchema = z.array(ranged(PLAY_LIMITS.extraSlots)).length(SPELL_LEVELS).default(noExtraSlots);
// Likewise for the Wild Shape form pool, which version 8 brought: a version 7 file is in no form.
const formHitPointsSchema = z
  .strictObject({ current: ranged(CHARACTER_LIMITS.hitPoints.current) })
  .nullable()
  .default(null);
// Likewise for the creatures of the recent forms.
const recentFormsSchema = z.array(slug).max(PLAY_LIMITS.recentFormsMax).refine(unique).default([]);

const characterCoreFields = {
  ...characterFields,
  archived: z.boolean(),
  proficiencies: proficienciesSchema,
  attunementLimit: ranged(CHARACTER_LIMITS.attunementLimit),
  coins: coinsSchema,
  ...playFieldsWith(resourceSchema),
  states: statesSchema,
  statePicks: statePicksSchema,
  extraSlots: extraSlotsSchema,
  formHitPoints: formHitPointsSchema,
  recentForms: recentFormsSchema,
  spells: z.array(spellSchema).max(PLAY_LIMITS.spellsMax).refine(uniqueIds),
  build: buildSchema.nullable(),
  overrides: overridesSchema,
  xp: ranged(CHARACTER_LIMITS.xp),
  details: detailsSchema,
  spellSets: spellSetsSchema,
};

const characterRules = (character: Pick<Character, 'classes' | 'hitPoints' | 'deathSaves'>) =>
  withinTotalLevel(character.classes) && deathSavesOnlyAtZero(character);

// The snapshot is the character as it was before the last level-up, without a snapshot of its own.
export const characterSchema = z
  .strictObject({
    ...characterCoreFields,
    lastLevelUp: z
      .strictObject({
        before: z.strictObject(characterCoreFields).refine(characterRules),
        level: ranged(CHARACTER_LIMITS.classLevel),
        at: timestamp,
      })
      .nullable(),
  })
  .refine(characterRules)
  .refine((character) => character.lastLevelUp === null || character.lastLevelUp.before.id === character.id);

const draftFields = {
  id,
  campaignId: id,
  name: z.union([z.literal(''), name]),
  race: text(CHARACTER_LIMITS.raceMaxLength),
  classes: z
    .array(
      z.strictObject({
        name: text(CHARACTER_LIMITS.classNameMaxLength),
        level: ranged(CHARACTER_LIMITS.classLevel).nullable(),
      }),
    )
    .max(CHARACTER_LIMITS.totalLevelMax),
  abilityScores: z.record(z.enum(ABILITIES), ranged(CHARACTER_LIMITS.abilityScore).nullable()),
  saveProficiencies,
  skills,
  hitPoints: z.strictObject({ max: ranged(CHARACTER_LIMITS.hitPoints.max).nullable() }),
  armorClass: ranged(CHARACTER_LIMITS.armorClass).nullable(),
  speed: ranged(CHARACTER_LIMITS.speed).nullable(),
  createdAt: timestamp,
  updatedAt: timestamp,
};

const draftSchemaV1 = z
  .strictObject({ ...draftFields, proficiencies: proficienciesSchemaV1 })
  .refine((draft) => withinTotalLevel(draft.classes));

const draftV2Fields = {
  ...draftFields,
  abilityMethod: z.enum(ABILITY_METHODS),
  pointBuyBudget: ranged(POINT_BUY_BUDGET),
  proficiencies: proficienciesSchema,
};

const draftRules = (draft: Pick<Draft, 'classes' | 'abilityMethod' | 'pointBuyBudget' | 'abilityScores'>) =>
  withinTotalLevel(draft.classes) && scoresFit(draft, draft.abilityScores);

const draftSchemaV2 = z.strictObject(draftV2Fields).refine(draftRules);

const draftSchemaV3 = z
  .strictObject({
    ...draftFields,
    abilityMethod: z.enum(ABILITY_METHODS).exactOptional(),
    pointBuyBudget: ranged(POINT_BUY_BUDGET).exactOptional(),
    proficiencies: proficienciesSchemaV3,
  })
  .transform(upgradeDraftV1)
  .pipe(draftSchemaV2);

// A draft's build may be empty in every field until Finish.
const draftBuildSchema = z.strictObject({
  ...buildFields,
  classes: z.array(buildClassSchema).max(CHARACTER_LIMITS.totalLevelMax).refine(levelsInOrder),
  // A file written before the equip step takes its defaults, as Dexie version 17 does.
  equipAtStart: keyed(z.boolean()).default({}),
});

const draftSchema = z.strictObject({ ...draftV2Fields, build: draftBuildSchema.nullable() }).refine(draftRules);

const itemFields = {
  id,
  campaignId: id,
  holder: z.strictObject({ kind: z.enum(HOLDER_KINDS), id }),
  name,
  quantity: ranged(ITEM_LIMITS.quantity),
  weightHundredths: ranged(ITEM_LIMITS.weightHundredths),
  value: z.strictObject({ amount: ranged(ITEM_LIMITS.valueAmount), coin: z.enum(COINS) }),
  notes: trimmedText(ITEM_LIMITS.notesMaxLength),
  needsAttunement: z.boolean(),
  attuned: z.boolean(),
  isContainer: z.boolean(),
  contentsWeightless: z.boolean(),
  createdAt: timestamp,
  updatedAt: timestamp,
};

// Items before version 7 could not be equipped, so the rules on equipped items hold for them.
const itemRulesV2 = (item: Omit<Parameters<typeof followsItemRules>[0], 'equipped' | 'gear' | 'madeFor' | 'libraryRef'>) =>
  followsItemRules({ ...item, equipped: false, gear: null, madeFor: [], libraryRef: null });

const itemSchemaV1 = z.strictObject(itemFields).refine(itemRulesV2).transform(upgradeItemV1);

const itemSchemaV2 = z.strictObject({ ...itemFields, libraryRef: libraryRefSchema.nullable() }).refine(itemRulesV2);

export const itemSchema = z
  .strictObject({
    ...itemFields,
    libraryRef: libraryRefSchema.nullable(),
    equipped: z.boolean(),
    gear: z.strictObject({ weapon: weaponDataSchema.nullable(), armor: armorDataSchema.nullable() }).nullable(),
    chargesUsed: ranged(ITEM_LIMITS.chargesUsed),
    // Early version 7 files lack it, filled in as Dexie version 13 does.
    usesKept: z
      .record(z.string().min(1).max(ITEM_LIMITS.usesKeptKeyMaxLength), ranged(ITEM_LIMITS.chargesUsed))
      .refine((uses) => Object.keys(uses).length <= ITEM_LIMITS.usesKeptMax)
      .default({}),
    // Files written before armour could be made for a state lack it, filled in as Dexie version 18 does.
    madeFor: z.array(buildKey).max(ITEM_LIMITS.madeForMax).refine(unique).default([]),
  })
  .refine(followsItemRules);

const placeSchema = z.strictObject({
  id,
  campaignId: id,
  name,
  coins: coinsSchema,
  createdAt: timestamp,
  updatedAt: timestamp,
});

const partyMemberFields = {
  id,
  campaignId: id,
  name,
  className: trimmedText(PARTY_LIMITS.classNameMaxLength),
  player: trimmedText(PARTY_LIMITS.playerMaxLength),
  hitPoints: z.strictObject({
    current: ranged(PARTY_LIMITS.hitPoints.current).nullable(),
    max: ranged(PARTY_LIMITS.hitPoints.max).nullable(),
  }),
  armorClass: ranged(PARTY_LIMITS.armorClass).nullable(),
  createdAt: timestamp,
  updatedAt: timestamp,
};

const partyMemberSchemaV3 = z.strictObject(partyMemberFields);

const partyMemberSchema = z.strictObject({ ...partyMemberFields, conditions: conditionsSchema });

const allySchema = z.strictObject({
  id,
  campaignId: id,
  name,
  hitPoints: z.strictObject({
    current: ranged(ALLY_LIMITS.hitPoints.current),
    max: ranged(ALLY_LIMITS.hitPoints.max),
    temporary: ranged(ALLY_LIMITS.hitPoints.temporary),
  }),
  armorClass: ranged(ALLY_LIMITS.armorClass),
  speed: trimmedText(ALLY_LIMITS.speedMaxLength),
  initiativeBonus: ranged(ALLY_LIMITS.initiativeBonus),
  attacks: z
    .array(
      z.strictObject({
        name: requiredText(ALLY_LIMITS.attackNameMaxLength),
        toHit: ranged(ALLY_LIMITS.toHit).nullable(),
        damage: trimmedText(ALLY_LIMITS.damageMaxLength),
      }),
    )
    .max(ALLY_LIMITS.attacksMax),
  about: trimmedText(ALLY_LIMITS.aboutMaxLength),
  conditions: conditionsSchema,
  setAside: z.boolean(),
  createdAt: timestamp,
  updatedAt: timestamp,
});

export const noteSchema = z.strictObject({
  id,
  campaignId: id,
  title: trimmedText(NOTE_LIMITS.titleMaxLength),
  text: trimmedText(NOTE_LIMITS.textMaxLength).min(1),
  about: z.union([
    z.strictObject({ kind: z.literal('campaign') }),
    z.strictObject({ kind: z.literal('session'), date: z.string().refine((date) => parseSessionDate(date).ok) }),
    z.strictObject({ kind: z.enum(NOTE_SUBJECT_KINDS), id }),
  ]),
  createdAt: timestamp,
  updatedAt: timestamp,
});

export function isStorableCampaign(campaign: Campaign): boolean {
  return campaignSchema.safeParse(campaign).success;
}

export function isStorableCharacter(character: Character): boolean {
  return characterSchema.safeParse(character).success;
}

export function isStorableAlly(ally: Ally): boolean {
  return allySchema.safeParse(ally).success;
}

export function isStorableDraft(draft: Draft): boolean {
  return draftSchema.safeParse(draft).success;
}

export function isStorableItem(item: Item): boolean {
  return itemSchema.safeParse(item).success;
}

export function isStorablePlace(place: Place): boolean {
  return placeSchema.safeParse(place).success;
}

export function isStorablePartyMember(member: PartyMember): boolean {
  return partyMemberSchema.safeParse(member).success;
}

export function isStorableNote(note: Note): boolean {
  return noteSchema.safeParse(note).success;
}

interface Owned {
  id: string;
  campaignId: string;
}

type OwnedKey = 'characters' | 'drafts' | 'items' | 'places' | 'partyMembers' | 'notes' | 'allies';

function checkRecords(
  backup: { campaigns: readonly { id: string }[]; characters: readonly Owned[] },
  context: z.RefinementCtx,
): Set<string> {
  const campaignIds = new Set(backup.campaigns.map((campaign) => campaign.id));
  if (campaignIds.size !== backup.campaigns.length) {
    context.addIssue({ code: 'custom', message: 'Duplicate campaign id.', path: ['campaigns'] });
  }
  checkOwned(backup.characters, campaignIds, 'characters', context);
  return campaignIds;
}

function checkOwned(
  records: readonly Owned[],
  campaignIds: ReadonlySet<string>,
  key: OwnedKey,
  context: z.RefinementCtx,
): void {
  if (new Set(records.map((record) => record.id)).size !== records.length) {
    context.addIssue({ code: 'custom', message: `Duplicate id in ${key}.`, path: [key] });
  }
  if (records.some((record) => !campaignIds.has(record.campaignId))) {
    context.addIssue({ code: 'custom', message: `Record without a campaign in ${key}.`, path: [key] });
  }
}

const backupSchemaV1 = z
  .strictObject({
    format: z.literal(BACKUP_FORMAT),
    version: z.literal(1),
    exportedAt: timestamp,
    campaigns: z.array(campaignSchemaV1),
    characters: z.array(characterSchemaV1),
  })
  .superRefine((backup, context) => {
    checkRecords(backup, context);
  });

const backupSchemaV2 = z
  .strictObject({
    format: z.literal(BACKUP_FORMAT),
    version: z.literal(2),
    exportedAt: timestamp,
    campaigns: z.array(campaignSchemaV1),
    characters: z.array(characterSchemaV2),
    drafts: z.array(draftSchemaV1),
  })
  .superRefine((backup, context) => {
    checkOwned(backup.drafts, checkRecords(backup, context), 'drafts', context);
  });

type InventoryCharacter = InventoryWorld['characters'] extends ReadonlyMap<string, infer C> ? C : never;

interface CampaignRecords {
  campaigns: readonly { id: string }[];
  characters: readonly InventoryCharacter[];
  drafts: readonly Owned[];
  items: readonly ItemV2[];
  places: readonly Place[];
  partyMembers: readonly Owned[];
  notes: readonly Note[];
}

function checkCampaignRecords(backup: CampaignRecords, context: z.RefinementCtx): Set<string> {
  const campaignIds = checkRecords(backup, context);
  checkOwned(backup.drafts, campaignIds, 'drafts', context);
  checkOwned(backup.items, campaignIds, 'items', context);
  checkOwned(backup.places, campaignIds, 'places', context);
  checkOwned(backup.partyMembers, campaignIds, 'partyMembers', context);
  checkOwned(backup.notes, campaignIds, 'notes', context);
  checkHolders(backup, context);
  checkSubjects(backup, context);
  return campaignIds;
}

const backupSchemaV3 = z
  .strictObject({
    format: z.literal(BACKUP_FORMAT),
    version: z.literal(3),
    exportedAt: timestamp,
    campaigns: z.array(campaignSchemaV1),
    characters: z.array(characterSchemaV3),
    drafts: z.array(draftSchemaV3),
    items: z.array(itemSchemaV1),
    places: z.array(placeSchema),
    partyMembers: z.array(partyMemberSchemaV3),
    notes: z.array(noteSchema),
  })
  .superRefine((backup, context) => {
    checkCampaignRecords(backup, context);
  });

const backupSchemaV4 = z
  .strictObject({
    format: z.literal(BACKUP_FORMAT),
    version: z.literal(4),
    exportedAt: timestamp,
    campaigns: z.array(campaignSchemaV1),
    characters: z.array(characterSchemaV4),
    drafts: z.array(draftSchemaV2),
    items: z.array(itemSchemaV1),
    places: z.array(placeSchema),
    partyMembers: z.array(partyMemberSchema),
    notes: z.array(noteSchema),
    allies: z.array(allySchema),
  })
  .superRefine((backup, context) => {
    checkOwned(backup.allies, checkCampaignRecords(backup, context), 'allies', context);
  });

// Packs of either format pass, a format 1 pack upgraded; homebrew before version 7 has format 1 entries.
const v5Fields = {
  format: z.literal(BACKUP_FORMAT),
  exportedAt: timestamp,
  characters: z.array(characterSchemaV5),
  drafts: z.array(draftSchemaV2),
  items: z.array(itemSchemaV2),
  places: z.array(placeSchema),
  partyMembers: z.array(partyMemberSchema),
  notes: z.array(noteSchema),
  allies: z.array(allySchema),
  packs: z.array(packFileSchema).max(CAMPAIGN_LIMITS.packIdsMax),
  homebrew: z.array(homebrewEntrySchemaV1).max(PACK_LIMITS.entriesMax),
};

function checkLibrary(
  backup: { packs: readonly PackFile[]; homebrew: readonly HomebrewEntry[] },
  context: z.RefinementCtx,
): void {
  const packIds = backup.packs.map((pack) => pack.id);
  if (!unique(packIds) || packIds.some(isReservedPackId)) {
    context.addIssue({ code: 'custom', message: 'Duplicate or reserved pack id.', path: ['packs'] });
  }
  if (!uniqueIds(backup.homebrew)) {
    context.addIssue({ code: 'custom', message: 'Duplicate id in homebrew.', path: ['homebrew'] });
  }
}

const backupSchemaV5 = z
  .strictObject({ ...v5Fields, version: z.literal(5), campaigns: z.array(campaignSchemaV2) })
  .superRefine((backup, context) => {
    checkOwned(backup.allies, checkCampaignRecords(backup, context), 'allies', context);
    checkLibrary(backup, context);
    if (backup.homebrew.some((entry) => entry.packId !== HOMEBREW_PACK_ID)) {
      context.addIssue({ code: 'custom', message: 'Homebrew outside the homebrew pack.', path: ['homebrew'] });
    }
  });

function checkHomebrewPacks(
  backup: { homebrewPacks: readonly HomebrewPack[]; homebrew: readonly HomebrewEntry[] },
  context: z.RefinementCtx,
): void {
  const homebrewPackIds = new Set(backup.homebrewPacks.map((pack) => pack.id));
  if (homebrewPackIds.size !== backup.homebrewPacks.length) {
    context.addIssue({ code: 'custom', message: 'Duplicate homebrew pack id.', path: ['homebrewPacks'] });
  }
  if (backup.homebrew.some((entry) => !homebrewPackIds.has(entry.packId))) {
    context.addIssue({ code: 'custom', message: 'Homebrew without its pack.', path: ['homebrew'] });
  }
}

const v6Fields = {
  ...v5Fields,
  campaigns: z.array(campaignSchemaV3),
  homebrewPacks: z.array(homebrewPackSchema).max(HOMEBREW_PACKS_MAX),
};

const backupSchemaV6 = z.strictObject({ ...v6Fields, version: z.literal(6) }).superRefine((backup, context) => {
  checkOwned(backup.allies, checkCampaignRecords(backup, context), 'allies', context);
  checkLibrary(backup, context);
  checkHomebrewPacks(backup, context);
});

// Version 7: characters with a build, drafts with a build, items with gear, campaigns with a levelling rule.
const v7Fields = {
  ...v6Fields,
  campaigns: z.array(campaignSchema),
  characters: z.array(characterSchema),
  drafts: z.array(draftSchema),
  items: z.array(itemSchema),
  homebrew: z.array(homebrewEntrySchema).max(PACK_LIMITS.entriesMax),
};

type V7Records = z.output<z.ZodObject<typeof v7Fields>>;

function checkV7Records(backup: V7Records, context: z.RefinementCtx): void {
  checkOwned(backup.allies, checkCampaignRecords(backup, context), 'allies', context);
  checkLibrary(backup, context);
  checkHomebrewPacks(backup, context);
}

const backupSchemaV7 = z.strictObject({ ...v7Fields, version: z.literal(7) }).superRefine(checkV7Records);

// A companion belongs to a character in the file, in that character's campaign.
function checkCompanions(
  backup: { characters: readonly Owned[]; companions: readonly Companion[] },
  context: z.RefinementCtx,
): void {
  const owners = byId(backup.characters);
  if (!uniqueIds(backup.companions)) {
    context.addIssue({ code: 'custom', message: 'Duplicate id in companions.', path: ['companions'] });
  }
  if (backup.companions.some((companion) => owners.get(companion.characterId)?.campaignId !== companion.campaignId)) {
    context.addIssue({ code: 'custom', message: 'Companion without its character.', path: ['companions'] });
  }
}

const v8Fields = { ...v7Fields, companions: z.array(companionSchema) };

function checkV8Records(backup: z.output<z.ZodObject<typeof v8Fields>>, context: z.RefinementCtx): void {
  checkV7Records(backup, context);
  checkCompanions(backup, context);
}

// Version 8: companions, and characters with a Wild Shape form pool and recent forms.
const backupSchemaV8 = z.strictObject({ ...v8Fields, version: z.literal(8) }).superRefine(checkV8Records);

// Version 9: the PHB is a pack like any other, so a campaign lists it when it is on.
const backupSchemaV9 = z.strictObject({ ...v8Fields, version: z.literal(BACKUP_VERSION) }).superRefine(checkV8Records);

function byId<T extends { id: string }>(records: readonly T[]): Map<string, T> {
  return new Map(records.map((record) => [record.id, record]));
}

export function checkHolders(
  backup: { characters: readonly InventoryCharacter[]; places: readonly Place[]; items: readonly ItemV2[] },
  context: z.RefinementCtx,
): void {
  const items = backup.items.map(upgradeItemV2);
  const world = { itemsById: byId(items), characters: byId(backup.characters), places: byId(backup.places) };
  const held = (item: Item) => {
    const check = checkHolder(item, item.holder, world);
    // Archived characters keep their items; they only refuse new ones.
    return check.ok || check.reason === 'archived';
  };
  if (!items.every(held)) {
    context.addIssue({ code: 'custom', message: 'Item with an unknown or invalid holder.', path: ['items'] });
  }
}

export function checkSubjects(
  backup: {
    characters: readonly Owned[];
    places: readonly Owned[];
    items: readonly Owned[];
    partyMembers: readonly Owned[];
    notes: readonly Note[];
  },
  context: z.RefinementCtx,
): void {
  const subjects: Record<NoteSubjectKind, Map<string, Owned>> = {
    place: byId(backup.places),
    item: byId(backup.items),
    partyMember: byId(backup.partyMembers),
    character: byId(backup.characters),
  };
  const resolves = (note: Note) =>
    !('id' in note.about) || subjects[note.about.kind].get(note.about.id)?.campaignId === note.campaignId;
  if (!backup.notes.every(resolves)) {
    context.addIssue({ code: 'custom', message: 'Note about an unknown subject.', path: ['notes'] });
  }
}

export type BackupV2 = z.output<typeof backupSchemaV2>;

export type BackupV3 = z.output<typeof backupSchemaV3>;

export type BackupV4 = z.output<typeof backupSchemaV4>;

export type BackupV5 = z.output<typeof backupSchemaV5>;

export type BackupV6 = z.output<typeof backupSchemaV6>;

export interface Backup {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  exportedAt: number;
  campaigns: Campaign[];
  characters: Character[];
  drafts: Draft[];
  items: Item[];
  places: Place[];
  partyMembers: PartyMember[];
  notes: Note[];
  allies: Ally[];
  companions: Companion[];
  packs: PackFile[];
  homebrewPacks: HomebrewPack[];
  homebrew: HomebrewEntry[];
}

export interface BackupData {
  campaigns: readonly Campaign[];
  characters: readonly Character[];
  drafts: readonly Draft[];
  items: readonly Item[];
  places: readonly Place[];
  partyMembers: readonly PartyMember[];
  notes: readonly Note[];
  allies: readonly Ally[];
  companions: readonly Companion[];
  packs: readonly PackFile[];
  homebrewPacks: readonly HomebrewPack[];
  homebrew: readonly HomebrewEntry[];
}

export type BackupV7 = Omit<Backup, 'version' | 'companions'> & { version: 7 };

export type BackupV8 = Omit<Backup, 'version'> & { version: 8 };

export type BackupRejection = 'invalid' | 'newer-version';

export type BackupResult = { ok: true; backup: Backup } | { ok: false; reason: BackupRejection };

const versionHeaderSchema = z.object({ format: z.literal(BACKUP_FORMAT), version: z.number() });

function converted<T>(
  parsed: { success: true; data: T } | { success: false },
  toCurrent: (backup: T) => Backup,
): BackupResult {
  return parsed.success ? { ok: true, backup: toCurrent(parsed.data) } : { ok: false, reason: 'invalid' };
}

export function parseBackup(input: string): BackupResult {
  let json: unknown;
  try {
    json = JSON.parse(input);
  } catch {
    return { ok: false, reason: 'invalid' };
  }
  const header = versionHeaderSchema.safeParse(json);
  if (!header.success) {
    return { ok: false, reason: 'invalid' };
  }
  switch (header.data.version) {
    case 1:
      return converted(backupSchemaV1.safeParse(json), (v1) => fromV8(fromV7(fromV6(fromV5(fromV4(fromV3(fromV2(fromV1(v1)))))))));
    case 2:
      return converted(backupSchemaV2.safeParse(json), (v2) => fromV8(fromV7(fromV6(fromV5(fromV4(fromV3(fromV2(v2))))))));
    case 3:
      return converted(backupSchemaV3.safeParse(json), (v3) => fromV8(fromV7(fromV6(fromV5(fromV4(fromV3(v3)))))));
    case 4:
      return converted(backupSchemaV4.safeParse(json), (v4) => fromV8(fromV7(fromV6(fromV5(fromV4(v4))))));
    case 5:
      return converted(backupSchemaV5.safeParse(json), (v5) => fromV8(fromV7(fromV6(fromV5(v5)))));
    case 6:
      return converted(backupSchemaV6.safeParse(json), (v6) => fromV8(fromV7(fromV6(v6))));
    case 7:
      return converted(backupSchemaV7.safeParse(json), (v7) => fromV8(fromV7(v7)));
    case 8:
      return converted(backupSchemaV8.safeParse(json), fromV8);
    case BACKUP_VERSION:
      return converted(backupSchemaV9.safeParse(json), (backup) => backup);
    default:
      return { ok: false, reason: header.data.version > BACKUP_VERSION ? 'newer-version' : 'invalid' };
  }
}

function fromV1(v1: z.output<typeof backupSchemaV1>): BackupV2 {
  return { ...v1, version: 2, characters: v1.characters.map(upgradeCharacterV1), drafts: [] };
}

function fromV2(v2: BackupV2): BackupV3 {
  return {
    ...v2,
    version: 3,
    characters: v2.characters.map(upgradeCharacterV2),
    drafts: v2.drafts.map(upgradeDraftV1),
    items: [],
    places: [],
    partyMembers: [],
    notes: [],
  };
}

function fromV3(v3: BackupV3): BackupV4 {
  return {
    ...v3,
    version: 4,
    characters: v3.characters.map(upgradeCharacterV3),
    partyMembers: v3.partyMembers.map(upgradePartyMemberV1),
    allies: [],
  };
}

function fromV4(v4: BackupV4): BackupV5 {
  return {
    ...v4,
    version: 5,
    campaigns: v4.campaigns.map(upgradeCampaignV1),
    packs: [],
    homebrew: [],
  };
}

// The same as Dexie version 8: existing homebrew becomes the first homebrew pack, on in every campaign.
function fromV5(v5: BackupV5): BackupV6 {
  const hasHomebrew = v5.homebrew.length > 0;
  return {
    ...v5,
    version: 6,
    campaigns: hasHomebrew ? v5.campaigns.map(withFirstHomebrewPack) : v5.campaigns,
    homebrewPacks: hasHomebrew ? [firstHomebrewPack(v5.exportedAt)] : [],
  };
}

// Packs and homebrew reach format 2 while parsing. Characters become manual, as Dexie version 12 makes them.
function fromV6(v6: BackupV6): BackupV7 {
  return {
    ...v6,
    version: 7,
    campaigns: v6.campaigns.map(upgradeCampaignV2),
    characters: v6.characters.map(upgradeCharacterV5),
    drafts: v6.drafts.map(upgradeDraftV2),
    items: v6.items.map(upgradeItemV2),
  };
}

function fromV7(v7: BackupV7): BackupV8 {
  return { ...v7, version: 8, companions: [] };
}

// The same as Dexie version 24: the PHB, built in before, is on in every campaign.
function fromV8(v8: BackupV8): Backup {
  return { ...v8, version: BACKUP_VERSION, campaigns: v8.campaigns.map(withPhbPack) };
}

export function serializeBackup(data: BackupData, now: number): string {
  const backup: Backup = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: now,
    campaigns: [...data.campaigns],
    characters: [...data.characters],
    drafts: [...data.drafts],
    items: [...data.items],
    places: [...data.places],
    partyMembers: [...data.partyMembers],
    notes: [...data.notes],
    allies: [...data.allies],
    companions: [...data.companions],
    packs: [...data.packs],
    homebrewPacks: [...data.homebrewPacks],
    homebrew: [...data.homebrew],
  };
  return JSON.stringify(backup, null, 2);
}

export function backupFileName(now: number): string {
  const date = new Date(now);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `gefera-backup-${String(date.getFullYear())}-${month}-${day}.json`;
}
