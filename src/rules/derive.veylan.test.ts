import { describe, expect, it } from 'vitest';
import type { Character } from '@/domain/character';
import type { Item } from '@/domain/inventory';
import type { EntryType } from '@/domain/pack';
import { coreRules, refIn } from '@/levelup/testRules';
import { preparedSpellIds } from '@/spells/spellSets';
import { hasPreparedToggle } from '@/spells/spellView';
import { ABILITIES } from './abilities';
import { derive, type Sheet } from './derive';
import { materialize } from './materialize';
import { testItem, veylan, veylanCoreBuild, veylanItems } from './testLibrary';
import { levelForXp, xpToNextLevel } from './xp';

// Veylan, the level 4 Tide cleric: every value in the rules rows comes out of
// his picks. The entries are the bundled SRD and the made-up test-extras pack (Tide, Dockhand, Gift of the Deep).
const rules = coreRules();
const { library } = rules;
const idOf = (type: EntryType, slug: string) => refIn(rules, type, slug).entryId;

const build = veylanCoreBuild(library);
const character: Character = { ...veylan(), build };
const items: Item[] = veylanItems(library);
const sheet: Sheet = derive({ ...character, build }, library, items);

const byName = (rows: readonly { name: string }[]) => rows.map((row) => row.name);
const source = (type: EntryType, slug: string, name: string, level: number | null = null) => ({ id: idOf(type, slug), name, level });
// The SRD's cleric and paladin Channel Divinity are one shared pool (page 57).
const channelDivinity = 'shared:channel-divinity';
const freeCast = (spell: string) => `${idOf('feature', 'gift-of-the-deep-wis')}#spell:${spell}`;

describe('Veylan at level 4', () => {
  it('is Cleric (Tide) 4, shown as a Shore elf', () => {
    expect(sheet.classLine).toBe('Cleric (Tide) 4');
    expect(sheet.classes).toEqual([{ name: 'Cleric', subclass: 'Tide', level: 4, label: 'Cleric (Tide)' }]);
    expect(sheet.raceLabel).toBe('Shore elf');
    expect(sheet.level).toBe(4);
    expect(sheet.proficiencyBonus).toBe(2);
    expect(sheet.warnings).toEqual([]);
  });

  it('has 2,700 XP and needs 6,500 for level 5', () => {
    expect(levelForXp(character.xp)).toBe(4);
    expect(xpToNextLevel(sheet.level)).toBe(6500);
  });

  it('has the standard array plus the elf +2 Dex, the high elf +1 moved to Wisdom and Gift of the Deep +1 Wisdom', () => {
    expect(sheet.abilityScores).toEqual({ str: 8, dex: 16, con: 13, int: 10, wis: 17, cha: 12 });
    expect(sheet.abilityBreakdown.wis).toEqual({
      base: 15,
      edited: false,
      cap: null,
      minimum: null,
      parts: [
        { source: source('subrace', 'high-elf', 'High Elf'), bonus: 1, key: `${idOf('subrace', 'high-elf')}#0`, movable: true },
        { source: source('feat', 'gift-of-the-deep', 'Gift of the Deep'), bonus: 1, key: `${idOf('feature', 'gift-of-the-deep-wis')}#0`, movable: false },
      ],
    });
    expect(sheet.abilityBreakdown.int.parts).toEqual([]);
    expect(sheet.abilityBreakdown.dex.parts.map((part) => part.bonus)).toEqual([2]);
  });

  it('is proficient in Wisdom and Charisma saves from the cleric', () => {
    expect(ABILITIES.map((ability) => [ability, sheet.saves[ability].proficient, sheet.saves[ability].bonus])).toEqual([
      ['str', false, -1],
      ['dex', false, 3],
      ['con', false, 1],
      ['int', false, 0],
      ['wis', true, 5],
      ['cha', true, 3],
    ]);
    expect(sheet.saves.wis.source).toEqual(source('class', 'cleric', 'Cleric'));
  });

  // Athletics: Str -1 + proficiency 2. Sleight of Hand: Dex +3 + 2. Deception and Stealth stay unproficient: Cha +1, Dex +3.
  it('has Athletics, Sleight of Hand and Perception from Dockhand and Keen Senses, with the cleric skills left open', () => {
    expect(sheet.skills.athletics).toMatchObject({ level: 'proficient', bonus: 1, source: { name: 'Dockhand' } });
    expect(sheet.skills['sleight-of-hand']).toMatchObject({ level: 'proficient', bonus: 5, source: { name: 'Dockhand' } });
    expect(sheet.skills.deception).toMatchObject({ level: 'none', bonus: 1, source: null });
    expect(sheet.skills.stealth).toMatchObject({ level: 'none', bonus: 3, source: null });
    expect(sheet.skills.perception).toMatchObject({ level: 'proficient', bonus: 5, source: { name: 'Elf' } });
    expect(sheet.skills.insight).toMatchObject({ level: 'none', bonus: 3, source: null });
    expect(sheet.skills.medicine).toMatchObject({ level: 'none', bonus: 3 });
    expect(sheet.skills.religion).toMatchObject({ level: 'none', bonus: 0 });
    expect(sheet.choices).toEqual([
      {
        key: `${idOf('class', 'cleric')}#skills`,
        source: source('class', 'cleric', 'Cleric'),
        classId: idOf('class', 'cleric'),
        spec: { type: 'skill', from: ['history', 'insight', 'medicine', 'persuasion', 'religion'] },
        count: 2,
        picked: [],
        wasted: [],
        invalid: [],
        options: ['history', 'insight', 'medicine', 'persuasion', 'religion'],
        classSpells: null,
      },
    ]);
    expect(sheet.passivePerception).toEqual({ value: 15, perception: 5, bonuses: [] });
  });

  it("has the navigator's tools and the gaming set from Dockhand, in its order, and the disguise kit as an extra", () => {
    const dockhand = source('background', 'dockhand', 'Dockhand');
    expect(sheet.proficiencies.tools).toEqual([
      { name: "Navigator's tools", proficiency: 'proficient', ability: 'wis', key: 'tool:navigators-tools', source: dockhand },
      { name: 'Playing card set', proficiency: 'proficient', ability: 'wis', key: 'tool:playing-card-set', source: dockhand },
      { name: 'Disguise kit', proficiency: 'proficient', ability: 'cha', key: null, source: null },
    ]);
  });

  it('speaks Common, Elvish and Celestial', () => {
    expect(byName(sheet.proficiencies.languages)).toEqual(['Common', 'Elvish', 'Celestial']);
    expect(sheet.proficiencies.languages.map((entry) => entry.key)).toEqual(['language:common', 'language:elvish', 'language:celestial']);
  });

  it('wears light and medium armour and shields, and fights with simple weapons, shortswords, longbows and the rapier', () => {
    expect(byName(sheet.proficiencies.armor)).toEqual(['Light armour', 'Medium armour', 'Shields']);
    expect(byName(sheet.proficiencies.weapons)).toEqual(['Simple weapons', 'Shortsword', 'Longbow', 'Rapier']);
    expect(sheet.proficiencies.weapons.at(-1)).toEqual({ name: 'Rapier', key: null, source: null });
  });

  it('has 27 hit points from four d8s and Con +1, and four d8 hit dice', () => {
    expect(sheet.maxHitPoints).toEqual({
      value: 27,
      edited: false,
      parts: [
        { level: 1, die: 'd8', gained: 9 },
        { level: 2, die: 'd8', gained: 6 },
        { level: 3, die: 'd8', gained: 6 },
        { level: 4, die: 'd8', gained: 6 },
      ],
      bonuses: [],
    });
    expect(sheet.hitDice).toEqual({ d6: 0, d8: 4, d10: 0, d12: 0 });
  });

  it('has AC 14 in leather armour, initiative +3, speed 30 and darkvision 60', () => {
    expect(sheet.armorClass).toMatchObject({
      value: 14,
      edited: false,
      parts: [
        { kind: 'armor', name: 'Leather Armor', value: 11 },
        { kind: 'ability', ability: 'dex', value: 3 },
      ],
      warnings: [],
    });
    expect(sheet.initiative).toEqual({ value: 3, edited: false, dexterity: 3, bonuses: [] });
    expect(sheet.speed).toEqual({ value: 30, edited: false, base: { source: source('race', 'elf', 'Elf'), value: 30 }, bonuses: [] });
    expect(sheet.senses).toEqual([{ sense: 'darkvision', range: 60, source: source('race', 'elf', 'Elf') }]);
  });

  // Unarmoured AC is 10 + Dex; leather is 11 + Dex and a shield adds 2 (SRD 5.1, Equipment, Armor table).
  it('has AC 16 with a shield added to his leather and 13 with nothing worn', () => {
    const withShield = derive({ ...character, build }, library, [...items, testItem(library, 'shield', 'veylan', true)]);
    expect(withShield.armorClass).toMatchObject({ value: 16, parts: [{ kind: 'armor', value: 11 }, { kind: 'ability', value: 3 }, { kind: 'shield', name: 'Shield', value: 2 }] });
    const unarmoured = derive({ ...character, build }, library, items.map((item) => ({ ...item, equipped: false })));
    expect(unarmoured.armorClass).toMatchObject({ value: 13, parts: [{ kind: 'unarmored', value: 10 }, { kind: 'ability', value: 3 }] });
  });

  it('has one Channel Divinity per short rest, a free Web per long rest and a free cast of the picked spell per short rest', () => {
    const longRest = { on: 'longRest', amount: { kind: 'all' }, onShortRest: null };
    const shortRest = { on: 'shortRest', amount: { kind: 'all' } };
    const giftOfTheDeep = source('feat', 'gift-of-the-deep', 'Gift of the Deep');
    expect(sheet.resources).toEqual([
      { id: freeCast('web'), name: 'Web', max: 1, edited: false, pool: false, recovery: longRest, source: giftOfTheDeep, fedBy: [] },
      { id: freeCast('guiding-bolt'), name: 'Guiding Bolt', max: 1, edited: false, pool: false, recovery: shortRest, source: giftOfTheDeep, fedBy: [] },
      {
        id: channelDivinity,
        name: 'Channel Divinity',
        max: 1,
        edited: false,
        pool: false,
        recovery: { on: 'shortRest', amount: { kind: 'all' } },
        source: source('class', 'cleric', 'Cleric', 2),
        fedBy: [],
      },
    ]);
  });

  it('lists the Tide and cleric actions with their Channel Divinity use', () => {
    expect(sheet.actions.map(({ type, name, costs }) => [type, name, costs[0]?.resource ?? null])).toEqual([
      ['action', 'Channel Divinity: Turn Undead', channelDivinity],
      ['action', 'Salt Ward', null],
      ['action', 'Channel Divinity: Riptide', channelDivinity],
      ['bonus', 'Steer the current', null],
      ['action', 'Web', freeCast('web')],
      ['action', 'Guiding Bolt', freeCast('guiding-bolt')],
    ]);
    // DC 13 = 8 + proficiency 2 + Wis 3; +5 to hit = 2 + 3. Guiding Bolt does 4d6 at 1st level (SRD 5.1).
    expect(sheet.actions.filter((action) => action.castingAbility !== null)).toMatchObject([
      { castingAbility: 'wis', spellLine: { save: { dc: 13, ability: 'dex', half: false }, conditions: ['restrained'] } },
      { castingAbility: 'wis', spellLine: { attack: { kind: 'spell', toHit: 5 }, hitDamage: [{ dice: '4d6', modifier: 0, type: 'radiant' }] } },
    ]);
  });

  it('attacks with the rapier, shortsword, light crossbow and dagger at +5', () => {
    const lines = sheet.attacks.map(({ source: from, mode, toHit, damage, range }) => [
      from.kind === 'weapon' ? from.name : 'unarmed',
      mode,
      toHit,
      damage === null ? null : `${damage.dice ?? ''}+${String(damage.modifier)} ${damage.type}`,
      range,
    ]);
    expect(lines).toEqual([
      ['Rapier', 'melee', 5, '1d8+3 piercing', null],
      ['Shortsword', 'melee', 5, '1d6+3 piercing', null],
      ['Crossbow, light', 'ranged', 5, '1d8+3 piercing', { normal: 80, long: 320 }],
      ['Dagger', 'melee', 5, '1d4+3 piercing', null],
      ['Dagger', 'thrown', 5, '1d4+3 piercing', { normal: 20, long: 60 }],
      ['unarmed', 'melee', 1, '+0 bludgeoning', null],
    ]);
    expect(sheet.attacks.every((attack) => attack.proficient)).toBe(true);
    expect(sheet.attacksPerAction).toBe(1);
  });

  it('casts cleric spells with Wisdom at +5 and DC 13, prepares 7 and knows 4 cantrips', () => {
    const noTables = { list: null, listUpTo: null, cantripsKnown: null, spellsKnown: null, book: null, schools: null, prepared: null };
    expect(sheet.spellSlots).toEqual([4, 3, 0, 0, 0, 0, 0, 0, 0]);
    expect(sheet.pactSlots).toEqual({ count: 0, level: 1 });
    expect(sheet.spellcasting).toEqual([
      {
        key: idOf('class', 'cleric'),
        name: 'Cleric',
        ability: 'wis',
        attack: 5,
        dc: 13,
        edited: { attack: false, dc: false },
        list: { classes: ['cleric'], spells: [] },
        listUpTo: 2,
        cantripsKnown: { have: 4, max: 4 },
        spellsKnown: null,
        book: null,
        schools: null,
        prepared: { have: 0, max: 7 },
      },
      { key: idOf('subrace', 'high-elf'), name: 'High Elf', ability: 'int', attack: 2, dc: 10, edited: { attack: false, dc: false }, ...noTables },
      { key: idOf('feat', 'gift-of-the-deep'), name: 'Gift of the Deep', ability: 'wis', attack: 5, dc: 13, edited: { attack: false, dc: false }, ...noTables },
    ]);
  });

  it('has the four cantrips, Mage Hand, the domain spells of levels 1 and 3 and the two feat spells', () => {
    const rows = sheet.spells.map(({ name, level, alwaysPrepared, ability, freeCasts, from }) => [name, level, alwaysPrepared, ability, freeCasts.length > 0, from.name]);
    expect(rows).toEqual([
      ['Guidance', 0, false, 'wis', false, 'Cleric'],
      ['Spare the Dying', 0, false, 'wis', false, 'Cleric'],
      ['Thaumaturgy', 0, false, 'wis', false, 'Cleric'],
      ['Brine Spark', 0, false, 'wis', false, 'Cleric'],
      ['Entangle', 1, true, 'wis', false, 'Tide'],
      ['Silent Image', 1, true, 'wis', false, 'Tide'],
      ['Blur', 2, true, 'wis', false, 'Tide'],
      ['Darkvision', 2, true, 'wis', false, 'Tide'],
      ['Mage Hand', 0, true, 'int', false, 'High Elf'],
      ['Web', 2, true, 'wis', true, 'Gift of the Deep'],
      ['Guiding Bolt', 1, true, 'wis', true, 'Gift of the Deep'],
    ]);
  });

  it('lists the features by owner, without Destroy Undead at level 5', () => {
    expect(sheet.features.map((feature) => [feature.name, feature.source.name, feature.source.level])).toEqual([
      ['Cleric', 'Cleric', null],
      ['Spellcasting: Cleric', 'Cleric', 1],
      ['Divine Domain', 'Cleric', 1],
      ['Domain Spells', 'Cleric', 1],
      ['Channel Divinity', 'Cleric', 2],
      ['Channel Divinity: Turn Undead', 'Cleric', 2],
      ['Divine Domain feature', 'Cleric', 2],
      ['Domain Spells', 'Cleric', 3],
      ['Ability Score Improvement', 'Cleric', 4],
      ['Salt Ward', 'Tide', 1],
      ['Channel Divinity: Riptide', 'Tide', 2],
      ['Darkvision', 'Elf', null],
      ['Keen Senses', 'Elf', null],
      ['Fey Ancestry', 'Elf', null],
      ['Trance', 'Elf', null],
      ['Elf Weapon Training', 'High Elf', null],
      ['High Elf Cantrip', 'High Elf', null],
      ['Extra Language', 'High Elf', null],
      ['Dockhand', 'Dockhand', null],
      ['Harbour Friends', 'Dockhand', null],
      ['Gift of the Deep', 'Gift of the Deep', null],
      ['Gift of the Deep', 'Gift of the Deep', null],
      ['Wisdom', 'Gift of the Deep', null],
    ]);
    expect(sheet.features.find((feature) => feature.id === idOf('feat', 'gift-of-the-deep'))).toMatchObject({ level: null, notes: [], choices: [] });
    expect(sheet.features.find((feature) => feature.id === idOf('feature', 'gift-of-the-deep-ability'))?.choices[0]).toMatchObject({
      count: 1,
      picked: ['gift-of-the-deep-wis'],
      options: ['gift-of-the-deep-wis', 'gift-of-the-deep-con'],
    });
  });

  it('materialises into the stored fields the screens read, and stays the same when run again', () => {
    const stored = materialize(character, library, items);

    expect(stored).toMatchObject({
      race: 'Shore elf',
      classes: [{ name: 'Cleric', level: 4 }],
      abilityScores: { str: 8, dex: 16, con: 13, int: 10, wis: 17, cha: 12 },
      saveProficiencies: { str: false, dex: false, con: false, int: false, wis: true, cha: true },
      skills: { athletics: 'proficient', 'sleight-of-hand': 'proficient', perception: 'proficient', deception: 'none', insight: 'none' },
      hitPoints: { current: 1, max: 27, temporary: 0 },
      armorClass: 14,
      speed: 30,
      proficiencies: {
        tools: [
          { name: "Navigator's tools", proficiency: 'proficient', ability: 'wis' },
          { name: 'Playing card set', proficiency: 'proficient', ability: 'wis' },
          { name: 'Disguise kit', proficiency: 'proficient', ability: 'cha' },
        ],
        languages: ['Common', 'Elvish', 'Celestial'],
        armor: ['Light armour', 'Medium armour', 'Shields'],
        weapons: ['Simple weapons', 'Shortsword', 'Longbow', 'Rapier'],
      },
      hitDice: { d8: { max: 4, used: 0 } },
    });
    expect(stored.spellSlots.map((slot) => slot.max)).toEqual([4, 3, 0, 0, 0, 0, 0, 0, 0]);
    expect(stored.resources.map((resource) => [resource.name, resource.max, resource.used, resource.source !== null])).toEqual([
      ['Web', 1, 0, true],
      ['Guiding Bolt', 1, 0, true],
      ['Channel Divinity', 1, 0, true],
    ]);
    expect(stored.spells).toHaveLength(11);
    expect(stored.spells.every((spell) => spell.source !== null && spell.prepared)).toBe(true);
    expect(materialize(stored, library, items)).toEqual(stored);
  });
});

// Gift of the Deep's spells are learned ("known"), not prepared through the cleric.
describe("Veylan's Gift of the Deep spells", () => {
  const stored = materialize(character, library, items);
  const featSpells = ['Web', 'Guiding Bolt'];
  const unprepared = { ...stored, spells: stored.spells.map((spell) => ({ ...spell, prepared: false })) };

  it('are always ready, with no Prepared box, and keep their free casts', () => {
    const rows = stored.spells.filter((spell) => featSpells.includes(spell.name));
    expect(rows.map(({ name, alwaysPrepared }) => [name, alwaysPrepared])).toEqual([
      ['Web', true],
      ['Guiding Bolt', true],
    ]);
    expect(rows.some(hasPreparedToggle)).toBe(false);
    expect(sheet.spells.filter((spell) => featSpells.includes(spell.name)).map((spell) => spell.freeCasts.map((cast) => cast.resource))).toEqual([
      [freeCast('web')],
      [freeCast('guiding-bolt')],
    ]);
  });

  it('give their spells and the domain spells a row with every Prepared mark off', () => {
    const lines = derive({ ...unprepared, build }, library, items).spellLines.filter((line) => line.level > 0);
    expect(lines.map((line) => line.name)).toEqual(['Entangle', 'Guiding Bolt', 'Silent Image', 'Blur', 'Darkvision', 'Web']);
    expect(lines.filter((line) => line.line !== null).map((line) => line.name)).toEqual(['Entangle', 'Guiding Bolt', 'Web']);
  });

  it('stay out of the prepared count and of a saved spell set while marked prepared', () => {
    const marked = { ...stored, spells: stored.spells.map((spell) => ({ ...spell, prepared: true })) };
    expect(derive({ ...marked, build }, library, items).spellcasting[0]?.prepared).toEqual({ have: 0, max: 7 });
    expect(preparedSpellIds(marked.spells)).toEqual([]);
  });

  it('become always ready on a character stored before, keeping its Prepared marks', () => {
    const before = { ...unprepared, spells: unprepared.spells.map((spell) => (featSpells.includes(spell.name) ? { ...spell, alwaysPrepared: false } : spell)) };
    const after = materialize(before, library, items);
    expect(after.spells.filter((spell) => featSpells.includes(spell.name)).map(({ alwaysPrepared, prepared }) => [alwaysPrepared, prepared])).toEqual([
      [true, false],
      [true, false],
    ]);
    expect(after).toEqual(unprepared);
  });
});
