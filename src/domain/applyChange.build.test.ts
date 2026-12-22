import { describe, expect, it } from 'vitest';
import { materialize } from '@/rules/materialize';
import { ref, testLibrary, testName, veylan, veylanItems } from '@/rules/testLibrary';
import { applyChange, type ChangeContext } from './applyChange';
import { emptyDetails, emptyOverrides, newCharacter, type Character, type LevelUp, type SpellSet } from './character';
import { spellFromEntry } from './libraryCopy';
import { listSpellId } from './listSpells';
import { PLAY_LIMITS, type Resource, type Spell } from './play';

const library = testLibrary();
const items = veylanItems(library);
const context: ChangeContext = { library, items };
const automated = materialize(veylan(), library, items);
const manual = newCharacter({ id: 'm', campaignId: 'k1', name: testName('Manual'), now: 1 });

const spell = (id: string, level: number, patch: Partial<Spell> = {}): Spell => ({
  id,
  name: id,
  level,
  prepared: false,
  alwaysPrepared: false,
  concentration: false,
  ritual: false,
  notes: '',
  libraryRef: null,
  source: null,
  countsFor: null,
  ...patch,
});

describe('applyChange on the build fields', () => {
  it('sets XP, the details and the spell sets', () => {
    expect(applyChange(manual, { field: 'xp', value: 2700 }).xp).toBe(2700);
    const details = { ...emptyDetails(), alignment: 'Chaotic good', backstory: 'Long.' };
    expect(applyChange(manual, { field: 'details', value: details }).details).toEqual(details);
    const sets: SpellSet[] = [{ id: 'day', name: 'Day', spellIds: ['a'] }];
    const withSets = applyChange(manual, { field: 'spellSets', value: sets });
    expect(withSets.spellSets).toEqual(sets);
    expect(withSets.spellSets[0]).not.toBe(sets[0]);
  });

  it('prepares exactly a set among the levelled spells and drops ids of spells that are gone', () => {
    const character: Character = {
      ...manual,
      spells: [spell('a', 1, { prepared: true }), spell('b', 1), spell('c', 0), spell('d', 2, { alwaysPrepared: true, prepared: true })],
      spellSets: [{ id: 'day', name: 'Day', spellIds: ['b', 'gone'] }],
    };
    const prepared = applyChange(character, { field: 'prepareSet', setId: 'day' });
    expect(prepared.spells.map((entry) => entry.prepared)).toEqual([false, true, false, true]);
    expect(prepared.spellSets).toEqual([{ id: 'day', name: 'Day', spellIds: ['b'] }]);
    expect(applyChange(character, { field: 'prepareSet', setId: 'missing' })).toBe(character);
  });

  const blessEntry = library.bySlug('spell', 'bless');
  const inflictEntry = library.bySlug('spell', 'inflict-wounds');
  if (blessEntry === undefined || inflictEntry === undefined) {
    throw new Error('No spell bless or inflict-wounds in the test library.');
  }
  const listBless = { ...spellFromEntry(blessEntry, listSpellId('bless')), prepared: false };

  it('prepares a list spell by storing it once, prepared', () => {
    const prepared = applyChange(manual, { field: 'prepareListSpell', spell: listBless }, context);
    expect(prepared.spells).toEqual([{ ...listBless, prepared: true }]);
    expect(applyChange(prepared, { field: 'prepareListSpell', spell: listBless }, context).spells).toEqual(prepared.spells);
  });

  it(`refuses a list spell once the sheet holds ${String(PLAY_LIMITS.spellsMax)} spells`, () => {
    const full = { ...manual, spells: Array.from({ length: PLAY_LIMITS.spellsMax }, (_, index) => spell(`s${String(index)}`, 1)) };
    expect(applyChange(full, { field: 'prepareListSpell', spell: listBless }, context).spells).toEqual(full.spells);
  });

  const clericId = ref('class', 'cleric').entryId;
  const untickBless = { field: 'spellPrepared', spellId: listBless.id, value: false } as const;
  const handMade = (character: Character) => character.spells.filter((entry) => entry.source === null);

  it('sends an unticked plain list spell of an automated cleric back to the list, and keeps a noted one unprepared', () => {
    const prepared = { ...automated, spells: [...automated.spells, { ...listBless, prepared: true, countsFor: clericId }] };
    expect(applyChange(prepared, untickBless, context).spells).toEqual(automated.spells);
    const noted = { ...automated, spells: [...automated.spells, { ...listBless, prepared: true, notes: 'Three allies', countsFor: clericId }] };
    expect(handMade(applyChange(noted, untickBless, context))).toEqual([{ ...listBless, prepared: false, notes: 'Three allies' }]);
  });

  it('keeps an unticked list spell unprepared on a manual sheet, without the library, or once no class list has it', () => {
    const preparedOn = (character: Character): Character => ({ ...character, spells: [...character.spells, { ...listBless, prepared: true, countsFor: clericId }] });
    expect(applyChange(preparedOn(manual), untickBless, context).spells).toEqual([listBless]);
    expect(handMade(applyChange(preparedOn(automated), untickBless))).toEqual([listBless]);

    const build = automated.build;
    if (build === null) {
      throw new Error('Veylan is automated.');
    }
    const classless = applyChange(preparedOn(automated), { field: 'build', value: { ...build, classes: [] } }, context);
    expect(handMade(applyChange(classless, untickBless, context))).toEqual([listBless]);

    const offList = { ...spell(listSpellId('off-pack'), 1, { prepared: true }), libraryRef: { packId: 'off', entryId: 'off:spell:off-pack' } };
    const withOffList = { ...automated, spells: [...automated.spells, offList] };
    expect(handMade(applyChange(withOffList, { field: 'spellPrepared', spellId: offList.id, value: false }, context))).toEqual([
      { ...offList, prepared: false },
    ]);
  });

  it('stores the list spells a set names again, sends plain ones it leaves out back to the list and keeps list ids it cannot resolve', () => {
    const inflict = spellFromEntry(inflictEntry, listSpellId('inflict-wounds'));
    const character: Character = {
      ...automated,
      spells: [...automated.spells, spell('a', 1, { prepared: true }), { ...inflict, prepared: true, countsFor: clericId }],
      spellSets: [{ id: 'day', name: 'Day', spellIds: ['a', listSpellId('bless'), listSpellId('off-pack'), 'gone'] }],
    };
    const prepared = applyChange(character, { field: 'prepareSet', setId: 'day' }, context);
    expect(handMade(prepared)).toEqual([spell('a', 1, { prepared: true }), { ...listBless, prepared: true }]);
    expect(prepared.spellSets).toEqual([{ id: 'day', name: 'Day', spellIds: ['a', listSpellId('bless'), listSpellId('off-pack')] }]);

    const withoutLibrary = applyChange(character, { field: 'prepareSet', setId: 'day' });
    expect(handMade(withoutLibrary)).toEqual([spell('a', 1, { prepared: true }), { ...inflict, prepared: false }]);
    expect(withoutLibrary.spellSets).toEqual(prepared.spellSets);
  });

  it('stores no list spell a set names once no class list has it, and keeps its id in the set', () => {
    const character: Character = {
      ...automated,
      spellSets: [{ id: 'day', name: 'Day', spellIds: [listSpellId('blink'), listSpellId('bless')] }],
    };
    const prepared = applyChange(character, { field: 'prepareSet', setId: 'day' }, context);
    expect(handMade(prepared)).toEqual([{ ...listBless, prepared: true }]);
    expect(prepared.spellSets).toEqual(character.spellSets);
  });

  it('keeps the list spells a set leaves out, unprepared, on a manual sheet', () => {
    const character: Character = {
      ...manual,
      spells: [{ ...listBless, prepared: true, countsFor: clericId }, spell('a', 1)],
      spellSets: [{ id: 'day', name: 'Day', spellIds: ['a'] }],
    };
    expect(applyChange(character, { field: 'prepareSet', setId: 'day' }, context).spells).toEqual([listBless, spell('a', 1, { prepared: true })]);
  });

  it('replaces the build and re-derives with the library, or leaves the numbers when there is none', () => {
    const build = automated.build;
    if (build === null) {
      throw new Error('Veylan is automated.');
    }
    const relabelled = { ...build, race: { ...build.race, race: ref('race', 'elf'), subrace: ref('subrace', 'high-elf'), label: null } };
    expect(applyChange(automated, { field: 'build', value: relabelled }, context).race).toBe('High Elf');
    const withoutContext = applyChange(automated, { field: 'build', value: relabelled });
    expect(withoutContext.race).toBe('Shore elf');
    expect(withoutContext.build).toEqual(relabelled);
    expect(withoutContext.build).not.toBe(relabelled);
  });

  it('sets and clears overrides of every kind', () => {
    const steps = [
      applyChange(automated, { field: 'override', value: { key: 'maxHitPoints', value: 40 } }, context),
      applyChange(automated, { field: 'override', value: { key: 'abilityScore', ability: 'wis', value: 20 } }, context),
      applyChange(automated, { field: 'override', value: { key: 'skill', skill: 'insight', value: 'proficient' } }, context),
      applyChange(automated, { field: 'override', value: { key: 'saveProficiency', ability: 'wis', value: false } }, context),
      applyChange(automated, { field: 'override', value: { key: 'spellSlot', level: 1, value: 2 } }, context),
      applyChange(automated, { field: 'override', value: { key: 'resource', source: `${ref('feature', 'channel-divinity').entryId}#channel-divinity`, value: 3 } }, context),
      applyChange(automated, { field: 'override', value: { key: 'spellAttack', source: ref('class', 'cleric').entryId, value: 9 } }, context),
    ];
    expect(steps[0]?.hitPoints.max).toBe(40);
    expect(steps[1]?.abilityScores.wis).toBe(20);
    expect(steps[2]?.skills.insight).toBe('proficient');
    expect(steps[3]?.saveProficiencies.wis).toBe(false);
    expect(steps[4]?.spellSlots[0]?.max).toBe(2);
    expect(steps[5]?.resources.find((resource) => resource.name === 'Channel Divinity')?.max).toBe(3);
    expect(steps[6]?.overrides.spellAttack).toEqual({ [ref('class', 'cleric').entryId]: 9 });
    const cleared = applyChange(steps[1] ?? automated, { field: 'override', value: { key: 'abilityScore', ability: 'wis', value: null } }, context);
    expect(cleared.overrides.abilityScores).toEqual({});
    expect(cleared.abilityScores.wis).toBe(17);
    const clearedSlot = applyChange(steps[4] ?? automated, { field: 'override', value: { key: 'spellSlot', level: 1, value: null } }, context);
    expect(clearedSlot.overrides.spellSlots).toEqual({});
    expect(clearedSlot.spellSlots[0]?.max).toBe(4);
  });

  it('levels up with a snapshot, heals by the hit points gained and undoes exactly', () => {
    const hurt: Character = { ...automated, hitPoints: { ...automated.hitPoints, current: 10 } };
    const levelUp: LevelUp = {
      class: ref('class', 'cleric'),
      subclass: null,
      hitPoints: { kind: 'rolled', roll: 3 },
      improvement: null,
      picks: { [`${ref('class', 'cleric').entryId}#skills`]: ['insight', 'religion'] },
      spellsKnown: { added: [], swapped: null, cantripSwapped: null },
    };

    const levelled = applyChange(hurt, { field: 'levelUp', value: levelUp, at: 99 }, context);

    expect(levelled.classes).toEqual([{ name: 'Cleric', level: 5 }]);
    expect(levelled.hitPoints).toEqual({ current: 14, max: 31, temporary: 0 });
    expect(levelled.skills.insight).toBe('proficient');
    expect(levelled.spells.map((entry) => entry.name)).toContain('Gaseous Form');
    expect(levelled.build?.classes[0]?.levels[4]).toEqual({ characterLevel: 5, hitPoints: { kind: 'rolled', roll: 3 }, improvement: null });
    expect(levelled.lastLevelUp).toEqual({ before: { ...hurt, lastLevelUp: undefined }, level: 5, at: 99 });
    expect(levelled.lastLevelUp?.before).not.toHaveProperty('lastLevelUp');
    expect(applyChange(levelled, { field: 'undoLevelUp' })).toEqual({ ...hurt, lastLevelUp: null });
    expect(applyChange(hurt, { field: 'undoLevelUp' })).toBe(hurt);
  });

  it('undoes a level-up against the current gear and drops the undo when the build loses a level', () => {
    const levelled = applyChange(automated, { field: 'levelUp', value: { class: ref('class', 'cleric'), subclass: null, hitPoints: { kind: 'average' }, improvement: null, picks: {}, spellsKnown: { added: [], swapped: null, cantripSwapped: null } }, at: 1 }, context);
    const unarmoured = applyChange(levelled, { field: 'undoLevelUp' }, { library, items: [] });
    expect(unarmoured.armorClass).toBe(automated.armorClass - 1);
    expect(unarmoured).toEqual(materialize({ ...automated, lastLevelUp: null }, library, []));

    const build = levelled.build;
    if (build === null) {
      throw new Error('Veylan is automated.');
    }
    const relabelled = applyChange(levelled, { field: 'build', value: { ...build, startingGold: 10 } }, context);
    expect(relabelled.lastLevelUp).toEqual(levelled.lastLevelUp);
    const shortened = { ...build, classes: build.classes.map((entry) => ({ ...entry, levels: entry.levels.slice(0, 4) })) };
    expect(applyChange(levelled, { field: 'build', value: shortened }, context).lastLevelUp).toBeNull();
  });

  it('keeps an automated character on its derived values when a stored field is edited directly', () => {
    const edits = [
      applyChange(automated, { field: 'abilityScore', ability: 'wis', value: 8 }, context),
      applyChange(automated, { field: 'armorClass', value: 25 }, context),
      applyChange(automated, { field: 'speed', value: 60 }, context),
      applyChange(automated, { field: 'hitPoints', part: 'max', value: 99 }, context),
      applyChange(automated, { field: 'skill', skill: 'arcana', value: 'expertise' }, context),
      applyChange(automated, { field: 'saveProficiency', ability: 'str', value: true }, context),
      applyChange(automated, { field: 'classes', value: [{ name: 'Wizard', level: 9 }] }, context),
      applyChange(automated, { field: 'race', value: 'Dwarf' }, context),
      applyChange(automated, { field: 'spellSlotMax', level: 1, value: 9 }, context),
      applyChange(automated, { field: 'resources', value: [] }, context),
    ];
    for (const edited of edits) {
      expect(edited).toEqual(automated);
    }
    expect(applyChange(automated, { field: 'armorClass', value: 25 }).armorClass).toBe(25);
  });

  it('starts a new class on level-up with its multiclass proficiencies and known spells', () => {
    const levelUp: LevelUp = {
      class: ref('class', 'brawler'),
      subclass: null,
      hitPoints: { kind: 'average' },
      improvement: null,
      picks: {},
      spellsKnown: { added: ['bless'], swapped: { out: 'thaumaturgy', in: 'guidance' }, cantripSwapped: null },
    };
    const levelled = applyChange(automated, { field: 'levelUp', value: levelUp, at: 1 }, context);
    expect(levelled.classes).toEqual([
      { name: 'Cleric', level: 4 },
      { name: 'Brawler', level: 1 },
    ]);
    expect(levelled.build?.classes[1]).toEqual({
      class: ref('class', 'brawler'),
      subclass: null,
      levels: [{ characterLevel: 5, hitPoints: { kind: 'average' }, improvement: null }],
      spellsKnown: ['bless'],
    });
    expect(levelled.proficiencies.weapons).toContain('Martial weapons');
    expect(applyChange(manual, { field: 'levelUp', value: levelUp, at: 1 }, context)).toBe(manual);
  });

  it('swaps a known spell only when it is known and keeps each known spell once', () => {
    const levelUp = (swapped: LevelUp['spellsKnown']['swapped']): LevelUp => ({
      class: ref('class', 'cleric'),
      subclass: null,
      hitPoints: { kind: 'average' },
      improvement: null,
      picks: {},
      spellsKnown: { added: ['guidance', 'light'], swapped, cantripSwapped: null },
    });
    const known = (swapped: LevelUp['spellsKnown']['swapped']) =>
      applyChange(automated, { field: 'levelUp', value: levelUp(swapped), at: 1 }).build?.classes[0]?.spellsKnown;
    expect(known({ out: 'thaumaturgy', in: 'sacred-flame' })).toEqual(['guidance', 'spare-the-dying', 'brine-spark', 'light', 'sacred-flame']);
    expect(known({ out: 'fire-bolt', in: 'sacred-flame' })).toEqual(['guidance', 'spare-the-dying', 'thaumaturgy', 'brine-spark', 'light']);
  });

  it('levels up without the library by keeping the stored numbers', () => {
    const levelled = applyChange(automated, {
      field: 'levelUp',
      value: { class: ref('class', 'cleric'), subclass: null, hitPoints: { kind: 'average' }, improvement: null, picks: {}, spellsKnown: { added: [], swapped: null, cantripSwapped: null } },
      at: 1,
    });
    expect(levelled.hitPoints).toEqual(automated.hitPoints);
    expect(levelled.classes).toEqual(automated.classes);
    expect(levelled.build?.classes[0]?.levels).toHaveLength(5);
  });

  it('makes an automated character manual, keeping its numbers and dropping sources and overrides', () => {
    const edited = applyChange(automated, { field: 'override', value: { key: 'maxHitPoints', value: 40 } }, context);
    const manualNow = applyChange(edited, { field: 'manualToggle', value: { to: 'manual' } }, context);
    expect(manualNow.build).toBeNull();
    expect(manualNow.hitPoints.max).toBe(40);
    expect(manualNow.abilityScores).toEqual(edited.abilityScores);
    expect(manualNow.overrides).toEqual(emptyOverrides());
    expect(manualNow.spells.every((entry) => entry.source === null)).toBe(true);
    expect(manualNow.resources.every((entry) => entry.source === null)).toBe(true);
    expect(manualNow.spells).toHaveLength(edited.spells.length);
  });

  it('makes a manual character automated with its numbers as overrides and base scores, leaving out what the rules give', () => {
    const handMade = (id: string, name: string): Resource => ({ id, name, max: 2, used: 1, pool: false, source: null, recovery: { on: 'shortRest', amount: { kind: 'all' } } });
    const hero: Character = {
      ...manual,
      classes: [{ name: 'Priest', level: 3 }],
      abilityScores: { str: 8, dex: 14, con: 13, int: 10, wis: 15, cha: 12 },
      hitPoints: { current: 12, max: 22, temporary: 0 },
      armorClass: 15,
      speed: 25,
      skills: { ...manual.skills, arcana: 'expertise' },
      saveProficiencies: { ...manual.saveProficiencies, con: true },
      proficiencies: { tools: [], languages: ['Common', 'Giant'], armor: ['Light armour'], weapons: [] },
      spells: [spell('h1', 1, { name: ' entangle ' }), spell('h2', 1, { name: 'Gloom Mark' })],
      resources: [handMade('r1', 'CHANNEL DIVINITY'), handMade('r2', 'Luck')],
    };
    const toAutomated = (from: Character) =>
      applyChange(
        from,
        {
          field: 'manualToggle',
          value: {
            to: 'automated',
            race: { race: ref('race', 'elf'), subrace: null, label: null },
            background: null,
            classes: [{ class: ref('class', 'cleric'), subclass: ref('subclass', 'tide'), spellsKnown: [] }],
            picks: {},
          },
        },
        context,
      );
    const toggled = toAutomated(hero);
    expect(toggled.build).toMatchObject({
      baseScores: { ...hero.abilityScores, dex: 12 },
      abilityMethod: 'manual',
      classes: [
        {
          class: ref('class', 'cleric'),
          subclass: ref('subclass', 'tide'),
          levels: [
            { characterLevel: 1, hitPoints: { kind: 'max' }, improvement: null },
            { characterLevel: 2, hitPoints: { kind: 'average' }, improvement: null },
            { characterLevel: 3, hitPoints: { kind: 'average' }, improvement: null },
          ],
        },
      ],
    });
    expect(toggled.overrides).toEqual({
      ...emptyOverrides(),
      maxHitPoints: 22,
      armorClass: 15,
      speed: 25,
      skills: { arcana: 'expertise' },
      saveProficiencies: { con: true },
    });
    expect(toggled).toMatchObject({ hitPoints: { current: 12, max: 22 }, armorClass: 15, speed: 25, race: 'Elf' });
    expect(toggled.abilityScores).toEqual(hero.abilityScores);
    expect(toggled.saveProficiencies).toMatchObject({ con: true, wis: true, cha: true });
    expect(toggled.proficiencies.languages).toEqual(['Common', 'Elvish', 'Giant']);
    expect(toggled.proficiencies.armor).toEqual(['Light armour', 'Medium armour', 'Shields']);
    expect(toggled.classes).toEqual([{ name: 'Cleric', level: 3 }]);
    expect(toggled.spells.filter((entry) => entry.source === null).map((entry) => entry.id)).toEqual(['h2']);
    expect(toggled.spells.map((entry) => entry.name)).toContain('Entangle');
    expect(toggled.resources.filter((entry) => entry.source === null).map((entry) => entry.id)).toEqual(['r2']);
    expect(toggled.resources.map((entry) => entry.name)).toContain('Channel Divinity');

    const clumsy = toAutomated({ ...hero, abilityScores: { ...hero.abilityScores, dex: 2 } });
    expect(clumsy.build?.baseScores.dex).toBe(1);
    expect(clumsy.abilityScores.dex).toBe(3);

    const nimble = toAutomated({ ...hero, abilityScores: { ...hero.abilityScores, dex: 19 } });
    expect(nimble.build?.baseScores.dex).toBe(17);
    expect(nimble.abilityScores.dex).toBe(19);
    const peak = toAutomated({ ...hero, abilityScores: { ...hero.abilityScores, dex: 20 } });
    expect(peak.build?.baseScores.dex).toBe(18);
    expect(peak.abilityScores.dex).toBe(20);

    const matching = toAutomated({
      ...hero,
      hitPoints: { current: 12, max: 21, temporary: 0 },
      armorClass: 13,
      speed: 30,
      skills: { ...hero.skills, perception: 'proficient' },
      saveProficiencies: { ...hero.saveProficiencies, wis: true },
    });
    expect(matching.overrides).toEqual({ ...emptyOverrides(), skills: { arcana: 'expertise' }, saveProficiencies: { con: true } });
    expect(matching).toMatchObject({ hitPoints: { max: 21 }, armorClass: 13, speed: 30, skills: { perception: 'proficient' }, saveProficiencies: { wis: true } });

    const raceless = applyChange(
      { ...hero, race: 'Tabaxi' },
      { field: 'manualToggle', value: { to: 'automated', race: null, background: null, classes: [{ class: ref('class', 'cleric'), subclass: null, spellsKnown: [] }], picks: {} } },
      context,
    );
    expect(raceless.race).toBe('Tabaxi');
  });
});
