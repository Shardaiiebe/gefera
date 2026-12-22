import type { Effect, WeaponData } from '@/domain/effects';
import type { Ability } from '@/rules/abilities';
import { action, advantage, DAWN, DAWN_ENTERED, disadvantage, fixed, LONG_REST, MANUAL, resource } from '../map/effects.ts';

// Magic item effects of SRD 5.1 (pages 206-253), keyed by magic item slug. They apply while the item is equipped
// and, when it needs attunement, attuned. Everything else about an item stays in its text.

export interface MagicItemBase {
  item: string;
  bonus: number;
  damageType?: string;
  properties?: WeaponData['properties'];
  reach?: { normal: number; long: number };
}

// Magic weapons and armour made from one kind of item ("Weapon (dagger)", "Armor (plate)", a staff that "can be
// wielded as a magic quarterstaff"): their weapon or armour data is the base item's, with the item's own +N. Items of
// "any sword" or "light, medium, or heavy" armour have no base; their +N is a `thisItem` bonus effect instead.
export const MAGIC_ITEM_BASES: Readonly<Record<string, MagicItemBase>> = {
  'animated-shield': { item: 'shield', bonus: 0 },
  'armor-of-invulnerability': { item: 'plate-armor', bonus: 0 },
  'armor-of-vulnerability': { item: 'plate-armor', bonus: 0 },
  'arrow-catching-shield': { item: 'shield', bonus: 0 },
  'dagger-of-venom': { item: 'dagger', bonus: 1 },
  'demon-armor': { item: 'plate-armor', bonus: 1 },
  'dragon-scale-mail': { item: 'scale-mail', bonus: 1 },
  'dragon-scale-mail-black': { item: 'scale-mail', bonus: 1 },
  'dragon-scale-mail-blue': { item: 'scale-mail', bonus: 1 },
  'dragon-scale-mail-brass': { item: 'scale-mail', bonus: 1 },
  'dragon-scale-mail-bronze': { item: 'scale-mail', bonus: 1 },
  'dragon-scale-mail-copper': { item: 'scale-mail', bonus: 1 },
  'dragon-scale-mail-gold': { item: 'scale-mail', bonus: 1 },
  'dragon-scale-mail-green': { item: 'scale-mail', bonus: 1 },
  'dragon-scale-mail-red': { item: 'scale-mail', bonus: 1 },
  'dragon-scale-mail-silver': { item: 'scale-mail', bonus: 1 },
  'dragon-scale-mail-white': { item: 'scale-mail', bonus: 1 },
  'dwarven-plate': { item: 'plate-armor', bonus: 2 },
  // Page 220: "It has the thrown property with a normal range of 20 feet and a long range of 60 feet."
  'dwarven-thrower': { item: 'warhammer', bonus: 3, properties: ['thrown'], reach: { normal: 20, long: 60 } },
  'elven-chain': { item: 'chain-shirt', bonus: 1 },
  'glamoured-studded-leather-armor': { item: 'studded-leather-armor', bonus: 1 },
  'hammer-of-thunderbolts': { item: 'maul', bonus: 1 },
  'javelin-of-lightning': { item: 'javelin', bonus: 0 },
  'mace-of-disruption': { item: 'mace', bonus: 0 },
  'mace-of-smiting': { item: 'mace', bonus: 1 },
  'mace-of-terror': { item: 'mace', bonus: 0 },
  oathbow: { item: 'longbow', bonus: 0 },
  'plate-armor-of-etherealness': { item: 'plate-armor', bonus: 0 },
  // Page 240: the rod "functions as a magic mace that grants a +3 bonus"; its other forms stay text.
  'rod-of-lordly-might': { item: 'mace', bonus: 3 },
  'scimitar-of-speed': { item: 'scimitar', bonus: 2 },
  'shield-of-missile-attraction': { item: 'shield', bonus: 0 },
  'spellguard-shield': { item: 'shield', bonus: 0 },
  'staff-of-charming': { item: 'quarterstaff', bonus: 0 },
  'staff-of-power': { item: 'quarterstaff', bonus: 2 },
  'staff-of-striking': { item: 'quarterstaff', bonus: 3 },
  'staff-of-the-magi': { item: 'quarterstaff', bonus: 2 },
  'staff-of-the-woodlands': { item: 'quarterstaff', bonus: 2 },
  'staff-of-thunder-and-lightning': { item: 'quarterstaff', bonus: 2 },
  'staff-of-withering': { item: 'quarterstaff', bonus: 0 },
  // Page 246: radiant damage instead of slashing, and the finesse property while the blade exists.
  'sun-blade': { item: 'longsword', bonus: 2, damageType: 'radiant', properties: ['finesse'] },
  'trident-of-fish-command': { item: 'trident', bonus: 0 },
};

const ac = (value: number, extra: Partial<Pick<Extract<Effect, { kind: 'bonus' }>, 'when' | 'weapon'>> = {}): Effect => ({
  kind: 'bonus',
  to: 'ac',
  value: fixed(value),
  ...extra,
});

const save = (value: number, extra: Partial<Pick<Extract<Effect, { kind: 'bonus' }>, 'when'>> = {}): Effect => ({
  kind: 'bonus',
  to: 'save',
  value: fixed(value),
  ...extra,
});

const spellAttack = (value: number): Effect => ({ kind: 'bonus', to: 'spellAttack', value: fixed(value) });

const weaponBonus = (value: number): Effect[] => [
  { kind: 'bonus', to: 'attack', value: fixed(value), weapon: 'thisItem' },
  { kind: 'bonus', to: 'damage', value: fixed(value), weapon: 'thisItem' },
];

const scoreIs = (ability: Ability, value: number): Effect => ({ kind: 'abilityMinimum', ability, value });

const plusTwoToTwenty = (ability: Ability): Effect => ({ kind: 'abilityBonus', ability, bonus: 2, max: 20 });

const resistance = (damage: string): Effect => ({ kind: 'resistance', damage });

const immunity = (to: string): Effect => ({ kind: 'immunity', to });

const climbsAsItWalks: Effect = { kind: 'speed', mode: 'climb', set: 'walk' };

// A property usable once until the next dawn, named after the item (or "item: property" when it has several).
const daily = (name: string, id = 'daily', max = 1): Effect => resource(id, name, fixed(max), DAWN);

// Uses with a cooldown of days (figurines, Horn of Valhalla, Rod of Security): no recovery fits, so it is manual.
const cooldown = (name: string, id = 'use', max = 1): Effect => resource(id, name, fixed(max), MANUAL);

export const PLUS_FAMILIES: Readonly<Record<string, (bonus: number) => Effect[]>> = {
  armor: (bonus) => [ac(bonus)],
  weapon: weaponBonus,
  'wand-of-the-war-mage': (bonus) => [spellAttack(bonus)],
  // Magic ammunition adds to the attack of the weapon that fires it, which the vocabulary can't say: text.
  ammunition: () => [],
};

const PLUS_VARIANT = /^(.+)-([1-3])$/;

// "Armor, +1" and the other +N variants: the bonus comes from the slug's number.
export function plusVariantEffects(slug: string): Effect[] | null {
  const match = PLUS_VARIANT.exec(slug);
  const family = match === null ? undefined : PLUS_FAMILIES[match[1] ?? ''];
  return family === undefined ? null : family(Number(match?.[2]));
}

const againstSpells = advantage('save', { against: 'against spells' });

const againstMagic = advantage('save', { against: 'against spells and other magical effects' });

const bySight = advantage('skill', { skill: 'perception', against: 'that rely on sight' });

// Dragon Scale Mail (page 219): "advantage on saving throws against the Frightful Presence and breath weapons of dragons".
const againstDragons = advantage('save', { against: 'against the Frightful Presence and breath weapons of dragons' });

const dragonScale = (damage: string): Effect[] => [againstDragons, resistance(damage), daily('Dragon Scale Mail')];

// Ring of Elemental Command (page 235): "advantage on attack rolls against" the ring's elementals.
const elementalCommand = (elementals: string): Effect => advantage('attack', { against: `against ${elementals}` });

const ringOfResistance = (damage: string): Effect[] => [resistance(damage)];

const bagOfTricks = [daily('Bag of Tricks', 'daily', 3)];

const hornOfValhalla = [cooldown('Horn of Valhalla')];

export const MAGIC_ITEM_EFFECTS: Readonly<Record<string, Effect[]>> = {
  'amulet-of-health': [scoreIs('con', 19)],
  'armor-of-invulnerability': [daily('Armor of Invulnerability')],
  'bag-of-tricks': bagOfTricks,
  'bag-of-tricks-gray': bagOfTricks,
  'bag-of-tricks-rust': bagOfTricks,
  'bag-of-tricks-tan': bagOfTricks,
  'belt-of-giant-strength-hill': [scoreIs('str', 21)],
  'belt-of-giant-strength-stone': [scoreIs('str', 23)],
  'belt-of-giant-strength-frost': [scoreIs('str', 23)],
  'belt-of-giant-strength-fire': [scoreIs('str', 25)],
  'belt-of-giant-strength-cloud': [scoreIs('str', 27)],
  'belt-of-giant-strength-storm': [scoreIs('str', 29)],
  'berserker-axe': [
    ...weaponBonus(1),
    { kind: 'bonus', to: 'maxHitPoints', value: { kind: 'level' } },
    disadvantage('attack', { against: 'with other weapons, unless no foe you can see or hear is within 60 feet' }),
  ],
  'boots-of-elvenkind': [advantage('skill', { skill: 'stealth', against: 'that rely on moving silently' })],
  // The belt's other benefits for non-dwarves (page 211) are granted outright: a dwarf has them already.
  'belt-of-dwarvenkind': [
    plusTwoToTwenty('con'),
    advantage('skill', { skill: 'persuasion', against: 'to interact with dwarves' }),
    advantage('save', { against: 'against poison' }),
    resistance('poison'),
    { kind: 'sense', sense: 'darkvision', range: 60 },
    { kind: 'proficiency', type: 'language', language: 'dwarvish' },
  ],
  'boots-of-speed': [resource('minutes', 'Boots of Speed', fixed(10), LONG_REST, { pool: true })],
  'boots-of-the-winterlands': [resistance('cold')],
  'bowl-of-commanding-water-elementals': [daily('Bowl of Commanding Water Elementals')],
  // The +2 to damage is only with longbows and shortbows (page 212): text.
  'bracers-of-archery': [
    { kind: 'proficiency', type: 'weapon', weapon: 'longbow' },
    { kind: 'proficiency', type: 'weapon', weapon: 'shortbow' },
  ],
  'bracers-of-defense': [ac(2, { when: 'noArmorNoShield' })],
  'brazier-of-commanding-fire-elementals': [daily('Brazier of Commanding Fire Elementals')],
  'brooch-of-shielding': [resistance('force'), immunity('magic missile damage')],
  'cape-of-the-mountebank': [daily('Cape of the Mountebank')],
  'censer-of-controlling-air-elementals': [daily('Censer of Controlling Air Elementals')],
  'chime-of-opening': [cooldown('Chime of Opening', 'use', 10)],
  'circlet-of-blasting': [daily('Circlet of Blasting')],
  'cloak-of-arachnida': [resistance('poison'), climbsAsItWalks, daily('Cloak of Arachnida')],
  'cloak-of-the-manta-ray': [{ kind: 'speed', mode: 'swim', set: 60 }],
  'cloak-of-elvenkind': [advantage('skill', { skill: 'stealth', against: 'to hide, with the hood up' })],
  'cloak-of-protection': [ac(1), save(1)],
  'cloak-of-the-bat': [advantage('skill', { skill: 'stealth' }), daily('Cloak of the Bat')],
  'crystal-ball-of-telepathy': [daily('Crystal Ball of Telepathy')],
  'dagger-of-venom': [daily('Dagger of Venom')],
  defender: weaponBonus(3),
  'demon-armor': [
    { kind: 'proficiency', type: 'language', language: 'abyssal' },
    disadvantage('attack', { against: 'against demons' }),
    disadvantage('save', { against: "against demons' spells and special abilities" }),
  ],
  'dragon-scale-mail': [againstDragons, daily('Dragon Scale Mail')],
  'dragon-scale-mail-black': dragonScale('acid'),
  'dragon-scale-mail-blue': dragonScale('lightning'),
  'dragon-scale-mail-brass': dragonScale('fire'),
  'dragon-scale-mail-bronze': dragonScale('lightning'),
  'dragon-scale-mail-copper': dragonScale('acid'),
  'dragon-scale-mail-gold': dragonScale('fire'),
  'dragon-scale-mail-green': dragonScale('poison'),
  'dragon-scale-mail-red': dragonScale('fire'),
  'dragon-scale-mail-silver': dragonScale('cold'),
  'dragon-scale-mail-white': dragonScale('cold'),
  'dragon-slayer': weaponBonus(1),
  'eyes-of-minute-seeing': [
    advantage('skill', { skill: 'investigation', against: 'that rely on sight, searching an area or studying an object within 1 foot' }),
  ],
  'eyes-of-the-eagle': [bySight],
  'figurine-of-wondrous-power-bronze-griffon': [cooldown('Bronze griffon')],
  'figurine-of-wondrous-power-ebony-fly': [cooldown('Ebony fly')],
  // A pair of lions, each with its own cooldown.
  'figurine-of-wondrous-power-golden-lions': [cooldown('Golden lions', 'use', 2)],
  'figurine-of-wondrous-power-ivory-goats': [
    cooldown('Goat of travail', 'travail'),
    resource('traveling', 'Goat of traveling (hours)', fixed(24), MANUAL, { pool: true }),
    cooldown('Goat of terror', 'terror'),
  ],
  'figurine-of-wondrous-power-marble-elephant': [cooldown('Marble elephant')],
  'figurine-of-wondrous-power-obsidian-steed': [cooldown('Obsidian steed')],
  'figurine-of-wondrous-power-onyx-dog': [cooldown('Onyx dog')],
  'figurine-of-wondrous-power-serpentine-owl': [cooldown('Serpentine owl')],
  'figurine-of-wondrous-power-silver-raven': [cooldown('Silver raven')],
  'frost-brand': [resistance('fire')],
  // With darkvision already, the goggles add 60 feet (page 224): text.
  'goggles-of-night': [{ kind: 'sense', sense: 'darkvision', range: 60 }],
  'gauntlets-of-ogre-power': [scoreIs('str', 19)],
  'giant-slayer': weaponBonus(1),
  'headband-of-intellect': [scoreIs('int', 19)],
  'helm-of-telepathy': [daily('Helm of Telepathy')],
  // Page 225: the aura of the drawn sword includes its wielder.
  'holy-avenger': [...weaponBonus(3), againstMagic],
  'horn-of-valhalla': hornOfValhalla,
  'horn-of-valhalla-silver': hornOfValhalla,
  'horn-of-valhalla-brass': hornOfValhalla,
  'horn-of-valhalla-bronze': hornOfValhalla,
  'horn-of-valhalla-iron': hornOfValhalla,
  'ioun-stone-of-agility': [plusTwoToTwenty('dex')],
  'ioun-stone-of-fortitude': [plusTwoToTwenty('con')],
  'ioun-stone-of-insight': [plusTwoToTwenty('wis')],
  'ioun-stone-of-intellect': [plusTwoToTwenty('int')],
  'ioun-stone-of-leadership': [plusTwoToTwenty('cha')],
  'ioun-stone-of-protection': [ac(1)],
  'ioun-stone-of-strength': [plusTwoToTwenty('str')],
  'iron-bands-of-binding': [daily('Iron Bands of Binding')],
  'javelin-of-lightning': [daily('Javelin of Lightning')],
  'luck-blade': [...weaponBonus(1), save(1), daily('Luck Blade: luck')],
  'mantle-of-spell-resistance': [againstSpells],
  'necklace-of-adaptation': [advantage('save', { against: 'against harmful gases and vapours' })],
  'nine-lives-stealer': weaponBonus(2),
  oathbow: [
    advantage('attack', { weapon: 'thisItem', against: 'against your sworn enemy' }),
    disadvantage('attack', { against: 'with other weapons while your sworn enemy lives' }),
  ],
  // "you can use an action to speak its command word and regain one expended spell slot. If the expended slot was of
  // 4th level or higher, the new slot is 3rd level." The line offers spent slots up to 3rd; turning a higher one into
  // a 3rd stays text.
  'pearl-of-power': [
    daily('Pearl of Power'),
    action('action', { uses: '#daily', regain: { kind: 'slots', count: 1, maxLevel: fixed(3) } }),
  ],
  'periapt-of-health': [immunity('disease')],
  'periapt-of-proof-against-poison': [immunity('poisoned'), immunity('poison')],
  'plate-armor-of-etherealness': [daily('Plate Armor of Etherealness')],
  'ring-of-djinni-summoning': [cooldown('Ring of Djinni Summoning')],
  'ring-of-elemental-command': [elementalCommand('elementals from the linked plane')],
  'ring-of-elemental-command-air': [elementalCommand('air elementals')],
  'ring-of-elemental-command-earth': [elementalCommand('earth elementals')],
  // The SRD pack has no Ignan language entry, so speaking Ignan stays in the text.
  'ring-of-elemental-command-fire': [elementalCommand('fire elementals'), resistance('fire')],
  'ring-of-elemental-command-water': [elementalCommand('water elementals')],
  'ring-of-protection': [ac(1), save(1)],
  'ring-of-resistance-acid': ringOfResistance('acid'),
  'ring-of-resistance-cold': ringOfResistance('cold'),
  'ring-of-resistance-fire': ringOfResistance('fire'),
  'ring-of-resistance-force': ringOfResistance('force'),
  'ring-of-resistance-lightning': ringOfResistance('lightning'),
  'ring-of-resistance-necrotic': ringOfResistance('necrotic'),
  'ring-of-resistance-poison': ringOfResistance('poison'),
  'ring-of-resistance-psychic': ringOfResistance('psychic'),
  'ring-of-resistance-radiant': ringOfResistance('radiant'),
  'ring-of-resistance-thunder': ringOfResistance('thunder'),
  'ring-of-spell-turning': [advantage('save', { against: 'against spells that target only you' })],
  'ring-of-swimming': [{ kind: 'speed', mode: 'swim', set: 40 }],
  'ring-of-warmth': [resistance('cold')],
  // The first use before a long rest is free; later ones cost a Constitution save (page 238).
  'ring-of-x-ray-vision': [resource('daily', 'Ring of X-ray Vision', fixed(1), LONG_REST)],
  // Page 239: "Your spell save DC and spell attack bonus each increase by 2."
  'robe-of-the-archmagi': [
    { kind: 'armorClass', base: 15, add: ['dex'], shield: true, when: 'noArmor' },
    { kind: 'bonus', to: 'spellDc', value: fixed(2) },
    spellAttack(2),
    againstMagic,
  ],
  'robe-of-eyes': [{ kind: 'sense', sense: 'darkvision', range: 120 }, bySight],
  // The stars come back at dusk (page 239); dawn with an entered amount is the nearest recovery.
  'robe-of-stars': [save(1), resource('stars', 'Stars', fixed(6), DAWN_ENTERED)],
  'rod-of-alertness': [advantage('skill', { skill: 'perception' }), advantage('initiative'), daily('Rod of Alertness')],
  'rod-of-lordly-might': [
    daily('Rod of Lordly Might: drain life', 'drain-life'),
    daily('Rod of Lordly Might: paralyze', 'paralyze'),
    daily('Rod of Lordly Might: terrify', 'terrify'),
  ],
  'rod-of-rulership': [daily('Rod of Rulership')],
  'rod-of-security': [cooldown('Rod of Security')],
  'scarab-of-protection': [againstSpells],
  'slippers-of-spider-climbing': [climbsAsItWalks],
  'spellguard-shield': [againstMagic],
  'staff-of-charming': [daily('Staff of Charming: succeed on a save')],
  'staff-of-fire': [resistance('fire')],
  'staff-of-frost': [resistance('cold')],
  // "While holding it": an unconscious creature drops what it holds, so a death save gets no +2.
  'staff-of-power': [ac(2), save(2, { when: 'conscious' }), spellAttack(2)],
  'staff-of-the-magi': [spellAttack(2), againstSpells],
  'staff-of-the-woodlands': [spellAttack(2)],
  'staff-of-thunder-and-lightning': [
    daily('Staff of Thunder and Lightning: lightning', 'lightning'),
    daily('Staff of Thunder and Lightning: thunder', 'thunder'),
    daily('Staff of Thunder and Lightning: lightning strike', 'lightning-strike'),
    daily('Staff of Thunder and Lightning: thunderclap', 'thunderclap'),
    daily('Staff of Thunder and Lightning: thunder and lightning', 'thunder-and-lightning'),
  ],
  'stone-of-controlling-earth-elementals': [daily('Stone of Controlling Earth Elementals')],
  // The +1 to ability checks has no target in the vocabulary: text.
  'stone-of-good-luck-luckstone': [save(1)],
  'vorpal-sword': weaponBonus(3),
  // More uses risk tearing the fan (page 250): the first one is the resource.
  'wind-fan': [daily('Wind Fan')],
};
