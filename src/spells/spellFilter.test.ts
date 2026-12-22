import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { SpellEntry } from '@/domain/pack';
import type { Spell } from '@/domain/play';
import { parsePack } from '@/domain/packSchema';
import { i18n } from '@/i18n/i18n';
import {
  activeFilters,
  chipAfterRemoval,
  EMPTY_FILTERS,
  entryFilterFacts,
  filterKey,
  filterLabel,
  spellFilterFacts,
  spellMatches,
  withoutChoices,
  withoutFilter,
  withToggled,
  type SpellFilterFacts,
  type SpellFilters,
} from './spellFilter';

function srdSpell(name: string): SpellEntry {
  const result = parsePack(readFileSync('public/packs/srd-5.1.json', 'utf8'));
  if (!result.ok) {
    throw new Error(`The SRD pack is ${result.reason}.`);
  }
  const found = result.pack.entries.spells.find((entry) => entry.name === name);
  if (found === undefined) {
    throw new Error(`No ${name} in the SRD pack.`);
  }
  return found;
}

function facts(entry: SpellEntry, patch: Partial<SpellFilterFacts> = {}): SpellFilterFacts {
  return { name: entry.name, concentration: entry.concentration, kept: true, entry: entryFilterFacts(entry), ...patch };
}

function filters(patch: Partial<SpellFilters>): SpellFilters {
  return { ...EMPTY_FILTERS, ...patch };
}

const flameStrike = facts(srdSpell('Flame Strike'));
const healingWord = facts(srdSpell('Healing Word'));
const holdPerson = facts(srdSpell('Hold Person'));
const fireBolt = facts(srdSpell('Fire Bolt'));
const findFamiliar = facts(srdSpell('Find Familiar'));
const shield = facts(srdSpell('Shield'));
const byHand: SpellFilterFacts = { name: 'Cloud Step', concentration: true, kept: false, entry: null };
const all = [flameStrike, healingWord, holdPerson, fireBolt, findFamiliar, shield, byHand];

function names(chosen: SpellFilters): string[] {
  return all.filter((spell) => spellMatches(spell, chosen)).map((spell) => spell.name);
}

describe('entryFilterFacts', () => {
  it('reads the casting time, what it does, damage types, save or attack and school from the entry', () => {
    expect(flameStrike.entry).toEqual({ cast: 'action', does: ['damage'], damage: ['fire', 'radiant'], checks: ['save'], school: 'evocation' });
    expect(healingWord.entry).toEqual({ cast: 'bonus', does: ['healing'], damage: [], checks: [], school: 'evocation' });
    expect(fireBolt.entry?.checks).toEqual(['attack']);
    expect(findFamiliar.entry).toMatchObject({ cast: 'longer', does: ['utility'] });
    expect(shield.entry).toMatchObject({ cast: 'reaction', does: ['utility'] });
  });

  it('reads an entry once and reuses the facts', () => {
    const entry = srdSpell('Flame Strike');
    expect(entryFilterFacts(entry)).toBe(entryFilterFacts(entry));
  });
});

describe('spellFilterFacts', () => {
  const stored: Spell = {
    id: 'row-1',
    name: 'Hold Person',
    level: 2,
    prepared: false,
    alwaysPrepared: false,
    concentration: true,
    ritual: false,
    notes: '',
    libraryRef: null,
    source: null,
    countsFor: null,
  };

  it('takes the name, concentration and Prepared only from the stored spell and the rest from the entry', () => {
    expect(spellFilterFacts(stored, null)).toEqual({ name: 'Hold Person', concentration: true, kept: false, entry: null });
    expect(spellFilterFacts({ ...stored, prepared: true }, srdSpell('Hold Person'))).toMatchObject({
      kept: true,
      entry: { cast: 'action', does: ['conditions'], checks: ['save'], school: 'enchantment' },
    });
  });
});

describe('spellMatches', () => {
  it('keeps every spell without filters', () => {
    expect(names(EMPTY_FILTERS)).toHaveLength(all.length);
  });

  it('matches any choice within a group', () => {
    expect(names(filters({ cast: ['bonus', 'reaction'] }))).toEqual(['Healing Word', 'Shield']);
    expect(names(filters({ damage: ['radiant', 'fire'] }))).toEqual(['Flame Strike', 'Fire Bolt']);
  });

  it('needs every group to match', () => {
    expect(names(filters({ cast: ['bonus'], does: ['healing'] }))).toEqual(['Healing Word']);
    expect(names(filters({ cast: ['action'], damage: ['radiant'] }))).toEqual(['Flame Strike']);
    expect(names(filters({ check: ['attack'], damage: ['radiant'] }))).toEqual([]);
  });

  it('reads save or attack, what it does and school', () => {
    expect(names(filters({ check: ['save'] }))).toEqual(['Flame Strike', 'Hold Person']);
    expect(names(filters({ does: ['conditions', 'healing'] }))).toEqual(['Healing Word', 'Hold Person']);
    expect(names(filters({ does: ['utility'] }))).toEqual(['Find Familiar', 'Shield']);
    expect(names(filters({ school: ['enchantment', 'abjuration'] }))).toEqual(['Hold Person', 'Shield']);
  });

  it('searches the name, trimmed and in any case', () => {
    expect(names(filters({ query: '  FLAME ' }))).toEqual(['Flame Strike']);
    expect(names(filters({ query: 'step' }))).toEqual(['Cloud Step']);
  });

  it('chooses concentration, no concentration or either', () => {
    expect(names(filters({ concentration: 'yes' }))).toEqual(['Hold Person', 'Cloud Step']);
    expect(names(filters({ concentration: 'no' }))).not.toContain('Hold Person');
    expect(names(filters({ concentration: 'no' }))).not.toContain('Cloud Step');
  });

  it('keeps only the rows Prepared only keeps', () => {
    const unprepared = { ...shield, kept: false };
    expect(spellMatches(unprepared, filters({ preparedOnly: true }))).toBe(false);
    expect(spellMatches(unprepared, filters({}))).toBe(true);
    expect(spellMatches(shield, filters({ preparedOnly: true }))).toBe(true);
  });

  it('drops a spell without an entry once a group needs the entry, and still searches it', () => {
    for (const chosen of [{ cast: ['action'] }, { does: ['utility'] }, { damage: ['fire'] }, { check: ['save'] }, { school: ['conjuration'] }] as const) {
      expect(spellMatches(byHand, filters(chosen))).toBe(false);
    }
    expect(spellMatches(byHand, filters({ query: 'cloud', concentration: 'yes' }))).toBe(true);
  });
});

describe('active filters', () => {
  const chosen = filters({ query: 'fire', school: ['evocation'], damage: ['fire'], concentration: 'no', preparedOnly: true });

  it('counts each choice, concentration and Prepared only, but not the search text', () => {
    expect(activeFilters(chosen)).toHaveLength(4);
    expect(activeFilters(filters({ query: 'fire' }))).toEqual([]);
    expect(activeFilters(filters({ concentration: 'any' }))).toEqual([]);
  });

  it('lists them in the order of the dialog', () => {
    expect(activeFilters(chosen).map(filterKey)).toEqual(['damage:fire', 'concentration:no', 'school:evocation', 'preparedOnly']);
  });

  it('removes one at a time', () => {
    expect(withoutFilter(chosen, { group: 'damage', value: 'fire' }).damage).toEqual([]);
    expect(withoutFilter(chosen, { group: 'concentration', value: 'no' }).concentration).toBe('any');
    expect(withoutFilter(chosen, { group: 'preparedOnly' }).preparedOnly).toBe(false);
    expect(activeFilters(withoutFilter(chosen, { group: 'school', value: 'evocation' }))).toHaveLength(3);
  });

  it('clears every choice and keeps the search text', () => {
    expect(withoutChoices(chosen)).toEqual(filters({ query: 'fire' }));
  });
});

describe('withToggled', () => {
  it('turns a choice on and off, and the chips keep the order of the choices', () => {
    const on = withToggled(withToggled(EMPTY_FILTERS, { group: 'cast', value: 'reaction' }), { group: 'cast', value: 'action' });
    expect(activeFilters(on).map(filterKey)).toEqual(['cast:action', 'cast:reaction']);
    expect(withToggled(on, { group: 'cast', value: 'reaction' }).cast).toEqual(['action']);
  });

  it('keeps concentration to one choice', () => {
    const yes = withToggled(EMPTY_FILTERS, { group: 'concentration', value: 'yes' });
    expect(withToggled(yes, { group: 'concentration', value: 'no' }).concentration).toBe('no');
    expect(withToggled(yes, { group: 'concentration', value: 'yes' }).concentration).toBe('any');
  });
});

describe('filterLabel', () => {
  it('names each choice', () => {
    const labels = activeFilters(
      filters({ cast: ['longer'], does: ['utility'], damage: ['fire'], check: ['save'], concentration: 'no', school: ['evocation'], preparedOnly: true }),
    ).map((choice) => filterLabel(choice, i18n.t));
    expect(labels).toEqual(['Longer cast', 'Utility', 'Fire', 'Save', 'No concentration', 'Evocation', 'Prepared only']);
  });
});

describe('chipAfterRemoval', () => {
  const chips = activeFilters(filters({ cast: ['action'], damage: ['fire'], school: ['evocation'] }));

  it('moves to the next chip, else the one before, else none', () => {
    expect(chipAfterRemoval(chips, 1)).toEqual({ group: 'school', value: 'evocation' });
    expect(chipAfterRemoval(chips, 2)).toEqual({ group: 'damage', value: 'fire' });
    expect(chipAfterRemoval(chips.slice(0, 1), 0)).toBeNull();
  });
});
