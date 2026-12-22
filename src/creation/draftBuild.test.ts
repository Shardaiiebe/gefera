import { describe, expect, it } from 'vitest';
import { emptyDraftBuild, equipmentPickKey, levelsUpTo, newDraft, type Draft, type DraftBuild } from '@/domain/draft';
import type { ChoiceSpec } from '@/domain/effects';
import { libraryOf } from '@/domain/library';
import { libraryEntriesOf, type FocusKind, type LibraryEntry } from '@/domain/pack';
import { narrowedEntries } from '@/library/libraryView';
import type { OpenChoice } from '@/rules/derive';
import { alsoFrom } from '@/rules/deriveProficiencies';
import { featureKey } from '@/rules/deriveSources';
import { onSpellList } from '@/rules/spellList';
import { mistvaleElfEntries, ref, TEST_FEATS_RULE_ID, testLibrary, testRulesPack } from '@/rules/testLibrary';
import {
  bonusHome,
  bonusMoveRefused,
  buildGrants,
  categoryOffers,
  choiceOptions,
  choicePart,
  choicePickCount,
  choicePickToggled,
  draftSheet,
  focusKindKeep,
  grantedBy,
  spellHeldElsewhere,
  highestSpellLevel,
  partChoices,
  previewOf,
  prunedBuild,
  racialIds,
  skillChoiceFor,
  spellChoiceOffers,
  spellLevelOffers,
  spellPicksOf,
  subracePicks,
  withBonusTarget,
  withClass,
  withEquipmentChoice,
  withItemPick,
  withPick,
  withRace,
  withRaceLabel,
  withRemoved,
  withSpellKnown,
  withStartLevel,
  withSubclass,
  withSubrace,
  type Rules,
} from './draftBuild';

const library = testLibrary();
const entries = libraryEntriesOf(testRulesPack());
const rules: Rules = { library, entries };

type SpellSpec = Extract<ChoiceSpec, { type: 'spell' }>;
const elfBonus = `${ref('race', 'elf').entryId}#0`;
const highElfBonus = `${ref('subrace', 'high-elf').entryId}#0`;
const clericSkills = `${ref('class', 'cleric').entryId}#skills`;
const gamingSet = `${ref('background', 'dockhand').entryId}#gaming-set`;
const elfCantrip = `${ref('feature', 'high-elf-cantrip').entryId}#cantrip`;
const extraLanguage = `${ref('feature', 'extra-language').entryId}#language`;

const build: DraftBuild = {
  ...emptyDraftBuild(),
  race: { race: ref('race', 'elf'), subrace: ref('subrace', 'high-elf'), label: null },
  background: ref('background', 'dockhand'),
  classes: [{ class: ref('class', 'cleric'), subclass: null, levels: levelsUpTo(1), spellsKnown: [] }],
};

const draft: Draft = {
  ...newDraft({ id: 'd1', campaignId: 'k1', now: 1 }),
  abilityScores: { str: 8, dex: 14, con: 13, int: 10, wis: 15, cha: 12 },
  build,
};

function entry(type: LibraryEntry['type'], slug: string): LibraryEntry {
  const found = library.get(ref(type, slug));
  if (found === undefined) {
    throw new Error(`No test entry ${slug}.`);
  }
  return found;
}

describe('the preview sheet', () => {
  const sheet = draftSheet(draft, build, library);

  it('is the level 1 character the draft finishes into, empty scores counting as 10', () => {
    const atFour = withStartLevel(build, 4);
    expect(draftSheet(draft, atFour, library).level).toBe(1);
    expect(sheet.abilityScores).toMatchObject({ dex: 16, int: 11 });
    const empty = { ...draft, abilityScores: { ...draft.abilityScores, str: null } };
    expect(draftSheet(empty, build, library).abilityScores.str).toBe(10);
  });

  it('puts each choice in the part of the entry that offers it', () => {
    expect(partChoices(sheet, build, 'basics').map((choice) => choice.key)).toEqual([extraLanguage]);
    expect(partChoices(sheet, build, 'class').map((choice) => choice.key)).toEqual([clericSkills]);
    expect(partChoices(sheet, build, 'background').map((choice) => choice.key)).toEqual([gamingSet]);
    expect(partChoices(sheet, build, 'spells').map((choice) => choice.key)).toEqual([elfCantrip]);
    const [first] = sheet.allChoices;
    expect(first === undefined ? 'none' : choicePart(first, { ...build, classes: [], race: null, background: null }, sheet.allChoices)).toBeNull();
  });

  it('counts the spell picks of level 1, and the picks past what a choice allows', () => {
    expect(spellPicksOf(sheet)).toEqual({ open: 4, picked: 0, over: 0 });
    const picked = withPick(withSpellKnown(build, 'guidance', true), elfCantrip, 'mage-hand', true);
    expect(spellPicksOf(draftSheet(draft, picked, library))).toEqual({ open: 2, picked: 2, over: 0 });
    const over = withPick(picked, elfCantrip, 'guidance', true);
    expect(spellPicksOf(draftSheet(draft, over, library))).toEqual({ open: 2, picked: 3, over: 1 });
    const brawler = { ...withClass(build, ref('class', 'brawler')), race: { ...build.race, subrace: null } } as DraftBuild;
    expect(spellPicksOf(draftSheet(draft, brawler, library))).toBeNull();
  });

  it('counts the open picks of each part, the level 1 subclass among them', () => {
    expect(previewOf(sheet, build, library)).toEqual({
      spellPicks: { open: 4, picked: 0, over: 0 },
      choices: { basics: { open: 1, over: 0 }, class: { open: 3, over: 0 }, background: { open: 1, over: 0 } },
      unavailable: [],
      hasArms: true,
    });
    const picked = withPick(withPick(withSubclass(build, ref('subclass', 'tide')), clericSkills, 'insight', true), gamingSet, 'dice-set', true);
    const extra = withPick(withPick(picked, gamingSet, 'playing-card-set', true), extraLanguage, 'celestial', true);
    expect(previewOf(draftSheet(draft, extra, library), extra, library).choices).toEqual({
      basics: { open: 0, over: 0 },
      class: { open: 1, over: 0 },
      background: { open: 0, over: 1 },
    });
    const brawler = withClass(build, ref('class', 'brawler'));
    expect(previewOf(draftSheet(draft, brawler, library), brawler, library).choices.class).toEqual({ open: 3, over: 0 });
  });

  it('tells the parts whose picks the library lacks', () => {
    const gone = { ...build, background: ref('background', 'gone') };
    expect(previewOf(draftSheet(draft, gone, library), gone, library).unavailable).toEqual(['background']);
  });

  it('lists what the race and the background give', () => {
    expect(grantedBy(sheet, racialIds(build, library))).toEqual({
      skills: ['perception'],
      names: ['Common', 'Elvish', 'Longsword', 'Shortsword', 'Shortbow', 'Longbow'],
      senses: [{ sense: 'darkvision', range: 60 }],
    });
    expect(grantedBy(sheet, [ref('background', 'dockhand').entryId])).toMatchObject({
      skills: ['athletics', 'sleight-of-hand'],
      names: ["Navigator's tools"],
    });
  });
});

describe('moving a racial bonus', () => {
  const sheet = draftSheet(draft, build, library);
  const racial = racialIds(build, library);

  it('finds where the bonus starts', () => {
    expect(bonusHome(library, elfBonus)).toBe('dex');
    expect(bonusHome(library, highElfBonus)).toBe('int');
    expect(bonusHome(library, `${ref('race', 'elf').entryId}#1`)).toBeNull();
  });

  it('refuses a score that already has another racial bonus', () => {
    expect(bonusMoveRefused(sheet, racial, highElfBonus, 'dex')).toBe(true);
    expect(bonusMoveRefused(sheet, racial, elfBonus, 'int')).toBe(true);
    expect(bonusMoveRefused(sheet, racial, highElfBonus, 'wis')).toBe(false);
    expect(bonusMoveRefused(sheet, racial, highElfBonus, 'int')).toBe(false);
  });

  it('stores only a bonus that left its own score', () => {
    const moved = withBonusTarget(build, highElfBonus, 'wis', 'int');
    expect(moved.abilityBonusTargets).toEqual({ [highElfBonus]: 'wis' });
    expect(draftSheet(draft, moved, library).abilityScores).toMatchObject({ int: 10, wis: 16 });
    expect(withBonusTarget(moved, highElfBonus, 'int', 'int').abilityBonusTargets).toEqual({});
  });
});

describe('a subrace under a subrace', () => {
  const highElf = library.bySlug('subrace', 'high-elf');
  if (highElf === undefined) {
    throw new Error('The test pack has the High Elf.');
  }
  const fenElfId = ref('subrace', 'fen-elf').entryId;
  const fenElf: LibraryEntry = { ...highElf, id: fenElfId, entry: { ...highElf.entry, id: fenElfId, name: 'Fen Elf', effects: [] } };
  const chainedEntries = [...entries, fenElf, ...mistvaleElfEntries()];
  const chained: Rules = { library: libraryOf(chainedEntries, [TEST_FEATS_RULE_ID]), entries: chainedEntries };
  const mistvaleElf = ref('subrace', 'mistvale-elf');
  const picks = (at: DraftBuild, from = chained) =>
    subracePicks(at, from).map(({ parent, options, picked }) => ({
      parent: parent.entry.name,
      options: options.map((option) => option.entry.name),
      picked: picked === 'notFound' ? picked : (picked?.entry.name ?? null),
    }));

  it('offers the subraces under High Elf once it is picked, and Mistvale Elf as the one stored', () => {
    expect(picks(withSubrace(build, null))).toEqual([{ parent: 'Elf', options: ['High Elf', 'Fen Elf'], picked: null }]);
    expect(picks(build)).toEqual([
      { parent: 'Elf', options: ['High Elf', 'Fen Elf'], picked: 'High Elf' },
      { parent: 'High Elf', options: ['Mistvale Elf'], picked: null },
    ]);
    const mistvale = withSubrace(build, mistvaleElf);
    expect(mistvale.race).toEqual({ race: ref('race', 'elf'), subrace: mistvaleElf, label: null });
    expect(picks(mistvale)).toEqual([
      { parent: 'Elf', options: ['High Elf', 'Fen Elf'], picked: 'High Elf' },
      { parent: 'High Elf', options: ['Mistvale Elf'], picked: 'Mistvale Elf' },
    ]);
  });

  it('stores nothing for None under the race and the subrace above for None under a subrace', () => {
    const mistvale = withSubrace(build, mistvaleElf);
    const [top, below] = subracePicks(mistvale, chained);
    expect([top?.none, below?.none]).toEqual([null, ref('subrace', 'high-elf')]);
    expect(withSubrace(mistvale, below?.none ?? null).race?.subrace).toEqual(ref('subrace', 'high-elf'));
  });

  it('checks neither None nor an option for a stored subrace the library lacks', () => {
    const gone = withSubrace(build, ref('subrace', 'gone'));
    expect(picks(gone, rules)).toEqual([{ parent: 'Elf', options: ['High Elf'], picked: 'notFound' }]);
    expect(picks(gone)).toEqual([{ parent: 'Elf', options: ['High Elf', 'Fen Elf'], picked: 'notFound' }]);
    expect(picks(build, rules)).toEqual([{ parent: 'Elf', options: ['High Elf'], picked: 'High Elf' }]);
    expect(picks(withSubrace(build, null), rules)).toEqual([{ parent: 'Elf', options: ['High Elf'], picked: null }]);
  });

  it('stops at the race when the subrace between it and the stored one is missing', () => {
    const lackingEntries = chainedEntries.filter((each) => each.id !== highElf.id);
    const lacking: Rules = { library: libraryOf(lackingEntries, [TEST_FEATS_RULE_ID]), entries: lackingEntries };
    expect(picks(withSubrace(build, mistvaleElf), lacking)).toEqual([{ parent: 'Elf', options: ['Fen Elf'], picked: 'notFound' }]);
  });

  it('clears Mistvale Elf when another subrace is picked above it', () => {
    const fen = withSubrace(withSubrace(build, mistvaleElf), ref('subrace', 'fen-elf'));
    expect(fen.race?.subrace).toEqual(ref('subrace', 'fen-elf'));
    expect(picks(fen)).toEqual([{ parent: 'Elf', options: ['High Elf', 'Fen Elf'], picked: 'Fen Elf' }]);
  });

  it("keeps the High Elf's choices and picks in the race part, and counts its bonuses as racial", () => {
    const mistvale = withPick(withSubrace(build, mistvaleElf), extraLanguage, 'celestial', true);
    const sheet = draftSheet(draft, mistvale, chained.library);
    expect(partChoices(sheet, mistvale, 'basics').map((choice) => choice.key)).toEqual([extraLanguage]);
    expect(prunedBuild(mistvale, chained.library).picks).toEqual({ [extraLanguage]: ['celestial'] });
    expect(racialIds(mistvale, chained.library)).toEqual([ref('race', 'elf').entryId, ref('subrace', 'high-elf').entryId, mistvaleElf.entryId]);
  });
});

describe('build edits', () => {
  it('drops the subrace and the label with a new race', () => {
    const labelled = withRaceLabel(build, 'Mistvale elf');
    expect(labelled.race).toMatchObject({ label: 'Mistvale elf' });
    expect(withRaceLabel(labelled, '').race?.label).toBeNull();
    expect(withRace(labelled, ref('race', 'wanderer')).race).toEqual({ race: ref('race', 'wanderer'), subrace: null, label: null });
    expect(withRaceLabel(emptyDraftBuild(), 'Mistvale elf').race).toBeNull();
  });

  it('clears the subrace and the picks and moved bonus that came with it', () => {
    const held = withBonusTarget(withPick(build, elfCantrip, 'mage-hand', true), highElfBonus, 'wis', 'int');
    const cleared = prunedBuild(withSubrace(held, null), library);
    expect(cleared.race).toEqual({ race: ref('race', 'elf'), subrace: null, label: null });
    expect(cleared).toMatchObject({ picks: {}, abilityBonusTargets: {} });
  });

  it('starts a new class afresh at the same starting level', () => {
    const chosen = { ...withStartLevel(build, 4), equipmentChoices: { 'equipment-1': 1 }, startingGold: 40 };
    const next = withClass(withSubclass(chosen, ref('subclass', 'tide')), ref('class', 'brawler'));
    expect(next.classes).toEqual([{ class: ref('class', 'brawler'), subclass: null, levels: levelsUpTo(4), spellsKnown: [] }]);
    expect(next).toMatchObject({ equipmentChoices: {}, startingGold: null });
  });

  it('keeps everything picked when the same race or class is picked again', () => {
    const picked = {
      ...withPick(withSubclass(withRaceLabel(build, 'Mistvale elf'), ref('subclass', 'tide')), clericSkills, 'insight', true),
      equipmentChoices: { 'equipment-1': 1 },
      startingGold: 40,
      abilityBonusTargets: { [highElfBonus]: 'wis' as const },
    };
    expect(withRace(picked, ref('race', 'elf'))).toBe(picked);
    expect(withClass(picked, ref('class', 'cleric'))).toBe(picked);
  });

  it('picks the items of a category piece one at a time, the same one twice if wanted', () => {
    const key = equipmentPickKey(ref('class', 'brawler').entryId, 'fixed.0.0');
    const first = withItemPick(build, key, 0, 'dagger');
    const both = withItemPick(first, key, 1, 'dagger');
    expect(both.picks[key]).toEqual(['dagger', 'dagger']);
    expect(withItemPick(both, key, 0, 'rapier').picks[key]).toEqual(['rapier', 'dagger']);
    expect(withItemPick(first, key, 5, 'rapier').picks[key]).toEqual(['dagger', 'rapier']);
  });

  it('adds and removes picks, known spells and struck grants', () => {
    const picked = withPick(withPick(build, clericSkills, 'insight', true), clericSkills, 'religion', true);
    expect(picked.picks[clericSkills]).toEqual(['insight', 'religion']);
    expect(withPick(picked, clericSkills, 'insight', true).picks[clericSkills]).toEqual(['religion', 'insight']);
    expect(withPick(withPick(picked, clericSkills, 'insight', false), clericSkills, 'religion', false).picks).toEqual({});
    expect(withSpellKnown(withSpellKnown(build, 'guidance', true), 'guidance', false).classes[0]?.spellsKnown).toEqual([]);
    expect(withRemoved(withRemoved(build, 'weapon:longsword', true), 'weapon:longsword', true).removed).toEqual(['weapon:longsword']);
    expect(withRemoved(withRemoved(build, 'weapon:longsword', true), 'weapon:longsword', false).removed).toEqual([]);
  });

  it('puts a pick past the count in the place of a wasted pick', () => {
    const choice: OpenChoice = {
      key: clericSkills,
      source: { id: 'c', name: 'Cleric', level: null },
      classId: 'c',
      spec: { type: 'skill', from: ['history', 'insight', 'medicine'] },
      count: 2,
      picked: ['insight', 'medicine'],
      wasted: ['insight'],
      invalid: [],
      options: ['history', 'insight', 'medicine'],
      classSpells: null,
    };
    const also = new Map([['insight', 'Acolyte']]);
    expect(choicePickToggled(choice, also, 'history', true)).toEqual(['history', 'medicine']);
    expect(choicePickToggled({ ...choice, picked: ['insight'] }, also, 'history', true)).toEqual(['insight', 'history']);
    expect(choicePickToggled(choice, also, 'insight', false)).toEqual(['medicine']);
    expect(choicePickToggled(choice, also, 'medicine', true)).toEqual(['insight', 'medicine']);
    expect(choicePickToggled(choice, new Map(), 'history', true)).toEqual(['insight', 'medicine', 'history']);
  });

  it('forgets the item picked for the old option of an equipment choice', () => {
    const brawlerId = ref('class', 'brawler').entryId;
    const oldPick = equipmentPickKey(brawlerId, 'equipment-2.1.0');
    const fixedPick = equipmentPickKey(brawlerId, 'fixed.0.0');
    const chosen = withItemPick(withItemPick(withClass(build, ref('class', 'brawler')), oldPick, 0, 'dagger'), fixedPick, 0, 'dagger');
    const changed = withEquipmentChoice(chosen, brawlerId, 'equipment-2', 0);
    expect(changed.equipmentChoices).toEqual({ 'equipment-2': 0 });
    expect(changed.picks).toEqual({ [fixedPick]: ['dagger'] });
  });

  it('prunes picks and moved bonuses of entries the build no longer holds', () => {
    const held = withBonusTarget(withPick(withPick(build, clericSkills, 'insight', true), elfCantrip, 'mage-hand', true), highElfBonus, 'wis', 'int');
    expect(prunedBuild(held, library)).toEqual(held);
    const brawlerKey = equipmentPickKey(ref('class', 'brawler').entryId, 'equipment-2.1.0');
    const changed = withItemPick(withSubrace(withClass(held, ref('class', 'brawler')), null), brawlerKey, 0, 'dagger');
    expect(prunedBuild(changed, library)).toMatchObject({ picks: { [brawlerKey]: ['dagger'] }, abilityBonusTargets: {} });
  });

  it('prunes a subclass of another class and known spells the class cannot cast, but keeps what the library lacks', () => {
    const cleric = build.classes[0];
    if (cleric === undefined) {
      throw new Error('The build has a class.');
    }
    const known = { ...cleric, subclass: ref('subclass', 'tide'), spellsKnown: ['guidance', 'mirror-image', 'gone'] };
    expect(prunedBuild({ ...build, classes: [known] }, library).classes).toEqual([{ ...known, spellsKnown: ['guidance', 'gone'] }]);
    const brawler = { ...known, class: ref('class', 'brawler') };
    expect(prunedBuild({ ...build, classes: [brawler] }, library).classes).toEqual([{ ...brawler, subclass: null, spellsKnown: ['gone'] }]);
    const missing = { ...known, subclass: ref('subclass', 'gone') };
    expect(prunedBuild({ ...build, classes: [missing] }, library).classes[0]?.subclass).toEqual(missing.subclass);
  });

  it('keeps known spells picked from outside the class list', () => {
    const cleric = build.classes[0];
    if (cleric === undefined) {
      throw new Error('The build has a class.');
    }
    const known = { ...cleric, spellsKnown: ['mage-hand', 'charm-person'] };
    expect(prunedBuild({ ...build, classes: [known] }, library).classes).toEqual([known]);
  });

  it('prunes removed grants no entry gives any more', () => {
    const removed = { ...build, removed: ['weapon:longsword', 'language:elvish', 'weapon:rapier'] };
    expect(prunedBuild(removed, library).removed).toEqual(['weapon:longsword', 'language:elvish']);
    expect(prunedBuild({ ...removed, race: null }, library).removed).toEqual([]);
  });

  it('keeps the key of a struck feature the build holds and drops one it no longer holds', () => {
    const keenSensesId = ref('feature', 'keen-senses').entryId;
    const pack = testRulesPack();
    pack.entries.features = pack.entries.features.map((feature) => (feature.id === keenSensesId ? { ...feature, rule: TEST_FEATS_RULE_ID } : feature));
    const optional = libraryOf(libraryEntriesOf(pack), [TEST_FEATS_RULE_ID]);
    const struck = { ...build, removed: [featureKey(keenSensesId), featureKey(ref('feature', 'rage').entryId)] };
    expect(prunedBuild(struck, optional).removed).toEqual([featureKey(keenSensesId)]);
    expect(prunedBuild({ ...struck, race: null }, optional).removed).toEqual([]);
  });
});

describe('a skill ticked on the Proficiencies part', () => {
  const sheet = draftSheet(draft, build, library);
  const keyOf = (choice: { key: string } | undefined) => choice?.key ?? null;

  it('fills an open class skill pick that offers it', () => {
    expect(keyOf(skillChoiceFor(sheet, build, library, 'insight', true))).toBe(clericSkills);
    expect(keyOf(skillChoiceFor(sheet, build, library, 'athletics', true))).toBeNull();
    const full = withPick(withPick(build, clericSkills, 'insight', true), clericSkills, 'religion', true);
    expect(keyOf(skillChoiceFor(draftSheet(draft, full, library), full, library, 'history', true))).toBeNull();
  });

  it('takes a class pick back when unticked, and leaves a granted skill alone', () => {
    const picked = withPick(build, clericSkills, 'insight', true);
    const pickedSheet = draftSheet(draft, picked, library);
    expect(keyOf(skillChoiceFor(pickedSheet, picked, library, 'insight', false))).toBe(clericSkills);
    expect(keyOf(skillChoiceFor(pickedSheet, picked, library, 'stealth', false))).toBeNull();
  });
});

describe('choice options', () => {
  const sheet = draftSheet(draft, build, library);
  const choice = (key: string) => {
    const found = sheet.allChoices.find((each) => each.key === key);
    if (found === undefined) {
      throw new Error(`No choice ${key}.`);
    }
    return found;
  };

  it('offers library entries for a category or any, less what the character already has', () => {
    expect(choiceOptions(choice(gamingSet), rules, sheet)).toEqual([
      { id: 'playing-card-set', label: { kind: 'name', name: 'Playing card set' } },
      { id: 'dice-set', label: { kind: 'name', name: 'Dice set' } },
    ]);
    expect(choiceOptions(choice(extraLanguage), rules, sheet).map((option) => option.id)).toEqual(['celestial']);
  });

  it('keeps its own pick of something the character has', () => {
    const picked = withPick(build, extraLanguage, 'celestial', true);
    const pickedSheet = draftSheet(draft, picked, library);
    const language = pickedSheet.allChoices.find((each) => each.key === extraLanguage);
    expect(language === undefined ? [] : choiceOptions(language, rules, pickedSheet).map((option) => option.id)).toEqual(['celestial']);
  });

  it('names skills by id and keeps a pick it no longer offers', () => {
    const skills = choice(clericSkills);
    expect(choiceOptions(skills, rules, sheet)[0]).toEqual({ id: 'history', label: { kind: 'skill', skill: 'history' } });
    const stale = choiceOptions({ ...skills, picked: ['stealth'] }, rules, sheet);
    expect(stale.at(-1)).toEqual({ id: 'stealth', label: { kind: 'skill', skill: 'stealth' } });
  });

  it('marks a pick another entry or choice also gives, and counts it as open', () => {
    const picked = withPick(build, extraLanguage, 'celestial', true);
    const grants = buildGrants(picked, library);
    expect(grants.filter((grant) => grant.id === 'athletics' || grant.id === 'celestial')).toEqual([
      { type: 'language', id: 'celestial', key: extraLanguage, source: 'High Elf' },
      { type: 'skill', id: 'athletics', key: null, source: 'Dockhand' },
    ]);
    const skills = { ...choice(clericSkills), picked: ['insight', 'athletics'] };
    const also = alsoFrom(skills, grants);
    expect([...also]).toEqual([['athletics', 'Dockhand']]);
    expect(choicePickCount(skills, also)).toEqual({ open: 1, over: 0 });
    const language = draftSheet(draft, picked, library).allChoices.find((each) => each.key === extraLanguage);
    expect(language === undefined ? 'none' : [...alsoFrom(language, grants)]).toEqual([]);
  });

  it('offers no list for a spell choice, which the Spells part picks from the library', () => {
    expect(choiceOptions(choice(elfCantrip), rules, sheet)).toEqual([]);
  });
});

describe('library filters', () => {
  const NO_LISTS = { spellcasting: [], classLists: {} };

  it('offers spells by list, level and school', () => {
    const cantrip: SpellSpec = { type: 'spell', from: { list: 'wizard', maxLevel: 0 }, prepared: 'known', ability: 'int' };
    expect(spellChoiceOffers(cantrip, entry('spell', 'mage-hand'), NO_LISTS, null)).toBe(true);
    expect(spellChoiceOffers(cantrip, entry('spell', 'guidance'), NO_LISTS, null)).toBe(false);
    expect(spellChoiceOffers(cantrip, entry('spell', 'charm-person'), NO_LISTS, null)).toBe(false);
    const shadow: SpellSpec = { type: 'spell', from: { maxLevel: 1, school: ['illusion', 'necromancy'] }, prepared: 'known', ability: 'wis' };
    expect(spellChoiceOffers(shadow, entry('spell', 'inflict-wounds'), NO_LISTS, null)).toBe(true);
    expect(spellChoiceOffers(shadow, entry('spell', 'charm-person'), NO_LISTS, null)).toBe(false);
    const listed: SpellSpec = { type: 'spell', from: ['bless'], prepared: 'known', ability: 'wis' };
    expect(spellChoiceOffers(listed, entry('spell', 'bless'), NO_LISTS, null)).toBe(true);
    expect(spellChoiceOffers(listed, entry('class', 'cleric'), NO_LISTS, null)).toBe(false);
  });

  it('offers only spells with the ritual tag when the choice asks for them', () => {
    const ritualBook: SpellSpec = { type: 'spell', from: { list: 'cleric', minLevel: 1, maxLevel: 1, ritual: true }, prepared: 'known', ability: 'wis' };
    const bless = entry('spell', 'bless');
    if (bless.type !== 'spell') {
      throw new Error('Bless is a spell.');
    }
    expect(spellChoiceOffers(ritualBook, bless, NO_LISTS, null)).toBe(false);
    expect(spellChoiceOffers(ritualBook, { ...bless, entry: { ...bless.entry, ritual: true } }, NO_LISTS, null)).toBe(true);
    expect(spellChoiceOffers({ ...ritualBook, from: { list: 'cleric', minLevel: 1, maxLevel: 1, ritual: false } }, bless, NO_LISTS, null)).toBe(true);
  });

  it('offers a choice from a class list as widened only for the class making it', () => {
    const cantrip: SpellSpec = { type: 'spell', from: { list: 'wizard', maxLevel: 0 }, prepared: 'known', ability: 'int' };
    const line = (key: string, classes: string[], spells: string[] = []) => ({ key, list: { classes, spells } });
    const lines = (one: ReturnType<typeof line>) => ({ spellcasting: [one], classLists: {} });
    const guidance = entry('spell', 'guidance');
    expect(spellChoiceOffers(cantrip, guidance, lines(line('w', ['wizard'], ['guidance'])), 'w')).toBe(true);
    expect(spellChoiceOffers(cantrip, guidance, lines(line('w', ['wizard', 'cleric'])), 'w')).toBe(true);
    expect(spellChoiceOffers(cantrip, guidance, lines(line('w', ['wizard', 'cleric'])), null)).toBe(false);
    expect(spellChoiceOffers(cantrip, guidance, lines(line('w', ['wizard', 'cleric'])), 'f')).toBe(false);
    expect(spellChoiceOffers(cantrip, guidance, lines(line('c', ['cleric'], ['guidance'])), 'c')).toBe(false);
  });

  it("offers a choice outside a class the class list with its features' additions", () => {
    const cantrip: SpellSpec = { type: 'spell', from: { list: 'wizard', maxLevel: 0 }, prepared: 'known', ability: 'int' };
    const classLists = { wizard: { classes: ['wizard'], spells: ['guidance'] } };
    expect(spellChoiceOffers(cantrip, entry('spell', 'guidance'), { spellcasting: [], classLists }, null)).toBe(true);
  });

  it('offers class spells by kind and slot level, and narrows to the class list', () => {
    expect(spellLevelOffers(true, 0, entry('spell', 'guidance'))).toBe(true);
    expect(spellLevelOffers(false, 1, entry('spell', 'guidance'))).toBe(false);
    expect(spellLevelOffers(false, 1, entry('spell', 'bless'))).toBe(true);
    expect(spellLevelOffers(false, 1, entry('spell', 'mirror-image'))).toBe(false);
    expect(spellLevelOffers(false, 2, entry('class', 'cleric'))).toBe(false);
    expect(onSpellList({ classes: ['cleric'], spells: [] }, entry('spell', 'bless'))).toBe(true);
    expect(onSpellList({ classes: ['wizard'], spells: [] }, entry('spell', 'bless'))).toBe(false);
    expect(onSpellList({ classes: ['wizard'], spells: ['bless'] }, entry('spell', 'bless'))).toBe(true);
    expect(highestSpellLevel(draftSheet(draft, build, library))).toBe(1);
  });

  it('leaves out of a class picker the spells the sheet has from elsewhere, not its own picks', () => {
    const spells = [{ slug: 'mage-hand' }, { slug: 'fire-bolt' }];
    expect(spellHeldElsewhere(spells, ['fire-bolt'], 'mage-hand')).toBe(true);
    expect(spellHeldElsewhere(spells, ['fire-bolt'], 'fire-bolt')).toBe(false);
    expect(spellHeldElsewhere(spells, ['fire-bolt'], 'light')).toBe(false);
  });

  it('offers items for a category piece', () => {
    const simple = { kind: 'category', weapon: 'simple', quantity: 1 } as const;
    expect(categoryOffers(simple, entry('item', 'dagger'))).toBe(true);
    expect(categoryOffers(simple, entry('item', 'rapier'))).toBe(false);
    expect(categoryOffers({ ...simple, range: 'ranged' }, entry('item', 'dagger'))).toBe(false);
    expect(categoryOffers({ kind: 'category', category: 'instrument' }, entry('tool', 'playing-card-set'))).toBe(false);
    expect(categoryOffers({ kind: 'category', category: 'holy-symbol' }, entry('item', 'crowbar'))).toBe(false);
  });

  describe('focus pieces', () => {
    const crowbar = entry('item', 'crowbar');
    const focusItem = (slug: string, focus: FocusKind | null): LibraryEntry => {
      if (crowbar.type !== 'item') {
        throw new Error('The crowbar is no item.');
      }
      return { ...crowbar, id: `test:item:${slug}`, entry: { ...crowbar.entry, id: `test:item:${slug}`, name: slug, category: 'focus', focus } };
    };
    const focusItems = [focusItem('amulet', 'holy-symbol'), focusItem('orb', 'arcane-focus'), focusItem('totem', 'druidic-focus'), focusItem('homebrew-focus', null)];
    const offered = (category: FocusKind, allFocusItems: boolean) => {
      const piece = { kind: 'category', category } as const;
      const keep = focusKindKeep(piece);
      if (keep === null) {
        throw new Error(`No narrow for ${category}.`);
      }
      const shown = [...focusItems, crowbar].filter((candidate) => categoryOffers(piece, candidate));
      return narrowedEntries(shown, [{ label: 'All focus items', keep }], [allFocusItems]).map((candidate) => candidate.entry.name);
    };

    it('offers only the focus of its own kind until the switch is on', () => {
      expect(offered('holy-symbol', false)).toEqual(['amulet']);
      expect(offered('arcane-focus', false)).toEqual(['orb']);
      expect(offered('druidic-focus', false)).toEqual(['totem']);
    });

    it('offers every focus item with the switch on, a focus of no kind among them', () => {
      expect(offered('holy-symbol', true)).toEqual(['amulet', 'orb', 'totem', 'homebrew-focus']);
    });

    it('has no narrow for weapons, instruments or artisan tools', () => {
      expect(focusKindKeep({ kind: 'category', weapon: 'simple', quantity: 1 })).toBeNull();
      expect(focusKindKeep({ kind: 'category', category: 'instrument' })).toBeNull();
      expect(focusKindKeep({ kind: 'category', category: 'artisan-tools' })).toBeNull();
    });
  });
});
