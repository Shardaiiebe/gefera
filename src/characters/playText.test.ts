import { describe, expect, it } from 'vitest';
import type { Resource } from '@/domain/play';
import { i18n } from '@/i18n/i18n';
import { initiativeBackText, recoverySummary, restFieldLabel } from './playText';

const t = i18n.t;

function resource(recovery: Resource['recovery'], pool = false): Resource {
  return { id: 'r', name: 'Wand', max: 7, used: 0, pool, recovery, source: null };
}

describe('recoverySummary', () => {
  it('says when and how much comes back', () => {
    expect(recoverySummary(resource({ on: 'shortRest', amount: { kind: 'all' } }), t)).toBe('Short rest · All back');
    expect(recoverySummary(resource({ on: 'dawn', amount: { kind: 'fixed', amount: 2 } }, true), t)).toBe(
      'Dawn · 2 back · Any amount at once',
    );
    expect(recoverySummary(resource({ on: 'longRest', amount: { kind: 'entered' }, onShortRest: 4 }), t)).toBe(
      'Long rest · Amount you enter · 4 on a short rest',
    );
    expect(recoverySummary(resource({ on: 'manual' }), t)).toBe('By hand');
  });
});

describe('initiativeBackText', () => {
  it('says what an initiative roll gives back with none left', () => {
    expect(initiativeBackText(4, t)).toBe('4 back on initiative with none left');
    expect(initiativeBackText('all', t)).toBe('All back on initiative with none left');
  });
});

describe('restFieldLabel', () => {
  it('labels each rest field', () => {
    expect(restFieldLabel({ key: 'hitDie:d8', kind: 'hitDie', die: 'd8', left: 3 }, t)).toBe('d8 to spend, 3 left');
    expect(restFieldLabel({ key: 'hitPoints', kind: 'hitPoints' }, t)).toBe('HP regained');
    expect(
      restFieldLabel(
        { key: 'resource:r', kind: 'resource', resource: resource({ on: 'dawn', amount: { kind: 'entered' } }) },
        t,
      ),
    ).toBe('Wand regained');
  });
});
