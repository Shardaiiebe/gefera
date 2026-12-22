import { describe, expect, it } from 'vitest';
import type { Resource } from '@/domain/play';
import { blankCastForm, parseCastForm, slotChoiceKey, type CastForm } from './castForm';

function resource(id: string, patch: Partial<Resource> = {}): Resource {
  return {
    id,
    name: id,
    max: 5,
    used: 2,
    pool: false,
    source: null,
    recovery: { on: 'longRest', amount: { kind: 'all' }, onShortRest: null },
    ...patch,
  };
}

const divinity = resource('Channel Divinity', { max: 1, used: 0 });
const points = resource('Sorcery points', { pool: true });
const spent = resource('Spent', { pool: true, used: 5 });
const resources = [divinity, points, spent];

const form: CastForm = { slot: { kind: 'slot', level: 2 }, useResource: false, resourceId: points.id, amount: '1' };

describe('slotChoiceKey', () => {
  it('gives each choice its own key', () => {
    expect(slotChoiceKey({ kind: 'slot', level: 3 })).toBe('slot:3');
    expect(slotChoiceKey({ kind: 'pact' })).toBe('pact');
    expect(slotChoiceKey({ kind: 'none' })).toBe('none');
  });
});

describe('blankCastForm', () => {
  it('starts on the first choice and the first resource, not using it', () => {
    expect(blankCastForm([{ kind: 'slot', level: 1 }, { kind: 'none' }], resources, false, null)).toEqual({
      slot: { kind: 'slot', level: 1 },
      useResource: false,
      resourceId: divinity.id,
      amount: '1',
    });
  });

  it('falls back to no slot and no resource', () => {
    expect(blankCastForm([], [], false, null)).toEqual({ slot: { kind: 'none' }, useResource: false, resourceId: '', amount: '1' });
  });

  it('starts a spell cast at will on no slot (Fiendish Vigor)', () => {
    expect(blankCastForm([{ kind: 'pact' }, { kind: 'none' }], resources, true, null).slot).toEqual({ kind: 'none' });
  });

  it("starts a free cast from the Actions tab on no slot, using its resource (Infernal Legacy)", () => {
    expect(blankCastForm([{ kind: 'slot', level: 1 }, { kind: 'none' }], resources, false, points.id)).toEqual({
      slot: { kind: 'none' },
      useResource: true,
      resourceId: points.id,
      amount: '1',
    });
    expect(blankCastForm([{ kind: 'slot', level: 1 }], resources, false, 'lapsed')).toMatchObject({ slot: { kind: 'slot', level: 1 }, useResource: false });
  });
});

describe('parseCastForm', () => {
  it('casts with the chosen slot and no resource', () => {
    expect(parseCastForm(form, resources)).toEqual({
      ok: true,
      input: { slot: { kind: 'slot', level: 2 }, resource: null },
    });
  });

  it('ignores the amount while no resource is used', () => {
    expect(parseCastForm({ ...form, amount: 'x' }, resources).ok).toBe(true);
  });

  it('spends one of a resource that is not a pool, whatever the amount says', () => {
    expect(parseCastForm({ ...form, useResource: true, resourceId: divinity.id, amount: '7' }, resources)).toEqual({
      ok: true,
      input: { slot: { kind: 'slot', level: 2 }, resource: { id: divinity.id, amount: 1 } },
    });
  });

  it('spends the entered amount of a pool', () => {
    expect(parseCastForm({ ...form, useResource: true, amount: ' 3 ' }, resources)).toEqual({
      ok: true,
      input: { slot: { kind: 'slot', level: 2 }, resource: { id: points.id, amount: 3 } },
    });
  });

  it('refuses a pool amount that is not a whole number from 1 to what is left', () => {
    const issue = { kind: 'range', min: 1, max: 3 };
    for (const amount of ['', '0', '4', '1.5', '-1', 'two']) {
      expect(parseCastForm({ ...form, useResource: true, amount }, resources)).toEqual({
        ok: false,
        problem: { kind: 'amount', issue },
      });
    }
  });

  it('says when the resource has none left', () => {
    expect(parseCastForm({ ...form, useResource: true, resourceId: spent.id }, resources)).toEqual({
      ok: false,
      problem: { kind: 'noneLeft', name: 'Spent' },
    });
    expect(
      parseCastForm({ ...form, useResource: true, resourceId: divinity.id }, [{ ...divinity, used: 1 }]),
    ).toEqual({ ok: false, problem: { kind: 'noneLeft', name: 'Channel Divinity' } });
  });
});
