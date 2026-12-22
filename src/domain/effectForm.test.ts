import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  blankEffectForm,
  blankValueForm,
  editableChoiceGroups,
  EFFECT_CHOICE_GROUPS,
  effectFormFields,
  effectFormFrom,
  effectMoreFields,
  fieldsUnder,
  moreFilled,
  parseEffectForm,
  parseEffectList,
  SPELL_BONUS,
  type EffectForm,
  type EffectFormIssues,
  type FormOf,
} from './effectForm';
import { EFFECT_KINDS, effectListsOf, type Effect } from './effects';
import { libraryEntriesOf } from './pack';
import { effectSchema, parsePack } from './packSchema';
import { packFilePath, TEST_EXTRAS_PACK_ID } from './testPacks';

const LUCK: Effect = {
  kind: 'resource',
  id: 'luck',
  name: 'Luck',
  max: { kind: 'fixed', value: 3 },
  recovery: { on: 'longRest', amount: { kind: 'all' }, onShortRest: null },
};

function form<K extends EffectForm['kind']>(kind: K, patch: Partial<FormOf<K>>): EffectForm {
  return { ...blankEffectForm(kind), ...patch };
}

const SPELL_ROUND_TRIPS: Effect[] = [
  { kind: 'spells', ability: 'spellcasting', spells: [{ spell: 'bless', prepared: 'always' }, { spell: 'spiritual-weapon', from: 3, prepared: 'always' }] },
  {
    kind: 'spells',
    ability: 'cha',
    spells: [
      { spell: 'thaumaturgy', prepared: 'known' },
      {
        spell: 'hellish-rebuke',
        from: 3,
        prepared: 'known',
        freeCasts: { max: { kind: 'fixed', value: 1 }, recovery: { on: 'longRest', amount: { kind: 'all' }, onShortRest: null }, castLevel: 2 },
      },
      { spell: 'false-life', prepared: 'known', castLevel: 1 },
      { spell: 'misty-step', prepared: 'known', freeCasts: { max: { kind: 'proficiencyBonus' }, recovery: { on: 'shortRest', amount: { kind: 'fixed', amount: 1 } } } },
    ],
    from: 5,
  },
  { kind: 'spellList', spells: ['faerie-fire', 'sleep'] },
  { kind: 'spellList', lists: ['cleric', 'druid'] },
  { kind: 'spellList', spells: ['fireball'], lists: ['wizard'], from: 3 },
  { kind: 'bonus', to: 'cantripDamage', value: { kind: 'abilityModifier', ability: 'wis' }, from: 8 },
  { kind: 'bonus', to: 'spellDamage', spell: 'eldritch-blast', value: { kind: 'abilityModifier', ability: 'cha' } },
  { kind: 'bonus', to: 'spellDamage', school: 'evocation', value: { kind: 'abilityModifier', ability: 'int' }, when: 'noArmor' },
  { kind: 'bonus', to: 'spellHealing', value: { kind: 'fixed', value: 2 }, plusSpellLevel: true },
  { kind: 'bonus', to: 'cantripDamage', value: { kind: 'fixed', value: 1 }, state: '#raging' },
];

const ROUND_TRIPS: Effect[] = [
  { kind: 'proficiency', type: 'skill', skill: 'stealth' },
  { kind: 'proficiency', type: 'skill', skill: 'arcana', level: 'expertise', from: 6 },
  { kind: 'proficiency', type: 'save', ability: 'wis' },
  { kind: 'proficiency', type: 'armor', armor: 'medium' },
  { kind: 'proficiency', type: 'armor', armor: 'Improvised armour' },
  { kind: 'proficiency', type: 'weapon', weapon: 'simple' },
  { kind: 'proficiency', type: 'weapon', weapon: 'crossbow-hand' },
  { kind: 'proficiency', type: 'tool', tool: 'thieves-tools' },
  { kind: 'proficiency', type: 'language', language: 'elvish' },
  { kind: 'abilityBonus', ability: 'dex', bonus: 2 },
  { kind: 'abilityBonus', ability: 'str', bonus: -1, max: 22 },
  { kind: 'abilityMinimum', ability: 'con', value: 19 },
  { kind: 'speed', mode: 'walk', set: 30 },
  { kind: 'speed', mode: 'fly', set: 'walk', state: '#wings' },
  { kind: 'speed', mode: 'walk', bonus: { kind: 'fixed', value: 10 }, when: 'noHeavyArmor', state: 'rage#raging' },
  { kind: 'speed', mode: 'walk', bonus: { kind: 'perLevel', values: [0, 10, 10, 10, 10, 15, 15, 15, 15, 20, 20, 20, 20, 25, 25, 25, 25, 30, 30, 30] } },
  { kind: 'sense', sense: 'darkvision', range: 60 },
  { kind: 'sense', sense: 'darkvision', range: 60, bonus: 30, state: '#sight' },
  { kind: 'resistance', damage: 'fire' },
  { kind: 'resistance', damage: 'bludgeoning', when: 'conscious', state: '#raging' },
  { kind: 'immunity', to: 'poisoned' },
  { kind: 'immunity', to: 'fire', when: 'armor' },
  { kind: 'feature', feature: 'forge-friends' },
  { kind: 'feature', feature: 'forge-friends', from: 3 },
  { kind: 'note', label: 'Glow', perLevel: ['Sheds light.'] },
  { kind: 'note', label: 'Hood up', perLevel: ['Others have disadvantage on Perception checks to spot you.'], state: '#hood-up' },
  { kind: 'note', label: 'Rage note', perLevel: ['Loud.'], state: 'rage#raging', from: 3 },
  { kind: 'note', label: 'Destroy Undead CR', perLevel: ['1/2', '1/2', '1/2', '1', '1', '1', '2', '2', '2', '3', '3', '3', '4'] },
  { kind: 'armorClass', base: 10, add: ['dex', 'con'], shield: true, when: 'noArmor' },
  { kind: 'armorClass', base: 13, add: [], shield: false, when: 'noArmorNoShield' },
  { kind: 'criticalRange', min: 19 },
  { kind: 'criticalDice', count: { kind: 'fixed', value: 1 } },
  { kind: 'criticalDice', count: { kind: 'abilityModifier', ability: 'wis', plus: 1, min: 1 } },
  { kind: 'criticalDice', count: { kind: 'level', times: 2, divide: 3, round: 'up', min: 1 } },
  { kind: 'criticalDice', count: { kind: 'proficiencyBonus', times: 2, divide: 2 } },
  { kind: 'hitDieMinimum' },
  ...SPELL_ROUND_TRIPS,
  { kind: 'maxHealingDice', from: 17 },
  { kind: 'quietArmor', category: 'medium' },
  { kind: 'ignoresResistance', damage: 'fire', on: 'spells' },
  { kind: 'choose', id: 'languages', count: { kind: 'fixed', value: 2 }, of: { type: 'language', from: 'any' } },
  { kind: 'swap', of: 'eldritch-invocations#invocations', at: 'eachLevel', from: 4 },
  LUCK,
  { kind: 'bonus', to: 'ac', value: { kind: 'fixed', value: 1 } },
  { kind: 'state', id: 'raging', name: 'Raging', lasts: '1 minute', endsOn: ['unconscious'] },
  { kind: 'action', type: 'bonus', uses: '#rage', starts: '#raging' },
  { kind: 'action', type: 'bonus', name: 'Change look', unlessState: 'tide-riptide#riptide' },
  { kind: 'action', type: 'action', starts: '#hood-up', state: '#cloak', unlessState: '#veil' },
  { kind: 'stateChange', of: 'tide-riptide#riptide', lasts: '10 minutes' },
  { kind: 'stateChange', of: 'tide-riptide#riptide', lasts: '10 minutes', drops: ['Steer the current', 'Riptide'], from: 2 },
  { kind: 'naturalWeapon', name: 'Claws', damage: { dice: '1d6', type: 'slashing' } },
  { kind: 'advantage', on: 'skill', skill: 'stealth' },
  { kind: 'disadvantage', on: 'attack', against: 'in sunlight' },
  { kind: 'companion', id: 'familiar', name: 'Familiar', role: 'familiar', creatures: { slugs: ['owl'] } },
  { kind: 'creatureRule', on: '#familiar', rule: 'noAttacks', from: 3 },
];

describe('the effect choice groups', () => {
  it('hold every kind once, and the bonus to spells', () => {
    const kinds = EFFECT_CHOICE_GROUPS.flatMap((group) => group.kinds);
    expect([...kinds].sort()).toEqual([...EFFECT_KINDS, SPELL_BONUS].sort());
  });

  it('offer every kind, the bonus to rolls and the bonus to spells apart', () => {
    expect(editableChoiceGroups().flatMap((group) => group.kinds).sort()).toEqual([...EFFECT_KINDS, SPELL_BONUS].sort());
    expect(editableChoiceGroups().map((group) => group.group)).toEqual(['scores', 'combat', 'play', 'creatures', 'spells', 'options', 'rest']);
    expect(editableChoiceGroups().find((group) => group.group === 'play')?.kinds).toEqual(['resource', 'action', 'state', 'stateChange']);
    expect(editableChoiceGroups().find((group) => group.group === 'creatures')?.kinds).toEqual(['companion', 'creatureRule']);
    expect(blankEffectForm('bonus')).toMatchObject({ kind: 'bonus', to: 'ac' });
    expect(blankEffectForm(SPELL_BONUS)).toMatchObject({ kind: 'bonus', to: 'cantripDamage' });
    expect(editableChoiceGroups().find((group) => group.group === 'spells')?.kinds).toEqual([
      'spells',
      'spellList',
      SPELL_BONUS,
      'ignoresResistance',
      'maxHealingDice',
    ]);
  });
});

// A note's form writes its table without the values that only repeat the last, which hold for every level after.
function asNoteFormWrites(effect: Effect): Effect {
  if (effect.kind !== 'note') {
    return effect;
  }
  const perLevel = [...effect.perLevel];
  while (perLevel.length > 1 && perLevel.at(-1) === perLevel.at(-2)) {
    perLevel.pop();
  }
  return { ...effect, perLevel };
}

describe('the book effects', () => {
  it.each([
    ['srd-5.1', 300],
    [TEST_EXTRAS_PACK_ID, 100],
  ])('round trip in %s through their forms, every one and every field as it was', (id, least) => {
    const parsed = parsePack(readFileSync(packFilePath(id), 'utf8'));
    if (!parsed.ok) {
      throw new Error(`The ${id} pack is ${parsed.reason}.`);
    }
    const effects = libraryEntriesOf(parsed.pack).flatMap((entry) =>
      ('effects' in entry.entry ? effectListsOf(entry.entry) : []).flat().map((effect) => ({ effect, type: entry.type })),
    );
    expect(effects.length).toBeGreaterThan(least);
    for (const { effect, type } of effects) {
      expect(parseEffectForm(effectFormFrom(effect, type)), JSON.stringify(effect)).toStrictEqual({ ok: true, effect: asNoteFormWrites(effect) });
    }
  });
});

describe('parseEffectForm', () => {
  it.each(ROUND_TRIPS.map((effect) => [JSON.stringify(effect), effect] as const))('round trips %s', (_text, effect) => {
    expect(effectSchema.safeParse(effect).success).toBe(true);
    expect(parseEffectForm(effectFormFrom(effect))).toEqual({ ok: true, effect });
  });

  it('covers every kind with a form', () => {
    expect(new Set(ROUND_TRIPS.map((effect) => effect.kind))).toEqual(new Set(EFFECT_KINDS));
  });

  it('turns steps into the table of 20 levels for a value, the shortest table for a note', () => {
    const steps = [
      { level: '9', value: '1' },
      { level: '', value: '' },
      { level: '13', value: '2' },
    ];
    expect(parseEffectForm(form('criticalDice', { count: { ...blankValueForm(), kind: 'perLevel', steps } }))).toEqual({
      ok: true,
      effect: { kind: 'criticalDice', count: { kind: 'perLevel', values: [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2] } },
    });
    expect(
      parseEffectForm(
        form('note', {
          label: ' Sneak Attack ',
          steps: [
            { level: '3', value: '2d6' },
            { level: '1', value: '1d6' },
          ],
        }),
      ),
    ).toEqual({ ok: true, effect: { kind: 'note', label: 'Sneak Attack', perLevel: ['1d6', '1d6', '2d6'] } });
    expect(parseEffectForm(form('note', { label: 'Glow', steps: [{ level: '5', value: 'Sheds light.' }] }))).toEqual({
      ok: true,
      effect: { kind: 'note', label: 'Glow', perLevel: ['Sheds light.'] },
    });
  });

  it('takes a plus sign and leaves out what the chosen way does not use', () => {
    expect(parseEffectForm(form('abilityBonus', { ability: 'dex', bonus: '+2' }))).toEqual({ ok: true, effect: { kind: 'abilityBonus', ability: 'dex', bonus: 2 } });
    expect(parseEffectForm(form('speed', { mode: 'walk', how: 'set', set: '30', when: 'noArmor' }))).toEqual({
      ok: true,
      effect: { kind: 'speed', mode: 'walk', set: 30 },
    });
    expect(parseEffectForm(form('proficiency', { type: 'weapon', weaponKind: 'martial', weapon: 'longsword' }))).toEqual({
      ok: true,
      effect: { kind: 'proficiency', type: 'weapon', weapon: 'martial' },
    });
    expect(parseEffectForm(form('criticalDice', { count: { ...blankValueForm(), kind: 'abilityModifier', ability: 'wis', plus: '-1' } }))).toEqual({
      ok: true,
      effect: { kind: 'criticalDice', count: { kind: 'abilityModifier', ability: 'wis', plus: -1 } },
    });
  });

  it('counts a shield in a new armour class formula, and never in one that needs no shield', () => {
    expect(parseEffectForm(blankEffectForm('armorClass'))).toEqual({
      ok: true,
      effect: { kind: 'armorClass', base: 10, add: ['dex'], shield: true, when: 'noArmor' },
    });
    expect(parseEffectForm(form('armorClass', { add: ['dex', 'wis'], shield: true, when: 'noArmorNoShield' }))).toEqual({
      ok: true,
      effect: { kind: 'armorClass', base: 10, add: ['dex', 'wis'], shield: false, when: 'noArmorNoShield' },
    });
  });

  // Each row would break a refinement or range of the effect schema if it reached Save.
  it.each<[string, EffectForm, EffectFormIssues]>([
    ['an ability bonus of 0', form('abilityBonus', { bonus: '0' }), { bonus: { kind: 'notZero' } }],
    ['an ability bonus above 10', form('abilityBonus', { bonus: '11' }), { bonus: { kind: 'range', min: -10, max: 10 } }],
    ['a highest score above 30', form('abilityBonus', { bonus: '2', max: '31' }), { max: { kind: 'range', min: 1, max: 30 } }],
    ['an ability minimum of 0', form('abilityMinimum', { value: '0' }), { value: { kind: 'range', min: 1, max: 30 } }],
    ['a walking speed equal to itself', form('speed', { mode: 'walk', how: 'walk' }), { how: { kind: 'walkItself' } }],
    ['a speed without feet', form('speed', { how: 'set', set: '' }), { set: { kind: 'range', min: 0, max: 1_000 } }],
    [
      'a speed bonus by level without levels',
      form('speed', { how: 'bonus', amount: { ...blankValueForm(), kind: 'perLevel', steps: [{ level: '', value: '' }] } }),
      { 'amount.steps': { kind: 'noSteps' } },
    ],
    [
      'a level twice',
      form('speed', {
        how: 'bonus',
        amount: {
          ...blankValueForm(),
          kind: 'perLevel',
          steps: [
            { level: '3', value: '5' },
            { level: '3', value: '10' },
          ],
        },
      }),
      { 'amount.steps.1.level': { kind: 'duplicate' } },
    ],
    [
      'a proficiency bonus in thirds',
      form('criticalDice', { count: { ...blankValueForm(), kind: 'proficiencyBonus', divide: 3 } }),
      { 'amount.divide': { kind: 'range', min: 1, max: 2 } },
    ],
    ['a value above 999', form('criticalDice', { count: { ...blankValueForm(), fixed: '1000' } }), { 'amount.fixed': { kind: 'range', min: 0, max: 999 } }],
    [
      'a modifier plus above 20',
      form('criticalDice', { count: { ...blankValueForm(), kind: 'abilityModifier', plus: '21' } }),
      { 'amount.plus': { kind: 'range', min: -10, max: 20 } },
    ],
    [
      'level times 0',
      form('criticalDice', { count: { ...blankValueForm(), kind: 'level', times: '0' } }),
      { 'amount.times': { kind: 'range', min: 1, max: 20 } },
    ],
    ['a sense of 0 feet', form('sense', { range: '0' }), { range: { kind: 'range', min: 1, max: 1_000 } }],
    ['a sense bonus of 0 feet', form('sense', { range: '60', bonus: '0' }), { senseBonus: { kind: 'range', min: 1, max: 1_000 } }],
    ['a resistance without a type', form('resistance', { damage: '  ' }), { damage: { kind: 'noText' } }],
    ['an immunity too long', form('immunity', { to: 'x'.repeat(101) }), { to: { kind: 'tooLong', max: 100 } }],
    ['a feature not picked', form('feature', {}), { feature: { kind: 'notPicked' } }],
    ['a tool not picked', form('proficiency', { type: 'tool' }), { tool: { kind: 'notPicked' } }],
    ['a language not picked', form('proficiency', { type: 'language' }), { language: { kind: 'notPicked' } }],
    ['a weapon not picked', form('proficiency', { type: 'weapon', weaponKind: 'item' }), { weapon: { kind: 'notPicked' } }],
    ['a note without a label or text', form('note', {}), { label: { kind: 'noText' }, 'steps.0.value': { kind: 'noText' } }],
    ['a note text too long', form('note', { label: 'Glow', steps: [{ level: '1', value: 'x'.repeat(201) }] }), { 'steps.0.value': { kind: 'tooLong', max: 200 } }],
    ['a note level above 20', form('note', { label: 'Glow', steps: [{ level: '21', value: 'Bright' }] }), { 'steps.0.level': { kind: 'range', min: 1, max: 20 } }],
    ['an armour class base above 30', form('armorClass', { base: '31' }), { base: { kind: 'range', min: 0, max: 30 } }],
    ['a critical range of 20', form('criticalRange', { min: '20' }), { min: { kind: 'range', min: 2, max: 19 } }],
    ['a critical range of 1', form('criticalRange', { min: '1' }), { min: { kind: 'range', min: 2, max: 19 } }],
    ['from level 21', form('hitDieMinimum', { from: '21' }), { from: { kind: 'range', min: 1, max: 20 } }],
  ])('refuses %s on its field', (_label, refusedForm, issues) => {
    expect(parseEffectForm(refusedForm)).toEqual({ ok: false, issues, refused: false });
  });

  it('refuses what passes every field but not the schema, with no field to show it on', () => {
    expect(parseEffectForm(form('resistance', { damage: 'fire', state: { of: 'own', owner: null, id: 'Not an id' } }))).toEqual({
      ok: false,
      issues: {},
      refused: true,
    });
  });

  it('gives only effects the schema takes', () => {
    for (const kind of EFFECT_KINDS) {
      const parsed = parseEffectForm(blankEffectForm(kind));
      expect(parsed.ok ? effectSchema.safeParse(parsed.effect).success : true).toBe(true);
    }
  });
});

describe('the effect form fields', () => {
  it('find the issues under a part of the form, to clear when that part changes shape', () => {
    const issues: EffectFormIssues = {
      how: { kind: 'walkItself' },
      amount: { kind: 'noSteps' },
      'amount.steps': { kind: 'noSteps' },
      'amount.steps.0.level': { kind: 'duplicate' },
      from: { kind: 'range', min: 1, max: 20 },
    };
    expect(fieldsUnder(issues, 'amount')).toEqual(['amount', 'amount.steps', 'amount.steps.0.level']);
    expect(fieldsUnder(issues, 'amount.steps')).toEqual(['amount.steps', 'amount.steps.0.level']);
  });

  it('list the fields in the order shown, the rare ones last', () => {
    expect(effectFormFields(form('abilityBonus', {}))).toEqual(['bonus', 'max', 'from']);
    expect(effectFormFields(form('note', { steps: [{ level: '1', value: '' }] }))).toEqual([
      'label',
      'steps',
      'steps.0.level',
      'steps.0.value',
      'state.entry',
      'state',
      'from',
    ]);
    expect(effectFormFields(form('stateChange', {}))).toEqual(['target.entry', 'target', 'lasts', 'from']);
    expect(effectMoreFields(form('action', {})).slice(0, 3)).toEqual(['unlessState.entry', 'unlessState', 'regain']);
  });

  it('open More at first only when a rare field holds a value', () => {
    expect(moreFilled(blankEffectForm('sense'))).toBe(false);
    expect(moreFilled(effectFormFrom({ kind: 'sense', sense: 'darkvision', range: 60, bonus: 30 }))).toBe(true);
    expect(moreFilled(effectFormFrom({ kind: 'hitDieMinimum', from: 4 }))).toBe(true);
    expect(moreFilled(effectFormFrom({ kind: 'action', type: 'bonus' }))).toBe(false);
    expect(moreFilled(effectFormFrom({ kind: 'action', type: 'bonus', unlessState: '#hood-up' }))).toBe(true);
    expect(moreFilled(effectFormFrom({ kind: 'stateChange', of: 'tide#riptide', lasts: '10 minutes', drops: ['Steer the current'] }))).toBe(false);
  });
});

describe('parseEffectList', () => {
  const darkvision: Effect = { kind: 'sense', sense: 'darkvision', range: 60 };

  it('takes up to 30 effects', () => {
    expect(parseEffectList(Array.from({ length: 30 }, () => darkvision), 'race').ok).toBe(true);
    expect(parseEffectList(Array.from({ length: 31 }, () => darkvision), 'race')).toEqual({ ok: false, issue: { kind: 'tooMany', max: 30 } });
  });

  it('refuses two resources, states or choices with one id', () => {
    expect(parseEffectList([LUCK, LUCK], 'feat')).toEqual({ ok: false, issue: { kind: 'effectIds' } });
    expect(parseEffectList([LUCK, { ...LUCK, id: 'other' }], 'feat').ok).toBe(true);
  });

  it('refuses a companion sharing an id with a state or another companion', () => {
    const state: Effect = { kind: 'state', id: 'hound', name: 'Hound' };
    const hound: Effect = { kind: 'companion', id: 'hound', name: 'Hound', role: 'companion', creatures: { types: ['beast'] } };
    expect(parseEffectList([state, hound], 'feature')).toEqual({ ok: false, issue: { kind: 'effectIds' } });
    expect(parseEffectList([hound, { ...hound }], 'feature')).toEqual({ ok: false, issue: { kind: 'effectIds' } });
    expect(parseEffectList([hound, { ...hound, id: 'other' }], 'feature').ok).toBe(true);
  });

  it('refuses a shared resource on a magic item only', () => {
    const shared: Effect = { ...LUCK, sharedAs: 'luck' };
    expect(parseEffectList([shared], 'magic-item')).toEqual({ ok: false, issue: { kind: 'sharedResource' } });
    expect(parseEffectList([shared], 'item').ok).toBe(true);
  });
});
