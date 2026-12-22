import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CHOICE_IDS, choiceIdBase, choiceIdsFor, choiceIdsOf, choicesOf, freeChoiceId } from './choiceIds';
import {
  blankEffectForm,
  blankGrantForm,
  CHOICE_TYPES,
  editableChoiceGroups,
  effectFormFields,
  effectFormFrom,
  moreFilled,
  parseEffectForm,
  parseEffectList,
  spellLevelsIn,
  type ChoiceIds,
  type EffectFormIssues,
  type FormOf,
} from './effectForm';
import type { Effect } from './effects';
import { libraryEntriesOf, type EntryType } from './pack';
import { effectSchema, parsePack } from './packSchema';
import { packFilePath, TEST_EXTRAS_PACK_ID } from './testPacks';

const one = { kind: 'fixed', value: 1 } as const;
const two = { kind: 'fixed', value: 2 } as const;
const longRest = { on: 'longRest', amount: { kind: 'all' }, onShortRest: null } as const;

function chooseForm(patch: Partial<FormOf<'choose'>> = {}): FormOf<'choose'> {
  const blank = blankEffectForm('choose');
  if (blank.kind !== 'choose') {
    throw new Error('A blank choice form is a choice form.');
  }
  return { ...blank, count: { ...blank.count, fixed: '1' }, ...patch };
}

function swapForm(patch: Partial<FormOf<'swap'>> = {}): FormOf<'swap'> {
  const blank = blankEffectForm('swap');
  if (blank.kind !== 'swap') {
    throw new Error('A blank swap form is a swap form.');
  }
  return { ...blank, ...patch };
}

const issuesOf = (form: FormOf<'choose'> | FormOf<'swap'>, ids?: ChoiceIds): EffectFormIssues | null => {
  const result = parseEffectForm(form, ids);
  return result.ok ? null : result.issues;
};

// Every spec type, each `from` shape, with and without swap timing and from level.
const ROUND_TRIPS: Effect[] = [
  { kind: 'choose', id: 'skills', count: two, of: { type: 'skill', from: ['religion', 'history', 'insight'] } },
  { kind: 'choose', id: 'skills', count: one, of: { type: 'skill', from: 'any' }, from: 3 },
  { kind: 'choose', id: 'expertise', count: two, of: { type: 'expertise', from: 'proficient' }, from: 6 },
  { kind: 'choose', id: 'expertise', count: one, of: { type: 'expertise', from: ['stealth', 'sleight-of-hand', { tool: 'thieves-tools' }] } },
  { kind: 'choose', id: 'tools', count: one, of: { type: 'tool', from: ['thieves-tools', 'disguise-kit'] } },
  { kind: 'choose', id: 'tools', count: one, of: { type: 'tool', from: { category: 'instrument' } } },
  { kind: 'choose', id: 'languages', count: two, of: { type: 'language', from: 'any' } },
  { kind: 'choose', id: 'languages', count: one, of: { type: 'language', from: { kind: 'standard' } } },
  { kind: 'choose', id: 'languages', count: one, of: { type: 'language', from: { kind: 'exotic' } } },
  { kind: 'choose', id: 'languages', count: one, of: { type: 'language', from: ['elvish', 'dwarvish'] } },
  { kind: 'choose', id: 'weapons', count: two, of: { type: 'weapon', from: 'martial' } },
  { kind: 'choose', id: 'weapons', count: one, of: { type: 'weapon', from: ['longsword', 'rapier'] } },
  { kind: 'choose', id: 'ability', count: two, of: { type: 'ability', from: 'any', bonus: 1, distinct: true } },
  { kind: 'choose', id: 'ability', count: one, of: { type: 'ability', from: ['int', 'wis', 'cha'], bonus: 2, distinct: false } },
  { kind: 'choose', id: 'option', count: one, of: { type: 'feature', from: 'children' }, swap: 'anyTime' },
  {
    kind: 'choose',
    id: 'invocations',
    count: { kind: 'perLevel', values: [0, 2, 2, 2, 3, 3, 4, 4, 5, 5, 5, 6, 6, 6, 7, 7, 7, 8, 8, 8] },
    of: { type: 'feature', from: 'children' },
    swap: 'eachLevel',
  },
  { kind: 'choose', id: 'option', count: one, of: { type: 'feature', from: { childrenOf: 'fighting-style' } }, swap: 'asiLevels' },
  { kind: 'choose', id: 'option', count: one, of: { type: 'feature', from: ['storm-aura-desert', 'storm-aura-sea'] }, swap: 'newPicks' },
  { kind: 'choose', id: 'feat', count: one, of: { type: 'feat', from: 'any' } },
  { kind: 'choose', id: 'feat', count: one, of: { type: 'feat', from: ['watchful', 'fortunate'] } },
  { kind: 'choose', id: 'size', count: one, of: { type: 'size', from: ['small', 'medium'] } },
  { kind: 'choose', id: 'cantrip', count: one, of: { type: 'spell', from: { list: 'wizard', maxLevel: 0 }, prepared: 'known', ability: 'int' } },
  { kind: 'choose', id: 'spells', count: two, of: { type: 'spell', from: { maxLevel: 3 }, prepared: 'known', ability: 'spellcasting' } },
  {
    kind: 'choose',
    id: 'spells',
    count: two,
    of: { type: 'spell', from: { list: 'wizard', minLevel: 1, maxLevel: 1, ritual: true, school: ['abjuration', 'evocation'] }, prepared: 'known', ability: 'int' },
  },
  { kind: 'choose', id: 'spell', count: one, of: { type: 'spell', from: ['shield', 'magic-missile'], prepared: 'known', ability: 'cha' } },
  {
    kind: 'choose',
    id: 'arcanum',
    count: one,
    of: {
      type: 'spell',
      from: { list: 'warlock', minLevel: 6, maxLevel: 6 },
      prepared: 'known',
      ability: 'spellcasting',
      freeCasts: { max: { kind: 'perLevel', values: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1] }, recovery: longRest },
    },
  },
  {
    kind: 'choose',
    id: 'spell',
    count: one,
    of: {
      type: 'spell',
      from: { list: 'cleric', minLevel: 1, maxLevel: 1 },
      prepared: 'known',
      ability: 'wis',
      freeCasts: { max: one, recovery: { on: 'shortRest', amount: { kind: 'all' } }, castLevel: 2 },
    },
  },
  { kind: 'swap', of: 'eldritch-invocations#invocations', at: 'eachLevel' },
  { kind: 'swap', of: 'fighter-fighting-style#option', at: 'asiLevels', group: 'versatility' },
  { kind: 'swap', of: 'cantrips', at: 'asiLevels', group: 'versatility', from: 4 },
  { kind: 'swap', of: 'armor-model#option', at: 'anyTime' },
];

function bundled(id: string) {
  const result = parsePack(readFileSync(packFilePath(id), 'utf8'));
  if (!result.ok) {
    throw new Error(`The ${id} pack is ${result.reason}.`);
  }
  return libraryEntriesOf(result.pack);
}

describe('the choice and swap forms', () => {
  it.each(ROUND_TRIPS.map((effect) => [JSON.stringify(effect), effect] as const))('round trip %s', (_text, effect) => {
    if (effect.kind !== 'choose' && effect.kind !== 'swap') {
      throw new Error('Only choices and swaps here.');
    }
    expect(effectSchema.safeParse(effect).success).toBe(true);
    expect(parseEffectForm(effectFormFrom(effect))).toEqual({ ok: true, effect });
  });

  it('cover every spec type', () => {
    expect(new Set(ROUND_TRIPS.flatMap((effect) => (effect.kind === 'choose' ? [effect.of.type] : [])))).toEqual(new Set(CHOICE_TYPES));
  });

  it('round trip every choice of the core packs', () => {
    const choices = [...bundled('srd-5.1'), ...bundled(TEST_EXTRAS_PACK_ID)].flatMap((entry) => choicesOf(entry.entry));
    expect(choices.length).toBeGreaterThan(80);
    for (const effect of choices) {
      expect(parseEffectForm(effectFormFrom(effect)), effect.id).toEqual({ ok: true, effect });
    }
  });

  it('start a choice of features on its own options on a feature, on another feature elsewhere', () => {
    const own = blankEffectForm('choose', 'feature');
    const elsewhere = blankEffectForm('choose', 'race');
    expect(own.kind === 'choose' && own.featureFrom).toBe('children');
    expect(elsewhere.kind === 'choose' && elsewhere.featureFrom).toBe('childrenOf');
  });

  it('write a free cast only while it is ticked, and the swap timing only when one is picked', () => {
    const casts = chooseForm({ type: 'spell', maxLevel: '1', casts: { ...chooseForm().casts, fixed: '1' } });
    const result = parseEffectForm(casts);
    expect(result.ok && result.effect).toEqual({
      kind: 'choose',
      id: 'spell',
      count: one,
      of: { type: 'spell', from: { maxLevel: 1 }, prepared: 'known', ability: 'int' },
    });
    const ticked = parseEffectForm({ ...casts, freeCasts: true, swap: 'eachLevel' });
    expect(ticked.ok && ticked.effect).toMatchObject({ of: { freeCasts: { max: one, recovery: longRest } }, swap: 'eachLevel' });
  });

  it('keep the id of a saved choice being edited, whatever its type becomes', () => {
    const edited = effectFormFrom({ kind: 'choose', id: 'favoured', count: one, of: { type: 'skill', from: 'any' } });
    if (edited.kind !== 'choose') {
      throw new Error('A choice fills a choice form.');
    }
    const result = parseEffectForm({ ...edited, type: 'language' }, choiceIdsFor([], ['favoured'], 'entry'));
    expect(result.ok && result.effect).toMatchObject({ id: 'favoured', of: { type: 'language', from: 'any' } });
  });

  it('give a choice new since the last save a fresh id when its type changes, and keep it otherwise', () => {
    const added: Effect = { kind: 'choose', id: 'skills', count: one, of: { type: 'skill', from: 'any' } };
    const edited = effectFormFrom(added);
    if (edited.kind !== 'choose') {
      throw new Error('A choice fills a choice form.');
    }
    const ids = choiceIdsFor([[{ ...added, id: 'languages' }]], [], 'entry');
    const idOf = (form: FormOf<'choose'>) => {
      const result = parseEffectForm(form, ids);
      return result.ok && result.effect.kind === 'choose' ? result.effect.id : null;
    };
    expect(idOf({ ...edited, type: 'language' })).toBe('languages-2');
    expect(idOf(edited)).toBe('skills');
  });

  it('never give a new choice an id the saved entry holds, though its choice is deleted since', () => {
    const result = parseEffectForm(chooseForm({ anySkill: true }), choiceIdsFor([[]], ['skills'], 'entry'));
    expect(result.ok && result.effect.kind === 'choose' && result.effect.id).toBe('skills-2');
  });

  it('start an edited choice on a feature on its own options, and a spell choice on the class ability only in a class', () => {
    const edited = effectFormFrom({ kind: 'choose', id: 'skills', count: one, of: { type: 'skill', from: 'any' } }, 'feature');
    expect(edited.kind === 'choose' && edited.featureFrom).toBe('children');
    const abilityOn = (entryType: EntryType, featureOwner?: EntryType) => {
      const blank = blankEffectForm('choose', entryType, featureOwner);
      return blank.kind === 'choose' ? blank.spellAbility : null;
    };
    expect((['class', 'subclass'] as const).map((type) => abilityOn(type))).toEqual(['spellcasting', 'spellcasting']);
    expect((['class', 'subclass'] as const).map((owner) => abilityOn('feature', owner))).toEqual(['spellcasting', 'spellcasting']);
    expect((['race', 'subrace', 'background', 'feat'] as const).map((owner) => abilityOn('feature', owner))).toEqual(['int', 'int', 'int', 'int']);
    expect(abilityOn('feature')).toBe('int');
    expect(abilityOn('race')).toBe('int');
    expect(abilityOn('feat')).toBe('int');
    const editedOn = (featureOwner: EntryType) => {
      const form = effectFormFrom({ kind: 'choose', id: 'skills', count: one, of: { type: 'skill', from: 'any' } }, 'feature', featureOwner);
      return form.kind === 'choose' ? form.spellAbility : null;
    };
    expect(editedOn('class')).toBe('spellcasting');
    expect(editedOn('race')).toBe('int');
  });
});

describe('the kinds Add effect offers', () => {
  it('keep their groups when narrowed to some kinds', () => {
    expect(editableChoiceGroups(['proficiency', 'choose'])).toEqual([
      { group: 'scores', kinds: ['proficiency'] },
      { group: 'options', kinds: ['choose'] },
    ]);
  });
});

describe('a new choice id', () => {
  it('is the book id of its type, with the lowest free number from 2 when taken', () => {
    const idOf = (type: FormOf<'choose'>['type'], ids: ChoiceIds) => {
      const result = parseEffectForm(chooseForm({ type, anySkill: true, toolFrom: 'category', maxLevel: '0', sizes: ['small'], featureFrom: 'children' }), ids);
      return result.ok && result.effect.kind === 'choose' ? result.effect.id : null;
    };
    for (const type of CHOICE_TYPES) {
      expect(idOf(type, { taken: [], style: 'entry', saved: [] }), type).toBe(CHOICE_IDS[type]);
    }
    expect(idOf('language', { taken: ['languages', 'languages-3'], style: 'entry', saved: [] })).toBe('languages-2');
    expect(idOf('tool', { taken: ['multiclass-tool'], style: 'multiclass', saved: [] })).toBe('multiclass-tool-2');
  });

  it('avoids the ids of every effect list of the entry', () => {
    const lists: Effect[][] = [
      [{ kind: 'choose', id: 'skills', count: one, of: { type: 'skill', from: 'any' } }, { kind: 'resource', id: 'tools', name: 'Tools', max: one, recovery: longRest }],
      [{ kind: 'choose', id: 'skills-2', count: one, of: { type: 'skill', from: 'any' } }],
    ];
    const taken = choiceIdsOf(lists);
    expect(taken).toEqual(['skills', 'skills-2']);
    expect(freeChoiceId(choiceIdBase('skill', 'entry'), taken)).toBe('skills-3');
    expect(freeChoiceId(choiceIdBase('tool', 'entry'), taken)).toBe('tools');
  });
});

describe('the choice form refuses', () => {
  it.each<[string, FormOf<'choose'>, EffectFormIssues]>([
    ['a count of 0', chooseForm({ anySkill: true, count: { ...chooseForm().count, fixed: '0' } }), { 'amount.fixed': { kind: 'notZero' } }],
    ['no count', chooseForm({ anySkill: true, count: { ...chooseForm().count, fixed: '' } }), { 'amount.fixed': { kind: 'range', min: 0, max: 999 } }],
    ['a list with nothing in it', chooseForm({ type: 'language', languageFrom: 'list' }), { options: { kind: 'noOptions' } }],
    ['fewer options than it picks', chooseForm({ count: { ...chooseForm().count, fixed: '3' }, skills: ['arcana', 'history'] }), { options: { kind: 'fewerOptions' } }],
    ['another feature not picked', chooseForm({ type: 'feature', featureFrom: 'childrenOf' }), { parent: { kind: 'notPicked' } }],
    ['a spell list without a highest level', chooseForm({ type: 'spell' }), { maxLevel: { kind: 'range', min: 0, max: 9 } }],
    ['a lowest level above the highest', chooseForm({ type: 'spell', minLevel: '3', maxLevel: '1' }), { minLevel: { kind: 'range', min: 0, max: 1 } }],
    [
      'free casts without a number or a cast level in range',
      chooseForm({ type: 'spell', maxLevel: '1', freeCasts: true, casts: { ...chooseForm().casts, fixed: '' }, castLevel: '10' }),
      { 'freeCasts.casts.fixed': { kind: 'range', min: 0, max: 999 }, castLevel: { kind: 'range', min: 1, max: 9 } },
    ],
    [
      'free casts coming back by a number not given',
      chooseForm({ type: 'spell', maxLevel: '1', freeCasts: true, casts: { ...chooseForm().casts, fixed: '1' }, recovery: { ...chooseForm().recovery, amountKind: 'fixed' } }),
      { 'freeCasts.amount': { kind: 'range', min: 1, max: 999 } },
    ],
  ])('%s', (_label, form, issues) => {
    expect(issuesOf(form)).toEqual(issues);
  });

  it('lets an ability pick take one ability twice unless each pick differs', () => {
    const twice = chooseForm({ type: 'ability', anyAbility: false, abilities: ['str'], count: { ...chooseForm().count, fixed: '2' } });
    expect(issuesOf({ ...twice, distinct: false })).toBeNull();
    expect(issuesOf(twice)).toEqual({ options: { kind: 'fewerOptions' } });
  });
});

describe('the swap form', () => {
  it('refuses a swap without its entry or its choice', () => {
    expect(issuesOf(swapForm())).toEqual({ swapOf: { kind: 'notPicked' } });
    expect(issuesOf(swapForm({ owner: 'pact-boon' }))).toEqual({ choice: { kind: 'notPicked' } });
    expect(issuesOf(swapForm({ owner: 'pact-boon', choice: 'option' }))).toBeNull();
  });

  it('names the class cantrips without an entry, and never at any time', () => {
    const cantrips = parseEffectForm(swapForm({ target: 'cantrips', owner: 'pact-boon', choice: 'option' }));
    expect(cantrips.ok && cantrips.effect).toEqual({ kind: 'swap', of: 'cantrips', at: 'eachLevel' });
    expect(parseEffectForm(swapForm({ target: 'cantrips', at: 'anyTime' }))).toEqual({ ok: false, issues: {}, refused: true });
  });

  it('lists its fields in order and opens More for a group', () => {
    expect(effectFormFields(swapForm())).toEqual(['swapOf', 'choice', 'from']);
    expect(moreFilled(swapForm())).toBe(false);
    expect(moreFilled(swapForm({ group: 'versatility' }))).toBe(true);
    expect(moreFilled(chooseForm({ swap: 'asiLevels' }))).toBe(true);
  });
});

describe('the local count checks', () => {
  it('refuse a by-level pick count that goes above the options listed', () => {
    const byLevel = (values: string[]) =>
      chooseForm({ skills: ['arcana', 'history'], count: { ...chooseForm().count, kind: 'perLevel', steps: values.map((value, index) => ({ level: String(index * 5 + 1), value })) } });
    expect(issuesOf(byLevel(['1', '2']))).toBeNull();
    expect(issuesOf(byLevel(['1', '3']))).toEqual({ options: { kind: 'fewerOptions' } });
  });

  it('refuse free casts at a level below the highest spell of the list', () => {
    const casts = chooseForm({ type: 'spell', maxLevel: '3', freeCasts: true, casts: { ...chooseForm().casts, fixed: '1' } });
    expect(issuesOf({ ...casts, castLevel: '2' })).toEqual({ castLevel: { kind: 'range', min: 3, max: 9 } });
    expect(issuesOf({ ...casts, castLevel: '3' })).toBeNull();
    expect(issuesOf({ ...casts, maxLevel: '0', castLevel: '1' })).toBeNull();
  });
});

describe('a swap group', () => {
  const grouped = (of: string): Effect => ({ kind: 'swap', of, at: 'asiLevels', group: 'versatility' });

  it('needs two swaps or more on the entry', () => {
    expect(parseEffectList([grouped('pact-boon#option')], 'feature')).toEqual({ ok: false, issue: { kind: 'loneSwapGroup' } });
    expect(parseEffectList([grouped('pact-boon#option'), grouped('cantrips')], 'feature').ok).toBe(true);
    expect(parseEffectList([{ kind: 'swap', of: 'pact-boon#option', at: 'asiLevels' }], 'feature').ok).toBe(true);
  });
});

describe('the free casts of a choice of listed spells', () => {
  const levels = spellLevelsIn(bundled('srd-5.1'));
  const listed = chooseForm({ type: 'spell', spellFrom: 'list', spells: ['shield', 'fireball'], freeCasts: true });

  it('are cast at the highest level of the listed spells the library knows, or above', () => {
    expect(levels('fireball')).toBe(3);
    expect(levels('not-a-spell')).toBeNull();
    expect(parseEffectForm({ ...listed, castLevel: '2' }, undefined, levels)).toEqual({
      ok: false,
      issues: { castLevel: { kind: 'range', min: 3, max: 9 } },
      refused: false,
    });
    expect(parseEffectForm({ ...listed, castLevel: '3' }, undefined, levels).ok).toBe(true);
    expect(parseEffectForm({ ...listed, castLevel: '2' }).ok).toBe(true);
  });
});

describe('a new spells effect', () => {
  it('starts on the class ability with always prepared rows in a class, else on Intelligence with known rows', () => {
    const cases = [
      ['class', undefined, 'spellcasting'],
      ['subclass', undefined, 'spellcasting'],
      ['feature', 'class', 'spellcasting'],
      ['feature', 'subclass', 'spellcasting'],
      ['feature', 'race', 'int'],
      ['feature', 'subrace', 'int'],
      ['feature', 'background', 'int'],
      ['feature', 'feat', 'int'],
      ['race', undefined, 'int'],
      ['feat', undefined, 'int'],
    ] as const;
    for (const [entryType, featureOwner, ability] of cases) {
      const blank = blankEffectForm('spells', entryType, featureOwner);
      const label = `${entryType} ${featureOwner ?? ''}`;
      expect(blank.kind === 'spells' && blank.ability, label).toBe(ability);
      expect(blank.kind === 'spells' && blankGrantForm('shield', blank.ability).prepared, label).toBe(ability === 'int' ? 'known' : 'always');
    }
  });
});
