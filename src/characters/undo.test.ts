import { describe, expect, it } from 'vitest';
import { applyChange } from '@/domain/applyChange';
import { newCharacter, type Character, type CharacterChange } from '@/domain/character';
import { newCompanion, type Companion } from '@/domain/companion';
import { newItem, type Item } from '@/domain/inventory';
import { parseName } from '@/domain/name';
import { testCreature } from '@/domain/testPacks';
import { emptyPlayFields, playStateOf, type Resource } from '@/domain/play';
import { i18n } from '@/i18n/i18n';
import { damage } from '@/rules/hitPoints';
import { longRest } from '@/rules/rests';
import { testLibrary, testName } from '@/rules/testLibrary';
import {
  gearUndo,
  gearUndoContext,
  joinedUndo,
  offeredGearUndo,
  undoAfter,
  undoChange,
  undoLabel,
  withStateCompanions,
  type GearAction,
  type PlayAction,
  type PlayUndo,
} from './undo';

const t = i18n.t;

const parsed = parseName('Veylan');
if (!parsed.ok) {
  throw new Error('Invalid test name');
}

const channelDivinity: Resource = {
  id: 'cd',
  name: 'Channel Divinity',
  max: 1,
  used: 1,
  pool: false,
  source: null,
  recovery: { on: 'shortRest', amount: { kind: 'all' } },
};

const character: Character = {
  ...newCharacter({ id: 'c1', campaignId: 'k1', name: parsed.name, now: 1 }),
  hitPoints: { current: 6, max: 20, temporary: 2 },
  spellSlots: emptyPlayFields().spellSlots.map((slot, index) => (index === 0 ? { max: 3, used: 2 } : slot)),
  resources: [channelDivinity],
  hitDice: { ...emptyPlayFields().hitDice, d8: { max: 4, used: 3 } },
  conditions: ['poisoned'],
  exhaustion: 2,
  concentration: 'Bless',
};

function play(next: Character): CharacterChange {
  return { field: 'play', value: playStateOf(next) };
}

describe('undoAfter', () => {
  it('keeps the play state from before a play change', () => {
    const action: PlayAction = { kind: 'damage' };
    expect(undoAfter(character, play(damage(character, 4).character), action)).toEqual({
      before: play(character),
      action,
    });
  });

  it('keeps the XP from before an XP change, without an action', () => {
    const before = { ...character, xp: 300 };
    expect(undoAfter(before, { field: 'xp', value: 900 }, undefined)).toEqual({
      before: { field: 'xp', value: 300 },
      action: { kind: 'xp' },
    });
  });

  it('has nothing to undo after a change that is not a play change', () => {
    const changes: CharacterChange[] = [
      { field: 'hitPoints', part: 'current', value: 3 },
      { field: 'hitPoints', part: 'temporary', value: 0 },
      { field: 'coins', coin: 'gp', value: 5 },
      { field: 'spellPrepared', spellId: 's1', value: true },
      { field: 'spellSlotMax', level: 1, value: 4 },
      { field: 'name', value: parsed.name },
    ];
    for (const change of changes) {
      expect(undoAfter(character, change, { kind: 'damage' })).toBeNull();
    }
  });

  it('has nothing to undo after a play change that does not say what it did', () => {
    expect(undoAfter(character, play(character), undefined)).toBeNull();
  });
});

const ring: Item = newItem({
  id: 'ring',
  campaignId: 'k1',
  holder: { kind: 'character', id: 'c1' },
  fields: {
    name: testName('Ring of Protection'),
    quantity: 1,
    weightHundredths: 0,
    value: { amount: 0, coin: 'gp' },
    notes: '',
    needsAttunement: true,
    isContainer: false,
    contentsWeightless: false,
  },
  libraryRef: null,
  gear: null,
  now: 1,
});

describe('gearUndo', () => {
  it('keeps the play state from before the switch and the value that puts the item back', () => {
    expect(gearUndo(character, ring, 'equipped')).toEqual({
      before: play(character),
      action: { kind: 'equip', name: 'Ring of Protection' },
      item: { itemId: 'ring', flag: 'equipped', value: false },
    });
  });

  it('names what the switch did', () => {
    const cases: [Item, 'equipped' | 'attuned', GearAction['kind']][] = [
      [{ ...ring, equipped: true }, 'equipped', 'unequip'],
      [ring, 'attuned', 'attune'],
      [{ ...ring, attuned: true }, 'attuned', 'unattune'],
    ];
    for (const [item, flag, kind] of cases) {
      const undo = gearUndo(character, item, flag);
      expect(undo.action.kind).toBe(kind);
      expect(undo.item).toEqual({ itemId: 'ring', flag, value: item[flag] });
    }
  });
});

describe('offeredGearUndo', () => {
  it('offers the undo only when the bar did not change while the switch was written', () => {
    const undo = gearUndo(character, ring, 'equipped');
    expect(offeredGearUndo(undo, 3, 3)).toBe(undo);
    expect(offeredGearUndo(undo, 3, 4)).toBeNull();
  });
});

describe('gearUndoContext', () => {
  it('puts back only the switched item', () => {
    const other = { ...ring, id: 'other', equipped: true };
    const undo = gearUndo(character, ring, 'equipped');
    const library = testLibrary();
    const context = gearUndoContext(undo, { library, items: [{ ...ring, equipped: true }, other] });
    expect(context?.items).toEqual([ring, other]);
    expect(context?.library).toBe(library);
  });

  it('has no context to put back on a sheet without the rules', () => {
    expect(gearUndoContext(gearUndo(character, ring, 'attuned'), undefined)).toBeUndefined();
  });
});

describe('undoChange', () => {
  it('brings back everything a long rest changed', () => {
    const rested = longRest(character, {});
    if (!rested.ok) {
      throw new Error('The long rest was refused');
    }
    const after = applyChange(character, play(rested.character));
    const undo = undoAfter(character, play(rested.character), { kind: 'longRest' });
    expect(undo).not.toBeNull();
    if (undo !== null) {
      expect(applyChange(after, undoChange(undo))).toEqual(character);
    }
  });

  it('brings back hit points and concentration after damage drops to 0', () => {
    const after = applyChange(character, play(damage(character, 30).character));
    expect(after.concentration).toBeNull();
    const undo = undoAfter(character, play(after), { kind: 'damage' });
    if (undo === null) {
      throw new Error('Nothing to undo');
    }
    expect(applyChange(after, undoChange(undo))).toEqual(character);
  });
});

describe('joinedUndo', () => {
  const secondWind: PlayAction = { kind: 'resource', name: 'Second Wind' };
  const used = { ...character, resources: [{ ...channelDivinity, used: 1 }] };
  const healed = { ...used, hitPoints: { ...used.hitPoints, current: 14 } };
  const use: PlayUndo = { before: play(character), action: secondWind };
  const heal: PlayUndo = { before: play(used), action: secondWind };

  it('joins a plain play undo for the same action, keeping the state from before both', () => {
    const joined = joinedUndo(use, heal);
    expect(joined).toEqual({ before: play(character), action: secondWind });
    if (joined === null) {
      throw new Error('Nothing to undo');
    }
    expect(applyChange(healed, undoChange(joined))).toEqual(character);
  });

  it('does not join a gear undo', () => {
    const gear = gearUndo(character, ring, 'attuned');
    expect(joinedUndo(gear, heal)).toBe(heal);
  });

  it('does not join a companion undo', () => {
    const companion = { ...use, companion: { kind: 'remove', id: 'wolf', written: 1 } } as const;
    expect(joinedUndo(companion, heal)).toBe(heal);
  });

  it('does not join a different action', () => {
    const other: PlayUndo = { before: play(character), action: { kind: 'resource', name: 'Action Surge' } };
    expect(joinedUndo(other, heal)).toBe(heal);
    expect(joinedUndo({ before: play(character), action: { kind: 'damage' } }, heal)).toBe(heal);
    expect(joinedUndo({ before: play(character), action: { kind: 'slot', slot: 1 } }, { ...heal, action: { kind: 'slot', slot: 2 } })).toEqual({
      ...heal,
      action: { kind: 'slot', slot: 2 },
    });
  });

  it('keeps the next undo when there is nothing before it', () => {
    expect(joinedUndo(null, heal)).toBe(heal);
  });
});

describe('undoLabel', () => {
  it('says what the undo takes back', () => {
    const labels: [PlayAction, string][] = [
      [{ kind: 'cast', name: 'Bless' }, 'Undo cast Bless'],
      [{ kind: 'shortRest' }, 'Undo short rest'],
      [{ kind: 'longRest' }, 'Undo long rest'],
      [{ kind: 'dawn' }, 'Undo Dawn'],
      [{ kind: 'damage' }, 'Undo damage'],
      [{ kind: 'heal' }, 'Undo healing'],
      [{ kind: 'resource', name: 'Channel Divinity' }, 'Undo Channel Divinity'],
      [{ kind: 'slot', slot: 2 }, 'Undo level 2 slot'],
      [{ kind: 'slot', slot: 'pact' }, 'Undo pact slot'],
      [{ kind: 'deathSave' }, 'Undo death save'],
      [{ kind: 'conditions' }, 'Undo conditions'],
      [{ kind: 'endConcentration', name: 'Bless' }, 'Undo ending Bless'],
      [{ kind: 'endState', name: 'Raging' }, 'Undo ending Raging'],
      [{ kind: 'xp' }, 'Undo add XP'],
    ];
    for (const [action, label] of labels) {
      expect(undoLabel(action, t)).toBe(label);
    }
  });

  it('says which gear switch the undo takes back', () => {
    const labels: [GearAction, string][] = [
      [{ kind: 'equip', name: 'Shield' }, 'Undo equipping Shield'],
      [{ kind: 'unequip', name: 'Longsword' }, 'Undo unequipping Longsword'],
      [{ kind: 'attune', name: 'Ring of Protection' }, 'Undo attuning Ring of Protection'],
      [{ kind: 'unattune', name: 'Ring of Protection' }, 'Undo unattuning Ring of Protection'],
    ];
    for (const [action, label] of labels) {
      expect(undoLabel(action, t)).toBe(label);
    }
  });
});

describe('withStateCompanions', () => {
  const wolf = testCreature('srd-5.1', 'wolf');
  const companionOf = (id: string, state: string | null): Companion =>
    newCompanion({
      id,
      owner: { id: 'c1', campaignId: 'k1' },
      fields: {
        grant: 'ring#echo',
        role: 'summon',
        state,
        nickname: null,
        creature: wolf,
        libraryRef: { packId: 'srd-5.1', entryId: wolf.id },
        castLevel: null,
        creatureType: null,
        maxHitPoints: 11,
      },
      now: 1,
    });
  const echo = companionOf('echo', 'ring#braced');
  const owl = companionOf('owl', null);
  const use: PlayUndo = { before: play(character), action: { kind: 'resource', name: 'Second Wind' } };

  it('keeps the state companions out before the action', () => {
    expect(withStateCompanions(use, [owl, echo])).toEqual({ ...use, stateCompanions: [echo] });
    expect(withStateCompanions(null, [echo])).toBeNull();
  });

  it('keeps those from before the first action when joined', () => {
    const first = withStateCompanions(use, [echo]);
    const next = withStateCompanions({ ...use, before: play({ ...character, exhaustion: 0 }) }, []);
    expect(joinedUndo(first, next)).toBe(first);
  });
});
