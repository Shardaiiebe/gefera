import type { Build, Proficiencies, ToolProficiency } from '@/domain/character';
import type { ChoiceSpec, Effect } from '@/domain/effects';
import { isRandomId } from '@/domain/id';
import type { Library } from '@/domain/library';
import type { Ability } from './abilities';
import { activeEffects, choiceKey, type EffectSource, type SheetSource } from './deriveSources';
import { proficiencyWords } from './proficiencyMatch';
import { SKILL_IDS, type SkillId, type SkillProficiency } from './skills';

export interface Granted<T> {
  key: string;
  value: T;
  source: SheetSource;
  // The library lacks the entry and its slug is a homebrew entry's random id, which names nothing. It keeps its key, and
  // the stored list keeps the name it had.
  missing?: true;
}

export interface ListGrants {
  tools: Granted<ToolProficiency>[];
  languages: Granted<string>[];
  armor: Granted<string>[];
  weapons: Granted<string>[];
}

export interface SourcedEntry {
  name: string;
  key: string | null;
  source: SheetSource | null;
}

export type SourcedTool = ToolProficiency & { key: string | null; source: SheetSource | null };

export interface SourcedLists {
  tools: SourcedTool[];
  languages: SourcedEntry[];
  armor: SourcedEntry[];
  weapons: SourcedEntry[];
}

// Stored list names for the armour and weapon classes a pack grants by id.
const CLASS_NAMES: Readonly<Record<string, string>> = {
  light: 'Light armour',
  medium: 'Medium armour',
  heavy: 'Heavy armour',
  shield: 'Shields',
  simple: 'Simple weapons',
  martial: 'Martial weapons',
};

export const TOOL_PICK_PREFIX = 'tool:';

export function isSkill(value: string): value is SkillId {
  return SKILL_IDS.some((skill) => skill === value);
}

export function picksOf(build: Build, source: EffectSource, chooseId: string): string[] {
  return build.picks[choiceKey(source.entry.id, chooseId, source.take)] ?? [];
}

export function skillGrants(build: Build, sources: readonly EffectSource[]): Map<SkillId, Granted<SkillProficiency>> {
  const grants = new Map<SkillId, Granted<SkillProficiency>>();
  const grant = (skill: SkillId, level: SkillProficiency, source: SheetSource) => {
    const held = grants.get(skill);
    if (held === undefined || (held.value === 'proficient' && level === 'expertise')) {
      grants.set(skill, { key: `skill:${skill}`, value: level, source });
    }
  };
  const expertise: { skill: SkillId; source: SheetSource }[] = [];
  for (const source of sources) {
    for (const { effect } of activeEffects(source)) {
      if (effect.kind === 'proficiency' && effect.type === 'skill') {
        grant(effect.skill, effect.level ?? 'proficient', source.source);
      } else if (effect.kind === 'choose' && effect.of.type === 'skill') {
        for (const pick of picksOf(build, source, effect.id).filter(isSkill)) {
          grant(pick, 'proficient', source.source);
        }
      } else if (effect.kind === 'choose' && effect.of.type === 'expertise') {
        expertise.push(...picksOf(build, source, effect.id).filter(isSkill).map((skill) => ({ skill, source: source.source })));
      }
    }
  }
  for (const { skill, source } of expertise) {
    if (grants.has(skill)) {
      grant(skill, 'expertise', source);
    }
  }
  return grants;
}

const PROFICIENCY_CHOICES = ['skill', 'tool', 'language', 'weapon'] as const;

type ProficiencyChoice = (typeof PROFICIENCY_CHOICES)[number];

function isProficiencyChoice(type: ChoiceSpec['type']): type is ProficiencyChoice {
  return PROFICIENCY_CHOICES.some((each) => each === type);
}

// A skill, tool, language or weapon an entry of the build gives, or a choice (`key`) picked, with the entry's name.
export interface BuildGrant {
  type: ProficiencyChoice;
  id: string;
  key: string | null;
  source: string;
}

function grantOf(effect: Effect): Pick<BuildGrant, 'type' | 'id'> | null {
  if (effect.kind !== 'proficiency') {
    return null;
  }
  switch (effect.type) {
    case 'skill':
      return { type: 'skill', id: effect.skill };
    case 'tool':
      return { type: 'tool', id: effect.tool };
    case 'language':
      return { type: 'language', id: effect.language };
    case 'weapon':
      return { type: 'weapon', id: effect.weapon };
    default:
      return null;
  }
}

export function proficiencyGrants(build: Build, sources: readonly EffectSource[]): BuildGrant[] {
  return sources.flatMap((source) =>
    activeEffects(source).flatMap(({ effect }): BuildGrant[] => {
      const { name } = source.source;
      if (effect.kind === 'choose') {
        const { type } = effect.of;
        const key = choiceKey(source.entry.id, effect.id, source.take);
        return isProficiencyChoice(type) ? (build.picks[key] ?? []).map((id) => ({ type, id, key, source: name })) : [];
      }
      const grant = grantOf(effect);
      return grant === null ? [] : [{ ...grant, key: null, source: name }];
    }),
  );
}

// The picks another entry or choice also gives, with the first such entry's name ("Also from Criminal").
export function alsoFrom(choice: { key: string; spec: ChoiceSpec; picked: readonly string[] }, grants: readonly BuildGrant[]): Map<string, string> {
  const also = new Map<string, string>();
  for (const { type, id, key, source } of grants) {
    if (type === choice.spec.type && key !== choice.key && choice.picked.includes(id) && !also.has(id)) {
      also.set(id, source);
    }
  }
  return also;
}

export function saveGrants(
  firstClass: { id: string; name: string; saves: readonly Ability[] } | null,
  sources: readonly EffectSource[],
): Map<Ability, SheetSource> {
  const grants = new Map<Ability, SheetSource>();
  if (firstClass !== null) {
    for (const ability of firstClass.saves) {
      grants.set(ability, { id: firstClass.id, name: firstClass.name, level: null });
    }
  }
  for (const source of sources) {
    for (const { effect } of activeEffects(source)) {
      if (effect.kind === 'proficiency' && effect.type === 'save' && !grants.has(effect.ability)) {
        grants.set(effect.ability, source.source);
      }
    }
  }
  return grants;
}

function toolOf(library: Library, tool: string): ToolProficiency | null {
  const entry = library.bySlug('tool', tool);
  return entry === undefined ? null : { name: entry.entry.name, proficiency: 'proficient', ability: entry.entry.ability };
}

function listName(library: Library, type: 'language' | 'item', value: string): string | null {
  return CLASS_NAMES[value] ?? library.bySlug(type, value)?.entry.name ?? null;
}

export function listGrants(build: Build, sources: readonly EffectSource[], library: Library): ListGrants {
  const lists: ListGrants = { tools: [], languages: [], armor: [], weapons: [] };
  const add = <T>(list: Granted<T>[], key: string, value: T, source: SheetSource, missing = false) => {
    if (!list.some((entry) => entry.key === key)) {
      list.push({ key, value, source, ...(missing ? { missing: true as const } : {}) });
    }
  };
  const tool = (slug: string, source: SheetSource) => {
    const found = toolOf(library, slug);
    add(lists.tools, `${TOOL_PICK_PREFIX}${slug}`, found ?? { name: slug, proficiency: 'proficient', ability: null }, source, found === null && isRandomId(slug));
  };
  const language = (slug: string, source: SheetSource) => {
    const found = listName(library, 'language', slug);
    add(lists.languages, `language:${slug}`, found ?? slug, source, found === null && isRandomId(slug));
  };
  const weapon = (slug: string, source: SheetSource) => {
    const found = listName(library, 'item', slug);
    add(lists.weapons, `weapon:${slug}`, found ?? slug, source, found === null && isRandomId(slug));
  };
  const expertise: string[] = [];
  for (const source of sources) {
    for (const { effect } of activeEffects(source)) {
      if (effect.kind === 'proficiency') {
        switch (effect.type) {
          case 'tool':
            tool(effect.tool, source.source);
            break;
          case 'language':
            language(effect.language, source.source);
            break;
          case 'armor':
            add(lists.armor, `armor:${effect.armor}`, CLASS_NAMES[effect.armor] ?? effect.armor, source.source);
            break;
          case 'weapon':
            weapon(effect.weapon, source.source);
            break;
          default:
            break;
        }
      } else if (effect.kind === 'choose') {
        const picks = picksOf(build, source, effect.id);
        switch (effect.of.type) {
          case 'tool':
            picks.forEach((pick) => {
              tool(pick, source.source);
            });
            break;
          case 'language':
            picks.forEach((pick) => {
              language(pick, source.source);
            });
            break;
          case 'weapon':
            picks.forEach((pick) => {
              weapon(pick, source.source);
            });
            break;
          case 'expertise':
            expertise.push(...picks);
            break;
          default:
            break;
        }
      }
    }
  }
  for (const held of lists.tools.filter((entry) => expertise.includes(entry.key))) {
    held.value = { ...held.value, proficiency: 'expertise' };
  }
  return lists;
}

function nameKey(name: string): string {
  return name.trim().toLocaleLowerCase('en');
}

// The stored list holds the granted entries and the player's extras; extras are what no grant names. A name only a
// lapsed pick grants is left out while it lapses.
function mergedList<T extends { name: string }>(
  granted: readonly Granted<T>[],
  lapsed: readonly Granted<{ name: string }>[],
  stored: readonly T[],
  removed: ReadonlySet<string>,
  keyOf: (name: string) => string = nameKey,
): (T & { key: string | null; source: SheetSource | null })[] {
  const grantedNames = new Set([...granted, ...lapsed].filter((entry) => entry.missing !== true).map((entry) => keyOf(entry.value.name)));
  return [
    ...granted
      .filter((entry) => entry.missing !== true && !removed.has(entry.key))
      .map((entry) => ({ ...entry.value, key: entry.key, source: entry.source })),
    ...stored
      .filter((entry) => !grantedNames.has(keyOf(entry.name)))
      .map((entry) => ({ ...entry, key: null, source: null })),
  ];
}

const named = (grants: readonly Granted<string>[]) => grants.map((grant) => ({ ...grant, value: { name: grant.value } }));
const names = (list: readonly string[]) => list.map((name) => ({ name }));

export function sourcedLists(grants: ListGrants, stored: Proficiencies, removed: ReadonlySet<string>, lapsed: ListGrants): SourcedLists {
  return {
    tools: mergedList(grants.tools, lapsed.tools, stored.tools, removed),
    languages: mergedList(named(grants.languages), named(lapsed.languages), names(stored.languages), removed),
    armor: mergedList(named(grants.armor), named(lapsed.armor), names(stored.armor), removed, proficiencyWords),
    weapons: mergedList(named(grants.weapons), named(lapsed.weapons), names(stored.weapons), removed, proficiencyWords),
  };
}

function keptNames<T extends { name: string }>(
  stored: readonly T[],
  before: readonly Granted<{ name: string }>[],
  after: readonly Granted<{ name: string }>[],
  keyOf: (name: string) => string = nameKey,
): T[] {
  const granted = new Set(after.map((grant) => keyOf(grant.value.name)));
  const lost = new Set(before.map((grant) => keyOf(grant.value.name)).filter((key) => !granted.has(key)));
  return stored.filter((entry) => !lost.has(keyOf(entry.name)));
}

// The stored lists hold what the old grants gave next to the player's extras, so a name only the old grants gave goes.
export function withoutLostGrants(stored: Proficiencies, before: ListGrants, after: ListGrants): Proficiencies {
  const kept = (list: readonly string[], from: readonly Granted<string>[], to: readonly Granted<string>[], keyOf?: (name: string) => string) =>
    keptNames(names(list), named(from), named(to), keyOf).map((entry) => entry.name);
  return {
    tools: keptNames(stored.tools, before.tools, after.tools),
    languages: kept(stored.languages, before.languages, after.languages),
    armor: kept(stored.armor, before.armor, after.armor, proficiencyWords),
    weapons: kept(stored.weapons, before.weapons, after.weapons, proficiencyWords),
  };
}

// The lapsed entry whose grant of `name` keeps that name off its list while it lapses, matched as `sourcedLists` does.
export function lapsedGrantOf(lapsed: ListGrants, list: keyof ListGrants, name: string): SheetSource | null {
  const keyOf = list === 'armor' || list === 'weapons' ? proficiencyWords : nameKey;
  const grants: readonly Granted<{ name: string }>[] = list === 'tools' ? lapsed.tools : named(lapsed[list]);
  return grants.find((grant) => keyOf(grant.value.name) === keyOf(name))?.source ?? null;
}

export function listKeys(entries: readonly SourcedEntry[]): string[] {
  return entries.map((entry) => entry.key ?? entry.name);
}

export function grantedKeys(entries: readonly SourcedEntry[]): string[] {
  return listKeys(entries.filter((entry) => entry.source !== null));
}

// The weapons a group the player adds would repeat: those granted, and those a lapsed pick would grant, which keep the
// group off the list while it lapses.
export function heldWeaponKeys(weapons: readonly SourcedEntry[], lapsed: ListGrants): string[] {
  return [...grantedKeys(weapons), ...lapsed.weapons.map((grant) => grant.key)];
}
