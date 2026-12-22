import { describe, expect, it } from 'vitest';
import { emptyOverrides, newBuild, newCharacter, type Build, type Character } from '@/domain/character';
import type { Effect, Value } from '@/domain/effects';
import { libraryOf } from '@/domain/library';
import { CUSTOM_ORIGIN_RULE_ID, libraryEntriesOf, type PackFile } from '@/domain/pack';
import { derive, hasMissingContent, isUnlimitedAt, type AutomatedCharacter } from './derive';
import { materialize, materializeWithSheet } from './materialize';
import { ref, TEST_FEATS_RULE_ID, testLibrary, testName, testRulesPack, veylan, veylanItems } from './testLibrary';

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

// Bless with a spell attack and a save, so a free cast's line shows both numbers of its source.
function blessWithLine(pack: PackFile) {
  pack.entries.spells = pack.entries.spells.map((spell) => (spell.id.endsWith(':bless') ? { ...spell, attack: 'ranged', save: { ability: 'cha' } } : spell));
}

function libraryWith(change: (pack: PackFile) => void) {
  const pack = testRulesPack();
  change(pack);
  return libraryOf(libraryEntriesOf(pack), [TEST_FEATS_RULE_ID, CUSTOM_ORIGIN_RULE_ID]);
}

const rageId = ref('feature', 'rage').entryId;

// Rage ends at level 3 here, as the SRD's table does at 20th.
const rageEnds = libraryWith((pack) => {
  pack.entries.features = pack.entries.features.map((feature) =>
    feature.id === rageId
      ? {
          ...feature,
          effects: feature.effects.map((effect) =>
            effect.kind === 'resource' ? { ...effect, max: { kind: 'perLevel', values: [2, 2, 0] } } : effect,
          ),
        }
      : feature,
  );
});

describe('isUnlimitedAt', () => {
  it('is true once a per-level table drops to 0 after the resource existed', () => {
    const table: Value = { kind: 'perLevel', values: [0, 2, 2, 0] };
    expect(isUnlimitedAt(table, 1)).toBe(false);
    expect(isUnlimitedAt(table, 2)).toBe(false);
    expect(isUnlimitedAt(table, 4)).toBe(true);
    expect(isUnlimitedAt(table, 20)).toBe(true);
    expect(isUnlimitedAt({ kind: 'fixed', value: 0 }, 5)).toBe(false);
  });
});

describe('hasMissingContent', () => {
  it('is true for an entry or a slug the library lacks, and false for other warnings', () => {
    const source = { id: 'feat', name: 'Gift of the Deep', level: null };
    expect(hasMissingContent([{ kind: 'missingEntry', ref: { packId: 'gone', entryId: 'gone:feat:x' } }])).toBe(true);
    expect(hasMissingContent([{ kind: 'missingSlug', type: 'spell', slug: 'bless', source }])).toBe(true);
    expect(hasMissingContent([{ kind: 'multiclassPrerequisite', className: 'Cleric' }])).toBe(false);
    expect(hasMissingContent([])).toBe(false);
  });
});

describe('derive for the sheet', () => {
  it('shows a resource whose table ends as unlimited, with its action, and drops its stored row', () => {
    const before = materializeWithSheet(brawler(2), rageEnds, []).character;
    expect(before.resources.map((resource) => resource.id)).toEqual([`${rageId}#rage`]);

    const result = materializeWithSheet({ ...before, build: brawler(3).build }, rageEnds, []);
    expect(result.sheet?.resources).toEqual([]);
    expect(result.sheet?.unlimitedResources).toEqual([
      { id: `${rageId}#rage`, name: 'Rage', source: { id: ref('class', 'brawler').entryId, name: 'Brawler', level: 1 } },
    ]);
    expect(result.sheet?.actions[0]).toMatchObject({ name: 'Rage', costs: [], unlimited: true });
    expect(result.character.resources).toEqual([]);
  });

  it('keeps an overridden maximum instead of unlimited', () => {
    const character = brawler(3);
    const sheet = derive({ ...character, overrides: { ...emptyOverrides(), resources: { [`${rageId}#rage`]: 4 } } }, rageEnds, []);
    expect(sheet.unlimitedResources).toEqual([]);
    expect(sheet.resources[0]).toMatchObject({ max: 4, edited: true });
  });

  it('lists a race with its own choices as a feature row', () => {
    const library = libraryWith(() => undefined);
    const race = ref('race', 'wanderer');
    const sheet = derive(
      brawler(1, { race: { race, subrace: null, label: null }, picks: { [`${race.entryId}#scores`]: ['str'] } }),
      library,
      [],
    );
    expect(sheet.features.find((feature) => feature.id === race.entryId)).toEqual({
      id: race.entryId,
      name: 'Wanderer',
      source: { id: race.entryId, name: 'Wanderer', level: null },
      level: null,
      text: [],
      notes: [],
      choices: [expect.objectContaining({ key: `${race.entryId}#scores`, count: 2, picked: ['str'] }) as unknown],
      removeKey: null,
      unmet: null,
      lapsed: false,
    });
    expect(derive(brawler(1), library, []).features.some((feature) => feature.id === race.entryId)).toBe(false);
  });

  it("casts a class-ability spell from outside the classes with the first casting class's ability, or none", () => {
    const raceId = ref('race', 'wanderer').entryId;
    const library = libraryWith((pack) => {
      pack.entries.races = pack.entries.races.map((race) =>
        race.id === raceId
          ? { ...race, effects: [{ kind: 'spells', ability: 'spellcasting', spells: [{ spell: 'guidance', prepared: 'known' }] }] }
          : race,
      );
    });
    const character = brawler(1, { race: { race: ref('race', 'wanderer'), subrace: null, label: null } });
    const result = materializeWithSheet(character, library, []);
    expect(result.sheet?.warnings).toEqual([]);
    expect(result.sheet?.spells).toMatchObject([{ slug: 'guidance', ability: null }]);
    expect(result.sheet?.spellcasting).toEqual([]);
    expect(result.character.armorClass).toBe(14);
    expect(result.character.spells.map((spell) => spell.name)).toEqual(['Guidance']);

    const cleric = {
      class: ref('class', 'cleric'),
      subclass: null,
      levels: [{ characterLevel: 2, hitPoints: { kind: 'average' as const }, improvement: null }],
      spellsKnown: [],
    };
    const multiclass = brawler(1, { race: { race: ref('race', 'wanderer'), subrace: null, label: null } });
    multiclass.build.classes.push(cleric);
    expect(derive(multiclass, library, []).spells).toMatchObject([{ slug: 'guidance', ability: 'wis' }]);
  });

  it('makes one row of a spell two sources grant, with an action per free cast credited to its source and its ability', () => {
    const raceId = ref('race', 'wanderer').entryId;
    const dockhandId = ref('background', 'dockhand').entryId;
    const freeBless = (ability: 'int' | 'cha'): Effect => ({
      kind: 'spells',
      ability,
      spells: [{ spell: 'bless', prepared: 'known', freeCasts: { max: { kind: 'fixed', value: 1 }, recovery: { on: 'longRest', amount: { kind: 'all' }, onShortRest: null } } }],
    });
    const library = libraryWith((pack) => {
      pack.entries.races = pack.entries.races.map((race) =>
        race.id === raceId ? { ...race, effects: [{ kind: 'spells', ability: 'int', spells: [{ spell: 'bless', prepared: 'known' }] }, freeBless('int')] } : race,
      );
      pack.entries.backgrounds = pack.entries.backgrounds.map((background) => ({ ...background, effects: [freeBless('cha')] }));
      blessWithLine(pack);
    });
    const wanderer = { id: raceId, name: 'Wanderer', level: null };
    const dockhand = { id: dockhandId, name: 'Dockhand', level: null };
    const sheet = derive(
      brawler(1, { race: { race: ref('race', 'wanderer'), subrace: null, label: null }, background: ref('background', 'dockhand') }),
      library,
      [],
    );

    expect(sheet.spells).toMatchObject([
      {
        id: `${raceId}#0:bless`,
        ability: 'int',
        freeCasts: [
          { resource: `${raceId}#spell:bless`, source: wanderer, ability: 'int' },
          { resource: `${dockhandId}#spell:bless`, source: dockhand, ability: 'cha' },
        ],
      },
    ]);
    expect(sheet.actions.filter((action) => action.name === 'Bless')).toMatchObject([
      { type: 'action', name: 'Bless', source: wanderer, costs: [{ resource: `${raceId}#spell:bless`, amount: 1 }], unlimited: false, unheld: false, starts: null, bringsUp: null, slot: null, regain: null, needs: null, offIn: null, castingAbility: 'int', spellLine: { attack: { kind: 'spell', toHit: 2 }, save: { dc: 10, ability: 'cha', half: false } }, notes: [] },
      { type: 'action', name: 'Bless', source: dockhand, costs: [{ resource: `${dockhandId}#spell:bless`, amount: 1 }], unlimited: false, unheld: false, starts: null, bringsUp: null, slot: null, regain: null, needs: null, offIn: null, castingAbility: 'cha', spellLine: { attack: { kind: 'spell', toHit: 1 }, save: { dc: 9, ability: 'cha', half: false } }, notes: [] },
    ]);
  });

  it('keeps the class row of a known spell a feat also grants, with its notes, and adds the free cast of the feat', () => {
    const library = testLibrary();
    const items = veylanItems(library);
    const clericId = ref('class', 'cleric').entryId;
    const knowing = (feat: boolean): Character => {
      const character = veylan();
      const [cleric] = character.build?.classes ?? [];
      const fourth = cleric?.levels[3];
      if (cleric === undefined || fourth === undefined) {
        throw new Error('Veylan is a level 4 cleric.');
      }
      cleric.spellsKnown.push('web');
      fourth.improvement = feat ? fourth.improvement : null;
      return character;
    };
    const before = materialize(knowing(false), library, items);
    const noted = before.spells.map((spell) => (spell.name === 'Web' ? { ...spell, notes: 'Mine', prepared: false } : spell));
    const after = materializeWithSheet({ ...knowing(true), spells: noted }, library, items);

    expect(after.character.spells.filter((spell) => spell.name === 'Web')).toMatchObject([
      { id: `${clericId}#spellsKnown:web`, notes: 'Mine', prepared: false },
    ]);
    expect(after.sheet?.spells.find((spell) => spell.slug === 'web')).toMatchObject({
      from: { id: clericId, name: 'Cleric' },
      ability: 'wis',
      freeCasts: [{ source: { name: 'Gift of the Deep' }, ability: 'wis' }],
    });
  });

  it("takes the numbers of a subclass's free cast from its class's spellcasting line, edits included", () => {
    const tideId = ref('subclass', 'tide').entryId;
    const clericId = ref('class', 'cleric').entryId;
    const freeBless: Effect = {
      kind: 'spells',
      ability: 'spellcasting',
      spells: [{ spell: 'bless', prepared: 'known', freeCasts: { max: { kind: 'fixed', value: 1 }, recovery: { on: 'longRest', amount: { kind: 'all' }, onShortRest: null } } }],
    };
    const library = libraryWith((pack) => {
      pack.entries.subclasses = pack.entries.subclasses.map((subclass) =>
        subclass.id === tideId ? { ...subclass, effects: [...subclass.effects, freeBless] } : subclass,
      );
      blessWithLine(pack);
    });
    const character = veylan();
    const { build } = character;
    if (build === null) {
      throw new Error('Veylan is automated.');
    }
    const overrides = { ...character.overrides, spellAttack: { [clericId]: 9 }, spellDc: { [clericId]: 17 } };
    const sheet = derive({ ...character, build, overrides }, library, veylanItems(library));

    expect(sheet.spells.find((spell) => spell.slug === 'bless')?.freeCasts).toMatchObject([{ source: { id: tideId }, classId: clericId }]);
    expect(sheet.actions.filter((action) => action.name === 'Bless')).toMatchObject([{ castingAbility: 'wis', spellLine: { attack: { toHit: 9 }, save: { dc: 17 } } }]);
  });

  it('skips a class below the level its spellcasting starts when a source outside the classes casts with the class ability', () => {
    const raceId = ref('race', 'wanderer').entryId;
    const library = libraryWith((pack) => {
      const casting = pack.entries.classes.find((cls) => cls.id === ref('class', 'cleric').entryId)?.progression.spellcasting;
      pack.entries.classes = pack.entries.classes.map((cls) =>
        cls.id === ref('class', 'brawler').entryId && casting
          ? { ...cls, progression: { ...cls.progression, spellcasting: { ...casting, ability: 'cha', startsAt: 2 } } }
          : cls,
      );
      pack.entries.races = pack.entries.races.map((race) =>
        race.id === raceId ? { ...race, effects: [{ kind: 'spells', ability: 'spellcasting', spells: [{ spell: 'guidance', prepared: 'known' }] }] } : race,
      );
    });
    const withCleric = (level: number) => {
      const character = brawler(level, { race: { race: ref('race', 'wanderer'), subrace: null, label: null } });
      character.build.classes.push({
        class: ref('class', 'cleric'),
        subclass: null,
        levels: [{ characterLevel: level + 1, hitPoints: { kind: 'average' }, improvement: null }],
        spellsKnown: [],
      });
      return character;
    };

    expect(derive(withCleric(1), library, []).spells).toMatchObject([{ slug: 'guidance', ability: 'wis' }]);
    expect(derive(withCleric(2), library, []).spells).toMatchObject([{ slug: 'guidance', ability: 'cha' }]);
  });

  it('lists a class with an unsettled choice as a feature row until it is picked', () => {
    const library = libraryWith(() => undefined);
    const brawlerId = ref('class', 'brawler').entryId;
    expect(derive(brawler(1), library, []).features[0]).toMatchObject({
      id: brawlerId,
      name: 'Brawler',
      source: { id: brawlerId, name: 'Brawler', level: null },
      text: [],
      choices: [{ key: `${brawlerId}#skills`, count: 2, picked: [] }],
    });
    const picked = derive(brawler(1, { picks: { [`${brawlerId}#skills`]: ['athletics', 'survival'] } }), library, []);
    expect(picked.features.some((feature) => feature.id === brawlerId)).toBe(false);
  });

  it('gives passive Perception its parts and leaves out bonuses worth 0', () => {
    const raceId = ref('race', 'wanderer').entryId;
    const library = libraryWith((pack) => {
      pack.entries.races = pack.entries.races.map((race) =>
        race.id === raceId
          ? {
              ...race,
              effects: [
                { kind: 'bonus', to: 'passivePerception', value: { kind: 'fixed', value: 5 } },
                { kind: 'bonus', to: 'initiative', value: { kind: 'fixed', value: 0 } },
                { kind: 'bonus', to: 'skill', skill: 'perception', value: { kind: 'fixed', value: 0 } },
              ],
            }
          : race,
      );
    });
    const sheet = derive(brawler(1, { race: { race: ref('race', 'wanderer'), subrace: null, label: null } }), library, []);
    expect(sheet.passivePerception).toEqual({ value: 15, perception: 0, bonuses: [{ source: { id: raceId, name: 'Wanderer', level: null }, value: 5 }] });
    expect(sheet.initiative.bonuses).toEqual([]);
    expect(sheet.skills.perception.bonuses).toEqual([]);
  });

  it("resolves an action's resource on an entry of another type, as the integrity check does", () => {
    const raceId = ref('race', 'wanderer').entryId;
    const library = libraryWith((pack) => {
      pack.entries.races = pack.entries.races.map((race) =>
        race.id === raceId ? { ...race, effects: [{ kind: 'action', type: 'bonus', name: 'Fierce cry', uses: 'rage#rage' }] } : race,
      );
    });
    const sheet = derive(brawler(1, { race: { race: ref('race', 'wanderer'), subrace: null, label: null } }), library, []);
    expect(sheet.actions.find((action) => action.name === 'Fierce cry')).toMatchObject({ costs: [{ resource: `${rageId}#rage`, amount: 1 }] });
  });

  it('lists the granted proficiencies the player struck', () => {
    const sheet = derive(brawler(1, { removed: ['weapon:martial', 'skill:athletics'] }), libraryWith(() => undefined), []);
    expect(sheet.removedProficiencies).toEqual([
      {
        key: 'weapon:martial',
        name: 'Martial weapons',
        source: { id: ref('class', 'brawler').entryId, name: 'Brawler', level: null },
        list: 'weapons',
      },
    ]);
  });
});

describe('a moved racial bonus', () => {
  const bonus = `${ref('subrace', 'high-elf').entryId}#0`;
  const moved = brawler(1, {
    race: { race: ref('race', 'elf'), subrace: ref('subrace', 'high-elf'), label: null },
    abilityBonusTargets: { [bonus]: 'wis' },
  });

  it('lands on its target and stays movable while Customizing Your Origin is on', () => {
    const sheet = derive(moved, testLibrary([TEST_FEATS_RULE_ID, CUSTOM_ORIGIN_RULE_ID]), []);
    expect(sheet.abilityScores).toMatchObject({ int: 10, wis: 11 });
    expect(sheet.abilityBreakdown.wis.parts).toEqual([expect.objectContaining({ key: bonus, movable: true })]);
  });

  it('stays on its own score and is not movable while the rule is off', () => {
    const sheet = derive(moved, testLibrary([TEST_FEATS_RULE_ID]), []);
    expect(sheet.abilityScores).toMatchObject({ int: 11, wis: 10 });
    expect(sheet.abilityBreakdown.int.parts).toEqual([expect.objectContaining({ key: bonus, movable: false })]);
    expect(sheet.abilityBreakdown.dex.parts).toEqual([expect.objectContaining({ movable: false })]);
  });
});

describe('a subrace that replaces race effects and traits', () => {
  const elfId = ref('race', 'elf').entryId;
  const highElfId = ref('subrace', 'high-elf').entryId;
  const replacing = libraryWith((pack) => {
    pack.entries.races = pack.entries.races.map((race) =>
      race.id === elfId
        ? {
            ...race,
            effects: [
              { kind: 'speed', mode: 'walk', set: 25 },
              { kind: 'abilityBonus', ability: 'dex', bonus: 2 },
              { kind: 'abilityBonus', ability: 'wis', bonus: 1 },
            ],
          }
        : race,
    );
    pack.entries.subraces = pack.entries.subraces.map((subrace) =>
      subrace.id === highElfId ? { ...subrace, replaces: { effects: ['speed'], features: ['Keen Senses', 'fey-ancestry'] } } : subrace,
    );
  });
  const highElf = (patch: Partial<Build> = {}) =>
    derive(brawler(1, { race: { race: ref('race', 'elf'), subrace: ref('subrace', 'high-elf'), label: null }, ...patch }), replacing, []);

  it("drops the race's effects of the replaced kinds and keeps the keys of the others", () => {
    const sheet = highElf({ abilityBonusTargets: { [`${elfId}#1`]: 'str' } });
    expect(sheet.speed.value).toBe(30);
    expect(sheet.abilityScores).toMatchObject({ str: 18, dex: 14, wis: 11, int: 11 });
  });

  it('drops the race traits it names by name or slug, and what they grant', () => {
    const names = highElf().features.map((feature) => feature.name);
    expect(names).not.toContain('Keen Senses');
    expect(names).not.toContain('Fey Ancestry');
    expect(highElf().skills.perception.level).toBe('none');
    expect(derive(brawler(1, { race: { race: ref('race', 'elf'), subrace: null, label: null } }), replacing, []).skills.perception.level).toBe(
      'proficient',
    );
  });

  it("leaves a background's feature of the same name alone", () => {
    const naming = libraryWith((pack) => {
      pack.entries.subraces = pack.entries.subraces.map((subrace) =>
        subrace.id === highElfId ? { ...subrace, replaces: { features: ['Keen Senses', 'Harbour Friends'] } } : subrace,
      );
    });
    const names = derive(
      brawler(1, { race: { race: ref('race', 'elf'), subrace: ref('subrace', 'high-elf'), label: null }, background: ref('background', 'dockhand') }),
      naming,
      [],
    ).features.map((feature) => feature.name);
    expect(names).toContain('Harbour Friends');
    expect(names).not.toContain('Keen Senses');
  });
});
