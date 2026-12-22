import { describe, expect, it } from 'vitest';
import { CREATURE_CONDITIONS, DAMAGE_TYPES } from '@/domain/creature';
import { SPELL_SCHOOLS } from '@/domain/pack';
import { GAME_ICON_LIST, gameIconsModule, iconPathData, usedArtists } from './game-icons';

const svg = (...paths: string[]) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${paths.map((path) => `<path ${path}/>`).join('')}</svg>`;
const BACKGROUND = 'd="M0 0h512v512H0z"';

describe('iconPathData', () => {
  it('drops the background square and keeps the icon path', () => {
    expect(iconPathData(svg(BACKGROUND, 'fill="#fff" d="M256 16c-52.5 252.6z"'))).toBe('M256 16c-52.5 252.6z');
  });

  it('joins several icon paths with a space', () => {
    expect(iconPathData(svg(BACKGROUND, 'fill="#fff" d="M1 2h3z"', 'fill="#fff" d="M4 5v6z"'))).toBe('M1 2h3z M4 5v6z');
  });

  it('refuses a file without the background square first', () => {
    expect(() => iconPathData(svg('fill="#fff" d="M1 2h3z"'))).toThrow(/background/);
  });

  it('refuses a file with only the background square', () => {
    expect(() => iconPathData(svg(BACKGROUND))).toThrow(/No icon path/);
  });

  it('refuses path data with other characters', () => {
    expect(() => iconPathData(svg(BACKGROUND, 'd="M1 2h3z&quot;"'))).toThrow(/unexpected characters/);
  });

  it('refuses elements other than paths', () => {
    expect(() => iconPathData('<svg><path d="M0 0h512v512H0z"/><g transform="x"><path d="M1 2z"/></g></svg>')).toThrow(/<g>/);
  });
});

describe('usedArtists', () => {
  it('names the artists used in the credit order', () => {
    expect(usedArtists(['sbed', 'lorc', 'sbed'])).toEqual(['Lorc', 'Sbed']);
  });
});

describe('gameIconsModule', () => {
  it('writes the keys, the paths, the credits and the licence', () => {
    const source = gameIconsModule([['damage.fire', 'M1 2z']], ['Sbed']);
    expect(source).toContain('from game-icons.net');
    expect(source).toContain('GAME_ICON_LIST in scripts/game-icons.ts');
    expect(source).toContain('CC BY 3.0: https://creativecommons.org/licenses/by/3.0/');
    expect(source).toContain("  | 'damage.fire';");
    expect(source).toContain("  'damage.fire': 'M1 2z',");
    expect(source).toContain("export const GAME_ICON_ARTISTS = ['Sbed'] as const;");
  });
});

describe('GAME_ICON_LIST', () => {
  const keys = GAME_ICON_LIST.map(([key]) => key);

  it('has no key twice', () => {
    expect(new Set(keys).size).toBe(keys.length);
  });

  it.each([
    ['damage', DAMAGE_TYPES],
    ['condition', CREATURE_CONDITIONS],
    ['school', SPELL_SCHOOLS],
  ] as const)('has a %s icon for every id the app uses', (group, ids) => {
    expect(keys.filter((key) => key.startsWith(`${group}.`))).toEqual(ids.map((id) => `${group}.${id}`));
  });
});
