import { z } from './zodConfig';
import { CONDITIONS, EXHAUSTION, inListOrder, type Condition } from '@/rules/conditions';
import { BUILD_LIMITS, CHARACTER_LIMITS, type HitPoints, type Range } from './character';
import { COMPANION_ROLES, CREATURE_TYPES, type CompanionRole, type CreatureType, type CreatureUses } from './creature';
import { NAME_MAX_LENGTH, type Name } from './name';
import { PACK_LIMITS, type CreatureEntry, type LibraryRef } from './pack';
import { CREATURE_LIMITS, creatureEntrySchema, libraryRefSchema } from './packSchema';
import { ranged, timestamp, unique } from './schemaParts';

// A familiar, steed, companion or summons of a character. `grant` is the key of the effect or spell summons that
// made it (`<entryId>#<companion id>`), null when added by hand. `role` is the grant's, `companion` when added by hand.
// `state` is the key of the state it holds in, set when the state brings it up. `creatureType` is the type the owner
// picked in place of the creature's own. The creature is a copy, so it outlives its pack. `actionUses` counts the uses
// spent per attack or action name. `hitPoints.max` is the maximum its hit points were last written against: the
// maximum shown follows the owner.
export interface Companion {
  id: string;
  characterId: string;
  campaignId: string;
  grant: string | null;
  role: CompanionRole;
  state: string | null;
  nickname: string | null;
  // Names of the other forms it has been, oldest first; the current form's name is `nickname`.
  formNames: { form: string; name: string | null }[];
  creature: CreatureEntry;
  libraryRef: LibraryRef;
  castLevel: number | null;
  creatureType: CreatureType | null;
  hitPoints: HitPoints;
  conditions: Condition[];
  exhaustion: number;
  actionUses: Record<string, number>;
  setAside: boolean;
  createdAt: number;
  updatedAt: number;
}

// `perCharacter` counts dismissed companions too.
export const COMPANION_LIMITS = {
  castLevel: { min: 1, max: 9 },
  // A creature's numbers can add up to a maximum of 0.
  hitPoints: { ...CHARACTER_LIMITS.hitPoints, max: { min: 0, max: CHARACTER_LIMITS.hitPoints.max.max } },
  used: { min: 0, max: CREATURE_LIMITS.uses.max },
  perCharacter: 20,
  formNames: 50,
} as const satisfies {
  castLevel: Range;
  hitPoints: Record<keyof HitPoints, Range>;
  used: Range;
  perCharacter: number;
  formNames: number;
};

// A grant and a state are both `<entryId>#<id>`.
const GRANT_PATTERN = /^[^#\s]+#[a-z0-9][a-z0-9-]{0,99}$/;

const id = z.string().min(1);

const nicknameSchema = z
  .string()
  .max(NAME_MAX_LENGTH)
  .refine((value) => value.length > 0 && value === value.trim())
  .nullable();

const usesMax = (uses: CreatureUses) => (uses.kind === 'recharge' ? 1 : uses.count);

function usesFit({ creature, actionUses }: Pick<Companion, 'creature' | 'actionUses'>): boolean {
  const limits = new Map(
    [...creature.attacks, ...creature.actions].flatMap((part) => (part.uses === null ? [] : [[part.name, usesMax(part.uses)] as const])),
  );
  return Object.entries(actionUses).every(([name, used]) => {
    const limit = limits.get(name);
    return limit !== undefined && used <= limit;
  });
}

export const companionSchema = z
  .strictObject({
    id,
    characterId: id,
    campaignId: id,
    grant: z.string().max(BUILD_LIMITS.keyMaxLength).regex(GRANT_PATTERN).nullable(),
    role: z.enum(COMPANION_ROLES),
    state: z.string().max(BUILD_LIMITS.keyMaxLength).regex(GRANT_PATTERN).nullable(),
    nickname: nicknameSchema,
    formNames: z
      .array(z.strictObject({ form: z.string().min(1).max(BUILD_LIMITS.keyMaxLength), name: nicknameSchema }))
      .max(COMPANION_LIMITS.formNames)
      .refine((entries) => unique(entries.map((entry) => entry.form))),
    // A copy in the current creature format: a later format change also needs an upgrade for stored companions.
    creature: creatureEntrySchema,
    libraryRef: libraryRefSchema,
    castLevel: ranged(COMPANION_LIMITS.castLevel).nullable(),
    creatureType: z.enum(CREATURE_TYPES).nullable(),
    hitPoints: z.strictObject({
      current: ranged(COMPANION_LIMITS.hitPoints.current),
      max: ranged(COMPANION_LIMITS.hitPoints.max),
      temporary: ranged(COMPANION_LIMITS.hitPoints.temporary),
    }),
    conditions: z.array(z.enum(CONDITIONS)).refine(unique),
    exhaustion: ranged(EXHAUSTION),
    actionUses: z.record(z.string().min(1).max(PACK_LIMITS.nameMaxLength), ranged(COMPANION_LIMITS.used)),
    setAside: z.boolean(),
    createdAt: timestamp,
    updatedAt: timestamp,
  })
  .refine((companion) => companion.libraryRef.entryId === companion.creature.id)
  .refine((companion) => companion.formNames.every((entry) => entry.form !== companion.creature.id))
  .refine(usesFit);

export function isStorableCompanion(companion: Companion): boolean {
  return companionSchema.safeParse(companion).success;
}

export interface CompanionFields {
  grant: string | null;
  role: CompanionRole;
  state: string | null;
  nickname: Name | null;
  creature: CreatureEntry;
  libraryRef: LibraryRef;
  castLevel: number | null;
  creatureType: CreatureType | null;
  // Worked out by the rules from the creature and its owner.
  maxHitPoints: number;
}

export function newCompanion({
  id,
  owner,
  fields,
  now,
}: {
  id: string;
  owner: { id: string; campaignId: string };
  fields: CompanionFields;
  now: number;
}): Companion {
  return {
    id,
    characterId: owner.id,
    campaignId: owner.campaignId,
    grant: fields.grant,
    role: fields.role,
    state: fields.state,
    nickname: fields.nickname,
    formNames: [],
    creature: fields.creature,
    libraryRef: { ...fields.libraryRef },
    castLevel: fields.castLevel,
    creatureType: fields.creatureType,
    hitPoints: { current: fields.maxHitPoints, max: fields.maxHitPoints, temporary: 0 },
    conditions: [],
    exhaustion: 0,
    actionUses: {},
    setAside: false,
    createdAt: now,
    updatedAt: now,
  };
}

export type CompanionPatch = Partial<
  Pick<
    Companion,
    'nickname' | 'formNames' | 'creature' | 'libraryRef' | 'castLevel' | 'creatureType' | 'hitPoints' | 'conditions' | 'exhaustion' | 'actionUses' | 'setAside'
  >
>;

// Null when the patch changes nothing, so an unchanged companion keeps its updated time. A new creature starts with no
// uses spent unless the patch says otherwise.
export function withCompanionPatch(companion: Companion, patch: CompanionPatch, now: number): Companion | null {
  const newCreature = patch.creature !== undefined && JSON.stringify(patch.creature) !== JSON.stringify(companion.creature);
  const normalized: CompanionPatch = {
    ...patch,
    ...(patch.conditions === undefined ? {} : { conditions: inListOrder(patch.conditions) }),
    ...(newCreature && patch.actionUses === undefined ? { actionUses: {} } : {}),
  };
  const patched: Companion = { ...companion, ...normalized };
  const keys = Object.keys(normalized) as (keyof CompanionPatch)[];
  const same = keys.every((key) => JSON.stringify(patched[key]) === JSON.stringify(companion[key]));
  return same ? null : { ...patched, updatedAt: now };
}

// A form is the creature entry. A form it has never been takes the current name.
export function namesAfterFormChange(
  companion: Pick<Companion, 'nickname' | 'creature' | 'formNames'>,
  form: string,
): Pick<Companion, 'nickname' | 'formNames'> {
  if (form === companion.creature.id) {
    return { nickname: companion.nickname, formNames: companion.formNames };
  }
  const remembered = companion.formNames.find((entry) => entry.form === form);
  const others = companion.formNames.filter((entry) => entry.form !== form);
  return {
    nickname: remembered === undefined ? companion.nickname : remembered.name,
    formNames: [...others, { form: companion.creature.id, name: companion.nickname }].slice(-COMPANION_LIMITS.formNames),
  };
}
