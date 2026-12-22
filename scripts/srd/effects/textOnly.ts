// Class and subclass features that carry no effects, each with the reason; the build fails on a feature that has
// neither effects nor an entry here. The player applies what these say from the feature text.

const ASI = 'The ability score improvement or feat is built into the class progression (asiLevels).';
const SUBCLASS = 'The subclass choice is built into the class progression (subclassLevel).';
const SUBCLASS_LEVEL = 'Marks a level where the subclass grants a feature; that feature carries the effects.';
const SPELLCASTING = 'Spellcasting is the class progression: slots, cantrips and spells known, preparing.';
const AURA = 'An immunity for you and friends in the aura while you are conscious: it holds only at times.';
const OTHERS = "Changes other creatures' attack rolls against you: the sheet lists the character's own rolls.";
// Page 12: the spells count against Spells Known, so they are picked in that count, not as an extra choice.
const MAGICAL_SECRETS = 'The spells are part of the Spells Known count; a separate choice would count them twice.';
const TEXT_CHOICE = 'A free-text choice (enemy type, terrain); no choice kind holds free text.';

const covered = (slug: string) => `The per-level table on ${slug} covers this level.`;

const numbered = (prefix: string, count: number, reason: string): [string, string][] =>
  Array.from({ length: count }, (_, index) => [`${prefix}-${String(index + 1)}`, reason]);

const ASI_COUNTS: Readonly<Record<string, number>> = {
  barbarian: 5,
  bard: 5,
  cleric: 5,
  druid: 5,
  fighter: 7,
  monk: 5,
  paladin: 5,
  ranger: 5,
  rogue: 6,
  sorcerer: 5,
  warlock: 5,
  wizard: 5,
};

// The subclass choice feature of each class and how many later "subclass feature" markers it has.
const SUBCLASS_FEATURES: Readonly<Record<string, number>> = {
  'primal-path': 3,
  'bard-college': 2,
  'divine-domain': 4,
  'druid-circle': 3,
  'martial-archetype': 4,
  'monastic-tradition': 3,
  'sacred-oath': 3,
  'ranger-archetype': 3,
  'roguish-archetype': 3,
  'sorcerous-origin': 3,
  'otherworldly-patron': 3,
  'arcane-tradition': 3,
};

export const TEXT_ONLY: Readonly<Record<string, string>> = {
  ...Object.fromEntries(
    Object.entries(ASI_COUNTS).flatMap(([owner, count]) => numbered(`${owner}-ability-score-improvement`, count, ASI)),
  ),
  ...Object.fromEntries(
    Object.entries(SUBCLASS_FEATURES).flatMap(([feature, count]) => [
      [feature, SUBCLASS],
      ...numbered(`${feature}-improvement`, count, SUBCLASS_LEVEL),
    ]),
  ),
  'spellcasting-bard': SPELLCASTING,
  'spellcasting-cleric': SPELLCASTING,
  'spellcasting-druid': SPELLCASTING,
  'spellcasting-paladin': SPELLCASTING,
  'spellcasting-ranger': SPELLCASTING,
  'spellcasting-sorcerer': SPELLCASTING,
  'spellcasting-wizard': SPELLCASTING,
  'pact-magic': SPELLCASTING,

  // Barbarian.
  'relentless-rage': 'Tracks a save DC that rises with each use, not a count of uses.',
  'brutal-critical-2-dice': covered('brutal-critical-1-die'),
  'brutal-critical-3-dice': covered('brutal-critical-1-die'),
  'persistent-rage': 'Changes when a rage ends; nothing to calculate.',
  'indomitable-might': 'Replaces a Strength check total with the score; a roll the player makes.',

  // Bard.
  'bardic-inspiration-d8': covered('bardic-inspiration-d6'),
  'bardic-inspiration-d10': covered('bardic-inspiration-d6'),
  'bardic-inspiration-d12': covered('bardic-inspiration-d6'),
  'font-of-inspiration': 'The short-rest recovery from 5th level is on the Bardic Inspiration resource.',
  'song-of-rest-d8': covered('song-of-rest-d6'),
  'song-of-rest-d10': covered('song-of-rest-d6'),
  'song-of-rest-d12': covered('song-of-rest-d6'),
  'magical-secrets-1': MAGICAL_SECRETS,
  'magical-secrets-2': MAGICAL_SECRETS,
  'magical-secrets-3': MAGICAL_SECRETS,

  // Cleric.
  'domain-spells-1': 'The domain spells are a spells effect on the subclass.',
  'domain-spells-2': 'The domain spells are a spells effect on the subclass.',
  'domain-spells-3': 'The domain spells are a spells effect on the subclass.',
  'domain-spells-4': 'The domain spells are a spells effect on the subclass.',
  'domain-spells-5': 'The domain spells are a spells effect on the subclass.',
  'channel-divinity-2-rest': covered('channel-divinity-1-rest'),
  'channel-divinity-3-rest': covered('channel-divinity-1-rest'),
  'blessed-healer': "Heals the caster, not the spell's target.",
  'destroy-undead-cr-1-or-below': covered('destroy-undead-cr-1-2-or-below'),
  'destroy-undead-cr-2-or-below': covered('destroy-undead-cr-1-2-or-below'),
  'destroy-undead-cr-3-or-below': covered('destroy-undead-cr-1-2-or-below'),
  'destroy-undead-cr-4-or-below': covered('destroy-undead-cr-1-2-or-below'),
  'divine-intervention-improvement': 'Success without a roll; the Divine Intervention resource stays.',

  // Druid.
  druidic: 'Druidic is no language entry in the SRD pack.',
  'wild-shape-cr-1-2-or-below-no-flying-speed': covered('wild-shape-cr-1-4-or-below-no-flying-or-swim-speed'),
  'wild-shape-cr-1-or-below': covered('wild-shape-cr-1-4-or-below-no-flying-or-swim-speed'),
  archdruid: 'Unlimited Wild Shape: the resource ends at 20th on the Wild Shape table.',
  'circle-spells-1': 'The circle spells are a spells effect on each land option.',
  'circle-spells-2': 'The circle spells are a spells effect on each land option.',
  'circle-spells-3': 'The circle spells are a spells effect on each land option.',
  'circle-spells-4': 'The circle spells are a spells effect on each land option.',
  'natures-sanctuary': 'A saving throw for attacking creatures: nothing to calculate.',
  'druid-timeless-body': 'Ageing: nothing to calculate.',

  // Fighter.
  'fighter-fighting-style-great-weapon-fighting': 'Rerolls damage dice: a roll the player makes.',
  'fighter-fighting-style-two-weapon-fighting': 'Adds the modifier to an off-hand attack, which has no attack line.',
  'extra-attack-2': covered('extra-attack-1'),
  'extra-attack-3': covered('extra-attack-1'),
  'action-surge-2-uses': covered('action-surge-1-use'),
  'indomitable-2-uses': covered('indomitable-1-use'),
  'indomitable-3-uses': covered('indomitable-1-use'),
  survivor: 'Healing at the start of each turn: nothing to calculate.',

  // Monk.
  'open-hand-technique': 'Effects on a Flurry of Blows hit: the player applies them.',
  'ki-empowered-strikes': 'Unarmed strikes count as magical: nothing to calculate.',
  'monk-evasion': 'Changes Dexterity save damage: nothing to calculate.',
  'unarmored-movement-2': 'Moving along walls and across liquids: nothing to calculate. The speed table is on unarmored-movement-1.',
  tranquility: 'A sanctuary effect after a long rest: the player applies it.',
  'tongue-of-the-sun-and-moon': 'Understanding all spoken languages is no language entry.',
  'monk-timeless-body': 'Ageing and food: nothing to calculate.',

  // Paladin.
  'fighting-style-great-weapon-fighting': 'Rerolls damage dice: a roll the player makes.',
  'divine-smite': 'Extra damage per spell slot spent: the player rolls it.',
  'oath-spells': 'The oath spells are a spells effect on the subclass.',
  'aura-of-devotion': AURA,
  'aura-of-courage': AURA,
  'aura-improvements': 'The aura range table is on Aura of Protection.',
  'purity-of-spirit': 'A permanent protection from evil and good: the player applies it.',

  // Ranger.
  'natural-explorer-1-terrain-type': TEXT_CHOICE,
  'natural-explorer-2-terrain-types': TEXT_CHOICE,
  'natural-explorer-3-terrain-types': TEXT_CHOICE,
  'ranger-fighting-style-two-weapon-fighting': 'Adds the modifier to an off-hand attack, which has no attack line.',
  'hunters-prey-colossus-slayer': 'Extra damage under a condition: the player rolls it.',
  'hunters-prey-horde-breaker': 'An extra attack against a second target: the player makes it.',
  'defensive-tactics-escape-the-horde': OTHERS,
  'defensive-tactics-multiattack-defense': 'An AC bonus against one creature for a turn: the player applies it.',
  'hide-in-plain-sight': 'A Stealth bonus while camouflaged and still: the player applies it.',
  'superior-hunters-defense-evasion': 'Changes Dexterity save damage: nothing to calculate.',
  'feral-senses': 'Awareness of invisible creatures is no sense in the vocabulary.',
  'foe-slayer': 'A bonus against favored enemies only: the player applies it.',

  // Rogue.
  'thieves-cant': "Thieves' cant is no language entry in the SRD pack.",
  'fast-hands': 'Widens what Cunning Action can do: nothing to calculate.',
  'second-story-work': 'Climbing and jumping distance: nothing to calculate.',
  'rogue-evasion': 'Changes Dexterity save damage: nothing to calculate.',
  'reliable-talent': 'Treats low rolls as 10: a roll the player makes.',
  'use-magic-device': 'Ignores magic item requirements: nothing to calculate.',
  blindsense: 'Awareness of hidden creatures is no sense in the vocabulary.',
  'thiefs-reflexes': 'Two turns in the first round: nothing to calculate.',
  elusive: OTHERS,

  // Sorcerer.
  'sorcerous-restoration': 'The short-rest recovery from 20th level is on the sorcery points resource.',
  'metamagic-2': 'The Metamagic choice on metamagic-1 counts one more option from this level.',
  'metamagic-3': 'The Metamagic choice on metamagic-1 counts one more option from this level.',

  // Warlock.
  'dark-ones-blessing': 'Temporary hit points on a kill: the player adds them.',
  'eldritch-invocation-book-of-ancient-secrets': "Two 1st-level spells with the ritual tag: a spell choice can't ask for the tag.",
  'eldritch-invocation-eldritch-spear': 'Changes the range of eldritch blast; spells carry no range data to change.',
  'eldritch-invocation-eyes-of-the-rune-keeper': 'Reading all writing is no language entry.',
  'eldritch-invocation-repelling-blast': 'A push on hit: the player applies it.',
  'eldritch-invocation-voice-of-the-chain-master': 'Telepathy with the familiar: nothing to calculate.',
  'eldritch-invocation-thirsting-blade': 'A second attack with the pact weapon only; the attacks bonus counts for every weapon.',
  'eldritch-invocation-lifedrinker': 'Extra damage with the pact weapon only: the player adds it.',
  'eldritch-invocation-witch-sight': 'Seeing true forms is no sense in the vocabulary.',
  'fiendish-resilience': 'A resistance chosen after each rest: the player picks it.',

  // Wizard.
  'evocation-savant': 'Copying cost and time: nothing to calculate.',
  'sculpt-spells': 'Protects creatures from evocation spells: the player applies it.',
  'potent-cantrip': 'Half damage when the target saves: the save is rolled at the table.',
};

// Rows of scripts/srd/resources.md that get no resource effect, with the reason. The key is "Resource | Source",
// the source cut before a colon or a bracket.
export const TEXT_ONLY_RESOURCES: Readonly<Record<string, string>> = {
  'Relentless Rage | Barbarian 11': 'A save DC that rises with each use, not a count.',
  'Superior Inspiration | Bard 20': 'Gives back a use on initiative; no recovery happens on initiative.',
  'Perfect Self | Monk 20': 'Gives back ki on initiative; no recovery happens on initiative.',
  'Pact Magic slots | Warlock 1': 'Spell slots, tracked as pact slots, not as a resource.',
  'Charges | Nine Lives Stealer': 'The number of charges is rolled when the item is found.',
  'Wish charges | Luck Blade': 'The number of wishes is rolled when the item is found.',
  'Beads | Necklace of Fireballs': 'The number of beads is rolled when the item is found.',
  'Gems | Helm of Brilliance': 'The four gem counts are rolled when the item is found.',
  'Bead use | Necklace of Prayer Beads': 'The number and kinds of beads are rolled when the item is found.',
  'Stored energy | Rod of Absorption': 'A lifetime cap and a stored amount spent as slots: no count fits.',
  'Stored spells | Ring of Spell Storing': 'Holds specific spells, not a count.',
};
