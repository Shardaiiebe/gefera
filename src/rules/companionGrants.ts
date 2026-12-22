import type { Character } from '@/domain/character';
import type { Companion } from '@/domain/companion';
import type { CompanionRole, CreatureFilter, CreatureRule } from '@/domain/creature';
import type { Library } from '@/domain/library';
import type { LibraryEntryOf } from '@/domain/pack';
import { ABILITIES, abilityModifier, type Ability } from './abilities';
import type { AppliedCreatureRule, SourcedCreatureRule } from './companionSheet';
import { widenedFilter } from './creatureFilter';
import type { CreatureTermContext } from './creatureNumbers';
import type { Sheet, SheetSource } from './derive';
import { MAX_LEVEL, MIN_LEVEL, proficiencyBonus, totalLevel } from './level';
import { evaluate } from './value';

// What grants a character a companion: a companion effect it holds, or the summons of a spell it has. `key` is
// `<entry id>#<id>` (`item:<item id>#<id>` on an item), the key a stored companion names as its grant.
export interface CompanionGrant {
  key: string;
  name: string;
  role: CompanionRole;
  source: SheetSource;
  level: number;
  classId: string | null;
  state: { key: string; name: string; active: boolean } | null;
  // The grant's own filter with every widen folded in.
  filter: CreatureFilter;
  // The summons' own rules and every creature rule on this key, widens apart.
  rules: SourcedCreatureRule[];
  spellcasting: { attack: number; dc: number } | null;
  // A summons' own spell level.
  spellLevel: number | null;
}

type Casting = { attack: number; dc: number } | null;

function castingOf(line: { attack: number; dc: number } | undefined): Casting {
  return line === undefined ? null : { attack: line.attack, dc: line.dc };
}

// The casting line of the first key that has one, else the first line.
function lineOf(sheet: Sheet, keys: readonly (string | null)[]) {
  return keys.flatMap((key) => sheet.spellcasting.filter((line) => line.key === key))[0] ?? sheet.spellcasting[0];
}

function modifiersOf(scores: Record<Ability, number>): Record<Ability, number> {
  return Object.fromEntries(ABILITIES.map((ability) => [ability, abilityModifier(scores[ability])])) as Record<Ability, number>;
}

export function companionGrants(character: Character, sheet: Sheet, library: Library): CompanionGrant[] {
  const rulesOn = (key: string) => sheet.creatureRules.filter((rule) => rule.on === key);
  const widensOn = (key: string) => rulesOn(key).flatMap(({ rule }) => (rule.rule === 'widen' ? [rule.creatures] : []));
  const appliedOn = (key: string): SourcedCreatureRule[] => rulesOn(key).flatMap(({ rule, source }) => (rule.rule === 'widen' ? [] : [{ rule, source }]));
  const fromEffects = sheet.companionGrants.map(
    (grant): CompanionGrant => ({
      key: grant.key,
      name: grant.name,
      role: grant.role,
      source: grant.source,
      level: grant.level,
      classId: grant.classId,
      state: grant.state,
      filter: widenedFilter(grant.creatures, widensOn(grant.key)),
      rules: appliedOn(grant.key),
      spellcasting: castingOf(lineOf(sheet, [grant.classId, grant.source.id])),
      spellLevel: null,
    }),
  );
  const seen = new Set(fromEffects.map((grant) => grant.key));
  const context = { level: sheet.level, abilityModifiers: modifiersOf(sheet.abilityScores), proficiencyBonus: sheet.proficiencyBonus };
  const applied = (rule: CreatureRule): AppliedCreatureRule => (rule.rule === 'minHitPoints' ? { rule: 'minHitPoints', value: evaluate(rule.value, context) } : rule);
  const fromSpells: CompanionGrant[] = [];
  for (const row of character.spells) {
    const entry = row.libraryRef === null || sheet.lapsedRows.spells.has(row.id) ? undefined : library.get(row.libraryRef);
    if (entry?.type !== 'spell' || entry.entry.summons === undefined) {
      continue;
    }
    const { summons } = entry.entry;
    const key = `${entry.id}#${summons.id}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    const source = { id: entry.id, name: entry.entry.name, level: null };
    const own = summons.rules ?? [];
    const lineContext = sheet.spellLineContexts.get(row.id);
    fromSpells.push({
      key,
      name: entry.entry.name,
      role: summons.role,
      source,
      level: sheet.level,
      classId: null,
      state: null,
      filter: widenedFilter(summons.creatures, [...own.flatMap((rule) => (rule.rule === 'widen' ? [rule.creatures] : [])), ...widensOn(key)]),
      rules: [...own.flatMap((rule) => (rule.rule === 'widen' ? [] : [{ rule: applied(rule), source }])), ...appliedOn(key)],
      spellcasting: lineContext === undefined ? castingOf(sheet.spellcasting[0]) : { attack: lineContext.attack, dc: lineContext.dc },
      spellLevel: entry.entry.level,
    });
  }
  return [...fromEffects, ...fromSpells];
}

// The numbers a companion's creature is read with. Without a sheet (a manual owner) they come from the stored values;
// without a grant (a companion added by hand) from the owner as a whole.
export function termContext(character: Character, sheet: Sheet | null, grant: CompanionGrant | null, castLevel: number | null): CreatureTermContext {
  if (sheet === null) {
    const level = Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, totalLevel(character.classes)));
    return { proficiencyBonus: proficiencyBonus(level), abilityModifiers: modifiersOf(character.abilityScores), level, spellcasting: null, castLevel };
  }
  return {
    proficiencyBonus: sheet.proficiencyBonus,
    abilityModifiers: modifiersOf(sheet.abilityScores),
    level: grant?.level ?? sheet.level,
    spellcasting: grant === null ? castingOf(sheet.spellcasting[0]) : grant.spellcasting,
    castLevel,
  };
}

function activeGrantsOf(companions: readonly Companion[]): Set<string> {
  return new Set(companions.flatMap((companion) => (companion.grant === null || companion.setAside ? [] : [companion.grant])));
}

// The grants without a companion out, a state grant only while its state holds.
export function addableGrants(grants: readonly CompanionGrant[], companions: readonly Companion[]): CompanionGrant[] {
  const taken = activeGrantsOf(companions);
  return grants.filter((grant) => !taken.has(grant.key) && (grant.state === null || grant.state.active));
}

export interface StateCompanionSyncInput {
  companions: readonly Companion[];
  activeStates: ReadonlySet<string>;
  // Null without the rules (no library, or content missing): nothing is brought up then.
  grants: readonly CompanionGrant[] | null;
  creatures: (filter: CreatureFilter, level: number) => LibraryEntryOf<'creature'>[] | null;
}

export interface StateCompanionSync {
  // The companions whose state no longer holds.
  end: string[];
  // Each state grant that holds without a companion out, when exactly one creature fits it.
  bringUp: { grant: CompanionGrant; creature: LibraryEntryOf<'creature'> }[];
}

export function stateCompanionSync({ companions, activeStates, grants, creatures }: StateCompanionSyncInput): StateCompanionSync {
  const end = companions.flatMap((companion) => (companion.state !== null && !activeStates.has(companion.state) ? [companion.id] : []));
  const ended = new Set(end);
  const taken = activeGrantsOf(companions.filter((companion) => !ended.has(companion.id)));
  const bringUp = (grants ?? []).flatMap((grant) => {
    if (grant.state === null || !activeStates.has(grant.state.key) || taken.has(grant.key)) {
      return [];
    }
    const fitting = creatures(grant.filter, grant.level) ?? [];
    const [only] = fitting;
    return fitting.length === 1 && only !== undefined ? [{ grant, creature: only }] : [];
  });
  return { end, bringUp };
}

export function bringBackRefusal(companion: Companion, companions: readonly Companion[]): 'oneAtATime' | null {
  const out = companion.grant !== null && companions.some((other) => other.id !== companion.id && other.grant === companion.grant && !other.setAside);
  return out ? 'oneAtATime' : null;
}
