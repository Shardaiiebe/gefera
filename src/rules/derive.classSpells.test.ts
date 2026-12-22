import { describe, expect, it } from 'vitest';
import { choiceKind, choiceStatusText, choiceText, spellcastingCountsText } from '@/characters/automationText';
import { spellPicksOf, withChoicePicks } from '@/creation/draftBuild';
import { newBuild, newCharacter, type BuildLevel } from '@/domain/character';
import { slugOf } from '@/domain/library';
import { applyChange } from '@/domain/applyChange';
import { spellFromEntry } from '@/domain/libraryCopy';
import { listSpellId } from '@/domain/listSpells';
import type { Spell } from '@/domain/play';
import { i18n } from '@/i18n/i18n';
import { levelUpPlan, newLevelUpDraft, withLevelClass } from '@/levelup/levelUpPlan';
import { levelUpSummary } from '@/levelup/levelUpSummary';
import { coreRules, refIn } from '@/levelup/testRules';
import { derive, type AutomatedCharacter, type OpenChoice, type Sheet } from './derive';
import { materialize } from './materialize';
import { testName } from './testLibrary';

const t = i18n.t;
const rules = coreRules();
const ref = (type: Parameters<typeof refIn>[1], slug: string) => refIn(rules, type, slug);
const levels = (n: number): BuildLevel[] =>
  Array.from({ length: n }, (_, i) => ({ characterLevel: i + 1, hitPoints: i === 0 ? { kind: 'max' } : { kind: 'average' }, improvement: null }));

function caster(className: string, subclass: string | null, level: number, spellsKnown: string[]): AutomatedCharacter {
  return {
    ...newCharacter({ id: 'c', campaignId: 'k', name: testName('Caster'), now: 1 }),
    build: {
      ...newBuild({ str: 10, dex: 14, con: 14, int: 16, wis: 16, cha: 16 }),
      race: { race: ref('race', 'human'), subrace: null, label: null },
      classes: [{ class: ref('class', className), subclass: subclass === null ? null : ref('subclass', subclass), levels: levels(level), spellsKnown }],
    },
  };
}

const sheetOf = (character: AutomatedCharacter) => derive(character, rules.library, []);
const classSpells = (sheet: Sheet) => sheet.choices.filter((choice) => choice.classSpells !== null);
const picked = (character: AutomatedCharacter, choice: OpenChoice, picks: readonly string[]): AutomatedCharacter => ({
  ...character,
  build: withChoicePicks(character.build, choice, picks),
});
const THREE_CANTRIPS = ['guidance', 'sacred-flame', 'thaumaturgy'];

describe('a class cantrip or known spell still to pick', () => {
  it('is an open choice for a cleric 4 with three cantrips, on the Cleric card, cleared by a pick', () => {
    const cleric = caster('cleric', 'life', 4, THREE_CANTRIPS);
    const sheet = sheetOf(cleric);
    const clericId = ref('class', 'cleric').entryId;
    const [choice, ...others] = classSpells(sheet);
    expect(others).toEqual([]);
    expect(choice).toMatchObject({
      key: `${clericId}#knownCantrips`,
      classId: clericId,
      spec: { type: 'spell', from: { list: 'cleric', minLevel: 0, maxLevel: 0 } },
      count: 4,
      picked: THREE_CANTRIPS,
      classSpells: 'cantrips',
    });
    if (choice === undefined) {
      throw new Error('no cantrip choice');
    }
    expect(sheet.allChoices.map((each) => each.key)).not.toContain(choice.key);
    expect(sheet.features.find((feature) => feature.id === clericId)?.choices.map((each) => each.key)).toContain(choice.key);
    expect(choiceStatusText(choice, t)).toBe('1 choice open');
    expect(choiceText(choice, rules.library, t)).toBe('Cantrips: Guidance, Sacred Flame, Thaumaturgy');
    expect(t('levelUp.pick.label', { kind: choiceKind(choice, t), name: choice.source.name })).toBe('Pick Cantrips for Cleric');

    const after = sheetOf(picked(cleric, choice, [...choice.picked, 'light']));
    expect(classSpells(after)).toEqual([]);
    expect(after.spellcasting[0]?.cantripsKnown).toEqual({ have: 4, max: 4 });
    expect(after.features.find((feature) => feature.id === clericId)?.choices.map((each) => each.key)).not.toContain(choice.key);
  });

  it('keeps the class spells a pick leaves alone', () => {
    const sorcerer = caster('sorcerer', null, 3, ['fire-bolt', 'light', 'mage-hand', 'prestidigitation', 'shield', 'magic-missile']);
    const [choice] = classSpells(sheetOf(sorcerer));
    if (choice === undefined) {
      throw new Error('no spell choice');
    }
    expect(picked(sorcerer, choice, ['magic-missile', 'scorching-ray']).build.classes[0]?.spellsKnown).toEqual([
      'fire-bolt',
      'light',
      'mage-hand',
      'prestidigitation',
      'magic-missile',
      'scorching-ray',
    ]);
  });

  it('offers a sorcerer missing a known spell the levels it can learn', () => {
    const sorcerer = caster('sorcerer', null, 3, ['fire-bolt', 'light', 'mage-hand', 'prestidigitation', 'shield', 'magic-missile', 'sleep']);
    const sheet = sheetOf(sorcerer);
    const [choice, ...others] = classSpells(sheet);
    expect(others).toEqual([]);
    expect(choice).toMatchObject({
      key: `${ref('class', 'sorcerer').entryId}#knownSpells`,
      spec: { type: 'spell', from: { list: 'sorcerer', minLevel: 1, maxLevel: 2 } },
      count: 4,
      picked: ['shield', 'magic-missile', 'sleep'],
      classSpells: 'spells',
    });
    if (choice === undefined) {
      throw new Error('no spell choice');
    }
    expect(choiceText(choice, rules.library, t)).toBe('Spells: Shield, Magic Missile, Sleep');
    expect(classSpells(sheetOf(picked(sorcerer, choice, [...choice.picked, 'scorching-ray'])))).toEqual([]);
  });

  it('offers a Runeguard its wizard cantrips and spells', () => {
    const knight = caster('fighter', 'runeguard', 3, []);
    expect(classSpells(sheetOf(knight)).map(({ spec, count, classSpells: kind }) => ({ spec, count, kind }))).toEqual([
      { spec: { type: 'spell', from: { list: 'wizard', minLevel: 0, maxLevel: 0 }, prepared: 'known', ability: 'spellcasting' }, count: 1, kind: 'cantrips' },
      { spec: { type: 'spell', from: { list: 'wizard', minLevel: 1, maxLevel: 1 }, prepared: 'known', ability: 'spellcasting' }, count: 4, kind: 'spells' },
    ]);
  });

  it("leaves a wizard's book to its own free spells", () => {
    const wizard = caster('wizard', 'evocation', 3, ['fire-bolt', 'light', 'mage-hand', 'shield', 'magic-missile']);
    const sheet = sheetOf(wizard);
    expect(classSpells(sheet)).toEqual([]);
    const [line] = sheet.spellcasting;
    expect(line?.book).toEqual({ have: 2, free: 10, granted: 0, maxLevel: 2 });
    expect(line === undefined ? null : spellcastingCountsText(line, t)).toBe(
      'Wizard · Spellbook 2 · 8 free spells to add · 0 of 6 prepared · 3 of 3 cantrips',
    );
    const short = sheetOf(caster('wizard', 'evocation', 3, ['fire-bolt', 'shield', 'magic-missile']));
    expect(classSpells(short).map((choice) => choice.classSpells)).toEqual(['cantrips']);
  });

  it("raises nothing for a cleric's prepared spells", () => {
    const cleric = caster('cleric', 'life', 4, [...THREE_CANTRIPS, 'light']);
    const bless = rules.library.bySlug('spell', 'bless');
    if (bless === undefined) {
      throw new Error('no bless');
    }
    const sheet = sheetOf({ ...cleric, spells: [spellFromEntry(bless, 's1')] });
    expect(sheet.spellcasting[0]?.prepared).toEqual({ have: 1, max: 7 });
    expect(classSpells(sheet)).toEqual([]);
  });

  it('gives each class of a sorcerer 3 / warlock 2 its own picks, and a pick changes only its class', () => {
    const sorcererId = ref('class', 'sorcerer').entryId;
    const warlockId = ref('class', 'warlock').entryId;
    const sorcerer = caster('sorcerer', 'draconic', 3, ['fire-bolt', 'light', 'mage-hand', 'shield']);
    const multiclass: AutomatedCharacter = {
      ...sorcerer,
      build: {
        ...sorcerer.build,
        classes: [
          ...sorcerer.build.classes,
          { class: ref('class', 'warlock'), subclass: null, levels: levels(5).slice(3), spellsKnown: ['eldritch-blast', 'charm-person'] },
        ],
      },
    };
    const sheet = sheetOf(multiclass);
    expect(classSpells(sheet)).toMatchObject([
      { key: `${sorcererId}#knownCantrips`, classId: sorcererId, spec: { from: { list: 'sorcerer', minLevel: 0, maxLevel: 0 } }, count: 4, picked: ['fire-bolt', 'light', 'mage-hand'] },
      { key: `${sorcererId}#knownSpells`, classId: sorcererId, spec: { from: { list: 'sorcerer', minLevel: 1, maxLevel: 2 } }, count: 4, picked: ['shield'] },
      { key: `${warlockId}#knownCantrips`, classId: warlockId, spec: { from: { list: 'warlock', minLevel: 0, maxLevel: 0 } }, count: 2, picked: ['eldritch-blast'] },
      { key: `${warlockId}#knownSpells`, classId: warlockId, spec: { from: { list: 'warlock', minLevel: 1, maxLevel: 1 } }, count: 3, picked: ['charm-person'] },
    ]);
    const cardKeys = (classId: string) =>
      sheet.features.find((feature) => feature.id === classId)?.choices.flatMap((choice) => (choice.classSpells === null ? [] : [choice.key]));
    expect(cardKeys(sorcererId)).toEqual([`${sorcererId}#knownCantrips`, `${sorcererId}#knownSpells`]);
    expect(cardKeys(warlockId)).toEqual([`${warlockId}#knownCantrips`, `${warlockId}#knownSpells`]);

    const warlockCantrips = classSpells(sheet).find((choice) => choice.key === `${warlockId}#knownCantrips`);
    if (warlockCantrips === undefined) {
      throw new Error('no warlock cantrip choice');
    }
    expect(picked(multiclass, warlockCantrips, [...warlockCantrips.picked, 'minor-illusion']).build.classes.map((cls) => cls.spellsKnown)).toEqual([
      ['fire-bolt', 'light', 'mage-hand', 'shield'],
      ['charm-person', 'eldritch-blast', 'minor-illusion'],
    ]);
  });

  it('offers a warlock 11 known spells up to its 5th level pact slots, and not its Mystic Arcanum', () => {
    const arcanum = `${ref('feature', 'mystic-arcanum-6th-level').entryId}#arcanum`;
    const fiend = caster('warlock', 'fiend', 11, ['eldritch-blast', 'charm-person']);
    const warlock: AutomatedCharacter = { ...fiend, build: { ...fiend.build, picks: { [arcanum]: ['circle-of-death'] } } };
    const sheet = sheetOf(warlock);
    expect(classSpells(sheet).find((choice) => choice.classSpells === 'spells')).toMatchObject({
      spec: { from: { list: 'warlock', minLevel: 1, maxLevel: 5 } },
      count: 11,
      picked: ['charm-person'],
    });
    expect(sheet.allChoices.find((choice) => choice.key === arcanum)?.picked).toEqual(['circle-of-death']);
  });

  it('raises nothing while content is missing', () => {
    const sheet = sheetOf(caster('cleric', 'life', 4, ['guidance', 'sacred-flame', 'missing-cantrip']));
    expect(sheet.spellcasting[0]?.cantripsKnown).toEqual({ have: 2, max: 4 });
    expect(classSpells(sheet)).toEqual([]);
  });

  it("leaves creation's spell count as it was", () => {
    const sheet = sheetOf(caster('cleric', 'life', 1, ['guidance']));
    expect(classSpells(sheet).map((choice) => choice.count - choice.picked.length)).toEqual([2]);
    expect(spellPicksOf(sheet)).toEqual({ open: 2, over: 0, picked: 1 });
  });
});

describe('the level-up after a skipped pick', () => {
  it('keeps the pick open through a level with no new cantrip', () => {
    const cleric = caster('cleric', 'life', 4, THREE_CANTRIPS);
    const plan = levelUpPlan({ character: cleric, before: sheetOf(cleric), draft: newLevelUpDraft(cleric.build), rules, items: [] });
    expect(plan.steps.some((step) => step.kind === 'spells' && step.spells.cantrips !== null)).toBe(false);
    expect(plan.steps.some((step) => step.kind === 'choice' && step.choice.classSpells !== null)).toBe(false);
    expect(classSpells(plan.after).map((choice) => choice.count - choice.picked.length)).toEqual([1]);
  });

  it('offers the skipped cantrip with the new one and closes both', () => {
    const cleric = caster('cleric', 'life', 9, THREE_CANTRIPS);
    const before = sheetOf(cleric);
    const draft = newLevelUpDraft(cleric.build);
    const plan = levelUpPlan({ character: cleric, before, draft, rules, items: [] });
    const spells = plan.steps.find((step) => step.kind === 'spells');
    expect(spells?.kind === 'spells' ? spells.spells.cantrips : null).toEqual({ have: 3, max: 5 });
    expect(plan.steps.filter((step) => step.kind === 'choice' || step.kind === 'swap')).toEqual([]);
    expect(classSpells(plan.after).map((choice) => choice.count - choice.picked.length)).toEqual([2]);

    const done = levelUpPlan({ character: cleric, before, draft: { ...draft, added: ['light', 'mending'] }, rules, items: [] });
    expect(done.levelUp?.spellsKnown.added).toEqual(['light', 'mending']);
    expect(classSpells(done.after)).toEqual([]);
  });

  it('lists no class card as a new feature when the new cantrip is skipped', () => {
    const clericId = ref('class', 'cleric').entryId;
    const life = caster('cleric', 'life', 3, THREE_CANTRIPS);
    const cleric: AutomatedCharacter = { ...life, build: { ...life.build, picks: { [`${clericId}#skills`]: ['history', 'insight'] } } };
    const before = sheetOf(cleric);
    const plan = levelUpPlan({ character: cleric, before, draft: newLevelUpDraft(cleric.build), rules, items: [] });
    expect(before.features.map((feature) => feature.id)).not.toContain(clericId);
    expect(plan.after.features.map((feature) => feature.id)).toContain(clericId);
    expect(levelUpSummary(plan, rules.library, i18n.t).rows.filter((row) => row.kind === 'features')).toEqual([
      { kind: 'features', names: ['Ability Score Improvement'] },
    ]);
  });

  it("lists a new caster class's features, not the class whose cantrips are left open", () => {
    const fighter = caster('fighter', null, 2, []);
    const draft = withLevelClass(newLevelUpDraft(fighter.build), true, ref('class', 'wizard'));
    const plan = levelUpPlan({ character: fighter, before: sheetOf(fighter), draft, rules, items: [] });
    expect(classSpells(plan.after).map((choice) => choice.key)).toEqual([`${ref('class', 'wizard').entryId}#knownCantrips`]);
    expect(levelUpSummary(plan, rules.library, i18n.t).rows.filter((row) => row.kind === 'features')).toEqual([
      { kind: 'features', names: ['Spellcasting: Wizard', 'Arcane Recovery'] },
    ]);
  });
});

describe('the spells a class prepares from its whole list', () => {
  const classId = (slug: string) => ref('class', slug).entryId;
  const multiclass = (...classes: (readonly [string, number, string[]?])[]): AutomatedCharacter => {
    let at = 0;
    const single = caster('cleric', null, 1, []);
    return {
      ...single,
      build: {
        ...single.build,
        classes: classes.map(([slug, count, spellsKnown = []]) => ({
          class: ref('class', slug),
          subclass: null,
          levels: Array.from({ length: count }, (): BuildLevel => {
            at += 1;
            return { characterLevel: at, hitPoints: at === 1 ? { kind: 'max' } : { kind: 'average' }, improvement: null };
          }),
          spellsKnown,
        })),
      },
    };
  };
  const spellRow = (slug: string, id = `row-${slug}`) => {
    const entry = rules.library.bySlug('spell', slug);
    if (entry === undefined) {
      throw new Error(`No spell ${slug}.`);
    }
    return spellFromEntry(entry, id);
  };
  const listUpTo = (sheet: Sheet) => sheet.spellcasting.map((line) => [line.name, line.listUpTo]);
  const prepared = (sheet: Sheet) => sheet.spellcasting.map((line) => [line.name, line.prepared?.have ?? null]);

  it('prepares up to the highest level each class casts as if single-classed', () => {
    expect(listUpTo(sheetOf(caster('cleric', null, 5, [])))).toEqual([['Cleric', 3]]);
    expect(listUpTo(sheetOf(caster('paladin', null, 1, [])))).toEqual([]);
    expect(listUpTo(sheetOf(caster('paladin', null, 2, [])))).toEqual([['Paladin', 1]]);
    expect(listUpTo(sheetOf(caster('wizard', null, 5, [])))).toEqual([['Wizard', null]]);
    expect(listUpTo(sheetOf(caster('sorcerer', null, 5, [])))).toEqual([['Sorcerer', null]]);
    expect(listUpTo(sheetOf(multiclass(['cleric', 3], ['wizard', 3])))).toEqual([
      ['Cleric', 2],
      ['Wizard', null],
    ]);
  });

  it('lists every cleric spell of 1st to 3rd level once for a cleric 5, without cantrips or higher spells', () => {
    const { listSpells } = sheetOf(caster('cleric', null, 5, []));
    const expected = new Set(
      rules.library.entries.flatMap((entry) =>
        entry.type === 'spell' && entry.entry.classes.includes('cleric') && entry.entry.level >= 1 && entry.entry.level <= 3 ? [slugOf(entry)] : [],
      ),
    );
    expect(listSpells.map((spell) => spell.slug).sort()).toEqual([...expected].sort());
    expect(listSpells.every((spell) => spell.classes.length === 1 && spell.classes[0] === classId('cleric'))).toBe(true);
    expect(listSpells.find((spell) => spell.slug === 'spirit-guardians')).toMatchObject({ name: 'Spirit Guardians', level: 3, concentration: true });
    expect(listSpells.map((spell) => spell.slug)).not.toContain('banishment');
    expect(listSpells.map((spell) => spell.slug)).not.toContain('sacred-flame');
  });

  it('names both classes of a cleric 3 / druid 3 for a spell on both lists, each up to its own level', () => {
    const { listSpells } = sheetOf(multiclass(['cleric', 3], ['druid', 3]));
    const classesOf = (slug: string) => listSpells.find((spell) => spell.slug === slug)?.classes;
    expect(classesOf('cure-wounds')).toEqual([classId('cleric'), classId('druid')]);
    expect(classesOf('bless')).toEqual([classId('cleric')]);
    expect(classesOf('goodberry')).toEqual([classId('druid')]);
    expect(Math.max(...listSpells.map((spell) => spell.level))).toBe(2);
  });

  it('lists nothing for a wizard, a sorcerer or a paladin 1, and only the cleric spells of a cleric / wizard', () => {
    expect(sheetOf(caster('wizard', null, 5, [])).listSpells).toEqual([]);
    expect(sheetOf(caster('sorcerer', null, 5, [])).listSpells).toEqual([]);
    expect(sheetOf(caster('paladin', null, 1, [])).listSpells).toEqual([]);
    const { listSpells } = sheetOf(multiclass(['cleric', 3], ['wizard', 3]));
    expect(listSpells.length).toBeGreaterThan(0);
    expect(listSpells.every((spell) => spell.classes.join() === classId('cleric'))).toBe(true);
  });

  it('counts a prepared spell on two lists once, for the class with room or the class picked for it', () => {
    const character = multiclass(['cleric', 3], ['druid', 3]);
    expect(prepared(sheetOf({ ...character, spells: [spellRow('cure-wounds'), spellRow('bless')] }))).toEqual([
      ['Cleric', 1],
      ['Druid', 1],
    ]);
    const forCleric = { ...spellRow('cure-wounds'), countsFor: classId('cleric') };
    expect(prepared(sheetOf({ ...character, spells: [forCleric, spellRow('bless')] }))).toEqual([
      ['Cleric', 2],
      ['Druid', 0],
    ]);
    const notOnList = { ...spellRow('bless'), countsFor: classId('druid') };
    expect(prepared(sheetOf({ ...character, spells: [notOnList] }))).toEqual([
      ['Cleric', 1],
      ['Druid', 0],
    ]);
  });

  const dcs = (character: AutomatedCharacter, dc: Record<string, number>) => ({ ...character, overrides: { ...character.overrides, spellDc: dc } });
  const dcOf = (sheet: Sheet, name: string) => {
    return sheet.spellLines.find((line) => line.name === name)?.line?.save?.dc ?? null;
  };
  const bookRowOf = (character: AutomatedCharacter, name: string) => {
    const row = materialize(character, rules.library, []).spells.find((spell) => spell.name === name);
    if (row === undefined) {
      throw new Error(`No ${name} in the book.`);
    }
    return { ...row, prepared: true };
  };

  it('casts a spell with the numbers of the class it counts for, a wizard only for its book spell', () => {
    const character = dcs(multiclass(['druid', 3], ['wizard', 3, ['thunderwave']]), { [classId('druid')]: 20, [classId('wizard')]: 18 });
    const byHand = sheetOf({ ...character, spells: [{ ...spellRow('thunderwave'), countsFor: classId('wizard') }] });
    expect([dcOf(byHand, 'Thunderwave'), prepared(byHand)]).toEqual([20, [['Druid', 1], ['Wizard', 0]]]);
    const inBook = sheetOf({ ...character, spells: [bookRowOf(character, 'Thunderwave')] });
    expect([dcOf(inBook, 'Thunderwave'), prepared(inBook)]).toEqual([18, [['Druid', 0], ['Wizard', 1]]]);
  });

  it("counts a cleric / wizard's spell on both lists for the cleric with the cleric's numbers, unless it is in the book", () => {
    const character = multiclass(['cleric', 3], ['wizard', 3, ['detect-magic']]);
    const forWizard = { countsFor: classId('wizard') };
    const handRow = { ...spellRow('detect-magic'), ...forWizard };
    const listRow = { ...spellRow('detect-magic', 'list:detect-magic'), ...forWizard };
    for (const row of [handRow, listRow]) {
      const sheet = sheetOf({ ...character, spells: [row] });
      expect(prepared(sheet)).toEqual([
        ['Cleric', 1],
        ['Wizard', 0],
      ]);
      expect(sheet.preparedClasses.get(row.id)).toEqual([classId('cleric')]);
    }
    expect(prepared(sheetOf({ ...character, spells: [bookRowOf(character, 'Detect Magic')] }))).toEqual([
      ['Cleric', 0],
      ['Wizard', 1],
    ]);
    // Control Water, 4th level, is the lowest spell on both lists that the sheet casts with a save DC.
    const high = dcs(multiclass(['cleric', 7], ['wizard', 7]), { [classId('cleric')]: 20, [classId('wizard')]: 18 });
    const cast = sheetOf({ ...high, spells: [{ ...spellRow('control-water'), ...forWizard }] });
    expect([dcOf(cast, 'Control Water'), prepared(cast)]).toEqual([20, [['Cleric', 1], ['Wizard', 0]]]);
  });

  it('casts an unprepared hand row with the numbers of a class that could prepare it', () => {
    // Insect Plague, 5th level, is on the cleric and sorcerer lists. A sorcerer casts what it holds, a cleric only what
    // is prepared, so the sorcerer's numbers show and the cleric's hide the spell while it is unprepared.
    const dc = { [classId('cleric')]: 20, [classId('sorcerer')]: 18 };
    const row = spellRow('insect-plague');
    const dcWith = (character: AutomatedCharacter, prepared: boolean) =>
      dcOf(sheetOf({ ...dcs(character, dc), spells: [{ ...row, prepared }] }), 'Insect Plague');
    expect(dcWith(multiclass(['sorcerer', 9], ['cleric', 9]), true)).toBe(20);
    expect(dcWith(multiclass(['sorcerer', 9], ['cleric', 9]), false)).toBeNull();
    expect(dcWith(multiclass(['sorcerer', 9], ['cleric', 1]), false)).toBe(18);
    expect(dcWith(multiclass(['cleric', 1], ['sorcerer', 9]), false)).toBe(18);
    expect(dcWith(multiclass(['sorcerer', 9]), false)).toBe(18);
  });

  it("casts a hand row no class can prepare yet with the numbers of the class whose list has it, not the first class's", () => {
    // Flame Strike, 5th level, is only on the cleric list. A cleric 1 can't prepare it, and a warlock's list lacks it.
    const dc = { [classId('warlock')]: 18, [classId('cleric')]: 20 };
    const dcWith = (prepared: boolean) =>
      dcOf(sheetOf({ ...dcs(multiclass(['warlock', 5], ['cleric', 1]), dc), spells: [{ ...spellRow('flame-strike'), prepared }] }), 'Flame Strike');
    expect(dcWith(true)).toBe(20);
    expect(dcWith(false)).toBeNull();
  });

  it('counts a spell only for a class that prepares its level', () => {
    const character = multiclass(['cleric', 5], ['druid', 2]);
    const forDruid = { countsFor: classId('druid') };
    const dispel = sheetOf({ ...character, spells: [{ ...spellRow('dispel-magic'), ...forDruid }] });
    expect(prepared(dispel)).toEqual([
      ['Cleric', 1],
      ['Druid', 0],
    ]);
    expect(dispel.preparedClasses.get('row-dispel-magic')).toEqual([classId('cleric')]);
    const cure = sheetOf({ ...character, spells: [{ ...spellRow('cure-wounds'), ...forDruid }] });
    expect(prepared(cure)).toEqual([
      ['Cleric', 0],
      ['Druid', 1],
    ]);
    expect(cure.preparedClasses.get('row-cure-wounds')).toEqual([classId('cleric'), classId('druid')]);
  });

  it("counts a wizard's hand-added spell for the wizard while no whole-list class can prepare it, up to its level", () => {
    expect(prepared(sheetOf({ ...multiclass(['wizard', 3]), spells: [spellRow('detect-magic'), spellRow('fireball')] }))).toEqual([['Wizard', 1]]);
    expect(prepared(sheetOf({ ...multiclass(['cleric', 1], ['wizard', 5]), spells: [spellRow('dispel-magic')] }))).toEqual([
      ['Cleric', 0],
      ['Wizard', 1],
    ]);
  });

  describe('a list spell the rules later grant', () => {
    const slug = 'protection-from-evil-and-good';
    const listed: Spell = { ...spellRow(slug, listSpellId(slug)), prepared: true };
    const paladin = (level: number, spells: Spell[]): AutomatedCharacter => ({ ...caster('paladin', 'devotion', level, []), spells });
    const levelledTo3 = (spells: Spell[]): AutomatedCharacter => paladin(3, materialize(paladin(3, spells), rules.library, []).spells);
    const rowsOf = (character: AutomatedCharacter) => character.spells.filter((spell) => spell.libraryRef?.entryId === ref('spell', slug).entryId);

    it('is stored once, as the oath row, and no longer counts toward the maximum', () => {
      expect(materialize(paladin(2, [listed]), rules.library, []).spells).toEqual([listed]);
      expect(prepared(sheetOf(paladin(2, [listed])))).toEqual([['Paladin', 1]]);
      const third = levelledTo3([listed]);
      expect(rowsOf(third).map(({ id, source, alwaysPrepared, notes }) => [id === listed.id, source !== null, alwaysPrepared, notes])).toEqual([
        [false, true, true, ''],
      ]);
      expect(prepared(sheetOf(third))).toEqual([['Paladin', 0]]);
    });

    it('hands its notes to the oath row, or stays when the oath row has notes of its own', () => {
      const noted = { ...listed, notes: 'Against the lich' };
      expect(rowsOf(levelledTo3([noted])).map(({ id, notes }) => [id === noted.id, notes])).toEqual([[false, 'Against the lich']]);
      const oathRow = rowsOf(levelledTo3([]))[0];
      if (oathRow === undefined) {
        throw new Error('No oath row.');
      }
      const both = levelledTo3([{ ...oathRow, notes: 'Oath' }, noted]);
      expect(rowsOf(both).map(({ id, notes }) => [id === noted.id, notes])).toEqual([
        [false, 'Oath'],
        [true, 'Against the lich'],
      ]);
    });

    it('is not stored again by a set that names it', () => {
      const third = { ...levelledTo3([listed]), spellSets: [{ id: 'day', name: 'Day', spellIds: [listed.id] }] };
      const set = applyChange(third, { field: 'prepareSet', setId: 'day' }, { library: rules.library, items: [] });
      expect(set.spells.some((spell) => spell.id === listed.id)).toBe(false);
      expect(rowsOf({ ...third, spells: set.spells })).toHaveLength(1);
      expect(set.spellSets).toEqual(third.spellSets);
    });
  });

  it("counts a wizard's book spell for the wizard, also with room left in a class whose list has it, until that class is picked", () => {
    // A druid 3 with Wisdom 16 prepares 6, a wizard 3 with Intelligence 16 prepares 6. Shield is not on the druid list.
    const character = dcs(multiclass(['druid', 3], ['wizard', 3, ['thunderwave', 'shield']]), { [classId('druid')]: 20, [classId('wizard')]: 18 });
    const shield = bookRowOf(character, 'Shield');
    const thunderwave = bookRowOf(character, 'Thunderwave');
    const sheet = sheetOf({ ...character, spells: [shield, thunderwave] });
    expect(prepared(sheet)).toEqual([
      ['Druid', 0],
      ['Wizard', 2],
    ]);
    expect(sheet.preparedClasses.get(thunderwave.id)).toEqual([classId('druid'), classId('wizard')]);
    expect(dcOf(sheet, 'Thunderwave')).toBe(18);
    const forDruid = sheetOf({ ...character, spells: [shield, { ...thunderwave, countsFor: classId('druid') }] });
    expect(prepared(forDruid)).toEqual([
      ['Druid', 1],
      ['Wizard', 1],
    ]);
    expect(dcOf(forDruid, 'Thunderwave')).toBe(20);
    const shieldForDruid = sheetOf({ ...character, spells: [{ ...shield, countsFor: classId('druid') }] });
    expect(prepared(shieldForDruid)).toEqual([
      ['Druid', 0],
      ['Wizard', 1],
    ]);
  });

  it("counts a wizard's book spell for the wizard when the class picked for it can no longer prepare it", () => {
    // A cleric 1 and a druid 1 with Wisdom 16 prepare 4 each, a wizard 2 with Intelligence 16 prepares 5, here 2 of
    // them already, so the wizard has the least room.
    const character = multiclass(['cleric', 1], ['druid', 1], ['wizard', 2, ['detect-magic', 'shield', 'magic-missile']]);
    const others = [bookRowOf(character, 'Shield'), bookRowOf(character, 'Magic Missile')];
    const detectMagic = { ...bookRowOf(character, 'Detect Magic'), countsFor: classId('paladin') };
    const sheet = sheetOf({ ...character, spells: [...others, detectMagic] });
    expect(sheet.preparedClasses.get(detectMagic.id)).toEqual([classId('cleric'), classId('druid'), classId('wizard')]);
    expect(sheet.preparedFor.get(detectMagic.id)).toBe(classId('wizard'));
    expect(prepared(sheet)).toEqual([
      ['Cleric', 0],
      ['Druid', 0],
      ['Wizard', 3],
    ]);
  });
});
