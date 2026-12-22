import { describe, expect, it } from 'vitest';
import { libraryEntriesOf } from '@/domain/pack';
import { mistvaleElfEntries, ref, testRulesPack } from '@/rules/testLibrary';
import { automateFormFrom, entriesOfType, parseAutomateForm, subclassesOf, subraceRows, subracesOf } from './automateForm';

const entries = libraryEntriesOf(testRulesPack());
const elf = ref('race', 'elf').entryId;
const cleric = ref('class', 'cleric').entryId;

describe('automateForm', () => {
  it('lists the entries of a type by name, the subraces of a race and the subclasses of a class', () => {
    expect(entriesOfType(entries, 'race').map((entry) => entry.entry.name)).toEqual(['Elf', 'Wanderer']);
    expect(subracesOf(entries, elf).map((entry) => entry.id)).toEqual([ref('subrace', 'high-elf').entryId]);
    expect(subracesOf(entries, '')).toEqual([]);
    expect(subclassesOf(entries, cleric).map((entry) => entry.entry.name)).toEqual(['Tide']);
  });

  it('starts from the race or subrace and the classes the sheet names', () => {
    expect(automateFormFrom({ race: 'high elf', classes: [{ name: 'Cleric', level: 4 }, { name: 'Bard', level: 1 }] }, entries)).toEqual({
      raceText: 'high elf',
      race: elf,
      subrace: ref('subrace', 'high-elf').entryId,
      background: '',
      classes: [
        { class: cleric, subclass: '' },
        { class: '', subclass: '' },
      ],
    });
    expect(automateFormFrom({ race: 'Elf', classes: [] }, entries)).toMatchObject({ race: elf, subrace: '' });
    expect(automateFormFrom({ race: ' Tabaxi ', classes: [] }, entries)).toMatchObject({ raceText: 'Tabaxi', race: '', subrace: '' });
  });

  it('needs a class for every class row', () => {
    const form = { raceText: '', race: elf, subrace: '', background: '', classes: [{ class: cleric, subclass: '' }, { class: '', subclass: '' }] };
    expect(parseAutomateForm(form, entries)).toEqual({ ok: false, missingClasses: [1] });
    expect(parseAutomateForm({ ...form, classes: [{ class: cleric, subclass: ref('subclass', 'tide').entryId }] }, entries)).toEqual({
      ok: true,
      toggle: {
        to: 'automated',
        race: { race: ref('race', 'elf'), subrace: null, label: null },
        background: null,
        classes: [{ class: ref('class', 'cleric'), subclass: ref('subclass', 'tide'), spellsKnown: [] }],
        picks: {},
      },
    });
  });

  it('keeps the race text as the name shown only when it contains the picked race or subrace name', () => {
    const highElf = ref('subrace', 'high-elf').entryId;
    const labelOf = (raceText: string, subrace = '') => {
      const parsed = parseAutomateForm({ raceText, race: elf, subrace, background: '', classes: [] }, entries);
      return parsed.ok ? parsed.toggle.race?.label : undefined;
    };
    expect(labelOf('Fen Elf')).toBe('Fen Elf');
    expect(labelOf('elf')).toBeNull();
    expect(labelOf('High elf', highElf)).toBeNull();
    expect(labelOf('Elf', highElf)).toBeNull();
    expect(labelOf('')).toBeNull();
    expect(labelOf('Dwarf')).toBeNull();
    expect(labelOf('Fen Elf', highElf)).toBe('Fen Elf');
    expect(labelOf('Dwarf', highElf)).toBeNull();
  });
});

describe('automateForm with a subrace under a subrace', () => {
  const chained = [...entries, ...mistvaleElfEntries()];
  const highElf = ref('subrace', 'high-elf').entryId;
  const mistvaleElf = ref('subrace', 'mistvale-elf').entryId;
  const rows = (subrace: string) =>
    subraceRows(chained, { race: elf, subrace }).map(({ parent, options, picked }) => ({ parent: parent.id, options: options.map((option) => option.id), picked }));

  it('asks for the subrace under each picked subrace that has its own', () => {
    expect(subracesOf(chained, highElf).map((entry) => entry.id)).toEqual([mistvaleElf]);
    expect(rows('')).toEqual([{ parent: elf, options: [highElf], picked: '' }]);
    expect(rows(highElf)).toEqual([
      { parent: elf, options: [highElf], picked: highElf },
      { parent: highElf, options: [mistvaleElf], picked: '' },
    ]);
    expect(rows(mistvaleElf)).toEqual([
      { parent: elf, options: [highElf], picked: highElf },
      { parent: highElf, options: [mistvaleElf], picked: mistvaleElf },
    ]);
    expect(subraceRows(chained, { race: '', subrace: '' })).toEqual([]);
  });

  it('starts from the race above a subrace the sheet names, and keeps only that subrace', () => {
    expect(automateFormFrom({ race: 'Mistvale Elf', classes: [] }, chained)).toMatchObject({ race: elf, subrace: mistvaleElf });
    const parsed = parseAutomateForm({ raceText: 'Mistvale Elf', race: elf, subrace: mistvaleElf, background: '', classes: [] }, chained);
    expect(parsed.ok && parsed.toggle.race).toEqual({ race: ref('race', 'elf'), subrace: ref('subrace', 'mistvale-elf'), label: null });
  });

  it('stores nothing for None under the race and the subrace above for None under a subrace', () => {
    expect(subraceRows(chained, { race: elf, subrace: mistvaleElf }).map((row) => row.none)).toEqual(['', highElf]);
  });

  it('picks neither None nor an option for a stored subrace that is missing or whose parent is missing', () => {
    expect(rows(ref('subrace', 'gone').entryId)).toEqual([{ parent: elf, options: [highElf], picked: null }]);
    const fenElf = ref('subrace', 'fen-elf').entryId;
    const highElfEntry = chained.find((entry) => entry.id === highElf);
    if (highElfEntry?.type !== 'subrace') {
      throw new Error('The test pack has the High Elf.');
    }
    const lacking = [
      ...chained.filter((entry) => entry.id !== highElf),
      { ...highElfEntry, id: fenElf, entry: { ...highElfEntry.entry, id: fenElf, name: 'Fen Elf' } },
    ];
    expect(subraceRows(lacking, { race: elf, subrace: mistvaleElf }).map(({ options, picked }) => ({ options: options.map((option) => option.id), picked }))).toEqual([
      { options: [fenElf], picked: null },
    ]);
  });

  it('keeps the race text as the name shown only when it names none of the race and its subraces', () => {
    const labelOf = (raceText: string) => {
      const parsed = parseAutomateForm({ raceText, race: elf, subrace: mistvaleElf, background: '', classes: [] }, chained);
      return parsed.ok ? parsed.toggle.race?.label : undefined;
    };
    expect(labelOf('High Elf')).toBeNull();
    expect(labelOf('Elf')).toBeNull();
    expect(labelOf('Mistvale elf')).toBeNull();
    expect(labelOf('Pale High Elf')).toBe('Pale High Elf');
  });
});
