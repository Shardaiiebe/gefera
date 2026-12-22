import { describe, expect, it } from 'vitest';
import { CLASS_DEFAULTS } from './classDefaults';

const CLASSES = [
  'barbarian',
  'bard',
  'cleric',
  'druid',
  'fighter',
  'monk',
  'paladin',
  'ranger',
  'rogue',
  'sorcerer',
  'warlock',
  'wizard',
];

function progressionOf(slug: string) {
  const progression = CLASS_DEFAULTS[slug];
  if (progression === undefined) {
    throw new Error(`No progression for ${slug}.`);
  }
  return progression;
}

describe('CLASS_DEFAULTS', () => {
  it('holds the twelve SRD classes', () => {
    expect(Object.keys(CLASS_DEFAULTS)).toEqual(CLASSES);
  });

  it('gives the cleric its saves, proficiencies, skill choice, spellcasting and starting gold', () => {
    const cleric = progressionOf('cleric');

    expect(cleric.saves).toEqual(['wis', 'cha']);
    expect(cleric.proficiencies).toEqual([
      { kind: 'proficiency', type: 'armor', armor: 'light' },
      { kind: 'proficiency', type: 'armor', armor: 'medium' },
      { kind: 'proficiency', type: 'armor', armor: 'shield' },
      { kind: 'proficiency', type: 'weapon', weapon: 'simple' },
      {
        kind: 'choose',
        id: 'skills',
        count: { kind: 'fixed', value: 2 },
        of: { type: 'skill', from: ['history', 'insight', 'medicine', 'persuasion', 'religion'] },
      },
    ]);
    expect(cleric.multiclass.prerequisites).toEqual([[{ ability: 'wis', min: 13 }]]);
    expect(cleric.spellcasting).toMatchObject({
      ability: 'wis',
      factor: 'full',
      startsAt: 1,
      list: 'cleric',
      spellsKnown: null,
      prepares: 'abilityPlusLevel',
      ritual: true,
      focus: 'a holy symbol',
    });
    expect(cleric.spellcasting?.cantripsKnown?.slice(0, 4)).toEqual([3, 3, 3, 4]);
    expect(cleric.subclassLevel).toBe(1);
    expect(cleric.startingGold).toEqual({ dice: '5d4', times: 10 });
  });

  it('places ability score improvements and the subclass by class', () => {
    const asi = Object.fromEntries(CLASSES.map((slug) => [slug, progressionOf(slug).asiLevels]));
    const subclass = Object.fromEntries(CLASSES.map((slug) => [slug, progressionOf(slug).subclassLevel]));

    expect(asi).toMatchObject({ fighter: [4, 6, 8, 12, 14, 16, 19], rogue: [4, 8, 10, 12, 16, 19], wizard: [4, 8, 12, 16, 19] });
    expect(subclass).toEqual({
      barbarian: 3,
      bard: 3,
      cleric: 1,
      druid: 2,
      fighter: 3,
      monk: 3,
      paladin: 3,
      ranger: 3,
      rogue: 3,
      sorcerer: 1,
      warlock: 1,
      wizard: 2,
    });
  });

  it('starts half casters at level 2 without cantrips, and keeps every table at 20 levels', () => {
    expect(progressionOf('paladin').spellcasting).toMatchObject({ factor: 'half', startsAt: 2, cantripsKnown: null });
    expect(progressionOf('ranger').spellcasting).toMatchObject({ factor: 'half', startsAt: 2, cantripsKnown: null });
    expect(progressionOf('warlock').spellcasting).toMatchObject({ factor: 'pact', prepares: null });
    for (const slug of CLASSES) {
      const spellcasting = progressionOf(slug).spellcasting;
      for (const table of [spellcasting?.cantripsKnown, spellcasting?.spellsKnown]) {
        expect(table === null || table === undefined || table.length === 20).toBe(true);
      }
    }
  });
});
