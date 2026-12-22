import { describe, expect, it } from 'vitest';
import { applyChange } from '@/domain/applyChange';
import { newBuild, newCharacter, type Build, type BuildLevel, type Character } from '@/domain/character';
import { spellFromEntry } from '@/domain/libraryCopy';
import { listSpellId } from '@/domain/listSpells';
import { CUSTOM_ORIGIN_RULE_ID } from '@/domain/pack';
import { testCreature } from '@/domain/testPacks';
import type { Spell } from '@/domain/play';
import { i18n } from '@/i18n/i18n';
import { coreRules, refIn } from '@/levelup/testRules';
import { abilityModifier, savingThrowBonus } from '@/rules/abilities';
import { derive } from '@/rules/derive';
import { applyForm } from '@/rules/form';
import { formatBonus } from '@/rules/format';
import { proficiencyBonus, totalLevel } from '@/rules/level';
import { materialize } from '@/rules/materialize';
import { skillBonus } from '@/rules/skills';
import { withBookSpell } from '@/rules/spellbook';
import { ref, testItem, testLibrary, testName, veylan, veylanBuild, veylanItems } from '@/rules/testLibrary';
import type { OverChange, SpellRules } from '@/spells/SpellsTab';
import { missingContentNames, NO_STORED_NAMES } from './automationText';
import { sheetRulesProps } from './sheetRulesProps';

const library = testLibrary();
const items = [...veylanItems(library), testItem(library, 'ring-of-protection', 'veylan', true, { attuned: true })];
const character = materialize(veylan(), library, items);
const { build } = character;
if (build === null) {
  throw new Error('Veylan is filled in from the rules.');
}
const sheet = derive({ ...character, build }, library, items);
const edits = { override: () => undefined, editBuild: () => undefined };
const props = sheetRulesProps({ library, entries: [], sheet, context: { library, items }, missing: [], storedNames: NO_STORED_NAMES }, character, i18n.t, edits);

describe('sheetRulesProps', () => {
  it('gives each save the total the rules give, with the bonuses its line lists', () => {
    expect(props.abilities.saves.wis).toEqual({ bonus: 6, text: 'Save from Cleric · Ring of Protection +1', tags: [], edited: false });
    expect(props.abilities.saves.str).toEqual({ bonus: 0, text: 'Ring of Protection +1', tags: [], edited: false });
    expect(props.abilities.saves.wis.bonus).toBe(sheet.saves.wis.bonus);
  });

  it("gives each ability check the rules' bonus, with its parts only when something adds to the modifier", () => {
    const strength = abilityModifier(character.abilityScores.str);
    expect(props.abilities.checks.str).toEqual({ bonus: strength, text: null });
    const jack = { source: { id: 'jack', name: 'Jack of All Trades', level: null }, value: 1 };
    const jackSheet = { ...sheet, checks: { ...sheet.checks, str: { bonus: strength + 1, bonuses: [jack] } } };
    const rules = { library, entries: [], sheet: jackSheet, context: { library, items }, storedNames: NO_STORED_NAMES };
    expect(sheetRulesProps({ ...rules, missing: [] }, character, i18n.t, edits).abilities.checks.str).toEqual({
      bonus: strength + 1,
      text: `Strength ${formatBonus(strength)} · Jack of All Trades +1`,
    });
    // Without the missing content the check is the modifier the sheet shows, as the other numbers are.
    expect(sheetRulesProps({ ...rules, missing: ['Cleric'] }, character, i18n.t, edits).abilities.checks.str).toEqual({
      bonus: strength,
      text: null,
    });
  });

  it('marks half proficiency on a skill only while its bonus counts', () => {
    expect(props.skills.skills.arcana.halfProficiency).toBe(false);
    const halfSheet = { ...sheet, skills: { ...sheet.skills, arcana: { ...sheet.skills.arcana, halfProficiency: true } } };
    const rules = { library, entries: [], sheet: halfSheet, context: { library, items }, storedNames: NO_STORED_NAMES };
    expect(sheetRulesProps({ ...rules, missing: [] }, character, i18n.t, edits).skills.skills.arcana.halfProficiency).toBe(true);
    expect(sheetRulesProps({ ...rules, missing: ['Cleric'] }, character, i18n.t, edits).skills.skills.arcana.halfProficiency).toBe(false);
  });

  it('shows a marker on Dexterity checks on initiative, as the roll dialog does', () => {
    const source = { id: 'plate', name: 'Clumsy Plate', level: null };
    const onCheck = (ability: 'dex' | 'str', against: string | null) =>
      ({ kind: 'disadvantage', on: 'check', ability, skill: null, weapon: null, against, source }) as const;
    const markedSheet = { ...sheet, advantages: [onCheck('dex', null), onCheck('str', null), onCheck('dex', 'while swimming')] };
    const marked = sheetRulesProps({ library, entries: [], sheet: markedSheet, context: { library, items }, missing: [], storedNames: NO_STORED_NAMES }, character, i18n.t, edits);
    expect(props.combat.values.initiative.text).not.toContain('Disadvantage');
    expect(marked.combat.values.initiative.text).toBe(`${props.combat.values.initiative.text ?? ''} · Disadvantage from Clumsy Plate`);
  });

  it('names the background and the senses with their source', () => {
    expect(props.basics.background).toBe('Dockhand');
    expect(props.combat.senses).toEqual(['Darkvision 60 ft · From Elf']);
  });

  it('strikes a feature once and restores it, as a proficiency is', () => {
    const changes: ((current: Build) => Build)[] = [];
    const striking = sheetRulesProps(
      { library, entries: [], sheet, context: { library, items }, missing: [], storedNames: NO_STORED_NAMES },
      character,
      i18n.t,
      { override: () => undefined, editBuild: (change) => changes.push(change) },
    );
    striking.features.onRemove('feature:x');
    striking.features.onRestore('feature:x');
    const [remove, restore] = changes;
    expect(remove?.({ ...build, removed: ['feature:x'] }).removed).toEqual(['feature:x']);
    expect(restore?.({ ...build, removed: ['tool:dice-set', 'feature:x'] }).removed).toEqual(['tool:dice-set']);
    expect(striking.features.removed).toBe(sheet.removedFeatures);
  });

  it("gives a spellbook the class's known spells and the sheet's, and takes out of it as a build change", () => {
    expect(props.spells.books).toEqual([]);
    const cleric = 'test-rules:class:cleric';
    const bookSheet = {
      ...sheet,
      spellcasting: sheet.spellcasting.map((line) => (line.key === cleric ? { ...line, book: { have: 2, free: 1, granted: 1, maxLevel: 2 } } : line)),
      spells: sheet.spells.map((spell) => (spell.slug === 'entangle' || spell.slug === 'silent-image' ? { ...spell, book: cleric } : spell)),
    };
    const bookBuild = { ...build, classes: build.classes.map((held) => ({ ...held, spellsKnown: [...held.spellsKnown, 'entangle'] })) };
    const changes: ((current: Build) => Build)[] = [];
    const spells = sheetRulesProps(
      { library, entries: [], sheet: bookSheet, context: { library, items }, missing: [], storedNames: NO_STORED_NAMES },
      { ...character, build: bookBuild },
      i18n.t,
      { override: () => undefined, editBuild: (change) => changes.push(change) },
    ).spells;
    expect(spells.books).toEqual([
      {
        key: cleric,
        name: 'Cleric',
        list: { classes: ['cleric'], spells: [] },
        maxLevel: 2,
        known: bookBuild.classes[0]?.spellsKnown,
        held: sheet.spells.map((spell) => spell.slug),
      },
    ]);
    const removerOf = (name: string) => {
      const spell = character.spells.find((candidate) => candidate.name === name);
      return spell === undefined ? undefined : spells.removeFromBook(spell);
    };
    expect(removerOf('Silent Image')).toBeNull();
    expect(removerOf('Guidance')).toBeNull();
    removerOf('Entangle')?.();
    const [remove] = changes;
    expect(remove?.(bookBuild).classes[0]?.spellsKnown).toEqual(build.classes[0]?.spellsKnown);
  });

  it('finds the spells ready only because they are learned outside a class, not the domain or hand-made ones', () => {
    const outside = (rows: readonly Spell[], rules: SpellRules) => rows.filter((spell) => rules.readyOutsideClass(spell)).map((spell) => spell.name);
    expect(outside(character.spells, props.spells)).toEqual(['Mage Hand', 'Web', 'Guiding Bolt']);
    const web = character.spells.find((spell) => spell.name === 'Web');
    if (web === undefined) {
      throw new Error('Veylan has Web.');
    }
    expect(props.spells.readyOutsideClass({ ...web, id: 'row-own', source: null })).toBe(false);

    const shared = { ...build, picks: { ...build.picks, [`${ref('feature', 'gift-of-the-deep-wis').entryId}#spell`]: ['silent-image'] } };
    const sharing = materialize({ ...character, build: shared }, library, items);
    const sharedSheet = derive({ ...sharing, build: shared }, library, items);
    const sharedProps = sheetRulesProps({ library, entries: [], sheet: sharedSheet, context: { library, items }, missing: [], storedNames: NO_STORED_NAMES }, sharing, i18n.t, edits);
    expect(sharedSheet.spells.find((spell) => spell.slug === 'silent-image')).toMatchObject({ alwaysPrepared: true, alwaysPreparedByClass: true });
    expect(outside(sharing.spells, sharedProps.spells)).toEqual(['Mage Hand', 'Web']);
  });

  it('names a background the library lacks from its slug', () => {
    const lacking = sheetRulesProps(
      { library, entries: [], sheet, context: { library, items }, missing: [], storedNames: NO_STORED_NAMES },
      { ...character, build: { ...build, background: { packId: 'gone', entryId: 'gone:background:urban-bounty-hunter' } } },
      i18n.t,
      edits,
    );
    expect(lacking.basics.background).toBe('Urban Bounty Hunter');
  });

  it('names a homebrew background the library lacks from the stored entries, else by a generic name', () => {
    const homebrew = { ...character, build: { ...build, background: { packId: 'homebrew', entryId: 'homebrew:background:3f9a1c2e-7b4d-4c1e-9a2b-0d5e6f7a8b9c' } } };
    const rules = { library, entries: [], sheet, context: { library, items }, missing: [] };
    const stored = { byId: new Map([['homebrew:background:3f9a1c2e-7b4d-4c1e-9a2b-0d5e6f7a8b9c', 'Sky Pirate']]), bySlug: new Map<string, string>() };
    expect(sheetRulesProps({ ...rules, storedNames: stored }, homebrew, i18n.t, edits).basics.background).toBe('Sky Pirate');
    expect(sheetRulesProps({ ...rules, storedNames: NO_STORED_NAMES }, homebrew, i18n.t, edits).basics.background).toBe('A homebrew entry');
  });

  describe('a brawler with Rage', () => {
    const brom = materialize(
      {
        ...newCharacter({ id: 'brom', campaignId: 'k1', name: testName('Brom'), now: 1 }),
        build: {
          ...newBuild({ str: 16, dex: 14, con: 14, int: 10, wis: 10, cha: 8 }),
          classes: [
            {
              class: ref('class', 'brawler'),
              subclass: null,
              levels: [{ characterLevel: 1, hitPoints: { kind: 'max' }, improvement: null }],
              spellsKnown: [],
            },
          ],
        },
      },
      library,
      [],
    );
    const bromBuild = brom.build;
    if (bromBuild === null) {
      throw new Error('Brom is filled in from the rules.');
    }
    const combatOf = (states: string[], missing: string[] = []) => {
      const held = { ...brom, states };
      const heldSheet = derive({ ...held, build: bromBuild }, library, []);
      return sheetRulesProps({ library, entries: [], sheet: heldSheet, context: { library, items: [] }, missing, storedNames: NO_STORED_NAMES }, held, i18n.t, edits).combat;
    };
    const raging = [`${ref('feature', 'rage').entryId}#raging`];

    it('lists the resistances of the rage only while raging', () => {
      expect(combatOf(raging).defences).toEqual(['Resistance to bludgeoning, piercing and slashing · From Brawler 1']);
      expect(combatOf([]).defences).toEqual([]);
      expect(props.combat.defences).toEqual([]);
    });

    it('keeps the lines while content is missing, as the senses are kept', () => {
      expect(combatOf(raging, ['Gift of the Deep']).defences).toEqual(['Resistance to bludgeoning, piercing and slashing · From Brawler 1']);
    });
  });

  describe('while the library lacks a feat the build names', () => {
    const lowerWis = veylanBuild();
    const stored = materialize(
      {
        ...veylan(),
        build: { ...lowerWis, baseScores: { ...lowerWis.baseScores, wis: lowerWis.baseScores.wis - 1 } },
        overrides: { ...character.overrides, speed: 35 },
      },
      library,
      items,
    );
    const withoutFeats = testLibrary([CUSTOM_ORIGIN_RULE_ID]);
    const lackingSheet = derive({ ...stored, build: stored.build ?? lowerWis }, withoutFeats, items);
    const missing = missingContentNames(lackingSheet.warnings, items, NO_STORED_NAMES, i18n.t);
    const lacking = sheetRulesProps(
      { library: withoutFeats, entries: [], sheet: lackingSheet, context: { library: withoutFeats, items }, missing, storedNames: NO_STORED_NAMES },
      stored,
      i18n.t,
      edits,
    );

    it('hides the breakdowns of the stored numbers and keeps the edited marks', () => {
      expect(missing).toEqual(['Gift Of The Deep']);
      expect(lackingSheet.abilityScores.wis).toBe(stored.abilityScores.wis - 1);
      expect(props.abilities.parts.wis).not.toBeNull();
      expect(Object.values(lacking.abilities.parts)).toEqual(Array.from({ length: 6 }, () => null));
      expect(lacking.abilities.saves.wis.text).toBeNull();
      expect(lacking.skills.skills.perception.text).toBeNull();
      expect(lacking.skills.passiveText).toBeNull();
      expect(lacking.combat.values).toEqual({
        maxHitPoints: { text: null, edited: false },
        armorClass: { text: null, edited: false },
        speed: { text: null, edited: true },
        initiative: { text: null, edited: false },
      });
      expect(lacking.combat.deathSave).toEqual({ bonus: 0, line: null });
    });

    it('totals saves, skills, passive Perception and initiative from the stored scores and marks', () => {
      expect(stored.abilityScores.wis).toBe(16);
      expect(lacking.abilities.saves.wis.bonus).toBe(5);
      expect(lackingSheet.saves.str.bonus).toBe(0);
      expect(lacking.abilities.saves.str.bonus).toBe(-1);
      expect(lackingSheet.skills.insight.bonus).toBe(2);
      expect(lacking.skills.skills.insight.bonus).toBe(3);
      expect(lacking.skills.skills.perception.bonus).toBe(5);
      expect(lacking.skills.passivePerception).toBe(15);
      expect(lacking.skills.initiative).toBe(3);
      expect(lacking.combat.initiative).toBe(3);
    });
  });
});

describe('the spells a class prepares from its whole list', () => {
  const rules = coreRules();
  const core = rules.library;
  const coreRef = (type: Parameters<typeof refIn>[1], slug: string) => refIn(rules, type, slug);
  const classKey = (slug: string) => coreRef('class', slug).entryId;
  const caster = (...classes: (readonly [string, number])[]): Character => {
    let at = 0;
    return {
      ...newCharacter({ id: 'c', campaignId: 'k', name: testName('Caster'), now: 1 }),
      build: {
        ...newBuild({ str: 10, dex: 14, con: 14, int: 10, wis: 16, cha: 16 }),
        race: { race: coreRef('race', 'human'), subrace: null, label: null },
        classes: classes.map(([slug, count]) => ({
          class: coreRef('class', slug),
          subclass: null,
          levels: Array.from({ length: count }, (): BuildLevel => {
            at += 1;
            return { characterLevel: at, hitPoints: at === 1 ? { kind: 'max' } : { kind: 'average' }, improvement: null };
          }),
          spellsKnown: [],
        })),
      },
    };
  };
  const listCopy = (slug: string, patch: Partial<Spell> = {}): Spell => {
    const entry = core.bySlug('spell', slug);
    if (entry === undefined) {
      throw new Error(`No spell ${slug}.`);
    }
    return { ...spellFromEntry(entry, listSpellId(slug)), ...patch };
  };
  const spellsOf = (character: Character) => {
    if (character.build === null) {
      throw new Error('The caster is filled in from the rules.');
    }
    const sheet = derive({ ...character, build: character.build }, core, []);
    return sheetRulesProps({ library: core, entries: [], sheet, context: { library: core, items: [] }, missing: [], storedNames: NO_STORED_NAMES }, character, i18n.t, edits)
      .spells;
  };
  // A cleric 1 with Wisdom 16 prepares 4.
  const fourPrepared = ['bless', 'command', 'guiding-bolt', 'healing-word'].map((slug) => listCopy(slug));
  const clericOver = () => [{ key: classKey('cleric'), name: 'Cleric', have: 5, max: 4 }];

  it('narrows Add spell to no list for a pure cleric and to the bard list for a bard / cleric', () => {
    expect(spellsOf(caster(['cleric', 1])).listNarrow).toBeNull();
    expect(spellsOf(caster(['bard', 1], ['cleric', 1])).listNarrow?.classes).toEqual(['bard']);
    expect(spellsOf(caster(['cleric', 1])).preparesFromList).toBe(true);
    expect(spellsOf(caster(['bard', 1])).preparesFromList).toBe(false);
  });

  it('lists the classes over their maximum now', () => {
    const cleric = caster(['cleric', 1]);
    expect(spellsOf({ ...cleric, spells: fourPrepared }).over).toEqual([]);
    expect(spellsOf({ ...cleric, spells: [...fourPrepared, listCopy('sanctuary')] }).over).toEqual(clericOver());
  });

  it('tells which classes a tick on a list row or on a stored row leaves over, and none when it fits', () => {
    const cleric = { ...caster(['cleric', 1]), spells: fourPrepared };
    const sanctuary = listCopy('sanctuary', { prepared: false });
    expect(spellsOf(cleric).overAfter({ field: 'prepareListSpell', spell: sanctuary })).toEqual(clericOver());
    const noted = { ...cleric, spells: [...fourPrepared, { ...sanctuary, id: 'row-sanctuary', notes: 'Mine' }] };
    expect(spellsOf(noted).overAfter({ field: 'spellPrepared', spellId: 'row-sanctuary', value: true })).toEqual(clericOver());
    const three = { ...cleric, spells: fourPrepared.slice(0, 3) };
    expect(spellsOf(three).overAfter({ field: 'prepareListSpell', spell: sanctuary })).toEqual([]);
  });

  it("gives Cast and the row the line's source only when there is a line, and each library row its entry", () => {
    const cleric = { ...caster(['cleric', 1]), spells: fourPrepared };
    const sheet = derive({ ...cleric, build: buildOf(cleric) }, core, []);
    const spells = sheetRulesProps({ library: core, entries: [], sheet, context: { library: core, items: [] }, missing: [], storedNames: NO_STORED_NAMES }, cleric, i18n.t, edits).spells;
    const bolt = listCopy('guiding-bolt');
    expect(spells.castLineOf(bolt)).toMatchObject({ context: { attack: 5, baseLevel: 1, higherSlots: true } });
    expect(spells.castLineOf(listCopy('inflict-wounds', { prepared: false }))).toMatchObject({ data: { name: 'Inflict Wounds' } });
    expect(spells.castLineOf(listCopy('sacred-flame'))).toBeNull();
    expect(spells.castLineOf(listCopy('bless'))).toBeNull();
    expect(spells.entryOf(bolt)).toMatchObject({ name: 'Guiding Bolt', level: 1 });
    expect(spells.entryOf(listCopy('bless'))).toMatchObject({ name: 'Bless' });
    expect(spells.entryOf({ ...bolt, libraryRef: null })).toBeNull();
  });

  it('reads each row line and its details once per sheet', () => {
    const cleric = { ...caster(['cleric', 1]), spells: fourPrepared };
    const propsOf = (of: ReturnType<typeof derive>) =>
      sheetRulesProps({ library: core, entries: [], sheet: of, context: { library: core, items: [] }, missing: [], storedNames: NO_STORED_NAMES }, cleric, i18n.t, edits).spells;
    const sheet = derive({ ...cleric, build: buildOf(cleric) }, core, []);
    const bolt = listCopy('guiding-bolt');
    const details = propsOf(sheet).detailsOf(bolt);
    expect(details).toMatchObject({ items: [{ kind: 'check', check: { kind: 'attack', toHit: 5 } }, { kind: 'damage', dice: '4d6', modifier: 0 }] });
    expect(propsOf(sheet).detailsOf(bolt)).toBe(details);
    expect(propsOf(sheet).castLineOf(bolt)).toBe(propsOf(sheet).castLineOf(bolt));
    const again = propsOf(derive({ ...cleric, build: buildOf(cleric) }, core, []));
    expect(again.detailsOf(bolt)).not.toBe(details);
    expect(again.detailsOf(bolt)).toEqual(details);
    expect(propsOf(sheet).detailsOf(listCopy('bless'))).toMatchObject({ cast: 'action', items: [] });
    expect(propsOf(sheet).detailsOf({ ...bolt, id: 'by-hand', libraryRef: null })).toBeNull();
  });

  it('tells when a spell set would leave a class over, list ids included', () => {
    const set = { id: 'morning', name: 'Morning', spellIds: [...fourPrepared.map((spell) => spell.id), listSpellId('sanctuary')] };
    const cleric = { ...caster(['cleric', 1]), spellSets: [set] };
    expect(spellsOf(cleric).overAfter({ field: 'prepareSet', setId: 'morning' })).toEqual(clericOver());
    const smaller = { ...cleric, spellSets: [{ ...set, spellIds: set.spellIds.slice(1) }] };
    expect(spellsOf(smaller).overAfter({ field: 'prepareSet', setId: 'morning' })).toEqual([]);
  });

  it('tells which classes a set leaves over, also a class over already that the set does not raise', () => {
    const fivePrepared = [...fourPrepared, listCopy('sanctuary')];
    const set = { id: 'morning', name: 'Morning', spellIds: fivePrepared.map((spell) => spell.id) };
    const over = { ...caster(['cleric', 1]), spells: fivePrepared, spellSets: [set] };
    expect(spellsOf(over).overAfter({ field: 'prepareSet', setId: 'morning' })).toEqual(clericOver());
  });

  it('tells which classes a save from the spell dialog leaves over', () => {
    const cleric = { ...caster(['cleric', 1]), spells: fourPrepared };
    expect(spellsOf(cleric).overAfter({ field: 'spells', value: [...fourPrepared, listCopy('sanctuary')] })).toEqual(clericOver());
    expect(spellsOf(cleric).overAfter({ field: 'spells', value: [...fourPrepared, listCopy('sanctuary', { prepared: false })] })).toEqual([]);
  });

  it('tells when a dialog save moves a prepared spell into a full class, and not for a notes-only save', () => {
    // Healing Word is on the druid list too, so these four fill only the cleric.
    const clericOnly = ['bless', 'command', 'guiding-bolt', 'sanctuary'].map((slug) => listCopy(slug));
    const cureWounds = listCopy('cure-wounds', { prepared: true });
    const both = { ...caster(['cleric', 1], ['druid', 1]), spells: [...clericOnly, cureWounds] };
    const saved = (patch: Partial<Spell>) => ({ field: 'spells' as const, value: [...clericOnly, { ...cureWounds, ...patch }] });
    expect(spellsOf(both).over).toEqual([]);
    expect(spellsOf(both).overAfter(saved({ countsFor: classKey('cleric') }))).toEqual(clericOver());
    expect(spellsOf(both).overAfter(saved({ notes: 'Mine' }))).toEqual([]);
    const over = { ...caster(['cleric', 1]), spells: [...fourPrepared, listCopy('sanctuary')] };
    expect(spellsOf(over).overAfter({ field: 'spells', value: [...fourPrepared, listCopy('sanctuary', { notes: 'Mine' })] })).toEqual([]);
  });

  const buildOf = (character: Character) => {
    if (character.build === null) {
      throw new Error('The caster is filled in from the rules.');
    }
    return character.build;
  };
  const copy = (character: Character, slug: string): OverChange => ({ field: 'build', value: withBookSpell(buildOf(character), classKey('wizard'), slug) });
  // A wizard with Intelligence 10 prepares as many spells as its level, here all from its book.
  const fullWizard = (clericLevel: number, wizardLevel: number, book: readonly string[]) => {
    const start = caster(['cleric', clericLevel], ['wizard', wizardLevel]);
    const filled = materialize({ ...start, build: book.reduce((build, slug) => withBookSpell(build, classKey('wizard'), slug), buildOf(start)) }, core, []);
    return { ...filled, spells: filled.spells.map((spell) => (spell.level > 0 ? { ...spell, prepared: true } : spell)) };
  };

  it('keeps a prepared list spell copied into a spellbook counted for the cleric, so no class goes over', () => {
    // Detect Magic is on the cleric and the wizard list.
    const shielded = fullWizard(1, 1, ['shield']);
    const listed = { ...shielded, spells: [...shielded.spells, listCopy('detect-magic')] };
    expect(spellsOf(listed).over).toEqual([]);
    expect(spellsOf(listed).overAfter(copy(listed, 'detect-magic'))).toEqual([]);
    const after = applyChange(listed, copy(listed, 'detect-magic'), { library: core, items: [] });
    const counts = (character: Character) => derive({ ...character, build: buildOf(character) }, core, []).spellcasting.map((line) => line.prepared);
    expect(counts(after)).toEqual(counts(listed));
    const noted = { ...shielded, spells: [...shielded.spells, listCopy('detect-magic', { prepared: false, notes: 'Mine' })] };
    expect(spellsOf(noted).overAfter(copy(noted, 'detect-magic'))).toEqual([]);
  });

  it('tells when copying into a spellbook a prepared list spell no class counted leaves the wizard over', () => {
    // A cleric 1 can't prepare Hold Person, 2nd level, so a prepared copy kept from before counts for no class.
    const full = fullWizard(1, 3, ['shield', 'magic-missile', 'sleep']);
    const kept = { ...full, spells: [...full.spells, listCopy('hold-person')] };
    expect(spellsOf(kept).over).toEqual([]);
    expect(spellsOf(kept).overAfter(copy(kept, 'hold-person'))).toEqual([{ key: classKey('wizard'), name: 'Wizard', have: 4, max: 3 }]);
  });

  it('prepares a set that names a list spell on the spellbook row holding it now, counted for the class as before', () => {
    // Detect Magic is on the cleric and the wizard list. The set names five cleric spells, one more than a cleric 1 prepares.
    const set = { id: 'morning', name: 'Morning', spellIds: [...fourPrepared.map((spell) => spell.id), listSpellId('detect-magic')] };
    const shielded = fullWizard(1, 1, ['shield']);
    const listed = { ...shielded, spells: [...shielded.spells, ...fourPrepared.slice(0, 3), listCopy('detect-magic')], spellSets: [set] };
    const inBook = applyChange(listed, copy(listed, 'detect-magic'), { library: core, items: [] });
    const bookRow = inBook.spells.find((spell) => spell.name === 'Detect Magic');
    expect(bookRow).toMatchObject({ prepared: true, countsFor: classKey('cleric') });
    expect(bookRow?.source).not.toBeNull();
    expect(spellsOf(inBook).overAfter({ field: 'prepareSet', setId: 'morning' })).toEqual(clericOver());
    const prepared = applyChange(inBook, { field: 'prepareSet', setId: 'morning' }, { library: core, items: [] });
    expect(prepared.spells.filter((spell) => spell.name === 'Detect Magic').map(({ id, prepared: on, countsFor }) => [id === bookRow?.id, on, countsFor])).toEqual([
      [true, true, classKey('cleric')],
    ]);
    expect(prepared.spellSets).toEqual([set]);
  });

  it('names only the classes a tick raises, not a class over already', () => {
    const clericOnly = ['bless', 'command', 'guiding-bolt', 'sanctuary', 'shield-of-faith'].map((slug) => listCopy(slug));
    const both = { ...caster(['cleric', 1], ['druid', 1]), spells: clericOnly };
    expect(spellsOf(both).over).toEqual(clericOver());
    expect(spellsOf(both).overAfter({ field: 'prepareListSpell', spell: listCopy('entangle', { prepared: false }) })).toEqual([]);
  });

  it('names the list of a list spell, and the class of a row only in a multiclass', () => {
    const cleric = spellsOf(caster(['cleric', 1]));
    const bless = { spell: listCopy('bless', { prepared: false }), virtual: true, classes: [classKey('cleric')] };
    expect(cleric.listFrom(bless)).toBe('Cleric list');
    expect(cleric.rowFrom(bless)).toBeNull();
    expect(cleric.multiclass).toBe(false);
    expect(cleric.listFrom({ ...bless, spell: { ...bless.spell, id: 'row-bless' }, virtual: false })).toBeNull();

    const both = [classKey('cleric'), classKey('druid')];
    const cureWounds = listCopy('cure-wounds');
    const multiclass = caster(['cleric', 1], ['druid', 1]);
    const shared = spellsOf({ ...multiclass, spells: [cureWounds] });
    expect(shared.multiclass).toBe(true);
    expect(shared.rowFrom({ spell: { ...cureWounds, prepared: false }, virtual: true, classes: both })).toBe('Cleric · Druid');
    expect(shared.rowFrom({ spell: cureWounds, virtual: false, classes: both })).toBe('Cleric');
    const forDruid = spellsOf({ ...multiclass, spells: [{ ...cureWounds, countsFor: classKey('druid') }] });
    expect(forDruid.rowFrom({ spell: cureWounds, virtual: false, classes: both })).toBe('Druid');
  });

  it('names the list classes of a stored unprepared list row in a multiclass, as print does', () => {
    const noted = listCopy('cure-wounds', { prepared: false, notes: 'Mine' });
    const both = [classKey('cleric'), classKey('druid')];
    const shared = spellsOf({ ...caster(['cleric', 1], ['druid', 1]), spells: [noted] });
    expect(shared.rowFrom({ spell: noted, virtual: false, classes: both })).toBe('Cleric · Druid');
    const single = spellsOf({ ...caster(['cleric', 1]), spells: [noted] });
    expect(single.rowFrom({ spell: noted, virtual: false, classes: [classKey('cleric')] })).toBeNull();
  });

  it("names the class a spellbook spell counts for when the player moved it, else the book's class, and the dialog its source", () => {
    const book = fullWizard(1, 3, ['detect-magic', 'shield']);
    const detectMagic = book.spells.find((spell) => spell.name === 'Detect Magic');
    if (detectMagic === undefined) {
      throw new Error('No Detect Magic in the book.');
    }
    const row = (spell: Spell) => ({ spell, virtual: false, classes: [classKey('cleric')] });
    const bookWith = (spell: Spell) => ({ ...book, spells: book.spells.map((held) => (held.id === spell.id ? spell : held)) });
    expect(spellsOf(book).rowFrom(row(detectMagic))).toBe('Wizard');
    const moved = { ...detectMagic, countsFor: classKey('cleric') };
    expect(spellsOf(bookWith(moved)).rowFrom(row(moved))).toBe('Cleric');
    expect(spellsOf(bookWith(moved)).fromOf(moved)).toBe('Wizard');
    const unprepared = { ...detectMagic, prepared: false };
    expect(spellsOf(bookWith(unprepared)).rowFrom(row(unprepared))).toBe('Wizard');
  });

  it('offers Counts for on a spell on two preparing lists, the class the rules pick first', () => {
    const multiclass = caster(['cleric', 1], ['druid', 1]);
    const cureWounds = listCopy('cure-wounds');
    const clericFirst = [
      { value: null, name: 'Cleric' },
      { value: classKey('druid'), name: 'Druid' },
    ];
    expect(spellsOf({ ...multiclass, spells: [cureWounds] }).countsFor(cureWounds)).toEqual(clericFirst);
    expect(spellsOf(multiclass).countsFor({ ...cureWounds, prepared: false })).toEqual(clericFirst);
    expect(spellsOf({ ...multiclass, spells: fourPrepared }).countsFor({ ...cureWounds, countsFor: classKey('cleric') })).toEqual([
      { value: null, name: 'Druid' },
      { value: classKey('cleric'), name: 'Cleric' },
    ]);
    expect(spellsOf(multiclass).countsFor(listCopy('bless'))).toBeNull();
    expect(spellsOf(caster(['cleric', 1])).countsFor(cureWounds)).toBeNull();
  });

  it('offers Counts for on a hand-made spell every class that prepares its level', () => {
    const own = (level: number): Spell => ({ ...listCopy('cure-wounds'), id: 'own', name: 'Own spell', level, libraryRef: null });
    expect(spellsOf(caster(['cleric', 1], ['druid', 1])).countsFor(own(1))).toEqual([
      { value: null, name: 'Cleric' },
      { value: classKey('druid'), name: 'Druid' },
    ]);
    expect(spellsOf(caster(['cleric', 3], ['druid', 1])).countsFor(own(2))).toBeNull();
    expect(spellsOf(caster(['cleric', 3], ['wizard', 3])).countsFor(own(1))).toBeNull();
    expect(spellsOf(caster(['cleric', 1])).countsFor(own(1))).toBeNull();
  });

  it('offers Counts for only the classes that can prepare the spell, never a wizard outside its book', () => {
    const clericWizard = caster(['cleric', 3], ['wizard', 3]);
    expect(spellsOf(clericWizard).countsFor(listCopy('detect-magic'))).toBeNull();
    expect(spellsOf(clericWizard).countsFor({ ...listCopy('detect-magic'), id: 'row-detect-magic' })).toBeNull();

    const clericDruid = caster(['cleric', 5], ['druid', 2]);
    expect(spellsOf(clericDruid).countsFor(listCopy('dispel-magic', { countsFor: classKey('druid') }))).toBeNull();
    expect(spellsOf(clericDruid).countsFor(listCopy('cure-wounds'))).toEqual([
      { value: null, name: 'Cleric' },
      { value: classKey('druid'), name: 'Druid' },
    ]);
  });

  it('offers Counts for on a spellbook spell a whole-list class can prepare, the wizard first, and moves it when picked', () => {
    const book = fullWizard(1, 3, ['detect-magic', 'shield', 'magic-missile']);
    const rowOf = (name: string) => {
      const row = book.spells.find((spell) => spell.name === name);
      if (row === undefined) {
        throw new Error(`No ${name} in the book.`);
      }
      return row;
    };
    const detectMagic = rowOf('Detect Magic');
    const wizardFirst = [
      { value: null, name: 'Wizard' },
      { value: classKey('cleric'), name: 'Cleric' },
    ];
    expect(spellsOf(book).countsFor(detectMagic)).toEqual(wizardFirst);
    expect(spellsOf(book).countsFor({ ...detectMagic, countsFor: classKey('cleric') })).toEqual(wizardFirst);
    expect(spellsOf(book).countsFor(rowOf('Shield'))).toBeNull();
    expect(spellsOf(book).countsFor({ ...detectMagic, id: 'feat#spell:detect-magic', source: 'feat#spell' })).toBeNull();

    const clericFull = { ...book, spells: [...book.spells, ...fourPrepared] };
    const forCleric = clericFull.spells.map((spell) => (spell.id === detectMagic.id ? { ...spell, countsFor: classKey('cleric') } : spell));
    expect(spellsOf(clericFull).over).toEqual([]);
    expect(spellsOf(clericFull).overAfter({ field: 'spells', value: forCleric })).toEqual(clericOver());
  });

  it('keeps a list spell a feature then adds to the book counted for the cleric, and offers Counts for with the wizard first', () => {
    // Wick Lore adds Remove Curse to a Lantern wizard 6's book; a cleric 5 prepares it from its list.
    const start = caster(['cleric', 5], ['wizard', 6]);
    const classes = buildOf(start).classes.map((held) => (held.class.entryId === classKey('wizard') ? { ...held, subclass: coreRef('subclass', 'lantern') } : held));
    const lanternWizard = { ...start, build: { ...buildOf(start), classes }, spells: [listCopy('remove-curse')] };
    const counts = (character: Character) => derive({ ...character, build: buildOf(character) }, core, []).spellcasting.map((line) => line.prepared);
    const copied = materialize(lanternWizard, core, []);
    const row = copied.spells.find((spell) => spell.name === 'Remove Curse');
    if (row === undefined) {
      throw new Error('No Remove Curse in the book.');
    }
    expect(row).toMatchObject({ prepared: true, countsFor: classKey('cleric') });
    expect([row.source === null, row.id === listSpellId('remove-curse')]).toEqual([false, false]);
    expect(counts(copied)).toEqual(counts(lanternWizard));
    expect(spellsOf(copied).rowFrom({ spell: row, virtual: false, classes: [classKey('cleric')] })).toBe('Cleric');
    expect(spellsOf(copied).countsFor(row)).toEqual([
      { value: null, name: 'Wizard' },
      { value: classKey('cleric'), name: 'Cleric' },
    ]);
    expect(materialize(copied, core, [])).toEqual(copied);
  });
});

describe('sheetRulesProps in a form', () => {
  const bear = testCreature('x', 'cave-bear', {
    name: 'Cave Bear',
    size: 'large',
    armorClass: { value: 12, note: 'natural armor' },
    speed: { walk: 40, climb: 30 },
    scores: { str: 16, dex: 12, con: 14, int: 2, wis: 13, cha: 7 },
    saves: [{ ability: 'con', bonus: 9 }],
    skills: [{ skill: 'athletics', bonus: 9 }],
  });
  const rules = { library, entries: [], sheet, context: { library, items }, missing: [], storedNames: NO_STORED_NAMES };
  const inForm = sheetRulesProps(rules, character, i18n.t, edits, applyForm(sheet, bear, character, []));

  it('names the creature under its scores and under the saves and skills its printed bonus won', () => {
    expect(inForm.abilities.parts.str).toBe('From Cave Bear');
    expect(inForm.abilities.parts.int).toBe(props.abilities.parts.int);
    expect(inForm.abilities.checks.str.bonus).toBe(3);
    expect(inForm.abilities.saves.con).toMatchObject({ bonus: 9, text: 'From Cave Bear' });
    expect(inForm.abilities.saves.wis).toEqual(props.abilities.saves.wis);
    expect(inForm.skills.skills.athletics).toMatchObject({ bonus: 9, text: 'From Cave Bear' });
    expect(inForm.skills.skills.religion).toEqual(props.skills.skills.religion);
  });

  it("totals the creature's saves and skills from its scores without naming it while content is missing", () => {
    const lacking = sheetRulesProps({ ...rules, missing: ['Cleric'] }, character, i18n.t, edits, applyForm(sheet, bear, character, []));
    const stored = proficiencyBonus(totalLevel(character.classes));
    expect(lacking.abilities.saves.con).toMatchObject({ bonus: savingThrowBonus(14, character.saveProficiencies.con, stored), text: null });
    expect(lacking.skills.skills.athletics).toMatchObject({ bonus: skillBonus(16, character.skills.athletics, stored), text: null });
    expect(lacking.abilities.parts.str).toBe('From Cave Bear');
  });

  it("shows the creature's AC, speed and size, and the character's own hit points", () => {
    expect(inForm.combat.formNumbers).toEqual({ armorClass: 12, speed: 40 });
    expect(props.combat.formNumbers).toBeNull();
    expect(inForm.combat.armorWarnings).toEqual([]);
    expect(inForm.combat.speeds).toEqual(['Climbing speed 30 ft · From Cave Bear']);
    expect(inForm.combat.values.maxHitPoints).toEqual(props.combat.values.maxHitPoints);
    expect(inForm.basics.size).toBe('Large');
  });
});
