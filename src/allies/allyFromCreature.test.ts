import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseAllyForm } from '@/domain/allyInput';
import type { CreatureAttack } from '@/domain/creature';
import type { CreatureEntry } from '@/domain/pack';
import { parsePack } from '@/domain/packSchema';
import { testCreature } from '@/domain/testPacks';
import { i18n } from '@/i18n/i18n';
import { allyFormFromCreature, hasFixedNumbers } from './allyFromCreature';

const t = i18n.t;
const wolf = testCreature();
const bite = wolf.attacks[0] as CreatureAttack;

function srdCreature(slug: string): CreatureEntry {
  const result = parsePack(readFileSync('public/packs/srd-5.1.json', 'utf8'));
  if (!result.ok) {
    throw new Error(`The SRD pack is ${result.reason}.`);
  }
  const creature = result.pack.entries.creatures.find((entry) => entry.id === `srd-5.1:creature:${slug}`);
  if (creature === undefined) {
    throw new Error(`No ${slug} in the SRD pack.`);
  }
  return creature;
}

describe('hasFixedNumbers', () => {
  it('takes printed numbers and numbers without terms', () => {
    expect(hasFixedNumbers(wolf)).toBe(true);
    expect(hasFixedNumbers({ ...wolf, armorClass: { value: { base: 13, plus: [] }, note: null } })).toBe(true);
  });

  it('refuses a creature with any number that follows an owner', () => {
    const primal = { base: 13, plus: [{ kind: 'proficiencyBonus' as const }] };
    expect(hasFixedNumbers({ ...wolf, armorClass: { value: primal, note: null } })).toBe(false);
    expect(hasFixedNumbers({ ...wolf, hitPoints: { average: { base: 30, plus: [{ kind: 'spellLevel', above: 2, times: 10 }] }, dice: null } })).toBe(false);
    expect(hasFixedNumbers({ ...wolf, hitPoints: { average: 5, dice: { die: 'd8', count: { base: 0, plus: [{ kind: 'classLevel' }] } } } })).toBe(false);
    expect(hasFixedNumbers({ ...wolf, attacks: [{ ...bite, toHit: { base: 0, plus: [{ kind: 'spellAttack' }] } }] })).toBe(false);
    expect(hasFixedNumbers({ ...wolf, attacks: [{ ...bite, damage: [{ dice: '1d8', bonus: primal, type: 'force' }] }] })).toBe(false);
  });
});

describe('allyFormFromCreature', () => {
  it('fills in a Giant Eagle from the SRD', () => {
    const text = allyFormFromCreature(srdCreature('giant-eagle'), t);
    expect(text).toEqual({
      name: 'Giant Eagle',
      maxHitPoints: '26',
      armorClass: '13',
      initiativeBonus: '3',
      speed: '10 ft, fly 80 ft',
      attacks: [
        { key: 0, name: 'Beak', toHit: '5', damage: '1d6 + 3 piercing' },
        { key: 1, name: 'Talons', toHit: '5', damage: '2d6 + 3 slashing' },
      ],
      nextAttackKey: 2,
      about: [
        'Large beast, challenge 1',
        'Alignment: neutral good',
        'Skills: Perception +4',
        'Senses: passive Perception 14',
        "Languages: Giant Eagle, understands Common and Auran but can't speak them",
        '',
        'Keen Sight. The eagle has advantage on Wisdom (Perception) checks that rely on sight.',
        '',
        'Actions',
        'Multiattack. The eagle makes two attacks: one with its beak and one with its talons.',
      ].join('\n'),
    });
    expect(parseAllyForm(text).ok).toBe(true);
  });

  it("puts an attack's prose in its damage when it fits, else in About", () => {
    const short = allyFormFromCreature({ ...wolf, attacks: [{ ...bite, text: 'Target: one creature.' }] }, t);
    expect(short.attacks[0]?.damage).toBe('2d4 + 2 piercing. Target: one creature.');
    expect(short.about).not.toContain('Bite.');
    const long = allyFormFromCreature(wolf, t);
    expect(long.attacks[0]?.damage).toBe('2d4 + 2 piercing');
    expect(long.about).toContain(`Actions\nBite. ${bite.text ?? ''}`);
    const none = allyFormFromCreature({ ...wolf, attacks: [{ ...bite, damage: [], text: 'The target is restrained.' }] }, t);
    expect(none.attacks[0]?.damage).toBe('The target is restrained.');
  });

  it('names uses, leaves out empty groups and words every damage part', () => {
    const web = { ...bite, name: 'Web', text: null, uses: { kind: 'recharge' as const, min: 5 }, damage: [{ dice: '1d6', bonus: 0, type: 'fire' }, { dice: null, bonus: 1, type: 'poison' }] };
    const text = allyFormFromCreature(
      { ...wolf, traits: [], attacks: [web], actions: [{ name: 'Leap', text: 'It jumps.', uses: { kind: 'perDay', count: 1 }, timing: 'bonusAction' }] },
      t,
    );
    expect(text.attacks).toEqual([{ key: 0, name: 'Web · Recharge 5-6', toHit: '4', damage: '1d6 fire plus 1 poison' }]);
    expect(text.about).toBe(
      ['Medium beast, challenge 1/4', 'Alignment: unaligned', 'Skills: Perception +3, Stealth +4', 'Senses: passive Perception 13', 'Languages: None', '', 'Bonus actions', 'Leap · 1 per day. It jumps.'].join('\n'),
    );
  });

  it('cuts a long name to the name limit and keeps a negative initiative', () => {
    const text = allyFormFromCreature({ ...wolf, name: 'x'.repeat(150), scores: { ...wolf.scores, dex: 8 } }, t);
    expect(text.name).toBe('x'.repeat(100));
    expect(text.initiativeBonus).toBe('-1');
  });

  it('starts with at most the attacks an ally can hold and puts the rest in About in full', () => {
    const many = Array.from({ length: 25 }, (_, index) => ({ ...bite, name: `Bite ${String(index)}`, text: index === 24 ? 'The target is grappled.' : null }));
    const text = allyFormFromCreature({ ...wolf, attacks: many }, t);
    expect(text.attacks).toHaveLength(20);
    expect(text.about).not.toContain('Bite 19.');
    expect(text.about).toContain(
      [
        'Actions',
        'Bite 20. Melee attack · +4 to hit · reach 5 ft · 2d4 + 2 piercing',
        'Bite 21. Melee attack · +4 to hit · reach 5 ft · 2d4 + 2 piercing',
        'Bite 22. Melee attack · +4 to hit · reach 5 ft · 2d4 + 2 piercing',
        'Bite 23. Melee attack · +4 to hit · reach 5 ft · 2d4 + 2 piercing',
        'Bite 24. Melee attack · +4 to hit · reach 5 ft · 2d4 + 2 piercing. The target is grappled.',
      ].join('\n'),
    );
    expect(parseAllyForm(text).ok).toBe(true);
  });
});
