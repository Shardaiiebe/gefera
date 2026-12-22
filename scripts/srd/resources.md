# SRD 5.1 resources

Every trackable limited-use resource in the SRD 5.1: class and subclass features, racial traits and magic item
charges. It checks the resource model, and `srdPack.test.ts` checks that the SRD pack covers every row.
Pages are PDF pages of the SRD 5.1 PDF, each read in the PDF text. Checked 2026-12-05.

Model column: `shortRest`, `longRest`, `dawn` or `manual`, then the amount (`all`, a fixed number, or `entered`),
`onShortRest N` for a partial short-rest recovery, and `pool` when the resource can be spent by any amount.

## Classes and subclasses

The SRD has one subclass per class. The Ranger, the Berserker, the Champion and the Thief have no trackable resources of their own.

| Resource | Class / source (incl. level gained) | Max | Recovery | How much comes back | How spent | SRD page | Model |
|---|---|---|---|---|---|---|---|
| Rage | Barbarian 1 | 2, 3 at 3rd, 4 at 6th, 5 at 12th, 6 at 17th, unlimited at 20th | Long rest | All | 1 per rage (bonus action) | 8 | `longRest all`. At 20th the player removes the resource |
| Relentless Rage | Barbarian 11 | No count. Save DC starts at 10 and rises by 5 for each use after the first | Short or long rest | DC resets to 10 | Each use while raging at 0 HP | 9 | Does not fit as a count. See Notes |
| Bardic Inspiration | Bard 1 | Charisma modifier (minimum 1) | Long rest. Short or long rest from bard 5 (Font of Inspiration) | All | 1 die per use (d6, d8 at 5th, d10 at 10th, d12 at 15th). Also spent by Cutting Words (College of Lore 3) and Peerless Skill (Lore 14) | 12, Font of Inspiration 13, Cutting Words 13, Peerless Skill 14 | `longRest all`, from bard 5 `shortRest all` |
| Superior Inspiration | Bard 20 | Not a resource | When you roll initiative with no Bardic Inspiration left | 1 use of Bardic Inspiration | None | 13 | Not a resource. See Notes |
| Channel Divinity (cleric) | Cleric 2 | 1, 2 at 6th, 3 at 18th | Short or long rest | All | 1 per use: Turn Undead (Destroy Undead from 5th) or the domain option (Life: Preserve Life) | 16, table 15, Preserve Life 17 | `shortRest all` |
| Divine Intervention | Cleric 10 | 1 | Long rest if the deity did not intervene. 7 days if it did | All | 1 per attempt. Succeeds automatically at 20th | 17 | `longRest all`. The 7-day lockout does not fit, see Notes |
| Wild Shape | Druid 2 | 2, unlimited at 20th (Archdruid) | Short or long rest | All | 1 per transformation | 20, Archdruid 21 | `shortRest all`. At 20th the player removes the resource |
| Natural Recovery | Druid, Circle of the Land 2 | 1 | Long rest | All | 1, during a short rest: recover slots with a combined level up to half druid level (rounded up), none 6th or higher | 21 | `longRest all` |
| Second Wind | Fighter 1 | 1 | Short or long rest | All | 1 (regain 1d10 + fighter level HP) | 24 | `shortRest all` |
| Action Surge | Fighter 2 | 1, 2 at 17th (only once on the same turn) | Short or long rest | All | 1 | 25, table 24 | `shortRest all` |
| Indomitable | Fighter 9 | 1, 2 at 13th, 3 at 17th | Long rest | All | 1 per reroll | 25 | `longRest all` |
| Ki | Monk 2 | Monk level (2 at 2nd up to 20 at 20th) | Short or long rest (at least 30 minutes of the rest meditating) | All | Any amount: 1 for Flurry of Blows, Patient Defense, Step of the Wind, Stunning Strike or a Deflect Missiles throw, 4 or 8 for Empty Body | 27, table 26, Empty Body 28 | `shortRest all`, `pool` |
| Perfect Self | Monk 20 | Not a resource | When you roll initiative with no ki left | 4 ki | None | 28 | Not a resource. See Notes |
| Wholeness of Body | Monk, Way of the Open Hand 6 | 1 | Long rest | All | 1 (regain 3 x monk level HP) | 28-29 | `longRest all` |
| Divine Sense | Paladin 1 | 1 + Charisma modifier (no minimum stated) | Long rest | All | 1 | 30 | `longRest all` |
| Lay on Hands | Paladin 1 | Paladin level x 5 HP | Long rest | All | Any number of HP. 5 HP per disease or poison cured | 31 | `longRest all`, `pool` |
| Channel Divinity (paladin) | Paladin 3 (Sacred Oath) | 1 | Short or long rest | All | 1 per use (Devotion: Sacred Weapon or Turn the Unholy) | 32, Devotion options 33 | `shortRest all` |
| Cleansing Touch | Paladin 14 | Charisma modifier (minimum 1) | Long rest | All | 1 | 32 | `longRest all` |
| Holy Nimbus | Paladin, Oath of Devotion 20 | 1 | Long rest | All | 1 | 33 | `longRest all` |
| Stroke of Luck | Rogue 20 | 1 | Short or long rest | All | 1 | 40 | `shortRest all` |
| Sorcery points | Sorcerer 2 (Font of Magic) | Sorcerer level (2 at 2nd up to 20 at 20th). Can never be higher | Long rest. From 20th also a short rest (Sorcerous Restoration) | All on a long rest. 4 on a short rest from 20th | Any amount: Metamagic, Flexible Casting, Elemental Affinity (1, Draconic 6), Draconic Presence (5, Draconic 18) | 43, table 42, Sorcerous Restoration 44, Draconic 45 | `longRest all`, `pool`. From 20th `longRest all, onShortRest 4`, `pool` |
| Pact Magic slots (note) | Warlock 1 | 1 slot, 2 at 2nd, 3 at 11th, 4 at 17th. Slot level 1st, rising to 5th at 9th | Short or long rest | All | 1 slot per spell | 46-47 | Not a resource: spell slots are tracked separately. Listed because they recover on a short rest |
| Mystic Arcanum (6th level) | Warlock 11 | 1 | Long rest | All | 1 cast without a slot | 48 | `longRest all` |
| Mystic Arcanum (7th level) | Warlock 13 | 1 | Long rest | All | 1 cast without a slot | 48 | `longRest all` |
| Mystic Arcanum (8th level) | Warlock 15 | 1 | Long rest | All | 1 cast without a slot | 48 | `longRest all` |
| Mystic Arcanum (9th level) | Warlock 17 | 1 | Long rest | All | 1 cast without a slot | 48 | `longRest all` |
| Eldritch Master | Warlock 20 | 1 | Long rest | All | 1 (1 minute: regain all Pact Magic slots) | 48 | `longRest all` |
| Bewitching Whispers (invocation) | Warlock 7 (prerequisite) | 1 | Long rest | All | 1 cast of compulsion, also spends a warlock spell slot | 48 | `longRest all` |
| Dreadful Word (invocation) | Warlock 7 (prerequisite) | 1 | Long rest | All | 1 cast of confusion, also spends a warlock spell slot | 49 | `longRest all` |
| Minions of Chaos (invocation) | Warlock 9 (prerequisite) | 1 | Long rest | All | 1 cast of conjure elemental, also spends a warlock spell slot | 49 | `longRest all` |
| Mire the Mind (invocation) | Warlock 5 (prerequisite) | 1 | Long rest | All | 1 cast of slow, also spends a warlock spell slot | 49 | `longRest all` |
| Sculptor of Flesh (invocation) | Warlock 7 (prerequisite) | 1 | Long rest | All | 1 cast of polymorph, also spends a warlock spell slot | 50 | `longRest all` |
| Sign of Ill Omen (invocation) | Warlock 5 (prerequisite) | 1 | Long rest | All | 1 cast of bestow curse, also spends a warlock spell slot | 50 | `longRest all` |
| Thief of Five Fates (invocation) | Warlock 2 (no prerequisite, invocations start at 2nd) | 1 | Long rest | All | 1 cast of bane, also spends a warlock spell slot | 50 | `longRest all` |
| Dark One's Own Luck | Warlock, The Fiend 6 | 1 | Short or long rest | All | 1 (add a d10 to an ability check or saving throw) | 50-51 | `shortRest all` |
| Hurl Through Hell | Warlock, The Fiend 14 | 1 | Long rest | All | 1 | 51 | `longRest all` |
| Arcane Recovery | Wizard 1 | 1 | Once per day, used after a short rest. Modelled as a long rest | All | 1: recover slots with a combined level up to half wizard level (rounded up), none 6th or higher | 53 | `longRest all` |
| Signature Spells | Wizard 20 | 1 per signature spell (a free cast on each of the two picked spells) | Short or long rest | All | 1 cast at 3rd level without a slot | 54 | `shortRest all`, once per spell |
| Overchannel | Wizard, School of Evocation 14 | 1 free use | Long rest | All | 1 free use. Later uses before a long rest are allowed but deal damage, see Notes | 54 | `longRest all` |

## Races

Dwarf, Elf, Halfling, Human, Gnome and Half-Elf have no trackable resources in the SRD (Halfling Lucky has no
use limit).

| Resource | Class / source (incl. level gained) | Max | Recovery | How much comes back | How spent | SRD page | Model |
|---|---|---|---|---|---|---|---|
| Breath Weapon | Dragonborn, level 1 | 1 | Short or long rest | All | 1 (action, 2d6, 3d6 at 6th, 4d6 at 11th, 5d6 at 16th) | 5-6 | `shortRest all` |
| Relentless Endurance | Half-Orc, level 1 | 1 | Long rest | All | 1 (drop to 1 HP instead of 0) | 7 | `longRest all` |
| Infernal Legacy: hellish rebuke | Tiefling, character level 3 | 1 | Long rest | All | 1 cast as a 2nd-level spell | 7 | `longRest all` |
| Infernal Legacy: darkness | Tiefling, character level 5 | 1 | Long rest | All | 1 cast | 7 | `longRest all` |

## Magic items

Charged items are complete as far as a search of the magic items chapter (pages 206-253) for "charge" found
them. Once-per-dawn properties are representative: the first row lists examples of the pattern, the rows
after it are items with more than one daily use. Consumables (potions, scrolls, beads and tokens used up in
one go) are left out unless they come in a countable set.

| Resource | Class / source (incl. level gained) | Max | Recovery | How much comes back | How spent | SRD page | Model |
|---|---|---|---|---|---|---|---|
| Charges | Wand of Binding | 7 | Dawn | 1d6 + 1. Last charge: d20, on a 1 it is destroyed | 2 or 5 per spell, 1 per assisted escape | 248 | `dawn entered`, `pool` |
| Charges | Wand of Enemy Detection | 7 | Dawn | 1d6 + 1. Last charge: d20, on a 1 it is destroyed | 1 | 248 | `dawn entered` |
| Charges | Wand of Fear | 7 | Dawn | 1d6 + 1. Last charge: d20, on a 1 it is destroyed | 1 (command) or 2 (cone) | 248 | `dawn entered`, `pool` |
| Charges | Wand of Fireballs | 7 | Dawn | 1d6 + 1. Last charge: d20, on a 1 it is destroyed | 1 or more (spell level rises per extra charge) | 248-249 | `dawn entered`, `pool` |
| Charges | Wand of Lightning Bolts | 7 | Dawn | 1d6 + 1. Last charge: d20, on a 1 it is destroyed | 1 or more | 249 | `dawn entered`, `pool` |
| Charges | Wand of Magic Missiles | 7 | Dawn | 1d6 + 1. Last charge: d20, on a 1 it is destroyed | 1 or more | 249 | `dawn entered`, `pool` |
| Charges | Wand of Paralysis | 7 | Dawn | 1d6 + 1. Last charge: d20, on a 1 it is destroyed | 1 | 249 | `dawn entered` |
| Charges | Wand of Polymorph | 7 | Dawn | 1d6 + 1. Last charge: d20, on a 1 it is destroyed | 1 | 249 | `dawn entered` |
| Charges | Wand of Web | 7 | Dawn | 1d6 + 1. Last charge: d20, on a 1 it is destroyed | 1 | 249 | `dawn entered` |
| Charges | Wand of Wonder | 7 | Dawn | 1d6 + 1. Last charge: d20, on a 1 it is destroyed | 1 | 249-250 | `dawn entered` |
| Charges | Wand of Magic Detection | 3 | Dawn | 1d3 | 1 | 249 | `dawn entered` |
| Charges | Wand of Secrets | 3 | Dawn | 1d3 | 1 | 249 | `dawn entered` |
| Charges | Staff of Charming | 10 | Dawn | 1d8 + 2. Last charge: d20, on a 1 it becomes a nonmagical quarterstaff | 1 per spell | 243 | `dawn entered` |
| Charges | Staff of Fire | 10 | Dawn | 1d6 + 4. Last charge: d20, on a 1 it is destroyed | 1, 3 or 4 per spell | 243 | `dawn entered`, `pool` |
| Charges | Staff of Frost | 10 | Dawn | 1d6 + 4. Last charge: d20, on a 1 it is destroyed | 1 to 5 per spell | 243 | `dawn entered`, `pool` |
| Charges | Staff of Healing | 10 | Dawn | 1d6 + 4. Last charge: d20, on a 1 it vanishes | 1 per spell level, or 5 for mass cure wounds | 243 | `dawn entered`, `pool` |
| Charges | Staff of Power | 20 | Dawn | 2d8 + 4. Last charge: d20, on a 1 it keeps only its +2, on a 20 it regains 1d8 + 2 | 1 to 6 per property or spell | 243-244 | `dawn entered`, `pool` |
| Charges | Staff of Striking | 10 | Dawn | 1d6 + 4. Last charge: d20, on a 1 it becomes a nonmagical quarterstaff | Up to 3 per hit | 244 | `dawn entered`, `pool` |
| Charges | Staff of Swarming Insects | 10 | Dawn | 1d6 + 4. Last charge: d20, on a 1 it is destroyed | 1, 4 or 5 | 244 | `dawn entered`, `pool` |
| Charges | Staff of the Magi | 50 | Dawn | 4d6 + 2. Last charge: d20, on a 20 it regains 1d12 + 1. Spell Absorption adds charges, above 50 it explodes | 2 to 7 per spell | 244-245 | `dawn entered`, `pool` |
| Charges | Staff of the Woodlands | 10 | Dawn | 1d6 + 4. Last charge: d20, on a 1 it becomes a nonmagical quarterstaff | 1 to 5 | 245 | `dawn entered`, `pool` |
| Charges | Staff of Withering | 3 | Dawn | 1d3 | 1 per hit | 246 | `dawn entered` |
| Charges | Ring of Animal Influence | 3 | Dawn | 1d3 | 1 per spell | 235 | `dawn entered` |
| Charges | Ring of Elemental Command | 5 | Dawn | 1d4 + 1 | 1 to 3 per spell, 2 for dominate monster | 235-236 | `dawn entered`, `pool` |
| Charges | Ring of Evasion | 3 | Dawn | 1d3 | 1 per failed Dexterity save | 236 | `dawn entered` |
| Charges | Ring of Shooting Stars | 6 | Dawn | 1d6 | 1 to 3 | 237 | `dawn entered`, `pool` |
| Charges | Ring of the Ram | 3 | Dawn | 1d3 | 1 to 3 | 238 | `dawn entered`, `pool` |
| Charges | Cube of Force | 36 ("starts with 36") | Dawn | 1d20. Also loses charges when certain spells and effects hit the barrier | Per face, see the Cube of Force Faces table | 215 | `dawn entered`, `pool` |
| Charges | Cubic Gate | 3 | Dawn | 1d3 | 1 | 215 | `dawn entered` |
| Charges | Gem of Seeing | 3 | Dawn | 1d3 | 1 | 223 | `dawn entered` |
| Charges | Hammer of Thunderbolts | 5 | Dawn | 1d4 + 1 | 1 per throw | 224 | `dawn entered` |
| Charges | Helm of Teleportation | 3 | Dawn | 1d3 | 1 | 225 | `dawn entered` |
| Charges | Mace of Terror | 3 | Dawn | 1d3 | 1 | 229 | `dawn entered` |
| Charges | Medallion of Thoughts | 3 | Dawn | 1d3 | 1 | 230 | `dawn entered` |
| Charges | Pipes of Haunting | 3 | Dawn | 1d3 | 1 | 232 | `dawn entered` |
| Charges | Pipes of the Sewers | 3 | Dawn | 1d3 | 1 to 3 (one swarm each) | 232-233 | `dawn entered`, `pool` |
| Charges | Robe of Scintillating Colors | 3 | Dawn | 1d3 | 1 | 238 | `dawn entered` |
| Charges | Trident of Fish Command | 3 | Dawn | 1d3 | 1 | 247-248 | `dawn entered` |
| Charges | Orb of Dragonkind (artifact) | 7 | Dawn | 1d4 + 3 | 1 to 3 per spell | 252-253 | `dawn entered`, `pool` |
| Charges | Eyes of Charming | 3 | Dawn | All | 1 | 220-221 | `dawn all` |
| Stars | Robe of Stars | 6 | Dusk | 1d6 | 1 per magic missile | 239 | Does not fit: recovers at dusk. Nearest is `dawn entered`, see Notes |
| Charges | Ring of Three Wishes | 3 | Never. Nonmagical after the last charge | None | 1 per wish | 238 | `manual` |
| Charges | Scarab of Protection | 12 | Never. Destroyed on the last charge | None | 1 per failed save | 241 | `manual` |
| Charges | Talisman of Pure Good | 7 | Never. Destroyed on the last charge | None | 1 | 247 | `manual` |
| Charges | Talisman of Ultimate Evil | 6 | Never. Destroyed on the last charge | None | 1 | 247 | `manual` |
| Charges | Gem of Brightness | 50 | Never. A nonmagical jewel after the last charge | None | 1 (beam) or 5 (flare) | 223 | `manual`, `pool` |
| Charges | Nine Lives Stealer | 1d8 + 1 (rolled, so entered) | Never. Loses the property at 0 | None | 1 per creature slain | 231 | `manual` |
| Wish charges | Luck Blade | 1d4 - 1 (rolled, so entered) | Never. Also only once per dawn | None | 1 per wish | 229 | `manual`, plus a `dawn all` max 1 for the daily limit |
| Uses | Chime of Opening | 10 | Never. Cracks after the tenth use | None | 1 | 213-214 | `manual` |
| Beads | Necklace of Fireballs | 1d6 + 3 (rolled, so entered) | Never | None | 1 or more per throw | 231 | `manual`, `pool` |
| Gems | Helm of Brilliance | 1d10 diamonds, 2d10 rubies, 3d10 fire opals, 4d10 opals (four counts) | Never. Loses its magic when all are gone | None | 1 gem per spell | 225 | `manual`, one per gem type |
| Hours | Figurine of Wondrous Power: goat of traveling | 24 | 7 days after it runs out | All | 1 per hour in beast form | 222 | `manual`, `pool`. The 7-day refill does not fit |
| Use | Figurine of Wondrous Power: other figurines (for example bronze griffon 5 days, ebony fly 2 days, golden lions 7 days, goat of travail 30 days) | 1 | A set number of days | All | 1 | 222-223 | `manual`. Day cooldowns do not fit |
| Use | Horn of Valhalla | 1 | 7 days | All | 1 | 226 | `manual` |
| Use | Rod of Security | 1 | 10 days | All | 1 | 241 | `manual` |
| Use | Ring of Djinni Summoning | 1 | 24 hours after the djinni departs | All | 1 | 235 | `manual` |
| Minutes | Boots of Speed | 10 | Long rest | All | Any number of minutes | 212 | `longRest all`, `pool` |
| Free use | Ring of X-ray Vision | 1 | Long rest | All | 1. Later uses before a long rest need a DC 15 Constitution save or cause exhaustion | 238 | `longRest all`, see Notes |
| Once-per-dawn property (pattern) | Representative: Armor of Invulnerability 208, Bowl of Commanding Water Elementals 212, Brazier of Commanding Fire Elementals 212, Cape of the Mountebank 213, Censer of Controlling Air Elementals 213, Circlet of Blasting 214, Cloak of Arachnida 214, Cloak of the Bat 214, Crystal Ball of Telepathy 214-215, Dagger of Venom 215, Dragon Scale Mail 219, Helm of Telepathy 225, Iron Bands of Binding 228, Javelin of Lightning 228, Luck Blade (Luck) 229, Pearl of Power 232, Plate Armor of Etherealness 233, Rod of Alertness 240, Rod of Rulership 240-241, Staff of Charming (failed save to success) 243, Stone of Controlling Earth Elementals 246 | 1 | Dawn | All | 1 | See source column | `dawn all` |
| Fuzzy objects | Bag of Tricks | 3 | Dawn | All | 1 per object | 210 | `dawn all` |
| Bead use | Necklace of Prayer Beads | 1 per magic bead (1d4 + 2 beads) | Dawn | All | 1 per bead | 231 | `dawn all`, one resource per bead |
| Property uses | Rod of Lordly Might: Drain Life, Paralyze, Terrify | 1 each (three resources) | Dawn | All | 1 | 240 | `dawn all` each |
| Property uses | Staff of Thunder and Lightning: Lightning, Thunder, Lightning Strike, Thunderclap, Thunder and Lightning | 1 each (five resources) | Dawn | All | 1 | 245-246 | `dawn all` each |
| Use | Wind Fan | 1 | Dawn | All | 1. More uses are possible with a cumulative 20% chance per use of tearing | 250-251 | `dawn all`, see Notes |
| Stored energy | Rod of Absorption | 50 spell levels absorbed over its existence | Never | None | Stored levels spent as spell slots up to 5th level | 239-240 | Does not fit, see Notes |
| Stored spells | Ring of Spell Storing | Up to 5 levels of stored spells | Recharged by casting spells into it | Varies | 1 stored spell per cast | 237 | Does not fit, see Notes |

## Notes

- Relentless Rage tracks a save DC, not uses. It could be a used-counter with no max (`shortRest all`) and
  DC = 10 + 5 x used, but the model has no counter without a max.
- Superior Inspiration (bard 20) and Perfect Self (monk 20) give back 1 Bardic Inspiration or 4 ki when you
  roll initiative with none left. No recovery type covers "on initiative", so the player adds them by hand.
- Bardic Inspiration changes recovery at bard 5 (long rest to short rest), so recovery depends on level, the
  same as the maximums do.
- Divine Intervention: after a success the cleric must wait 7 days instead of a long rest. The model has no
  day-based recovery, so this needs a manual override (or `manual` while the 7 days run).
- Overchannel and Ring of X-ray Vision allow uses past the max, with a cost: 2d12 necrotic per spell level on
  the second use, 1d12 more per level for each use after that (ignores resistance and immunity); a DC 15
  Constitution save or a level of exhaustion for the ring. Wind Fan works the same way with a tearing chance.
  The max of 1 is the free use, not a hard limit.
- Arcane Recovery says "once per day when you finish a short rest". It is modelled as `longRest all`, max 1,
  Natural Recovery is the same shape and the SRD does say "until you finish a long rest".
- Eldritch invocations that cast a spell once per long rest also spend a warlock spell slot. The resource
  tracks the once-per-long-rest permission, the slot is spent separately. Chains of Carceri limits hold
  monster per creature until a long rest, which is not a count.
- Divine Sense is "1 + your Charisma modifier" with no minimum in the SRD, so a Charisma of 8 gives 0.
- Sorcery points can never exceed the table value, also when converting spell slots into points.
- Robe of Stars recovers 1d6 stars daily at dusk. The model has `dawn` but no dusk. Using `dawn entered` is
  close enough unless timing matters.
- Day-based cooldowns (figurines, Horn of Valhalla, Rod of Security, Ring of Djinni Summoning, the goat of
  traveling's 7-day refill) have no recovery type and are `manual`.
- Several items change their own charges outside recovery: Staff of Power and Staff of the Magi can regain
  charges on a d20 roll of 20 after the last charge, Staff of the Magi gains charges from Spell Absorption,
  Cube of Force loses charges when spells hit its barrier, Nine Lives Stealer loses a charge per kill. These are
  manual edits to `used`.
- Items whose last charge may destroy them (most wands and staffs above) roll a d20 when the last charge is
  spent. The app can remind the player, but the outcome is a roll and stays manual.
- Random maximums (Nine Lives Stealer, Luck Blade, Necklace of Fireballs, Necklace of Prayer Beads, Helm of
  Brilliance) are rolled once when the item is found, so the max is entered, not computed.
- Rod of Absorption has a lifetime cap of 50 absorbed levels and a separate stored amount that is spent like
  spell slots. Ring of Spell Storing holds specific spells, not a count. Neither fits the model. Track them as
  notes or as a `manual` pool if needed.
- Hit Dice (page 87) are not in the tables but follow a similar pattern: a long rest gives back half the total
  (minimum 1). If they become a resource that is `longRest` with a fixed amount computed from level.
- Cube of Force says it "starts with 36 charges" and never states a maximum. 36 is used as the max.
