import { describe, expect, it } from 'vitest';
import type { Resource } from './play';
import {
  blankResourceForm,
  canAddResource,
  firstResourceIssue,
  parseRegainForm,
  parseResourceForm,
  parseUseAmount,
  resourceFormFrom,
  savedResources,
  withoutResource,
  withoutResourceIssue,
  type ResourceForm,
} from './resourceInput';

const channel: Resource = {
  id: 'r1',
  name: 'Channel Divinity',
  max: 2,
  used: 1,
  pool: false,
  source: null,
  recovery: { on: 'shortRest', amount: { kind: 'all' } },
};

const sorcery: Resource = {
  id: 'r2',
  name: 'Sorcery points',
  max: 20,
  used: 6,
  pool: true,
  source: null,
  recovery: { on: 'longRest', amount: { kind: 'all' }, onShortRest: 4 },
};

const wand: Resource = {
  id: 'r3',
  name: 'Wand of Fireballs',
  max: 7,
  used: 3,
  pool: true,
  source: null,
  recovery: { on: 'dawn', amount: { kind: 'entered' } },
};

const cube: Resource = {
  id: 'r4',
  name: 'Cubic Gate',
  max: 36,
  used: 0,
  pool: true,
  source: null,
  recovery: { on: 'dawn', amount: { kind: 'fixed', amount: 2 } },
};

const wishes: Resource = { id: 'r5', name: 'Wishes', max: 3, used: 1, pool: false, source: null, recovery: { on: 'manual' } };

function form(patch: Partial<ResourceForm>): ResourceForm {
  return { ...blankResourceForm(), name: 'Rage', max: '3', ...patch };
}

describe('resourceFormFrom and parseResourceForm', () => {
  it.each([channel, sorcery, wand, cube, wishes])('round-trips $name', (resource) => {
    const { name, max, pool, recovery } = resource;

    expect(parseResourceForm(resourceFormFrom(resource))).toEqual({ ok: true, fields: { name, max, pool, recovery } });
  });

  it('fills a blank form for a new long-rest resource', () => {
    expect(blankResourceForm()).toEqual({
      name: '',
      max: '',
      pool: false,
      on: 'longRest',
      amountKind: 'all',
      amount: '',
      alsoShortRest: false,
      shortRestAmount: '',
    });
  });
});

describe('parseResourceForm', () => {
  it('trims the name and builds a long rest without a short-rest part', () => {
    expect(parseResourceForm(form({ name: '  Rage  ' }))).toEqual({
      ok: true,
      fields: { name: 'Rage', max: 3, pool: false, recovery: { on: 'longRest', amount: { kind: 'all' }, onShortRest: null } },
    });
  });

  it('reports every invalid field', () => {
    expect(
      parseResourceForm(
        form({ name: ' ', max: '0', amountKind: 'fixed', amount: '1000', alsoShortRest: true, shortRestAmount: '' }),
      ),
    ).toEqual({
      ok: false,
      issues: {
        name: { kind: 'empty' },
        max: { kind: 'range', min: 1, max: 999 },
        amount: { kind: 'range', min: 1, max: 999 },
        shortRestAmount: { kind: 'range', min: 1, max: 999 },
      },
    });
  });

  it('refuses a name over 100 characters', () => {
    expect(parseResourceForm(form({ name: 'a'.repeat(101) }))).toEqual({
      ok: false,
      issues: { name: { kind: 'tooLong', max: 100 } },
    });
  });

  it('ignores the amount fields that do not apply', () => {
    const ignored = { amountKind: 'fixed', amount: 'x', alsoShortRest: true, shortRestAmount: 'x' } as const;

    expect(parseResourceForm(form({ ...ignored, on: 'manual' }))).toEqual({
      ok: true,
      fields: { name: 'Rage', max: 3, pool: false, recovery: { on: 'manual' } },
    });
    expect(parseResourceForm(form({ ...ignored, on: 'dawn', amountKind: 'entered' }))).toEqual({
      ok: true,
      fields: { name: 'Rage', max: 3, pool: false, recovery: { on: 'dawn', amount: { kind: 'entered' } } },
    });
  });
});

describe('form issues', () => {
  it('finds the first invalid field in form order', () => {
    expect(firstResourceIssue({ shortRestAmount: { kind: 'empty' }, max: { kind: 'empty' } })).toBe('max');
    expect(firstResourceIssue({})).toBeUndefined();
  });

  it('drops one field issue', () => {
    expect(withoutResourceIssue({ name: { kind: 'empty' }, max: { kind: 'empty' } }, 'name')).toEqual({
      max: { kind: 'empty' },
    });
  });
});

describe('savedResources', () => {
  const fields = { name: 'Rage', max: 1, pool: false, recovery: { on: 'manual' } } as const;

  it('adds a new resource full, made by hand', () => {
    expect(savedResources([channel], 'new', fields)).toEqual([channel, { id: 'new', ...fields, used: 0, source: null }]);
  });

  it('replaces an edited resource in place and keeps what was spent up to the new maximum, and its source', () => {
    const sourced = { ...sorcery, source: 'srd-5.1:feature:font-of-magic#sorcery-points' };
    expect(savedResources([sourced, channel], 'r2', { ...fields, max: 2 })).toEqual([
      { id: 'r2', ...fields, max: 2, used: 2, source: sourced.source },
      channel,
    ]);
  });

  it('removes a resource', () => {
    expect(withoutResource([channel, sorcery], 'r1')).toEqual([sorcery]);
  });
});

describe('canAddResource', () => {
  it('allows up to 50 resources', () => {
    expect(canAddResource(Array.from({ length: 49 }, () => channel))).toBe(true);
    expect(canAddResource(Array.from({ length: 50 }, () => channel))).toBe(false);
  });
});

describe('parseUseAmount', () => {
  it('takes 1 up to what is left', () => {
    expect(parseUseAmount('14', sorcery)).toEqual({ ok: true, value: 14 });
    expect(parseUseAmount('15', sorcery)).toEqual({ ok: false, issue: { kind: 'range', min: 1, max: 14 } });
    expect(parseUseAmount('', sorcery)).toEqual({ ok: false, issue: { kind: 'range', min: 1, max: 14 } });
  });
});

describe('parseRegainForm', () => {
  it('regains all or 1 up to what was spent', () => {
    expect(parseRegainForm({ all: true, amount: 'x' }, wand)).toEqual({ ok: true, value: 'all' });
    expect(parseRegainForm({ all: false, amount: '3' }, wand)).toEqual({ ok: true, value: 3 });
    expect(parseRegainForm({ all: false, amount: '4' }, wand)).toEqual({
      ok: false,
      issue: { kind: 'range', min: 1, max: 3 },
    });
  });
});
