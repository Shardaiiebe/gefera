import { describe, expect, it } from 'vitest';
import { characterNavHref, navCurrentFor, navSectionFor } from './navSection';

describe('navSectionFor', () => {
  it.each([
    ['/', 'campaigns'],
    ['/campaign', 'campaigns'],
    ['/campaign/', 'campaigns'],
    ['/character', 'character'],
    ['/character/', 'character'],
    ['/ally', 'character'],
    ['/ally/', 'character'],
    ['/ally/other', null],
    ['/companion', 'character'],
    ['/companion/', 'character'],
    ['/settings', 'settings'],
    ['/settings/', 'settings'],
    ['/settings/other', null],
    ['/library', 'settings'],
    ['/library/', 'settings'],
    ['/library/other', null],
    ['/elsewhere', null],
    ['/characters', null],
    ['/campaign/other', null],
    ['/creation', 'campaigns'],
    ['/creation/', 'campaigns'],
    ['/party', 'campaigns'],
    ['/party-member/', 'campaigns'],
    ['/party/other', null],
    ['/places', 'campaigns'],
    ['/place/', 'campaigns'],
    ['/place/other', null],
    ['/notes', 'campaigns'],
    ['/notes/other', null],
  ])('maps %s to %s', (pathname, section) => {
    expect(navSectionFor(pathname)).toBe(section);
  });
});

describe('navCurrentFor', () => {
  it.each([
    ['campaigns', '/', 'page'],
    ['campaigns', '/campaign', 'true'],
    ['campaigns', '/campaign/', 'true'],
    ['campaigns', '/creation', 'true'],
    ['campaigns', '/party', 'true'],
    ['campaigns', '/party-member', 'true'],
    ['campaigns', '/places', 'true'],
    ['campaigns', '/place', 'true'],
    ['campaigns', '/notes', 'true'],
    ['character', '/creation', undefined],
    ['campaigns', '/character', undefined],
    ['character', '/character', 'page'],
    ['character', '/ally', 'true'],
    ['campaigns', '/ally', undefined],
    ['character', '/companion', 'true'],
    ['character', '/character/', 'page'],
    ['character', '/', undefined],
    ['character', '/campaign', undefined],
    ['campaigns', '/elsewhere', undefined],
    ['settings', '/settings', 'page'],
    ['settings', '/settings/', 'page'],
    ['settings', '/library', 'true'],
    ['campaigns', '/library', undefined],
    ['settings', '/', undefined],
    ['campaigns', '/settings', undefined],
    ['character', '/settings', undefined],
  ] as const)('marks %s on %s as %s', (section, pathname, current) => {
    expect(navCurrentFor(section, pathname)).toBe(current);
  });
});

describe('characterNavHref', () => {
  it('opens the empty state without a remembered character', () => {
    expect(characterNavHref(null, 'checking')).toBe('/character');
  });

  it('opens the remembered character while checking and when it exists', () => {
    expect(characterNavHref('abc', 'checking')).toBe('/character?id=abc');
    expect(characterNavHref('abc', 'exists')).toBe('/character?id=abc');
  });

  it('opens the empty state when the character is gone', () => {
    expect(characterNavHref('abc', 'gone')).toBe('/character');
  });
});
