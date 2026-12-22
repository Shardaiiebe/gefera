import { describe, expect, it, vi } from 'vitest';
import { EMPTY_FILTERS } from './spellFilter';
import { readSpellFilters, subscribeSpellFilters, writeSpellFilters } from './spellFilterStore';

describe('spell filter store', () => {
  it('keeps each character its own filters and tells the listeners', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeSpellFilters(listener);
    writeSpellFilters('veylan', { ...EMPTY_FILTERS, query: 'bless' });
    unsubscribe();
    writeSpellFilters('veylan', { ...EMPTY_FILTERS, query: 'aid' });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(readSpellFilters('veylan').query).toBe('aid');
    expect(readSpellFilters('hesk')).toBe(EMPTY_FILTERS);
  });
});
