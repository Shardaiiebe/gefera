import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { packFilePath, TEST_EXTRAS_PACK_ID } from '@/domain/testPacks';
import { choiceIdsOf } from '../choiceIds';
import { blankEffectForm, effectFormFrom, parseEffectForm, type ChoiceIds } from '../effectForm';
import type { Effect } from '../effects';
import { slugOf } from '../library';
import { homebrewEntryId, libraryEntriesOf, PACK_LIMITS, type LibraryEntryOf } from '../pack';
import { homebrewEntrySchema, parsePack } from '../packSchema';
import {
  blankClassForm,
  blankScoreForm,
  classFormFrom,
  prerequisiteFields,
  prerequisitesFilled,
  spellcastingFields,
  type ClassHomebrewForm,
} from './class';
import { blankChoice, blankPiece, choiceIds, equipmentFields, equipmentFilled, parseEquipmentForm, type EquipmentForm } from './equipmentForm';
import { hasIssue } from './shared';
import { spellcastingFilled } from './spellcastingForm';
import { blankSubclassForm, subclassEffectsMax, subclassFormFrom, type SubclassHomebrewForm } from './subclass';
import { firstHomebrewIssue, homebrewFormFrom, parseHomebrewForm, type EditableHomebrewEntry, type HomebrewForm } from '.';

const PACK = 'homebrew-mine';
const SLUG = '0b6c1a3e-2f4d-4c8e-9a1b-7d5e3f2a1c0b';

const stamp = (type: 'class' | 'subclass') => ({ id: homebrewEntryId(PACK, type, SLUG), packId: PACK, createdAt: 1, updatedAt: 2 });

function parsed(form: HomebrewForm, kept: EditableHomebrewEntry | null = null): EditableHomebrewEntry {
  const result = parseHomebrewForm(form, stamp(form.type === 'class' ? 'class' : 'subclass'), kept);
  if (!result.ok) {
    throw new Error(`The form did not parse: ${JSON.stringify(result)}`);
  }
  return result.entry;
}

function issuesOf(form: HomebrewForm) {
  const result = parseHomebrewForm(form, stamp(form.type === 'class' ? 'class' : 'subclass'));
  return result.ok ? null : result;
}

function bundled(id: string) {
  const result = parsePack(readFileSync(packFilePath(id), 'utf8'));
  if (!result.ok) {
    throw new Error(`The ${id} pack is ${result.reason}.`);
  }
  return libraryEntriesOf(result.pack);
}

const books = [...bundled('srd-5.1'), ...bundled(TEST_EXTRAS_PACK_ID)];
const bookClasses = books.filter((entry): entry is LibraryEntryOf<'class'> => entry.type === 'class');
const bookSubclasses = books.filter((entry): entry is LibraryEntryOf<'subclass'> => entry.type === 'subclass');

function classForm(patch: Partial<ClassHomebrewForm> = {}): ClassHomebrewForm {
  return { ...blankClassForm(), name: 'Ember Knight', subclassTitle: 'Ember Order', ...patch };
}

function subclassForm(patch: Partial<SubclassHomebrewForm> = {}): SubclassHomebrewForm {
  return { ...blankSubclassForm(), name: 'Ash', class: 'cleric', ...patch };
}

describe('the class form', () => {
  it('starts with a d8, the subclass at 3 and the usual Ability Score Improvements', () => {
    const entry = parsed(classForm());
    if (entry.type !== 'class') {
      throw new Error('Not a class.');
    }
    expect(entry.entry).toMatchObject({ hitDie: 'd8', subclassTitle: 'Ember Order', effects: [] });
    expect(entry.entry.progression).toEqual({
      saves: [],
      proficiencies: [],
      multiclass: { prerequisites: [], proficiencies: [] },
      spellcasting: null,
      subclassLevel: 3,
      asiLevels: [4, 8, 12, 16, 19],
      startingEquipment: { fixed: [], choices: [] },
      startingGold: null,
    });
  });

  it('round trips the progression of every book class, each proficiency and choice through its form', () => {
    for (const book of bookClasses) {
      const form = { ...classFormFrom(book.entry, slugOf(book)), description: '' };
      const result = parseHomebrewForm(form, { id: homebrewEntryId(PACK, 'class', slugOf(book)), packId: PACK, createdAt: 1, updatedAt: 1 });
      if (!result.ok || result.entry.type !== 'class') {
        throw new Error(`${book.entry.name} did not parse: ${JSON.stringify(result)}`);
      }
      expect(result.entry.entry.progression, book.entry.name).toEqual(book.entry.progression);
      for (const effect of [...book.entry.progression.proficiencies, ...book.entry.progression.multiclass.proficiencies]) {
        expect(parseEffectForm(effectFormFrom(effect)), book.entry.name).toEqual({ ok: true, effect });
      }
    }
  });

  it('saves an unchanged homebrew class as the same entry', () => {
    const first = parsed(
      classForm({
        proficiencies: [
          { kind: 'proficiency', type: 'armor', armor: 'light' },
          { kind: 'proficiency', type: 'tool', tool: 'thieves-tools' },
          { kind: 'choose', id: 'skills', count: { kind: 'fixed', value: 2 }, of: { type: 'skill', from: ['stealth', 'arcana', 'history'] } },
        ],
        multiclassProficiencies: [
          { kind: 'proficiency', type: 'save', ability: 'dex' },
          { kind: 'choose', id: 'multiclass-skill', count: { kind: 'fixed', value: 1 }, of: { type: 'skill', from: 'any' } },
        ],
        equipment: {
          fixed: [{ kind: 'item', item: 'dagger', quantity: '2' }, { kind: 'category', category: 'arcane-focus' }],
          choices: [
            {
              id: null,
              options: [
                { pieces: [{ kind: 'weapon', weapon: 'martial', range: 'ranged', quantity: '1' }] },
                { pieces: [{ kind: 'item', item: 'shortbow', quantity: '1' }, { kind: 'item', item: 'arrow', quantity: '20' }] },
              ],
            },
            { id: null, options: [{ pieces: [{ kind: 'text', name: 'A lucky stone' }] }] },
          ],
        },
        saves: ['wis', 'con'],
        spellcasting: { ...blankClassForm().spellcasting, ability: 'wis', cantrips: [{ level: '1', value: '3' }, { level: '4', value: '4' }], learns: 'abilityPlusLevel' },
        prerequisites: [{ str: '', dex: '', con: '', int: '', wis: '13', cha: '' }],
        goldDice: '5d4',
        goldTimes: '10',
      }),
    );
    expect(parsed(homebrewFormFrom(first), first)).toEqual(first);
  });

  it('gives a new skill choice the id the book classes use where it sits, with a number when it is taken', () => {
    const blank = blankEffectForm('choose');
    if (blank.kind !== 'choose') {
      throw new Error('A blank choice form is a choice form.');
    }
    const skills = { ...blank, count: { ...blank.count, fixed: '2' }, anySkill: true };
    const idOf = (ids: ChoiceIds) => {
      const result = parseEffectForm(skills, ids);
      return result.ok && result.effect.kind === 'choose' ? result.effect.id : null;
    };
    const lifted: Effect = { kind: 'choose', id: 'skills', count: { kind: 'fixed', value: 1 }, of: { type: 'skill', from: 'any' } };

    expect(idOf({ taken: choiceIdsOf([[], []]), style: 'entry', saved: [] })).toBe('skills');
    expect(idOf({ taken: choiceIdsOf([[lifted], []]), style: 'multiclass', saved: [] })).toBe('multiclass-skill');
    expect(idOf({ taken: choiceIdsOf([[lifted], [{ ...lifted, id: 'multiclass-skill' }]]), style: 'entry', saved: [] })).toBe('skills-2');
    expect(idOf({ taken: ['multiclass-skill', 'multiclass-skill-2'], style: 'multiclass', saved: [] })).toBe('multiclass-skill-3');
  });

  it('refuses a proficiency list with more effects than a pack holds, under its group', () => {
    const weapons = (count: number): Effect[] => Array.from({ length: count }, (_, index) => ({ kind: 'proficiency', type: 'weapon', weapon: `weapon-${String(index)}` }));

    expect(issuesOf(classForm({ multiclassProficiencies: weapons(PACK_LIMITS.effectsMax + 1) }))?.issues).toEqual({
      multiclassProficiencies: { kind: 'tooMany', max: PACK_LIMITS.effectsMax },
    });
    expect(issuesOf(classForm({ proficiencies: weapons(PACK_LIMITS.effectsMax) }))).toBeNull();
  });

  it('refuses a choice id two of the class lists share, under both groups', () => {
    const anySkill: Effect = { kind: 'choose', id: 'skills', count: { kind: 'fixed', value: 1 }, of: { type: 'skill', from: 'any' } };
    const result = parseHomebrewForm(classForm({ proficiencies: [anySkill], effects: [anySkill] }), stamp('class'));
    expect(result).toEqual({
      ok: false,
      issues: { effects: { kind: 'effectIds' }, proficiencies: { kind: 'effectIds' } },
      refusal: null,
    });
  });

  it('writes the known tables as 20 counts and a prepared caster without spells known', () => {
    const casting = blankClassForm().spellcasting;
    const known = parsed(
      classForm({
        spellcasting: { ...casting, ability: 'cha', factor: 'half', startsAt: '2', known: [{ level: '2', value: '2' }, { level: '5', value: '4' }] },
      }),
    );
    const prepared = parsed(
      classForm({ spellcasting: { ...casting, ability: 'int', learns: 'abilityPlusHalfLevel', known: [{ level: '1', value: '9' }] } }),
    );
    if (known.type !== 'class' || prepared.type !== 'class') {
      throw new Error('Not classes.');
    }
    expect(known.entry.progression.spellcasting).toEqual({
      ability: 'cha',
      factor: 'half',
      startsAt: 2,
      list: SLUG,
      cantripsKnown: null,
      spellsKnown: [0, 2, 2, 2, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4],
      prepares: null,
      ritual: false,
      focus: null,
    });
    expect(prepared.entry.progression.spellcasting).toMatchObject({ spellsKnown: null, prepares: 'abilityPlusHalfLevel' });
  });

  it('refuses a spellbook with spells known, under the spellbook field', () => {
    const casting = { ...blankClassForm().spellcasting, ability: 'int' as const, known: [{ level: '1', value: '2' }], bookStart: '6', bookPerLevel: '2' };
    expect(issuesOf(classForm({ spellcasting: casting }))?.issues).toEqual({ bookStart: { kind: 'bookWithKnown' } });
    const book = parsed(classForm({ spellcasting: { ...casting, learns: 'abilityPlusLevel' } }));
    expect(book.type === 'class' && book.entry.progression.spellcasting?.book).toEqual({ start: 6, perLevel: 2 });
  });

  it('refuses a caster with spells known but no steps on the spells known group, and keeps a table of only zeros', () => {
    const casting = { ...blankClassForm().spellcasting, ability: 'cha' as const };
    const form = classForm({ spellcasting: casting, goldDice: 'x' });
    expect(issuesOf(classForm({ spellcasting: casting }))?.issues).toEqual({ known: { kind: 'noSteps' } });
    expect(firstHomebrewIssue(form, issuesOf(form)?.issues ?? {})).toBe('known');
    expect(issuesOf(classForm({ spellcasting: { ...casting, known: [{ level: '', value: '' }] } }))?.issues).toEqual({ known: { kind: 'noSteps' } });
    const zeros = parsed(classForm({ spellcasting: { ...casting, known: [{ level: '1', value: '0' }] } }));
    if (zeros.type !== 'class') {
      throw new Error('Not a class.');
    }
    expect(zeros.entry.progression.spellcasting?.spellsKnown).toEqual(Array.from({ length: 20 }, () => 0));
    expect(classFormFrom(zeros.entry, SLUG).spellcasting.known).toEqual([{ level: '1', value: '0' }]);
    expect(issuesOf(classForm({ spellcasting: { ...casting, known: [{ level: '1', value: '0' }], bookStart: '6', bookPerLevel: '2' } }))?.issues).toEqual({
      bookStart: { kind: 'bookWithKnown' },
    });
    expect(issuesOf(subclassForm({ class: 'rogue', spellcasting: { ...blankSubclassForm().spellcasting, ability: 'int' } }))?.issues).toEqual({
      known: { kind: 'noSteps' },
    });
    expect(parsed(classForm({ spellcasting: { ...casting, learns: 'abilityPlusLevel' } })).type).toBe('class');
  });

  it('keeps the levels ascending whatever order they were ticked in', () => {
    const entry = parsed(
      classForm({
        asiLevels: [19, 4, 10],
        spellcasting: { ...blankClassForm().spellcasting, ability: 'int', learns: 'abilityPlusLevel', schools: ['illusion', 'abjuration'], anySchoolAt: [20, 3] },
      }),
    );
    if (entry.type !== 'class') {
      throw new Error('Not a class.');
    }
    expect(entry.entry.progression.asiLevels).toEqual([4, 10, 19]);
    expect(entry.entry.progression.spellcasting?.schools).toEqual({ only: ['abjuration', 'illusion'], anyAt: [3, 20] });
  });

  it('refuses a bad prerequisite score and gold dice, and leaves empty prerequisite options out', () => {
    expect(
      issuesOf(
        classForm({
          prerequisites: [
            { str: '31', dex: '', con: '', int: '', wis: '', cha: '' },
            { str: '', dex: '', con: '', int: '', wis: '', cha: '' },
          ],
          goldDice: '5d7',
          goldTimes: '0',
        }),
      )?.issues,
    ).toEqual({
      'prereq.0.str': { kind: 'range', min: 1, max: 30 },
      goldDice: { kind: 'dice' },
      goldTimes: { kind: 'range', min: 1, max: 100 },
    });
    const entry = parsed(
      classForm({
        prerequisites: [
          { str: '13', dex: '13', con: '', int: '', wis: '', cha: '' },
          { str: '', dex: '', con: '', int: '', wis: '', cha: '' },
        ],
      }),
    );
    expect(entry.type === 'class' && entry.entry.progression.multiclass.prerequisites).toEqual([
      [
        { ability: 'str', min: 13 },
        { ability: 'dex', min: 13 },
      ],
    ]);
  });

  it('makes classes the pack schema stores', () => {
    const entry = parsed(
      classForm({
        equipment: { fixed: [blankPiece('category')], choices: [{ id: null, options: [{ pieces: [{ kind: 'item', item: 'mace', quantity: '1' }] }] }] },
      }),
    );
    expect(homebrewEntrySchema.safeParse(entry).success).toBe(true);
  });
});

describe('the equipment form', () => {
  const form: EquipmentForm = {
    fixed: [
      { kind: 'item', item: 'dagger', quantity: '2' },
      { kind: 'weapon', weapon: 'martial', range: 'melee', quantity: '1' },
      { kind: 'category', category: 'artisan-tools' },
      { kind: 'text', name: ' A lucky stone ' },
    ],
    choices: [
      {
        id: null,
        options: [
          { pieces: [{ kind: 'item', item: 'rapier', quantity: '1' }] },
          {
            pieces: [
              { kind: 'item', item: 'shortbow', quantity: '1' },
              { kind: 'item', item: 'arrow', quantity: '20' },
            ],
          },
          { pieces: [{ kind: 'weapon', weapon: 'simple', range: '', quantity: '1' }] },
        ],
      },
      { id: 'equipment-1', options: [{ pieces: [{ kind: 'category', category: 'holy-symbol' }] }] },
    ],
  };

  it('writes each piece kind, a bundle for two or more pieces, and unique choice ids', () => {
    expect(parseEquipmentForm(form)).toEqual({
      ok: true,
      equipment: {
        fixed: [
          { kind: 'item', item: 'dagger', quantity: 2 },
          { kind: 'category', weapon: 'martial', range: 'melee', quantity: 1 },
          { kind: 'category', category: 'artisan-tools' },
          { kind: 'text', name: 'A lucky stone' },
        ],
        choices: [
          {
            id: 'equipment-2',
            options: [
              { kind: 'item', item: 'rapier', quantity: 1 },
              {
                kind: 'bundle',
                items: [
                  { kind: 'item', item: 'shortbow', quantity: 1 },
                  { kind: 'item', item: 'arrow', quantity: 20 },
                ],
              },
              { kind: 'category', weapon: 'simple', quantity: 1 },
            ],
          },
          { id: 'equipment-1', options: [{ kind: 'category', category: 'holy-symbol' }] },
        ],
      },
    });
  });

  it('numbers new choices after the kept ones', () => {
    expect(choiceIds([blankChoice(), { ...blankChoice(), id: 'equipment-2' }, blankChoice()])).toEqual(['equipment-1', 'equipment-2', 'equipment-3']);
  });

  it('refuses an item piece without an item, a bad quantity and an empty name, by row', () => {
    expect(
      parseEquipmentForm({
        fixed: [{ kind: 'item', item: null, quantity: '0' }],
        choices: [{ id: null, options: [{ pieces: [blankPiece('item'), { kind: 'text', name: ' ' }] }] }],
      }),
    ).toEqual({
      ok: false,
      issues: {
        'gear.fixed.0.item': { kind: 'noPick' },
        'gear.fixed.0.quantity': { kind: 'range', min: 1, max: 9_999 },
        'gear.0.0.0.item': { kind: 'noPick' },
        'gear.0.0.1.name': { kind: 'noText' },
      },
    });
  });
});

describe('the subclass form', () => {
  it('round trips every book subclass', () => {
    for (const book of bookSubclasses) {
      const id = homebrewEntryId(PACK, 'subclass', slugOf(book));
      const kept: EditableHomebrewEntry = { id, packId: PACK, type: 'subclass', entry: { ...book.entry, id, edition: '2014', rule: null }, createdAt: 1, updatedAt: 1 };
      const result = parseHomebrewForm({ ...subclassFormFrom(book.entry), description: '' }, { id, packId: PACK, createdAt: 1, updatedAt: 1 }, kept);
      if (!result.ok || result.entry.type !== 'subclass') {
        throw new Error(`${book.entry.name} did not parse: ${JSON.stringify(result)}`);
      }
      const { class: owner, title, spellcasting, effects } = book.entry;
      expect(result.entry.entry, book.entry.name).toMatchObject({ class: owner, title, spellcasting, effects });
    }
  });

  it('writes the always prepared spells as one spells effect and the expanded list as a spellList effect', () => {
    const entry = parsed(
      subclassForm({
        title: 'Ash Domain',
        alwaysPrepared: [
          { spell: 'burning-hands', from: '1' },
          { spell: 'scorching-ray', from: '3' },
        ],
        expanded: ['fire-bolt'],
      }),
    );
    expect(entry.entry).toMatchObject({
      name: 'Ash',
      title: 'Ash Domain',
      class: 'cleric',
      spellcasting: null,
      effects: [
        {
          kind: 'spells',
          ability: 'spellcasting',
          spells: [
            { spell: 'burning-hands', from: 1, prepared: 'always' },
            { spell: 'scorching-ray', from: 3, prepared: 'always' },
          ],
        },
        { kind: 'spellList', spells: ['fire-bolt'] },
      ],
    });
    expect(parsed(subclassForm()).entry).toMatchObject({ title: 'Ash', effects: [] });
  });

  it('casts as a third caster from level 3, from its class list unless another is picked', () => {
    const entry = parsed(
      subclassForm({
        class: 'rogue',
        spellcasting: { ...blankSubclassForm().spellcasting, ability: 'int', cantrips: [{ level: '3', value: '2' }], known: [{ level: '3', value: '3' }] },
      }),
    );
    expect(entry.type === 'subclass' && entry.entry.spellcasting).toMatchObject({ factor: 'third', startsAt: 3, list: 'rogue', cantripsKnown: [0, 0, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2] });
  });

  it('asks for its class and a level from 1 to 20 per always prepared spell', () => {
    expect(issuesOf(subclassForm({ class: null, alwaysPrepared: [{ spell: 'bless', from: '21' }] }))).toEqual({
      ok: false,
      issues: { ownerClass: { kind: 'noClass' }, 'always.0': { kind: 'range', min: 1, max: 20 } },
      refusal: null,
    });
  });

  it('refuses more effects than a pack holds, under Add spell', () => {
    const note = (index: number): Effect => ({ kind: 'note', label: `Note ${String(index)}`, perLevel: ['A note.'] });
    const form = (count: number) =>
      subclassForm({
        alwaysPrepared: [{ spell: 'bless', from: '1' }],
        expanded: ['fire-bolt'],
        effects: Array.from({ length: count }, (_, index) => note(index)),
      });

    expect(parseHomebrewForm(form(PACK_LIMITS.effectsMax - 1), stamp('subclass'))).toEqual({
      ok: false,
      issues: { 'always.add': { kind: 'tooMany', max: PACK_LIMITS.effectsMax } },
      refusal: null,
    });
    expect(parseHomebrewForm(form(PACK_LIMITS.effectsMax - 2), stamp('subclass')).ok).toBe(true);
  });

  describe('around the two effects its rows edit', () => {
    const note: Effect = { kind: 'note', label: 'Glow', perLevel: ['Sheds light.'] };
    const bless: Effect = { kind: 'spells', ability: 'spellcasting', spells: [{ spell: 'bless', prepared: 'always' }] };
    const fireBolt: Effect = { kind: 'spellList', spells: ['fire-bolt'] };
    const domain: Effect = { kind: 'spells', ability: 'spellcasting', spells: [{ spell: 'fireball', from: 5, prepared: 'always' }] };
    const wizardList: Effect = { kind: 'spellList', lists: ['wizard'] };
    const subclassOf = (form: HomebrewForm) => {
      if (form.type !== 'subclass') {
        throw new Error('A subclass fills a subclass form.');
      }
      return form;
    };

    it('puts new ones last and leaves them out of the Effects group', () => {
      const entry = parsed(subclassForm({ alwaysPrepared: [{ spell: 'bless', from: '' }], expanded: ['fire-bolt'], effects: [note] }));
      expect(entry.entry.effects).toEqual([note, bless, fireBolt]);
      const form = subclassOf(homebrewFormFrom(entry));
      expect(form.effects).toEqual([note]);
      expect(parsed(form, entry)).toEqual(entry);
    });

    it('adds rows to an entry with other effects without moving them, since granted spell ids hold their places', () => {
      const kept = parsed(subclassForm());
      const entry: EditableHomebrewEntry = kept.type === 'subclass' ? { ...kept, entry: { ...kept.entry, effects: [note, wizardList] } } : kept;
      const form = subclassOf(homebrewFormFrom(entry));
      expect(form.rowsAt).toEqual({ always: null, expanded: null });
      const added = parsed({ ...form, alwaysPrepared: [{ spell: 'bless', from: '' }], expanded: ['fire-bolt'] }, entry);
      expect(added.entry.effects).toEqual([note, wizardList, bless, fireBolt]);
      expect(parsed(homebrewFormFrom(added), added)).toEqual(added);
    });

    it('leaves the Effects group room for the effects the rows write', () => {
      expect(subclassEffectsMax(subclassForm())).toBe(PACK_LIMITS.effectsMax);
      expect(subclassEffectsMax(subclassForm({ alwaysPrepared: [{ spell: 'bless', from: '' }] }))).toBe(PACK_LIMITS.effectsMax - 1);
      expect(subclassEffectsMax(subclassForm({ alwaysPrepared: [{ spell: 'bless', from: '' }], expanded: ['fire-bolt'] }))).toBe(PACK_LIMITS.effectsMax - 2);
    });

    it('keeps a second spells effect and a spell list of whole lists as Effects cards, and the order on an unchanged save', () => {
      const kept = parsed(subclassForm());
      const entry: EditableHomebrewEntry =
        kept.type === 'subclass' ? { ...kept, entry: { ...kept.entry, effects: [note, bless, domain, wizardList, fireBolt] } } : kept;
      const form = subclassOf(homebrewFormFrom(entry));
      expect(form).toMatchObject({ alwaysPrepared: [{ spell: 'bless', from: '' }], expanded: ['fire-bolt'], effects: [note, domain, wizardList] });
      expect(parsed(form, entry)).toEqual(entry);
    });

    it('never drops an always prepared spells effect made under Effects without rows', () => {
      const entry = parsed(subclassForm({ effects: [note, domain] }));
      expect(entry.entry.effects).toEqual([note, domain]);
      const form = subclassOf(homebrewFormFrom(entry));
      expect(form).toMatchObject({ alwaysPrepared: [{ spell: 'fireball', from: '5' }], effects: [note] });
      expect(parsed(form, entry)).toEqual(entry);
    });

    it('puts the rows back before another effect of their shape, once an effect before them has gone', () => {
      const kept = parsed(subclassForm());
      const entry: EditableHomebrewEntry = kept.type === 'subclass' ? { ...kept, entry: { ...kept.entry, effects: [note, bless, domain] } } : kept;
      const form = subclassOf(homebrewFormFrom(entry));
      expect(parsed({ ...form, effects: [domain] }, entry).entry.effects).toEqual([bless, domain]);
    });
  });
});

describe('the class boxes', () => {
  const boxes = (form: ClassHomebrewForm) => ({
    prerequisites: { filled: prerequisitesFilled(form.prerequisites), fields: prerequisiteFields(form.prerequisites) },
    spellcasting: { filled: spellcastingFilled(form.spellcasting), fields: spellcastingFields(form.spellcasting) },
    equipment: { filled: equipmentFilled(form.equipment), fields: equipmentFields(form.equipment) },
  });

  function refusedBoxes(form: ClassHomebrewForm): string[] {
    const issues = issuesOf(form)?.issues ?? {};
    return Object.entries(boxes(form))
      .filter(([, box]) => hasIssue(issues, box.fields))
      .map(([name]) => name);
  }

  const casting = { ...blankClassForm().spellcasting, ability: 'int' as const };

  it('are closed on a new class and open on a class that fills them in', () => {
    expect(Object.values(boxes(classForm())).map((box) => box.filled)).toEqual([false, false, false]);
    const filled = classForm({
      prerequisites: [blankScoreForm(), { ...blankScoreForm(), str: '13' }],
      spellcasting: casting,
      equipment: { fixed: [blankPiece('category')], choices: [] },
    });
    expect(Object.values(boxes(filled)).map((box) => box.filled)).toEqual([true, true, true]);
    expect(equipmentFilled({ fixed: [], choices: [blankChoice()] })).toBe(true);
  });

  it('count an option of blank scores as empty, as Save leaves it out', () => {
    expect(prerequisitesFilled([blankScoreForm()])).toBe(false);
    expect(prerequisitesFilled([{ ...blankScoreForm(), cha: ' ' }])).toBe(false);
  });

  it('each open for a refusal of their own fields only', () => {
    expect(refusedBoxes(classForm({ name: '' }))).toEqual([]);
    expect(refusedBoxes(classForm({ prerequisites: [{ ...blankScoreForm(), str: '99' }] }))).toEqual(['prerequisites']);
    expect(refusedBoxes(classForm({ spellcasting: { ...casting, startsAt: 'x' } }))).toEqual(['spellcasting']);
    expect(refusedBoxes(classForm({ spellcasting: { ...casting, known: [] } }))).toEqual(['spellcasting']);
    expect(refusedBoxes(classForm({ spellcasting: { ...casting, learns: 'abilityPlusLevel', bookStart: '2' } }))).toEqual(['spellcasting']);
    expect(refusedBoxes(classForm({ equipment: { fixed: [blankPiece('item')], choices: [] } }))).toEqual(['equipment']);
    expect(refusedBoxes(classForm({ equipment: { fixed: [], choices: [{ id: null, options: [{ pieces: [blankPiece('text')] }] }] } }))).toEqual([
      'equipment',
    ]);
  });
});
