import { describe, expect, it } from 'vitest';
import { testPack } from '@/domain/testPacks';
import { removedEntryIds } from './slugGuard';

describe('removedEntryIds', () => {
  it('finds nothing when every id is kept, also with new ones', () => {
    const previous = testPack('srd-5.1').entries;
    const added = previous.languages.map((language) => ({ ...language, id: 'srd-5.1:language:new' }));
    const next = { ...previous, languages: [...previous.languages, ...added] };
    expect(removedEntryIds(previous, next)).toEqual([]);
  });

  it('lists the ids that disappeared, sorted', () => {
    const previous = testPack('srd-5.1').entries;
    expect(removedEntryIds(previous, { ...previous, spells: [], feats: [] })).toEqual(
      ['srd-5.1:feat:grappler', ...previous.spells.map((spell) => spell.id)].sort(),
    );
  });
});
