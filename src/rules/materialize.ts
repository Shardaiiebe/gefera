import type { Character, Proficiencies, SpellSet } from '@/domain/character';
import type { Item } from '@/domain/inventory';
import { itemResourceOf, keptUses } from '@/domain/itemUses';
import { slugOfId, type Library } from '@/domain/library';
import { spellFromEntry } from '@/domain/libraryCopy';
import { listSlugOf, listSpellId } from '@/domain/listSpells';
import { clampUsed, HIT_DICE, type HitDie, type Resource, type SlotCount, type Spell } from '@/domain/play';
import { ABILITIES } from './abilities';
import { derive, hasMissingContent, type DerivedResource, type DerivedSpell, type Sheet } from './derive';
import { SKILL_IDS } from './skills';
import { endedWith } from './states';

function spellRow(derived: DerivedSpell, existing: Spell | undefined): Spell {
  return {
    id: derived.id,
    name: derived.name,
    level: derived.level,
    prepared: existing?.prepared ?? derived.book === null,
    alwaysPrepared: derived.alwaysPrepared,
    concentration: derived.concentration,
    ritual: derived.ritual,
    notes: existing?.notes ?? '',
    libraryRef: derived.libraryRef,
    source: derived.source,
    countsFor: existing?.countsFor ?? null,
  };
}

function keptFor(resourceId: string, items: readonly Item[]): number {
  const owner = itemResourceOf(resourceId);
  const item = owner === null ? undefined : items.find((candidate) => candidate.id === owner.itemId);
  return owner === null || item === undefined ? 0 : keptUses(item, owner.key);
}

function resourceRow(derived: DerivedResource, existing: Resource | undefined, items: readonly Item[]): Resource {
  return clampUsed(
    {
      id: derived.id,
      name: derived.name,
      max: derived.max,
      used: existing?.used ?? keptFor(derived.id, items),
      pool: derived.pool,
      recovery: structuredClone(derived.recovery),
      source: derived.id,
    },
    derived.max,
  );
}

// A sourced row whose grant no longer owns its spell, while another grant holds the spell as a row not stored yet, is
// that row renamed: a merged row's id follows the first grant in source order, so a grant gained at a level or lost with
// an item would otherwise drop the row's notes, Prepared mark and place in spell sets.
export function regrantedIds(stored: readonly Spell[], derived: readonly DerivedSpell[], lapsed: ReadonlySet<string>): Map<string, string> {
  const derivedIds = new Set(derived.map((spell) => spell.id));
  const taken = new Set(stored.map((spell) => spell.id));
  const renamed = new Map<string, string>();
  for (const spell of stored) {
    if (spell.source === null || spell.libraryRef === null || derivedIds.has(spell.id) || lapsed.has(spell.id)) {
      continue;
    }
    const slug = slugOfId(spell.libraryRef.entryId);
    const row = derived.find((each) => each.slug === slug);
    if (row !== undefined && !taken.has(row.id)) {
      renamed.set(spell.id, row.id);
      taken.add(row.id);
    }
  }
  return renamed;
}

// Sourced rows are replaced in place and dropped when no longer derived, unless a lapsed pick would give them; hand-made
// rows (`source: null`) stay as they are; new sourced rows go at the end.
function merged<T extends { id: string; source: string | null }>(
  stored: readonly T[],
  derived: readonly T[],
  lapsed: ReadonlySet<string>,
): T[] {
  const derivedById = new Map(derived.map((row) => [row.id, row]));
  const kept = stored.flatMap((row) => {
    if (row.source === null || lapsed.has(row.id)) {
      return [row];
    }
    const replacement = derivedById.get(row.id);
    return replacement === undefined ? [] : [replacement];
  });
  const keptIds = new Set(kept.map((row) => row.id));
  return [...kept, ...derived.filter((row) => !keptIds.has(row.id))];
}

// A list copy of a spell the rules now hold gives way to the first rules row with that slug, which takes the copy's notes
// when it has none, and its Prepared mark and the class it counted for when the row is new. A copy whose notes would
// overwrite the row's stays, so no notes are lost.
function withoutRuledListCopies(
  stored: readonly Spell[],
  ruled: readonly { slug: string; row: Spell; fresh: boolean }[],
  preparedFor: ReadonlyMap<string, string>,
): { stored: Spell[]; ruled: Spell[] } {
  const rows = ruled.map(({ row }) => row);
  const kept: Spell[] = [];
  for (const spell of stored) {
    const slug = listSlugOf(spell.id);
    const index = slug === null || spell.source !== null ? -1 : ruled.findIndex((each) => each.slug === slug);
    const row = rows[index];
    if (row === undefined || (spell.notes !== '' && row.notes !== '')) {
      kept.push(spell);
      continue;
    }
    const carried = !row.prepared && spell.prepared && ruled[index]?.fresh === true && !row.alwaysPrepared;
    rows[index] = {
      ...row,
      prepared: row.prepared || carried,
      notes: spell.notes === '' ? row.notes : spell.notes,
      countsFor: carried ? (preparedFor.get(spell.id) ?? row.countsFor) : row.countsFor,
    };
  }
  return { stored: kept, ruled: rows };
}

// A spellbook spell taken out of the book that counted for a class without a book, whose list still has it, stays
// prepared for that class as a list copy with the row's notes; one that counted for the book's class goes. An
// unprepared one counts for the class picked for it.
function listCopyOfLost(spell: Spell, sheet: Sheet, library: Library): Spell | null {
  const key = spell.prepared ? sheet.preparedFor.get(spell.id) : spell.countsFor;
  const line = sheet.spellcasting.find((each) => each.key === key);
  if (line === undefined || line.book !== null || spell.libraryRef === null) {
    return null;
  }
  const slug = slugOfId(spell.libraryRef.entryId);
  const entry = library.bySlug('spell', slug);
  if (entry === undefined || !sheet.listSpells.some((listed) => listed.slug === slug && listed.classes.includes(line.key))) {
    return null;
  }
  return { ...spellFromEntry(entry, listSpellId(slug)), notes: spell.notes, countsFor: line.key };
}

// `renamed`: the id of each list copy by the id of the book row it replaces, so a spell set follows the spell. A list
// copy the sheet still holds (kept for its notes) is not stored twice: the book row goes, and the copy takes its
// preparation when it has none. An unprepared book row stores no copy: its list spell needs no row.
function withLostBookSpellsListed(
  stored: readonly Spell[],
  ruled: readonly Spell[],
  sheet: Sheet,
  library: Library,
): { spells: Spell[]; renamed: Map<string, string> } {
  const ruledIds = new Set(ruled.map((row) => row.id));
  const storedIds = new Set(stored.map((spell) => spell.id));
  const renamed = new Map<string, string>();
  const replacing = new Map<string, Spell>();
  const taking = new Map<string, string | null>();
  for (const spell of stored) {
    const copy = spell.source === null || ruledIds.has(spell.id) || sheet.lapsedRows.spells.has(spell.id) ? null : listCopyOfLost(spell, sheet, library);
    if (copy === null) {
      continue;
    }
    renamed.set(spell.id, copy.id);
    if (!spell.prepared) {
      continue;
    }
    if (storedIds.has(copy.id)) {
      taking.set(copy.id, copy.countsFor);
    } else {
      replacing.set(spell.id, copy);
    }
  }
  const spells = stored.map((spell) => {
    const countsFor = taking.get(spell.id);
    return countsFor !== undefined && !spell.prepared ? { ...spell, prepared: true, countsFor } : (replacing.get(spell.id) ?? spell);
  });
  return { spells, renamed };
}

function setsFollowing(sets: readonly SpellSet[], renamed: ReadonlyMap<string, string>): SpellSet[] {
  return sets.map((set) =>
    set.spellIds.some((id) => renamed.has(id)) ? { ...set, spellIds: [...new Set(set.spellIds.map((id) => renamed.get(id) ?? id))] } : set,
  );
}

function proficienciesOf(sheet: Sheet): Proficiencies {
  return {
    tools: sheet.proficiencies.tools.map(({ name, proficiency, ability }) => ({ name, proficiency, ability })),
    languages: sheet.proficiencies.languages.map((entry) => entry.name),
    armor: sheet.proficiencies.armor.map((entry) => entry.name),
    weapons: sheet.proficiencies.weapons.map((entry) => entry.name),
  };
}

export interface Materialized {
  character: Character;
  sheet: Sheet | null;
}

// Writes the derived values into the stored fields so every existing screen keeps working; the identity for a manual
// character. Play state (used counts, current hit points, prepared marks, notes) is kept. Content the library lacks
// (a build entry, a picked or granted spell or feature, an equipped item; a removed pack) leaves the stored values as
// they are (design 2.3).
export function materializeWithSheet(character: Character, library: Library, items: readonly Item[]): Materialized {
  const { build } = character;
  if (build === null) {
    return { character, sheet: null };
  }
  const sheet = derive({ ...character, build }, library, items);
  if (hasMissingContent(sheet.warnings)) {
    return { character, sheet };
  }
  const { lapsedRows } = sheet;
  const regranted = regrantedIds(character.spells, sheet.spells, lapsedRows.spells);
  const held = character.spells.map((spell) => {
    const id = regranted.get(spell.id);
    return id === undefined ? spell : { ...spell, id };
  });
  const storedSpells = new Map(held.map((spell) => [spell.id, spell]));
  const storedResources = new Map(character.resources.map((resource) => [resource.id, resource]));
  const declared = new Set(sheet.states.map((state) => state.id));
  // A state that can't hold has ended with every state within it, so taking the armour off doesn't bring it back.
  const ended = endedWith(
    sheet.states.flatMap((state) => (state.stop === null ? [] : [state.id])),
    sheet.states,
  );
  const holding = new Set(sheet.states.filter((state) => state.active).map((state) => state.id));
  const kept = character.states.filter((state) => lapsedRows.states.has(state) || (declared.has(state) && !ended.has(state)));
  // A form holds only with its hit points, and they only with a form.
  const forms = new Set(sheet.states.flatMap((state) => (state.form === null ? [] : [state.id])));
  const pooled = character.formHitPoints !== null && character.formHitPoints.current > 0;
  const states = pooled ? kept : kept.filter((state) => !forms.has(state));
  const formHitPoints = states.some((state) => forms.has(state)) ? character.formHitPoints : null;
  const spells = withoutRuledListCopies(
    held,
    sheet.spells.map((spell) => ({ slug: spell.slug, row: spellRow(spell, storedSpells.get(spell.id)), fresh: !storedSpells.has(spell.id) })),
    sheet.preparedFor,
  );
  const hitDice = Object.fromEntries(
    HIT_DICE.map((die) => [die, clampUsed({ ...character.hitDice[die], max: sheet.hitDice[die] }, sheet.hitDice[die])]),
  ) as Record<HitDie, SlotCount>;
  const lost = withLostBookSpellsListed(spells.stored, spells.ruled, sheet, library);
  return {
    sheet,
    character: {
      ...character,
      race: sheet.raceLabel,
      classes: sheet.classes.map(({ name, level }) => ({ name, level })),
      abilityScores: { ...sheet.abilityScores },
      saveProficiencies: Object.fromEntries(ABILITIES.map((ability) => [ability, sheet.saves[ability].proficient])) as Character['saveProficiencies'],
      skills: Object.fromEntries(SKILL_IDS.map((skill) => [skill, sheet.skills[skill].level])) as Character['skills'],
      hitPoints: { ...character.hitPoints, max: sheet.maxHitPoints.value, current: Math.min(character.hitPoints.current, sheet.maxHitPoints.value) },
      armorClass: sheet.armorClass.value,
      speed: sheet.speed.value,
      proficiencies: proficienciesOf(sheet),
      spellSlots: character.spellSlots.map((slot, index) => clampUsed({ ...slot, max: sheet.spellSlots[index] ?? 0 }, sheet.spellSlots[index] ?? 0)),
      pactSlots: clampUsed({ ...character.pactSlots, ...sheet.pactSlots }, sheet.pactSlots.count),
      hitDice,
      resources: merged(
        character.resources,
        sheet.resources.map((resource) => resourceRow(resource, storedResources.get(resource.id), items)),
        lapsedRows.resources,
      ),
      spells: merged(lost.spells, spells.ruled, lapsedRows.spells),
      spellSets: setsFollowing(character.spellSets, new Map([...regranted, ...lost.renamed])),
      states,
      statePicks: Object.fromEntries(
        Object.entries(character.statePicks).filter(
          ([state]) => (lapsedRows.states.has(state) || holding.has(state)) && (!forms.has(state) || states.includes(state)),
        ),
      ),
      formHitPoints,
    },
  };
}

export function materialize(character: Character, library: Library, items: readonly Item[]): Character {
  return materializeWithSheet(character, library, items).character;
}
