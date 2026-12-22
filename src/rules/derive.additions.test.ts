import { describe, expect, it } from 'vitest';
import { emptyOverrides, newBuild, newCharacter, type Build } from '@/domain/character';
import type { Effect, Requirement } from '@/domain/effects';
import { libraryOf } from '@/domain/library';
import { libraryEntriesOf, type PackFile } from '@/domain/pack';
import { derive, type AutomatedCharacter } from './derive';
import { mistvaleElfEntries, ref, TEST_FEATS_RULE_ID, testItem, testName, testRulesPack } from './testLibrary';

const SCORES = { str: 16, dex: 14, con: 14, int: 10, wis: 10, cha: 8 };

function brawler(level: number, patch: Partial<Build> = {}): AutomatedCharacter {
  return {
    ...newCharacter({ id: 'brom', campaignId: 'k1', name: testName('Brom'), now: 1 }),
    build: {
      ...newBuild(SCORES),
      classes: [
        {
          class: ref('class', 'brawler'),
          subclass: null,
          levels: Array.from({ length: level }, (_, index) => ({
            characterLevel: index + 1,
            hitPoints: index === 0 ? { kind: 'max' as const } : { kind: 'average' as const },
            improvement: null,
          })),
          spellsKnown: [],
        },
      ],
      ...patch,
    },
    overrides: emptyOverrides(),
  };
}

function libraryWith(change: (pack: PackFile) => void) {
  const pack = testRulesPack();
  change(pack);
  return libraryOf(libraryEntriesOf(pack), [TEST_FEATS_RULE_ID]);
}

const wandererId = ref('race', 'wanderer').entryId;
const wanderer = { race: ref('race', 'wanderer'), subrace: null, label: null };

describe('the size', () => {
  const choosing = libraryWith((pack) => {
    pack.entries.races = pack.entries.races.map((race) =>
      race.id === wandererId
        ? {
            ...race,
            size: null,
            effects: [{ kind: 'choose', id: 'size', count: { kind: 'fixed', value: 1 }, of: { type: 'size', from: ['small', 'medium'] } }],
          }
        : race,
    );
  });

  it("is the race's, or the subrace's when it has one", () => {
    const elf = { race: ref('race', 'elf'), subrace: null, label: null };
    const library = libraryWith(() => undefined);
    expect(derive(brawler(1, { race: elf }), library, []).size).toEqual({
      value: 'medium',
      source: { id: ref('race', 'elf').entryId, name: 'Elf', level: null },
    });
    const small = libraryWith((pack) => {
      pack.entries.subraces = pack.entries.subraces.map((subrace) => ({ ...subrace, size: 'small' }));
    });
    expect(derive(brawler(1, { race: { ...elf, subrace: ref('subrace', 'high-elf') } }), small, []).size?.value).toBe('small');
    expect(derive(brawler(1), library, []).size).toBeNull();
  });

  it('is the pick of a size choice when the race sets none, and offers the listed sizes', () => {
    const key = `${wandererId}#size`;
    const open = derive(brawler(1, { race: wanderer }), choosing, []);
    expect(open.size).toBeNull();
    expect(open.choices.filter((choice) => choice.key === key)).toMatchObject([{ spec: { type: 'size' }, count: 1, picked: [], options: ['small', 'medium'] }]);

    const picked = derive(brawler(1, { race: wanderer, picks: { [key]: ['small'] } }), choosing, []);
    expect(picked.size).toEqual({ value: 'small', source: { id: wandererId, name: 'Wanderer', level: null } });
    expect(picked.choices.filter((choice) => choice.key === key)).toEqual([]);
    expect(derive(brawler(1, { race: wanderer, picks: { [key]: ['large'] } }), choosing, []).size).toBeNull();
  });
});

describe('an action that spends two resources', () => {
  const defenceId = ref('feature', 'unarmoured-defence').entryId;
  const rage = `${ref('feature', 'rage').entryId}#rage`;
  const focus = `${defenceId}#focus`;
  const withCosts = (costs: { resource: string; amount?: number }[]) =>
    libraryWith((pack) => {
      pack.entries.features = pack.entries.features.map((feature) =>
        feature.id === defenceId
          ? {
              ...feature,
              effects: [
                { kind: 'resource', id: 'focus', name: 'Focus', max: { kind: 'fixed', value: 1 }, recovery: { on: 'shortRest', amount: { kind: 'all' } } },
                { kind: 'action', type: 'bonus', name: 'Focused rage', costs },
              ],
            }
          : feature,
      );
    });
  const lineOf = (library: ReturnType<typeof libraryWith>) => derive(brawler(1), library, []).actions.find((action) => action.name === 'Focused rage');

  it('costs each resource it names, its own and those of other entries', () => {
    expect(lineOf(withCosts([{ resource: '#focus' }, { resource: 'rage#rage', amount: 2 }]))).toMatchObject({
      costs: [
        { resource: focus, amount: 1 },
        { resource: rage, amount: 2 },
      ],
      unlimited: false,
      unheld: false,
    });
  });

  it('costs nothing and is unheld when one of its resources is not held', () => {
    expect(lineOf(withCosts([{ resource: '#focus' }, { resource: 'channel-divinity#channel-divinity' }]))).toMatchObject({ costs: [], unlimited: false, unheld: true });
    expect(lineOf(withCosts([]))).toMatchObject({ costs: [], unlimited: false, unheld: false });
  });
});

describe('an action that gives back', () => {
  const defenceId = ref('feature', 'unarmoured-defence').entryId;
  const rage = `${ref('feature', 'rage').entryId}#rage`;
  const focus = `${defenceId}#focus`;
  const fixed = (value: number) => ({ kind: 'fixed' as const, value });
  const library = libraryWith((pack) => {
    pack.entries.features = pack.entries.features.map((feature) =>
      feature.id === defenceId
        ? {
            ...feature,
            effects: [
              { kind: 'resource', id: 'focus', name: 'Focus', max: fixed(9), recovery: { on: 'shortRest', amount: { kind: 'all' } } },
              {
                kind: 'action',
                type: 'free',
                name: 'Recovery',
                uses: '#focus',
                regain: { kind: 'slots', levels: { kind: 'level', divide: 2, round: 'up' }, maxLevel: fixed(5), afterShortRest: true },
              },
              {
                kind: 'action',
                type: 'action',
                name: 'Harness',
                costs: [{ resource: '#focus' }, { resource: 'rage#rage' }],
                regain: { kind: 'slots', count: 1, maxLevel: { kind: 'proficiencyBonus', divide: 2, round: 'up' } },
              },
              { kind: 'action', type: 'action', name: 'Master', regain: { kind: 'slots', of: 'pact', all: true } },
              { kind: 'action', type: 'bonus', name: 'Create', regain: { kind: 'slots', count: 1, price: { resource: '#focus', perLevel: [2, 3, 5] } } },
              { kind: 'action', type: 'bonus', name: 'Create high', regain: { kind: 'slots', count: 1, maxLevel: fixed(9), price: { resource: '#focus', perLevel: [2, 3] } } },
              { kind: 'action', type: 'action', name: 'Bolster', regain: { kind: 'slots', count: 1, maxLevel: { kind: 'rolled', die: 3 }, optional: true } },
              { kind: 'action', type: 'bonus', name: 'Convert', regain: { kind: 'fromSlot', resource: '#focus', perLevel: [1, 1, 2] } },
              { kind: 'action', type: 'bonus', name: 'Die', regain: { kind: 'resource', resource: 'rage#rage' } },
              { kind: 'action', type: 'bonus', name: 'All dice', uses: '#focus', regain: { kind: 'resource', resource: 'rage#rage', amount: 'all' } },
              { kind: 'action', type: 'bonus', name: 'Lost', regain: { kind: 'resource', resource: 'channel-divinity#channel-divinity' } },
              { kind: 'action', type: 'bonus', name: 'Lost price', regain: { kind: 'slots', count: 1, price: { resource: 'channel-divinity#channel-divinity', perLevel: [2] } } },
            ],
          }
        : feature,
    );
  });
  const actions = derive(brawler(5), library, []).actions;
  const regainOf = (name: string) => actions.find((action) => action.name === name);
  const slots = { kind: 'slots', of: 'spell', all: false, count: null, levels: null, maxLevel: 9, rolled: null, price: null, optional: false, afterShortRest: false };

  it('evaluates the values at the class level and resolves the resources', () => {
    expect(regainOf('Recovery')).toMatchObject({ costs: [{ resource: focus, amount: 1 }], unheld: false, regain: { ...slots, levels: 3, maxLevel: 5, afterShortRest: true } });
    expect(regainOf('Harness')).toMatchObject({ costs: [{ resource: focus, amount: 1 }, { resource: rage, amount: 1 }], regain: { ...slots, count: 1, maxLevel: 2 } });
    expect(regainOf('Master')?.regain).toEqual({ ...slots, of: 'pact', all: true });
    expect(regainOf('Bolster')?.regain).toEqual({ ...slots, count: 1, maxLevel: 3, rolled: 3, optional: true });
    expect(regainOf('Convert')).toMatchObject({ costs: [], unheld: false, regain: { kind: 'fromSlot', of: 'spell', resource: focus, perLevel: [1, 1, 2], afterShortRest: false } });
    expect(regainOf('Die')?.regain).toEqual({ kind: 'resource', resource: rage, amount: 1, afterShortRest: false, onInitiative: false });
    expect(regainOf('All dice')?.regain).toEqual({ kind: 'resource', resource: rage, amount: 'all', afterShortRest: false, onInitiative: false });
    expect(regainOf('Rage')?.regain).toBeNull();
  });

  it('caps the highest level of a bought slot by its price table', () => {
    expect(regainOf('Create')).toMatchObject({ unheld: false, regain: { ...slots, count: 1, maxLevel: 3, price: { resource: focus, perLevel: [2, 3, 5] } } });
    expect(regainOf('Create high')?.regain).toMatchObject({ maxLevel: 2 });
  });

  it('is unheld when the resource it gives back or pays with is not held', () => {
    expect(regainOf('Lost')).toMatchObject({ unheld: true });
    expect(regainOf('Lost price')).toMatchObject({ unheld: true });
  });

  it('marks the lines used when a short rest ends', () => {
    expect(actions.filter((action) => action.regain?.afterShortRest === true).map((action) => action.name)).toEqual(['Recovery']);
  });
});

describe('a shared resource', () => {
  const defenceId = ref('feature', 'unarmoured-defence').entryId;
  const channelId = ref('feature', 'channel-divinity').entryId;
  const shared = (brawlerMax: number, change: (pack: PackFile) => void = () => undefined) =>
    libraryWith((pack) => {
      pack.entries.features = pack.entries.features.map((feature) => {
        if (feature.id === channelId) {
          return { ...feature, effects: feature.effects.map((effect) => (effect.kind === 'resource' ? { ...effect, sharedAs: 'channel-divinity' } : effect)) };
        }
        return feature.id === defenceId
          ? {
              ...feature,
              effects: [
                {
                  kind: 'resource',
                  id: 'devotion',
                  name: 'Channel Divinity',
                  max: { kind: 'fixed', value: brawlerMax },
                  recovery: { on: 'longRest', amount: { kind: 'all' }, onShortRest: null },
                  sharedAs: 'channel-divinity',
                },
                { kind: 'action', type: 'action', name: 'Devotion', uses: '#devotion' },
              ],
            }
          : feature;
      });
      change(pack);
    });
  const multiclass = (clericLevels = 2) => {
    const character = brawler(1);
    character.build.classes.push({
      class: ref('class', 'cleric'),
      subclass: null,
      levels: Array.from({ length: clericLevels }, (_, index) => ({ characterLevel: index + 2, hitPoints: { kind: 'average' as const }, improvement: null })),
      spellsKnown: [],
    });
    return character;
  };

  it('is one row with the largest maximum, its source and recovery, which every use spends', () => {
    const sheet = derive(multiclass(), shared(3), []);
    expect(sheet.resources.filter((resource) => resource.name === 'Channel Divinity')).toMatchObject([
      { id: 'shared:channel-divinity', max: 3, source: { id: ref('class', 'brawler').entryId, level: 1 }, recovery: { on: 'longRest' } },
    ]);
    expect(sheet.actions.filter((action) => action.costs.length > 0).map((action) => [action.name, action.costs])).toEqual([
      ['Rage', [{ resource: `${ref('feature', 'rage').entryId}#rage`, amount: 1 }]],
      ['Devotion', [{ resource: 'shared:channel-divinity', amount: 1 }]],
      ['Channel Divinity: Turn Undead', [{ resource: 'shared:channel-divinity', amount: 1 }]],
    ]);
  });

  it('takes a later one that is larger', () => {
    expect(derive(multiclass(6), shared(1), []).resources.filter((resource) => resource.name === 'Channel Divinity')).toMatchObject([
      { id: 'shared:channel-divinity', max: 2, source: { id: ref('class', 'cleric').entryId, level: 2 }, recovery: { on: 'shortRest' } },
    ]);
  });

  it('keeps the first when another is no larger, and an edited maximum', () => {
    const sheet = derive(multiclass(), shared(1), []);
    expect(sheet.resources.filter((resource) => resource.name === 'Channel Divinity')).toMatchObject([{ id: 'shared:channel-divinity', max: 1, source: { level: 1 } }]);
    const edited = multiclass();
    edited.overrides.resources['shared:channel-divinity'] = 5;
    expect(derive(edited, shared(3), []).resources.filter((resource) => resource.name === 'Channel Divinity')).toMatchObject([{ max: 5, edited: true }]);
  });

  it('is a row of its own for a single class too', () => {
    expect(derive(brawler(1), shared(2), []).resources.map((resource) => [resource.id, resource.max])).toContainEqual(['shared:channel-divinity', 2]);
  });

  it('is no pool fed by its holder when the holder offers options that spend it', () => {
    const offering = shared(3, (pack) => {
      const option = pack.entries.features.find((feature) => feature.id === ref('feature', 'style-defence').entryId);
      if (option === undefined) {
        throw new Error('The test pack has Defence.');
      }
      const choice: Effect = { kind: 'choose', id: 'devout', count: { kind: 'fixed', value: 1 }, of: { type: 'feature', from: ['devout-strike'] } };
      const spend: Effect = { kind: 'action', type: 'action', uses: 'unarmoured-defence#devotion' };
      pack.entries.features = [
        ...pack.entries.features.map((feature) => (feature.id === defenceId ? { ...feature, effects: [...feature.effects, choice] } : feature)),
        { ...option, id: ref('feature', 'devout-strike').entryId, name: 'Devout strike', level: null, parent: null, effects: [spend] },
      ];
    });
    expect(derive(multiclass(), offering, []).resources.filter((resource) => resource.name === 'Channel Divinity')).toMatchObject([
      { id: 'shared:channel-divinity', max: 3, fedBy: [] },
    ]);
  });
});

describe('a repeatable feat', () => {
  const sturdyId = ref('feat', 'sturdy').entryId;
  const ropeClimberId = ref('feat', 'rope-climber').entryId;
  const repeatable = libraryWith((pack) => {
    pack.entries.feats = pack.entries.feats.map((feat) => (feat.id === ropeClimberId ? { ...feat, repeatable: true } : feat));
    pack.entries.feats = pack.entries.feats.map((feat) =>
      feat.id === sturdyId
        ? { ...feat, effects: [{ kind: 'choose', id: 'feat', count: { kind: 'fixed', value: 1 }, of: { type: 'feat', from: ['rope-climber'] } }] }
        : feat,
    );
  });
  const takes = (first: string, second: string) => {
    const character = brawler(8);
    character.build.classes[0]?.levels.forEach((level) => {
      if (level.characterLevel === 4 || level.characterLevel === 8) {
        level.improvement = { kind: 'feat', feat: ref('feat', level.characterLevel === 4 ? first : second) };
      }
    });
    return character;
  };

  it('is held once per take, and a feat choice offers it again', () => {
    const twice = derive(takes('rope-climber', 'rope-climber'), repeatable, []);
    expect(twice.features.filter((feature) => feature.id === ropeClimberId)).toHaveLength(2);
    expect(derive(takes('rope-climber', 'rope-climber'), libraryWith(() => undefined), []).features.filter((feature) => feature.id === ropeClimberId)).toHaveLength(1);

    const picking = derive(takes('rope-climber', 'sturdy'), repeatable, []);
    expect(picking.allChoices.find((choice) => choice.key === `${sturdyId}#feat`)?.options).toEqual(['rope-climber']);
    const plain = libraryWith((pack) => {
      pack.entries.feats = pack.entries.feats.map((feat) =>
        feat.id === sturdyId
          ? { ...feat, effects: [{ kind: 'choose', id: 'feat', count: { kind: 'fixed', value: 1 }, of: { type: 'feat', from: ['rope-climber'] } }] }
          : feat,
      );
    });
    expect(derive(takes('rope-climber', 'sturdy'), plain, []).allChoices.find((choice) => choice.key === `${sturdyId}#feat`)?.options).toEqual([]);
  });

  it('is not entered again by its own choice, nor by a choice that leads back to it', () => {
    const picking = (from: string[]) =>
      libraryWith((pack) => {
        pack.entries.feats = pack.entries.feats.map((feat) =>
          feat.id === ropeClimberId || feat.id === sturdyId
            ? { ...feat, repeatable: true, effects: [{ kind: 'choose', id: 'feat', count: { kind: 'fixed', value: 1 }, of: { type: 'feat', from } }] }
            : feat,
        );
      });
    const self = takes('rope-climber', 'sturdy');
    self.build.picks[`${ropeClimberId}#feat`] = ['rope-climber'];
    const sheet = derive(self, picking(['rope-climber', 'sturdy']), []);
    expect(sheet.features.filter((feature) => feature.id === ropeClimberId)).toHaveLength(1);
    expect(sheet.allChoices.find((choice) => choice.key === `${ropeClimberId}#feat`)?.options).toEqual(['sturdy']);

    const loop = takes('rope-climber', 'sturdy');
    loop.build.picks[`${ropeClimberId}#feat`] = ['sturdy'];
    loop.build.picks[`${sturdyId}#feat`] = ['rope-climber'];
    loop.build.picks[`${sturdyId}#feat#2`] = ['rope-climber'];
    loop.build.picks[`${ropeClimberId}#feat#2`] = ['sturdy'];
    const looped = derive(loop, picking(['rope-climber', 'sturdy']), []);
    expect(looped.features.filter((feature) => feature.id === ropeClimberId || feature.id === sturdyId).map((feature) => feature.id)).toEqual([
      ropeClimberId,
      sturdyId,
      sturdyId,
      ropeClimberId,
    ]);
  });
});

describe('a sense with a bonus', () => {
  const defenceId = ref('feature', 'unarmoured-defence').entryId;
  const umbral = (range: number, bonus: number) =>
    libraryWith((pack) => {
      pack.entries.features = pack.entries.features.map((feature) =>
        feature.id === defenceId ? { ...feature, effects: [{ kind: 'sense', sense: 'darkvision', range, bonus }] } : feature,
      );
    });
  const elf = { race: ref('race', 'elf'), subrace: null, label: null };
  const darkvision = (patch: Partial<Build>, library: ReturnType<typeof libraryWith>) =>
    derive(brawler(1, patch), library, []).senses.filter((sense) => sense.sense === 'darkvision');
  const defence = { id: ref('class', 'brawler').entryId, name: 'Brawler', level: 1 };

  it('adds to the range the character has from elsewhere', () => {
    expect(darkvision({ race: elf }, umbral(60, 30))).toEqual([{ sense: 'darkvision', range: 90, source: defence }]);
  });

  it('gives its own range without another, and when that is larger', () => {
    expect(darkvision({}, umbral(60, 30))).toEqual([{ sense: 'darkvision', range: 60, source: defence }]);
    expect(darkvision({ race: elf }, umbral(120, 30))).toEqual([{ sense: 'darkvision', range: 120, source: defence }]);
  });
});

describe('other speeds', () => {
  const defenceId = ref('feature', 'unarmoured-defence').entryId;
  const withSpeeds = (effects: Effect[]) =>
    libraryWith((pack) => {
      pack.entries.features = pack.entries.features.map((feature) => (feature.id === defenceId ? { ...feature, effects } : feature));
    });
  const defence = { id: ref('class', 'brawler').entryId, name: 'Brawler', level: 1 };

  it('lists the largest speed per mode with its bonuses, and one equal to the walking speed', () => {
    const library = withSpeeds([
      { kind: 'speed', mode: 'walk', bonus: { kind: 'fixed', value: 5 } },
      { kind: 'speed', mode: 'climb', set: 'walk' },
      { kind: 'speed', mode: 'fly', set: 30 },
      { kind: 'speed', mode: 'fly', set: 60 },
      { kind: 'speed', mode: 'fly', bonus: { kind: 'fixed', value: 10 }, when: 'noHeavyArmor' },
      { kind: 'speed', mode: 'swim', bonus: { kind: 'fixed', value: 10 } },
    ]);
    const sheet = derive(brawler(1), library, []);
    expect(sheet.speed.value).toBe(35);
    expect(sheet.speeds).toEqual([
      { mode: 'fly', value: 70, source: defence },
      { mode: 'climb', value: 35, source: defence },
    ]);
    const edited = brawler(1);
    edited.overrides.speed = 25;
    expect(derive(edited, library, []).speeds.find((speed) => speed.mode === 'climb')?.value).toBe(25);
  });

  it('is empty without one', () => {
    expect(derive(brawler(1), withSpeeds([]), []).speeds).toEqual([]);
  });
});

describe('immunities', () => {
  const defenceId = ref('feature', 'unarmoured-defence').entryId;
  const rageId = ref('feature', 'rage').entryId;
  const library = libraryWith((pack) => {
    pack.entries.features = pack.entries.features.map((feature) => {
      if (feature.id === defenceId) {
        return { ...feature, effects: [{ kind: 'immunity', to: 'poison' }, { kind: 'immunity', to: 'disease' }] };
      }
      return feature.id === rageId ? { ...feature, effects: [...feature.effects, { kind: 'immunity', to: 'Poison' }, { kind: 'immunity', to: 'charmed', from: 2 }] } : feature;
    });
  });
  const brawlerSource = (level: number) => ({ id: ref('class', 'brawler').entryId, name: 'Brawler', level });

  it('lists each once, from the first source, from the level it starts', () => {
    expect(derive(brawler(1), library, []).immunities).toEqual([
      { to: 'Poison', source: brawlerSource(1) },
      { to: 'disease', source: brawlerSource(1) },
    ]);
    expect(derive(brawler(2), library, []).immunities.map((immunity) => immunity.to)).toEqual(['Poison', 'charmed', 'disease']);
  });
});

describe('a bonus with one weapon', () => {
  const defenceId = ref('feature', 'unarmoured-defence').entryId;
  const dueling = libraryWith((pack) => {
    pack.entries.features = pack.entries.features.map((feature) =>
      feature.id === defenceId
        ? {
            ...feature,
            effects: [
              { kind: 'bonus', to: 'damage', value: { kind: 'fixed', value: 2 }, weapon: 'oneHandedMelee', when: 'oneWeapon' },
              { kind: 'bonus', to: 'ac', value: { kind: 'fixed', value: 1 }, when: 'oneWeapon' },
            ],
          }
        : feature,
    );
    pack.entries.magicItems = pack.entries.magicItems.map((item) =>
      item.id === ref('magic-item', 'searing-dagger').entryId
        ? { ...item, effects: [{ kind: 'bonus', to: 'damage', value: { kind: 'fixed', value: 2 }, weapon: 'thisItem', when: 'oneWeapon' }] }
        : item,
    );
  });
  const equipped = (slugs: string[]) => slugs.map((slug) => testItem(dueling, slug, 'brom', true));
  const damageWith = (name: string, slugs: string[]) =>
    derive(brawler(1), dueling, equipped(slugs)).attacks.find((attack) => attack.source.kind === 'weapon' && attack.source.name === name)?.damage
      ?.modifier;
  const rapierDamage = (slugs: string[]) => damageWith('Rapier', slugs);
  const armourClass = (slugs: string[]) => derive(brawler(1), dueling, equipped(slugs)).armorClass.value;

  // Strength +3 to melee damage, then the bonus.
  it('holds while the weapon is the only one equipped', () => {
    expect(rapierDamage(['rapier'])).toBe(5);
    expect(rapierDamage(['rapier', 'dagger'])).toBe(3);
  });

  it('holds with a shield, which is no weapon', () => {
    expect(rapierDamage(['rapier', 'shield'])).toBe(5);
  });

  it('holds for an armour class bonus and a bonus to this item only', () => {
    // Dexterity +2, then the shield's 2.
    expect(armourClass([])).toBe(12);
    expect(armourClass(['rapier'])).toBe(13);
    expect(armourClass(['rapier', 'dagger'])).toBe(12);
    expect(armourClass(['rapier', 'shield'])).toBe(15);
    expect(damageWith('Searing dagger', ['searing-dagger'])).toBe(7);
    expect(damageWith('Searing dagger', ['searing-dagger', 'dagger'])).toBe(3);
  });
});

describe('the death save', () => {
  const defenceId = ref('feature', 'unarmoured-defence').entryId;
  const blessed = libraryWith((pack) => {
    pack.entries.features = pack.entries.features.map((feature) =>
      feature.id === defenceId
        ? {
            ...feature,
            effects: [
              { kind: 'bonus', to: 'save', ability: 'con', value: { kind: 'fixed', value: 2 } },
              { kind: 'bonus', to: 'save', value: { kind: 'fixed', value: 1 } },
            ],
          }
        : feature,
    );
  });

  it('takes the save bonuses that name no ability, and no proficiency from a proficient save', () => {
    const sheet = derive(brawler(1), blessed, []);
    expect(sheet.saves.con.proficient).toBe(true);
    expect(sheet.saves.con.bonuses.map((part) => part.value)).toEqual([2, 1]);
    expect(sheet.deathSave).toEqual({ bonus: 1, bonuses: [{ source: { id: defenceId, name: 'Unarmoured Defence', level: null }, value: 1 }] });
  });
});

describe('states', () => {
  const rageId = ref('feature', 'rage').entryId;
  const raging = `${rageId}#raging`;
  const brawlerSource = (level: number) => ({ id: ref('class', 'brawler').entryId, name: 'Brawler', level });
  const defenceId = ref('feature', 'unarmoured-defence').entryId;
  const styleId = ref('feature', 'fighting-style').entryId;
  // A resistance in the rage of another feature, a dance state of its own, and a line that holds only while raging.
  const library = libraryWith((pack) => {
    pack.entries.features = pack.entries.features.map((feature) => {
      if (feature.id === defenceId) {
        return {
          ...feature,
          effects: [
            ...feature.effects,
            { kind: 'resistance', damage: 'Slashing', state: 'rage#raging' },
            { kind: 'resistance', damage: 'fire', state: 'rage#raging' },
            { kind: 'immunity', to: 'charmed', state: 'rage#raging' },
            { kind: 'immunity', to: 'Charmed', state: 'rage#raging' },
            { kind: 'speed', mode: 'fly', set: 'walk', state: 'rage#raging' },
            { kind: 'action', type: 'bonus', name: 'Frenzy', state: 'rage#raging' },
            { kind: 'action', type: 'reaction', name: 'Nowhere', starts: 'rage#calm' },
          ],
        };
      }
      if (feature.id === styleId) {
        return {
          ...feature,
          effects: [
            { kind: 'state', id: 'spell-dance', name: 'Spell Dance' },
            { kind: 'action', type: 'bonus', starts: '#spell-dance' },
            { kind: 'bonus', to: 'ac', value: { kind: 'abilityModifier', ability: 'int', min: 1 }, state: '#spell-dance' },
            { kind: 'speed', mode: 'walk', bonus: { kind: 'fixed', value: 5 }, state: '#spell-dance' },
          ],
        };
      }
      return feature;
    });
  });
  const equipped = (slugs: string[]) => slugs.map((slug) => testItem(library, slug, 'brom', true));
  const sheetOf = (states: string[], slugs: string[] = ['longsword', 'shortbow']) =>
    derive({ ...brawler(2), states }, library, equipped(slugs));
  const damageOf = (sheet: ReturnType<typeof derive>, name: string) =>
    sheet.attacks.find((attack) => attack.source.kind === 'weapon' && attack.source.name === name)?.damage?.modifier;

  it('declares every state with its source, whether it is active, and what it gives', () => {
    const calm = sheetOf([]);
    expect(calm.states).toEqual([
      {
        id: raging,
        name: 'Raging',
        source: brawlerSource(1),
        active: false,
        lasts: null,
        stop: null,
        unlessMadeFor: false,
        within: null,
        pick: null,
        form: null,
        gives: [
          { kind: 'bonus', to: 'damage', value: 2, weapon: 'strengthMelee', skill: null, ability: null },
          { kind: 'resistance', damage: 'bludgeoning' },
          { kind: 'resistance', damage: 'piercing' },
          { kind: 'resistance', damage: 'slashing' },
          { kind: 'resistance', damage: 'fire' },
          { kind: 'immunity', to: 'charmed' },
          { kind: 'speed', mode: 'fly', set: 30, bonus: 0 },
          { kind: 'action', type: 'bonus', name: 'Frenzy' },
        ],
      },
      {
        id: `${styleId}#spell-dance`,
        name: 'Spell Dance',
        source: brawlerSource(2),
        active: false,
        lasts: null,
        stop: null,
        unlessMadeFor: false,
        within: null,
        pick: null,
        form: null,
        gives: [
          { kind: 'bonus', to: 'ac', value: 1, weapon: null, skill: null, ability: null },
          { kind: 'speed', mode: 'walk', set: null, bonus: 5 },
        ],
      },
    ]);
    expect(sheetOf([raging]).states.map((state) => state.active)).toEqual([true, false]);
  });

  it('gives nothing of a state the character is not in', () => {
    const calm = sheetOf([]);
    expect(damageOf(calm, 'Longsword')).toBe(3);
    expect(calm.resistances).toEqual([]);
    expect(calm.immunities).toEqual([]);
    expect(calm.speeds).toEqual([]);
    expect(calm.armorClass.value).toBe(14);
    expect(calm.speed.value).toBe(30);
    expect(calm.actions.map((line) => [line.name, line.starts])).toEqual([
      ['Rage', raging],
      ['Nowhere', null],
      ['Fighting Style', `${styleId}#spell-dance`],
    ]);
  });

  it('adds the rage damage to Strength melee weapons, the resistances once each and the lines while raging', () => {
    const sheet = sheetOf([raging]);
    expect(damageOf(sheet, 'Longsword')).toBe(5);
    expect(damageOf(sheet, 'Shortbow')).toBe(2);
    expect(sheet.attacks.find((attack) => attack.source.kind === 'unarmed')?.damage?.modifier).toBe(6);
    expect(sheet.resistances).toEqual([
      { damage: 'bludgeoning', source: brawlerSource(1) },
      { damage: 'piercing', source: brawlerSource(1) },
      { damage: 'slashing', source: brawlerSource(1) },
      { damage: 'fire', source: brawlerSource(1) },
    ]);
    expect(sheet.immunities).toEqual([{ to: 'charmed', source: brawlerSource(1) }]);
    expect(sheet.speeds).toEqual([{ mode: 'fly', value: 30, source: brawlerSource(1) }]);
    expect(sheet.actions.map((line) => line.name)).toEqual(['Rage', 'Frenzy', 'Nowhere', 'Fighting Style']);
  });

  it("keeps a state's own when: no rage damage or resistance in heavy armour", () => {
    const sheet = sheetOf([raging], ['longsword', 'plate']);
    expect(damageOf(sheet, 'Longsword')).toBe(3);
    expect(sheet.resistances.map((resistance) => resistance.damage)).toEqual(['Slashing', 'fire']);
  });

  it('adds Intelligence, at least 1, to the armour class and 5 feet to the walking speed in the Spell Dance', () => {
    const sheet = sheetOf([`${styleId}#spell-dance`]);
    expect(sheet.armorClass).toMatchObject({ value: 15, parts: [{ kind: 'formula' }, { kind: 'ability' }, { kind: 'ability' }, { kind: 'bonus', source: 'Brawler', value: 1 }] });
    expect(sheet.speed).toEqual({ value: 35, edited: false, base: { source: null, value: 30 }, bonuses: [{ source: brawlerSource(2), value: 5 }] });
    expect(derive({ ...brawler(2, { baseScores: { ...SCORES, int: 16 } }), states: [`${styleId}#spell-dance`] }, library, []).armorClass.value).toBe(17);
  });

  it('ignores a stored state nothing declares', () => {
    const sheet = sheetOf(['gone#raging']);
    expect(sheet.states.map((state) => state.active)).toEqual([false, false]);
    expect(damageOf(sheet, 'Longsword')).toBe(3);
  });
});

describe('structured feat requirements', () => {
  const sturdyId = ref('feat', 'sturdy').entryId;
  const ropeClimberId = ref('feat', 'rope-climber').entryId;
  const requiring = (requires: Requirement) =>
    libraryWith((pack) => {
      pack.entries.subraces.push(...mistvaleElfEntries().flatMap((entry) => (entry.type === 'subrace' ? [entry.entry] : [])));
      pack.entries.feats = pack.entries.feats.map((feat) => {
        if (feat.id === ropeClimberId) {
          return { ...feat, requires };
        }
        return feat.id === sturdyId
          ? { ...feat, effects: [{ kind: 'choose', id: 'feat', count: { kind: 'fixed', value: 1 }, of: { type: 'feat', from: ['rope-climber'] } }] }
          : feat;
      });
    });
  const offered = (requires: Requirement, patch: Partial<Build> = {}) => {
    const character = brawler(4, patch);
    const fourth = character.build.classes[0]?.levels[3];
    if (fourth !== undefined) {
      fourth.improvement = { kind: 'feat', feat: ref('feat', 'sturdy') };
    }
    return derive(character, requiring(requires), []).allChoices.find((choice) => choice.key === `${sturdyId}#feat`)?.options;
  };
  const elf = { race: ref('race', 'elf'), subrace: ref('subrace', 'high-elf'), label: null };

  it('checks the race or subrace, and the size', () => {
    expect(offered({ origin: { races: ['high-elf'] } }, { race: elf })).toEqual(['rope-climber']);
    expect(offered({ origin: { races: ['elf'] } }, { race: elf })).toEqual(['rope-climber']);
    expect(offered({ origin: { races: ['dwarf'] } }, { race: elf })).toEqual([]);
    expect(offered({ origin: { races: ['dwarf'], sizes: ['medium'] } }, { race: elf })).toEqual(['rope-climber']);
  });

  it('counts every subrace above the stored one', () => {
    const mistvaleElf = { ...elf, subrace: ref('subrace', 'mistvale-elf') };
    expect(offered({ origin: { races: ['high-elf'] } }, { race: mistvaleElf })).toEqual(['rope-climber']);
    expect(offered({ origin: { races: ['mistvale-elf'] } }, { race: mistvaleElf })).toEqual(['rope-climber']);
    expect(offered({ origin: { races: ['mistvale-elf'] } }, { race: elf })).toEqual([]);
  });

  it('checks the armour proficiency, the ability to cast a spell and either ability', () => {
    expect(offered({ armor: 'light' })).toEqual(['rope-climber']);
    expect(offered({ armor: 'heavy' })).toEqual([]);
    expect(offered({ spellcaster: true })).toEqual([]);
    expect(offered({ spellcaster: true }, { race: elf })).toEqual(['rope-climber']);
    expect(
      offered({
        anyAbility: [
          { ability: 'int', min: 13 },
          { ability: 'str', min: 13 },
        ],
      }),
    ).toEqual(['rope-climber']);
  });
});

describe('state changes and lines off in a state', () => {
  const rageId = ref('feature', 'rage').entryId;
  const defenceId = ref('feature', 'unarmoured-defence').entryId;
  const raging = `${rageId}#raging`;
  const frenzy = `${rageId}#frenzy`;
  // Rage gains a frenzy inside the rage, a line in the rage, and lines off in its states; Unarmoured Defence changes
  // the rage.
  const withChanges = (changes: Effect[]) =>
    libraryWith((pack) => {
      pack.entries.features = pack.entries.features.map((feature) => {
        if (feature.id === rageId) {
          return {
            ...feature,
            effects: [
              ...feature.effects,
              { kind: 'state', id: 'frenzy', name: 'Frenzy', within: '#raging' },
              { kind: 'action', type: 'bonus', name: 'Howl', state: '#raging' },
              { kind: 'action', type: 'free', name: 'Taunt', unlessState: '#raging' },
              { kind: 'action', type: 'reaction', name: 'Calm down', unlessState: '#frenzy' },
            ],
          };
        }
        return feature.id === defenceId ? { ...feature, effects: [...feature.effects, ...changes] } : feature;
      });
    });
  const library = withChanges([
    { kind: 'stateChange', of: 'rage#raging', lasts: '10 minutes', drops: ['Rage'] },
    { kind: 'stateChange', of: 'rage#raging', lasts: '1 hour', drops: ['Howl'] },
    { kind: 'note', label: 'Red eyes', perLevel: ['Glowing.'], state: 'rage#raging' },
  ]);
  const sheetOf = (states: string[], from = library) => derive({ ...brawler(2), states }, from, []);
  const line = (sheet: ReturnType<typeof derive>, name: string) => sheet.actions.find((each) => each.name === name);
  const notesOf = (sheet: ReturnType<typeof derive>, id: string) => sheet.features.find((feature) => feature.id === id)?.notes ?? [];

  it("takes the first change's duration and drops the lines of both, a line without a name by its entry's", () => {
    const calm = sheetOf([]);
    expect(calm.states.find((state) => state.id === raging)?.lasts).toBe('10 minutes');
    expect(calm.actions.map((each) => each.name)).not.toContain('Rage');
    expect(calm.warnings).toEqual([]);
    const angry = sheetOf([raging]);
    expect(angry.actions.map((each) => each.name)).not.toContain('Howl');
  });

  it('leaves a dropped line out of what its state gives, which the print lists', () => {
    const gives = (from: ReturnType<typeof withChanges>) => sheetOf([], from).states.find((state) => state.id === raging)?.gives ?? [];
    expect(gives(library)).not.toContainEqual({ kind: 'action', type: 'bonus', name: 'Howl' });
    expect(gives(withChanges([]))).toContainEqual({ kind: 'action', type: 'bonus', name: 'Howl' });
  });

  it('changes nothing before the level the change holds from', () => {
    const later = withChanges([{ kind: 'stateChange', of: 'rage#raging', lasts: '10 minutes', drops: ['Rage'], from: 3 }]);
    const sheet = sheetOf([], later);
    expect(sheet.states.find((state) => state.id === raging)?.lasts).toBeNull();
    expect(line(sheet, 'Rage')).toBeDefined();
  });

  it("keeps a line off in its feature's own state, saying which, and one off in a state inside another only while that one holds", () => {
    expect([line(sheetOf([]), 'Taunt')?.offIn, line(sheetOf([]), 'Calm down')?.offIn]).toEqual([null, null]);
    expect([line(sheetOf([raging]), 'Taunt')?.offIn, line(sheetOf([raging]), 'Calm down')?.offIn]).toEqual(['Raging', null]);
    expect(line(sheetOf([raging, frenzy]), 'Calm down')?.offIn).toBe('Frenzy');
    expect(line(sheetOf([frenzy]), 'Calm down')?.offIn).toBeNull();
  });

  it("shows a note in another entry's state only while that state holds, and among what it gives", () => {
    expect(notesOf(sheetOf([]), defenceId)).toEqual([]);
    expect(notesOf(sheetOf([raging]), defenceId)).toEqual([{ label: 'Red eyes', value: 'Glowing.' }]);
    expect(sheetOf([]).states.find((state) => state.id === raging)?.gives).toContainEqual({ kind: 'note', label: 'Red eyes', value: 'Glowing.' });
  });

  it("warns of a state no entry declares and of a dropped line its entry doesn't show", () => {
    const broken = withChanges([
      { kind: 'stateChange', of: 'rage#calm', lasts: '1 hour' },
      { kind: 'stateChange', of: 'gone#raging', lasts: '1 hour' },
      { kind: 'stateChange', of: 'rage#raging', lasts: '1 hour', drops: ['Rage', 'Fly'] },
    ]);
    const source = { id: ref('class', 'brawler').entryId, name: 'Brawler', level: 1 };
    expect(sheetOf([], broken).warnings).toEqual([
      { kind: 'missingState', reference: 'rage#calm', owner: 'Rage', source },
      { kind: 'missingState', reference: 'gone#raging', owner: null, source },
      { kind: 'missingLine', name: 'Fly', source },
    ]);
  });

  it('warns of a line off in a state no entry declares, as of a state change, and keeps the line on', () => {
    const broken = withChanges([
      { kind: 'action', type: 'free', name: 'Shout', unlessState: 'rage#calm' },
      { kind: 'action', type: 'free', name: 'Stomp', unlessState: 'gone#raging' },
    ]);
    const source = { id: ref('class', 'brawler').entryId, name: 'Brawler', level: 1 };
    const sheet = sheetOf([raging], broken);
    expect(sheet.warnings).toEqual([
      { kind: 'missingState', reference: 'rage#calm', owner: 'Rage', source },
      { kind: 'missingState', reference: 'gone#raging', owner: null, source },
    ]);
    expect([line(sheet, 'Shout')?.offIn, line(sheet, 'Stomp')?.offIn]).toEqual([null, null]);
  });

  it('warns of a line or a note held in a state no entry declares, which stays off', () => {
    const broken = withChanges([
      { kind: 'action', type: 'free', name: 'Shout', state: 'rage#calm' },
      { kind: 'note', label: 'Pale', perLevel: ['Ashen.'], state: 'gone#raging' },
    ]);
    const source = { id: ref('class', 'brawler').entryId, name: 'Brawler', level: 1 };
    const sheet = sheetOf([raging], broken);
    expect(sheet.warnings).toEqual([
      { kind: 'missingState', reference: 'rage#calm', owner: 'Rage', source },
      { kind: 'missingState', reference: 'gone#raging', owner: null, source },
    ]);
    expect(line(sheet, 'Shout')).toBeUndefined();
    expect(notesOf(sheet, defenceId)).toEqual([]);
  });

  it('warns of a line that starts a state, or a state within one, that no entry declares', () => {
    const broken = withChanges([
      { kind: 'action', type: 'free', name: 'Shout', starts: 'rage#calm' },
      { kind: 'state', id: 'sulk', name: 'Sulk', within: 'gone#raging' },
    ]);
    const source = { id: ref('class', 'brawler').entryId, name: 'Brawler', level: 1 };
    const sheet = sheetOf([], broken);
    expect(sheet.warnings).toEqual([
      { kind: 'missingState', reference: 'rage#calm', owner: 'Rage', source },
      { kind: 'missingState', reference: 'gone#raging', owner: null, source },
    ]);
    expect(line(sheet, 'Shout')?.starts).toBeNull();
  });
});
