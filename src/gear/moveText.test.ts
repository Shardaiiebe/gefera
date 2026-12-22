import { describe, expect, it } from 'vitest';
import { i18n } from '@/i18n/i18n';
import { coinDestinationText, destinationText } from './moveText';

const t = i18n.t;

describe('destinationText', () => {
  it('words each kind of destination', () => {
    expect(destinationText({ kind: 'self', holder: { kind: 'character', id: 'v' }, name: 'Veylan', heldBy: null }, t)).toBe(
      'On Veylan',
    );
    expect(destinationText({ kind: 'self', holder: { kind: 'place', id: 'i' }, name: 'Inn', heldBy: null }, t)).toBe(
      'At Inn',
    );
    expect(
      destinationText({ kind: 'container', holder: { kind: 'container', id: 'b' }, name: 'Backpack', heldBy: null }, t),
    ).toBe('In Backpack');
    expect(
      destinationText({ kind: 'container', holder: { kind: 'container', id: 'c' }, name: 'Chest', heldBy: { kind: 'place', name: 'Inn' } }, t),
    ).toBe('In Chest at Inn');
    expect(
      destinationText(
        {
          kind: 'container',
          holder: { kind: 'container', id: 'q' },
          name: 'Quiver',
          heldBy: { kind: 'character', name: 'Hesk' },
        },
        t,
      ),
    ).toBe('In Quiver on Hesk');
    expect(destinationText({ kind: 'character', holder: { kind: 'character', id: 'm' }, name: 'Hesk', heldBy: null }, t)).toBe(
      'Give to Hesk',
    );
    expect(destinationText({ kind: 'place', holder: { kind: 'place', id: 's' }, name: 'Ship', heldBy: null }, t)).toBe(
      'Leave at Ship',
    );
  });
});

describe('coinDestinationText', () => {
  it('gives to a character and leaves at a place', () => {
    expect(coinDestinationText({ holder: { kind: 'character', id: 'm' }, name: 'Hesk' }, t)).toBe('Give to Hesk');
    expect(coinDestinationText({ holder: { kind: 'place', id: 'i' }, name: 'Inn' }, t)).toBe('Leave at Inn');
  });
});
