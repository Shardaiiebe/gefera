import { describe, expect, it } from 'vitest';
import type { SpellEntry } from '@/domain/pack';
import { i18n } from '@/i18n/i18n';
import { spellLineAt, type SpellLineContext } from '@/rules/spellLine';
import {
  bareLine,
  castingTimeText,
  checkText,
  componentsOf,
  damageTypeNames,
  durationText,
  effectLines,
  sameRowDetails,
  shortRangeText,
  spellDetails,
  spellEffectLines,
  type SpellCheck,
} from './spellDetails';
import { spellLinePieces, type SpellLineSource } from './spellLineText';
import { testSpell as spell } from './testSpells';

const t = i18n.t;

const context = (overrides: Partial<SpellLineContext> = {}): SpellLineContext => ({
  attack: 7,
  dc: 15,
  modifier: 4,
  characterLevel: 5,
  bonus: { each: 0, once: 0 },
  adeptTypes: [],
  baseLevel: 1,
  higherSlots: true,
  healBonus: { flat: 0, perLevel: 0 },
  maxHealDice: false,
  ...overrides,
});

const source = (entry: SpellEntry, overrides: Partial<SpellLineContext> = {}): SpellLineSource => ({
  data: entry,
  context: context({ baseLevel: entry.level, ...overrides }),
  freeCastLevels: new Map(),
  fixedLevel: null,
  range: entry.range,
});

const atBase = (entry: SpellEntry, overrides: Partial<SpellLineContext> = {}) => spellLineAt(entry, context(overrides), entry.level);

const damage = (dice: string, types: string[], modifier = 0, plusModifier = false) => ({ kind: 'damage', dice, modifier, plusModifier, types, otherType: null });
const check = (of: SpellCheck) => ({ kind: 'check', check: of });

describe('spellDetails', () => {
  it('reads a save spell from the entry alone: dice as written, the save without a DC', () => {
    expect(spellDetails(spell('Fireball'), null)).toEqual({
      badge: [{ icon: 'damage.fire', colour: 'var(--color-damage-fire)' }],
      cast: 'action',
      items: [check({ kind: 'save', ability: 'dex', dc: null }), damage('8d6', ['fire'])],
      range: { kind: 'feet', feet: 150 },
    });
  });

  it('reads a cantrip at its base dice without a line, and at the character level with one', () => {
    expect(spellDetails(spell('Fire Bolt'), null).items).toEqual([check({ kind: 'attack', toHit: null }), damage('1d10', ['fire'])]);
    expect(spellDetails(spell('Fire Bolt'), atBase(spell('Fire Bolt'))).items).toEqual([check({ kind: 'attack', toHit: 7 }), damage('2d10', ['fire'])]);
    expect(spellDetails(spell('Eldritch Blast'), atBase(spell('Eldritch Blast'))).items).toEqual([
      check({ kind: 'attack', toHit: 7 }),
      { kind: 'count', noun: 'beam', amount: 2 },
      damage('1d10', ['force']),
    ]);
    expect(spellDetails(spell('Eldritch Blast'), null).items).not.toContainEqual(expect.objectContaining({ kind: 'count' }));
  });

  it('puts the count before the damage it multiplies', () => {
    expect(spellDetails(spell('Magic Missile'), null).items).toEqual([{ kind: 'count', noun: 'dart', amount: 3 }, damage('1d4', ['force'], 1)]);
    expect(spellDetails(spell('Scorching Ray'), null).items).toEqual([
      check({ kind: 'attack', toHit: null }),
      { kind: 'count', noun: 'ray', amount: 3 },
      damage('2d6', ['fire']),
    ]);
  });

  it('takes the healing with its modifier from a line, and marks that the modifier is added without one', () => {
    expect(spellDetails(spell('Cure Wounds'), null)).toMatchObject({
      items: [{ kind: 'heal', heal: 'hitPoints', dice: '1d8', modifier: 0, plusModifier: true }],
      range: { kind: 'touch' },
    });
    expect(spellDetails(spell('Cure Wounds'), atBase(spell('Cure Wounds'))).items).toEqual([
      { kind: 'heal', heal: 'hitPoints', dice: '1d8', modifier: 4, plusModifier: false },
    ]);
    expect(spellDetails(spell('Spiritual Weapon'), null).items).toEqual([check({ kind: 'attack', toHit: null }), damage('1d8', ['force'], 0, true)]);
    expect(spellDetails(spell('Spiritual Weapon'), atBase(spell('Spiritual Weapon'))).items).toContainEqual(damage('1d8', ['force'], 4));
    expect(spellDetails(spell('Prayer of Healing'), null).items).toEqual([{ kind: 'heal', heal: 'hitPoints', dice: '2d8', modifier: 0, plusModifier: true }]);
  });

  it('marks temporary hit points as their own heal kind', () => {
    expect(spellDetails(spell('False Life'), null).items).toEqual([{ kind: 'heal', heal: 'temporary', dice: '1d4', modifier: 4, plusModifier: false }]);
    expect(spellDetails(spell('Marrow Siphon'), null).items).toContainEqual({ kind: 'heal', heal: 'temporary', dice: null, modifier: 4, plusModifier: false });
  });

  it('keeps the attack with its damage and the save with its own', () => {
    expect(spellDetails(spell('Ray of Enfeeblement'), null).items).toEqual([check({ kind: 'attack', toHit: null }), check({ kind: 'save', ability: 'con', dc: null })]);
    expect(spellDetails(spell('Crackling Volley'), null)).toMatchObject({
      cast: 'bonus',
      items: [check({ kind: 'weaponAttack' }), damage('3d6', ['lightning']), check({ kind: 'save', ability: 'con', dc: null }), damage('1d4', ['thunder'])],
      range: { kind: 'self', feet: null },
    });
    expect(spellDetails(spell('Hold Person'), null).items).toEqual([check({ kind: 'save', ability: 'wis', dc: null }), { kind: 'condition', condition: 'paralyzed' }]);
    expect(spellDetails(spell('Hold Person'), atBase(spell('Hold Person'))).items).toEqual([check({ kind: 'save', ability: 'wis', dc: 15 }), { kind: 'condition', condition: 'paralyzed' }]);
  });

  it('gives a choice of types and untyped damage as they are', () => {
    expect(spellDetails(spell('Spirit Guardians'), null).items).toEqual([check({ kind: 'save', ability: 'wis', dc: null }), damage('3d8', ['radiant', 'necrotic'])]);
    expect(spellDetails(spell("Hunter's Mark"), null).items).toEqual([check({ kind: 'weaponAttack' }), damage('1d6', [])]);
  });
});

describe('sameRowDetails', () => {
  it('compares details built again by value', () => {
    const bolt = spell('Fire Bolt');
    expect(sameRowDetails(spellDetails(bolt, atBase(bolt)), spellDetails(bolt, atBase(bolt)))).toBe(true);
    expect(sameRowDetails(spellDetails(bolt, atBase(bolt)), spellDetails(bolt, atBase(bolt, { attack: 8 })))).toBe(false);
    expect(sameRowDetails(null, null)).toBe(true);
    expect(sameRowDetails('waiting', 'waiting')).toBe(true);
    expect(sameRowDetails(spellDetails(bolt, null), null)).toBe(false);
    expect(sameRowDetails('waiting', null)).toBe(false);
    expect(sameRowDetails(spellDetails(bolt, null), 'waiting')).toBe(false);
  });
});

describe('details text', () => {
  it('reads each check', () => {
    expect(checkText({ kind: 'attack', toHit: 8 }, t)).toBe('Attack +8');
    expect(checkText({ kind: 'attack', toHit: null }, t)).toBe('Attack');
    expect(checkText({ kind: 'weaponAttack' }, t)).toBe('On a weapon hit');
    expect(checkText({ kind: 'save', ability: 'dex', dc: null }, t)).toBe('DEX save');
    expect(checkText({ kind: 'save', ability: 'wis', dc: 15 }, t)).toBe('DC 15 WIS');
  });

  it('reads a short range', () => {
    expect(shortRangeText({ kind: 'feet', feet: 60 }, t)).toBe('60 ft');
    expect(shortRangeText({ kind: 'self', feet: null }, t)).toBe('Self');
    expect(shortRangeText({ kind: 'self', feet: 15 }, t)).toBe('Self, 15 ft');
    expect(shortRangeText({ kind: 'touch' }, t)).toBe('Touch');
    expect(shortRangeText({ kind: 'text', text: '1 mile' }, t)).toBe('1 mile');
  });

  it('names the damage types an icon stands for', () => {
    expect(damageTypeNames(['fire'], t)).toBe('Fire');
    expect(damageTypeNames(['radiant', 'necrotic'], t)).toBe('Radiant or Necrotic');
    expect(damageTypeNames([], t)).toBe('damage');
  });
});

describe('the dialog strip', () => {
  it('shortens the casting time and the duration', () => {
    expect(castingTimeText('1 action')).toBe('action');
    expect(castingTimeText('1 bonus action')).toBe('bonus action');
    expect(castingTimeText(spell('Counterspell').castingTime)).toBe('reaction');
    expect(castingTimeText('10 minutes')).toBe('10 minutes');
    expect(castingTimeText(spell('Alarm').castingTime)).toBe('1 minute');
    expect(castingTimeText(spell('Identify').castingTime)).toBe('1 minute');
    expect(castingTimeText(spell('Find Familiar').castingTime)).toBe('1 hour');
    expect(castingTimeText(spell('Spiritual Weapon').castingTime)).toBe('bonus action');
    expect(durationText('Up to 1 minute')).toBe('1 minute');
    expect(durationText('Instantaneous')).toBe('Instantaneous');
  });

  it('lists the components', () => {
    expect(componentsOf(spell('Fireball'))).toEqual(['verbal', 'somatic', 'material']);
    expect(componentsOf(spell('Counterspell'))).toEqual(['somatic']);
  });
});

describe('effectLines', () => {
  const texts = (lines: ReturnType<typeof effectLines>) => lines.map((line) => [line.icon?.kind ?? null, line.texts.join(' · ')]);

  it('puts half on save with the damage and the growth on its own line', () => {
    expect(texts(spellEffectLines(spell('Fireball'), source(spell('Fireball')), t))).toEqual([
      [null, 'DC 15 DEX'],
      ['damage', '8d6 fire · half on save'],
      [null, '+1d6 per slot level'],
    ]);
    expect(spellEffectLines(spell('Fireball'), source(spell('Fireball')), t)[1]?.icon).toEqual({ kind: 'damage', types: ['fire'] });
  });

  it('reads the entry alone without a to-hit or DC', () => {
    expect(texts(spellEffectLines(spell('Fireball'), null, t))).toEqual([
      [null, 'DEX save'],
      ['damage', '8d6 fire · half on save'],
      [null, '+1d6 per slot level'],
    ]);
    expect(texts(spellEffectLines(spell('Fire Bolt'), null, t))).toEqual([
      [null, 'Attack'],
      ['damage', '1d10 fire'],
    ]);
  });

  it('opens the damage line with the count and closes it with a one-roll bonus', () => {
    const missile = spell('Magic Missile');
    expect(texts(spellEffectLines(missile, source(missile, { bonus: { each: 0, once: 4 } }), t))).toEqual([
      ['damage', '3 darts · 1d4 + 1 force each · +4 to one dart'],
      [null, '+1 dart per slot level'],
    ]);
  });

  it('gives each condition its line and the weapon hit its own', () => {
    expect(texts(spellEffectLines(spell('Hold Person'), source(spell('Hold Person')), t))).toEqual([
      [null, 'DC 15 WIS'],
      ['condition', 'Paralysed'],
    ]);
    expect(texts(spellEffectLines(spell('Crackling Volley'), source(spell('Crackling Volley')), t))).toEqual([
      [null, 'On a weapon hit'],
      ['damage', '3d6 lightning instead of weapon damage'],
      [null, 'DC 15 CON'],
      ['damage', '1d4 thunder · half on save'],
      [null, '+1d6 lightning per slot level'],
      [null, '+1d4 thunder per slot level'],
    ]);
    expect(texts(spellEffectLines(spell('Branding Smite'), source(spell('Branding Smite')), t))).toEqual([
      [null, 'On a weapon hit'],
      ['damage', '+2d6 radiant'],
      [null, '+1d6 per slot level'],
    ]);
  });

  it('leaves half on save off a save roll without it and grows only the roll that grows', () => {
    expect(texts(spellEffectLines(spell('Ashen Touch'), source(spell('Ashen Touch')), t))).toEqual([
      [null, '+7 to hit'],
      ['damage', '2d8 necrotic'],
      [null, 'DC 15 WIS'],
      ['damage', '1d10 psychic'],
      [null, '+1d8 necrotic per slot level'],
    ]);
  });

  it('draws temporary hit points with their own heal icon', () => {
    const life = spell('False Life');
    expect(spellEffectLines(life, source(life), t)[0]?.icon).toEqual({ kind: 'heal', temporary: true });
    const cure = spell('Cure Wounds');
    expect(spellEffectLines(cure, source(cure), t)[0]?.icon).toEqual({ kind: 'heal', temporary: false });
  });

  it('keeps healing, ignored resistance and a lone count', () => {
    const cure = spell('Cure Wounds');
    expect(texts(spellEffectLines(cure, source(cure), t))).toEqual([
      ['heal', '1d8 + 4 hit points'],
      [null, '+1d8 per slot level'],
    ]);
    const adept = spellLinePieces(atBase(spell('Fireball'), { adeptTypes: ['fire'] }), t, { growth: [] });
    expect(texts(effectLines(adept, t)).at(-1)).toEqual([null, 'ignores resistance']);
    expect(texts(effectLines([{ kind: 'count', text: '3 rays' }], t))).toEqual([[null, '3 rays']]);
  });

  it('says the modifier is added where the entry alone adds it', () => {
    expect(texts(spellEffectLines(spell('Cure Wounds'), null, t))).toEqual([
      ['heal', '1d8 + modifier hit points'],
      [null, '+1d8 per slot level'],
    ]);
    expect(texts(spellEffectLines(spell('Spiritual Weapon'), null, t))).toEqual([
      [null, 'Attack'],
      ['damage', '1d8 + modifier force'],
      [null, '+1d8 per two slot levels'],
    ]);
    expect(texts(spellEffectLines(spell('Magic Missile'), null, t))[0]).toEqual(['damage', '3 darts · 1d4 + 1 force each']);
  });

  it('marks only the parts of a bare line whose roll adds the modifier', () => {
    const { line, adds } = bareLine(spell('Spiritual Weapon'));
    expect([...adds.damage]).toEqual(line.hitDamage);
    expect(adds.heal).toBe(false);
    expect(bareLine(spell('Mass Healing Word')).adds).toEqual({ damage: new Set(), heal: true });
    expect(bareLine(spell('Fireball')).adds).toEqual({ damage: new Set(), heal: false });
  });

  it('is empty for a spell whose data gives nothing', () => {
    expect(spellEffectLines(spell('Counterspell'), null, t)).toEqual([]);
  });
});
