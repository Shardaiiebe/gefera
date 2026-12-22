import { describe, expect, it } from 'vitest';
import { newBuild, newCharacter, type BuildLevel } from '@/domain/character';
import { slugOf } from '@/domain/library';
import type { EntryType, LibraryEntryOf } from '@/domain/pack';
import { coreRules, refIn } from '@/levelup/testRules';
import type { Ability } from './abilities';
import { companionGrants, termContext, type CompanionGrant } from './companionGrants';
import { companionSheet } from './companionSheet';
import { fittingCreatures } from './creatureFilter';
import { derive, type AutomatedCharacter } from './derive';
import { materialize } from './materialize';
import { testName } from './testLibrary';

const core = coreRules();
const { library } = core;
const ref = (type: EntryType, slug: string) => refIn(core, type, slug);
const SCORES: Record<Ability, number> = { str: 10, dex: 14, con: 12, int: 15, wis: 12, cha: 15 };

function levels(count: number): BuildLevel[] {
  return Array.from({ length: count }, (_, index) => ({
    characterLevel: index + 1,
    hitPoints: index === 0 ? { kind: 'max' } : { kind: 'average' },
    improvement: null,
  }));
}

// A human of one class, stored as after a save, so the spells its features grant are on the character.
function hero(className: string, subclass: string | null, count: number, spellsKnown: string[], picks: Record<string, string[]> = {}): AutomatedCharacter {
  const character: AutomatedCharacter = {
    ...newCharacter({ id: 'hero', campaignId: 'k1', name: testName('Hero'), now: 1 }),
    build: {
      ...newBuild(SCORES),
      race: { race: ref('race', 'human'), subrace: null, label: null },
      classes: [{ class: ref('class', className), subclass: subclass === null ? null : ref('subclass', subclass), levels: levels(count), spellsKnown }],
      picks,
    },
  };
  return { ...materialize(character, library, []), build: character.build };
}

// The character's only grant, with its sheet.
function onlyGrant(character: AutomatedCharacter) {
  const sheet = derive(character, library, []);
  const grants = companionGrants(character, sheet, library);
  const [grant] = grants;
  if (grants.length !== 1 || grant === undefined) {
    throw new Error(`Expected one grant, got ${grants.map((each) => each.key).join(', ')}.`);
  }
  return { sheet, grant };
}

const creature = (slug: string): LibraryEntryOf<'creature'> => {
  const entry = library.bySlug('creature', slug);
  if (entry?.type !== 'creature') {
    throw new Error(`No creature ${slug} in the core rules.`);
  }
  return entry;
};

const fitting = (grant: CompanionGrant) => fittingCreatures(core.entries, grant.filter, grant.level).map(slugOf);

// A `types` rule offers the owner a type only for a creature whose own type isn't among them.
const offersTypePick = (grant: CompanionGrant, slug: string) =>
  grant.rules.some(({ rule }) => rule.rule === 'types' && !rule.types.includes(creature(slug).entry.creatureType));

const FAMILIARS = ['bat', 'cat', 'crab', 'frog', 'hawk', 'lizard', 'octopus', 'owl', 'poisonous-snake', 'quipper', 'rat', 'raven', 'sea-horse', 'spider', 'weasel'];

describe('the core rules familiar', () => {
  const chain = hero('warlock', 'fiend', 3, [], { [`${ref('feature', 'pact-boon').entryId}#option`]: ['pact-of-the-chain'] });

  it('gives a Pact of the Chain warlock 3 one find familiar grant fitting the 15 forms and the 4 special ones (SRD 5.1 pages 143, 47)', () => {
    const { grant } = onlyGrant(chain);
    expect(grant).toMatchObject({ key: 'srd-5.1:spell:find-familiar#familiar', name: 'Find Familiar', role: 'familiar', state: null, spellLevel: 1 });
    expect(fitting(grant).sort()).toEqual([...FAMILIARS, 'imp', 'pseudodragon', 'quasit', 'sprite'].sort());
  });

  it("shows the imp's attacks as its one reaction attack, keeps its own type and the rules' sources", () => {
    const { sheet, grant } = onlyGrant(chain);
    const imp = companionSheet(creature('imp').entry, termContext(chain, sheet, grant, null), grant.rules, null);
    expect(imp).toMatchObject({ attacksHidden: false, reactionAttackOnly: true, creatureType: 'fiend' });
    expect(imp.creature.attacks.map((attack) => attack.name)).toEqual(['Sting (Bite in Beast Form)']);
    expect(imp.rules.map(({ rule, source }) => [rule.rule, source.name])).toEqual([
      ['types', 'Find Familiar'],
      ['noAttacks', 'Find Familiar'],
      ['reactionAttack', 'Pact of the Chain'],
    ]);
    expect(offersTypePick(grant, 'imp')).toBe(false);
    expect(offersTypePick(grant, 'sprite')).toBe(false);
  });

  it("gives a wizard 1 with find familiar the 15 forms without the imp, hides the attacks and offers a bat's type pick", () => {
    const wizard = hero('wizard', null, 1, ['find-familiar']);
    const { sheet, grant } = onlyGrant(wizard);
    expect(grant.key).toBe('srd-5.1:spell:find-familiar#familiar');
    expect(fitting(grant).sort()).toEqual([...FAMILIARS].sort());
    const bat = companionSheet(creature('bat').entry, termContext(wizard, sheet, grant, null), grant.rules, null);
    expect(bat).toMatchObject({ attacksHidden: true, reactionAttackOnly: false, creatureType: 'beast' });
    expect(offersTypePick(grant, 'bat')).toBe(true);
  });
});

describe('the test-extras hound companion', () => {
  const ranger = (count: number) => hero('ranger', 'houndwarden', count, []);
  const wolfOf = (count: number) => {
    const character = ranger(count);
    const { sheet, grant } = onlyGrant(character);
    return companionSheet(creature('wolf').entry, termContext(character, sheet, grant, null), grant.rules, null);
  };

  it("fits a Houndwarden 3's beasts no larger than Medium and up to challenge 1/2", () => {
    const { grant } = onlyGrant(ranger(3));
    expect(grant).toMatchObject({
      key: `${ref('feature', 'houndwarden-trail-hound').entryId}#hound`,
      name: 'Trail Hound',
      role: 'companion',
      level: 3,
      state: null,
    });
    const fits = fitting(grant);
    expect(fits).toEqual(expect.arrayContaining(['wolf', 'panther', 'black-bear']));
    expect(fits).not.toContain('brown-bear');
    expect(fits).not.toContain('giant-eagle');
    expect(fits).not.toContain('warhorse');
  });

  // The SRD wolf: AC 13, 11 hit points, Bite +4 for 2d4 + 2, Perception +3, Stealth +4, passive Perception 13. Before
  // 6th level the ranger's proficiency bonus goes to attacks, damage and skills but not AC, and the hound has at least 5
  // hit points per ranger level.
  it.each([
    [3, 13, 6, 4, 5, 6, 15, 15],
    [5, 13, 7, 5, 6, 7, 16, 25],
  ])(
    'gives a ranger %i wolf AC %i, Bite +%i for 2d4 + %i, Perception +%i, Stealth +%i, passive Perception %i and %i hit points',
    (count, armorClass, toHit, damage, perception, stealth, passive, hitPoints) => {
      const wolf = wolfOf(count);
      expect(wolf.creature.armorClass.value).toBe(armorClass);
      expect(wolf.creature.attacks[0]).toMatchObject({ name: 'Bite', toHit, damage: [{ dice: '2d4', bonus: damage, type: 'piercing' }] });
      expect(wolf.creature.skills).toEqual([
        { skill: 'perception', bonus: perception },
        { skill: 'stealth', bonus: stealth },
      ]);
      expect(wolf.creature.passivePerception).toBe(passive);
      expect(wolf.maxHitPoints).toBe(hitPoints);
      expect(wolf.hitPointFloor?.value).toBe(hitPoints);
      expect(wolf.hitPointFloor?.source.name).toBe('Trail Hound');
      expect(wolf).toMatchObject({ magicalAttacks: false, attacksPerAction: 1 });
    },
  );

  it('adds the proficiency bonus to AC and every save from 6th level (Pack Bond)', () => {
    const fifth = wolfOf(5).creature;
    expect(fifth.armorClass.value).toBe(13);
    expect(fifth.saves).toEqual([]);
    // Proficiency +3: AC 13 + 3, and each save the wolf's modifier + 3 (Str 12, Dex 15, Con 12, Int 3, Wis 12, Cha 6).
    const sixth = wolfOf(6).creature;
    expect(sixth.armorClass.value).toBe(16);
    expect(sixth.saves).toEqual([
      { ability: 'str', bonus: 4 },
      { ability: 'dex', bonus: 5 },
      { ability: 'con', bonus: 4 },
      { ability: 'int', bonus: -1 },
      { ability: 'wis', bonus: 4 },
      { ability: 'cha', bonus: 1 },
    ]);
  });

  it('makes the attacks magical from 6th level (Pack Bond) and two per Attack action from 10th (Twin Bite)', () => {
    expect(wolfOf(5)).toMatchObject({ magicalAttacks: false, attacksPerAction: 1 });
    expect(wolfOf(6)).toMatchObject({ magicalAttacks: true, attacksPerAction: 1 });
    expect(wolfOf(9)).toMatchObject({ magicalAttacks: true, attacksPerAction: 1 });
    const tenth = wolfOf(10);
    expect(tenth).toMatchObject({ magicalAttacks: true, attacksPerAction: 2 });
    expect(tenth.rules.map(({ rule, source }) => [rule.rule, source.name])).toEqual([
      ['proficiencyBonus', 'Trail Hound'],
      ['minHitPoints', 'Trail Hound'],
      ['magicalAttacks', 'Pack Bond'],
      ['proficiencyBonus', 'Pack Bond'],
      ['attacksPerAction', 'Twin Bite'],
    ]);
  });
});
