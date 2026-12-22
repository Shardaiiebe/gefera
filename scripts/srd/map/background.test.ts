import { describe, expect, it } from 'vitest';
import type { RawBackground } from '../source';
import { mapBackground, mapBackgroundFeature } from './background';

const ref = (index: string, name = index) => ({ index, name });
const strings = (...values: string[]) => ({ choose: 1, from: { options: values.map((value) => ({ string: value })) } });

const acolyte: RawBackground = {
  index: 'acolyte',
  name: 'Acolyte',
  starting_proficiencies: [ref('skill-insight', 'Skill: Insight'), ref('skill-religion', 'Skill: Religion')],
  language_options: { choose: 2 },
  starting_equipment: [{ equipment: ref('pouch', 'Pouch'), quantity: 1 }],
  starting_gold: { quantity: 15, unit: 'gp' },
  feature: { name: 'Shelter of the Faithful', desc: ['You find shelter.'] },
  personality_traits: strings('I idolize a hero.', 'I see omens.'),
  ideals: {
    choose: 1,
    from: {
      options: [
        { desc: 'Tradition. Keep it.', alignments: [ref('lawful-good'), ref('lawful-neutral'), ref('lawful-evil')] },
        { desc: 'Charity. Help.', alignments: [ref('lawful-good'), ref('neutral-good'), ref('chaotic-good')] },
        { desc: 'Aspiration. Prove it.', alignments: [ref('lawful-good'), ref('neutral'), ref('chaotic-evil')] },
      ],
    },
  },
  bonds: strings('A relic.'),
  flaws: strings('I judge harshly.'),
};

const proficiencies = new Map(
  ['insight', 'religion'].map((skill) => [
    `skill-${skill}`,
    { index: `skill-${skill}`, type: 'Skills', name: `Skill: ${skill}`, reference: ref(skill) },
  ]),
);

describe('mapBackground', () => {
  it('writes facts, starting equipment, coins and roll tables', () => {
    expect(mapBackground(acolyte, proficiencies)).toMatchObject({
      id: 'srd-5.1:background:acolyte',
      facts: [
        { label: 'Skill Proficiencies', value: 'Insight, Religion' },
        { label: 'Languages', value: 'Two of your choice' },
        { label: 'Equipment', value: 'Pouch and 15 gp' },
      ],
      startingEquipment: [{ name: 'Pouch', item: 'pouch', quantity: 1 }],
      startingCoins: { cp: 0, sp: 0, ep: 0, gp: 15, pp: 0 },
      text: [
        {
          kind: 'table',
          header: ['d2', 'Personality Trait'],
          rows: [
            ['1', 'I idolize a hero.'],
            ['2', 'I see omens.'],
          ],
        },
        {
          kind: 'table',
          header: ['d3', 'Ideal'],
          rows: [
            ['1', 'Tradition. Keep it. (Lawful)'],
            ['2', 'Charity. Help. (Good)'],
            ['3', 'Aspiration. Prove it. (Any)'],
          ],
        },
        { header: ['d1', 'Bond'] },
        { header: ['d1', 'Flaw'] },
      ],
    });
  });

  it('grants the skills, the language picks and the background feature', () => {
    expect(mapBackground(acolyte, proficiencies).effects).toEqual([
      { kind: 'proficiency', type: 'skill', skill: 'insight' },
      { kind: 'proficiency', type: 'skill', skill: 'religion' },
      { kind: 'choose', id: 'languages', count: { kind: 'fixed', value: 2 }, of: { type: 'language', from: 'any' } },
      { kind: 'feature', feature: 'acolyte-shelter-of-the-faithful' },
    ]);
  });
});

describe('mapBackgroundFeature', () => {
  it('makes the background feature a feature owned by the background', () => {
    expect(mapBackgroundFeature(acolyte)).toMatchObject({
      id: 'srd-5.1:feature:acolyte-shelter-of-the-faithful',
      name: 'Shelter of the Faithful',
      owner: { type: 'background', slug: 'acolyte' },
      level: null,
      parent: null,
    });
  });
});
