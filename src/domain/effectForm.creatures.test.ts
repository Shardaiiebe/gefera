import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { FieldIssue } from './characterInput';
import { choiceIdsFor } from './choiceIds';
import type { CreatureFilter } from './creature';
import { creatureFilterFormFrom, creatureFilterOf, type CreatureFilterForm } from './creatureFilterForm';
import {
  blankCreatureRuleForm,
  blankEffectForm,
  blankValueForm,
  effectFormFields,
  effectFormFrom,
  effectMoreFields,
  moreFilled,
  parseEffectForm,
  type EffectForm,
  type EffectFormIssues,
  type FormOf,
  type ReferenceForm,
} from './effectForm';
import { effectListsOf, type Effect } from './effects';
import { libraryEntriesOf } from './pack';
import { effectSchema, parsePack } from './packSchema';
import { packFilePath, TEST_EXTRAS_PACK_ID } from './testPacks';

function bookEntries(id: string) {
  const parsed = parsePack(readFileSync(packFilePath(id), 'utf8'));
  if (!parsed.ok) {
    throw new Error(`The ${id} pack is ${parsed.reason}.`);
  }
  return libraryEntriesOf(parsed.pack);
}

const BOOKS = ['srd-5.1', TEST_EXTRAS_PACK_ID].map((id) => [id, bookEntries(id)] as const);

function form<K extends 'companion' | 'creatureRule'>(kind: K, patch: Partial<FormOf<K>>): EffectForm {
  return { ...blankEffectForm(kind), ...patch };
}

const companion = (patch: Partial<FormOf<'companion'>>) => form('companion', patch);
const creatureRule = (patch: Partial<FormOf<'creatureRule'>>) => form('creatureRule', { on: own('companion'), ...patch });

function filter(patch: Partial<CreatureFilterForm>): CreatureFilterForm {
  return { ...creatureFilterFormFrom({}), ...patch };
}

const own = (id: string | null): ReferenceForm => ({ of: 'own', owner: null, id });
const other = (owner: string | null, id: string | null): ReferenceForm => ({ of: 'other', owner, id });
const rule = (which: Extract<FieldIssue, { kind: 'effectRule' }>['rule']): FieldIssue => ({ kind: 'effectRule', rule: which });

describe('the book companions and creature rules', () => {
  it.each(BOOKS)('round trip in %s, every field as it was', (_id, entries) => {
    const effects = entries
      .flatMap((entry) => effectListsOf(entry.entry))
      .flat()
      .filter((effect) => effect.kind === 'companion' || effect.kind === 'creatureRule');
    expect(effects.length).toBeGreaterThan(2);
    for (const effect of effects) {
      expect(parseEffectForm(effectFormFrom(effect)), JSON.stringify(effect)).toStrictEqual({ ok: true, effect });
    }
  });

  it('has highest challenge tables of 1 and 20 levels among the book packs', () => {
    const effects = BOOKS.flatMap(([, entries]) => entries.flatMap((entry) => entry.entry.effects));
    const tables = effects.flatMap((effect) =>
      effect.kind === 'companion' ? [effect.creatures.maxChallenge] : effect.kind === 'creatureRule' && effect.rule === 'widen' ? [effect.creatures.maxChallenge] : [],
    );
    expect(tables.map((table) => table?.length)).toEqual(expect.arrayContaining([1, 20]));
  });

  it("round trip every creature filter of the book packs through the filter form, a form's and a summons' too", () => {
    const filters: CreatureFilter[] = BOOKS.flatMap(([, entries]) => entries).flatMap((entry) => [
      ...entry.entry.effects.flatMap((effect) => (effect.kind === 'state' && effect.pick?.of.type === 'creature' ? [effect.pick.of.creatures] : [])),
      ...(entry.type === 'spell' && entry.entry.summons !== undefined ? [entry.entry.summons.creatures] : []),
    ]);
    expect(filters.length).toBeGreaterThan(0);
    for (const held of filters) {
      const issues = {};
      expect(creatureFilterOf(creatureFilterFormFrom(held), false, issues), JSON.stringify(held)).toStrictEqual(held);
      expect(issues).toEqual({});
    }
  });
});

describe('the highest challenge by level', () => {
  const wildShape: CreatureFilter = { types: ['beast'], maxChallenge: ['1/4', '1/4', '1/4', '1/2', '1/2', '1/2', '1/2', '1'], swimFrom: 4, flyFrom: 8, swarms: false };

  it('reads as the steps where the limit changes', () => {
    expect(creatureFilterFormFrom(wildShape).challenge).toEqual([
      { level: '1', value: '1/4' },
      { level: '4', value: '1/2' },
      { level: '8', value: '1' },
    ]);
  });

  it('keeps the stored table while the steps say the same, in any order, else writes all 20 levels', () => {
    const form = creatureFilterFormFrom(wildShape);
    const reordered = { ...form, challenge: [...form.challenge].reverse() };
    expect(creatureFilterOf(reordered, false, {})?.maxChallenge).toEqual(wildShape.maxChallenge);
    const raised = { ...form, challenge: [...form.challenge, { level: '12', value: '2' }] };
    expect(creatureFilterOf(raised, false, {})?.maxChallenge).toEqual([...wildShape.maxChallenge?.slice(0, 7) ?? [], '1', '1', '1', '1', '2', '2', '2', '2', '2', '2', '2', '2', '2']);
    const fresh = filter({ types: ['beast'], challenge: [{ level: '3', value: '1/2' }] });
    expect(creatureFilterOf(fresh, false, {})?.maxChallenge).toEqual(Array.from({ length: 20 }, () => '1/2'));
  });

  it('leaves the limit out without steps, and keeps a stored swarm limit on a widen', () => {
    expect(creatureFilterOf(filter({ slugs: ['owl'] }), false, {})).toStrictEqual({ slugs: ['owl'] });
    expect(creatureFilterOf(filter({ noSwarms: true }), true, {})).toStrictEqual({ swarms: false });
  });
});

describe('the companion form', () => {
  it('gives a new companion an id from its name, free among the state and companion ids, and keeps an id once given', () => {
    const hound = companion({ name: 'Hound', creatures: filter({ types: ['beast'] }) });
    expect(parseEffectForm(hound)).toStrictEqual({ ok: true, effect: { kind: 'companion', id: 'hound', name: 'Hound', role: 'companion', creatures: { types: ['beast'] } } });
    const ids = choiceIdsFor([[{ kind: 'state', id: 'hound', name: 'Hound' }]], [], 'entry');
    expect(parseEffectForm(hound, ids)).toMatchObject({ ok: true, effect: { id: 'hound-2' } });
    expect(parseEffectForm(companion({ id: 'wolf', name: 'Hound', creatures: filter({ types: ['beast'] }) }), ids)).toMatchObject({ ok: true, effect: { id: 'wolf' } });
  });

  it('lists the name and types first, the limits and the state under More, and opens More when one is set', () => {
    const form = companion({ creatures: filter({ challenge: [{ level: '1', value: '1/4' }] }) });
    expect(effectFormFields(form)).toEqual(['name', 'creatureTypes', 'challenge', 'challenge.0.level', 'challenge.0.value', 'flyFrom', 'swimFrom', 'state.entry', 'state', 'from']);
    expect(effectMoreFields(form)).toEqual(['challenge', 'challenge.0.level', 'challenge.0.value', 'flyFrom', 'swimFrom', 'state.entry', 'state', 'from']);
    expect(moreFilled(form)).toBe(true);
    expect(moreFilled(companion({ creatures: filter({ types: ['beast'] }) }))).toBe(false);
    expect(moreFilled(companion({ state: own('bonded') }))).toBe(true);
  });
});

describe('the creature rule form', () => {
  it("starts a blank rule on one of the entry's own, with only its on and rule set", () => {
    expect(blankEffectForm('creatureRule')).toMatchObject({ kind: 'creatureRule', on: own(null), rule: 'proficiencyBonus', to: [] });
    const on = other('find-familiar', 'familiar');
    expect({ ...blankCreatureRuleForm('attacksPerAction', on), from: '' }).toStrictEqual({ ...blankEffectForm('creatureRule'), on, rule: 'attacksPerAction' });
  });

  it('writes only the fields of its rule', () => {
    const form = creatureRule({ rule: 'noAttacks', to: ['attacks'], attacks: '3', types: ['fey'] });
    expect(parseEffectForm(form)).toStrictEqual({ ok: true, effect: { kind: 'creatureRule', on: '#companion', rule: 'noAttacks' } });
    expect(parseEffectForm(creatureRule({ rule: 'types', types: ['fey'], on: other('find-familiar', 'familiar') }))).toStrictEqual({
      ok: true,
      effect: { kind: 'creatureRule', on: 'find-familiar#familiar', rule: 'types', types: ['fey'] },
    });
  });

  it('takes a companion or form the entry or the library has, and any while the holders are not known', () => {
    const ids = { ...choiceIdsFor([], [], 'entry'), creatures: ['#companion', 'find-familiar#familiar'] };
    const form = creatureRule({ rule: 'canCast', on: other('find-familiar', 'familiar') });
    expect(parseEffectForm(form, ids)).toMatchObject({ ok: true });
    expect(parseEffectForm(creatureRule({ rule: 'canCast' }), ids)).toMatchObject({ ok: true });
    expect(parseEffectForm(creatureRule({ rule: 'canCast', on: own('gone') }))).toMatchObject({ ok: true });
  });

  it('lists a widen\'s limits under More', () => {
    const form = creatureRule({ rule: 'widen' });
    expect(effectFormFields(form)).toEqual(['on.entry', 'on', 'creatureTypes', 'challenge', 'flyFrom', 'swimFrom', 'from']);
    expect(effectMoreFields(creatureRule({ rule: 'minHitPoints' }))).toEqual(['from']);
    expect(effectFormFields(creatureRule({ rule: 'attacksPerAction' }))).toEqual(['on.entry', 'on', 'attacks', 'from']);
    expect(effectFormFields(creatureRule({ rule: 'minScore' }))).toEqual(['on.entry', 'on', 'score', 'from']);
  });

  it('reads a minimum score back as its ability and score, and writes it as it was', () => {
    const effect: Effect = { kind: 'creatureRule', on: 'find-steed#steed', rule: 'minScore', ability: 'int', value: 6 };
    const read = effectFormFrom(effect);
    expect(read).toMatchObject({ kind: 'creatureRule', on: other('find-steed', 'steed'), rule: 'minScore', ability: 'int', score: '6' });
    expect(parseEffectForm(read)).toStrictEqual({ ok: true, effect });
    expect(blankCreatureRuleForm('minScore', own('companion'))).toMatchObject({ ability: 'str', score: '' });
  });
});

describe('the companion and creature rule refusals', () => {
  const beasts = filter({ types: ['beast'] });
  const known = { ...choiceIdsFor([], [], 'entry'), creatures: ['#companion', 'find-familiar#familiar'] };

  // Each row would break a refinement or range of the effect schema, or the pack's integrity, if it reached Save.
  it.each<[string, EffectForm, EffectFormIssues]>([
    ['a companion without a name', companion({ creatures: beasts }), { name: { kind: 'noText' } }],
    ['a companion without a type or a creature', companion({ name: 'Hound' }), { creatureTypes: rule('noCreatures') }],
    [
      'a companion with only limits',
      companion({ name: 'Hound', creatures: filter({ maxSize: 'medium', challenge: [{ level: '1', value: '1/4' }] }) }),
      { creatureTypes: rule('noCreatures') },
    ],
    ['a flying limit from level 21', companion({ name: 'Hound', creatures: filter({ types: ['beast'], flyFrom: '21' }) }), { flyFrom: { kind: 'range', min: 1, max: 20 } }],
    ['a swimming limit from level 0', companion({ name: 'Hound', creatures: filter({ types: ['beast'], swimFrom: '0' }) }), { swimFrom: { kind: 'range', min: 1, max: 20 } }],
    [
      'a challenge step at level 21',
      companion({ name: 'Hound', creatures: filter({ types: ['beast'], challenge: [{ level: '21', value: '1' }] }) }),
      { 'challenge.0.level': { kind: 'range', min: 1, max: 20 } },
    ],
    [
      'a challenge level twice',
      companion({ name: 'Hound', creatures: filter({ types: ['beast'], challenge: [{ level: '2', value: '1' }, { level: '2', value: '2' }] }) }),
      { 'challenge.1.level': { kind: 'duplicate' } },
    ],
    ['a companion half picked as its state', companion({ name: 'Hound', creatures: beasts, state: other(null, null) }), { 'state.entry': { kind: 'notPicked' } }],
    ['a rule on nothing picked', creatureRule({ rule: 'noAttacks', on: own(null) }), { on: { kind: 'notPicked' } }],
    ['a rule on no entry picked', creatureRule({ rule: 'noAttacks', on: other(null, null) }), { 'on.entry': { kind: 'notPicked' } }],
    ['a rule on an entry with nothing picked', creatureRule({ rule: 'noAttacks', on: other('find-familiar', null) }), { on: { kind: 'notPicked' } }],
    ['a rule on a gone companion', creatureRule({ rule: 'noAttacks', on: own('gone') }), { on: rule('unknownCreature') }],
    ['a rule on a gone form of another entry', creatureRule({ rule: 'canCast', on: other('wild-shape', 'gone') }), { on: rule('unknownCreature') }],
    ['a proficiency bonus to nothing', creatureRule({ rule: 'proficiencyBonus' }), { proficiencyTargets: { kind: 'noOptions' } }],
    ['other types without a type', creatureRule({ rule: 'types' }), { creatureTypes: { kind: 'noOptions' } }],
    ['an empty widen', creatureRule({ rule: 'widen' }), { creatureTypes: rule('emptyWiden') }],
    ['one attack per action', creatureRule({ rule: 'attacksPerAction', attacks: '1' }), { attacks: { kind: 'range', min: 2, max: 5 } }],
    ['six attacks per action', creatureRule({ rule: 'attacksPerAction', attacks: '6' }), { attacks: { kind: 'range', min: 2, max: 5 } }],
    ['a minimum score without a score', creatureRule({ rule: 'minScore', ability: 'int' }), { score: { kind: 'range', min: 1, max: 30 } }],
    ['a minimum score of 0', creatureRule({ rule: 'minScore', ability: 'int', score: '0' }), { score: { kind: 'range', min: 1, max: 30 } }],
    ['a minimum score of 31', creatureRule({ rule: 'minScore', ability: 'int', score: '31' }), { score: { kind: 'range', min: 1, max: 30 } }],
    [
      'hit points at least 1000',
      creatureRule({ rule: 'minHitPoints', value: { ...blankValueForm(), fixed: '1000' } }),
      { 'amount.fixed': { kind: 'range', min: 0, max: 999 } },
    ],
    ['a widen with a flying limit from level 0', creatureRule({ rule: 'widen', widen: filter({ flyFrom: '0' }) }), { flyFrom: { kind: 'range', min: 1, max: 20 } }],
  ])('refuses %s on its field', (_label, refusedForm, issues) => {
    expect(parseEffectForm(refusedForm, known)).toStrictEqual({ ok: false, issues, refused: false });
  });

  it('gives only effects the schema takes', () => {
    const forms = [
      companion({ name: 'Hound', creatures: filter({ types: ['beast'], challenge: [{ level: '1', value: '1/4' }], maxSize: 'medium', flyFrom: '8', swimFrom: '4', noSwarms: true }) }),
      creatureRule({ rule: 'widen', widen: filter({ challenge: [{ level: '2', value: '1' }] }) }),
      creatureRule({ rule: 'proficiencyBonus', to: ['allSaves', 'abilityChecks'] }),
      creatureRule({ rule: 'minHitPoints', value: { ...blankValueForm(), kind: 'level', times: '4' } }),
      creatureRule({ rule: 'minScore', ability: 'wis', score: '30' }),
    ];
    for (const form of forms) {
      const parsed = parseEffectForm(form, known);
      expect(parsed.ok && effectSchema.safeParse(parsed.effect).success, JSON.stringify(parsed)).toBe(true);
    }
  });
});

describe('a companion effect', () => {
  it('reads back as the form it was made in', () => {
    const effect: Effect = { kind: 'companion', id: 'shadow', name: 'Shadow', role: 'summon', creatures: { slugs: ['loose-shadow'] }, state: 'd#riptide', from: 3 };
    expect(effectFormFrom(effect)).toStrictEqual({
      kind: 'companion',
      from: '3',
      id: 'shadow',
      name: 'Shadow',
      role: 'summon',
      creatures: filter({ slugs: ['loose-shadow'] }),
      state: other('d', 'riptide'),
    });
  });
});
