import { CHALLENGE_RATINGS, CREATURE_SIZES, type Challenge, type CreatureFilter, type CreatureSize } from '@/domain/creature';
import { slugOf } from '@/domain/library';
import type { LibraryEntry, LibraryEntryOf } from '@/domain/pack';

// By the order of the ratings; a creature without a rating is over any limit.
export function challengeAtMost(challenge: Challenge | null, max: Challenge): boolean {
  return challenge !== null && CHALLENGE_RATINGS.indexOf(challenge) <= CHALLENGE_RATINGS.indexOf(max);
}

const sizeIndex = (size: CreatureSize) => CREATURE_SIZES.indexOf(size);

// A table by level: index 0 is level 1, the last value holds above the table.
function atLevel<T>(table: readonly T[], level: number): T | undefined {
  return table[Math.min(Math.max(level, 1), table.length) - 1];
}

export function creatureFits(entry: LibraryEntryOf<'creature'>, filter: CreatureFilter, level: number): boolean {
  const creature = entry.entry;
  if (filter.slugs?.includes(slugOf(entry)) === true) {
    return true;
  }
  if (filter.types?.includes(creature.creatureType) !== true) {
    return false;
  }
  const maxChallenge = filter.maxChallenge === undefined ? undefined : atLevel(filter.maxChallenge, level);
  if (maxChallenge !== undefined && !challengeAtMost(creature.challenge, maxChallenge)) {
    return false;
  }
  if (filter.maxSize !== undefined && sizeIndex(creature.size) > sizeIndex(filter.maxSize)) {
    return false;
  }
  if (filter.swarms === false && creature.swarm !== null) {
    return false;
  }
  if (creature.speed.fly !== undefined && filter.flyFrom !== undefined && level < filter.flyFrom) {
    return false;
  }
  return creature.speed.swim === undefined || filter.swimFrom === undefined || level >= filter.swimFrom;
}

export function fittingCreatures(entries: readonly LibraryEntry[], filter: CreatureFilter, level: number): LibraryEntryOf<'creature'>[] {
  return entries.filter((entry): entry is LibraryEntryOf<'creature'> => entry.type === 'creature' && creatureFits(entry, filter, level));
}

function joined<T>(lists: readonly (readonly T[] | undefined)[]): T[] | undefined {
  const all = [...new Set(lists.flatMap((list) => list ?? []))];
  return all.length === 0 ? undefined : all;
}

// Per level the larger of the two limits, the shorter table repeating its last value.
function largerTable(a: readonly Challenge[], b: readonly Challenge[]): Challenge[] {
  return Array.from({ length: Math.max(a.length, b.length) }, (_, index) => {
    const x = atLevel(a, index + 1);
    const y = atLevel(b, index + 1);
    return x === undefined ? y : y === undefined || challengeAtMost(y, x) ? x : y;
  }).filter((max): max is Challenge => max !== undefined);
}

// The base filter with every widen folded in. A limit the base doesn't have stays absent, so a widen never narrows; the
// base's swarm limit stays as it is.
export function widenedFilter(base: CreatureFilter, widens: readonly CreatureFilter[]): CreatureFilter {
  const types = joined([base.types, ...widens.map((widen) => widen.types)]);
  const slugs = joined([base.slugs, ...widens.map((widen) => widen.slugs)]);
  const maxChallenge = widens.reduce(
    (table, widen) => (table === undefined || widen.maxChallenge === undefined ? table : largerTable(table, widen.maxChallenge)),
    base.maxChallenge,
  );
  const maxSize = widens.reduce(
    (size, widen) => (size === undefined || widen.maxSize === undefined || sizeIndex(widen.maxSize) <= sizeIndex(size) ? size : widen.maxSize),
    base.maxSize,
  );
  const flyFrom = widens.reduce((from, widen) => (from === undefined || widen.flyFrom === undefined ? from : Math.min(from, widen.flyFrom)), base.flyFrom);
  const swimFrom = widens.reduce((from, widen) => (from === undefined || widen.swimFrom === undefined ? from : Math.min(from, widen.swimFrom)), base.swimFrom);
  return {
    ...(types === undefined ? {} : { types }),
    ...(slugs === undefined ? {} : { slugs }),
    ...(maxChallenge === undefined ? {} : { maxChallenge }),
    ...(maxSize === undefined ? {} : { maxSize }),
    ...(flyFrom === undefined ? {} : { flyFrom }),
    ...(swimFrom === undefined ? {} : { swimFrom }),
    ...(base.swarms === undefined ? {} : { swarms: base.swarms }),
  };
}
