import type { Ability } from '@/rules/abilities';
import type { Effect, Value } from '@/domain/effects';
import {
  action,
  advantage,
  type ClassTables,
  choose,
  fixed,
  LONG_REST,
  note,
  perLevel,
  resource,
  SHORT_REST,
} from '../map/effects.ts';
import { PACT_OF_THE_CHAIN_FORMS } from '../map/creature.ts';

// Checked effects of SRD 5.1 class, subclass and racial features, keyed by feature slug. They add to what the
// generator reads from 5e-bits' structure (choices, prerequisites, proficiencies, circle spells). Pages are SRD 5.1
// PDF pages. Per-level tables come from 5e-bits Levels where it has a column, indexed by class level − 1.

const ABILITIES: readonly Ability[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

const halfProficiency: Value = { kind: 'proficiencyBonus', divide: 2 };

const halfProficiencyUp: Value = { kind: 'proficiencyBonus', divide: 2, round: 'up' };

const extraAttack: Effect = { kind: 'bonus', to: 'attacksPerAction', value: fixed(1) };

const darkvision: Effect[] = [{ kind: 'sense', sense: 'darkvision', range: 60 }];

const resistance = (damage: string): Effect => ({ kind: 'resistance', damage });

const againstCharm = advantage('save', { against: 'against being charmed' });

const landsStride = advantage('save', { against: 'against plants magically created or manipulated to impede movement' });

const immunity = (to: string, state?: string): Effect => ({ kind: 'immunity', to, ...(state === undefined ? {} : { state }) });

const ownUse = (id: string) => `#${id}`;

// The find familiar spell's summons (SPELL_SUMMONS).
const FAMILIAR = 'find-familiar#familiar';

// The barbarian's rage (page 8): its own state on Rage, named by the other barbarian features.
const RAGING = 'raging';
const inRage = `rage#${RAGING}`;
const whileRaging = { state: ownUse(RAGING), when: 'noHeavyArmor' } as const;

// Dueling (pages 24, 31, 36): "a melee weapon in one hand and no other weapons".
const dueling: Effect = { kind: 'bonus', to: 'damage', value: fixed(2), weapon: 'oneHandedMelee', when: 'oneWeapon' };

// SRD 5.1 p. 57, Channel Divinity: a cleric and paladin have one pool, the larger class's uses.
const CHANNEL_DIVINITY = 'channel-divinity';

const daily = (id: string, name: string): Effect => resource(id, name, fixed(1), LONG_REST);

// Arcane Recovery and Natural Recovery: spent slots of up to half the class level (rounded up) in levels, none 6th or
// higher, chosen when a short rest ends, with the feature's own use.
const recoverSlots = (id: string): Effect =>
  action('free', {
    uses: ownUse(id),
    regain: { kind: 'slots', levels: { kind: 'level', divide: 2, round: 'up' }, maxLevel: fixed(5), afterShortRest: true },
  });

const knownSpells = (...spells: string[]): Effect => ({
  kind: 'spells',
  ability: 'spellcasting',
  spells: spells.map((spell) => ({ spell, prepared: 'known' })),
});

// An invocation that casts a spell at will without a slot (page 48): at the spell's own level unless it names one.
const atWill = (spell: string, castLevel: number): Effect => ({
  kind: 'spells',
  ability: 'spellcasting',
  spells: [{ spell, prepared: 'known', castLevel }],
});

// An invocation that casts a spell once per long rest with a warlock spell slot (page 48): the spell is known and
// the resource counts the once-per-rest permission; the slot is spent as usual.
const oncePerRestSpell = (spell: string, name: string): Effect[] => [knownSpells(spell), daily(spell, name)];

// Mystic Arcanum (page 48): one warlock spell of exactly this level, cast once per long rest without a slot.
const arcanum = (level: number, uses: readonly number[]): Effect =>
  choose('arcanum', 1, {
    type: 'spell',
    from: { list: 'warlock', minLevel: level, maxLevel: level },
    prepared: 'known',
    ability: 'spellcasting',
    freeCasts: { max: perLevel(uses), recovery: LONG_REST },
  });

// A per-level label where the table has 0 before the feature is gained: those levels show the first real value.
function labels(values: readonly number[], format: (value: number) => string): string[] {
  const first = values.find((value) => value > 0) ?? 0;
  return values.map((value) => format(value > 0 ? value : first));
}

function challengeRating(value: number): string {
  if (value === 0.25) {
    return '1/4';
  }
  return value === 0.5 ? '1/2' : String(value);
}

// "A number of hours equal to half your druid level (rounded down)" (page 20).
function wildShapeLasts(level: number): string {
  const hours = Math.floor(level / 2);
  return hours === 1 ? '1 hour' : `${String(hours)} hours`;
}

// Level-dependent values that the class tables print but 5e-bits keeps no column for.
const byLevel = <T>(value: (level: number) => T): T[] => Array.from({ length: 20 }, (_, index) => value(index + 1));

export function featureEffects(tables: ClassTables): Readonly<Record<string, Effect[]>> {
  const column = (classIndex: string, key: string) => tables.numbers(classIndex, key);

  // Rage is unlimited at 20th (page 8): nothing to count, so the resource ends there.
  const rageCount = column('barbarian', 'rage_count').map((count) => (count > 99 ? 0 : count));
  // Wild Shape is twice per rest from 2nd and unlimited at 20th (Archdruid, page 21): the resource ends there too.
  const wildShapeUses = byLevel((level) => (level >= 2 && level < 20 ? 2 : 0));

  return {
    // Barbarian, pages 8-9. "While raging, you gain the following benefits if you aren't wearing heavy armor": the
    // advantage on Strength checks and saves, the damage bonus on "a melee weapon attack using Strength" and the
    // resistances hold in the rage, out of heavy armour.
    // "Your rage lasts for 1 minute. It ends early if you are knocked unconscious" (page 8).
    rage: [
      resource('rage', 'Rage', perLevel(rageCount), LONG_REST),
      { kind: 'state', id: RAGING, name: 'Raging', lasts: '1 minute', endsOn: ['unconscious'] },
      action('bonus', { uses: ownUse('rage'), starts: ownUse(RAGING) }),
      advantage('check', { ability: 'str', ...whileRaging }),
      advantage('save', { ability: 'str', ...whileRaging }),
      { kind: 'bonus', to: 'damage', value: perLevel(column('barbarian', 'rage_damage_bonus')), weapon: 'strengthMelee', ...whileRaging },
      ...['bludgeoning', 'piercing', 'slashing'].map((damage): Effect => ({ kind: 'resistance', damage, ...whileRaging })),
      note('Rage damage', column('barbarian', 'rage_damage_bonus').map((bonus) => `+${String(bonus)}`)),
    ],
    'barbarian-unarmored-defense': [
      { kind: 'armorClass', base: 10, add: ['dex', 'con'], shield: true, when: 'noArmor' },
    ],
    // Reckless Attack (page 9): "advantage on melee weapon attack rolls using Strength during this turn". The advantage
    // on attacks against you is for others.
    'reckless-attack': [
      { kind: 'state', id: 'reckless', name: 'Reckless Attack', lasts: 'This turn' },
      action('free', { starts: ownUse('reckless') }),
      advantage('attack', { weapon: 'strengthMelee', state: ownUse('reckless') }),
    ],
    // Danger Sense (page 9): "To gain this benefit, you can't be blinded, deafened, or incapacitated."
    'danger-sense': [
      advantage('save', { ability: 'dex', against: "against effects you can see, unless you're blinded, deafened or incapacitated" }),
    ],
    'feral-instinct': [advantage('initiative')],
    // Frenzy (page 9): "for the duration of your rage you can make a single melee weapon attack as a bonus action".
    frenzy: [action('bonus', { state: inRage })],
    // Mindless Rage (page 9): "you can't be charmed or frightened while raging".
    'mindless-rage': [immunity('charmed', inRage), immunity('frightened', inRage)],
    'barbarian-extra-attack': [extraAttack],
    'fast-movement': [{ kind: 'speed', mode: 'walk', bonus: fixed(10), when: 'noHeavyArmor' }],
    'intimidating-presence': [action('action')],
    // Brutal Critical (page 9): "one additional weapon damage die when determining the extra damage for a critical hit
    // with a melee attack", two at 13th level and three at 17th.
    'brutal-critical-1-die': [
      note(
        'Brutal Critical',
        labels(column('barbarian', 'brutal_critical_dice'), (dice) => (dice === 1 ? '1 die' : `${String(dice)} dice`)),
      ),
      { kind: 'criticalDice', count: perLevel(column('barbarian', 'brutal_critical_dice')) },
    ],
    retaliation: [action('reaction')],
    'primal-champion': [
      { kind: 'abilityBonus', ability: 'str', bonus: 4, max: 24 },
      { kind: 'abilityBonus', ability: 'con', bonus: 4, max: 24 },
    ],

    // Bard, pages 11-14. Font of Inspiration (5th) changes the recovery to a short rest.
    'bardic-inspiration-d6': [
      resource('bardic-inspiration', 'Bardic Inspiration', { kind: 'abilityModifier', ability: 'cha', min: 1 }, LONG_REST, {
        recoveryFrom: [{ level: 5, recovery: SHORT_REST }],
      }),
      action('bonus', { uses: ownUse('bardic-inspiration') }),
      note('Bardic Inspiration die', column('bard', 'bardic_inspiration_die').map((die) => `d${String(die)}`)),
    ],
    'jack-of-all-trades': [
      { kind: 'bonus', to: 'skill', value: halfProficiency, when: 'notProficient' },
      { kind: 'bonus', to: 'initiative', value: halfProficiency },
    ],
    'song-of-rest-d6': [
      note('Song of Rest die', labels(column('bard', 'song_of_rest_die'), (die) => `d${String(die)}`)),
    ],
    'bonus-proficiencies': [choose('skills', 3, { type: 'skill', from: 'any' })],
    'cutting-words': [action('reaction', { uses: 'bardic-inspiration-d6#bardic-inspiration' })],
    'additional-magical-secrets': [
      choose('spells', 2, { type: 'spell', from: { maxLevel: 3 }, prepared: 'known', ability: 'spellcasting' }),
    ],
    'peerless-skill': [action('free', { uses: 'bardic-inspiration-d6#bardic-inspiration' })],
    'superior-inspiration': [
      action('free', { regain: { kind: 'resource', resource: 'bardic-inspiration-d6#bardic-inspiration', amount: 1, onInitiative: 'noneLeft' } }),
    ],
    // Countercharm (page 13): "you and any friendly creatures within 30 feet of you have advantage" for the performance,
    // which "ends early if you are incapacitated".
    countercharm: [
      { kind: 'state', id: 'performance', name: 'Countercharm', lasts: 'Until the end of your next turn', endsOn: ['incapacitated'] },
      action('action', { starts: ownUse('performance') }),
      advantage('save', { against: 'against being frightened or charmed', state: ownUse('performance') }),
    ],

    // Cleric, pages 15-17.
    'channel-divinity-1-rest': [
      resource('channel-divinity', 'Channel Divinity', perLevel(column('cleric', 'channel_divinity_charges')), SHORT_REST, {
        sharedAs: CHANNEL_DIVINITY,
      }),
    ],
    'channel-divinity-turn-undead': [action('action', { uses: 'channel-divinity-1-rest#channel-divinity' })],
    'destroy-undead-cr-1-2-or-below': [
      note('Destroy Undead', labels(column('cleric', 'destroy_undead_cr'), (cr) => `CR ${challengeRating(cr)}`)),
    ],
    'divine-intervention': [
      daily('divine-intervention', 'Divine Intervention'),
      action('action', { uses: ownUse('divine-intervention') }),
    ],
    'bonus-proficiency': [{ kind: 'proficiency', type: 'armor', armor: 'heavy' }],
    // Disciple of Life: "additional hit points equal to 2 + the spell's level".
    'disciple-of-life': [{ kind: 'bonus', to: 'spellHealing', value: fixed(2), plusSpellLevel: true }],
    'channel-divinity-preserve-life': [action('action', { uses: 'channel-divinity-1-rest#channel-divinity' })],
    'divine-strike': [note('Divine Strike', byLevel((level) => (level >= 14 ? '2d8' : '1d8')))],
    // Supreme Healing: "the highest number possible for each die".
    'supreme-healing': [{ kind: 'maxHealingDice' }],

    // Druid, pages 19-21.
    // The Beast Shapes table (page 20): CR 1/4 with no flying or swimming speed at 2nd, CR 1/2 with no flying speed at
    // 4th, CR 1 at 8th. 5e-bits' wild_shape_max_cr gives CR 1 from 7th, where the SRD says 8th. "You automatically
    // revert if you fall unconscious, drop to 0 hit points, or die."
    'wild-shape-cr-1-4-or-below-no-flying-or-swim-speed': [
      resource('wild-shape', 'Wild Shape', perLevel(wildShapeUses), SHORT_REST),
      {
        kind: 'state',
        id: 'beast-shape',
        name: 'Wild Shape',
        endsOn: ['unconscious', 'zeroHitPoints'],
        pick: {
          id: 'beast',
          of: {
            type: 'creature',
            creatures: {
              types: ['beast'],
              maxChallenge: ['1/4', '1/4', '1/4', '1/2', '1/2', '1/2', '1/2', '1'],
              swimFrom: 4,
              flyFrom: 8,
              swarms: false,
            },
          },
        },
      },
      action('action', { uses: ownUse('wild-shape'), starts: ownUse('beast-shape') }),
      note('Lasts', byLevel(wildShapeLasts)),
    ],
    'bonus-cantrip': [
      choose('cantrip', 1, { type: 'spell', from: { list: 'druid', maxLevel: 0 }, prepared: 'known', ability: 'spellcasting' }),
    ],
    // Natural Recovery: "During a short rest, you choose expended spell slots to recover. The spell slots can have a
    // combined level that is equal to or less than half your druid level (rounded up), and none of the slots can be
    // 6th level or higher. You can't use this feature again until you finish a long rest."
    'natural-recovery': [daily('natural-recovery', 'Natural Recovery'), recoverSlots('natural-recovery')],
    // Page 22: "immune to poison and disease"; the charm and fright immunity holds only against elementals and fey.
    'natures-ward': [immunity('poison'), immunity('disease')],
    // Beast Spells: "you can cast many of your druid spells in any shape you assume using Wild Shape"; the material
    // components a beast can't provide stay the player's to check.
    'beast-spells': [{ kind: 'creatureRule', on: 'wild-shape-cr-1-4-or-below-no-flying-or-swim-speed#beast-shape', rule: 'canCast' }],

    // Fighter, pages 24-25.
    'fighter-fighting-style-archery': [{ kind: 'bonus', to: 'attack', value: fixed(2), weapon: 'ranged' }],
    'fighter-fighting-style-defense': [{ kind: 'bonus', to: 'ac', value: fixed(1), when: 'armor' }],
    'fighter-fighting-style-dueling': [dueling],
    'fighter-fighting-style-protection': [action('reaction')],
    'second-wind': [
      resource('second-wind', 'Second Wind', fixed(1), SHORT_REST),
      action('bonus', { uses: ownUse('second-wind'), heal: { dice: '1d10', plus: { kind: 'level' } } }),
    ],
    'action-surge-1-use': [
      resource('action-surge', 'Action Surge', perLevel(column('fighter', 'action_surges')), SHORT_REST),
      action('free', { uses: ownUse('action-surge') }),
    ],
    // Page 25: "your weapon attacks score a critical hit on a roll of 19 or 20", "on a roll of 18-20" at 15th level.
    'improved-critical': [{ kind: 'criticalRange', min: 19 }],
    'superior-critical': [{ kind: 'criticalRange', min: 18 }],
    // Page 25: half the proficiency bonus, rounded up, on Strength, Dexterity and Constitution checks without
    // proficiency, initiative included. The running long jump stays text.
    'remarkable-athlete': [
      { kind: 'bonus', to: 'skill', ability: 'str', value: halfProficiencyUp, when: 'notProficient' },
      { kind: 'bonus', to: 'skill', ability: 'dex', value: halfProficiencyUp, when: 'notProficient' },
      { kind: 'bonus', to: 'skill', ability: 'con', value: halfProficiencyUp, when: 'notProficient' },
      { kind: 'bonus', to: 'initiative', value: halfProficiencyUp },
    ],
    'extra-attack-1': [
      { kind: 'bonus', to: 'attacksPerAction', value: perLevel(column('fighter', 'extra_attacks')) },
    ],
    'indomitable-1-use': [
      resource('indomitable', 'Indomitable', perLevel(column('fighter', 'indomitable_uses')), LONG_REST),
      action('free', { uses: ownUse('indomitable') }),
    ],

    // Monk, pages 26-29.
    'monk-unarmored-defense': [
      { kind: 'armorClass', base: 10, add: ['dex', 'wis'], shield: false, when: 'noArmorNoShield' },
    ],
    'martial-arts': [note('Martial Arts die', tables.dice('monk', 'martial_arts')), action('bonus')],
    ki: [resource('ki', 'Ki', perLevel(column('monk', 'ki_points')), SHORT_REST, { pool: true })],
    'flurry-of-blows': [action('bonus', { uses: 'ki#ki' })],
    'patient-defense': [action('bonus', { uses: 'ki#ki' })],
    'step-of-the-wind': [action('bonus', { uses: 'ki#ki' })],
    'unarmored-movement-1': [
      {
        kind: 'speed',
        mode: 'walk',
        bonus: perLevel(column('monk', 'unarmored_movement')),
        when: 'noArmorNoShield',
      },
    ],
    'deflect-missiles': [action('reaction'), action('free', { name: 'Deflect Missiles: throw', uses: 'ki#ki' })],
    'slow-fall': [action('reaction')],
    'monk-extra-attack': [extraAttack],
    'stunning-strike': [action('free', { uses: 'ki#ki' })],
    'stillness-of-mind': [action('action')],
    'diamond-soul': [
      ...ABILITIES.map((ability): Effect => ({ kind: 'proficiency', type: 'save', ability })),
      action('free', { name: 'Diamond Soul: reroll', uses: 'ki#ki' }),
    ],
    'quivering-palm': [action('free', { uses: 'ki#ki', amount: 3 })],
    'purity-of-body': [immunity('disease'), immunity('poison')],
    'perfect-self': [action('free', { regain: { kind: 'resource', resource: 'ki#ki', amount: 4, onInitiative: 'noneLeft' } })],
    'empty-body': [
      action('action', { uses: 'ki#ki', amount: 4 }),
      action('action', { name: 'Astral projection', uses: 'ki#ki', amount: 8 }),
    ],
    'wholeness-of-body': [
      daily('wholeness-of-body', 'Wholeness of Body'),
      action('action', { uses: ownUse('wholeness-of-body') }),
    ],

    // Paladin, pages 30-33. The Channel Divinity resource lives on the class feature, so every oath's options use
    // the same one (design 5.3).
    'divine-health': [immunity('disease')],
    'divine-sense': [
      resource('divine-sense', 'Divine Sense', { kind: 'abilityModifier', ability: 'cha', plus: 1 }, LONG_REST),
      action('action', { uses: ownUse('divine-sense') }),
    ],
    'lay-on-hands': [
      resource('lay-on-hands', 'Lay on Hands', { kind: 'level', times: 5 }, LONG_REST, { pool: true }),
      action('action', { uses: ownUse('lay-on-hands') }),
    ],
    'fighting-style-defense': [{ kind: 'bonus', to: 'ac', value: fixed(1), when: 'armor' }],
    'fighting-style-dueling': [dueling],
    'fighting-style-protection': [action('reaction')],
    'channel-divinity': [resource('channel-divinity', 'Channel Divinity', fixed(1), SHORT_REST, { sharedAs: CHANNEL_DIVINITY })],
    'channel-divinity-sacred-weapon': [action('action', { uses: 'channel-divinity#channel-divinity' })],
    'channel-divinity-turn-the-unholy': [action('action', { uses: 'channel-divinity#channel-divinity' })],
    'paladin-extra-attack': [extraAttack],
    'aura-of-protection': [
      { kind: 'bonus', to: 'save', value: { kind: 'abilityModifier', ability: 'cha', min: 1 }, when: 'conscious' },
      note('Aura range', labels(column('paladin', 'aura_range'), (range) => `${String(range)} feet`)),
    ],
    'improved-divine-smite': [note('Extra radiant damage', ['1d8'])],
    'cleansing-touch': [
      resource('cleansing-touch', 'Cleansing Touch', { kind: 'abilityModifier', ability: 'cha', min: 1 }, LONG_REST),
      action('action', { uses: ownUse('cleansing-touch') }),
    ],
    // Holy Nimbus (page 33): "For 1 minute" ... "for the duration, you have advantage on saving throws against spells cast by
    // fiends or undead".
    'holy-nimbus': [
      daily('holy-nimbus', 'Holy Nimbus'),
      { kind: 'state', id: 'nimbus', name: 'Holy Nimbus', lasts: '1 minute' },
      action('action', { uses: ownUse('holy-nimbus'), starts: ownUse('nimbus') }),
      advantage('save', { against: 'against spells cast by fiends or undead', state: ownUse('nimbus') }),
    ],

    // Ranger, pages 35-37. Each favored enemy brings a language of the player's choice.
    // Favored Enemy's advantage (page 35) is the same at every count, so the first feature carries it.
    'favored-enemy-1-type': [
      choose('language', 1, { type: 'language', from: 'any' }),
      advantage('skill', { skill: 'survival', against: 'to track your favoured enemies' }),
      advantage('check', { ability: 'int', against: 'to recall information about your favoured enemies' }),
    ],
    'favored-enemy-2-types': [choose('language', 1, { type: 'language', from: 'any' })],
    'favored-enemy-3-enemies': [choose('language', 1, { type: 'language', from: 'any' })],
    'ranger-fighting-style-archery': [{ kind: 'bonus', to: 'attack', value: fixed(2), weapon: 'ranged' }],
    'ranger-fighting-style-defense': [{ kind: 'bonus', to: 'ac', value: fixed(1), when: 'armor' }],
    'ranger-fighting-style-dueling': [dueling],
    'primeval-awareness': [action('action')],
    // Land's Stride (pages 22 and 37).
    'druid-lands-stride': [landsStride],
    'ranger-lands-stride': [landsStride],
    'defensive-tactics-steel-will': [advantage('save', { against: 'against being frightened' })],
    'ranger-extra-attack': [extraAttack],
    vanish: [action('bonus')],
    'hunters-prey-giant-killer': [action('reaction')],
    'multiattack-volley': [action('action')],
    'multiattack-whirlwind-attack': [action('action')],
    'superior-hunters-defense-stand-against-the-tide': [action('reaction')],
    'superior-hunters-defense-uncanny-dodge': [action('reaction')],

    // Rogue, pages 39-40.
    'sneak-attack': [note('Sneak Attack', tables.dice('rogue', 'sneak_attack'))],
    'cunning-action': [action('bonus')],
    'supreme-sneak': [advantage('skill', { skill: 'stealth', against: 'if you move no more than half your speed on the same turn' })],
    'uncanny-dodge': [action('reaction')],
    'slippery-mind': [{ kind: 'proficiency', type: 'save', ability: 'wis' }],
    'stroke-of-luck': [
      resource('stroke-of-luck', 'Stroke of Luck', fixed(1), SHORT_REST),
      action('free', { uses: ownUse('stroke-of-luck') }),
    ],

    // Sorcerer, pages 42-45. Sorcerous Restoration (20th) adds 4 points back on a short rest.
    'font-of-magic': [
      resource('sorcery-points', 'Sorcery points', perLevel(column('sorcerer', 'sorcery_points')), LONG_REST, {
        pool: true,
        recoveryFrom: [{ level: 20, recovery: { on: 'longRest', amount: { kind: 'all' }, onShortRest: 4 } }],
      }),
    ],
    // Creating Spell Slots: "You can transform unexpended sorcery points into one spell slot as a bonus action on your
    // turn. The Creating Spell Slots table shows the cost of creating a spell slot of a given level. You can create
    // spell slots no higher in level than 5th." The table: 1st 2, 2nd 3, 3rd 5, 4th 6, 5th 7 points.
    'flexible-casting-creating-spell-slots': [
      action('bonus', {
        regain: { kind: 'slots', count: 1, price: { resource: 'font-of-magic#sorcery-points', perLevel: [2, 3, 5, 6, 7] } },
      }),
    ],
    // Converting a Spell Slot: "you can expend one spell slot and gain a number of sorcery points equal to the slot's
    // level".
    'flexible-casting-converting-spell-slot': [
      action('bonus', { regain: { kind: 'fromSlot', resource: 'font-of-magic#sorcery-points' } }),
    ],
    'metamagic-careful-spell': [action('free', { uses: 'font-of-magic#sorcery-points' })],
    'metamagic-distant-spell': [action('free', { uses: 'font-of-magic#sorcery-points' })],
    'metamagic-empowered-spell': [action('free', { uses: 'font-of-magic#sorcery-points' })],
    'metamagic-extended-spell': [action('free', { uses: 'font-of-magic#sorcery-points' })],
    'metamagic-heightened-spell': [action('free', { uses: 'font-of-magic#sorcery-points', amount: 3 })],
    'metamagic-quickened-spell': [action('free', { uses: 'font-of-magic#sorcery-points', amount: 2 })],
    'metamagic-subtle-spell': [action('free', { uses: 'font-of-magic#sorcery-points' })],
    // Twinned Spell costs the spell's level, so its line has no fixed cost.
    'metamagic-twinned-spell': [action('free')],
    // Dragon Wings (page 45): "a flying speed equal to your current speed", sprouted and dismissed as a bonus action;
    // "They last until you dismiss them". "You can't manifest your wings while wearing armor unless the armor is made
    // to accommodate them": a shield is no armour worn, and armour marked as made for the wings doesn't count.
    'dragon-wings': [
      { kind: 'state', id: 'wings', name: 'Dragon Wings', lasts: 'Until dismissed', when: 'noArmor', unlessMadeFor: true },
      action('bonus', { starts: ownUse('wings') }),
      { kind: 'speed', mode: 'fly', set: 'walk', state: ownUse('wings') },
    ],
    'dragon-ancestor': [{ kind: 'proficiency', type: 'language', language: 'draconic' }],
    'dragon-ancestor-black---acid-damage': [note('Damage type', ['Acid'])],
    'dragon-ancestor-blue---lightning-damage': [note('Damage type', ['Lightning'])],
    'dragon-ancestor-brass---fire-damage': [note('Damage type', ['Fire'])],
    'dragon-ancestor-bronze---lightning-damage': [note('Damage type', ['Lightning'])],
    'dragon-ancestor-copper---acid-damage': [note('Damage type', ['Acid'])],
    'dragon-ancestor-gold---fire-damage': [note('Damage type', ['Fire'])],
    'dragon-ancestor-green---poison-damage': [note('Damage type', ['Poison'])],
    'dragon-ancestor-red---fire-damage': [note('Damage type', ['Fire'])],
    'dragon-ancestor-silver---cold-damage': [note('Damage type', ['Cold'])],
    'dragon-ancestor-white---cold-damage': [note('Damage type', ['Cold'])],
    'draconic-resilience': [
      { kind: 'bonus', to: 'maxHitPoints', value: { kind: 'level' } },
      { kind: 'armorClass', base: 13, add: ['dex'], shield: true, when: 'noArmor' },
    ],
    'elemental-affinity': [action('free', { uses: 'font-of-magic#sorcery-points' })],
    'draconic-presence': [action('action', { uses: 'font-of-magic#sorcery-points', amount: 5 })],

    // Warlock, pages 46-51.
    'eldritch-invocation-agonizing-blast': [
      { kind: 'bonus', to: 'spellDamage', spell: 'eldritch-blast', value: { kind: 'abilityModifier', ability: 'cha' } },
    ],
    // "You can cast mage armor on yourself at will, without expending a spell slot or material components."
    'eldritch-invocation-armor-of-shadows': [atWill('mage-armor', 1)],
    // "You can cast speak with animals at will, without expending a spell slot."
    'eldritch-invocation-beast-speech': [atWill('speak-with-animals', 1)],
    'eldritch-invocation-beguiling-influence': [
      { kind: 'proficiency', type: 'skill', skill: 'deception' },
      { kind: 'proficiency', type: 'skill', skill: 'persuasion' },
    ],
    'eldritch-invocation-devils-sight': [{ kind: 'sense', sense: 'darkvision', range: 120 }],
    // "You can cast detect magic at will, without expending a spell slot."
    'eldritch-invocation-eldritch-sight': [atWill('detect-magic', 1)],
    // "You can cast false life on yourself at will as a 1st-level spell, without expending a spell slot"
    'eldritch-invocation-fiendish-vigor': [atWill('false-life', 1)],
    'eldritch-invocation-gaze-of-two-minds': [action('action')],
    // "You can cast disguise self at will, without expending a spell slot."
    'eldritch-invocation-mask-of-many-faces': [atWill('disguise-self', 1)],
    // "You can cast silent image at will, without expending a spell slot or material components."
    'eldritch-invocation-misty-visions': [atWill('silent-image', 1)],
    'eldritch-invocation-thief-of-five-fates': oncePerRestSpell('bane', 'Thief of Five Fates'),
    'eldritch-invocation-mire-the-mind': oncePerRestSpell('slow', 'Mire the Mind'),
    'eldritch-invocation-one-with-shadows': [action('action')],
    'eldritch-invocation-sign-of-ill-omen': oncePerRestSpell('bestow-curse', 'Sign of Ill Omen'),
    'eldritch-invocation-bewitching-whispers': oncePerRestSpell('compulsion', 'Bewitching Whispers'),
    'eldritch-invocation-dreadful-word': oncePerRestSpell('confusion', 'Dreadful Word'),
    'eldritch-invocation-sculptor-of-flesh': oncePerRestSpell('polymorph', 'Sculptor of Flesh'),
    // "You can cast levitate on yourself at will, without expending a spell slot or material components."
    'eldritch-invocation-ascendant-step': [atWill('levitate', 2)],
    'eldritch-invocation-minions-of-chaos': oncePerRestSpell('conjure-elemental', 'Minions of Chaos'),
    // "You can cast jump on yourself at will, without expending a spell slot or material components."
    'eldritch-invocation-otherworldly-leap': [atWill('jump', 1)],
    // "You can cast speak with dead at will, without expending a spell slot."
    'eldritch-invocation-whispers-of-the-grave': [atWill('speak-with-dead', 3)],
    // "You can cast hold monster at will—targeting a celestial, fiend, or elemental—without expending a spell slot or material components."
    'eldritch-invocation-chains-of-carceri': [atWill('hold-monster', 5)],
    // "You can cast alter self at will, without expending a spell slot."
    'eldritch-invocation-master-of-myriad-forms': [atWill('alter-self', 2)],
    // "You can cast arcane eye at will, without expending a spell slot."
    'eldritch-invocation-visions-of-distant-realms': [atWill('arcane-eye', 4)],
    // "you can choose one of the normal forms for your familiar or one of the following special forms: imp,
    // pseudodragon, quasit, or sprite" and "you can forgo one of your own attacks to allow your familiar to make one
    // attack of its own with its reaction" (page 47).
    'pact-of-the-chain': [
      knownSpells('find-familiar'),
      { kind: 'creatureRule', on: FAMILIAR, rule: 'widen', creatures: { slugs: [...PACT_OF_THE_CHAIN_FORMS] } },
      { kind: 'creatureRule', on: FAMILIAR, rule: 'reactionAttack' },
    ],
    'pact-of-the-blade': [action('action')],
    'pact-of-the-tome': [
      choose('cantrips', 3, { type: 'spell', from: { maxLevel: 0 }, prepared: 'known', ability: 'spellcasting' }),
    ],
    'mystic-arcanum-6th-level': [arcanum(6, column('warlock', 'mystic_arcanum_level_6'))],
    'mystic-arcanum-7th-level': [arcanum(7, column('warlock', 'mystic_arcanum_level_7'))],
    'mystic-arcanum-8th-level': [arcanum(8, column('warlock', 'mystic_arcanum_level_8'))],
    'mystic-arcanum-9th-level': [arcanum(9, column('warlock', 'mystic_arcanum_level_9'))],
    // Eldritch Master: "You can spend 1 minute entreating your patron for aid to regain all your expended spell slots
    // from your Pact Magic feature." A minute is an action, as a spell's casting time of 1 minute.
    'eldritch-master': [
      daily('eldritch-master', 'Eldritch Master'),
      action('action', { uses: ownUse('eldritch-master'), regain: { kind: 'slots', of: 'pact', all: true } }),
    ],
    'dark-ones-own-luck': [
      resource('dark-ones-own-luck', "Dark One's Own Luck", fixed(1), SHORT_REST),
      action('free', { uses: ownUse('dark-ones-own-luck') }),
    ],
    'hurl-through-hell': [daily('hurl-through-hell', 'Hurl Through Hell'), action('free', { uses: ownUse('hurl-through-hell') })],

    // Wizard, pages 52-54. Arcane Recovery is once a day after a short rest, kept as a long rest
    // (scripts/srd/resources.md): "Once per day when you finish a short rest, you can choose expended spell slots
    // to recover. The spell slots can have a combined level that is equal to or less than half your wizard level
    // (rounded up), and none of the slots can be 6th level or higher."
    'arcane-recovery': [daily('arcane-recovery', 'Arcane Recovery'), recoverSlots('arcane-recovery')],
    // "One damage roll": the sheet adds it to the spell's first damage type.
    'empowered-evocation': [
      { kind: 'bonus', to: 'spellDamage', school: 'evocation', value: { kind: 'abilityModifier', ability: 'int' } },
    ],
    overchannel: [daily('overchannel', 'Overchannel')],
    // At will like the at-will invocation spells; casting only at the lowest level stays in the text.
    'spell-mastery': [
      choose('first-level', 1, {
        type: 'spell',
        from: { list: 'wizard', minLevel: 1, maxLevel: 1 },
        prepared: 'known',
        ability: 'spellcasting',
      }),
      choose('second-level', 1, {
        type: 'spell',
        from: { list: 'wizard', minLevel: 2, maxLevel: 2 },
        prepared: 'known',
        ability: 'spellcasting',
      }),
    ],
    'signature-spell': [
      choose('signature-spells', 2, {
        type: 'spell',
        from: { list: 'wizard', minLevel: 3, maxLevel: 3 },
        prepared: 'known',
        ability: 'spellcasting',
        freeCasts: { max: fixed(1), recovery: SHORT_REST },
      }),
    ],

    // Races, pages 3-7.
    'dwarf-darkvision': darkvision,
    'dwarf-dwarven-resilience': [advantage('save', { against: 'against poison' }), resistance('poison')],
    'hill-dwarf-dwarven-toughness': [{ kind: 'bonus', to: 'maxHitPoints', value: { kind: 'level' } }],
    'elf-darkvision': darkvision,
    // Fey Ancestry (pages 4 and 7); "magic cannot put you to sleep" stays text.
    'elf-fey-ancestry': [againstCharm],
    'half-elf-fey-ancestry': [againstCharm],
    'halfling-brave': [advantage('save', { against: 'against being frightened' })],
    'gnome-cunning': (['int', 'wis', 'cha'] as const).map((ability) => advantage('save', { ability, against: 'against magic' })),
    'high-elf-cantrip': [
      choose('cantrip', 1, { type: 'spell', from: { list: 'wizard', maxLevel: 0 }, prepared: 'known', ability: 'int' }),
    ],
    'dragonborn-draconic-ancestry-black': [resistance('acid')],
    'dragonborn-draconic-ancestry-blue': [resistance('lightning')],
    'dragonborn-draconic-ancestry-brass': [resistance('fire')],
    'dragonborn-draconic-ancestry-bronze': [resistance('lightning')],
    'dragonborn-draconic-ancestry-copper': [resistance('acid')],
    'dragonborn-draconic-ancestry-gold': [resistance('fire')],
    'dragonborn-draconic-ancestry-green': [resistance('poison')],
    'dragonborn-draconic-ancestry-red': [resistance('fire')],
    'dragonborn-draconic-ancestry-silver': [resistance('cold')],
    'dragonborn-draconic-ancestry-white': [resistance('cold')],
    'dragonborn-breath-weapon': [
      resource('breath-weapon', 'Breath Weapon', fixed(1), SHORT_REST),
      action('action', { uses: ownUse('breath-weapon') }),
      note('Breath Weapon damage', byLevel((level) => {
        if (level >= 16) {
          return '5d6';
        }
        if (level >= 11) {
          return '4d6';
        }
        return level >= 6 ? '3d6' : '2d6';
      })),
    ],
    'gnome-darkvision': darkvision,
    'half-elf-darkvision': darkvision,
    'half-orc-darkvision': darkvision,
    'half-orc-relentless-endurance': [daily('relentless-endurance', 'Relentless Endurance')],
    // "When you score a critical hit with a melee weapon attack, you can roll one of the weapon's damage dice one
    // additional time".
    'half-orc-savage-attacks': [{ kind: 'criticalDice', count: fixed(1) }],
    'tiefling-darkvision': darkvision,
    'tiefling-hellish-resistance': [resistance('fire')],
    'tiefling-infernal-legacy': [
      {
        kind: 'spells',
        ability: 'cha',
        spells: [
          { spell: 'thaumaturgy', prepared: 'known' },
          { spell: 'hellish-rebuke', from: 3, prepared: 'known', freeCasts: { max: fixed(1), recovery: LONG_REST, castLevel: 2 } },
          { spell: 'darkness', from: 5, prepared: 'known', freeCasts: { max: fixed(1), recovery: LONG_REST } },
        ],
      },
    ],
  };
}
