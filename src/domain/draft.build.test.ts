import { describe, expect, it } from 'vitest';
import type { Warning } from '@/rules/derive';
import { ref, TEST_FEATS_RULE_ID, testLibrary, testRulesPack, VEYLAN_SCORES, veylanBuild } from '@/rules/testLibrary';
import {
  applyDraftChange,
  draftCharacter,
  draftProgress,
  emptyDraftBuild,
  equipmentPickKey,
  equippedByDefault,
  finishDraft,
  lacksEquipAtStart,
  levelsUpTo,
  newDraft,
  startingArms,
  startLevelOf,
  unavailableParts,
  unfinishedParts,
  upgradeDraftV2,
  upgradeDraftV3,
  type ArmsKind,
  type Draft,
  type DraftBuild,
} from './draft';
import { libraryOf } from './library';
import { libraryEntriesOf } from './pack';

const library = testLibrary();

function ids(): () => string {
  let next = 0;
  return () => {
    next += 1;
    return `i${String(next)}`;
  };
}

function veylanDraftBuild(): DraftBuild {
  const kept = Object.entries(veylanBuild()).filter(([key]) => !['baseScores', 'abilityMethod', 'pointBuyBudget'].includes(key));
  return { ...(Object.fromEntries(kept) as Omit<DraftBuild, 'equipAtStart'>), equipAtStart: {} };
}

const empty = newDraft({ id: 'd1', campaignId: 'k1', now: 1_000 });

const automated: Draft = {
  ...empty,
  name: 'Veylan',
  abilityMethod: 'standardArray',
  abilityScores: { ...VEYLAN_SCORES },
  proficiencies: { tools: [{ name: 'Disguise kit', proficiency: 'proficient', ability: 'cha' }], languages: [], armor: [], weapons: ['Rapier'] },
  build: {
    ...veylanDraftBuild(),
    classes: [{ class: ref('class', 'cleric'), subclass: ref('subclass', 'tide'), levels: [{ characterLevel: 1, hitPoints: { kind: 'max' }, improvement: null }], spellsKnown: ['guidance'] }],
    equipmentChoices: { 'equipment-2': 1, 'equipment-3': 0 },
    picks: {},
  },
};

describe('a draft with a build', () => {
  it('upgrades an old draft to a manual one and keeps a build', () => {
    const { build, ...old } = empty;
    expect(build).toBeNull();
    expect(upgradeDraftV2(old)).toEqual(empty);
    expect(upgradeDraftV2({ ...old, build: emptyDraftBuild() })).toEqual({ ...empty, build: emptyDraftBuild() });
  });

  it('stores a copy of the build and clears it', () => {
    const build = emptyDraftBuild();
    const changed = applyDraftChange(empty, { field: 'build', value: build });
    expect(changed.build).toEqual(build);
    expect(changed.build).not.toBe(build);
    expect(applyDraftChange(changed, { field: 'build', value: null }).build).toBeNull();
  });

  it('drops the hand marks and typed numbers when the rules are switched on, and keeps them when switched off', () => {
    const marked: Draft = {
      ...empty,
      name: 'Veylan',
      abilityScores: { ...VEYLAN_SCORES },
      saveProficiencies: { ...empty.saveProficiencies, con: true },
      skills: { ...empty.skills, stealth: 'proficient' },
      hitPoints: { max: 12 },
      armorClass: 15,
      speed: 25,
      proficiencies: automated.proficiencies,
    };
    const on = applyDraftChange(marked, { field: 'build', value: emptyDraftBuild() });
    expect(on).toEqual({
      ...marked,
      build: emptyDraftBuild(),
      saveProficiencies: empty.saveProficiencies,
      skills: empty.skills,
      hitPoints: { max: null },
      armorClass: null,
      speed: null,
    });
    const typed = { ...marked, build: emptyDraftBuild() };
    expect(applyDraftChange(typed, { field: 'build', value: { ...emptyDraftBuild(), background: ref('background', 'dockhand') } })).toMatchObject({
      skills: marked.skills,
      armorClass: 15,
    });
    expect(applyDraftChange(typed, { field: 'build', value: null })).toEqual({ ...marked, build: null });
  });

  it('needs the name, race, a class with a level, the background and the scores', () => {
    const blank = { ...empty, build: emptyDraftBuild() };
    expect(finishDraft(blank, library, 9, ids())).toEqual({ ok: false, missing: ['basics', 'class', 'background', 'abilities'], unavailable: [] });
    const noLevels = { ...automated, build: { ...veylanDraftBuild(), classes: [{ ...veylanDraftBuild().classes[0], levels: [] }] } } as Draft;
    expect(finishDraft(noLevels, library, 9, ids())).toEqual({ ok: false, missing: ['class'], unavailable: [] });
    expect(finishDraft({ ...automated, build: { ...veylanDraftBuild(), background: null } }, library, 9, ids())).toEqual({ ok: false, missing: ['background'], unavailable: [] });
    expect(() => finishDraft(automated, null, 9, ids())).toThrow('needs the library');
  });

  it('finishes into a materialised level 1 character with its starting gear and coins', () => {
    const result = finishDraft(automated, library, 9_000, ids());
    if (!result.ok) {
      throw new Error(`Should finish: ${result.missing.join(', ')}`);
    }
    const { character, items } = result;
    expect(character).toMatchObject({
      id: 'd1',
      campaignId: 'k1',
      name: 'Veylan',
      race: 'Shore elf',
      classes: [{ name: 'Cleric', level: 1 }],
      abilityScores: { str: 8, dex: 16, con: 13, int: 10, wis: 16, cha: 12 },
      hitPoints: { current: 9, max: 9, temporary: 0 },
      armorClass: 16,
      speed: 30,
      coins: { cp: 0, sp: 0, ep: 0, gp: 10, pp: 0 },
      createdAt: 1_000,
      updatedAt: 9_000,
    });
    expect(character.build).toMatchObject({ baseScores: VEYLAN_SCORES, abilityMethod: 'standardArray', pointBuyBudget: 27 });
    expect(character.overrides).toMatchObject({ maxHitPoints: null, armorClass: null, speed: null, skills: {}, saveProficiencies: {} });
    expect(character.proficiencies.weapons).toEqual(['Simple weapons', 'Shortsword', 'Longbow', 'Rapier']);
    expect(character.spells.map((spell) => spell.name)).toEqual(['Guidance', 'Entangle', 'Silent Image']);
    expect(items.map((item) => [item.name, item.quantity, item.holder, item.gear !== null, item.libraryRef !== null])).toEqual([
      ['Shield', 1, { kind: 'character', id: 'd1' }, true, true],
      ['holy symbol', 1, { kind: 'character', id: 'd1' }, false, false],
      ['Leather armor', 1, { kind: 'character', id: 'd1' }, true, true],
      ['Crossbow, light', 1, { kind: 'character', id: 'd1' }, true, true],
      ['Crossbow bolts', 20, { kind: 'character', id: 'd1' }, false, true],
      ['Rope', 1, { kind: 'character', id: 'd1' }, false, true],
      ['Tarred gloves', 1, { kind: 'character', id: 'd1' }, false, false],
      ['Pouch', 1, { kind: 'character', id: 'd1' }, false, true],
    ]);
    expect(items.every((item) => item.campaignId === 'k1' && item.createdAt === 9_000)).toBe(true);
    expect(items.filter((item) => item.equipped).map((item) => item.name)).toEqual(['Shield', 'Leather armor', 'Crossbow, light']);
    expect(new Set(items.map((item) => item.id)).size).toBe(items.length);
  });

  it('takes the hand-set fields as overrides and extras', () => {
    const edited: Draft = {
      ...automated,
      hitPoints: { max: 12 },
      armorClass: 15,
      speed: 25,
      skills: { ...automated.skills, insight: 'proficient' },
      saveProficiencies: { ...automated.saveProficiencies, con: true },
    };
    const result = finishDraft(edited, library, 9, ids());
    if (!result.ok) {
      throw new Error('Should finish.');
    }
    expect(result.character.overrides).toMatchObject({ maxHitPoints: 12, armorClass: 15, speed: 25, skills: { insight: 'proficient' }, saveProficiencies: { con: true } });
    expect(result.character).toMatchObject({ hitPoints: { current: 12, max: 12 }, armorClass: 15, speed: 25 });
    expect(result.character.skills.insight).toBe('proficient');
    expect(result.character.saveProficiencies.con).toBe(true);
  });

  it('takes starting gold instead of the class and background equipment and unpacks a pack into a container', () => {
    const build: DraftBuild = {
      ...emptyDraftBuild(),
      race: { race: ref('race', 'elf'), subrace: null, label: null },
      classes: [{ class: ref('class', 'brawler'), subclass: null, levels: [{ characterLevel: 1, hitPoints: { kind: 'max' }, improvement: null }], spellsKnown: [] }],
      equipmentChoices: { 'equipment-1': 0, 'equipment-2': 0 },
    };
    const gold = finishDraft({ ...automated, build: { ...build, background: ref('background', 'dockhand'), startingGold: 50 } }, library, 9, ids());
    expect(gold.ok && gold.items).toEqual([]);
    expect(gold.ok && gold.character.coins.gp).toBe(50);

    const packed = finishDraft({ ...automated, build: { ...build, background: ref('background', 'dockhand') } }, library, 9, ids());
    if (!packed.ok) {
      throw new Error('Should finish.');
    }
    const pack = packed.items.find((item) => item.name === "Explorer's pack");
    expect(pack).toMatchObject({ isContainer: true, quantity: 1, holder: { kind: 'character', id: 'd1' } });
    expect(packed.items.map((item) => [item.name, item.quantity, item.holder.kind])).toEqual([
      ['Dagger', 2, 'character'],
      ['Rapier', 1, 'character'],
      ["Explorer's pack", 1, 'character'],
      ['Rope', 1, 'container'],
      ['torch', 10, 'container'],
      ['Rope', 1, 'character'],
      ['Tarred gloves', 1, 'character'],
      ['Pouch', 1, 'character'],
    ]);
    expect(packed.items.filter((item) => item.holder.kind === 'container').every((item) => item.holder.id === pack?.id)).toBe(true);
    expect(packed.character.coins.gp).toBe(10);
  });
});

describe('an automated draft at Finish', () => {
  const brawler: DraftBuild = {
    ...emptyDraftBuild(),
    race: { race: ref('race', 'elf'), subrace: null, label: null },
    background: ref('background', 'dockhand'),
    classes: [{ class: ref('class', 'brawler'), subclass: null, levels: levelsUpTo(1), spellsKnown: [] }],
    equipmentChoices: { 'equipment-1': 0, 'equipment-2': 1 },
  };
  const weaponKey = equipmentPickKey(ref('class', 'brawler').entryId, 'equipment-2.1.0');

  it('copies the item picked for a category piece from the library', () => {
    const picked = finishDraft({ ...automated, build: { ...brawler, picks: { [weaponKey]: ['dagger'] } } }, library, 9, ids());
    if (!picked.ok) {
      throw new Error('Should finish.');
    }
    expect(picked.items.filter((item) => item.name === 'Dagger').map((item) => [item.quantity, item.libraryRef !== null])).toEqual([
      [2, true],
      [1, true],
    ]);
  });

  it('names an unpicked category piece after the category', () => {
    const unpicked = finishDraft({ ...automated, build: brawler }, library, 9, ids());
    expect(unpicked.ok && unpicked.items.find((item) => item.libraryRef === null && item.name === 'simple weapon')).toBeTruthy();
  });

  it('gives one item per pick of a category piece of two, the rest as the category', () => {
    const pack = testRulesPack();
    const twoWeapons = { kind: 'category', weapon: 'simple', quantity: 2 } as const;
    pack.entries.classes = pack.entries.classes.map((entry) => {
      const { startingEquipment } = entry.progression;
      const choices = startingEquipment.choices.map((choice) => ({
        ...choice,
        options: choice.options.map((option) => (option.kind === 'category' ? twoWeapons : option)),
      }));
      return { ...entry, progression: { ...entry.progression, startingEquipment: { ...startingEquipment, choices } } };
    });
    const twoLibrary = libraryOf(libraryEntriesOf(pack), [TEST_FEATS_RULE_ID]);
    const weapons = (picks: string[]) => {
      const result = finishDraft({ ...automated, build: { ...brawler, picks: { [weaponKey]: picks } } }, twoLibrary, 9, ids());
      return result.ok ? result.items.slice(2, -3).map((item) => [item.name, item.quantity, item.libraryRef !== null]) : [];
    };
    expect(weapons(['dagger', 'dagger'])).toEqual([['Dagger', 2, true]]);
    expect(weapons(['dagger', 'rapier'])).toEqual([['Dagger', 1, true], ['Rapier', 1, true]]);
    expect(weapons(['dagger'])).toEqual([['Dagger', 1, true], ['simple weapon', 1, false]]);
    expect(weapons([])).toEqual([['simple weapon', 2, false]]);
  });

  it('keeps a typed Max HP only for a level 1 start', () => {
    const typed = { ...automated, hitPoints: { max: 30 } };
    const atFour = { ...brawler, classes: [{ ...brawler.classes[0], levels: levelsUpTo(4) }] } as DraftBuild;
    expect(draftCharacter(typed, atFour, { ...VEYLAN_SCORES }, 9).overrides.maxHitPoints).toBeNull();
    expect(draftCharacter(typed, brawler, { ...VEYLAN_SCORES }, 9).overrides.maxHitPoints).toBe(30);
    const result = finishDraft({ ...typed, build: atFour }, library, 9, ids());
    expect(result.ok && result.character.hitPoints).toEqual({ current: 13, max: 13, temporary: 0 });
  });

  it('refuses picks the library lacks, naming their part', () => {
    const gone = (build: DraftBuild) => finishDraft({ ...automated, build }, library, 9, ids());
    const refused = (unavailable: string[]) => ({ ok: false, missing: [], unavailable });
    const cleric = automated.build?.classes[0];
    if (automated.build === null || cleric === undefined) {
      throw new Error('The draft has a class.');
    }
    const { build } = automated;
    expect(gone({ ...build, race: { race: ref('race', 'gone'), subrace: null, label: null } })).toEqual(refused(['basics']));
    expect(gone({ ...build, race: { race: ref('race', 'elf'), subrace: ref('subrace', 'gone'), label: null } })).toEqual(refused(['basics']));
    expect(gone({ ...build, classes: [{ ...cleric, class: ref('class', 'gone') }] })).toEqual(refused(['class']));
    expect(gone({ ...build, classes: [{ ...cleric, subclass: ref('subclass', 'gone') }] })).toEqual(refused(['class']));
    expect(gone({ ...build, background: ref('background', 'gone') })).toEqual(refused(['background']));
    expect(gone({ ...build, classes: [{ ...cleric, spellsKnown: ['guidance', 'gone'] }] })).toEqual(refused(['spells']));
    expect(gone({ ...build, picks: { [`${ref('feature', 'high-elf-cantrip').entryId}#cantrip`]: ['gone'] } })).toEqual(refused(['spells']));
  });

  it('finishes at level 1 and hands on a higher starting level', () => {
    const atFour = { ...brawler, classes: [{ ...brawler.classes[0], levels: levelsUpTo(4) }] } as DraftBuild;
    expect(startLevelOf(atFour)).toBe(4);
    const result = finishDraft({ ...automated, build: atFour }, library, 9, ids());
    if (!result.ok) {
      throw new Error('Should finish.');
    }
    expect(result.levelUpTo).toBe(4);
    expect(result.character.classes).toEqual([{ name: 'Brawler', level: 1 }]);
    expect(result.character.build?.classes[0]?.levels).toEqual(levelsUpTo(1));
    const atOne = finishDraft({ ...automated, build: brawler }, library, 9, ids());
    expect(atOne.ok && atOne.levelUpTo).toBeNull();
  });

  it('builds the same level 1 character the preview shows', () => {
    const atFour = { ...brawler, classes: [{ ...brawler.classes[0], levels: levelsUpTo(4) }] } as DraftBuild;
    const preview = draftCharacter(automated, atFour, { ...VEYLAN_SCORES }, 9);
    expect(preview.build.classes[0]?.levels).toEqual(levelsUpTo(1));
    expect(preview.build.baseScores).toEqual(VEYLAN_SCORES);
    expect(levelsUpTo(3).map((level) => level.hitPoints.kind)).toEqual(['max', 'average', 'average']);
  });
});

describe('unavailableParts', () => {
  const build = { ...veylanDraftBuild(), race: { race: ref('race', 'elf'), subrace: ref('subrace', 'high-elf'), label: null } };
  const source = (slug: string, type: 'race' | 'background' | 'class') => ({ id: ref(type, slug).entryId, name: slug, level: null });

  it('puts each missing entry or slug in the part that picked it', () => {
    const warnings: Warning[] = [
      { kind: 'missingEntry', ref: ref('subrace', 'high-elf') },
      { kind: 'missingSlug', type: 'feature', slug: 'gone', source: source('dockhand', 'background') },
      { kind: 'missingSlug', type: 'spell', slug: 'gone', source: source('elf', 'race') },
      { kind: 'missingEntry', ref: ref('subclass', 'gone') },
      { kind: 'multiclassPrerequisite', className: 'Cleric' },
    ];
    expect(unavailableParts(build, warnings, [])).toEqual(['basics', 'class', 'background', 'spells']);
    expect(unavailableParts(build, [], [])).toEqual([]);
  });

  it('puts a missing subrace between the race and the stored subrace in the race part', () => {
    const mistvale = { ...build, race: { race: ref('race', 'elf'), subrace: ref('subrace', 'mistvale-elf'), label: null } };
    const missingParent: Warning = { kind: 'missingSlug', type: 'subrace', slug: 'high-elf', source: { id: ref('subrace', 'mistvale-elf').entryId, name: 'Mistvale Elf', level: null } };
    expect(unavailableParts(mistvale, [missingParent], [])).toEqual(['basics']);
  });
});

describe('draftProgress for an automated draft', () => {
  const blank: Draft = { ...empty, build: emptyDraftBuild() };

  it('lists its own parts, the spells only when the build casts', () => {
    expect(draftProgress(blank).order).toEqual(['basics', 'class', 'background', 'abilities', 'proficiencies', 'combat']);
    expect(draftProgress(blank, { spellPicks: { open: 3, picked: 0, over: 0 }, choices: {}, unavailable: [], hasArms: false }).order).toEqual([
      'basics',
      'class',
      'background',
      'abilities',
      'proficiencies',
      'spells',
      'combat',
    ]);
    expect(draftProgress(blank).required).toEqual(['basics', 'class', 'background', 'abilities']);
  });

  it('is ready with race, class, background and scores, whatever choices are open', () => {
    const progress = draftProgress(automated, {
      spellPicks: { open: 2, picked: 1, over: 0 },
      choices: { basics: { open: 0, over: 0 }, class: { open: 2, over: 0 }, background: { open: 1, over: 1 } },
      unavailable: [],
      hasArms: true,
    });
    expect(progress.ready).toBe(true);
    expect(unfinishedParts(progress)).toEqual([]);
    expect(progress.doneCount).toBe(5);
    expect(progress.parts).toMatchObject({
      basics: { status: 'done' },
      class: { status: 'choices', open: 2, over: 0 },
      background: { status: 'choices', open: 1, over: 1 },
      abilities: { status: 'done' },
      proficiencies: { status: 'done' },
      spells: { status: 'missing', missing: ['spells'] },
      combat: { status: 'done' },
      equip: { status: 'done' },
    });
    expect(progress.order.at(-1)).toBe('equip');
    expect(progress.required).not.toContain('equip');
  });

  it('tells open choices only once a part is done', () => {
    const open = { spellPicks: null, choices: { basics: { open: 1, over: 0 }, class: { open: 1, over: 0 } }, unavailable: [], hasArms: false };
    expect(draftProgress({ ...blank, name: 'Veylan' }, open).parts).toMatchObject({
      basics: { status: 'missing', missing: ['race'] },
      class: { status: 'notStarted' },
    });
  });

  it('marks the parts whose picks the library lacks and is not ready', () => {
    const progress = draftProgress(automated, { spellPicks: null, choices: {}, unavailable: ['class', 'spells'], hasArms: false });
    expect(progress.parts).toMatchObject({ class: { status: 'unavailable' }, spells: { status: 'unavailable' }, combat: { status: 'notStarted' } });
    expect(progress).toMatchObject({ ready: false, unavailable: ['class', 'spells'] });
    expect(unfinishedParts(progress)).toEqual([]);
  });

  it('tells the states of the spells and the calculated parts', () => {
    expect(draftProgress(blank, { spellPicks: { open: 0, picked: 0, over: 0 }, choices: {}, unavailable: [], hasArms: false }).parts.spells).toEqual({ status: 'done' });
    expect(draftProgress(blank, { spellPicks: { open: 2, picked: 0, over: 0 }, choices: {}, unavailable: [], hasArms: false }).parts.spells).toEqual({ status: 'notStarted' });
    expect(draftProgress(blank, { spellPicks: { open: 0, picked: 5, over: 1 }, choices: {}, unavailable: [], hasArms: false }).parts.spells).toEqual({
      status: 'choices',
      open: 0,
      over: 1,
    });
    expect(draftProgress(blank).parts.combat).toEqual({ status: 'notStarted' });
    expect(draftProgress(blank).parts.proficiencies).toEqual({ status: 'notStarted' });
    expect(draftProgress({ ...blank, build: { ...emptyDraftBuild(), removed: ['weapon:longsword'] } }).parts.proficiencies).toEqual({
      status: 'done',
    });
    expect(draftProgress({ ...blank, name: 'Veylan' }).parts.basics).toEqual({ status: 'missing', missing: ['race'] });
  });
});

describe('the armour and weapons equipped at the start', () => {
  const brawler: DraftBuild = {
    ...emptyDraftBuild(),
    race: { race: ref('race', 'elf'), subrace: null, label: null },
    background: ref('background', 'dockhand'),
    classes: [{ class: ref('class', 'brawler'), subclass: null, levels: levelsUpTo(1), spellsKnown: [] }],
    equipmentChoices: { 'equipment-1': 0, 'equipment-2': 1 },
    picks: { [equipmentPickKey(ref('class', 'brawler').entryId, 'equipment-2.1.0')]: ['dagger'] },
  };
  const equippedAtFinish = (build: DraftBuild) => {
    const result = finishDraft({ ...automated, build }, library, 9, ids());
    if (!result.ok) {
      throw new Error('Should finish.');
    }
    return result.items.filter((item) => item.equipped).map((item) => [item.name, item.quantity]);
  };

  it('ticks the first body armour, shield, melee and ranged weapon by default', () => {
    const arm = (key: string, kind: ArmsKind, chosen = true, thrown = false) => ({ key, kind, chosen, thrown });
    const arms = [arm('a', 'body'), arm('b', 'melee'), arm('c', 'shield'), arm('d', 'body'), arm('e', 'melee'), arm('f', 'ranged'), arm('g', 'shield'), arm('h', 'ranged')];
    expect([...equippedByDefault(arms)].sort()).toEqual(['a', 'b', 'c', 'f']);
    expect(equippedByDefault([])).toEqual(new Set());
  });

  it('prefers what the player chose to fixed gear, and a melee weapon that is not thrown', () => {
    const arm = (key: string, kind: ArmsKind, chosen: boolean, thrown = false) => ({ key, kind, chosen, thrown });
    expect([...equippedByDefault([arm('fixed armour', 'body', false), arm('chosen armour', 'body', true)])]).toEqual(['chosen armour']);
    expect([...equippedByDefault([arm('javelins', 'melee', false, true), arm('handaxes', 'melee', true, true), arm('greataxe', 'melee', true)])]).toEqual(['greataxe']);
    expect([...equippedByDefault([arm('javelins', 'melee', false, true), arm('handaxes', 'melee', true, true)])]).toEqual(['handaxes']);
    expect([...equippedByDefault([arm('club', 'melee', false), arm('handaxes', 'melee', true, true)])]).toEqual(['club']);
    expect([...equippedByDefault([arm('darts', 'ranged', false, true), arm('bow', 'ranged', true)])]).toEqual(['bow']);
  });

  it('lists the armour and weapons of the starting gear, a stack as one row and a thrown weapon as melee', () => {
    expect(startingArms(brawler, library)).toEqual([
      { key: 'class:fixed.0.0', name: 'Dagger', quantity: 2, kind: 'melee', equipped: false },
      { key: 'class:equipment-1.0.0', name: 'Rapier', quantity: 1, kind: 'melee', equipped: true },
      { key: 'class:equipment-2.1.0#dagger', name: 'Dagger', quantity: 1, kind: 'melee', equipped: false },
    ]);
    expect(equippedAtFinish(brawler)).toEqual([['Rapier', 1]]);
  });

  it('equips exactly what is ticked at Finish', () => {
    const changed = { ...brawler, equipAtStart: { 'class:fixed.0.0': true, 'class:equipment-1.0.0': false, 'class:equipment-2.1.0#dagger': true } };
    expect(startingArms(changed, library).map((arm) => arm.equipped)).toEqual([true, false, true]);
    expect(equippedAtFinish(changed)).toEqual([
      ['Dagger', 2],
      ['Dagger', 1],
    ]);
    expect(equippedAtFinish({ ...brawler, equipAtStart: { 'class:equipment-1.0.0': false } })).toEqual([]);
  });

  it('keys background gear by its background, so a tick does not move to another background', () => {
    const pack = testRulesPack();
    pack.entries.backgrounds = pack.entries.backgrounds.flatMap((background) => [
      { ...background, startingEquipment: [{ name: 'Rapier', item: 'rapier', quantity: 1 }] },
      { ...background, id: `${background.id}-2`, startingEquipment: [{ name: 'Shortsword', item: 'shortsword', quantity: 1 }] },
    ]);
    const twoLibrary = libraryOf(libraryEntriesOf(pack), [TEST_FEATS_RULE_ID]);
    const classless = { ...brawler, classes: [], background: ref('background', 'dockhand') };
    const [rapier] = startingArms(classless, twoLibrary);
    if (rapier === undefined) {
      throw new Error('Expected the rapier.');
    }
    expect(rapier).toMatchObject({ key: `${ref('background', 'dockhand').entryId}#0`, name: 'Rapier', equipped: true });
    const unticked = { ...classless, equipAtStart: { [rapier.key]: false } };
    expect(startingArms(unticked, twoLibrary)[0]?.equipped).toBe(false);
    const other = { ...unticked, background: ref('background', 'dockhand-2') };
    expect(startingArms(other, twoLibrary)).toMatchObject([{ name: 'Shortsword', equipped: true }]);
  });

  it('ticks a light crossbow as the ranged weapon next to the melee one', () => {
    const crossbow = { ...brawler, equipmentChoices: { 'equipment-1': 1, 'equipment-2': 0 }, picks: {} };
    expect(equippedAtFinish(crossbow)).toEqual([
      ['Dagger', 2],
      ['Crossbow, light', 1],
    ]);
  });

  it('has nothing to equip with starting gold, so the step is left out', () => {
    const gold = { ...brawler, startingGold: 40 };
    expect(startingArms(gold, library)).toEqual([]);
    expect(draftProgress({ ...automated, build: gold }).order).not.toContain('equip');
  });

  it('gives a draft from before the step its defaults, and keeps ticks and manual drafts', () => {
    const { equipAtStart, ...before } = brawler;
    const old = { ...empty, build: before };
    expect(equipAtStart).toEqual({});
    expect(lacksEquipAtStart(old)).toBe(true);
    expect(upgradeDraftV3(old)).toEqual({ ...empty, build: brawler });
    const ticked = { ...empty, build: { ...brawler, equipAtStart: { 'class:fixed.0.0': false } } };
    expect(lacksEquipAtStart(ticked)).toBe(false);
    expect(upgradeDraftV3(ticked)).toEqual(ticked);
    expect(lacksEquipAtStart(empty)).toBe(false);
    expect(upgradeDraftV3(empty)).toEqual(empty);
  });
});
