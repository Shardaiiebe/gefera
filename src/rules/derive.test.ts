import { describe, expect, it } from 'vitest';
import { emptyOverrides, newBuild, newCharacter, type Build, type Overrides } from '@/domain/character';
import type { Item } from '@/domain/inventory';
import { derive, type AutomatedCharacter, type Sheet } from './derive';
import { ref, testItem, testLibrary, testName } from './testLibrary';

const library = testLibrary();

const SCORES = { str: 16, dex: 14, con: 14, int: 10, wis: 10, cha: 8 };

function brawlerBuild(level: number, patch: Partial<Build> = {}): Build {
  return {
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
    picks: {
      [`${ref('class', 'brawler').entryId}#skills`]: ['athletics', 'intimidation'],
      [`${ref('feature', 'fighting-style').entryId}#style`]: ['style-defence'],
    },
    ...patch,
  };
}

function automated(build: Build, overrides: Partial<Overrides> = {}): AutomatedCharacter {
  return {
    ...newCharacter({ id: 'brom', campaignId: 'k1', name: testName('Brom'), now: 1 }),
    build,
    overrides: { ...emptyOverrides(), ...overrides },
  };
}

const sheetOf = (build: Build, items: Item[] = [], overrides: Partial<Overrides> = {}) => derive(automated(build, overrides), library, items);

describe('derive', () => {
  describe('a level 2 brawler', () => {
    const sheet = sheetOf(brawlerBuild(2));

    it('has the class saves, skill picks, armour and weapons', () => {
      expect(sheet.saves.str).toMatchObject({ proficient: true, bonus: 5 });
      expect(sheet.saves.con).toMatchObject({ proficient: true, bonus: 4 });
      expect(sheet.saves.dex).toMatchObject({ proficient: false, bonus: 2, source: null });
      expect(sheet.skills.athletics).toMatchObject({ level: 'proficient', bonus: 5, source: { name: 'Brawler' } });
      expect(sheet.skills.intimidation).toMatchObject({ level: 'proficient', bonus: 1 });
      expect(sheet.proficiencies.armor.map((entry) => entry.name)).toEqual(['Light armour']);
      expect(sheet.proficiencies.weapons.map((entry) => entry.name)).toEqual(['Simple weapons', 'Martial weapons']);
    });

    it('has Rage as a resource with its bonus action, and the rage damage note', () => {
      const rage = `${ref('feature', 'rage').entryId}#rage`;
      expect(sheet.resources).toEqual([
        {
          id: rage,
          name: 'Rage',
          max: 2,
          edited: false,
          pool: false,
          recovery: { on: 'longRest', amount: { kind: 'all' }, onShortRest: null },
          source: { id: ref('class', 'brawler').entryId, name: 'Brawler', level: 1 },
          fedBy: [],
        },
      ]);
      expect(sheet.actions).toEqual([
        {
          type: 'bonus',
          name: 'Rage',
          source: { id: ref('class', 'brawler').entryId, name: 'Brawler', level: 1 },
          costs: [{ resource: rage, amount: 1 }],
          unlimited: false,
          unheld: false,
          starts: `${ref('feature', 'rage').entryId}#raging`,
          bringsUp: null,
          slot: null,
          heal: null,
          creatures: null,
          regain: null,
          needs: null,
          offIn: null,
          castingAbility: null,
          spellLine: null,
          notes: [{ label: 'Rage damage', value: '+2' }],
        },
      ]);
      expect(sheet.unlimitedResources).toEqual([]);
    });

    it('uses Unarmoured Defence without armour and the Defence style with it', () => {
      expect(sheet.armorClass).toMatchObject({
        value: 14,
        parts: [
          { kind: 'formula', source: 'Brawler', value: 10 },
          { kind: 'ability', ability: 'dex', value: 2 },
          { kind: 'ability', ability: 'con', value: 2 },
        ],
      });
      const armoured = sheetOf(brawlerBuild(2), [testItem(library, 'leather-armor', 'brom', true)]);
      expect(armoured.armorClass).toMatchObject({
        value: 14,
        parts: [
          { kind: 'armor', name: 'Leather armor', value: 11 },
          { kind: 'ability', ability: 'dex', value: 2 },
          { kind: 'bonus', source: 'Brawler', value: 1 },
        ],
      });
      const shielded = sheetOf(brawlerBuild(2), [testItem(library, 'shield', 'brom', true)]);
      expect(shielded.armorClass.value).toBe(16);
      const plated = sheetOf(brawlerBuild(2), [testItem(library, 'plate', 'brom', true)]);
      expect(plated.armorClass.value).toBe(19);
      expect(plated.warnings).toEqual([
        { kind: 'armor', warning: { kind: 'notProficient', category: 'heavy' } },
      ]);
    });

    it('offers the fighting styles the level allows and lists the picked one as a feature', () => {
      expect(sheet.features.map((feature) => feature.name)).toEqual(['Rage', 'Unarmoured Defence', 'Expertise', 'Fighting Style', 'Defence']);
      expect(sheet.features[3]?.choices).toEqual([
        {
          key: `${ref('feature', 'fighting-style').entryId}#style`,
          source: { id: ref('class', 'brawler').entryId, name: 'Brawler', level: 2 },
          classId: ref('class', 'brawler').entryId,
          spec: { type: 'feature', from: 'children' },
          count: 1,
          picked: ['style-defence'],
          wasted: [],
          invalid: [],
          options: ['style-defence', 'style-archery'],
          classSpells: null,
        },
      ]);
      expect(sheetOf(brawlerBuild(6)).features[3]?.choices[0]?.options).toEqual(['style-defence', 'style-archery', 'style-brutal']);
    });

    it('offers expertise among the proficient skills and leaves the choice open', () => {
      const expertise = sheet.choices.find((choice) => choice.key === `${ref('feature', 'expertise').entryId}#expertise`);
      expect(expertise).toMatchObject({ count: 1, picked: [], options: ['athletics', 'intimidation'] });
      const expert = sheetOf(brawlerBuild(2, { picks: { ...brawlerBuild(2).picks, [`${ref('feature', 'expertise').entryId}#expertise`]: ['athletics'] } }));
      expect(expert.skills.athletics).toMatchObject({ level: 'expertise', bonus: 7 });
      expect(expert.choices).toEqual([]);
    });

    it('adds the rage damage to Strength melee weapon attacks while raging', () => {
      const armed = [testItem(library, 'rapier', 'brom', true), testItem(library, 'crossbow-light', 'brom', true)];
      const lines = (sheet: Sheet) =>
        sheet.attacks.map(({ source, toHit, damage }) => [source.kind === 'weapon' ? source.name : 'unarmed', toHit, damage?.modifier]);
      expect(lines(sheetOf(brawlerBuild(2), armed))).toEqual([
        ['Rapier', 5, 3],
        ['Crossbow, light', 4, 2],
        ['unarmed', 5, 4],
      ]);
      const raging = derive({ ...automated(brawlerBuild(2)), states: [`${ref('feature', 'rage').entryId}#raging`] }, library, armed);
      expect(lines(raging)).toEqual([
        ['Rapier', 5, 5],
        ['Crossbow, light', 4, 2],
        ['unarmed', 5, 6],
      ]);
      expect(raging.resistances.map((resistance) => resistance.damage)).toEqual(['bludgeoning', 'piercing', 'slashing']);
    });

    it('walks 30 without a racial speed and 40 from level 5 outside heavy armour', () => {
      expect(sheet.speed).toEqual({ value: 30, edited: false, base: { source: null, value: 30 }, bonuses: [] });
      expect(sheetOf(brawlerBuild(5)).speed).toMatchObject({
        value: 40,
        bonuses: [{ source: { id: ref('class', 'brawler').entryId, name: 'Brawler', level: 1 }, value: 10 }],
      });
      expect(sheetOf(brawlerBuild(5), [testItem(library, 'plate', 'brom', true)]).speed.value).toBe(30);
      expect(sheet.initiative).toEqual({ value: 2, edited: false, dexterity: 2, bonuses: [] });
      expect(sheet.spellSlots).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0]);
      expect(sheet.spellcasting).toEqual([]);
    });

    it('takes 10 ft off the speed in armour whose Strength entry the character does not meet (SRD 5.1 p. 63)', () => {
      const plate = testItem(library, 'plate', 'brom', true);
      const weak = brawlerBuild(2, { baseScores: { ...SCORES, str: 14 } });
      expect(sheetOf(weak, [plate]).speed).toMatchObject({
        value: 20,
        bonuses: [{ source: { id: plate.id, name: 'Plate', level: null }, value: -10 }],
      });
      expect(sheetOf(weak, [{ ...plate, equipped: false }]).speed.value).toBe(30);
      expect(sheetOf(brawlerBuild(2), [plate]).speed).toMatchObject({ value: 30, bonuses: [] });
    });

    it('marks Stealth with disadvantage while armour with a Stealth disadvantage is worn', () => {
      const plate = testItem(library, 'plate', 'brom', true);
      expect(sheetOf(brawlerBuild(2), [plate]).advantages).toContainEqual({
        kind: 'disadvantage',
        on: 'skill',
        ability: null,
        skill: 'stealth',
        weapon: null,
        against: null,
        source: { id: plate.id, name: 'Plate', level: null },
      });
      expect(sheetOf(brawlerBuild(2), [{ ...plate, equipped: false }]).advantages.filter((marker) => marker.skill === 'stealth')).toEqual([]);
      expect(sheetOf(brawlerBuild(2), [testItem(library, 'leather-armor', 'brom', true)]).advantages.filter((marker) => marker.skill === 'stealth')).toEqual([]);
    });
  });

  describe('a feat taken at level 4', () => {
    const featBuild = (feat: string): Build => {
      const build = brawlerBuild(4);
      return {
        ...build,
        classes: build.classes.map((cls) => ({
          ...cls,
          levels: cls.levels.map((level) => (level.characterLevel === 4 ? { ...level, improvement: { kind: 'feat' as const, feat: ref('feat', feat) } } : level)),
        })),
      };
    };
    const stealthMarkers = (sheet: Sheet) => sheet.advantages.filter((marker) => marker.skill === 'stealth');

    it('lifts the Stealth disadvantage of medium armour with Padded Stride, not that of heavy armour', () => {
      const plate = testItem(library, 'plate', 'brom', true);
      expect(stealthMarkers(sheetOf(featBuild('padded-stride'), [testItem(library, 'half-plate', 'brom', true)]))).toEqual([]);
      expect(stealthMarkers(sheetOf(featBuild('padded-stride'), [plate]))).toEqual([
        { kind: 'disadvantage', on: 'skill', ability: null, skill: 'stealth', weapon: null, against: null, source: { id: plate.id, name: 'Plate', level: null } },
      ]);
      expect(stealthMarkers(sheetOf(featBuild('keen-eyes'), [testItem(library, 'half-plate', 'brom', true)]))).toHaveLength(1);
    });

    it('adds a skill bonus that names a skill to that skill only, not to plain checks', () => {
      const sheet = sheetOf(featBuild('keen-eyes'));
      const keenEyes = { source: { id: ref('feat', 'keen-eyes').entryId, name: 'Keen Eyes', level: null }, value: 2 };
      expect(sheet.skills.perception).toMatchObject({ bonus: 2, bonuses: [keenEyes] });
      expect(sheet.checks.wis).toEqual({ bonus: 0, bonuses: [] });
    });
  });

  describe('overrides', () => {
    it('win over every calculated value and are marked edited', () => {
      const sheet = sheetOf(brawlerBuild(2), [], {
        maxHitPoints: 50,
        armorClass: 9,
        speed: 20,
        initiative: 7,
        abilityScores: { str: 30 },
        saveProficiencies: { str: false, wis: true },
        skills: { stealth: 'expertise' },
        resources: { [`${ref('feature', 'rage').entryId}#rage`]: 5 },
      });
      expect(sheet.maxHitPoints).toMatchObject({ value: 50, edited: true });
      expect(sheet.armorClass).toMatchObject({ value: 9, edited: true });
      expect(sheet.speed).toMatchObject({ value: 20, edited: true });
      expect(sheet.initiative).toMatchObject({ value: 7, edited: true });
      expect(sheet.abilityScores.str).toBe(30);
      expect(sheet.abilityBreakdown.str.edited).toBe(true);
      expect(sheet.saves.str).toMatchObject({ proficient: false, bonus: 10, edited: true });
      expect(sheet.saves.wis).toMatchObject({ proficient: true, bonus: 2, edited: true });
      expect(sheet.skills.stealth).toMatchObject({ level: 'expertise', bonus: 6, edited: true });
      expect(sheet.resources[0]).toMatchObject({ max: 5, edited: true });
    });

    it('drop a granted save or weapon the player struck', () => {
      const sheet = sheetOf(brawlerBuild(2, { removed: ['save:str', 'weapon:martial'] }));
      expect(sheet.saves.str).toMatchObject({ proficient: false, bonus: 3, edited: false });
      expect(sheet.proficiencies.weapons.map((entry) => entry.name)).toEqual(['Simple weapons']);
    });
  });

  describe('ability scores', () => {
    const wanderer = (picks: string[], scores = SCORES) =>
      sheetOf({
        ...brawlerBuild(1),
        baseScores: scores,
        race: { race: ref('race', 'wanderer'), subrace: null, label: null },
        picks: { [`${ref('race', 'wanderer').entryId}#scores`]: picks },
      });

    it('count a distinct choice once per ability', () => {
      expect(wanderer(['str', 'con']).abilityScores).toMatchObject({ str: 17, con: 15 });
      expect(wanderer(['str', 'str']).abilityScores.str).toBe(17);
      expect(wanderer([]).choices.find((choice) => choice.key === `${ref('race', 'wanderer').entryId}#scores`)).toMatchObject({
        count: 2,
        picked: [],
        options: ['str', 'dex', 'con', 'int', 'wis', 'cha'],
      });
    });

    it('cap a raised score at 20 but keep a higher entered score', () => {
      expect(wanderer(['str'], { ...SCORES, str: 20 }).abilityScores.str).toBe(20);
      expect(wanderer(['str'], { ...SCORES, str: 21 }).abilityScores.str).toBe(21);
      expect(wanderer(['str'], { ...SCORES, str: 19 }).abilityScores.str).toBe(20);
    });

    it('drop the cap when a later bonus with a higher limit raises the score past it', () => {
      const improvement = { kind: 'asi' as const, bonuses: { con: 2 as const } };
      const build = brawlerBuild(8, { baseScores: { ...SCORES, con: 18 } });
      const levelled = {
        ...build,
        classes: build.classes.map((row) => ({
          ...row,
          levels: row.levels.map((level) => (level.characterLevel === 4 || level.characterLevel === 8 ? { ...level, improvement } : level)),
        })),
      };
      expect(sheetOf(levelled).abilityBreakdown.con).toMatchObject({ cap: 20 });
      const tome = testItem(library, 'tome-of-vigour', 'brom', true);
      const sheet = sheetOf(levelled, [tome]);
      expect(sheet.abilityScores.con).toBe(22);
      expect(sheet.abilityBreakdown.con.cap).toBeNull();
    });

    it('name the cap and the minimum that applied in the breakdown', () => {
      expect(wanderer(['str'], { ...SCORES, str: 20 }).abilityBreakdown.str).toMatchObject({ cap: 20, minimum: null });
      expect(wanderer(['str'], { ...SCORES, str: 18 }).abilityBreakdown.str).toMatchObject({ cap: null, minimum: null });
      const gauntlets = testItem(library, 'gauntlets-of-ogre-power', 'brom', true, { attuned: true });
      const weak = sheetOf(brawlerBuild(2, { baseScores: { ...SCORES, str: 8 } }), [gauntlets]);
      expect(weak.abilityBreakdown.str).toMatchObject({ cap: null, minimum: { value: 19, source: { id: gauntlets.id, name: 'Gauntlets of Ogre Power' } } });
      expect(sheetOf(brawlerBuild(2, { baseScores: { ...SCORES, str: 20 } }), [gauntlets]).abilityBreakdown.str.minimum).toBeNull();
    });

    it('take the race speed and resistance', () => {
      const sheet = wanderer([]);
      expect(sheet.speed.value).toBe(25);
      expect(sheet.resistances).toEqual([{ damage: 'poison', source: { id: ref('race', 'wanderer').entryId, name: 'Wanderer', level: null } }]);
      expect(sheet.raceLabel).toBe('Wanderer');
    });

    it('apply level improvements with the class level as their source', () => {
      const build = brawlerBuild(4);
      const fourth = build.classes[0]?.levels[3];
      if (fourth !== undefined) {
        fourth.improvement = { kind: 'asi', bonuses: { str: 2 } };
      }
      const sheet = sheetOf(build);
      expect(sheet.abilityScores.str).toBe(18);
      expect(sheet.abilityBreakdown.str.parts).toEqual([
        { source: { id: ref('class', 'brawler').entryId, name: 'Brawler', level: 4 }, bonus: 2, key: 'level:4', movable: false },
      ]);
    });
  });

  describe('equipped magic items', () => {
    const attuned = (slug: string) => testItem(library, slug, 'brom', true, { attuned: true });

    it('apply while equipped and attuned when attunement is needed', () => {
      const ringItem = attuned('ring-of-protection');
      const ring = sheetOf(brawlerBuild(2), [ringItem]);
      expect(ring.armorClass.value).toBe(15);
      expect(ring.saves.dex).toMatchObject({ bonus: 3, bonuses: [{ source: { id: ringItem.id, name: 'Ring of Protection', level: null }, value: 1 }] });
      expect(ring.features.map((feature) => feature.name)).toHaveLength(6);
      const unattuned = sheetOf(brawlerBuild(2), [testItem(library, 'ring-of-protection', 'brom', true)]);
      expect(unattuned.armorClass.value).toBe(14);
      expect(unattuned.features.map((feature) => feature.name)).not.toContain('Ring of Protection');
      const gauntlets = sheetOf(brawlerBuild(2, { baseScores: { ...SCORES, str: 8 } }), [attuned('gauntlets-of-ogre-power')]);
      expect(gauntlets.abilityScores.str).toBe(19);
    });

    it('make charges a resource and give a thisItem bonus to the item it is on', () => {
      const wand = testItem(library, 'wand-of-sparks', 'brom', true);
      const sheet = sheetOf(brawlerBuild(2), [wand, testItem(library, 'gleaming-leather', 'brom', true), testItem(library, 'spark-dagger', 'brom', true)]);
      expect(sheet.resources.find((resource) => resource.id === `item:${wand.id}`)).toMatchObject({
        name: 'Wand of Sparks',
        max: 7,
        pool: true,
        recovery: { on: 'dawn', amount: { kind: 'entered' } },
      });
      expect(sheet.armorClass).toMatchObject({
        value: 15,
        parts: [
          { kind: 'armor', name: 'Gleaming leather', value: 11 },
          { kind: 'ability', ability: 'dex', value: 2 },
          { kind: 'magic', name: 'Gleaming leather', value: 1 },
          { kind: 'bonus', source: 'Brawler', value: 1 },
        ],
      });
      expect(sheet.attacks[0]).toMatchObject({ source: { kind: 'weapon', name: 'Spark dagger' }, toHit: 6, proficient: true, damage: { modifier: 3 } });
    });

    it('add a thisItem damage bonus to the damage only', () => {
      const sheet = sheetOf(brawlerBuild(2), [testItem(library, 'searing-dagger', 'brom', true)]);
      expect(sheet.attacks[0]).toMatchObject({ source: { kind: 'weapon', name: 'Searing dagger' }, toHit: 5, damage: { modifier: 5 } });
    });

    it('ignore an equipped item the library does not know, with a warning', () => {
      const lost = testItem(library, 'ring-of-protection', 'brom', true, { attuned: true, libraryRef: { packId: 'gone', entryId: 'gone:magic-item:ring' } });
      const sheet = sheetOf(brawlerBuild(2), [lost]);
      expect(sheet.armorClass.value).toBe(14);
      expect(sheet.warnings).toEqual([{ kind: 'missingEntry', ref: { packId: 'gone', entryId: 'gone:magic-item:ring' } }]);
    });
  });

  describe('a multiclass', () => {
    const build: Build = {
      ...brawlerBuild(2),
      classes: [
        ...brawlerBuild(2).classes,
        {
          class: ref('class', 'cleric'),
          subclass: null,
          levels: [{ characterLevel: 3, hitPoints: { kind: 'average' }, improvement: null }],
          spellsKnown: ['guidance', 'missing-cantrip'],
        },
      ],
    };
    const sheet = sheetOf(build);

    it('keeps the first class saves, adds the multiclass proficiencies and warns about an unmet prerequisite', () => {
      expect(sheet.classLine).toBe('Brawler 2 / Cleric 1');
      expect(sheet.level).toBe(3);
      expect(sheet.saves.wis.proficient).toBe(false);
      expect(sheet.proficiencies.armor.map((entry) => entry.name)).toEqual(['Light armour', 'Medium armour', 'Shields']);
      expect(sheet.warnings).toEqual([
        { kind: 'missingSlug', type: 'spell', slug: 'missing-cantrip', source: { id: ref('class', 'cleric').entryId, name: 'Cleric', level: null } },
        { kind: 'multiclassPrerequisite', className: 'Cleric' },
      ]);
    });

    it('casts as a level 1 cleric with the known cantrip and counts the hit dice per class', () => {
      expect(sheet.spellSlots).toEqual([2, 0, 0, 0, 0, 0, 0, 0, 0]);
      expect(sheet.spellcasting).toMatchObject([{ name: 'Cleric', ability: 'wis', attack: 2, dc: 10, cantripsKnown: { have: 1, max: 3 }, prepared: { have: 0, max: 1 } }]);
      expect(sheet.spells.map((spell) => spell.name)).toEqual(['Guidance']);
      expect(sheet.hitDice).toEqual({ d6: 0, d8: 1, d10: 0, d12: 2 });
      expect(sheet.maxHitPoints.value).toBe(12 + 2 + 7 + 2 + 5 + 2);
    });

    it('counts hand-added prepared spells of the class list', () => {
      const character = automated(build);
      const prepared = derive(
        {
          ...character,
          spells: [
            { id: 'a', name: 'Bless', level: 1, prepared: true, alwaysPrepared: false, concentration: true, ritual: false, notes: '', libraryRef: ref('spell', 'bless'), source: null, countsFor: null },
            { id: 'b', name: 'Invisibility', level: 2, prepared: true, alwaysPrepared: false, concentration: true, ritual: false, notes: '', libraryRef: ref('spell', 'invisibility'), source: null, countsFor: null },
            { id: 'c', name: 'Own', level: 1, prepared: true, alwaysPrepared: false, concentration: false, ritual: false, notes: '', libraryRef: null, source: null, countsFor: null },
            { id: 'd', name: 'Off', level: 1, prepared: false, alwaysPrepared: false, concentration: false, ritual: false, notes: '', libraryRef: null, source: null, countsFor: null },
          ],
        },
        library,
        [],
      );
      expect(prepared.spellcasting[0]?.prepared).toEqual({ have: 2, max: 1 });
    });
  });

  describe('feature choices', () => {
    const withFeat = (feat: string, picks: Build['picks'] = {}) => {
      const build = brawlerBuild(4);
      const fourth = build.classes[0]?.levels[3];
      if (fourth !== undefined) {
        fourth.improvement = { kind: 'feat', feat: ref('feat', feat) };
      }
      return sheetOf({ ...build, picks: { ...build.picks, ...picks } });
    };
    const sturdyKey = `${ref('feat', 'sturdy').entryId}#option`;

    it('hold none of the variants a feat lists until one is picked', () => {
      const open = withFeat('sturdy');
      expect(open.features.map((feature) => feature.name)).not.toContain('Sturdy: Strength');
      expect(open.abilityScores).toMatchObject({ str: 16, con: 14 });
      expect(open.saves.dex.proficient).toBe(false);
      expect(open.choices.find((choice) => choice.key === sturdyKey)).toMatchObject({ count: 1, picked: [], options: ['sturdy-str', 'sturdy-con'] });
    });

    it('hold only the picked variant', () => {
      const picked = withFeat('sturdy', { [sturdyKey]: ['sturdy-con'] });
      expect(picked.features.map((feature) => feature.name).filter((name) => name.startsWith('Sturdy'))).toEqual(['Sturdy', 'Sturdy: Constitution']);
      expect(picked.abilityScores).toMatchObject({ str: 16, con: 15 });
      expect(picked.choices.some((choice) => choice.key === sturdyKey)).toBe(false);
    });

    it('add an ability-scoped skill bonus to the skills of that ability only', () => {
      const sheet = withFeat('rope-climber');
      expect(sheet.skills.athletics).toMatchObject({ level: 'proficient', bonus: 5, bonuses: [] });
      expect(sheet.skills.acrobatics.bonus).toBe(2);
      expect(sheet.skills.arcana.bonus).toBe(0);
      const unproficient = withFeat('rope-climber', { [`${ref('class', 'brawler').entryId}#skills`]: ['intimidation', 'survival'] });
      expect(unproficient.skills.athletics).toMatchObject({
        level: 'none',
        bonus: 4,
        bonuses: [{ source: { id: ref('feat', 'rope-climber').entryId, name: 'Rope Climber', level: null }, value: 1 }],
      });
    });

    it('do not offer a feature held through another choice, but keep this choice its own pick', () => {
      const key = `${ref('feature', 'additional-style').entryId}#style`;
      const open = sheetOf(brawlerBuild(6));
      expect(open.choices.find((choice) => choice.key === key)?.options).toEqual(['style-archery', 'style-brutal']);
      const picked = sheetOf(brawlerBuild(6, { picks: { ...brawlerBuild(6).picks, [key]: ['style-archery'] } }));
      expect(picked.features.find((feature) => feature.id === ref('feature', 'additional-style').entryId)?.choices[0]?.options).toEqual([
        'style-archery',
        'style-brutal',
      ]);
    });

    it('do not offer expertise in a skill already at expertise from another choice', () => {
      const first = `${ref('feature', 'expertise').entryId}#expertise`;
      const second = `${ref('feature', 'expertise-2').entryId}#expertise`;
      const open = sheetOf(brawlerBuild(6, { picks: { ...brawlerBuild(6).picks, [first]: ['athletics'] } }));
      expect(open.choices.find((choice) => choice.key === second)?.options).toEqual(['intimidation']);
      const picked = sheetOf(brawlerBuild(6, { picks: { ...brawlerBuild(6).picks, [first]: ['athletics'], [second]: ['intimidation'] } }));
      expect(picked.features.find((feature) => feature.id === ref('feature', 'expertise-2').entryId)?.choices[0]?.options).toEqual(['intimidation']);
    });
  });

  it('gives expertise only in a skill the character is proficient in', () => {
    const expertise = `${ref('feature', 'expertise').entryId}#expertise`;
    const unheld = sheetOf(brawlerBuild(1, { picks: { ...brawlerBuild(1).picks, [expertise]: ['survival'] } }));
    expect(unheld.skills.survival).toMatchObject({ level: 'none', bonus: 0 });
    const held = sheetOf(brawlerBuild(1, { picks: { ...brawlerBuild(1).picks, [expertise]: ['athletics'] } }));
    expect(held.skills.athletics).toMatchObject({ level: 'expertise', bonus: 7 });
  });

  it('counts a stored armour or weapon entry that names a grant in other words as that grant, not an extra', () => {
    const character = {
      ...automated(brawlerBuild(1, { race: { race: ref('race', 'elf'), subrace: ref('subrace', 'high-elf'), label: null } })),
      proficiencies: { tools: [], languages: [], armor: ['Light Armor', 'Heavy armour'], weapons: ['Longswords', 'Martial weapon', 'Whip'] },
    };
    const { proficiencies } = derive(character, library, []);
    expect(proficiencies.armor.map((entry) => [entry.name, entry.key])).toEqual([
      ['Light armour', 'armor:light'],
      ['Heavy armour', null],
    ]);
    expect(proficiencies.weapons.filter((entry) => entry.key === null).map((entry) => entry.name)).toEqual(['Whip']);
    expect(proficiencies.weapons.map((entry) => entry.name)).toContain('Longsword');
  });

  it('warns about a class the library does not have and still gives a sheet', () => {
    const sheet = sheetOf({ ...brawlerBuild(2), classes: [{ class: { packId: 'gone', entryId: 'gone:class:x' }, subclass: null, levels: [], spellsKnown: [] }] });
    expect(sheet.warnings).toEqual([{ kind: 'missingEntry', ref: { packId: 'gone', entryId: 'gone:class:x' } }]);
    expect(sheet.classes).toEqual([]);
    expect(sheet.level).toBe(1);
    expect(sheet.maxHitPoints.value).toBe(1);
    expect(sheet.armorClass.value).toBe(12);
  });

  it('labels each build class in build order, null for a class the library lacks', () => {
    const brawler = brawlerBuild(2);
    const gone = { class: { packId: 'gone', entryId: 'gone:class:x' }, subclass: null, levels: [], spellsKnown: [] };
    const sheet = sheetOf({ ...brawler, classes: [gone, ...brawler.classes] });
    expect(sheet.classLabels).toEqual([null, 'Brawler']);
    expect(sheet.classes.map((cls) => cls.label)).toEqual(['Brawler']);
  });
});
