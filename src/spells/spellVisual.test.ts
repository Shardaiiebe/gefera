import { describe, expect, it } from 'vitest';
import { DAMAGE_TYPES } from '@/domain/creature';
import { badgeParts, castingKind, damageParts, damageTypesOf, shortRange, spellDamageTypes, spellDoes, unknownDamageText } from './spellVisual';
import { TEST_SPELLS as spells, testSpell as spell } from './testSpells';

describe('castingKind', () => {
  it.each([
    ['1 action', 'action'],
    ['1 bonus action', 'bonus'],
    ['1 reaction, which you take when you are hit by an attack', 'reaction'],
    ['1 action or 8 hours', 'action'],
    ['Action', 'action'],
    ['Bonus action', 'bonus'],
    ['bonus action', 'bonus'],
    ['Reaction', 'reaction'],
    ['Reaction, when an ally falls', 'reaction'],
    ['2 actions', 'action'],
    ['Special', 'action'],
    ['1 minute', 'longer'],
    ['10 minutes', 'longer'],
    ['1 hour', 'longer'],
    ['24 hours', 'longer'],
  ] as const)('reads %s as %s', (text, kind) => {
    expect(castingKind(text)).toBe(kind);
  });

  it('reads the SRD spells', () => {
    expect(castingKind(spell('Healing Word').castingTime)).toBe('bonus');
    expect(castingKind(spell('Shield').castingTime)).toBe('reaction');
    expect(castingKind(spell('Find Familiar').castingTime)).toBe('longer');
    expect(castingKind(spell('Fire Bolt').castingTime)).toBe('action');
  });

  it('gives every test spell a kind', () => {
    for (const entry of spells) {
      expect(['action', 'bonus', 'reaction', 'longer'], entry.name).toContain(castingKind(entry.castingTime));
    }
  });
});

describe('unknownDamageText', () => {
  it.each([
    [[], 'sonic', 'sonic'],
    [[], '  sonic  ', 'sonic'],
    [[], 'damage', null],
    [[], 'Damage', null],
    [[], '', null],
    [['fire'], 'fire', null],
  ] as const)('reads %j "%s"', (types, text, shown) => {
    expect(unknownDamageText(types, text)).toBe(shown);
  });
});

describe('damageTypesOf', () => {
  it.each([
    ['fire', ['fire']],
    ['radiant or necrotic', ['radiant', 'necrotic']],
    ['force, cold, fire, lightning, necrotic or thunder', ['force', 'cold', 'fire', 'lightning', 'necrotic', 'thunder']],
    ['acid, cold, fire, lightning, or thunder', ['acid', 'cold', 'fire', 'lightning', 'thunder']],
    ['Fire or fire', ['fire']],
    ['fire damage', ['fire']],
    ['radiant/necrotic', ['radiant', 'necrotic']],
    ['fire and cold', ['fire', 'cold']],
    ['Cold, then FIRE', ['cold', 'fire']],
    ['thunder or acid and thunder', ['thunder', 'acid']],
    ['fiery', []],
    ['damage', []],
    ['', []],
  ])('reads "%s"', (text, types) => {
    expect(damageTypesOf(text)).toEqual(types);
  });

  it('reads every test spell roll that names a known type', () => {
    for (const entry of spells) {
      for (const roll of entry.damage?.rolls ?? []) {
        const named = DAMAGE_TYPES.filter((type) => roll.type.includes(type));
        expect(damageTypesOf(roll.type).sort(), `${entry.name}: ${roll.type}`).toEqual(named);
      }
    }
  });
});

describe('spellDamageTypes', () => {
  it.each([
    ['Flame Strike', ['fire', 'radiant']],
    ['Spirit Guardians', ['radiant', 'necrotic']],
    ['Prism Shards', ['fire', 'cold', 'lightning', 'necrotic', 'radiant', 'force']],
    ['Rime Peal', ['cold', 'bludgeoning', 'thunder']],
    ["Hunter's Mark", []],
    ['Cure Wounds', []],
  ])('gives %s its types', (name, types) => {
    expect(spellDamageTypes(spell(name))).toEqual(types);
  });

  it('lists a type once', () => {
    expect(spellDamageTypes({ damage: { rolls: [{ type: 'fire' }, { type: 'fire or cold' }] } })).toEqual(['fire', 'cold']);
  });
});

describe('spellDoes', () => {
  it.each([
    ['Flame Strike', ['damage']],
    ['Rime Peal', ['damage', 'conditions']],
    ['Cure Wounds', ['healing']],
    ['Hold Person', ['conditions']],
    ['Find Familiar', ['utility']],
    ['Bless', ['utility']],
    ["Hunter's Mark", ['damage']],
    ['Hollow Echo', ['damage']],
  ])('says what %s does', (name, does) => {
    expect(spellDoes(spell(name))).toEqual(does);
  });

  it('counts an empty condition list as none', () => {
    expect(spellDoes({ school: 'evocation', conditions: [] })).toEqual(['utility']);
  });
});

describe('damageParts', () => {
  it('colours the physical types alike and draws untyped damage in the text colour', () => {
    expect(damageParts(['slashing', 'cold'])).toEqual([
      { icon: 'damage.slashing', colour: 'var(--color-damage-physical)' },
      { icon: 'damage.cold', colour: 'var(--color-damage-cold)' },
    ]);
    expect(damageParts([])).toEqual([{ icon: 'does.damage', colour: 'var(--color-text)' }]);
  });
});

describe('badgeParts', () => {
  it('splits Flame Strike into fire and radiant', () => {
    expect(badgeParts(spell('Flame Strike'))).toEqual([
      { icon: 'damage.fire', colour: 'var(--color-damage-fire)' },
      { icon: 'damage.radiant', colour: 'var(--color-damage-radiant)' },
    ]);
  });

  it('gives Prism Shards six parts', () => {
    expect(badgeParts(spell('Prism Shards')).map((part) => part.icon)).toEqual([
      'damage.fire',
      'damage.cold',
      'damage.lightning',
      'damage.necrotic',
      'damage.radiant',
      'damage.force',
    ]);
  });

  it('shows damage before the condition on Rime Peal', () => {
    expect(badgeParts(spell('Rime Peal')).map((part) => part.icon)).toEqual([
      'damage.cold',
      'damage.bludgeoning',
      'damage.thunder',
    ]);
  });

  it('shares the physical colour across bludgeoning, piercing and slashing', () => {
    const parts = badgeParts({
      school: 'conjuration',
      damage: { rolls: [{ type: 'bludgeoning' }, { type: 'piercing' }, { type: 'slashing' }] },
    });
    expect(parts).toEqual([
      { icon: 'damage.bludgeoning', colour: 'var(--color-damage-physical)' },
      { icon: 'damage.piercing', colour: 'var(--color-damage-physical)' },
      { icon: 'damage.slashing', colour: 'var(--color-damage-physical)' },
    ]);
  });

  it('shows the damage glyph in the text colour when no roll names a known type', () => {
    const untyped = [{ icon: 'does.damage', colour: 'var(--color-text)' }];
    expect(badgeParts(spell("Hunter's Mark"))).toEqual(untyped);
    expect(badgeParts(spell('Hollow Echo'))).toEqual(untyped);
  });

  it('lets typed rolls win over untyped ones', () => {
    expect(badgeParts({ school: 'evocation', damage: { rolls: [{ type: 'damage' }, { type: 'cold' }] } })).toEqual([
      { icon: 'damage.cold', colour: 'var(--color-damage-cold)' },
    ]);
  });

  it('shows healing for Cure Wounds', () => {
    expect(badgeParts(spell('Cure Wounds'))).toEqual([{ icon: 'does.healing', colour: 'var(--color-healing)' }]);
  });

  it('shows temporary hit points in their own colour, and damage first when a spell has both', () => {
    expect(badgeParts(spell('False Life'))).toEqual([{ icon: 'does.healing', colour: 'var(--color-temp-hp)' }]);
    expect(badgeParts(spell('Marrow Siphon'))).toEqual([{ icon: 'damage.necrotic', colour: 'var(--color-damage-necrotic)' }]);
  });

  it('shows the first condition in the accent colour', () => {
    expect(badgeParts(spell('Hold Person'))).toEqual([{ icon: 'condition.paralyzed', colour: 'var(--color-accent)' }]);
    expect(badgeParts({ school: 'enchantment', conditions: ['prone', 'charmed'] })).toEqual([
      { icon: 'condition.prone', colour: 'var(--color-accent)' },
    ]);
  });

  it('falls back to the school in muted grey', () => {
    expect(badgeParts(spell('Bless'))).toEqual([{ icon: 'school.enchantment', colour: 'var(--color-text-muted)' }]);
    expect(badgeParts(spell('Find Familiar'))).toEqual([{ icon: 'school.conjuration', colour: 'var(--color-text-muted)' }]);
  });
});

describe('shortRange', () => {
  it.each([
    ['60 feet', { kind: 'feet', feet: 60 }],
    ['5 feet', { kind: 'feet', feet: 5 }],
    ['Self', { kind: 'self', feet: null }],
    ['Self (15-foot radius)', { kind: 'self', feet: 15 }],
    ['Self (60-foot cone)', { kind: 'self', feet: 60 }],
    ['Self (10-foot-radius sphere)', { kind: 'self', feet: 10 }],
    ['Self (100-foot line)', { kind: 'self', feet: 100 }],
    ['Touch', { kind: 'touch' }],
    ['1 mile', { kind: 'text', text: '1 mile' }],
    ['500 miles', { kind: 'text', text: '500 miles' }],
    ['Self (5-mile radius)', { kind: 'text', text: 'Self (5-mile radius)' }],
    ['Sight', { kind: 'text', text: 'Sight' }],
    ['Unlimited', { kind: 'text', text: 'Unlimited' }],
    ['Special', { kind: 'text', text: 'Special' }],
  ])('reads %s', (range, expected) => {
    expect(shortRange(range)).toEqual(expected);
  });

  it('reads Spirit Guardians as self with 15 feet', () => {
    expect(shortRange(spell('Spirit Guardians').range)).toEqual({ kind: 'self', feet: 15 });
  });
});
