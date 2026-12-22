import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { choiceStatusText } from '@/characters/automationText';
import {
  draftProgress,
  emptyDraftBuild,
  equipmentPickKey,
  finishDraft,
  newDraft,
  startingArms,
  type Draft,
  type DraftBuild,
} from '@/domain/draft';
import type { EquipmentOption } from '@/domain/effects';
import { libraryOf, type Library } from '@/domain/library';
import { CUSTOM_ORIGIN_RULE_ID, FEATS_RULE_ID, libraryEntriesOf, libraryRefOf, type EntryType, type LibraryEntry, type LibraryRef, type PackFile } from '@/domain/pack';
import { parsePack } from '@/domain/packSchema';
import { packFilePath, testExtrasPack } from '@/domain/testPacks';
import { i18n } from '@/i18n/i18n';
import { featOptions } from '@/levelup/levelUpPlan';
import { derive, type OpenChoice } from '@/rules/derive';
import { alsoFrom } from '@/rules/deriveProficiencies';
import { hearthbornEntries, TEST_ORIGIN_RULE_ID } from '@/rules/testLibrary';
import {
  bonusMoveRefused,
  buildGrants,
  choicePickCount,
  choiceOptions,
  draftSheet,
  skillChoiceFor,
  partChoices,
  previewOf,
  prunedBuild,
  racialIds,
  spellPicksOf,
  withBackground,
  withBonusTarget,
  withChoicePick,
  withClass,
  withEquipAtStart,
  withEquipmentChoice,
  withItemPick,
  withPick,
  withPicks,
  withRace,
  withRaceLabel,
  withSpellKnown,
  withStartingGold,
  withStartLevel,
  withSubclass,
  withSubrace,
  type BuildPart,
  type Rules,
} from './draftBuild';

function bundledEntries(id: string): LibraryEntry[] {
  const result = parsePack(readFileSync(packFilePath(id), 'utf8'));
  if (!result.ok) {
    throw new Error(`The ${id} pack is ${result.reason}.`);
  }
  const pack: PackFile = result.pack;
  return libraryEntriesOf(pack);
}

const srd = bundledEntries('srd-5.1');
const entries = [...srd, ...libraryEntriesOf(testExtrasPack())];
const library = libraryOf(entries, [FEATS_RULE_ID, CUSTOM_ORIGIN_RULE_ID]);
const rules: Rules = { library, entries };

function refOf(type: EntryType, slug: string): LibraryRef {
  const entry = library.bySlug(type, slug);
  if (entry === undefined) {
    throw new Error(`No ${type} ${slug} in the bundled packs.`);
  }
  return libraryRefOf(entry);
}

const base: Draft = { ...newDraft({ id: 'd1', campaignId: 'k1', now: 1 }), name: 'Veylan' };

// Each change goes through prunedBuild, as the guide saves it.
function saved(build: DraftBuild, ...changes: ((build: DraftBuild) => DraftBuild)[]): DraftBuild {
  return changes.reduce((current, change) => prunedBuild(change(current), library), build);
}

function onlyChoice(draft: Draft, build: DraftBuild, part: BuildPart, type: OpenChoice['spec']['type']): OpenChoice {
  const [choice, ...others] = partChoices(draftSheet(draft, build, library), build, part).filter((each) => each.spec.type === type);
  if (choice === undefined || others.length > 0) {
    throw new Error(`Expected one ${type} choice on ${part}.`);
  }
  return choice;
}

function ids(): () => string {
  let next = 0;
  return () => {
    next += 1;
    return `i${String(next)}`;
  };
}

describe("Veylan's level 1 through the guide", () => {
  const draft: Draft = { ...base, abilityMethod: 'standardArray', abilityScores: { str: 8, dex: 14, con: 13, int: 10, wis: 15, cha: 12 } };
  const picked = saved(
    emptyDraftBuild(),
    (build) => withRace(build, refOf('race', 'elf')),
    (build) => withSubrace(build, refOf('subrace', 'high-elf')),
    (build) => withRaceLabel(build, 'Shore elf'),
    (build) => withClass(build, refOf('class', 'cleric')),
    (build) => withStartLevel(build, 4),
    (build) => withSubclass(build, refOf('subclass', 'tide')),
    (build) => withBackground(build, refOf('background', 'dockhand')),
  );
  const highElfBonus = `${refOf('subrace', 'high-elf').entryId}#0`;
  const withDraft = { ...draft, build: picked };
  const build = saved(
    picked,
    (current) => withBonusTarget(current, highElfBonus, 'wis', 'int'),
    (current) => withPick(current, onlyChoice(withDraft, picked, 'background', 'tool').key, 'playing-card-set', true),
    (current) => withPick(current, onlyChoice(withDraft, picked, 'basics', 'language').key, 'celestial', true),
    (current) => withPick(current, onlyChoice(withDraft, picked, 'spells', 'spell').key, 'mage-hand', true),
    (current) => withSpellKnown(current, 'guidance', true),
    (current) => withSpellKnown(current, 'spare-the-dying', true),
    (current) => withSpellKnown(current, 'thaumaturgy', true),
  );
  const veylan: Draft = { ...draft, build };
  const sheet = draftSheet(veylan, build, library);

  it('moves the High Elf +1 to Wisdom, where the Elf +2 may not follow', () => {
    expect(sheet.abilityScores).toMatchObject({ str: 8, dex: 16, con: 13, int: 10, wis: 16, cha: 12 });
    expect(bonusMoveRefused(sheet, racialIds(build, library), `${refOf('race', 'elf').entryId}#0`, 'wis')).toBe(true);
  });

  it('is ready with his picks and leaves the cleric skills open', () => {
    const progress = draftProgress(veylan, previewOf(sheet, build, library));
    expect(progress.ready).toBe(true);
    expect(spellPicksOf(sheet)).toEqual({ open: 0, picked: 4, over: 0 });
    expect(progress.parts.class).toEqual({ status: 'choices', open: 2, over: 0 });
    expect(partChoices(sheet, build, 'class').map((choice) => [choice.spec.type, choice.picked])).toEqual([['skill', []]]);
  });

  it('finishes into the level 1 cleric, with the Dockhand gear and three level-ups to go', () => {
    const result = finishDraft(veylan, library, 9, ids());
    if (!result.ok) {
      throw new Error(`Should finish: ${[...result.missing, ...result.unavailable].join(', ')}`);
    }
    const { character, items, levelUpTo } = result;
    expect(levelUpTo).toBe(4);
    expect(character).toMatchObject({
      race: 'Shore elf',
      classes: [{ name: 'Cleric', level: 1 }],
      abilityScores: { str: 8, dex: 16, con: 13, int: 10, wis: 16, cha: 12 },
      hitPoints: { current: 9, max: 9, temporary: 0 },
      speed: 30,
      coins: { cp: 0, sp: 0, ep: 0, gp: 10, pp: 0 },
    });
    expect(Object.entries(character.skills).filter(([, level]) => level !== 'none').map(([skill]) => skill)).toEqual([
      'athletics',
      'perception',
      'sleight-of-hand',
    ]);
    expect(character.saveProficiencies).toMatchObject({ wis: true, cha: true, str: false });
    expect(character.proficiencies.languages).toEqual(['Common', 'Elvish', 'Celestial']);
    expect(character.proficiencies.tools.map((tool) => tool.name)).toEqual(expect.arrayContaining(['Playing card set', "Navigator's tools"]));
    expect(character.spells.map((spell) => spell.name).sort()).toEqual(
      ['Entangle', 'Silent Image', 'Guidance', 'Mage Hand', 'Spare the Dying', 'Thaumaturgy'].sort(),
    );
    expect(items.map((item) => item.name)).toEqual(expect.arrayContaining(['Rope, hempen (50 feet)', 'Tarred gloves', 'Pouch']));
  });

  it('finishes wearing his leather armour and shield, with his weapons equipped', () => {
    const cleric = refOf('class', 'cleric').entryId;
    const geared = saved(
      build,
      (current) => withEquipmentChoice(current, cleric, 'equipment-1', 0),
      (current) => withEquipmentChoice(current, cleric, 'equipment-2', 1),
      (current) => withEquipmentChoice(current, cleric, 'equipment-3', 0),
      (current) => withEquipmentChoice(current, cleric, 'equipment-4', 1),
    );
    const result = finishDraft({ ...veylan, build: geared }, library, 9, ids());
    if (!result.ok) {
      throw new Error('Should finish.');
    }
    const { character, items } = result;
    const { build: built } = character;
    if (built === null) {
      throw new Error('Should finish automated.');
    }
    expect(items.filter((item) => item.equipped).map((item) => item.name).sort()).toEqual(['Crossbow, light', 'Leather Armor', 'Mace', 'Shield']);
    expect(items.some((item) => item.attuned)).toBe(false);
    expect(character.armorClass).toBe(16);
    const sheet = derive({ ...character, build: built }, library, items);
    expect(sheet.armorClass.value).toBe(16);
    expect(sheet.attacks.flatMap((attack) => (attack.source.kind === 'weapon' ? [attack.source.name] : []))).toEqual(
      expect.arrayContaining(['Mace', 'Crossbow, light']),
    );
    const unshielded = derive({ ...character, build: built }, library, items.map((item) => (item.name === 'Shield' ? { ...item, equipped: false } : item)));
    expect(unshielded.armorClass.value).toBe(14);
  });
});

describe('the guide on the bundled packs', () => {
  const draft: Draft = { ...base, abilityScores: { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 } };

  it("leaves out a skill the background already gives from the class's pick", () => {
    const build = saved(
      emptyDraftBuild(),
      (current) => withRace(current, refOf('race', 'human')),
      (current) => withClass(current, refOf('class', 'rogue')),
      (current) => withBackground(current, refOf('background', 'dockhand')),
    );
    const skills = onlyChoice({ ...draft, build }, build, 'class', 'skill');
    const offered = choiceOptions(skills, rules, draftSheet({ ...draft, build }, build, library)).map((option) => option.id);
    expect(offered).toContain('acrobatics');
    expect(offered).not.toContain('athletics');
    expect(offered).not.toContain('sleight-of-hand');
  });

  it('marks a class pick the background later gives and counts it as open', () => {
    const rogue = saved(
      emptyDraftBuild(),
      (current) => withRace(current, refOf('race', 'human')),
      (current) => withClass(current, refOf('class', 'rogue')),
    );
    const key = onlyChoice({ ...draft, build: rogue }, rogue, 'class', 'skill').key;
    const picked = ['athletics', 'acrobatics', 'insight', 'perception'].reduce((current, skill) => withPick(current, key, skill, true), rogue);
    const build = saved(picked, (current) => withBackground(current, refOf('background', 'dockhand')));
    const sheet = draftSheet({ ...draft, build }, build, library);
    const skills = onlyChoice({ ...draft, build }, build, 'class', 'skill');
    const also = alsoFrom(skills, buildGrants(build, library));
    expect([...also]).toEqual([['athletics', 'Dockhand']]);
    expect(choicePickCount(skills, also)).toEqual({ open: 1, over: 0 });
    expect(previewOf(sheet, build, library).choices.class).toEqual({ open: 3, over: 0 });
    expect(draftProgress({ ...draft, build }, previewOf(sheet, build, library))).toMatchObject({
      ready: true,
      parts: { class: { status: 'choices', open: 3, over: 0 } },
    });
  });

  it('fills a pick the background wasted when a skill is ticked on the Proficiencies part', () => {
    const rogue = saved(
      emptyDraftBuild(),
      (current) => withRace(current, refOf('race', 'human')),
      (current) => withClass(current, refOf('class', 'rogue')),
    );
    const key = onlyChoice({ ...draft, build: rogue }, rogue, 'class', 'skill').key;
    const picked = ['athletics', 'acrobatics', 'insight', 'perception'].reduce((current, skill) => withPick(current, key, skill, true), rogue);
    const build = saved(picked, (current) => withBackground(current, refOf('background', 'dockhand')));
    const sheet = draftSheet({ ...draft, build }, build, library);
    expect(skillChoiceFor(sheet, build, library, 'investigation', true)?.key).toBe(key);
    expect(skillChoiceFor(sheet, picked, library, 'investigation', true)?.key).toBeUndefined();
  });

  describe('a Life cleric whose Insight pick Acolyte wastes', () => {
    const cleric = saved(
      emptyDraftBuild(),
      (current) => withRace(current, refOf('race', 'human')),
      (current) => withClass(current, refOf('class', 'cleric')),
      (current) => withSubclass(current, refOf('subclass', 'life')),
    );
    const key = onlyChoice({ ...draft, build: cleric }, cleric, 'class', 'skill').key;
    const picked = ['insight', 'medicine'].reduce((current, skill) => withPick(current, key, skill, true), cleric);
    const acolyte = saved(picked, (current) => withBackground(current, refOf('background', 'acolyte')));
    const wasted = onlyChoice({ ...draft, build: acolyte }, acolyte, 'class', 'skill');
    const finishedSheet = (build: DraftBuild) => {
      const result = finishDraft({ ...draft, build }, library, 9, ids());
      if (!result.ok || result.character.build === null) {
        throw new Error('Should finish automated.');
      }
      return derive({ ...result.character, build: result.character.build }, library, result.items);
    };

    it('counts the wasted pick as open in creation and on the sheet', () => {
      expect(choicePickCount(wasted, alsoFrom(wasted, buildGrants(acolyte, library)))).toEqual({ open: 1, over: 0 });
      expect(previewOf(draftSheet({ ...draft, build: acolyte }, acolyte, library), acolyte, library).choices.class).toEqual({ open: 1, over: 0 });
      const sheet = finishedSheet(acolyte);
      const choice = sheet.choices.find((each) => each.key === key);
      expect(choice?.wasted).toEqual(['insight']);
      expect(choice === undefined ? null : choiceStatusText(choice, i18n.t)).toBe('1 choice open');
    });

    it('swaps the wasted pick for History ticked on the Proficiencies part', () => {
      const sheet = draftSheet({ ...draft, build: acolyte }, acolyte, library);
      const choice = skillChoiceFor(sheet, acolyte, library, 'history', true);
      expect(choice?.key).toBe(key);
      const build = choice === undefined ? acolyte : saved(acolyte, (current) => withChoicePick(current, choice, library, 'history', true));
      expect(build.picks[key]).toEqual(['history', 'medicine']);
      const swapped = onlyChoice({ ...draft, build }, build, 'class', 'skill');
      expect(choicePickCount(swapped, alsoFrom(swapped, buildGrants(build, library)))).toEqual({ open: 0, over: 0 });
      expect(previewOf(draftSheet({ ...draft, build }, build, library), build, library).choices.class).toEqual({ open: 0, over: 0 });
      const finished = finishedSheet(build);
      expect(finished.choices.map((each) => each.key)).not.toContain(key);
      const held = finished.allChoices.find((each) => each.key === key);
      expect(held === undefined ? 'missing' : choiceStatusText(held, i18n.t)).toBeNull();
      expect(finished.skills).toMatchObject({ insight: { level: 'proficient' }, medicine: { level: 'proficient' }, history: { level: 'proficient' } });
    });

    it('swaps the wasted pick for a skill ticked on the class choice', () => {
      const build = saved(acolyte, (current) => withChoicePick(current, wasted, library, 'persuasion', true));
      expect(build.picks[key]).toEqual(['persuasion', 'medicine']);
    });
  });

  it("finishes a cleric with a Priest's Pack holding its contents", () => {
    const started = saved(
      emptyDraftBuild(),
      (current) => withRace(current, refOf('race', 'human')),
      (current) => withClass(current, refOf('class', 'cleric')),
      (current) => withBackground(current, refOf('background', 'acolyte')),
    );
    const cleric = refOf('class', 'cleric');
    const build = withEquipmentChoice(started, cleric.entryId, 'equipment-4', 0);
    const result = finishDraft({ ...draft, build }, library, 9, ids());
    if (!result.ok) {
      throw new Error('Should finish.');
    }
    const pack = result.items.find((item) => item.name === "Priest's Pack");
    expect(pack?.isContainer).toBe(true);
    const inside = result.items.filter((item) => item.holder.kind === 'container' && item.holder.id === pack?.id);
    expect(inside.map((item) => item.name)).toEqual(expect.arrayContaining(['Backpack', 'Blanket']));
  });

  it("frees the half-elf's Charisma for the +1 picks once the +2 moves, and takes the score it moved to", () => {
    const halfElf = saved(
      emptyDraftBuild(),
      (current) => withRace(current, refOf('race', 'half-elf')),
      (current) => withClass(current, refOf('class', 'fighter')),
    );
    const plusTwo = `${refOf('race', 'half-elf').entryId}#0`;
    const pickIds = (build: DraftBuild) => choiceOptions(onlyChoice({ ...draft, build }, build, 'basics', 'ability'), rules, draftSheet({ ...draft, build }, build, library)).map((option) => option.id);
    expect(pickIds(halfElf)).toEqual(['str', 'dex', 'con', 'int', 'wis']);
    const moved = saved(halfElf, (current) => withBonusTarget(current, plusTwo, 'dex', 'cha'));
    expect(pickIds(moved)).toEqual(['str', 'con', 'int', 'wis', 'cha']);
    const key = onlyChoice({ ...draft, build: moved }, moved, 'basics', 'ability').key;
    const picked = saved(moved, (current) => withPick(current, key, 'cha', true));
    expect(draftSheet({ ...draft, build: picked }, picked, library).abilityScores).toMatchObject({ dex: 16, cha: 9 });
  });

  it('keeps a moved bonus stored but on its own score while Customizing Your Origin is off, and offers no move', () => {
    const off = libraryOf(entries, [FEATS_RULE_ID]);
    const plusTwo = `${refOf('race', 'half-elf').entryId}#0`;
    const moved = saved(
      emptyDraftBuild(),
      (current) => withRace(current, refOf('race', 'half-elf')),
      (current) => withClass(current, refOf('class', 'fighter')),
      (current) => withBonusTarget(current, plusTwo, 'dex', 'cha'),
    );
    const sheet = draftSheet({ ...draft, build: moved }, moved, off);
    expect(sheet.abilityScores).toMatchObject({ dex: 14, cha: 10 });
    expect(sheet.abilityBreakdown.cha.parts).toEqual([expect.objectContaining({ key: plusTwo, movable: false })]);
    const choices = partChoices(sheet, moved, 'basics').filter((choice) => choice.spec.type === 'ability');
    expect(choices.map((choice) => choiceOptions(choice, { library: off, entries }, sheet).map((option) => option.id))).toEqual([
      ['str', 'dex', 'con', 'int', 'wis'],
    ]);
    expect(prunedBuild(moved, off).abilityBonusTargets).toEqual({ [plusTwo]: 'dex' });
    expect(draftSheet({ ...draft, build: moved }, moved, library).abilityScores).toMatchObject({ dex: 16, cha: 8 });
  });

  it('shows no Spells part for a racial cantrip that needs no pick', () => {
    const build = saved(
      emptyDraftBuild(),
      (current) => withRace(current, refOf('race', 'tiefling')),
      (current) => withClass(current, refOf('class', 'fighter')),
    );
    const sheet = draftSheet({ ...draft, build }, build, library);
    expect(sheet.spellcasting).toHaveLength(1);
    expect(spellPicksOf(sheet)).toBeNull();
  });

  it('gives two of one martial weapon picked twice', () => {
    const fighter = refOf('class', 'fighter');
    const key = equipmentPickKey(fighter.entryId, 'equipment-2.1.0');
    const build = saved(
      emptyDraftBuild(),
      (current) => withRace(current, refOf('race', 'human')),
      (current) => withClass(current, fighter),
      (current) => withBackground(current, refOf('background', 'acolyte')),
      (current) => withEquipmentChoice(current, fighter.entryId, 'equipment-2', 1),
      (current) => withItemPick(current, key, 0, 'longsword'),
      (current) => withItemPick(current, key, 1, 'longsword'),
    );
    const result = finishDraft({ ...draft, build }, library, 9, ids());
    expect(result.ok && result.items.filter((item) => item.name === 'Longsword').map((item) => item.quantity)).toEqual([2]);
  });

  it('equips nothing on a manual draft', () => {
    const manual: Draft = {
      ...draft,
      race: 'Elf',
      classes: [{ name: 'Cleric', level: 1 }],
      saveProficiencies: { ...draft.saveProficiencies, wis: true },
      hitPoints: { max: 9 },
      armorClass: 14,
      speed: 30,
    };
    expect(finishDraft(manual, library, 9, ids())).toMatchObject({ ok: true, items: [] });
  });

  it('refuses to finish a draft whose background pack is off', () => {
    const build = saved(
      emptyDraftBuild(),
      (current) => withRace(current, refOf('race', 'elf')),
      (current) => withClass(current, refOf('class', 'fighter')),
      (current) => withBackground(current, refOf('background', 'dockhand')),
    );
    const srdOnly: Library = libraryOf(srd, []);
    expect(finishDraft({ ...draft, build }, srdOnly, 9, ids())).toEqual({ ok: false, missing: [], unavailable: ['background'] });
  });
});

describe('a fighter equipping his starting gear through the guide', () => {
  const draft: Draft = { ...base, abilityScores: { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 } };
  const fighter = refOf('class', 'fighter');
  const handaxesAndCrossbow: EquipmentOption = {
    kind: 'bundle',
    items: [
      { kind: 'item', item: 'handaxe', quantity: 2 },
      { kind: 'item', item: 'crossbow-light', quantity: 1 },
    ],
  };
  // The book's third choice is a light crossbow or two handaxes; this one gives both.
  const armedLibrary = libraryOf(
    entries.map((each) => {
      if (each.type !== 'class' || each.id !== fighter.entryId) {
        return each;
      }
      const { startingEquipment } = each.entry.progression;
      const choices = startingEquipment.choices.map((choice) =>
        choice.id === 'equipment-3' ? { ...choice, options: [...choice.options, handaxesAndCrossbow] } : choice,
      );
      return { ...each, entry: { ...each.entry, progression: { ...each.entry.progression, startingEquipment: { ...startingEquipment, choices } } } };
    }),
    [FEATS_RULE_ID],
  );
  const weaponKey = equipmentPickKey(fighter.entryId, 'equipment-2.0.0');
  const geared = (thirdChoice: number) =>
    [
      (current: DraftBuild) => withRace(current, refOf('race', 'human')),
      (current: DraftBuild) => withClass(current, fighter),
      (current: DraftBuild) => withBackground(current, refOf('background', 'acolyte')),
      (current: DraftBuild) => withEquipmentChoice(current, fighter.entryId, 'equipment-1', 0),
      (current: DraftBuild) => withEquipmentChoice(current, fighter.entryId, 'equipment-2', 0),
      (current: DraftBuild) => withItemPick(current, weaponKey, 0, 'longsword'),
      (current: DraftBuild) => withEquipmentChoice(current, fighter.entryId, 'equipment-3', thirdChoice),
    ].reduce((build, change) => prunedBuild(change(build), armedLibrary), emptyDraftBuild());
  const equipped = (build: DraftBuild) => {
    const result = finishDraft({ ...draft, build }, armedLibrary, 9, ids());
    if (!result.ok) {
      throw new Error('Should finish.');
    }
    return { ...result, names: result.items.filter((item) => item.equipped).map((item) => item.name) };
  };

  it('ticks the chain mail, shield, longsword and crossbow but not the handaxes', () => {
    const build = geared(2);
    expect(startingArms(build, armedLibrary).map(({ name, quantity, equipped: ticked }) => [name, quantity, ticked])).toEqual([
      ['Chain Mail', 1, true],
      ['Longsword', 1, true],
      ['Shield', 1, true],
      ['Handaxe', 2, false],
      ['Crossbow, light', 1, true],
    ]);
    expect(previewOf(draftSheet(draft, build, armedLibrary), build, armedLibrary).hasArms).toBe(true);
    expect(equipped(build).names).toEqual(['Chain Mail', 'Longsword', 'Shield', 'Crossbow, light']);
  });

  it('finishes with exactly the ticks the player changed', () => {
    const build = geared(2);
    const [, , shield, handaxes] = startingArms(build, armedLibrary);
    if (shield === undefined || handaxes === undefined) {
      throw new Error('Expected a shield and handaxes.');
    }
    const changed = withEquipAtStart(withEquipAtStart(build, shield.key, false), handaxes.key, true);
    const { names, items } = equipped(changed);
    expect(names).toEqual(['Chain Mail', 'Longsword', 'Handaxe', 'Crossbow, light']);
    expect(items.find((item) => item.name === 'Handaxe')).toMatchObject({ quantity: 2, equipped: true });
    expect(prunedBuild(changed, armedLibrary).equipAtStart).toEqual(changed.equipAtStart);
    expect(prunedBuild(withEquipmentChoice(changed, fighter.entryId, 'equipment-3', 0), armedLibrary).equipAtStart).toEqual({ [shield.key]: false });
    expect(withClass(changed, refOf('class', 'wizard')).equipAtStart).toEqual({});
  });

  it('has no armour and weapons part with starting gold', () => {
    const gold = withStartingGold(geared(2), 100);
    expect(startingArms(gold, armedLibrary)).toEqual([]);
    const preview = previewOf(draftSheet(draft, gold, armedLibrary), gold, armedLibrary);
    expect(preview.hasArms).toBe(false);
    expect(draftProgress({ ...draft, build: gold }, preview).order).not.toContain('equip');
  });

  it('starts a Dueling fighter with one weapon, so the bonus holds', () => {
    const style = `${refOf('feature', 'fighter-fighting-style').entryId}#option`;
    const longswordDamage = (build: DraftBuild) => {
      const { names, character, items } = equipped(withPicks(build, style, ['fighter-fighting-style-dueling']));
      const built = character.build;
      if (built === null) {
        throw new Error('Should finish automated.');
      }
      const line = derive({ ...character, build: built }, armedLibrary, items).attacks.find(
        (attack) => attack.source.kind === 'weapon' && attack.source.name === 'Longsword',
      );
      return { names, modifier: line?.damage?.modifier };
    };
    // Strength 16 gives +3, Dueling another +2 while the longsword is the only weapon equipped.
    expect(longswordDamage(geared(1))).toEqual({ names: ['Chain Mail', 'Longsword', 'Shield'], modifier: 5 });
    expect(longswordDamage(geared(0))).toEqual({ names: ['Chain Mail', 'Longsword', 'Shield', 'Crossbow, light'], modifier: 3 });
  });
});

describe('the default equip ticks on the bundled packs', () => {
  const ticked = (className: string, ...changes: ((build: DraftBuild) => DraftBuild)[]) => {
    const classRef = refOf('class', className);
    const build = saved(emptyDraftBuild(), (current) => withClass(current, classRef), ...changes);
    return startingArms(build, library).flatMap((arm) => (arm.equipped ? [arm.name] : []));
  };
  const option = (className: string, choiceId: string, index: number) => (build: DraftBuild) =>
    withEquipmentChoice(build, refOf('class', className).entryId, choiceId, index);

  it('gives a barbarian his greataxe, not the fixed javelins or the handaxes', () => {
    expect(ticked('barbarian', option('barbarian', 'equipment-1', 0), option('barbarian', 'equipment-2', 0))).toEqual(['Greataxe']);
  });

  it('gives a rogue her rapier and shortbow, not the fixed daggers', () => {
    expect(ticked('rogue', option('rogue', 'equipment-1', 0), option('rogue', 'equipment-2', 0))).toEqual(['Leather Armor', 'Rapier', 'Shortbow']);
  });

  it('gives a bard the rapier or longsword he chose, not the fixed dagger', () => {
    expect(ticked('bard', option('bard', 'equipment-1', 0))).toEqual(['Leather Armor', 'Rapier']);
    expect(ticked('bard', option('bard', 'equipment-1', 1))).toEqual(['Leather Armor', 'Longsword']);
  });

  it('gives a fighter the first of his chosen weapons, his armour and shield and his crossbow', () => {
    const fighter = refOf('class', 'fighter').entryId;
    const picks = (current: DraftBuild) =>
      withItemPick(withItemPick(current, equipmentPickKey(fighter, 'equipment-2.1.0'), 0, 'battleaxe'), equipmentPickKey(fighter, 'equipment-2.1.0'), 1, 'longsword');
    expect(
      ticked('fighter', option('fighter', 'equipment-1', 0), option('fighter', 'equipment-2', 0), option('fighter', 'equipment-3', 0), (current) =>
        withItemPick(current, equipmentPickKey(fighter, 'equipment-2.0.0'), 0, 'longsword'),
      ),
    ).toEqual(['Chain Mail', 'Longsword', 'Shield', 'Crossbow, light']);
    expect(ticked('fighter', option('fighter', 'equipment-1', 1), option('fighter', 'equipment-2', 1), picks, option('fighter', 'equipment-3', 1))).toEqual([
      'Leather Armor',
      'Longbow',
      'Battleaxe',
    ]);
  });

  it("drops a tick on the background's gear when the background changes", () => {
    const lamplighter = saved(emptyDraftBuild(), (current) => withBackground(current, refOf('background', 'lamplighter')));
    const [staff] = startingArms(lamplighter, library);
    if (staff === undefined) {
      throw new Error('Expected the staff.');
    }
    expect(staff).toMatchObject({ name: 'Quarterstaff', equipped: true });
    const unticked = saved(lamplighter, (current) => withEquipAtStart(current, staff.key, false));
    expect(startingArms(unticked, library)[0]?.equipped).toBe(false);
    const wainwright = saved(unticked, (current) => withBackground(current, refOf('background', 'wainwright')));
    expect(wainwright.equipAtStart).toEqual({});
    expect(startingArms(wainwright, library)).toMatchObject([{ name: 'Light hammer', equipped: true }]);
  });
});

describe("a Freeborn human's feat through the guide", () => {
  const draft: Draft = { ...base, abilityMethod: 'standardArray', abilityScores: { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 } };
  const picked = saved(
    emptyDraftBuild(),
    (build) => withRace(build, refOf('race', 'human')),
    (build) => withSubrace(build, refOf('subrace', 'freeborn')),
    (build) => withClass(build, refOf('class', 'fighter')),
    (build) => withBackground(build, refOf('background', 'acolyte')),
  );
  const featChoice = onlyChoice({ ...draft, build: picked }, picked, 'basics', 'feat');
  const hedgeMagic = refOf('feat', 'hedge-magic').entryId;
  const wizard = refOf('feature', 'hedge-magic-wizard').entryId;
  const withFeat = saved(picked, (current) => withPick(current, featChoice.key, 'hedge-magic', true));
  const optionChoice = onlyChoice({ ...draft, build: withFeat }, withFeat, 'basics', 'feature');
  const build = saved(
    withFeat,
    (current) => withPick(current, optionChoice.key, 'hedge-magic-wizard', true),
    (current) => withPick(current, `${wizard}#cantrip`, 'fire-bolt', true),
    (current) => withPick(current, `${wizard}#spell`, 'shield', true),
  );
  const sheet = draftSheet({ ...draft, build }, build, library);

  it('offers the feat pick on the race part, and the picked feat its own choices there and on Spells', () => {
    expect(featChoice.options).toEqual(expect.arrayContaining(['hedge-magic', 'deep-reserves']));
    expect(optionChoice.key).toBe(`${hedgeMagic}#option`);
    expect(partChoices(sheet, build, 'basics').map((choice) => choice.spec.type)).toEqual(expect.arrayContaining(['feat', 'feature']));
    expect(partChoices(sheet, build, 'spells').map((choice) => choice.key)).toEqual([`${wizard}#cantrip`, `${wizard}#spell`]);
    expect(previewOf(sheet, build, library).spellPicks).toEqual({ open: 0, picked: 2, over: 0 });
  });

  it("drops the old feat's picks when another feat is picked", () => {
    const changed = saved(
      build,
      (current) => withPick(current, featChoice.key, 'hedge-magic', false),
      (current) => withPick(current, featChoice.key, 'deep-reserves', true),
    );
    expect(changed.picks).toEqual({ [featChoice.key]: ['deep-reserves'] });
  });

  it('keeps a picked feat the library lacks, and refuses to finish the race part', () => {
    const gone = saved(build, (current) => withPicks(current, featChoice.key, ['gone']));
    expect(gone.picks[featChoice.key]).toEqual(['gone']);
    expect(finishDraft({ ...draft, build: gone }, library, 9, ids())).toEqual({ ok: false, missing: [], unavailable: ['basics'] });
  });

  it("puts a missing pick of the feat's own choice on the race part", () => {
    const gone = saved(build, (current) => withPicks(current, optionChoice.key, ['gone']));
    const goneSheet = draftSheet({ ...draft, build: gone }, gone, library);
    expect(goneSheet.warnings).toContainEqual(expect.objectContaining({ kind: 'missingSlug', type: 'feature', slug: 'gone' }));
    expect(previewOf(goneSheet, gone, library).unavailable).toEqual(['basics']);
  });

  it('finishes with the feat, and the level-up at 4 offers it no more', () => {
    const result = finishDraft({ ...draft, build }, library, 9, ids());
    if (!result.ok) {
      throw new Error('Should finish.');
    }
    const { character } = result;
    const finished = character.build;
    if (finished === null) {
      throw new Error('Should keep the build.');
    }
    expect(finished.picks[featChoice.key]).toEqual(['hedge-magic']);
    expect(character.spells.map((spell) => spell.name)).toEqual(expect.arrayContaining(['Fire Bolt', 'Shield']));
    const automated = { ...character, build: finished };
    expect(derive(automated, library, []).features.map((feature) => feature.name)).toContain('Hedge Magic');

    const [fighter] = finished.classes;
    if (fighter === undefined) {
      throw new Error('Should hold the fighter.');
    }
    const levels = [1, 2, 3].map((characterLevel) => ({ characterLevel, hitPoints: { kind: 'average' as const }, improvement: null }));
    const atThree = { ...finished, classes: [{ ...fighter, levels }] };
    const before = derive({ ...automated, build: atThree }, library, []);
    const offered = featOptions(rules, atThree, before).map((feat) => feat.entry.name);
    expect(offered).toContain('Deep Reserves');
    expect(offered).not.toContain('Hedge Magic');
  });
});

describe("Hearthborn's feat through the guide with the Feats rule off", () => {
  const lineageLibrary = libraryOf([...entries, ...hearthbornEntries()], [TEST_ORIGIN_RULE_ID]);
  const lineage = lineageLibrary.bySlug('race', 'hearthborn');
  if (lineage === undefined) {
    throw new Error('Should hold Hearthborn.');
  }
  const draft: Draft = { ...base, abilityMethod: 'standardArray', abilityScores: { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 } };
  const savedIn = (build: DraftBuild, ...changes: ((current: DraftBuild) => DraftBuild)[]) =>
    changes.reduce((current, change) => prunedBuild(change(current), lineageLibrary), build);
  const picked = savedIn(
    emptyDraftBuild(),
    (build) => withRace(build, libraryRefOf(lineage)),
    (build) => withClass(build, refOf('class', 'fighter')),
    (build) => withBackground(build, refOf('background', 'acolyte')),
    (build) => withPick(build, `${lineage.id}#ability`, 'con', true),
    (build) => withPick(build, `${lineage.id}#size`, 'medium', true),
    (build) => withPick(build, `${lineage.id}#languages`, 'elvish', true),
  );
  const feats = partChoices(draftSheet({ ...draft, build: picked }, picked, lineageLibrary), picked, 'basics').filter(
    (choice) => choice.spec.type === 'feat',
  );

  it('offers the feats on the race part and finishes with the picked one in effect', () => {
    const [featChoice] = feats;
    if (featChoice === undefined || feats.length > 1) {
      throw new Error('Expected one feat choice on the race part.');
    }
    expect(featChoice.options).toEqual(expect.arrayContaining(['deep-reserves', 'hardy', 'hedge-magic']));

    const build = savedIn(picked, (current) => withPick(current, featChoice.key, 'deep-reserves', true));
    const result = finishDraft({ ...draft, build }, lineageLibrary, 9, ids());
    if (!result.ok || result.character.build === null) {
      throw new Error('Should finish with the build.');
    }
    const sheet = derive({ ...result.character, build: result.character.build }, lineageLibrary, []);
    expect(sheet.features.map((feature) => feature.name)).toContain('Deep Reserves');
    expect(sheet.maxHitPoints.bonuses.find((bonus) => bonus.source.name === 'Deep Reserves')?.value).toBe(3);
  });
});

describe('a wizard through the guide on the bundled packs', () => {
  const draft: Draft = { ...base, abilityScores: { str: 8, dex: 14, con: 13, int: 15, wis: 12, cha: 10 } };
  const picked = saved(emptyDraftBuild(), (build) => withClass(build, refOf('class', 'wizard')));
  const book = ['shield', 'magic-missile', 'sleep', 'mage-armor', 'detect-magic', 'burning-hands'];

  it('asks for six 1st-level spells in the spellbook next to the three cantrips', () => {
    const sheet = draftSheet({ ...draft, build: picked }, picked, library);
    const [line] = sheet.spellcasting;
    expect(line).toMatchObject({ name: 'Wizard', spellsKnown: null, book: { have: 0, free: 6, maxLevel: 1 }, prepared: { have: 0, max: 3 } });
    expect(spellPicksOf(sheet)).toEqual({ open: 9, picked: 0, over: 0 });
  });

  it('is done with six book spells and three cantrips, and keeps no spell above 1st level', () => {
    const build = saved(
      picked,
      ...['fire-bolt', 'light', 'prestidigitation', ...book, 'mirror-image'].map((slug) => (current: DraftBuild) => withSpellKnown(current, slug, true)),
    );
    expect(build.classes[0]?.spellsKnown).toEqual(['fire-bolt', 'light', 'prestidigitation', ...book]);
    const sheet = draftSheet({ ...draft, build }, build, library);
    expect(spellPicksOf(sheet)).toEqual({ open: 0, picked: 9, over: 0 });
    const over = saved(build, (current) => withSpellKnown(current, 'feather-fall', true));
    expect(spellPicksOf(draftSheet({ ...draft, build: over }, over, library))).toEqual({ open: 0, picked: 10, over: 1 });
  });
});
