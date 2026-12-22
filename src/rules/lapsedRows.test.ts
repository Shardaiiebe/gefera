import { describe, expect, it } from 'vitest';
import { newCharacter } from '@/domain/character';
import type { LibraryRef } from '@/domain/pack';
import type { Resource } from '@/domain/play';
import type { DerivedSpell } from './derive';
import type { SheetSource } from './deriveSources';
import { lapsedSpellGrants, lapsedSpellOf, shownRows, withoutLapsedRows } from './lapsedRows';
import { testName } from './testLibrary';

const resource = (id: string): Resource => ({
  id,
  name: id,
  max: 2,
  used: 1,
  pool: false,
  source: id,
  recovery: { on: 'longRest', amount: { kind: 'all' }, onShortRest: null },
});

describe('shownRows', () => {
  it('leaves out the rows of lapsed picks, in order', () => {
    expect(shownRows([resource('a'), resource('b'), resource('c')], new Set(['b'])).map((row) => row.id)).toEqual(['a', 'c']);
  });
});

describe('withoutLapsedRows', () => {
  it('drops the resources, spells, states and state picks of lapsed picks and keeps the rest', () => {
    const character = {
      ...newCharacter({ id: 'pc', campaignId: 'k1', name: testName('Lapsed'), now: 1 }),
      resources: [resource('kept'), resource('lapsed')],
      states: ['kept#state', 'lapsed#state'],
      statePicks: { 'kept#state': 'one', 'lapsed#state': 'two' },
    };
    const shown = withoutLapsedRows(character, { resources: new Set(['lapsed']), spells: new Set(), states: new Set(['lapsed#state']) });
    expect(shown.resources.map((row) => row.id)).toEqual(['kept']);
    expect(shown.states).toEqual(['kept#state']);
    expect(shown.statePicks).toEqual({ 'kept#state': 'one' });
  });
});

describe('lapsedSpellGrants', () => {
  const ref = (slug: string): LibraryRef => ({ packId: 'test-extras', entryId: `test-extras:spell:${slug}` });
  const spell = (source: string, slug: string, from: SheetSource): DerivedSpell => ({
    id: `${source}:${slug}`,
    source,
    from,
    slug,
    name: slug,
    level: 1,
    concentration: false,
    ritual: true,
    libraryRef: ref(slug),
    alwaysPrepared: true,
    alwaysPreparedByClass: false,
    book: null,
    ability: 'int',
    freeCasts: [],
    castLevel: null,
  });
  const fighter = { id: 'srd-5.1:class:fighter', name: 'Fighter', level: 4 };
  const rites = { id: 'test-extras:feature:rite-keeper-wizard', entry: { name: 'Rite Keeper: Wizard' } };
  const full = [
    spell(`${rites.id}#rites`, 'detect-magic', fighter),
    spell(`${rites.id}#rites`, 'find-familiar', fighter),
    spell('test-extras:feat:hedge-magic#cantrip', 'light', fighter),
  ];
  const lapsedIds = new Set([full[0]?.id ?? '', full[2]?.id ?? '']);
  const grants = lapsedSpellGrants(full, lapsedIds, [rites]);

  it('names each lapsed spell after the lapsed entry that grants it, and leaves out the spells still held', () => {
    expect(grants.get('detect-magic')).toEqual({ id: rites.id, name: 'Rite Keeper: Wizard', level: null });
    expect(grants.has('find-familiar')).toBe(false);
    expect(grants.get('light')).toEqual(fighter);
  });

  it('finds the lapsed entry for a library spell by slug, and none for a hand-made spell', () => {
    expect(lapsedSpellOf(grants, { packId: 'srd-5.1', entryId: 'srd-5.1:spell:detect-magic' })?.name).toBe('Rite Keeper: Wizard');
    expect(lapsedSpellOf(grants, ref('find-familiar'))).toBeNull();
    expect(lapsedSpellOf(grants, null)).toBeNull();
  });
});
