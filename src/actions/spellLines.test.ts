import { describe, expect, it } from 'vitest';
import { newBuild, newCharacter, type BuildLevel, type Character } from '@/domain/character';
import { libraryOf, slugOf, type Library } from '@/domain/library';
import { spellFromEntry } from '@/domain/libraryCopy';
import { listSpellId } from '@/domain/listSpells';
import { CUSTOM_ORIGIN_RULE_ID, FEATS_RULE_ID, libraryRefOf, type EntryType } from '@/domain/pack';
import type { Spell } from '@/domain/play';
import { i18n } from '@/i18n/i18n';
import { coreRules, refIn } from '@/levelup/testRules';
import { blockPieces } from '@/print/pdf/blocks';
import type { Measure } from '@/print/pdf/drawing';
import { buildPrintDocument } from '@/print/printDocument';
import { printInputOf } from '@/print/printInput';
import { PRINT_PAGES } from '@/print/sheetModel';
import type { Ability } from '@/rules/abilities';
import { derive, type AutomatedCharacter } from '@/rules/derive';
import { materialize } from '@/rules/materialize';
import { TEST_FEATS_RULE_ID, testName } from '@/rules/testLibrary';
import { castLineAt, castLineParts, rowLineParts, spellLineSource } from '@/spells/spellLineText';
import { listRow } from '@/spells/spellView';
import { actionGroups, freeParts, tabActionGroups, type ActionGroupKind } from './actionsView';

const t = i18n.t;
const core = coreRules();
const { library } = core;
const ref = (type: EntryType, slug: string) => refIn(core, type, slug);
const key = (type: EntryType, slug: string, id: string) => `${ref(type, slug).entryId}#${id}`;

function levels(count: number): BuildLevel[] {
  return Array.from({ length: count }, (_, index) => ({
    characterLevel: index + 1,
    hitPoints: index === 0 ? { kind: 'max' } : { kind: 'average' },
    improvement: null,
  }));
}

interface Hero {
  className: string;
  subclass?: string;
  count: number;
  scores: Record<Ability, number>;
  spellsKnown?: string[];
  picks?: Record<string, string[]>;
  race?: { race: string; subrace: string | null };
}

function hero({ className, subclass, count, scores, spellsKnown = [], picks = {}, race = { race: 'human', subrace: null } }: Hero): AutomatedCharacter {
  return {
    ...newCharacter({ id: 'hero', campaignId: 'k1', name: testName('Hero'), now: 1 }),
    build: {
      ...newBuild(scores),
      race: { race: ref('race', race.race), subrace: race.subrace === null ? null : ref('subrace', race.subrace), label: null },
      classes: [
        {
          class: ref('class', className),
          subclass: subclass === undefined ? null : ref('subclass', subclass),
          levels: levels(count),
          spellsKnown,
        },
      ],
      picks,
    },
  };
}

// As stored after a save: the derived spells are on the character, prepared marks as given.
function stored(character: AutomatedCharacter, change: (saved: Character) => Character = (saved) => saved): AutomatedCharacter {
  return { ...change(materialize(character, library, [])), build: character.build };
}

function prepare(...slugs: string[]) {
  return (character: Character): Character => ({
    ...character,
    spells: character.spells.map((spell) => (slugs.some((slug) => spell.id.endsWith(`:${slug}`)) ? { ...spell, prepared: true } : spell)),
  });
}

function unprepared(character: Character): Character {
  return { ...character, spells: character.spells.map((spell) => ({ ...spell, prepared: false })) };
}

function multiclassed(character: AutomatedCharacter, className: string, count: number, spellsKnown: string[]): AutomatedCharacter {
  const held = character.build.classes.reduce((sum, cls) => sum + cls.levels.length, 0);
  const added = { class: ref('class', className), subclass: null, levels: levels(held + count).slice(held), spellsKnown };
  return { ...character, build: { ...character.build, classes: [...character.build.classes, added] } };
}

function copied(...slugs: string[]) {
  return (character: Character): Character => ({
    ...character,
    spells: [
      ...character.spells,
      ...slugs.map((slug) => {
        const entry = library.bySlug('spell', slug);
        if (entry === undefined) {
          throw new Error(`No spell ${slug}.`);
        }
        return spellFromEntry(entry, `copy-${slug}`);
      }),
    ],
  });
}

function linesOf(character: AutomatedCharacter, rules: Library = library): Record<string, { group: ActionGroupKind; details: string }> {
  const sheet = derive(character, rules, []);
  return Object.fromEntries(
    actionGroups(sheet, character.resources, t).flatMap((group) =>
      group.rows.filter((row) => row.key.startsWith('spell:')).map((row) => [row.name, { group: group.kind, details: row.details.join(t('automation.separator')) }]),
    ),
  );
}

const detailsOf = (character: AutomatedCharacter, rules: Library = library) =>
  Object.fromEntries(Object.entries(linesOf(character, rules)).map(([name, line]) => [name, line.details]));

// The free-cast rows of these spells by name, with their section and details.
function freeCastsOf(character: AutomatedCharacter, ...names: string[]): Record<string, { group: ActionGroupKind; details: string }> {
  const sheet = derive(character, library, []);
  return Object.fromEntries(
    actionGroups(sheet, character.resources, t).flatMap((group) =>
      group.rows
        .filter((row) => row.key.startsWith('feature:') && names.includes(row.name))
        .map((row) => [row.name, { group: group.kind, details: row.details.join(t('automation.separator')) }]),
    ),
  );
}

// The tab's spell rows of these spells by name: their section, level, free uses and whether only those cast them.
function tabSpellsOf(character: AutomatedCharacter, ...names: string[]): Record<string, { group: ActionGroupKind; level: number | undefined; free: string[]; only: boolean }[]> {
  const sheet = derive(character, library, []);
  const rows = tabActionGroups(sheet, character.resources, t).flatMap((group) =>
    group.rows.filter((row) => names.includes(row.name)).map((row) => ({ group: group.kind, row })),
  );
  return Object.fromEntries(
    names.map((name) => [
      name,
      rows
        .filter(({ row }) => row.name === name)
        .map(({ group, row }) => ({ group, level: row.spell?.level, free: row.free === undefined ? [] : freeParts(row.free, t), only: row.free?.only ?? false })),
    ]),
  );
}

// Human: +1 to every score.
const WIZARD_SCORES = { str: 7, dex: 13, con: 13, int: 15, wis: 11, cha: 9 };
const CLERIC_SCORES = { str: 7, dex: 13, con: 13, int: 9, wis: 15, cha: 11 };

describe('spell lines on the Actions tab', () => {
  it('gives known cantrips and prepared spells a line with the spell attack or save, the damage and its growth', () => {
    const wizard = hero({ className: 'wizard', count: 5, scores: WIZARD_SCORES, spellsKnown: ['fire-bolt', 'sacred-flame', 'light', 'magic-missile', 'burning-hands', 'fireball'] });
    expect(detailsOf(stored(wizard))).toEqual({
      'Fire Bolt': '+6 to hit · 2d10 fire',
      'Sacred Flame': 'DC 14 Dex · 2d8 radiant',
      Light: 'DC 14 Dex',
    });
    expect(detailsOf(stored(wizard, prepare('magic-missile', 'burning-hands', 'fireball')))).toEqual({
      'Fire Bolt': '+6 to hit · 2d10 fire',
      'Sacred Flame': 'DC 14 Dex · 2d8 radiant',
      Light: 'DC 14 Dex',
      'Burning Hands': 'DC 14 Dex · 3d6 fire · half on save · +1d6 per slot level',
      'Magic Missile': '3 darts · 1d4 + 1 force each · +1 dart per slot level',
      Fireball: 'DC 14 Dex · 8d6 fire · half on save · +1d6 per slot level',
    });
  });

  it('orders the lines by level, then name, after the spellcasting line', () => {
    const wizard = stored(
      hero({ className: 'wizard', count: 5, scores: WIZARD_SCORES, spellsKnown: ['ray-of-frost', 'fire-bolt', 'magic-missile', 'burning-hands', 'fireball'] }),
      prepare('magic-missile', 'burning-hands', 'fireball'),
    );
    const action = actionGroups(derive(wizard, library, []), wizard.resources, t).find((group) => group.kind === 'action');
    expect(action?.rows.map((row) => row.name)).toEqual([
      'Unarmed strike',
      'Wizard spells',
      'Fire Bolt',
      'Ray of Frost',
      'Burning Hands',
      'Magic Missile',
      'Fireball',
    ]);
  });

  it.each([
    [1, '+5 to hit · 1d10 fire'],
    [4, '+5 to hit · 1d10 fire'],
    [5, '+6 to hit · 2d10 fire'],
    [11, '+7 to hit · 3d10 fire'],
    [16, '+8 to hit · 3d10 fire'],
    [17, '+9 to hit · 4d10 fire'],
  ])('scales a cantrip with the character level (%i)', (count, details) => {
    const wizard = hero({ className: 'wizard', count, scores: WIZARD_SCORES, spellsKnown: ['fire-bolt'] });
    expect(detailsOf(stored(wizard))['Fire Bolt']).toBe(details);
  });

  it('puts a spell in the section of its casting time and adds the spellcasting modifier where the spell says', () => {
    const warlock = stored(
      hero({ className: 'warlock', count: 5, scores: { str: 7, dex: 13, con: 13, int: 9, wis: 11, cha: 15 }, spellsKnown: ['eldritch-blast', 'hellish-rebuke'] }),
    );
    expect(linesOf(warlock)['Hellish Rebuke']).toEqual({ group: 'reaction', details: 'DC 14 Dex · 4d10 fire · half on save · +1d10 per slot level' });
    const cleric = stored(hero({ className: 'cleric', count: 3, scores: CLERIC_SCORES }), copied('spiritual-weapon'));
    expect(linesOf(cleric)['Spiritual Weapon']).toEqual({ group: 'bonus', details: '+5 to hit · 1d8 + 3 force · +1d8 per two slot levels' });
  });

  it('puts a spell cast in minutes or hours in Longer', () => {
    const wizard = stored(hero({ className: 'wizard', count: 9, scores: WIZARD_SCORES, spellsKnown: ['dream'] }), prepare('dream'));
    expect(linesOf(wizard).Dream?.group).toBe('longer');
  });

  it('shows the spells a class that prepares none knows, whatever their Prepared mark', () => {
    const scores = { str: 7, dex: 13, con: 13, int: 9, wis: 15, cha: 15 };
    const sorcerer = stored(hero({ className: 'sorcerer', count: 5, scores, spellsKnown: ['burning-hands'] }), unprepared);
    expect(detailsOf(sorcerer)['Burning Hands']).toBe('DC 14 Dex · 3d6 fire · half on save · +1d6 per slot level');
    const cleric = stored(hero({ className: 'cleric', count: 5, scores }), (saved) => unprepared(copied('guiding-bolt')(saved)));
    expect(detailsOf(cleric)).not.toHaveProperty('Guiding Bolt');
  });

  it('shows two damage types joined, a flat number, and a row without details for a spell whose data gives nothing', () => {
    const cleric = stored(
      hero({ className: 'cleric', count: 9, scores: CLERIC_SCORES }),
      copied('ice-storm', 'guardian-of-faith', 'bless', 'mass-heal', 'spirit-guardians'),
    );
    const details = detailsOf(cleric);
    expect(details['Guardian of Faith']).toBe('DC 15 Dex · 20 radiant · half on save');
    expect(details['Spirit Guardians']).toBe('DC 15 Wis · 3d8 radiant or necrotic · half on save · +1d8 per slot level');
    expect(details.Bless).toBe('');
    expect(details['Mass Heal']).toBe('');
    const druid = stored(hero({ className: 'druid', count: 7, scores: CLERIC_SCORES }), copied('ice-storm'));
    expect(detailsOf(druid)['Ice Storm']).toBe('DC 14 Dex · 2d8 bludgeoning + 4d6 cold · half on save · +1d8 bludgeoning per slot level');
  });

  it('shows a spell without damage: a save and its condition, healing, a spell attack without a DC', () => {
    const cleric = stored(hero({ className: 'cleric', count: 3, scores: CLERIC_SCORES }), copied('hold-person', 'cure-wounds', 'guiding-bolt', 'aid'));
    expect(linesOf(cleric)).toMatchObject({
      'Hold Person': { group: 'action', details: 'DC 13 Wis · paralysed' },
      'Cure Wounds': { group: 'action', details: '1d8 + 3 hit points · +1d8 per slot level' },
      'Guiding Bolt': { group: 'action', details: '+5 to hit · 4d6 radiant · +1d6 per slot level' },
      Aid: { group: 'action', details: '+5 hit point maximum · +5 per slot level' },
    });
  });
});

describe('spell line contexts', () => {
  it('hold the numbers of each held spell and of each spell a class can prepare from its list', () => {
    const cleric = stored(hero({ className: 'cleric', count: 3, scores: CLERIC_SCORES, spellsKnown: ['sacred-flame'] }));
    const { spellLineContexts } = derive(cleric, library, []);
    const sacredFlame = cleric.spells.find((spell) => spell.name === 'Sacred Flame');
    expect(spellLineContexts.get(sacredFlame?.id ?? '')).toEqual({
      attack: 5,
      dc: 13,
      modifier: 3,
      characterLevel: 3,
      bonus: { each: 0, once: 0 },
      adeptTypes: [],
      baseLevel: 0,
      higherSlots: true,
      healBonus: { flat: 0, perLevel: 0 },
      maxHealDice: false,
    });
    expect(spellLineContexts.get(listSpellId('guiding-bolt'))).toMatchObject({ attack: 5, dc: 13, modifier: 3, baseLevel: 1 });
    expect(spellLineContexts.has(listSpellId('fireball'))).toBe(false);
  });
});

describe('spells cast with pact magic', () => {
  const WARLOCK_SCORES = { str: 7, dex: 13, con: 13, int: 15, wis: 11, cha: 15 };
  const warlock = (count: number, spellsKnown: string[], picks: Record<string, string[]> = {}) =>
    hero({ className: 'warlock', count, scores: WARLOCK_SCORES, spellsKnown, picks });

  it.each([
    [1, 'DC 13 Dex · 2d10 fire'],
    [3, 'DC 13 Dex · 3d10 fire'],
    [5, 'DC 14 Dex · 4d10 fire'],
  ])("deal a warlock %i's damage at the pact slot level (SRD 5.1, Pact Magic)", (count, details) => {
    expect(detailsOf(stored(warlock(count, ['hellish-rebuke'])))['Hellish Rebuke']).toBe(`${details} · half on save · +1d10 per slot level`);
  });

  it("keep a spell cast through another class's line at its own level", () => {
    const throughWarlock = stored(multiclassed(warlock(5, ['shatter']), 'wizard', 3, []));
    expect(detailsOf(throughWarlock).Shatter).toBe('DC 14 Con · 4d8 thunder · half on save · +1d8 per slot level');
    const throughWizard = stored(multiclassed(warlock(5, []), 'wizard', 3, ['shatter']), prepare('shatter'));
    expect(detailsOf(throughWizard).Shatter).toBe('DC 14 Con · 3d8 thunder · half on save · +1d8 per slot level');
  });

  it('keep a Mystic Arcanum spell at its own level in its free-cast row alone, with no growth as no slot casts it', () => {
    const arcanum = stored(warlock(11, [], { [key('feature', 'mystic-arcanum-6th-level', 'arcanum')]: ['circle-of-death'] }));
    expect(freeCastsOf(arcanum, 'Circle of Death')['Circle of Death']?.details).toBe('Warlock 11 · DC 15 Con · 8d6 necrotic · half on save');
    expect(detailsOf(arcanum)).not.toHaveProperty('Circle of Death');
    expect(tabSpellsOf(arcanum, 'Circle of Death')).toEqual({ 'Circle of Death': [{ group: 'action', level: 6, free: ['1 free left'], only: true }] });
  });
});

describe('free casts', () => {
  // Tiefling: +2 Charisma, +1 Intelligence.
  const TIEFLING_SCORES = { str: 15, dex: 13, con: 14, int: 8, wis: 10, cha: 13 };
  const tiefling = (className: string, count: number, spellsKnown: string[] = []) =>
    stored(hero({ className, count, scores: TIEFLING_SCORES, spellsKnown, race: { race: 'tiefling', subrace: null } }));

  it("show the spell's own line at the level Infernal Legacy casts it, Hellish Rebuke as a 2nd-level spell, in the free-cast row alone", () => {
    const fighter = tiefling('fighter', 3);
    expect(freeCastsOf(fighter, 'Hellish Rebuke')).toEqual({ 'Hellish Rebuke': { group: 'reaction', details: 'Tiefling · DC 12 Dex · 3d10 fire · half on save' } });
    expect(detailsOf(fighter)).not.toHaveProperty('Hellish Rebuke');
    expect(tabSpellsOf(fighter, 'Hellish Rebuke')).toEqual({ 'Hellish Rebuke': [{ group: 'reaction', level: 2, free: ['1 free left'], only: true }] });
  });

  it('give no growth to a spell its source casts at a fixed level, slots or not', () => {
    const wizard = tiefling('wizard', 5);
    expect(freeCastsOf(wizard, 'Hellish Rebuke')['Hellish Rebuke']?.details).toBe('Tiefling · DC 13 Dex · 3d10 fire · half on save');
    expect(detailsOf(wizard)).not.toHaveProperty('Hellish Rebuke');
  });

  it('keep the spell row of a free cast that slots can also cast, and leave it out without slots', () => {
    const hedgeMage = (className: string) => {
      const feat = library.bySlug('feat', 'hedge-magic');
      if (feat === undefined) {
        throw new Error('No Hedge Magic in the library.');
      }
      const character = hero({
        className,
        count: 4,
        scores: WIZARD_SCORES,
        picks: { [`${feat.id}#option`]: ['hedge-magic-cleric'], [key('feature', 'hedge-magic-cleric', 'spell')]: ['guiding-bolt'] },
      });
      const fourth = character.build.classes[0]?.levels[3];
      if (fourth !== undefined) {
        fourth.improvement = { kind: 'feat', feat: libraryRefOf(feat) };
      }
      return stored(character);
    };
    const wizard = hedgeMage('wizard');
    expect(freeCastsOf(wizard, 'Guiding Bolt')['Guiding Bolt']?.details).toBe('Hedge Magic · +3 to hit · 4d6 radiant');
    expect(detailsOf(wizard)['Guiding Bolt']).toBe('+3 to hit · 4d6 radiant · +1d6 per slot level');
    const fighter = hedgeMage('fighter');
    expect(freeCastsOf(fighter, 'Guiding Bolt')['Guiding Bolt']?.details).toBe('Hedge Magic · +3 to hit · 4d6 radiant');
    expect(detailsOf(fighter)).not.toHaveProperty('Guiding Bolt');
    expect(tabSpellsOf(wizard, 'Guiding Bolt')).toEqual({ 'Guiding Bolt': [{ group: 'action', level: 1, free: ['1 free left'], only: false }] });
    expect(tabSpellsOf(fighter, 'Guiding Bolt')).toEqual({ 'Guiding Bolt': [{ group: 'action', level: 1, free: ['1 free left'], only: true }] });
  });

  it("leave a warlock 5's own Hellish Rebuke at the pact slot level, and a free cast without a line its source", () => {
    const warlock = tiefling('warlock', 5, ['hellish-rebuke']);
    expect(detailsOf(warlock)['Hellish Rebuke']).toBe('DC 13 Dex · 4d10 fire · half on save · +1d10 per slot level');
    expect(freeCastsOf(warlock, 'Hellish Rebuke', 'Darkness')).toEqual({
      'Hellish Rebuke': { group: 'reaction', details: 'Tiefling · DC 13 Dex · 3d10 fire · half on save' },
      Darkness: { group: 'action', details: 'Tiefling' },
    });
    expect(tabSpellsOf(warlock, 'Hellish Rebuke', 'Darkness')).toEqual({
      'Hellish Rebuke': [{ group: 'reaction', level: 1, free: ['1 free left'], only: false }],
      Darkness: [{ group: 'action', level: 2, free: ['1 free left'], only: false }],
    });
  });
});

describe('bonuses to spell damage', () => {
  const cinderCleric = (count: number) =>
    stored(
      hero({ className: 'cleric', subclass: 'cinder', count, scores: { str: 7, dex: 12, con: 13, int: 14, wis: 15, cha: 9 }, spellsKnown: ['sacred-flame'] }),
      copied('guiding-bolt'),
    );

  it("adds Banked Coals' Wisdom to cleric cantrips from 6th level and to nothing else", () => {
    expect(detailsOf(cinderCleric(5))['Sacred Flame']).toBe('DC 14 Dex · 2d8 radiant');
    const details = detailsOf(cinderCleric(6));
    expect(details['Sacred Flame']).toBe('DC 14 Dex · 2d8 + 3 radiant');
    expect(details['Guiding Bolt']).toBe('+6 to hit · 4d6 radiant · +1d6 per slot level');
    expect(details['Burning Hands']).toBe('DC 14 Dex · 3d6 fire · half on save · +1d6 per slot level');
  });

  it("leaves out a cantrip that isn't a cleric cantrip (the High Elf's)", () => {
    const elf = stored(
      hero({
        className: 'cleric',
        subclass: 'cinder',
        count: 6,
        scores: { str: 8, dex: 12, con: 13, int: 14, wis: 16, cha: 9 },
        spellsKnown: ['sacred-flame'],
        picks: { [key('feature', 'high-elf-cantrip', 'cantrip')]: ['fire-bolt'] },
        race: { race: 'elf', subrace: 'high-elf' },
      }),
    );
    const details = detailsOf(elf);
    expect(details['Sacred Flame']).toBe('DC 14 Dex · 2d8 + 3 radiant');
    expect(details['Fire Bolt']).toBe('+5 to hit · 2d10 fire');
  });

  const blaster = (count: number, picked: string) =>
    stored(
      hero({
        className: 'warlock',
        count,
        scores: { str: 7, dex: 13, con: 13, int: 9, wis: 11, cha: 15 },
        spellsKnown: ['eldritch-blast', 'chill-touch'],
        picks: { [key('feature', 'eldritch-invocations', 'invocations')]: [picked] },
      }),
    );

  it.each([
    [2, '+5 to hit · 1d10 + 3 force'],
    [5, '+6 to hit · 2 beams · 1d10 + 3 force each'],
    [11, '+7 to hit · 3 beams · 1d10 + 3 force each'],
    [17, '+9 to hit · 4 beams · 1d10 + 3 force each'],
  ])('adds Agonizing Blast to each beam of eldritch blast and nothing else at warlock %i (SRD 5.1, Eldritch Invocations)', (count, blast) => {
    const details = detailsOf(blaster(count, 'eldritch-invocation-agonizing-blast'));
    expect(details['Eldritch Blast']).toBe(blast);
    expect(details['Chill Touch']).not.toContain('+ 3');
  });

  it('shows the beams without Agonizing Blast', () => {
    expect(detailsOf(blaster(5, 'eldritch-invocation-devils-sight'))['Eldritch Blast']).toBe('+6 to hit · 2 beams · 1d10 force each');
  });

  it("adds Empowered Evocation's Intelligence to one damage roll of wizard evocation spells from 10th level, one dart of magic missile", () => {
    const evoker = (count: number) =>
      stored(
        hero({ className: 'wizard', subclass: 'evocation', count, scores: WIZARD_SCORES, spellsKnown: ['fire-bolt', 'chill-touch', 'magic-missile', 'ice-storm'] }),
        prepare('magic-missile', 'ice-storm'),
      );
    expect(detailsOf(evoker(9))['Magic Missile']).toBe('3 darts · 1d4 + 1 force each · +1 dart per slot level');
    expect(detailsOf(evoker(10))).toEqual({
      'Fire Bolt': '+7 to hit · 2d10 + 3 fire',
      'Chill Touch': '+7 to hit · 2d8 necrotic',
      'Magic Missile': '3 darts · 1d4 + 1 force each · +3 to one dart · +1 dart per slot level',
      'Ice Storm': 'DC 15 Dex · 2d8 + 3 bludgeoning + 4d6 cold · half on save · +1d8 bludgeoning per slot level',
    });
  });
});

describe('bonuses to spell healing', () => {
  const cleric = (subclass: string, count: number) => stored(hero({ className: 'cleric', subclass, count, scores: CLERIC_SCORES }), copied('cure-wounds'));

  it("adds Disciple of Life to a Life cleric's cure wounds at each slot level and not to another domain's (SRD 5.1, Life Domain)", () => {
    expect(detailsOf(cleric('life', 1))['Cure Wounds']).toBe('1d8 + 6 hit points · +1d8 + 1 per slot level');
    expect(detailsOf(cleric('cinder', 1))['Cure Wounds']).toBe('1d8 + 3 hit points · +1d8 per slot level');
    const { spellLineContexts } = derive(cleric('life', 1), library, []);
    expect([...spellLineContexts.values()].every((context) => context.healBonus.flat === 2 && context.healBonus.perLevel === 1)).toBe(true);
  });

  it("counts a Life cleric 17's healing dice at their highest (SRD 5.1, Supreme Healing)", () => {
    expect(detailsOf(cleric('life', 16))['Cure Wounds']).toBe('1d8 + 6 hit points · +1d8 + 1 per slot level');
    expect(detailsOf(cleric('life', 17))['Cure Wounds']).toBe('14 hit points · +9 per slot level');
    expect(detailsOf(cleric('cinder', 17))['Cure Wounds']).toBe('1d8 + 3 hit points · +1d8 per slot level');
  });
});

describe("Spellpiercer's ignored resistance", () => {
  // The feat needing Strength 13 so that a pick can lapse.
  const piercerLibrary = libraryOf(
    core.entries.map((entry) =>
      entry.type === 'feat' && slugOf(entry) === 'spellpiercer' ? { ...entry, entry: { ...entry.entry, requires: { abilities: [{ ability: 'str' as const, min: 13 }] } } } : entry,
    ),
    [FEATS_RULE_ID, TEST_FEATS_RULE_ID, CUSTOM_ORIGIN_RULE_ID],
  );
  const piercer = (str: number, damage: string) => {
    const feat = piercerLibrary.bySlug('feat', 'spellpiercer');
    if (feat === undefined) {
      throw new Error('No Spellpiercer in the library.');
    }
    const character = hero({
      className: 'wizard',
      count: 9,
      scores: { ...WIZARD_SCORES, str },
      spellsKnown: ['chill-touch', 'sacred-flame', 'fireball', 'blight'],
      picks: { [`${feat.id}#option`]: [`spellpiercer-${damage}`] },
    });
    const [wizard] = character.build.classes;
    const fourth = wizard?.levels[3];
    if (fourth !== undefined) {
      fourth.improvement = { kind: 'feat', feat: libraryRefOf(feat) };
    }
    return stored(character, (saved) => copied('flame-strike')(prepare('fireball', 'blight')(saved)));
  };

  it('marks the spells of its damage type, the type named when the spell has another', () => {
    expect(detailsOf(piercer(12, 'necrotic'), piercerLibrary)).toMatchObject({
      'Chill Touch': '+7 to hit · 2d8 necrotic · ignores resistance',
      Blight: 'DC 15 Con · 8d8 necrotic · half on save · +1d8 per slot level · ignores resistance',
      Fireball: 'DC 15 Dex · 8d6 fire · half on save · +1d6 per slot level',
    });
    expect(detailsOf(piercer(12, 'radiant'), piercerLibrary)['Flame Strike']).toMatch(/ignores radiant resistance$/);
    expect(detailsOf(piercer(12, 'radiant'), piercerLibrary)['Sacred Flame']).toMatch(/ignores resistance$/);
  });

  it('drops the mark while the feat lapses', () => {
    expect(Object.values(detailsOf(piercer(11, 'necrotic'), piercerLibrary)).some((details) => details.includes('ignores'))).toBe(false);
  });
});

describe('spell lines in print', () => {
  it('prints them in the Actions section as the tab shows them', () => {
    const wizard = stored(hero({ className: 'wizard', count: 5, scores: WIZARD_SCORES, spellsKnown: ['fire-bolt', 'magic-missile'] }), prepare('magic-missile'));
    const input = printInputOf({ character: wizard, items: [], notes: [], companions: [], library, packs: [], levelling: 'milestone', t });
    const document = buildPrintDocument(input, { pages: PRINT_PAGES });
    const items = (document.pages.find((page) => page.id === 'main')?.sections.find((section) => section.id === 'actions')?.blocks ?? []).flatMap(
      (block) => (block.kind === 'list' ? block.items : []),
    );
    expect(items).toEqual(
      expect.arrayContaining([
        { text: 'Fire Bolt', detail: '+6 to hit · 2d10 fire' },
        { text: 'Magic Missile', detail: '3 darts · 1d4 + 1 force each · +1 dart per slot level' },
      ]),
    );
  });
});

describe('spell lines on the Spells tab and in Cast', () => {
  const rowText = (character: AutomatedCharacter, spell: Pick<Spell, 'id' | 'libraryRef'>) =>
    rowLineParts(spellLineSource(spell, derive(character, library, []), library), t).join(t('automation.separator'));
  const named = (character: AutomatedCharacter, name: string) => {
    const spell = character.spells.find((candidate) => candidate.name === name);
    if (spell === undefined) {
      throw new Error(`No ${name}.`);
    }
    return spell;
  };

  it('gives a stored row its line whether prepared or not, and a list row its own', () => {
    const cleric = stored(hero({ className: 'cleric', count: 3, scores: CLERIC_SCORES }), copied('guiding-bolt', 'bless'));
    expect(rowText(cleric, named(cleric, 'Guiding Bolt'))).toBe('+5 to hit · 4d6 radiant · +1d6 per slot level');
    expect(rowText(cleric, named(cleric, 'Bless'))).toBe('');
    const sheet = derive(cleric, library, []);
    const listed = sheet.listSpells.find((spell) => spell.slug === 'inflict-wounds');
    expect(listed === undefined ? '' : rowText(cleric, listRow(listed))).toBe('+5 to hit · 3d10 necrotic · +1d10 per slot level');
  });

  it("keeps Fiendish Vigor's false life at 1st level without growth, its Cast dialog on No slot at 1st", () => {
    const warlock = stored(
      hero({
        className: 'warlock',
        count: 9,
        scores: { str: 7, dex: 13, con: 13, int: 9, wis: 11, cha: 15 },
        picks: { [key('feature', 'eldritch-invocations', 'invocations')]: ['eldritch-invocation-fiendish-vigor'] },
      }),
    );
    const vigor = named(warlock, 'False Life');
    expect(rowText(warlock, vigor)).toBe('1d4 + 4 temporary hit points');
    expect(detailsOf(warlock)['False Life']).toBe('1d4 + 4 temporary hit points');
    const source = spellLineSource(vigor, derive(warlock, library, []), library);
    expect(source?.fixedLevel).toBe(1);
    expect(source === null ? '' : castLineParts(source, { slot: { kind: 'none' }, resourceId: null }, warlock.pactSlots.level, t).join(t('automation.separator'))).toBe(
      '1d4 + 4 temporary hit points',
    );
  });

  it("reads the Cast dialog's line for each slot, the pact slot and a free cast at its level", () => {
    const TIEFLING_SCORES = { str: 15, dex: 13, con: 14, int: 8, wis: 10, cha: 13 };
    const warlock = stored(hero({ className: 'warlock', count: 5, scores: TIEFLING_SCORES, spellsKnown: ['hellish-rebuke'], race: { race: 'tiefling', subrace: null } }));
    const sheet = derive(warlock, library, []);
    const rebuke = named(warlock, 'Hellish Rebuke');
    const source = spellLineSource(rebuke, sheet, library);
    const legacy = sheet.spells.find((spell) => spell.id === rebuke.id)?.freeCasts[0]?.resource ?? '';
    expect(source?.freeCastLevels).toEqual(new Map([[legacy, 2]]));
    const castText = (slot: Parameters<typeof castLineParts>[1]['slot'], resourceId: string | null = null) =>
      source === null ? '' : castLineParts(source, { slot, resourceId }, warlock.pactSlots.level, t).join(t('automation.separator'));
    expect(castText({ kind: 'pact' })).toBe('DC 13 DEX · 4d10 fire · half on save');
    expect(castText({ kind: 'none' })).toBe('DC 13 DEX · 2d10 fire · half on save');
    expect(castText({ kind: 'none' }, legacy)).toBe('DC 13 DEX · 3d10 fire · half on save');
    expect(rowText(warlock, rebuke)).toBe('DC 13 Dex · 4d10 fire · half on save · +1d10 per slot level');
  });

  it('gives a manual or unknown spell no line', () => {
    const wizard = stored(hero({ className: 'wizard', count: 5, scores: WIZARD_SCORES, spellsKnown: ['fire-bolt'] }));
    expect(rowText(wizard, { id: 'own', libraryRef: null })).toBe('');
    expect(rowText(wizard, { ...named(wizard, 'Fire Bolt'), id: 'not-on-the-sheet' })).toBe('');
  });
});

describe('spell lines on the print Spells page', () => {
  const wizard = stored(
    hero({ className: 'wizard', count: 5, scores: WIZARD_SCORES, spellsKnown: ['fire-bolt', 'fireball', 'detect-magic'] }),
    (saved) => ({ ...saved, spells: saved.spells.map((spell) => (spell.name === 'Fireball' ? { ...spell, notes: 'Mind the allies in the blast and keep the door shut' } : spell)) }),
  );
  const document = buildPrintDocument(printInputOf({ character: wizard, items: [], notes: [], companions: [], library, packs: [], levelling: 'milestone', t }), {
    pages: PRINT_PAGES,
  });
  const tableOf = (level: number) => {
    const block = document.pages.find((page) => page.id === 'spells')?.sections.find((section) => section.id === `spells:${String(level)}`)?.blocks[0];
    if (block?.kind !== 'table') {
      throw new Error(`No level ${String(level)} table.`);
    }
    return block;
  };
  const notesOf = (level: number, name: string) => {
    const found = tableOf(level).rows.find((tableRow) => tableRow.cells.some((cell) => cell.kind === 'text' && cell.text === name));
    const last = found?.cells.at(-1);
    return last?.kind === 'text' ? last.text : null;
  };

  it('puts the line first in the Notes column, at the base level with its growth, then the tags and notes', () => {
    expect(notesOf(0, 'Fire Bolt')).toBe('+6 to hit · 2d10 fire');
    expect(notesOf(3, 'Fireball')).toBe('DC 14 Dex · 8d6 fire · half on save · +1d6 per slot level · Mind the allies in the blast and keep the door shut');
    expect(notesOf(1, 'Detect Magic')).toBe('Concentration, Ritual');
  });

  it('wraps the line inside the Notes column on the one-column page', () => {
    // Every character half the font size wide, wider than the print fonts.
    const measure: Measure = { width: (value, _font, size) => value.length * size * 0.5 };
    const width = 539;
    const ops = blockPieces(tableOf(3), { width, height: 780, measure, style: { headingScale: 1 } }).flatMap((found) => found.ops);
    const texts = ops.flatMap((op) => (op.kind === 'text' ? [op] : []));
    expect(texts.length).toBeGreaterThan(0);
    expect(texts.every((op) => op.x + measure.width(op.text, op.font, op.size) <= width + 0.5)).toBe(true);
    expect(texts.map((op) => op.text)).not.toContain(notesOf(3, 'Fireball'));
    expect(texts.map((op) => op.text).join(' ')).toContain('+1d6 per slot level');
  });
});

describe('Cast on the Actions tab', () => {
  const TIEFLING_SCORES = { str: 15, dex: 13, con: 14, int: 8, wis: 10, cha: 13 };

  it('casts the held spell of a spell line, and of a free-cast line with its resource, on the tab from its one spell row', () => {
    const wizard = stored(
      hero({ className: 'wizard', count: 5, scores: WIZARD_SCORES, spellsKnown: ['fire-bolt', 'fireball'], race: { race: 'tiefling', subrace: null } }),
      prepare('fireball'),
    );
    const sheet = derive(wizard, library, []);
    const rows = actionGroups(sheet, wizard.resources, t).flatMap((group) => group.rows);
    const idOf = (name: string) => wizard.spells.find((spell) => spell.name === name)?.id;
    const rebuke = sheet.spells.find((spell) => spell.name === 'Hellish Rebuke');
    expect(rows.find((row) => row.key.startsWith('spell:') && row.name === 'Fireball')?.cast).toEqual({ spellId: idOf('Fireball'), resource: null });
    expect(rows.filter((row) => row.key.startsWith('attack:') || row.key.startsWith('spells:')).every((row) => row.cast === null)).toBe(true);
    const tab = tabActionGroups(sheet, wizard.resources, t).flatMap((group) => group.rows);
    expect(tab.filter((row) => row.name === 'Hellish Rebuke').map((row) => row.cast)).toEqual([{ spellId: rebuke?.id, resource: rebuke?.freeCasts[0]?.resource }]);
    expect(tab.find((row) => row.name === 'Fireball')?.cast).toEqual({ spellId: idOf('Fireball'), resource: null });
  });

  it('rolls the line at the level the Cast dialog casts it at, a free cast at its own', () => {
    const warlock = stored(hero({ className: 'warlock', count: 5, scores: TIEFLING_SCORES, spellsKnown: ['hellish-rebuke'], race: { race: 'tiefling', subrace: null } }));
    const sheet = derive(warlock, library, []);
    const rebuke = warlock.spells.find((spell) => spell.name === 'Hellish Rebuke');
    const source = rebuke === undefined ? null : spellLineSource(rebuke, sheet, library);
    const legacy = sheet.spells.find((spell) => spell.id === rebuke?.id)?.freeCasts[0]?.resource ?? '';
    const damageAt = (slot: Parameters<typeof castLineAt>[1]['slot'], resourceId: string | null = null) =>
      source === null ? null : castLineAt(source, { slot, resourceId }, warlock.pactSlots.level).saveDamage;
    expect(damageAt({ kind: 'pact' })).toEqual([{ dice: '4d10', modifier: 0, type: 'fire' }]);
    expect(damageAt({ kind: 'none' }, legacy)).toEqual([{ dice: '3d10', modifier: 0, type: 'fire' }]);
  });
});
