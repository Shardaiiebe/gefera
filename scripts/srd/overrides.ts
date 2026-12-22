import type {
  BackgroundEntryV1,
  Fact,
  ItemEntryV1,
  SpellCount,
  SpellDamage,
  SpellEntry,
  SpellEntryV1,
  SpellHeal,
} from '@/domain/pack';
import type { Condition } from '@/rules/conditions';
import { sentenceCase, srdId } from './common.ts';
import type { ApiRef, RawMonster, RawSubclass } from './source.ts';

// SRD 5.1 page 69, Container Capacity, plus the cases and the quiver (pages 68-69): gear that holds gear.
export const GEAR_CONTAINERS: readonly string[] = [
  'backpack',
  'basket',
  'chest',
  'pouch',
  'sack',
  'case-crossbow-bolt',
  'case-map-or-scroll',
  'quiver',
];

interface MagicContainer {
  weightHundredths: number | null;
}

// SRD 5.1: Bag of Holding "weighs 15 pounds, regardless of its contents" (page 210), Handy Haversack "weighs 5
// pounds, regardless of its contents" (page 224), Portable Hole holds items in an extradimensional space (page 233).
export const MAGIC_CONTAINERS: Readonly<Record<string, MagicContainer>> = {
  'bag-of-holding': { weightHundredths: 1_500 },
  'handy-haversack': { weightHundredths: 500 },
  'portable-hole': { weightHundredths: null },
};

// Typos in the 5e-bits text that SRD 5.1 doesn't have (Bracers of Defense page 212, High Elf page 4, Spell Scroll
// page 242), fixed wherever they appear.
export const TYPO_FIXES: readonly (readonly [string, string])[] = [
  ['Wondous item', 'Wondrous item'],
  ['of your choice form the', 'of your choice from the'],
  [
    'If the casting is uninterrupted, the scroll is not lost.',
    'If the casting is interrupted, the scroll is not lost.',
  ],
];

// The figurine's 24 charges belong to the goat of traveling (SRD 5.1 page 222), not to every figurine.
export const NO_CHARGES: readonly string[] = ['figurine-of-wondrous-power'];

const DIVINE_DOMAIN = [
  'Choose one domain related to your deity, such as Life. Each domain is detailed at the end of the class description, and each one provides examples of gods associated with it. Your choice grants you domain spells and other features when you choose it at 1st level. It also grants you additional ways to use Channel Divinity when you gain that feature at 2nd level, and additional benefits at 6th, 8th, and 17th levels.',
];

// Description lines (before text conversion) that replace the 5e-bits text, keyed by entry id. Checked against
// srd51.txt; each replaces text that differs from SRD 5.1 in wording that matters.
export const TEXT_OVERRIDES: Readonly<Record<string, readonly string[]>> = {
  // SRD 5.1 page 75. 5e-bits capitalises glossary words and writes "close--quarters".
  [srdId('feat', 'grappler')]: [
    "You've developed the skills necessary to hold your own in close-quarters grappling. You gain the following benefits:",
    '- You have advantage on attack rolls against a creature you are grappling.',
    '- You can use your action to try to pin a creature grappled by you. To do so, make another grapple check. If you succeed, you and the creature are both restrained until the grapple ends.',
  ],
  // SRD 5.1 page 16. 5e-bits names domains outside the SRD and mentions another licence.
  [srdId('feature', 'divine-domain')]: DIVINE_DOMAIN,
  [srdId('feature', 'divine-domain-improvement-1')]: DIVINE_DOMAIN,
  [srdId('feature', 'divine-domain-improvement-2')]: DIVINE_DOMAIN,
  [srdId('feature', 'divine-domain-improvement-3')]: DIVINE_DOMAIN,
  [srdId('feature', 'divine-domain-improvement-4')]: DIVINE_DOMAIN,
  // Spells whose 5e-bits text is a loose rewording that changes the rules; SRD 5.1 text from the pages given.
  // Page 144.
  [srdId('spell', 'fire-shield')]: [
    'Thin and wispy flames wreathe your body for the duration, shedding bright light in a 10-foot radius and dim light for an additional 10 feet. You can end the spell early by using an action to dismiss it.',
    'The flames provide you with a warm shield or a chill shield, as you choose. The warm shield grants you resistance to cold damage, and the chill shield grants you resistance to fire damage.',
    'In addition, whenever a creature within 5 feet of you hits you with a melee attack, the shield erupts with flame. The attacker takes 2d8 fire damage from a warm shield, or 2d8 cold damage from a cold shield.',
  ],
  // Page 154.
  [srdId('spell', 'hold-monster')]: [
    'Choose a creature that you can see within range. The target must succeed on a Wisdom saving throw or be paralyzed for the duration. This spell has no effect on undead. At the end of each of its turns, the target can make another Wisdom saving throw. On a success, the spell ends on the target.',
    '***At Higher Levels.*** When you cast this spell using a spell slot of 6th level or higher, you can target one additional creature for each slot level above 5th. The creatures must be within 30 feet of each other when you target them.',
  ],
  // Page 161.
  [srdId('spell', 'magic-mouth')]: [
    "You implant a message within an object in range, a message that is uttered when a trigger condition is met. Choose an object that you can see and that isn't being worn or carried by another creature. Then speak the message, which must be 25 words or less, though it can be delivered over as long as 10 minutes. Finally, determine the circumstance that will trigger the spell to deliver your message.",
    "When that circumstance occurs, a magical mouth appears on the object and recites the message in your voice and at the same volume you spoke. If the object you chose has a mouth or something that looks like a mouth (for example, the mouth of a statue), the magical mouth appears there so that the words appear to come from the object's mouth. When you cast this spell, you can have the spell end after it delivers its message, or it can remain and repeat its message whenever the trigger occurs.",
    'The triggering circumstance can be as general or as detailed as you like, though it must be based on visual or audible conditions that occur within 30 feet of the object. For example, you could instruct the mouth to speak when any creature moves within 30 feet of the object or when a silver bell rings within 30 feet of it.',
  ],
  // Page 177.
  [srdId('spell', 'see-invisibility')]: [
    'For the duration, you see invisible creatures and objects as if they were visible, and you can see into the Ethereal Plane. Ethereal creatures and objects appear ghostly and translucent.',
  ],
  // Pages 178-179.
  [srdId('spell', 'shatter')]: [
    'A sudden loud ringing noise, painfully intense, erupts from a point of your choice within range. Each creature in a 10-foot-radius sphere centered on that point must make a Constitution saving throw. A creature takes 3d8 thunder damage on a failed save, or half as much damage on a successful one. A creature made of inorganic material such as stone, crystal, or metal has disadvantage on this saving throw.',
    "A nonmagical object that isn't being worn or carried also takes the damage if it's in the spell's area.",
    '***At Higher Levels.*** When you cast this spell using a spell slot of 3rd level or higher, the damage increases by 1d8 for each slot level above 2nd.',
  ],
  // Page 242, Spell Scroll table: a 6th-level scroll has save DC 17 and attack bonus +9 (5e-bits has 18 and +10).
  [srdId('magic-item', 'spell-scroll-6th')]: [
    "A spell scroll bears the words of a single spell, written in a mystical cipher. If the spell is on your class's spell list, you can read the scroll and cast its spell without providing any material components. Otherwise, the scroll is unintelligible. Casting the spell by reading the scroll requires the spell's normal casting time. Once the spell is cast, the words on the scroll fade, and it crumbles to dust. If the casting is interrupted, the scroll is not lost.",
    "If the spell is on your class's spell list but of a higher level than you can normally cast, you must make an ability check using your spellcasting ability to determine whether you cast it successfully. The DC equals 10 + the spell's level. On a failed check, the spell disappears from the scroll with no other effect.",
    "This scroll contains a 6th level spell. The spell's saving throw is 17 and the attack bonus is +9.",
    'A wizard spell on a spell scroll can be copied just as spells in spellbooks can be copied. When a spell is copied from a spell scroll, the copier must succeed on an Intelligence (Arcana) check with a DC equal to 16. If the check succeeds, the spell is successfully copied. Whether the check succeeds or fails, the spell scroll is destroyed.',
  ],
  // Page 191.
  [srdId('spell', 'water-breathing')]: [
    'This spell grants up to ten willing creatures you can see within range the ability to breathe underwater until the spell ends. Affected creatures also retain their normal mode of respiration.',
  ],
};

// Material components of the spells above, from the same SRD 5.1 pages.
export const MATERIAL_OVERRIDES: Readonly<Record<string, string>> = {
  'fire-shield': 'A bit of phosphorus or a firefly.',
  'hold-monster': 'A small, straight piece of iron.',
  'magic-mouth': 'A small bit of honeycomb and jade dust worth at least 10 gp, which the spell consumes.',
  'see-invisibility': 'A pinch of talc and a small sprinkling of powdered silver.',
  shatter: 'A chip of mica.',
  'water-breathing': 'A short reed or piece of straw.',
};

const NO_ARCHETYPE_NOTE = [['Additional archetypes are available in the original source material. ', '']] as const;

// Phrases in the 5e-bits text that differ from SRD 5.1 in a rule or by a typo, replaced in the converted text of the
// entry. Each must occur in its entry. SRD 5.1 pages given per entry.
export const TEXT_PATCHES: Readonly<Record<string, readonly (readonly [string, string])[]>> = {
  // Page 4.
  [srdId('feature', 'halfling-brave')]: [['advantage on saving throw against', 'advantage on saving throws against']],
  // Page 7.
  [srdId('feature', 'half-orc-relentless-endurance')]: [['instead. you cannot use', "instead. You can't use"]],
  // Page 40. 5e-bits points to books outside the SRD.
  [srdId('feature', 'roguish-archetype')]: NO_ARCHETYPE_NOTE,
  [srdId('feature', 'roguish-archetype-improvement-1')]: NO_ARCHETYPE_NOTE,
  [srdId('feature', 'roguish-archetype-improvement-2')]: NO_ARCHETYPE_NOTE,
  [srdId('feature', 'roguish-archetype-improvement-3')]: NO_ARCHETYPE_NOTE,
  // Page 44.
  [srdId('feature', 'flexible-casting-converting-spell-slot')]: [["the slot's level..", "the slot's level."]],
  // Page 122.
  [srdId('spell', 'blight')]: [['5th level of higher', '5th level or higher']],
  // Page 126.
  [srdId('spell', 'compulsion')]: [
    ['It can take any action before it moves.', 'It can take its action before it moves.'],
  ],
  // Page 138.
  [srdId('spell', 'druidcraft')]: [
    ['make a flower bloom', 'make a flower blossom'],
    ['the faint order of skunk', 'the faint odor of skunk'],
  ],
  // Page 140.
  [srdId('spell', 'entangle')]: [['starting form a point', 'starting from a point']],
  // Page 143.
  [srdId('spell', 'find-familiar')]: [['you use your action modifier', 'you use your attack modifier']],
  // Page 146.
  [srdId('spell', 'floating-disk')]: [['If can move across', 'It can move across']],
  // Page 152.
  [srdId('spell', 'hallow')]: [['such as ores or trolls', 'such as orcs or trolls']],
  // Page 154.
  [srdId('spell', 'hideous-laughter')]: [['The target had advantage', 'The target has advantage']],
  // Page 160.
  [srdId('spell', 'longstrider')]: [['for each spell slot above 1st', 'for each slot level above 1st']],
  [srdId('spell', 'magic-circle')]: [['runes appear whenever the cylinder', 'runes appear wherever the cylinder']],
  // Page 164.
  [srdId('spell', 'mending')]: [
    ['such as a broken key,', 'such as a broken chain link, two halves of a broken key,'],
    ['no longer than 1 foot', 'no larger than 1 foot'],
  ],
  // Page 166.
  [srdId('spell', 'moonbeam')]: [['increases by 1dl0', 'increases by 1d10']],
  // Page 167.
  [srdId('spell', 'phantasmal-killer')]: [
    ["At the start of each of the target's turns", "At the end of each of the target's turns"],
  ],
  // Page 169.
  [srdId('spell', 'polymorph')]: [
    [
      'A shapechanger automatically succeeds on this saving throw.',
      'The spell has no effect on a shapechanger or a creature with 0 hit points.',
    ],
  ],
  // Page 182.
  [srdId('spell', 'spike-growth')]: [
    ['is cast can make a Wisdom (Perception) check', 'is cast must make a Wisdom (Perception) check'],
  ],
  // Page 188.
  [srdId('spell', 'true-polymorph')]: [
    ['the transformation becomes permanent.', 'the transformation lasts until it is dispelled.'],
    [
      "Shapechangers aren't affected by this spell.",
      'This spell has no effect on a shapechanger or a creature with 0 hit points.',
    ],
  ],
  // Page 192.
  [srdId('spell', 'weird')]: [
    [
      "At the start of each of the frightened creature's turns",
      "At the end of each of the frightened creature's turns",
    ],
  ],
  // Page 211.
  [srdId('magic-item', 'berserker-axe')]: [['your hit points maximum', 'your hit point maximum']],
};

type SpellFields = Partial<Pick<SpellEntryV1, 'castingTime' | 'range' | 'duration'>>;

// Casting times, ranges and durations as SRD 5.1 writes them, keyed by spell slug, with the page. 5e-bits drops the
// reaction triggers and the area after "Self", and shortens some durations.
export const SPELL_FIELD_OVERRIDES: Readonly<Record<string, SpellFields>> = {
  'antilife-shell': { range: 'Self (10-foot radius)' }, // 116
  'antimagic-field': { range: 'Self (10-foot-radius sphere)' }, // 117
  'burning-hands': { range: 'Self (15-foot cone)' }, // 123
  'color-spray': { range: 'Self (15-foot cone)' }, // 125
  'cone-of-cold': { range: 'Self (60-foot cone)' }, // 127
  'control-weather': { range: 'Self (5-mile radius)' }, // 131
  counterspell: {
    castingTime: '1 reaction, which you take when you see a creature within 60 feet of you casting a spell',
  }, // 131
  etherealness: { duration: 'Up to 8 hours' }, // 140
  fear: { range: 'Self (30-foot cone)' }, // 142
  'feather-fall': {
    castingTime: '1 reaction, which you take when you or a creature within 60 feet of you falls',
  }, // 142
  'globe-of-invulnerability': { range: 'Self (10-foot radius)' }, // 149
  'glyph-of-warding': { duration: 'Until dispelled or triggered' }, // 149
  'gust-of-wind': { range: 'Self (60-foot line)' }, // 152
  'hellish-rebuke': {
    castingTime:
      '1 reaction, which you take in response to being damaged by a creature within 60 feet of you that you can see',
  }, // 154
  'lightning-bolt': { range: 'Self (100-foot line)' }, // 159
  'plant-growth': { castingTime: '1 action or 8 hours' }, // 169
  prestidigitation: { duration: 'Up to 1 hour' }, // 170
  'prismatic-spray': { range: 'Self (60-foot cone)' }, // 170
  shield: {
    castingTime: '1 reaction, which you take when you are hit by an attack or targeted by the magic missile spell',
  }, // 179
  'speak-with-plants': { range: 'Self (30-foot radius)' }, // 181
  'spirit-guardians': { range: 'Self (15-foot radius)' }, // 182
  sunbeam: { range: 'Self (60-foot line)' }, // 184
  symbol: { duration: 'Until dispelled or triggered' }, // 184
  thaumaturgy: { duration: 'Up to 1 minute' }, // 187
  thunderwave: { range: 'Self (15-foot cube)' }, // 187
  'tiny-hut': { range: 'Self (10-foot-radius hemisphere)' }, // 187
};

// The spell attack and the target's save where 5e-bits' `attack_type` and `dc` differ from the SRD 5.1 spell text,
// keyed by spell slug; `{}` is neither a spell attack nor a save of the target.
export const SPELL_HIT_OVERRIDES: Readonly<Record<string, Pick<SpellEntry, 'attack' | 'save'>>> = {
  // "Each creature within 5 feet of that point must make a Dexterity saving throw. A creature takes 3d10 lightning
  // damage on a failed save, or half as much damage on a successful one."
  'call-lightning': { save: { ability: 'dex', success: 'half' } },
  // "You can use your action to make a melee spell attack with the fiery blade."
  'flame-blade': { attack: 'melee' },
  // "Any creature that ends its turn within 5 feet of the sphere must make a Dexterity saving throw. The creature takes
  // 2d6 fire damage on a failed save, or half as much damage on a successful one."
  'flaming-sphere': { save: { ability: 'dex', success: 'half' } },
  // "Make a ranged spell attack for each ray."
  'scorching-ray': { attack: 'ranged' },
  // "Make a melee spell attack for the hand using your game statistics. On a hit, the target takes 4d8 force damage."
  'arcane-hand': { attack: 'melee' },
  // "The next time you hit a creature with a weapon attack before this spell ends, ... The attack deals an extra 2d6
  // radiant damage to the target"
  'branding-smite': { attack: 'weapon' },
  // "Until the spell ends, your weapon attacks deal an extra 1d4 radiant damage on a hit."
  'divine-favor': { attack: 'weapon' },
  // "you deal an extra 1d6 damage to the target whenever you hit it with a weapon attack"
  'hunters-mark': { attack: 'weapon' },
  // "It must succeed on a Wisdom saving throw or be charmed by you for the duration.", as dominate beast and dominate
  // monster.
  'dominate-person': { save: { ability: 'wis', success: 'none' } },
  // "When you cast this spell, make a DC 15 Intelligence saving throw": the caster's own save.
  'contact-other-plane': {},
  // "If the creature tries to use teleportation or interplanar travel to do so, it must first succeed on a Charisma
  // saving throw": a save to cross the circle, not against the spell.
  'magic-circle': {},
  // "As your action, make a melee spell attack against a celestial, an elemental, a fey, a fiend, or an undead you can
  // reach. ... The creature must succeed on a Charisma saving throw or be sent back to its home plane".
  'dispel-evil-and-good': { attack: 'melee', save: { ability: 'cha' } },
  // 5e-bits gives these no `dc`.
  // "the creature must succeed on a Wisdom saving throw or become frightened."
  'antipathy-sympathy': { save: { ability: 'wis', success: 'none' } },
  // "each creature on the ground in the area must make a Dexterity saving throw. On a failed save, the creature is
  // knocked prone."
  earthquake: { save: { ability: 'dex', success: 'none' } },
  // "The attacker must succeed on a Constitution saving throw or be blinded until the spell ends."
  'holy-aura': { save: { ability: 'con', success: 'none' } },
  // "An unwilling creature that succeeds on a Constitution saving throw is unaffected."
  levitate: { save: { ability: 'con', success: 'none' } },
  // "An unwilling target can make a Charisma saving throw, and if it succeeds, it is unaffected by this spell."
  seeming: { save: { ability: 'cha', success: 'none' } },
  // "it must make a Dexterity saving throw. On a failed save, it falls prone."
  'sleet-storm': { save: { ability: 'dex', success: 'none' } },
  // "it must make a Wisdom saving throw. On a failed save, the creature takes 3d8 radiant damage ... On a successful
  // save, the creature takes half as much damage."
  'spirit-guardians': { save: { ability: 'wis', success: 'half' } },
  // "An unwilling creature can make a Wisdom saving throw, and if it succeeds, it isn't affected by this spell."
  'true-polymorph': { save: { ability: 'wis', success: 'none' } },
  // "must make a Dexterity saving throw. On a failed save, the creature is restrained"
  web: { save: { ability: 'dex', success: 'none' } },
  // "must make a Charisma saving throw. On a failed save, a creature can't speak a deliberate lie while in the radius."
  'zone-of-truth': { save: { ability: 'cha', success: 'none' } },
};

// Spell damage that replaces 5e-bits' (or `null`: the spell gets none), keyed by spell slug.
export const SPELL_DAMAGE_OVERRIDES: Readonly<Record<string, SpellDamage | null>> = {
  // "you and any creature traveling with you each take 4d6 force damage": a mishap, not damage the spell deals.
  'dimension-door': null,
  // "2d8 fire damage from a warm shield, or 2d8 cold damage from a cold shield": the type is the caster's pick.
  'fire-shield': null,
  // "the fire damage or the radiant damage (your choice) increases by 1d6": 5e-bits writes "4d6 OR 5d6" from 6th,
  // which is no one roll, so only the 5th-level damage is kept.
  'flame-strike': {
    rolls: [
      { type: 'fire', atSlotLevel: { 5: '4d6' } },
      { type: 'radiant', atSlotLevel: { 5: '4d6' } },
    ],
  },
  // "A dart deals 1d4 + 1 force damage to its target": each dart's, the darts are in SPELL_COUNT_OVERRIDES.
  'magic-missile': { rolls: [{ type: 'force', atSlotLevel: { 1: '1d4 + 1' } }] },
  // 5e-bits gives only the spell's own level of these.
  // "the damage increases by 3d6 for each slot level above 6th."
  disintegrate: { rolls: [{ type: 'force', atSlotLevel: { 6: '10d6 + 40', 7: '13d6 + 40', 8: '16d6 + 40', 9: '19d6 + 40' } }] },
  // "the damage increases by 1d6 for each slot level above 6th."
  'freezing-sphere': { rolls: [{ type: 'cold', atSlotLevel: { 6: '10d6', 7: '11d6', 8: '12d6', 9: '13d6' } }] },
  // "the damage increases by 1d10 for each slot level above 4th."
  'phantasmal-killer': {
    rolls: [{ type: 'psychic', atSlotLevel: { 4: '4d10', 5: '5d10', 6: '6d10', 7: '7d10', 8: '8d10', 9: '9d10' } }],
  },
  // "the damage increases by 1d8 for each slot level above 4th."
  'wall-of-fire': { rolls: [{ type: 'fire', atSlotLevel: { 4: '5d8', 5: '6d8', 6: '7d8', 7: '8d8', 8: '9d8', 9: '10d8' } }] },
  // 5e-bits gives these none.
  // Clenched Fist: "the target takes 4d8 force damage" and "the damage from the clenched fist option increases by 2d8
  // ... for each slot level above 5th."
  'arcane-hand': { rolls: [{ type: 'force', atSlotLevel: { 5: '4d8', 6: '6d8', 7: '8d8', 8: '10d8', 9: '12d8' } }] },
  // "you deal an extra 1d6 damage to the target": the weapon's damage type, which the spell doesn't name.
  'hunters-mark': { rolls: [{ type: 'damage', atSlotLevel: { 1: '1d6' } }] },
  // "the creature takes 3d8 radiant damage (if you are good or neutral) or 3d8 necrotic damage (if you are evil)" and
  // "the damage increases by 1d8 for each slot level above 3rd.": one roll whose type names both.
  'spirit-guardians': {
    rolls: [{ type: 'radiant or necrotic', atSlotLevel: { 3: '3d8', 4: '4d8', 5: '5d8', 6: '6d8', 7: '7d8', 8: '8d8', 9: '9d8' } }],
  },
  // "it must succeed on a Wisdom saving throw or take 4d10 psychic damage."
  weird: { rolls: [{ type: 'psychic', atSlotLevel: { 9: '4d10' } }] },
};

// How many beams, darts or rays a spell makes, which 5e-bits doesn't give, keyed by spell slug.
export const SPELL_COUNT_OVERRIDES: Readonly<Record<string, SpellCount>> = {
  // "The spell creates more than one beam when you reach higher levels: two beams at 5th level, three beams at 11th
  // level, and four beams at 17th level."
  'eldritch-blast': { noun: 'beam', atCharacterLevel: { 1: 1, 5: 2, 11: 3, 17: 4 } },
  // "You create three glowing darts of magical force." and "the spell creates one more dart for each slot level above
  // 1st."
  'magic-missile': { noun: 'dart', atSlotLevel: { 1: 3, 2: 4, 3: 5, 4: 6, 5: 7, 6: 8, 7: 9, 8: 10, 9: 11 } },
  // "You create three rays of fire" and "you create one additional ray for each slot level above 2nd."
  'scorching-ray': { noun: 'ray', atSlotLevel: { 2: 3, 3: 4, 4: 5, 5: 6, 6: 7, 7: 8, 8: 9, 9: 10 } },
};

// What 5e-bits' `heal_at_slot_level` is where it isn't hit points regained (or `null`: no healing line), keyed by
// spell slug.
export const SPELL_HEAL_OVERRIDES: Readonly<Record<string, SpellHeal['kind'] | null>> = {
  // "Each target's hit point maximum and current hit points increase by 5 for the duration."
  aid: 'maximum',
  // "you gain 1d4 + 4 temporary hit points for the duration."
  'false-life': 'temporary',
  // "You restore up to 700 hit points, divided as you choose among any number of creatures": no one creature's roll.
  'mass-heal': null,
};

// The conditions a spell causes, helpful ones too, as its SRD 5.1 text names them, keyed by spell slug. A condition
// from one of the spell's options counts (blindness/deafness, contagion's diseases, symbol's glyphs); one the spell
// ends or prevents, or that falls on the caster as a cost (mislead's senses), doesn't.
export const SPELL_CONDITIONS: Readonly<Record<string, Condition[]>> = {
  // "the beast must succeed on a Wisdom saving throw or be charmed by you"
  'animal-friendship': ['charmed'],
  // "the creature must succeed on a Wisdom saving throw or become frightened."
  'antipathy-sympathy': ['frightened'],
  // "The awakened beast or plant is charmed by you for 30 days"
  awaken: ['charmed'],
  // "While there, the target is incapacitated."
  banishment: ['incapacitated'],
  // "take 3d6 bludgeoning damage and be restrained by the tentacles"
  'black-tentacles': ['restrained'],
  // "If it fails, the target is either blinded or deafened (your choice) for the duration."
  'blindness-deafness': ['blinded', 'deafened'],
  // "If it fails the saving throw, it is charmed by you"
  'charm-person': ['charmed'],
  // "each creature affected by this spell is blinded until the spell ends."
  'color-spray': ['blinded'],
  // "Grovel. The target falls prone and then ends its turn."
  command: ['prone'],
  // Blinding Sickness: "and is blinded."; Slimy Doom: "whenever the creature takes damage, it is stunned"
  contagion: ['blinded', 'stunned'],
  // "deafened for 1 minute ... blinded, deafened, and stunned for 1 hour"
  'divine-word': ['blinded', 'deafened', 'stunned'],
  // "It must succeed on a Wisdom saving throw or be charmed by you for the duration."
  'dominate-beast': ['charmed'],
  'dominate-monster': ['charmed'],
  'dominate-person': ['charmed'],
  // "On a failed save, the creature is knocked prone."
  earthquake: ['prone'],
  // "must succeed on a Strength saving throw or be restrained by the entangling plants"
  entangle: ['restrained'],
  // Asleep: "The target falls unconscious."; Panicked: "The target is frightened of you."
  eyebite: ['frightened', 'unconscious'],
  // "must succeed on a Wisdom saving throw or drop whatever it is holding and become frightened"
  fear: ['frightened'],
  // "On a failed save, it is restrained" and "subjected to the petrified condition for the duration."
  'flesh-to-stone': ['petrified', 'restrained'],
  // "it must succeed on a Wisdom saving throw or become charmed by you for the duration."
  geas: ['charmed'],
  // "must succeed on a Dexterity saving throw or fall prone."
  grease: ['prone'],
  // "You or a creature you touch becomes invisible until the spell ends."
  'greater-invisibility': ['invisible'],
  // Fear: "Affected creatures are frightened while in the area."
  hallow: ['frightened'],
  // "must succeed on a Wisdom saving throw or fall prone, becoming incapacitated"
  'hideous-laughter': ['incapacitated', 'prone'],
  // "The target must succeed on a Wisdom saving throw or be paralyzed for the duration."
  'hold-monster': ['paralyzed'],
  'hold-person': ['paralyzed'],
  // "The attacker must succeed on a Constitution saving throw or be blinded until the spell ends."
  'holy-aura': ['blinded'],
  // "the creature becomes charmed for the duration. While charmed by this spell, the creature is incapacitated"
  'hypnotic-pattern': ['charmed', 'incapacitated'],
  // Chaining: "The target is restrained until the spell ends"
  imprisonment: ['restrained'],
  // "A creature you touch becomes invisible until the spell ends."
  invisibility: ['invisible'],
  // "You become invisible at the same time that an illusory double of you appears"
  mislead: ['invisible'],
  // "the target becomes charmed by you for the duration. The charmed target is incapacitated"
  'modify-memory': ['charmed', 'incapacitated'],
  // "On a failed save, the target becomes frightened for the duration."
  'phantasmal-killer': ['frightened'],
  // "If the target has 150 hit points or fewer, it is stunned."
  'power-word-stun': ['stunned'],
  // Indigo: "the target is restrained" and "subjected to the petrified condition"; Violet: "the target is blinded."
  'prismatic-spray': ['blinded', 'petrified', 'restrained'],
  // "must succeed on a Constitution saving throw or become blinded", Indigo: "the creature is restrained" and
  // "subjected to the petrified condition"
  'prismatic-wall': ['blinded', 'petrified', 'restrained'],
  // "it becomes invisible and can't be targeted by divination spells"
  sequester: ['invisible'],
  // "creatures are deafened while entirely inside it."
  silence: ['deafened'],
  // "each creature affected by this spell falls unconscious until the spell ends"
  sleep: ['unconscious'],
  // "On a failed save, it falls prone."
  'sleet-storm': ['prone'],
  // "a creature takes 2d6 thunder damage and becomes deafened for 5 minutes."
  'storm-of-vengeance': ['deafened'],
  // "a creature takes 6d8 radiant damage and is blinded until your next turn."
  sunbeam: ['blinded'],
  // "a creature takes 12d6 radiant damage and is blinded for 1 minute."
  sunburst: ['blinded'],
  // Fear: "becomes frightened for 1 minute"; Pain: "becomes incapacitated"; Sleep: "falls unconscious"; Stunning:
  // "becomes stunned for 1 minute"
  symbol: ['frightened', 'incapacitated', 'stunned', 'unconscious'],
  // "Until the end of your next turn, the creature is restrained in your telekinetic grip."
  telekinesis: ['restrained'],
  // "On a failed save, the creature is restrained as long as it remains in the webs"
  web: ['restrained'],
  // "On a failed save, a creature becomes frightened for the duration."
  weird: ['frightened'],
};

type ItemFields = Partial<Pick<ItemEntryV1, 'value' | 'weightHundredths' | 'bundle'>>;

// Gear numbers as the SRD 5.1 equipment tables give them, keyed by item slug.
export const ITEM_OVERRIDES: Readonly<Record<string, ItemFields>> = {
  // Page 69, Adventuring Gear: "Caltrops (bag of 20) 1 gp 2 lb." and "Spikes, iron (10) 1 gp 5 lb."
  caltrops: { value: { amount: 1, coin: 'gp' }, weightHundredths: 200, bundle: 20 },
  'spike-iron': { value: { amount: 1, coin: 'gp' }, weightHundredths: 500, bundle: 10 },
  // Page 71: barding costs four times the armor, and ring mail costs 30 gp (page 64).
  'barding-ring-mail': { value: { amount: 120, coin: 'gp' } },
  // Page 72, Tack, Harness, and Drawn Vehicles: "Exotic 60 gp 40 lb."
  'saddle-exotic': { weightHundredths: 4_000 },
};

// SRD 5.1 page 44, Metamagic: Twinned Spell is one of the Metamagic options; 5e-bits gives it no parent.
export const FEATURE_PARENTS: Readonly<Record<string, ApiRef>> = {
  'metamagic-twinned-spell': { index: 'metamagic-1', name: 'Metamagic' },
};

// SRD 5.1 page 17, Life Domain: Supreme Healing is the domain's 17th-level feature; 5e-bits gives it no subclass.
export const FEATURE_SUBCLASSES: Readonly<Record<string, ApiRef>> = {
  'supreme-healing': { index: 'life', name: 'Life' },
};

// The SRD 5.1 headings of features that 5e-bits names after their first level's numbers, while the first row holds
// the feature for every level (its per-level effects, or the base text the later rows improve). The slugs stay,
// since characters and the PHB pack link to them.
export const FEATURE_NAMES: Readonly<Record<string, string>> = {
  'brutal-critical-1-die': 'Brutal Critical', // 9
  'bardic-inspiration-d6': 'Bardic Inspiration', // 12
  'song-of-rest-d6': 'Song of Rest', // 12
  'channel-divinity-1-rest': 'Channel Divinity', // 16
  'destroy-undead-cr-1-2-or-below': 'Destroy Undead', // 17
  'wild-shape-cr-1-4-or-below-no-flying-or-swim-speed': 'Wild Shape', // 20
  'action-surge-1-use': 'Action Surge', // 25
  'indomitable-1-use': 'Indomitable', // 25
  'favored-enemy-1-type': 'Favored Enemy', // 35
  'natural-explorer-1-terrain-type': 'Natural Explorer', // 36
};

// SRD 5.1 page 44, Metamagic: two options at 3rd and "another one at 10th and 17th level". The 3rd-level feature
// offers its children with a count per class level, so options another pack adds under it are offered at 10th and
// 17th too, and the 10th- and 17th-level features make no choice of their own. 5e-bits' metamagic_known column gives
// the fourth at 16th.
export const OPTION_COUNTS: Readonly<Record<string, readonly number[]>> = {
  'metamagic-1': [0, 0, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4],
};

export const FOLDED_OPTIONS: readonly string[] = ['metamagic-2', 'metamagic-3'];

// SRD 5.1 page 17, Life Domain Spells: 7th level is death ward and guardian of faith; 5e-bits lists only death ward.
export const SUBCLASS_SPELL_ADDITIONS: Readonly<Record<string, NonNullable<RawSubclass['spells']>>> = {
  life: [
    {
      prerequisites: [{ index: 'cleric-7', type: 'level', name: 'Cleric 7' }],
      spell: { index: 'guardian-of-faith', name: 'Guardian of Faith' },
    },
  ],
};

interface BackgroundOverride {
  equipmentFact: Fact;
  startingEquipment: BackgroundEntryV1['startingEquipment'];
}

// SRD 5.1 page 61, Acolyte. 5e-bits leaves out the prayer book, the incense and the vestments.
export const BACKGROUND_OVERRIDES: Readonly<Record<string, BackgroundOverride>> = {
  acolyte: {
    equipmentFact: {
      label: 'Equipment',
      value:
        'A holy symbol (a gift to you when you entered the priesthood), a prayer book or prayer wheel, 5 sticks of incense, vestments, a set of common clothes, and a pouch containing 15 gp',
    },
    startingEquipment: [
      { name: 'Holy symbol', item: null, quantity: 1 },
      { name: 'Prayer book or prayer wheel', item: null, quantity: 1 },
      { name: 'Stick of incense', item: null, quantity: 5 },
      { name: 'Vestments', item: 'vestments', quantity: 1 },
      { name: 'Clothes, common', item: 'clothes-common', quantity: 1 },
      { name: 'Pouch', item: 'pouch', quantity: 1 },
    ],
  },
};

const NONMAGICAL = 'bludgeoning, piercing, and slashing from nonmagical attacks';
const perception = (value: number): RawMonster['proficiencies'][number] => ({
  value,
  proficiency: { index: 'skill-perception', name: 'Skill: Perception' },
});
const conditions = (...names: string[]): ApiRef[] => names.map((name) => ({ index: name, name: sentenceCase(name) }));
const SWARM_CONDITION_IMMUNITIES = conditions('charmed', 'frightened', 'grappled', 'paralyzed', 'petrified', 'prone', 'restrained', 'stunned');

// 5e-bits monster fields that differ from the SRD 5.1 stat block, keyed by monster slug, with the page. Each replaces
// the whole field. The elementals, imp and quasit resist "nonmagical attacks", which 5e-bits writes as "nonmagical
// weapons". The swarm of centipedes' rule for a creature at 0 hit points is a trait of its own; 5e-bits puts it under
// Bites, and SRD 5.1 gives it no name (Variant: Insect Swarms, page 391).
export const CREATURE_OVERRIDES: Readonly<Record<string, Partial<RawMonster>>> = {
  'air-elemental': { damage_resistances: ['lightning', 'thunder', NONMAGICAL] }, // page 305
  'black-bear': { proficiencies: [perception(3)] }, // page 367
  crocodile: { speed: { walk: '20 ft.', swim: '30 ft.' } }, // page 370
  'earth-elemental': { damage_resistances: [NONMAGICAL] }, // page 306
  'fire-elemental': { damage_resistances: [NONMAGICAL] }, // page 306
  'giant-eagle': { languages: "Giant Eagle, understands Common and Auran but can't speak them" }, // page 375
  'giant-elk': { languages: "Giant Elk, understands Common, Elvish, and Sylvan but can't speak them" }, // page 375
  'giant-goat': { armor_class: [{ type: 'natural', value: 11 }] }, // page 376
  'giant-owl': { languages: "Giant Owl, understands Common, Elvish, and Sylvan but can't speak them" }, // page 377
  'giant-wasp': { speed: { walk: '10 ft.', fly: '50 ft.' } }, // page 380
  'hunter-shark': {
    armor_class: [{ type: 'natural', value: 12 }],
    senses: { blindsight: '30 ft.', passive_perception: 12 },
  }, // page 382
  imp: { subtype: 'devil, shapechanger', damage_resistances: ['cold', `${NONMAGICAL} that aren't silvered`] }, // page 277
  quasit: { subtype: 'demon, shapechanger', damage_resistances: ['cold', 'fire', 'lightning', NONMAGICAL] }, // page 273
  spider: { senses: { darkvision: '30 ft.', passive_perception: 10 } }, // page 389
  'swarm-of-centipedes': {
    special_abilities: [
      {
        name: 'Swarm',
        desc: "The swarm can occupy another creature's space and vice versa, and the swarm can move through any opening large enough for a Tiny insect. The swarm can't regain hit points or gain temporary hit points.",
      },
      {
        name: 'Venom',
        desc: 'A creature reduced to 0 hit points by a swarm of centipedes is stable but poisoned for 1 hour, even after regaining hit points, and paralyzed while poisoned in this way.',
      },
    ],
  }, // page 391
  'swarm-of-ravens': { proficiencies: [perception(5)] }, // page 391
  'swarm-of-spiders': { condition_immunities: SWARM_CONDITION_IMMUNITIES }, // page 389
  'water-elemental': { damage_resistances: ['acid', NONMAGICAL] }, // page 307
};

// Phrases in a 5e-bits monster's action names and text that differ from SRD 5.1, keyed by monster slug. Each must
// occur.
export const CREATURE_TEXT_PATCHES: Readonly<Record<string, readonly (readonly [string, string])[]>> = {
  quasit: [['Claw (Bite in Beast Form)', 'Claws (Bite in Beast Form)']], // page 273
  'swarm-of-centipedes': [
    [
      '\nA creature reduced to 0 hit points by a swarm of centipedes is stable but poisoned for 1 hour, even after regaining hit points, and paralyzed while poisoned in this way.',
      '',
    ],
  ], // page 391
  weasel: [['reach 5 ft., one creature.', 'reach 5 ft., one target.']], // page 392
};
