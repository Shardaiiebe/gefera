import { describe, expect, it } from 'vitest';
import { coreRules, refIn } from '@/levelup/testRules';
import { derive, type AutomatedCharacter, type Sheet } from '@/rules/derive';
import { materialize } from '@/rules/materialize';
import { applyRegain } from '@/rules/regain';
import { longRest } from '@/rules/rests';
import { startState } from '@/rules/states';
import { testItem, testName } from '@/rules/testLibrary';
import { newBuild, newCharacter, type BuildLevel, type Improvement } from './character';
import { choiceIdsFor, namedHolder } from './choiceIds';
import { blankEffectForm, blankValueForm, parseEffectForm, type EffectForm, type FormOf, type ReferenceForm } from './effectForm';
import type { Effect } from './effects';
import { blankHomebrewForm, parseHomebrewForm, type EditableHomebrewEntry, type HomebrewForm } from './homebrewForm';
import type { Item } from './inventory';
import { libraryOf } from './library';
import { CUSTOM_ORIGIN_RULE_ID, FEATS_RULE_ID, homebrewEntryId, libraryRefOf } from './pack';

const PACK = 'homebrew-mine';
const SCORES = { str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 8 };

type PlayKind = 'resource' | 'state' | 'action' | 'naturalWeapon' | 'bonus' | 'advantage' | 'resistance' | 'note';

// Each effect as its form saves it, the ids it gives avoiding those made before it, as the Effects group does.
function madeInForms(forms: readonly EffectForm[]): Effect[] {
  return forms.reduce<Effect[]>((made, form) => {
    const parsed = parseEffectForm(form, choiceIdsFor([made], [], 'entry'));
    if (!parsed.ok) {
      throw new Error(`The effect form did not parse: ${JSON.stringify(parsed)}`);
    }
    return [...made, parsed.effect];
  }, []);
}

function form<K extends PlayKind>(kind: K, patch: Partial<FormOf<K>>): EffectForm {
  return { ...blankEffectForm(kind), ...patch };
}

const own = (id: string): ReferenceForm => ({ of: 'own', owner: null, id });
const fixed = (value: string) => ({ ...blankValueForm(), fixed: value });

function fighterFeature(name: string, slug: string, effects: Effect[]): EditableHomebrewEntry {
  const blank = blankHomebrewForm('feature', []);
  if (blank.type !== 'feature') {
    throw new Error('A blank feature form is a feature form.');
  }
  const homebrew: HomebrewForm = { ...blank, name, ownerType: 'class', owner: 'fighter', level: '1', effects };
  const result = parseHomebrewForm(homebrew, { id: homebrewEntryId(PACK, 'feature', slug), packId: PACK, createdAt: 1, updatedAt: 1 }, null);
  if (!result.ok) {
    throw new Error(`The feature did not parse: ${JSON.stringify(result)}`);
  }
  return result.entry;
}

function made(homebrew: HomebrewForm, slug: string): EditableHomebrewEntry {
  const result = parseHomebrewForm(homebrew, { id: homebrewEntryId(PACK, homebrew.type, slug), packId: PACK, createdAt: 1, updatedAt: 1 }, null);
  if (!result.ok) {
    throw new Error(`The entry did not parse: ${JSON.stringify(result)}`);
  }
  return result.entry;
}

function fighter(entries: readonly EditableHomebrewEntry[], improvements: Partial<Record<number, Improvement>> = {}) {
  const rules = coreRules();
  const all = [...rules.entries, ...entries];
  const library = libraryOf(all, [FEATS_RULE_ID, CUSTOM_ORIGIN_RULE_ID]);
  const levels: BuildLevel[] = Array.from({ length: Math.max(1, ...Object.keys(improvements).map(Number)) }, (_, index) => ({
    characterLevel: index + 1,
    hitPoints: { kind: index === 0 ? 'max' : 'average' },
    improvement: improvements[index + 1] ?? null,
  }));
  const character: AutomatedCharacter = {
    ...newCharacter({ id: 'hero', campaignId: 'k1', name: testName('Hero'), now: 1 }),
    build: {
      ...newBuild(SCORES),
      race: { race: refIn(rules, 'race', 'human'), subrace: null, label: null },
      classes: [{ class: refIn(rules, 'class', 'fighter'), subclass: null, levels, spellsKnown: [] }],
    },
  };
  return { library, character };
}

const unarmedDamage = (sheet: Sheet) => sheet.attacks.find((attack) => attack.source.kind === 'unarmed')?.damage?.modifier;

describe('a Rage made in the forms', () => {
  const effects = madeInForms([
    form('resource', { name: 'Fury', uses: fixed('2') }),
    form('state', { name: 'Raging', lasts: '1 minute', endsOn: ['unconscious'] }),
    form('action', { type: 'bonus', costs: [{ resource: own('fury'), amount: '' }], starts: own('raging') }),
    form('bonus', { to: 'damage', weapon: 'strengthMelee', amount: fixed('2'), when: 'noHeavyArmor', state: own('raging') }),
    form('resistance', { damage: 'bludgeoning', when: 'noHeavyArmor', state: own('raging') }),
  ]);
  const fury = fighterFeature('Fury', 'fury', effects);
  const { library, character } = fighter([fury]);
  const raging = `${fury.id}#raging`;

  it('gives the books shape, ids from the names', () => {
    expect(effects).toEqual([
      { kind: 'resource', id: 'fury', name: 'Fury', max: { kind: 'fixed', value: 2 }, recovery: { on: 'longRest', amount: { kind: 'all' }, onShortRest: null } },
      { kind: 'state', id: 'raging', name: 'Raging', lasts: '1 minute', endsOn: ['unconscious'] },
      { kind: 'action', type: 'bonus', uses: '#fury', starts: '#raging' },
      { kind: 'bonus', to: 'damage', value: { kind: 'fixed', value: 2 }, when: 'noHeavyArmor', weapon: 'strengthMelee', state: '#raging' },
      { kind: 'resistance', damage: 'bludgeoning', when: 'noHeavyArmor', state: '#raging' },
    ]);
  });

  it('shows the line on the Actions tab, gives its benefits only while raging, and comes back on a long rest', () => {
    const calm = derive(character, library, []);
    const line = calm.actions.find((action) => action.name === 'Fury');
    expect(line).toMatchObject({ type: 'bonus', starts: raging, costs: [{ resource: `${fury.id}#fury`, amount: 1 }] });
    expect(calm.states.find((state) => state.id === raging)).toMatchObject({ name: 'Raging', active: false, lasts: '1 minute' });
    expect(calm.resistances).toEqual([]);

    const held = materialize(character, library, []);
    expect(held.resources.find((resource) => resource.id === `${fury.id}#fury`)).toMatchObject({ max: 2, used: 0 });
    const started = startState(
      held,
      raging,
      (line?.costs ?? []).map((cost) => ({ id: cost.resource, amount: cost.amount })),
    );
    if (!started.ok) {
      throw new Error(`The rage did not start: ${started.reason}`);
    }
    expect(started.character.resources.find((resource) => resource.id === `${fury.id}#fury`)?.used).toBe(1);

    const angry = derive({ ...character, states: started.character.states }, library, []);
    expect(angry.states.find((state) => state.id === raging)?.active).toBe(true);
    expect((unarmedDamage(angry) ?? 0) - (unarmedDamage(calm) ?? 0)).toBe(2);
    expect(angry.resistances.map((resistance) => resistance.damage)).toEqual(['bludgeoning']);

    const rested = longRest(started.character, {});
    if (!rested.ok) {
      throw new Error('The long rest was refused.');
    }
    expect(rested.character.states).toEqual([]);
    expect(rested.character.resources.find((resource) => resource.id === `${fury.id}#fury`)?.used).toBe(0);
  });
});

describe('a Second Wind made in the forms', () => {
  it('is a bonus action line spending its own use, which comes back on a short rest, with its healing as a note', () => {
    const effects = madeInForms([
      form('resource', {
        name: 'Second Breath',
        uses: fixed('1'),
        recovery: { on: 'shortRest', amountKind: 'all', amount: '', alsoShortRest: false, shortRestAmount: '' },
      }),
      form('action', { type: 'bonus', costs: [{ resource: own('second-breath'), amount: '' }] }),
      form('note', { label: 'Second Breath healing', steps: [{ level: '1', value: '1d10 + fighter level' }] }),
    ]);
    const breath = fighterFeature('Second Breath', 'second-breath', effects);
    const { library, character } = fighter([breath]);
    const sheet = derive(character, library, []);
    expect(sheet.actions.find((action) => action.name === 'Second Breath')).toMatchObject({
      type: 'bonus',
      costs: [{ resource: `${breath.id}#second-breath`, amount: 1 }],
      notes: [{ label: 'Second Breath healing', value: '1d10 + fighter level' }],
    });
    expect(materialize(character, library, []).resources.find((resource) => resource.id === `${breath.id}#second-breath`)?.recovery).toEqual({
      on: 'shortRest',
      amount: { kind: 'all' },
    });
  });
});

describe('claws made in the forms', () => {
  it('are an attack line of their own with Strength', () => {
    const [claws] = madeInForms([form('naturalWeapon', { name: 'Claws', dice: '1d6', damageType: 'slashing' })]);
    expect(claws).toEqual({ kind: 'naturalWeapon', name: 'Claws', damage: { dice: '1d6', type: 'slashing' } });
    const feature = fighterFeature('Sharp Claws', 'sharp-claws', claws === undefined ? [] : [claws]);
    const { library, character } = fighter([feature]);
    const attack = derive(character, library, []).attacks.find((line) => line.source.kind === 'natural' && line.source.name === 'Claws');
    expect(attack).toMatchObject({ toHit: 5, damage: { dice: '1d6', type: 'slashing', modifier: 3 } });
  });
});

describe('advantage on Stealth without armour made in the forms', () => {
  it('holds while no armour is worn, not in armour', () => {
    const [quiet] = madeInForms([form('advantage', { on: 'skill', skill: 'stealth', when: 'noArmor' })]);
    expect(quiet).toEqual({ kind: 'advantage', on: 'skill', skill: 'stealth', when: 'noArmor' });
    const feature = fighterFeature('Soft Step', 'soft-step', quiet === undefined ? [] : [quiet]);
    const { library, character } = fighter([feature]);
    const stealth = (items: Item[]) => derive(character, library, items).advantages.filter((marker) => marker.skill === 'stealth' && marker.kind === 'advantage');
    expect(stealth([])).toMatchObject([{ on: 'skill', source: { name: 'Soft Step' } }]);
    expect(stealth([testItem(library, 'leather-armor', 'hero', true)])).toEqual([]);
  });
});

describe('a feat line spending a class feature resource, picked in the forms', () => {
  it("spends the fighter's Second Wind, the reference the picker gives", () => {
    const rules = coreRules();
    const holder = namedHolder(rules.entries, 'second-wind', 'resource');
    expect(holder?.named).toEqual([{ id: 'second-wind', name: 'Second Wind' }]);
    const reference: ReferenceForm = { of: 'other', owner: 'second-wind', id: holder?.named[0]?.id ?? null };
    const effects = madeInForms([form('action', { type: 'bonus', name: 'Steady Breath', costs: [{ resource: reference, amount: '' }] })]);
    expect(effects).toEqual([{ kind: 'action', type: 'bonus', name: 'Steady Breath', uses: 'second-wind#second-wind' }]);
    const blank = blankHomebrewForm('feat', []);
    const feat = made({ ...blank, name: 'Steady', effects } as HomebrewForm, 'steady');
    const { library, character } = fighter([feat], { 4: { kind: 'feat', feat: libraryRefOf(feat) } });
    const secondWind = holder === null ? '' : `${holder.entry.id}#second-wind`;
    const line = derive(character, library, []).actions.find((action) => action.name === 'Steady Breath');
    expect(line).toMatchObject({ type: 'bonus', unheld: false, costs: [{ resource: secondWind, amount: 1 }] });
    expect(materialize(character, library, []).resources.some((held) => held.id === secondWind)).toBe(true);
  });
});

describe('a line that gives back uses made in the forms', () => {
  it('gives one use of its own resource back through the sheet', () => {
    const effects = madeInForms([
      form('resource', { name: 'Focus', uses: fixed('3') }),
      form('action', { type: 'bonus', name: 'Catch Breath', regain: { ...(blankEffectForm('action') as FormOf<'action'>).regain, kind: 'resource', resource: own('focus') } }),
    ]);
    expect(effects[1]).toEqual({ kind: 'action', type: 'bonus', name: 'Catch Breath', regain: { kind: 'resource', resource: '#focus' } });
    const feature = fighterFeature('Focus', 'focus', effects);
    const { library, character } = fighter([feature]);
    const focus = `${feature.id}#focus`;
    const line = derive(character, library, []).actions.find((action) => action.name === 'Catch Breath');
    expect(line?.regain).toEqual({ kind: 'resource', resource: focus, amount: 1, onInitiative: false, afterShortRest: false });

    const held = materialize(character, library, []);
    const tired = { ...held, resources: held.resources.map((resource) => (resource.id === focus ? { ...resource, used: 2 } : resource)) };
    const result = line?.regain === undefined || line.regain === null ? null : applyRegain(tired, line.costs, line.regain, null);
    expect(result?.ok === true && result.character.resources.find((resource) => resource.id === focus)?.used).toBe(1);
  });
});
