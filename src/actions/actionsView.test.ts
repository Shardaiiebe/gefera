import { describe, expect, it } from 'vitest';
import { undoAfter, undoChange } from '@/characters/undo';
import { applyChange } from '@/domain/applyChange';
import { newBuild, newCharacter, type Character } from '@/domain/character';
import type { WeaponData } from '@/domain/effects';
import { playStateOf, type Resource } from '@/domain/play';
import { i18n } from '@/i18n/i18n';
import { rollMarkers, type DerivedAdvantage } from '@/rules/advantages';
import { attacks } from '@/rules/attacks';
import type { SourcedCreatureRule } from '@/rules/companionSheet';
import type { ActionLine, Sheet } from '@/rules/derive';
import type { LineRegain, SlotsRegain } from '@/rules/regain';
import { materializeWithSheet } from '@/rules/materialize';
import { spendResource } from '@/rules/resources';
import { libraryOf } from '@/domain/library';
import { libraryEntriesOf } from '@/domain/pack';
import { spendCosts } from '@/rules/resources';
import { applyForm } from '@/rules/form';
import type { SpellLine } from '@/rules/spellLine';
import { endState, startState } from '@/rules/states';
import { ref, TEST_FEATS_RULE_ID, testLibrary, testName, testRulesPack, veylan, veylanItems } from '@/rules/testLibrary';
import { testCreature } from '@/domain/testPacks';
import {
  actionGroups,
  actionItems,
  attackDetails,
  attackOf,
  attackRequest,
  companionsWaitText,
  formAttackRequest,
  freeParts,
  healText,
  leftCounts,
  lineRefusalText,
  noBringUpText,
  noFormText,
  noFreeText,
  noSlotText,
  printActionGroups,
  shownGroups,
  tabActionGroups,
  usable,
} from './actionsView';
import { damageText } from './damageText';

const t = i18n.t;
const library = testLibrary();
const items = veylanItems(library);
const { character, sheet: derived } = materializeWithSheet(veylan(), library, items);
if (derived === null) {
  throw new Error('Veylan is filled in from the rules.');
}
const sheet: Sheet = derived;

const rowsOf = (kind: string) => actionGroups(sheet, character.resources, t).find((group) => group.kind === kind)?.rows ?? [];

const detailsText = (details: readonly string[]) => (details.length === 0 ? null : details.join(t('automation.separator')));

describe('actionGroups', () => {
  it("lists Veylan's four weapons, the thrown dagger and the unarmed strike, then his spellcasting, then his actions", () => {
    expect(rowsOf('action').map(({ name, details }) => [name, detailsText(details)])).toEqual([
      ['Rapier', '+5 to hit · 1d8 + 3 piercing'],
      ['Shortsword', '+5 to hit · 1d6 + 3 piercing'],
      ['Crossbow, light', '+5 to hit · 1d8 + 3 piercing · 80/320 ft'],
      ['Dagger', '+5 to hit · 1d4 + 3 piercing'],
      ['Dagger, thrown', '+5 to hit · 1d4 + 3 piercing · 20/60 ft'],
      ['Unarmed strike', '+1 to hit · 0 bludgeoning'],
      ['Cleric spells', '+5 to hit · Save DC 13'],
      ['High Elf spells', '+2 to hit · Save DC 10'],
      ['Gift of the Deep spells', '+5 to hit · Save DC 13'],
      ['Channel Divinity: Turn Undead', null],
      ['Salt Ward', null],
      ['Channel Divinity: Riptide', null],
      ['Web', 'Gift of the Deep'],
      ['Guiding Bolt', 'Gift of the Deep'],
    ]);
    expect(rowsOf('bonus').map((row) => row.name)).toEqual(['Steer the current']);
    expect(rowsOf('reaction')).toEqual([]);
    expect(rowsOf('other')).toEqual([]);
  });

  it('gives each attack line its attack to roll, and no other line one', () => {
    const rows = rowsOf('action');
    expect(rows.flatMap((row) => (row.attack === undefined ? [] : [row.attack]))).toEqual(sheet.attacks);
    expect(rows.filter((row) => row.attack !== undefined).map((row) => row.key)).toEqual(sheet.attacks.map((_, index) => `attack:${String(index)}`));
  });

  it('notes a weapon the character is not proficient with, never a natural weapon or the unarmed strike', () => {
    const weapon = (overrides: Partial<WeaponData>): WeaponData => ({
      class: 'martial',
      range: 'melee',
      damage: { dice: '1d8', type: 'slashing' },
      versatile: null,
      properties: [],
      reach: null,
      bonus: 0,
      base: null,
      ...overrides,
    });
    const lines = attacks({
      weapons: [
        { name: 'Longsword', slug: 'longsword', weapon: weapon({}) },
        { name: 'Club', slug: 'club', weapon: weapon({ class: 'simple', damage: { dice: '1d4', type: 'bludgeoning' } }) },
        {
          name: 'Bite',
          slug: null,
          weapon: weapon({ damage: { dice: '1d10', type: 'piercing' } }),
          natural: { from: 'Feral Shift', abilities: ['str'], proficient: true, reach: null, magical: false, unarmed: false },
        },
      ],
      abilityModifiers: { str: 2, dex: 0, con: 0, int: 0, wis: 0, cha: 0 },
      proficiencyBonus: 2,
      weaponProficiencies: ['Simple weapons'],
      bonuses: [],
      notes: [],
    });
    const rows = actionGroups({ ...sheet, attacks: lines, advantages: [] }, character.resources, t).find((group) => group.kind === 'action')?.rows ?? [];
    expect(rows.slice(0, 4).map(({ name, details }) => [name, detailsText(details)])).toEqual([
      ['Longsword', '+2 to hit · 1d8 + 2 slashing · Not proficient'],
      ['Club', '+4 to hit · 1d4 + 2 bludgeoning'],
      ['Bite', '+4 to hit · 1d10 + 2 piercing · From Feral Shift'],
      ['Unarmed strike', '+4 to hit · 3 bludgeoning'],
    ]);
  });

  it('puts Channel Divinity next to the actions it powers', () => {
    const uses = rowsOf('action').flatMap((row) => row.costs.map((cost) => [row.name, cost.resource.name, cost.amount]));
    expect(uses).toEqual([
      ['Channel Divinity: Turn Undead', 'Channel Divinity', 1],
      ['Channel Divinity: Riptide', 'Channel Divinity', 1],
      ['Web', 'Web', 1],
      ['Guiding Bolt', 'Guiding Bolt', 1],
    ]);
  });

  it('spends Channel Divinity on Turn Undead as a play change that Undo takes back', () => {
    const turnUndead = rowsOf('action').find((row) => row.name === 'Channel Divinity: Turn Undead');
    const use = turnUndead?.costs[0];
    if (use === undefined) {
      throw new Error('Turn Undead uses Channel Divinity.');
    }
    const spent = spendResource(character, use.resource.id, use.amount);
    if (!spent.ok) {
      throw new Error('Channel Divinity has a use left.');
    }
    const change = { field: 'play', value: playStateOf(spent.character) } as const;
    const undo = undoAfter(character, change, { kind: 'resource', name: use.resource.name });
    const after = applyChange(character, change);

    expect(after.resources.find((resource) => resource.name === 'Channel Divinity')?.used).toBe(1);
    expect(undo === null ? null : t('undo.resource', { name: undo.action.kind === 'resource' ? undo.action.name : '' })).toBe('Undo Channel Divinity');
    expect(undo === null ? after : applyChange(after, undoChange(undo))).toEqual(character);
  });

  it('closes the Other group with the attacks per action when there is more than one, and shows unlimited uses', () => {
    const [first] = sheet.actions;
    if (first === undefined) {
      throw new Error('Veylan has actions.');
    }
    const extra: Sheet = { ...sheet, attacksPerAction: 2, actions: [{ ...first, type: 'free', costs: [], unlimited: true }] };
    expect(actionGroups(extra, character.resources, t).find((group) => group.kind === 'other')?.rows.map(({ name, unlimited }) => [name, unlimited])).toEqual([
      ['Channel Divinity: Turn Undead', true],
      ['Attacks per action: 2', false],
    ]);
  });

  it('takes Use from a line with a cost while its own when fails and says why, and keeps it while the when holds', () => {
    const turnUndead = (needs: Sheet['actions'][number]['needs']) => {
      const withNeeds: Sheet = { ...sheet, actions: sheet.actions.map((line) => (line.name === 'Channel Divinity: Turn Undead' ? { ...line, needs } : line)) };
      return actionGroups(withNeeds, character.resources, t)
        .flatMap((group) => group.rows)
        .find((row) => row.name === 'Channel Divinity: Turn Undead');
    };
    const failing = turnUndead('noHeavyArmor');
    const passing = turnUndead(null);
    if (failing === undefined || passing === undefined) {
      throw new Error('Turn Undead is an action.');
    }
    expect(failing.costs.map((cost) => cost.resource.name)).toEqual(['Channel Divinity']);
    expect([failing.blocked, failing.details, usable(failing)]).toEqual([{ kind: 'needs', when: 'noHeavyArmor' }, ['Needs no heavy armour'], false]);
    expect([passing.blocked, passing.details, usable(passing)]).toEqual([null, [], true]);
  });

  it('offers no Roll on an attack while the line is blocked', () => {
    const [rapier] = rowsOf('action');
    if (rapier?.attack === undefined) {
      throw new Error('The rapier is an attack.');
    }
    expect(attackOf(rapier)).toEqual(rapier.attack);
    expect(attackOf({ ...rapier, blocked: { kind: 'offIn', state: 'Riptide' } })).toBeNull();
    expect(attackOf({ ...rapier, blocked: { kind: 'needs', when: 'noHeavyArmor' } })).toBeNull();
  });
});

describe('an action that starts a state', () => {
  const rageId = ref('feature', 'rage').entryId;
  const raging = `${rageId}#raging`;
  const brom: Character = {
    ...newCharacter({ id: 'brom', campaignId: 'k1', name: testName('Brom'), now: 1 }),
    build: {
      ...newBuild({ str: 16, dex: 14, con: 14, int: 10, wis: 10, cha: 8 }),
      classes: [{ class: ref('class', 'brawler'), subclass: null, levels: [{ characterLevel: 1, hitPoints: { kind: 'max' }, improvement: null }], spellsKnown: [] }],
    },
  };
  const materialized = materializeWithSheet(brom, library, []);
  if (materialized.sheet === null) {
    throw new Error('Brom is filled in from the rules.');
  }
  const calm = materialized.character;
  const calmSheet = materialized.sheet;
  const rageRow = (sheet: Sheet, character: Character) =>
    actionGroups(sheet, character.resources, t)
      .find((group) => group.kind === 'bonus')
      ?.rows.find((row) => row.name === 'Rage');

  it('names the state it starts and whether the character is in it', () => {
    expect(rageRow(calmSheet, calm)?.starts).toEqual({ id: raging, name: 'Raging', active: false, pick: null, lasts: null, form: null, formName: null });
    const active = materializeWithSheet({ ...calm, states: [raging] }, library, []);
    expect(active.sheet === null ? null : rageRow(active.sheet, active.character)?.starts).toEqual({ id: raging, name: 'Raging', active: true, pick: null, lasts: null, form: null, formName: null });
  });

  it('has Use only when its costs are held or it declares none, and End whenever the state is active', () => {
    const row = rageRow(calmSheet, calm);
    if (row === undefined || row.starts === null) {
      throw new Error('Rage starts a state.');
    }
    expect(usable(row)).toBe(true);
    const unheld = rageRow(calmSheet, { ...calm, resources: [] });
    expect(unheld).toMatchObject({ costs: [], unheld: true });
    expect(unheld === undefined ? null : usable(unheld)).toBe(false);
    const none = { slot: null, bringsUp: null };
    expect(usable({ costs: [], unheld: true, starts: { ...row.starts, active: true }, blocked: null, regain: null, ...none })).toBe(true);
    expect(usable({ costs: [], unheld: false, starts: row.starts, blocked: null, regain: null, ...none })).toBe(true);
    expect(usable({ costs: [], unheld: false, starts: null, blocked: null, regain: null, ...none })).toBe(false);
  });

  it('spends the use and starts the state as one play change that Undo takes back, and End is one too', () => {
    const row = rageRow(calmSheet, calm);
    if (row === undefined || row.starts === null) {
      throw new Error('Rage starts a state.');
    }
    const started = startState(calm, row.starts.id, row.costs.map(({ resource, amount }) => ({ id: resource.id, amount })));
    if (!started.ok) {
      throw new Error('A rage is left.');
    }
    const change = { field: 'play', value: playStateOf(started.character) } as const;
    const undo = undoAfter(calm, change, { kind: 'resource', name: 'Rage' });
    const after = applyChange(calm, change);
    expect(after.states).toEqual([raging]);
    expect(after.resources.find((resource) => resource.name === 'Rage')?.used).toBe(1);
    expect(undo === null ? after : applyChange(after, undoChange(undo))).toEqual(calm);

    const ended = { field: 'play', value: playStateOf(endState(after, raging, [])) } as const;
    const undoEnd = undoAfter(after, ended, { kind: 'endState', name: 'Raging' });
    const calmAgain = applyChange(after, ended);
    expect(calmAgain.states).toEqual([]);
    expect(calmAgain.resources.find((resource) => resource.name === 'Rage')?.used).toBe(1);
    expect(undoEnd === null ? null : t('undo.endState', { name: undoEnd.action.kind === 'endState' ? undoEnd.action.name : '' })).toBe('Undo ending Raging');
    expect(undoEnd === null ? calmAgain : applyChange(calmAgain, undoChange(undoEnd))).toEqual(after);
  });
});

describe('an action that spends two resources', () => {
  const turnUndeadId = ref('feature', 'turn-undead').entryId;
  const pack = testRulesPack();
  pack.entries.features = pack.entries.features.map((feature) =>
    feature.id === turnUndeadId
      ? {
          ...feature,
          effects: [
            { kind: 'resource', id: 'turning', name: 'Turning', max: { kind: 'fixed', value: 1 }, recovery: { on: 'longRest', amount: { kind: 'all' }, onShortRest: null } },
            { kind: 'action', type: 'action', costs: [{ resource: '#turning' }, { resource: 'channel-divinity#channel-divinity' }] },
          ],
        }
      : feature,
  );
  const twoCosts = libraryOf(libraryEntriesOf(pack), [TEST_FEATS_RULE_ID]);
  const result = materializeWithSheet(veylan(), twoCosts, veylanItems(twoCosts));
  if (result.sheet === null) {
    throw new Error('Veylan is filled in from the rules.');
  }
  const row = actionGroups(result.sheet, result.character.resources, t)
    .flatMap((group) => group.rows)
    .find((each) => each.name === 'Channel Divinity: Turn Undead');
  if (row === undefined) {
    throw new Error('Turn Undead is an action.');
  }
  const costs = row.costs.map(({ resource, amount }) => ({ id: resource.id, amount }));

  it('names how many of each are left', () => {
    expect(row.costs.map(({ resource, amount }) => [resource.name, amount])).toEqual([
      ['Turning', 1],
      ['Channel Divinity', 1],
    ]);
    expect(leftCounts(row).map(({ name, left, max }) => [name, left, max])).toEqual([
      ['Turning', 1, 1],
      ['Channel Divinity', 1, 1],
    ]);
    expect(leftCounts({ costs: row.costs.slice(1), regain: null }).map(({ name, left, max }) => [name, left, max])).toEqual([[null, 1, 1]]);
  });

  it('spends both as one play change that Undo takes back, and refuses when one is spent', () => {
    const spent = spendCosts(result.character, costs);
    if (!spent.ok) {
      throw new Error('Both have a use left.');
    }
    expect(spent.character.resources.filter((resource) => resource.used > 0).map((resource) => resource.name)).toEqual(['Channel Divinity', 'Turning']);
    const change = { field: 'play', value: playStateOf(spent.character) } as const;
    const undo = undoAfter(result.character, change, { kind: 'resource', name: row.name });
    const after = applyChange(result.character, change);
    expect(undo === null ? after : applyChange(after, undoChange(undo))).toEqual(result.character);
    expect(spendCosts(spent.character, costs)).toEqual({ ok: false, reason: 'notEnough' });
  });
});

describe('a line that gives back', () => {
  const [first] = sheet.actions;
  if (first === undefined) {
    throw new Error('Veylan has actions.');
  }
  const resource = (id: string, name: string, max: number, used: number): Resource => ({
    id,
    name,
    max,
    used,
    pool: false,
    recovery: { on: 'longRest', amount: { kind: 'all' }, onShortRest: null },
    source: null,
  });
  const slots = (fields: Partial<SlotsRegain>): SlotsRegain => ({
    kind: 'slots',
    of: 'spell',
    all: false,
    count: null,
    levels: null,
    maxLevel: 9,
    rolled: null,
    price: null,
    optional: false,
    afterShortRest: false,
    ...fields,
  });
  const line = (name: string, regain: LineRegain, costs: ActionLine['costs'] = [], unheld = false): ActionLine => ({
    ...first,
    type: 'free',
    name,
    costs,
    unlimited: false,
    unheld,
    starts: null,
    bringsUp: null,
    slot: null,
    heal: null,
    needs: null,
    offIn: null,
    notes: [],
    castingAbility: null,
    spellLine: null,
    regain,
  });
  const resources = [
    resource('arcane', 'Arcane Recovery', 1, 0),
    resource('embers', 'Hearth embers', 3, 1),
    resource('points', 'Sorcery points', 5, 2),
    resource('dice', 'Focus dice', 6, 2),
  ];
  const lines = [
    line('Arcane Recovery', slots({ levels: 3, maxLevel: 5, afterShortRest: true }), [{ resource: 'arcane', amount: 1 }]),
    line('Hearth Prayer', slots({ count: 1, maxLevel: 1 }), [{ resource: 'embers', amount: 1 }]),
    line('Eldritch Master', slots({ of: 'pact', all: true })),
    line('Creating Spell Slots', slots({ count: 1, maxLevel: 5, price: { resource: 'points', perLevel: [2, 3, 5, 6, 7] } })),
    line('Converting Spell Slots', { kind: 'fromSlot', of: 'spell', resource: 'points', perLevel: null, afterShortRest: false }),
    line('Steady Breath', { kind: 'resource', resource: 'dice', amount: 2, afterShortRest: false, onInitiative: false }),
    line('Spark Gamble', slots({ count: 1, maxLevel: 4, rolled: 4, optional: true })),
    line('Unheld Recovery', { kind: 'resource', resource: 'ki', amount: 1, afterShortRest: false, onInitiative: false }, [], true),
    line('Initiative Recovery', { kind: 'resource', resource: 'dice', amount: 4, afterShortRest: false, onInitiative: true }),
  ];
  const rows = actionGroups({ ...sheet, actions: lines }, resources, t).find((group) => group.kind === 'other')?.rows ?? [];

  it('words what each line gives back as parts of its details, and after a short rest or on initiative when it is used then', () => {
    expect(rows.map(({ name, details }) => [name, details])).toEqual([
      ['Arcane Recovery', ['Up to 3 slot levels', 'Level 5 at most', 'After a short rest']],
      ['Hearth Prayer', ['1 spell slot', 'Level 1 at most']],
      ['Eldritch Master', ['All pact slots']],
      ['Creating Spell Slots', ['1 spell slot', 'Level 5 at most', 'Sorcery points 2 to 7']],
      ['Converting Spell Slots', ['Spell slot to Sorcery points']],
      ['Steady Breath', ['Focus dice +2']],
      ['Spark Gamble', ['1 spell slot', 'Level up to a d4 roll', 'Or nothing back']],
      ['Unheld Recovery', ['Ki +1']],
      ['Initiative Recovery', ['Focus dice +4', 'When you roll initiative with none left']],
    ]);
  });

  it('has Use without a cost, but none for a line used after a short rest or on initiative or one whose resource is not held', () => {
    expect(rows.map((row) => [row.name, usable(row)])).toEqual([
      ['Arcane Recovery', false],
      ['Hearth Prayer', true],
      ['Eldritch Master', true],
      ['Creating Spell Slots', true],
      ['Converting Spell Slots', true],
      ['Steady Breath', true],
      ['Spark Gamble', true],
      ['Unheld Recovery', false],
      ['Initiative Recovery', false],
    ]);
  });

  it('shows what its cost has left, or else what the resource it gives back or pays with has left', () => {
    expect(rows.map((row) => [row.name, leftCounts(row).map(({ left, max }) => `${String(left)} of ${String(max)} left`)])).toEqual([
      ['Arcane Recovery', ['1 of 1 left']],
      ['Hearth Prayer', ['2 of 3 left']],
      ['Eldritch Master', []],
      ['Creating Spell Slots', ['3 of 5 left']],
      ['Converting Spell Slots', ['3 of 5 left']],
      ['Steady Breath', ['4 of 6 left']],
      ['Spark Gamble', []],
      ['Unheld Recovery', []],
      ['Initiative Recovery', ['4 of 6 left']],
    ]);
  });

  it('keeps the line and its resource for Use', () => {
    const creating = rows.find((row) => row.name === 'Creating Spell Slots');
    expect(creating?.regain?.resource?.name).toBe('Sorcery points');
    expect(creating?.regain?.line.kind).toBe('slots');
    expect(rows.find((row) => row.name === 'Eldritch Master')?.regain?.resource).toBeNull();
  });
});

describe('a line that spends a slot or brings a companion up', () => {
  const [first] = sheet.actions;
  if (first === undefined) {
    throw new Error('Veylan has actions.');
  }
  const line = (name: string, fields: Partial<ActionLine>): ActionLine => ({
    ...first,
    type: 'action',
    name,
    costs: [],
    unlimited: false,
    unheld: false,
    starts: null,
    bringsUp: null,
    slot: null,
    heal: null,
    regain: null,
    needs: null,
    offIn: null,
    notes: [],
    castingAbility: null,
    spellLine: null,
    ...fields,
  });
  const companion = { key: 'test-extras:feature:houndwarden-trail-hound#hound', reference: '#hound' };
  const lines = [
    line('Revive beast', { slot: 1, bringsUp: companion }),
    line('Call', { bringsUp: companion }),
    line('Burn', { slot: 3 }),
    line('Unheld call', { bringsUp: companion, unheld: true }),
    line('Needs armour', { slot: 1, needs: 'armor' }),
  ];
  const rows = actionGroups({ ...sheet, actions: lines }, character.resources, t).find((group) => group.kind === 'action')?.rows ?? [];
  const rowOf = (name: string) => {
    const row = rows.find((each) => each.name === name);
    if (row === undefined) {
      throw new Error(`No row ${name}.`);
    }
    return row;
  };

  it('keeps the slot and the grant key, and shows the slot as a part of its details', () => {
    expect(rowOf('Revive beast')).toMatchObject({ slot: 1, bringsUp: companion, details: ['Level 1 slot or higher'] });
    expect(rowOf('Call')).toMatchObject({ slot: null, bringsUp: companion, details: [] });
    expect(rowOf('Burn').details).toEqual(['Level 3 slot or higher']);
  });

  it('has Use without another cost, unless a cost is not held or the line is blocked', () => {
    expect(['Revive beast', 'Call', 'Burn', 'Unheld call', 'Needs armour'].map((name) => usable(rowOf(name)))).toEqual([true, true, true, false, false]);
  });

  it('says why it is off without a slot of its level or higher, pact slots included', () => {
    const slotted = (spellSlots: Character['spellSlots'], pactSlots: Character['pactSlots']): Character => ({ ...character, spellSlots, pactSlots });
    const empty = character.spellSlots.map((slot) => ({ ...slot, max: 0, used: 0 }));
    const firstOnly = empty.map((slot, index) => (index === 0 ? { max: 2, used: 0 } : slot));
    const noPact = { count: 0, level: 0, used: 0 };
    expect(noSlotText(rowOf('Call'), slotted(empty, noPact), t)).toBeNull();
    expect(noSlotText(rowOf('Revive beast'), slotted(firstOnly, noPact), t)).toBeNull();
    expect(noSlotText(rowOf('Revive beast'), slotted(empty, { count: 1, level: 1, used: 0 }), t)).toBeNull();
    expect(noSlotText(rowOf('Revive beast'), slotted(empty, { count: 1, level: 1, used: 1 }), t)).toBe('No spell slot left.');
    expect(noSlotText(rowOf('Burn'), slotted(firstOnly, { count: 2, level: 2, used: 0 }), t)).toBe('No slot of level 3 or higher left.');
  });

  it('says why it is off without the grant of the companion it brings up', () => {
    expect(noBringUpText(null, t)).toBeNull();
    expect(noBringUpText({ kind: 'needsSpell', name: 'Find Familiar' }, t)).toBe('Needs the spell Find Familiar.');
    expect(noBringUpText({ kind: 'nothing' }, t)).toBe('Nothing to bring up.');
  });

  it('says why it is off while the companions load or after they failed to load', () => {
    expect(companionsWaitText(rowOf('Revive beast'), 'ready', t)).toBeNull();
    expect(companionsWaitText(rowOf('Revive beast'), 'loading', t)).toBe('Wait until the companions have loaded.');
    expect(companionsWaitText(rowOf('Call'), 'failed', t)).toBe('The companions could not be loaded.');
    expect(companionsWaitText({ bringsUp: null }, 'loading', t)).toBeNull();
  });

  it('words what stops a Use', () => {
    expect((['notEnough', 'invalidAmount', 'noSlotLeft'] as const).map((reason) => lineRefusalText(reason, t))).toEqual([
      'Not that many left.',
      'Enter a whole number.',
      'No slot of that level is left.',
    ]);
  });
});

describe('damageText', () => {
  it('writes the dice, the two-handed dice and the modifier with its sign', () => {
    expect(damageText({ dice: '1d8', versatile: { dice: '1d10', modifier: 3 }, modifier: 3, type: 'slashing' }, t)).toBe('1d8 (1d10) + 3 slashing');
    expect(damageText({ dice: '1d8', versatile: { dice: '1d10', modifier: 3 }, modifier: 5, type: 'slashing' }, t)).toBe(
      '1d8 + 5 (1d10 + 3) slashing',
    );
    expect(damageText({ dice: '1d8', versatile: { dice: '1d10', modifier: 0 }, modifier: 2, type: 'slashing' }, t)).toBe(
      '1d8 + 2 (1d10) slashing',
    );
    expect(damageText({ dice: '1d6', versatile: null, modifier: -1, type: 'bludgeoning' }, t)).toBe('1d6 - 1 bludgeoning');
    expect(damageText({ dice: '1d4', versatile: null, modifier: 0, type: 'piercing' }, t)).toBe('1d4 piercing');
    expect(damageText({ dice: null, versatile: null, modifier: 2, type: 'bludgeoning' }, t)).toBe('2 bludgeoning');
  });
});

describe('healText', () => {
  it("grows Heal's dice with the spent slot and adds Second Wind's flat healing", () => {
    expect(healText({ dice: '1d8', flat: 0, perSlotLevel: true }, 3, t)).toBe('Hit points regained: 3d8');
    expect(healText({ dice: '1d10', flat: 5, perSlotLevel: false }, null, t)).toBe('Hit points regained: 1d10 + 5');
  });
});

describe('attackRequest', () => {
  const requestOf = (name: string) => {
    const row = rowsOf('action').find((candidate) => candidate.name === name);
    const attack = row === undefined ? null : attackOf(row);
    if (row === undefined || attack === null) {
      throw new Error(`No attack line ${name}.`);
    }
    return attackRequest(attack, row.name, sheet, t);
  };

  it("titles the line's attack, a thrown one by its weapon, with the sheet's critical range and the attack's markers", () => {
    expect(requestOf('Rapier')).toMatchObject({ name: 'Rapier', title: 'Rapier attack +5', criticalRange: sheet.criticalRange, plan: { toHit: 5 } });
    const thrown = requestOf('Dagger, thrown');
    expect(thrown).toMatchObject({ name: 'Dagger, thrown', title: 'Dagger attack, thrown +5' });
    expect(thrown.target).toMatchObject({ on: 'attack', weapon: { scopes: ['ranged'] } });
    expect(requestOf('Unarmed strike').title).toBe('Unarmed strike attack +1');
  });
});

describe('noFormText', () => {
  const wolf = testCreature('x');
  const bats = testCreature('x', 'swarm-of-bats', { name: 'Swarm of Bats', swarm: 'tiny', speed: { walk: 0, fly: 30 } });
  const entries = [wolf, bats].map((entry) => ({ id: entry.id, packId: 'x', type: 'creature' as const, entry }));
  const starting = (creatures: { types?: ['beast']; slugs?: string[]; swarms?: false }) => ({
    starts: { id: 'x#form', name: 'Wild Shape', active: false, pick: null, lasts: null, form: { creatures, level: 2 }, formName: null },
  });

  it('says so when no creature in the library fits the form, and nothing otherwise', () => {
    expect(noFormText(starting({ types: ['beast'], swarms: false }), entries, t)).toBeNull();
    expect(noFormText(starting({ slugs: ['brown-bear'] }), entries, t)).toBe('No creature in the library fits.');
    expect(noFormText(starting({ slugs: ['brown-bear'] }), [], t)).toBe('No creature in the library fits.');
    expect(noFormText({ starts: null }, [], t)).toBeNull();
    const held = starting({ slugs: ['brown-bear'] });
    expect(noFormText({ starts: { ...held.starts, active: true } }, [], t)).toBeNull();
  });
});

describe('actionGroups in a form', () => {
  const wolf = testCreature('x', 'wolf', {
    attacks: [
      ...testCreature().attacks,
      {
        name: 'Spit',
        type: 'ranged',
        toHit: 3,
        ability: 'dex',
        reach: null,
        range: { normal: 30, long: null },
        damage: [{ dice: '1d4', bonus: 0, type: 'acid' }],
        text: null,
        uses: { kind: 'recharge', min: 5 },
      },
    ],
    actions: [
      { name: 'Multiattack', text: 'The wolf makes two attacks.', uses: null, timing: 'action' },
      { name: 'Howl', text: 'The wolf howls.', uses: null, timing: 'bonusAction' },
    ],
  });
  const source = { id: 'x:feature:grove', name: 'Grove', level: null };
  const fireBolt: SpellLine = {
    id: 'fire-bolt',
    name: 'Fire Bolt',
    level: 0,
    type: 'action',
    line: {
      attack: { kind: 'spell', toHit: 5 },
      count: null,
      hitDamage: [],
      insteadDamage: [],
      anotherDamage: [],
      save: null,
      saveDamage: [],
      bonusToOne: 0,
      conditions: [],
      heal: null,
      ignoresResistance: null,
    },
    growth: [],
  };
  const casting: Sheet = { ...sheet, spellLines: [fireBolt] };
  const groupsIn = (canCast: boolean) => {
    const rules = canCast ? [{ rule: { rule: 'canCast' } as const, source }, { rule: { rule: 'magicalAttacks' } as const, source }] : [];
    return actionGroups(casting, character.resources, t, applyForm(casting, wolf, character, rules));
  };
  const namesIn = (groups: ReturnType<typeof actionGroups>, kind: string) => groups.find((group) => group.kind === kind)?.rows.map((row) => row.name);

  it("puts the creature's attacks and actions in place of the weapons, with no spellcasting", () => {
    const groups = groupsIn(false);
    const action = groups.find((group) => group.kind === 'action')?.rows ?? [];
    expect(action.map(({ name, details }) => [name, detailsText(details)])).toEqual([
      ['Bite', '+4 to hit · 2d4 + 2 piercing · Reach 5 ft · If the target is a creature, it must succeed on a DC 11 Strength saving throw or be knocked prone.'],
      ['Spit', '+3 to hit · 1d4 acid · 30 ft · Recharge 5-6'],
      ['Multiattack', 'The wolf makes two attacks.'],
      ['Channel Divinity: Turn Undead', null],
      ['Salt Ward', null],
      ['Channel Divinity: Riptide', null],
    ]);
    expect(action.some((row) => row.attack !== undefined)).toBe(false);
    expect(action.flatMap((row) => (row.creatureAttack === undefined ? [] : [row.creatureAttack.name]))).toEqual(['Bite', 'Spit']);
    expect(namesIn(groups, 'bonus')).toEqual(['Howl', 'Steer the current']);
  });

  it("keeps the character's attack advantages after the form's last attack, and drops them when it can't attack", () => {
    const branded: Sheet = {
      ...casting,
      advantages: [{ kind: 'advantage', on: 'attack', ability: null, skill: null, weapon: null, against: 'against the branded creature', source: { id: 'brand', name: 'Ember Brand', level: null } }],
    };
    const notesWith = (rules: SourcedCreatureRule[]) =>
      actionGroups(branded, character.resources, t, applyForm(branded, wolf, character, rules)).find((group) => group.kind === 'action')?.notes;
    const lines = ['Advantage on attacks against the branded creature · From Ember Brand'];
    expect(notesWith([])).toEqual({ after: 'formAttack:1', lines });
    expect(notesWith([{ rule: { rule: 'noAttacks' }, source }])).toBeNull();
    expect(notesWith([{ rule: { rule: 'noAttacks' }, source }, { rule: { rule: 'reactionAttack' }, source }])).toEqual({ after: 'formAttack:1', lines });
    expect(actionGroups(branded, character.resources, t).find((group) => group.kind === 'action')?.notes).toEqual({ after: `attack:${String(branded.attacks.length - 1)}`, lines });
  });

  it('brings the spellcasting, spell and free cast lines back when the form can cast, and marks magical attacks', () => {
    const groups = groupsIn(true);
    expect(namesIn(groups, 'action')).toEqual([
      'Bite',
      'Spit',
      'Multiattack',
      'Cleric spells',
      'High Elf spells',
      'Gift of the Deep spells',
      'Fire Bolt',
      'Channel Divinity: Turn Undead',
      'Salt Ward',
      'Channel Divinity: Riptide',
      'Web',
      'Guiding Bolt',
    ]);
    expect(groups.find((group) => group.kind === 'action')?.rows[0]?.details).toContain('Magical');
  });

  it('leaves out a free cast line whose casting ability no class gives', () => {
    const unresolved: Sheet = { ...casting, actions: casting.actions.map((line) => ({ ...line, castingAbility: null })) };
    const groups = actionGroups(unresolved, character.resources, t, applyForm(unresolved, wolf, character, []));
    const names = (each: ReturnType<typeof actionGroups>) => each.map((group) => group.rows.map((row) => row.name));
    expect(names(groups)).toEqual(names(groupsIn(false)));
    expect(names(groups).flat()).not.toContain('Web');
  });

  it("puts a line in place of the creature's attacks when it can't attack, and before them when it attacks only as a reaction", () => {
    const rowsWith = (rules: SourcedCreatureRule[]) =>
      actionGroups(casting, character.resources, t, applyForm(casting, wolf, character, rules)).find((group) => group.kind === 'action')?.rows ?? [];
    const hidden = rowsWith([{ rule: { rule: 'noAttacks' }, source }]);
    expect(hidden.slice(0, 2).map(({ name, details }) => [name, detailsText(details)])).toEqual([
      ["Can't attack", null],
      ['Multiattack', 'The wolf makes two attacks.'],
    ]);
    expect(hidden.some((row) => row.creatureAttack !== undefined)).toBe(false);
    const reaction = rowsWith([
      { rule: { rule: 'noAttacks' }, source },
      { rule: { rule: 'reactionAttack' }, source },
    ]);
    expect(reaction.slice(0, 4).map((row) => row.name)).toEqual(['One attack as a reaction', 'Bite', 'Spit', 'Multiattack']);
    expect(reaction.flatMap((row) => (row.creatureAttack === undefined ? [] : [row.creatureAttack.name]))).toEqual(['Bite', 'Spit']);
  });

  it("counts the larger of the character's and the form's attacks per action", () => {
    const perAction = (own: number, count: number) =>
      actionGroups({ ...casting, attacksPerAction: own }, character.resources, t, applyForm(casting, wolf, character, [{ rule: { rule: 'attacksPerAction', count }, source }]))
        .find((group) => group.kind === 'other')
        ?.rows.filter((row) => row.key === 'attacksPerAction')
        .map((row) => row.name);
    expect(perAction(1, 2)).toEqual(['Attacks per action: 2']);
    expect(perAction(3, 2)).toEqual(['Attacks per action: 3']);
    expect(perAction(1, 1)).toEqual([]);
  });

  it('keeps the character\'s own lines without a form', () => {
    expect(namesIn(actionGroups(casting, character.resources, t), 'action')).toContain('Fire Bolt');
    expect(namesIn(actionGroups(casting, character.resources, t), 'action')).toContain('Rapier');
  });

  describe('formAttackRequest', () => {
    const [bite, spit] = wolf.attacks;
    if (bite === undefined || spit === undefined) {
      throw new Error('The wolf bites and spits.');
    }
    const plain = { criticalRange: 20, criticalDice: [] };

    it("rolls a form's attack with the creature's numbers, a critical on a natural 20 without Improved Critical", () => {
      expect(formAttackRequest(bite, plain, t)).toMatchObject({ name: 'Bite', title: 'Bite attack +4', criticalRange: 20, plan: { toHit: 4 } });
    });

    it("scores a critical on the character's critical range", () => {
      expect(formAttackRequest(bite, { ...plain, criticalRange: 19 }, t).criticalRange).toBe(19);
      expect(formAttackRequest(spit, { ...plain, criticalRange: 19 }, t).criticalRange).toBe(19);
    });

    it("adds the character's critical dice to a melee attack's first die, not to a ranged one", () => {
      const brutal = { ...plain, criticalDice: [{ count: 1, source: { id: 'brutal', name: 'Brutal Critical', level: 9 } }] };
      const extras = (request: ReturnType<typeof formAttackRequest>) =>
        request.plan.damage?.kind === 'rolled' ? request.plan.damage.options.map((option) => option.extras) : null;
      expect(extras(formAttackRequest(bite, brutal, t))).toEqual([[{ name: 'Brutal Critical', dice: { sides: 4, count: 1 } }]]);
      expect(extras(formAttackRequest(spit, brutal, t))).toEqual([[]]);
    });

    it('takes the markers on any attack and on melee weapon attacks, never one bound to an item', () => {
      const marker = (weapon: DerivedAdvantage['weapon'], id: string): DerivedAdvantage => ({
        kind: 'advantage',
        on: 'attack',
        ability: null,
        skill: null,
        weapon,
        against: null,
        source: { id, name: id, level: null },
      });
      const markers = [marker(null, 'any'), marker('melee', 'melee'), marker('ranged', 'ranged'), marker('oneHandedMelee', 'dueling'), marker('thisItem', 'item')];
      const on = (attack: typeof bite) => {
        const { target } = formAttackRequest(attack, plain, t);
        return target === null ? [] : rollMarkers(markers, target).always.map((held) => held.source.id);
      };
      expect(on(bite)).toEqual(['any', 'melee']);
      expect(on(spit)).toEqual(['any', 'ranged']);
    });
  });
});

describe('spell rows and weapon attack details', () => {
  const emptyLine: NonNullable<SpellLine['line']> = {
    attack: null,
    count: null,
    hitDamage: [],
    insteadDamage: [],
    anotherDamage: [],
    save: null,
    saveDamage: [],
    bonusToOne: 0,
    conditions: [],
    heal: null,
    ignoresResistance: null,
  };
  const spellLine = (id: string, name: string, level: number, type: SpellLine['type'], line: SpellLine['line']): SpellLine => ({ id, name, level, type, line, growth: [] });
  const lines: SpellLine[] = [
    spellLine('fire-bolt', 'Fire Bolt', 0, 'action', { ...emptyLine, attack: { kind: 'spell', toHit: 5 } }),
    spellLine('guidance', 'Guidance', 0, 'action', null),
    spellLine('bless', 'Bless', 1, 'action', null),
    spellLine('inflict-wounds', 'Inflict Wounds', 1, 'action', { ...emptyLine, attack: { kind: 'spell', toHit: 5 } }),
    spellLine('healing-word', 'Healing Word', 1, 'bonus', null),
    spellLine('alarm', 'Alarm', 1, 'free', null),
  ];
  const withSpells: Sheet = { ...sheet, spellLines: lines };
  const groups = actionGroups(withSpells, character.resources, t);
  const rowsIn = (kind: string) => groups.find((group) => group.kind === kind)?.rows ?? [];

  it('lists every spell that can be cast now, with or without a line, cantrips after the spellcasting lines', () => {
    const spells = rowsIn('action').filter((row) => row.spell !== undefined);
    expect(spells.map(({ name, spell, details }) => [name, spell, detailsText(details)])).toEqual([
      ['Fire Bolt', { id: 'fire-bolt', level: 0 }, '+5 to hit'],
      ['Guidance', { id: 'guidance', level: 0 }, null],
      ['Bless', { id: 'bless', level: 1 }, null],
      ['Inflict Wounds', { id: 'inflict-wounds', level: 1 }, '+5 to hit'],
    ]);
    expect(rowsIn('action').findIndex((row) => row.name === 'Fire Bolt')).toBe(rowsIn('action').findIndex((row) => row.name === 'Gift of the Deep spells') + 1);
    expect(spells.map((row) => row.cast)).toEqual(spells.map((row) => ({ spellId: row.spell?.id, resource: null })));
  });

  it('puts a spell cast in minutes or hours under Longer, between Reaction and Other', () => {
    expect(groups.map((group) => group.kind)).toEqual(['action', 'bonus', 'reaction', 'longer', 'other']);
    expect(rowsIn('longer').map((row) => row.name)).toEqual(['Alarm']);
    expect(rowsIn('other')).toEqual([]);
  });

  it('shows Longer only when it has rows, and keeps the other groups when empty', () => {
    expect(shownGroups(groups).map((group) => group.kind)).toEqual(['action', 'bonus', 'reaction', 'longer', 'other']);
    const without = groups.map((group) => (group.kind === 'longer' ? { ...group, rows: [] } : group));
    expect(shownGroups(without).map((group) => group.kind)).toEqual(['action', 'bonus', 'reaction', 'other']);
  });

  const tabRowsIn = (of: Sheet, kind: string, resources: readonly Resource[] = character.resources) =>
    tabActionGroups(of, resources, t).find((group) => group.kind === kind)?.rows ?? [];
  const derivedSpell = (name: string) => {
    const found = sheet.spells.find((spell) => spell.name === name);
    if (found === undefined) {
      throw new Error(`No ${name} on Veylan's sheet.`);
    }
    return found;
  };
  const freeResource = (name: string) => character.resources.find((resource) => resource.id === derivedSpell(name).freeCasts[0]?.resource);
  const spentOf = (resource: Resource | undefined) => {
    const spent = resource === undefined ? null : spendResource(character, resource.id, 1);
    if (spent?.ok !== true) {
      throw new Error('The free use has one left.');
    }
    return spent.character.resources;
  };

  it('lists the attacks, the cantrips and the features, then folds the spells that use a slot into one item last', () => {
    const shape = actionItems(tabRowsIn(withSpells, 'action')).map((item) => (item.kind === 'row' ? item.row.name : item.rows.map((row) => row.name)));
    expect(shape).toEqual([
      'Rapier',
      'Shortsword',
      'Crossbow, light',
      'Dagger',
      'Dagger, thrown',
      'Unarmed strike',
      'Fire Bolt',
      'Guidance',
      'Channel Divinity: Turn Undead',
      'Salt Ward',
      'Channel Divinity: Riptide',
      ['Bless', 'Guiding Bolt', 'Inflict Wounds', 'Web'],
    ]);
    expect(actionItems(tabRowsIn(withSpells, 'bonus')).map((item) => item.kind)).toEqual(['row', 'slotSpells']);
    expect(actionItems([])).toEqual([]);
  });

  it('shows no spellcasting lines and no free-cast lines on the tab, while the print keeps them', () => {
    const tabRows = tabActionGroups(sheet, character.resources, t).flatMap((group) => group.rows);
    expect(tabRows.filter((row) => row.key.startsWith('spells:') || row.key.startsWith('feature:')).map((row) => row.name)).toEqual([
      'Channel Divinity: Turn Undead',
      'Salt Ward',
      'Channel Divinity: Riptide',
      'Steer the current',
    ]);
    expect(rowsOf('action').map((row) => row.name)).toEqual(expect.arrayContaining(['Gift of the Deep spells', 'Web', 'Guiding Bolt']));
  });

  it('gives a spell only a free use casts one row with its free use, offered first, and keeps it when the use is spent', () => {
    const web = tabRowsIn(withSpells, 'action').find((row) => row.name === 'Web');
    const resource = freeResource('Web');
    expect(web?.spell).toEqual({ id: derivedSpell('Web').id, level: 2 });
    expect(web?.free).toEqual({ uses: [{ resource, from: 'Gift of the Deep' }], only: true });
    expect(web?.cast).toEqual({ spellId: derivedSpell('Web').id, resource: resource?.id });
    expect(web?.free === undefined ? null : freeParts(web.free, t)).toEqual(['1 free left']);
    expect(web === undefined ? null : noFreeText(web, t)).toBeNull();
    const spent = spentOf(resource);
    const used = tabRowsIn(withSpells, 'action', spent).find((row) => row.name === 'Web');
    expect(used?.free === undefined ? null : freeParts(used.free, t)).toEqual(['0 free left']);
    expect(used?.cast?.resource).toBe(resource?.id);
    expect(used === undefined ? null : noFreeText(used, t)).toBe('Web has none left.');
  });

  it('puts the free use of a spell a slot can also cast into its spell row, offered while one is left', () => {
    const { id } = derivedSpell('Guiding Bolt');
    const lined: Sheet = { ...withSpells, spellLines: [...lines, spellLine(id, 'Guiding Bolt', 1, 'action', null)] };
    const resource = freeResource('Guiding Bolt');
    const rows = tabRowsIn(lined, 'action').filter((row) => row.name === 'Guiding Bolt');
    expect(rows.map(({ key, free, cast }) => [key, free, cast])).toEqual([[`spell:${id}`, { uses: [{ resource, from: 'Gift of the Deep' }], only: false }, { spellId: id, resource: resource?.id }]]);
    const spent = spentOf(resource);
    const used = tabRowsIn(lined, 'action', spent).find((row) => row.name === 'Guiding Bolt');
    expect(used?.cast).toEqual({ spellId: id, resource: null });
    expect(used === undefined ? null : noFreeText(used, t)).toBeNull();
    expect(tabRowsIn(withSpells, 'action').find((row) => row.name === 'Bless')?.free).toEqual({ uses: [], only: false });
  });

  it('names each free use by what grants it when a spell has more than one', () => {
    const web = derivedSpell('Web');
    const [cast] = web.freeCasts;
    const resource = freeResource('Web');
    if (cast === undefined || resource === undefined) {
      throw new Error('Web has a free cast.');
    }
    const second = { ...resource, id: 'second', used: 1 };
    const twice: Sheet = {
      ...withSpells,
      spells: withSpells.spells.map((spell) =>
        spell.id === web.id ? { ...spell, freeCasts: [cast, { ...cast, resource: 'second', source: { ...cast.source, name: 'Pearl of the Tide' } }] } : spell,
      ),
    };
    const row = tabRowsIn(twice, 'action', [...character.resources, second]).find((each) => each.name === 'Web');
    expect(row?.free === undefined ? null : freeParts(row.free, t)).toEqual(['Gift of the Deep 1 free left', 'Pearl of the Tide 0 free left']);
  });

  it('prints only the spells with a line, and those cast in minutes or hours under Other', () => {
    const spellCast = (name: string): SpellLine => spellLine(name, name, 1, 'free', { ...emptyLine, attack: { kind: 'spell', toHit: 5 } });
    const printed = printActionGroups(actionGroups({ ...withSpells, spellLines: [...lines, spellCast('Long Bolt')] }, character.resources, t));
    expect(printed.map((group) => [group.kind, group.rows.filter((row) => row.spell !== undefined).map((row) => row.name)])).toEqual([
      ['action', ['Fire Bolt', 'Inflict Wounds']],
      ['bonus', []],
      ['reaction', []],
      ['other', ['Long Bolt']],
    ]);
    expect(printActionGroups(actionGroups(sheet, character.resources, t))).toEqual(
      actionGroups(sheet, character.resources, t)
        .filter((group) => group.kind !== 'longer')
        .map(({ kind, rows }) => ({ kind, rows })),
    );
  });

  it('gives a weapon attack "Attack +5", its damage without the type, its range or reach, then the rest', () => {
    const rows = rowsOf('action').filter((row) => row.attack !== undefined);
    const details = Object.fromEntries(rows.map((row) => [row.name, row.attack === undefined ? null : attackDetails(row.attack, t)]));
    expect(details['Crossbow, light']).toEqual({
      toHit: 'Attack +5',
      damage: { amount: '1d8 + 3', types: ['piercing'], typeText: 'piercing' },
      distances: [{ kind: 'range', text: '80/320 ft' }],
      rest: [],
    });
    expect(details.Rapier?.distances).toEqual([]);
    expect(details['Unarmed strike']?.damage).toEqual({ amount: '0', types: ['bludgeoning'], typeText: 'bludgeoning' });
    const bite = attacks({
      weapons: [
        {
          name: 'Bite',
          slug: null,
          weapon: { class: 'martial', range: 'melee', damage: { dice: '1d10', type: 'piercing' }, versatile: null, properties: [], reach: null, bonus: 0, base: null },
          natural: { from: 'Feral Shift', abilities: ['str'], proficient: false, reach: 10, magical: true, unarmed: false },
        },
        {
          name: 'Longsword',
          slug: 'longsword',
          weapon: { class: 'martial', range: 'melee', damage: { dice: '1d8', type: 'slashing' }, versatile: '1d10', properties: [], reach: null, bonus: 0, base: null },
        },
      ],
      abilityModifiers: { str: 2, dex: 0, con: 0, int: 0, wis: 0, cha: 0 },
      proficiencyBonus: 2,
      weaponProficiencies: [],
      bonuses: [],
      notes: [],
    });
    const [natural, longsword] = bite;
    expect(natural === undefined ? null : attackDetails(natural, t)).toEqual({
      toHit: 'Attack +2',
      damage: { amount: '1d10 + 2', types: ['piercing'], typeText: 'piercing' },
      distances: [{ kind: 'reach', text: 'Reach 10 ft' }],
      rest: ['Magical', 'From Feral Shift', 'Not proficient'],
    });
    expect(longsword === undefined ? null : attackDetails(longsword, t).damage?.amount).toBe('1d8 (1d10) + 2');
  });
});
