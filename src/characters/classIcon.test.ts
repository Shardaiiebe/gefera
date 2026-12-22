import { describe, expect, it } from 'vitest';
import { classIconOf } from './classIcon';

const cls = (entryId: string, levels: number) => ({
  class: { packId: entryId.slice(0, entryId.indexOf(':')), entryId },
  levels: Array.from({ length: levels }, () => null),
});

describe('classIconOf', () => {
  it('gives a single SRD class its icon', () => {
    expect(classIconOf([cls('srd-5.1:class:cleric', 3)])).toBe('class.cleric');
  });

  it('gives a multiclass the icon of the class with the most levels', () => {
    expect(classIconOf([cls('srd-5.1:class:fighter', 2), cls('srd-5.1:class:wizard', 5)])).toBe('class.wizard');
  });

  it('takes the first class on a tie', () => {
    expect(classIconOf([cls('srd-5.1:class:rogue', 3), cls('srd-5.1:class:warlock', 3)])).toBe('class.rogue');
  });

  it('has none without a class', () => {
    expect(classIconOf([])).toBeNull();
  });

  it('has none for a homebrew class, even one whose slug matches an SRD class', () => {
    expect(classIconOf([cls('homebrew:class:bard', 4)])).toBeNull();
    expect(classIconOf([cls('homebrew:class:lantern-warden', 4), cls('srd-5.1:class:ranger', 1)])).toBeNull();
  });
});
