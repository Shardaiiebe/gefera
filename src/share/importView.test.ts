import { describe, expect, it } from 'vitest';
import type { ImportFacts } from '@/domain/characterImport';
import { i18n } from '@/i18n/i18n';
import { fileRefusalText, importLines } from './importView';

const t = i18n.t;

function facts(patch: Partial<ImportFacts> = {}): ImportFacts {
  return {
    name: 'Veylan',
    campaignName: 'The Salt Road',
    items: 0,
    notes: 0,
    companions: 0,
    newPacks: [],
    addedTo: [],
    keptEntries: 0,
    lacking: [],
    switchOn: [],
    nameTaken: false,
    ...patch,
  };
}

describe('importLines', () => {
  it('says only that the character joins when nothing else applies', () => {
    expect(importLines(facts(), t)).toEqual(['Veylan joins The Salt Road as a new character.']);
  });

  it('counts items, notes and companions, leaving out a zero part', () => {
    expect(importLines(facts({ items: 14, notes: 3, companions: 2 }), t)[1]).toBe('With 14 items, 3 notes and 2 companions.');
    expect(importLines(facts({ items: 14, notes: 3 }), t)[1]).toBe('With 14 items and 3 notes.');
    expect(importLines(facts({ items: 2, companions: 1 }), t)[1]).toBe('With 2 items and 1 companion.');
    expect(importLines(facts({ items: 1 }), t)[1]).toBe('With 1 item.');
    expect(importLines(facts({ notes: 1 }), t)[1]).toBe('With 1 note.');
    expect(importLines(facts({ companions: 3 }), t)[1]).toBe('With 3 companions.');
  });

  it('says every line that applies, in order', () => {
    const all = facts({
      items: 2,
      notes: 2,
      newPacks: [{ name: 'Ember Brew', entries: 2 }],
      addedTo: [{ name: 'Our Brew', entries: 1 }],
      keptEntries: 1,
      lacking: ['Test Book One'],
      switchOn: ['Test Book Two', 'Ember Brew'],
      nameTaken: true,
    });
    expect(importLines(all, t)).toEqual([
      'Veylan joins The Salt Road as a new character.',
      'With 2 items and 2 notes.',
      'Adds the homebrew pack Ember Brew with 2 entries.',
      'Adds 1 entry to your pack Our Brew.',
      '1 entry is already here and stays as it is.',
      'This device lacks Test Book One.',
      'What comes from it stays missing until you import it.',
      'Switch these on under Content: Test Book Two, Ember Brew.',
      'The Salt Road already has a Veylan. Both are kept.',
    ]);
  });

  it('uses plural forms', () => {
    const lines = importLines(
      facts({
        newPacks: [{ name: 'Ember Brew', entries: 0 }, { name: 'Frost Brew', entries: 1 }],
        addedTo: [{ name: 'Our Brew', entries: 3 }],
        keptEntries: 2,
        lacking: ['Book One', 'Book Two', 'Book Three'],
        switchOn: ['Ember Brew'],
      }),
      t,
    );
    expect(lines.slice(1)).toEqual([
      'Adds the homebrew pack Ember Brew.',
      'Adds the homebrew pack Frost Brew with 1 entry.',
      'Adds 3 entries to your pack Our Brew.',
      '2 entries are already here and stay as they are.',
      'This device lacks Book One, Book Two and Book Three.',
      'What comes from them stays missing until you import them.',
      'Switch this on under Content: Ember Brew.',
    ]);
  });
});

describe('fileRefusalText', () => {
  it('says why a file is refused', () => {
    expect(fileRefusalText('invalid', t)).toBe('This file is not a Gefera character.');
    expect(fileRefusalText('newer-version', t)).toBe('This character is from a newer version of Gefera.');
    expect(fileRefusalText('too-large', t)).toBe('This file is too large.');
    expect(fileRefusalText('backup', t)).toBe('This is a backup. Import it on the Campaigns page.');
    expect(fileRefusalText('pack', t)).toBe('This is a pack. Import it on the Library page.');
  });
});
