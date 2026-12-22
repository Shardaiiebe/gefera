# Gefera layout guide

How Gefera's screens are laid out on a phone and on Windows. Every feature that adds or changes a screen follows
this guide; a feature that needs something the guide doesn't cover adds it here first, once approved.

Chosen on 2026-12-04 in a layout studio, a private mock-up. Items marked *(default)* were not in the
studio; they are the orchestrator's defaults and can be changed.

All colours, fonts, spacing and radii come from `src/styles/tokens.scss`. Nothing here introduces a new value;
where a size is new, it becomes a token first.

## Screen sizes

- **Narrow** (below `45rem`, 720 px) *(default)*: phones and narrow windows. One column.
- **Wide** (`45rem` and up): the Windows app (window 800 x 600 by default) and desktop browsers. The layout follows
  the width, not the platform, so a narrow Windows window gets the narrow layout.
- Designed at 360 dp wide (Android) and 980 x 640 (Windows). Touch targets stay at least `--touch-target`.
- The width value lives in `src/styles/_breakpoints.scss`; every narrow or wide rule uses its `wide` mixin.

## App frame

- **Narrow: bottom bar.** Campaigns, Character, Dice and Settings.
  - Character opens the character you opened last. With none yet, it shows a short empty state that points to
    Campaigns *(default)*.
  - Dice is not a page: it opens the dice tray over the current page and is never the current item (Phase 10, see
    Dice tray).
  - The bar sits above the gesture area and pads by `--safe-bottom`.
- **Wide: rail on the left.** The same four items as the bottom bar, stacked, with Settings at the bottom of the
  rail and Dice right under Character.
- **Up and back.** Inside a section, pages still have an up arrow in the header (a campaign's characters, party,
  places, notes and creation lead back to the campaign). Android Back follows the history, as today.
- **Windows title bar: slim bar.** The app draws its own bar (`decorations: false`):
  - The lantern icon, "Gefera", and Minimise, Maximise and Close on the right (46 px wide each, full bar height).
  - The whole bar except the buttons is a drag region; double-click maximises (Tauri `data-tauri-drag-region`).
  - Background `--color-surface`, bottom border `--color-border`. Close turns `--color-danger` on hover.
  - Maximise is covered by a native overlay (`src-tauri/src/title_bar.rs`, a child window cut to the button) that
    answers Windows' hit test as the maximise button, so Windows 11 shows snap layouts on hover. The overlay reports
    hover to the page as `data-hover` on the button, styled like `:hover`, and a click maximises or restores
    natively. Keyboard focus and Enter or Space still go through the page button.
  - Restored, the same overlay covers a top resize band across the bar: as tall as a standard window's sizing
    border (`SM_CYSIZEFRAME + SM_CXPADDEDBORDER`, 8 px at 100%, 11 px at 150%), with 16 px corners at both ends
    that resize diagonally. The band wins over the top rows of all three buttons, so Maximise starts below it.
    Maximised, there is no band and the button reaches the screen top.
  - The page header sits below the bar, inside the page.
  - Only in the Windows app. The browser and Android have no title bar.
- **Layers.** Every area that overlaps another takes one `--layer-*` token from `tokens.scss` (content < sticky bars
  < menus < system bar strip < frame < error messages) and so is its own stacking context. Inside an area, z-index
  is 0 to 9 and only orders that area's parts. `main` and the page header stay plain so a sticky bar or menu in
  them reaches its own layer; the content beside a sticky bar is the content area (the sheet's tab panels). Dialogs
  open with `showModal()` and sit in the browser's top layer.

## Page header

Up arrow (when the page has a parent), the title in the heading font with an optional subtitle in muted text,
and at most two actions on the right. Actions are icon buttons or a secondary button; destructive actions stay
behind a confirm dialog. The character page has two, Edit and the trash button, and keeps room for both in every
mode, so the title doesn't move when Edit comes and goes.

## Heading font

Titles use the font set's heading font, and so do the names and big numbers people look for: names in list rows
(resource names included),
tab labels, ability names, class names, and on the sheet HP, temporary HP, AC, speed, initiative, passive
Perception and the ability scores, and HP and AC on party cards (`layout.heading-font`, `layout.heading-numbers`
for numbers). Labels, modifiers,
buttons, the bottom bar and rail, and fields in editing mode stay in the body font. `heading-numbers` scales the
size by the set's `--font-heading-number-scale`, so a heading font with short figures still matches the body
digits next to it. The line box keeps its unscaled height.

## Lists

**Cards.** Each row is its own card: `--color-border`, `--radius-card`, at least 56 px high. No card ends in a
chevron or other arrow. Characters, allies and party members show a round initial; a character or unfinished
character with an SRD class shows its class icon there instead (see Visual language). Empty lists say so in one short
muted line (as today).

- **Tappable cards** (the whole card opens something: a row that links to a page, an item card that opens the
  item dialog, a note row, a party card, a settings choice) get an accent wash: `--color-surface-tappable`, the
  raised surface mixed with the accent (11% in light themes, 4% in dark ones), via `list.row-tappable`. The link or
  button stretches over the whole card; the card's own buttons and fields sit above it (`list.row-actions`).
- **Flat cards** (nothing to tap as a whole: Coins, Carrying, the HP card and the other sheet groups, the member
  page's HP and AC card, the Editing and Archived bars, an archived character's item rows, a campaign row while
  renaming) use the page colour, `--color-surface`, with the border (`list.row`, `sheet.group`).
- A flat card that holds a list of rows keeps its Add or Save button out of the card, right under it (Resources,
  Spell sets).
- Dialogs, menus and floating error messages stay on `--color-surface-raised`.

## Visual language (Phase 18)

- **Two icon families.** Game content (damage types, what a spell does, spell schools, conditions, classes) uses
  solid glyphs from game-icons.net, CC BY 3.0, credited in Settings. `scripts/game-icons.ts` downloads the chosen
  glyphs into `src/components/icons/gameIcons.ts`; `GameIcon` draws one. Controls and symbols (filter, search, range,
  duration, action, bonus action, reaction, longer casts) use our own line icons in `icons.tsx`, 24 grid, stroke 2. No
  Lucide. Solid against line keeps content and controls apart.
- **Spell badge.** Built from the spell's data, never artwork (`badgeParts` in `src/spells/spellVisual.ts`): its
  damage types; else, for damage rolls with no known damage type, the damage glyph in the text colour; else
  healing; else the first condition it causes; else its school in muted grey.
- **Radial rule.** `RadialIcon` cuts a badge with several parts into equal wedges around its centre, the first
  starting at the upper left, each wedge its own glyph in its own colour. Each glyph shrinks and moves out along its
  wedge: 70% size and 20% out for two, 60% and 25% for three, 50% and 32% for four or more. With the frame, each wedge
  also draws its part of a rounded square filled with its colour at 14% over the surface and edged at 45%. Small type
  icons in a details line follow the same rule without the frame.
- **Game colours.** `--color-damage-*` (the three physical types share `--color-damage-physical`), `--color-healing`,
  `--color-hp` and `--color-temp-hp` (temporary hit points from a spell too: the healing icon in
  `--color-temp-hp` with "temp" after the amount): the same in every colour set, one value for light and one for dark. Conditions
  use the accent, damage of no known type the text colour (`--color-text`), the school fallback the muted text
  colour. Each reaches 3:1 on the page, raised and tappable
  surfaces (`tokens.test.ts`); one that colours text needs 4.5:1.
- **Colour never alone.** Every type has its own shape, and every icon has a text label or sits next to text that
  says the same.
- **No hint text.** No instruction lines on screen ("Tap a condition to see what it does"). Controls are clear
  without them.
- **Sizes.** A framed badge is `--badge-size`; an inline icon in a details line `--icon-size-small`.
- **Proficiency mark** (Skills, MPMB's style, `ProficiencyMark`): one small SVG of `--proficiency-mark-size`, on a
  23 grid. The front circle (centre 9, 9, radius 6.5) is an outline when not proficient, its left half filled for
  half proficiency, filled when proficient or expert. The back circle (centre 15.5, 15.5, radius 5.5) is always
  drawn behind it, lower right, filled for expertise and a muted outline otherwise. A halo in the page colour
  (radius 9.2) around the front circle keeps a gap between them. Strokes are `--mark-stroke`, the mark
  `--color-text`, the back outline `--color-text-muted`; with forced colours CanvasText on Canvas. Half
  proficiency comes from the rules: a skill bonus of half the proficiency bonus that holds when not proficient
  (Jack of All Trades on every skill, Remarkable Athlete on Strength, Dexterity and Constitution skills), unless a
  larger share of the proficiency bonus counts on that roll instead. It shows
  only while the rules' numbers count. The state is in the row's accessible name ("Arcana, half proficiency").
- **Class icon** on character cards and unfinished characters: the `class.*` glyph of the class with the most
  levels, the first in the build on a tie, at `--icon-size` in the round initial's place and colour (`classIconOf`
  in `src/characters/classIcon.ts`). Matched by the SRD class id, so a homebrew class, a character without a
  class and a sheet filled in by hand keep the initial. Allies, party members and companions keep the initial.

## Dialogs

**Centred** on every screen size, at most `--dialog-max-width` wide, over `--color-backdrop`. Buttons on the
right, the main action last. Android Back closes a dialog (the existing history pattern).

A dialog that offers a choice orders its buttons Cancel, the destructive action, then the main action (Cancel,
Delete, Archive). It says what each action does in one short line each; an action that can't be undone says so.

**Form dialogs** *(default)* hold a few fields under the title, then the buttons in the same order: Cancel,
Delete when editing something that can be deleted, then the main action (Add, Save, Move). Nothing is saved until
the main action; Cancel and Android Back drop the changes. The main action checks every field: a field that isn't
valid shows its message under it, and the first such field takes focus. When the save itself is refused, one
short line above the buttons says why. After saving, focus returns to the button that opened the dialog unless
the screen's own section says otherwise. One shared component (`FormDialog`) for party members, allies, items, moving
an item or coins, renaming a place, and notes.

**What a delete removes.** A confirm dialog words its text from this table, so the user knows what goes with it.

| Deleted | What happens |
|---|---|
| Container item | Its contents drop to the container's holder. Notes about it are deleted. |
| Other item | Deleted with its notes. |
| Place | Its items, containers and their contents, its coins, and notes about the place and those items are deleted. |
| Character | Same as a place, plus notes about the character, and its companions. The confirm says "Delete removes Veylan for good.", "Its items, its containers and their contents, and its coins are deleted too.", "So are notes about Veylan and those items.", "Its companions are deleted too." (only when it has any, dismissed ones counted) and last "This cannot be undone." |
| Archived character | Nothing. Archiving is only a flag. |
| Party member | Its notes are deleted. |
| Ally | Only the ally. It holds no items and has no notes. Setting it aside deletes nothing. |
| Companion | Only the companion. Dismissing deletes nothing. |
| Resource | Only the resource. |
| Campaign | Everything in it is deleted. |
| Pack | Its entries leave the library. The confirm says "Characters keep the spells and items copied from it." and "Campaigns keep their switch for when you import it again." |
| Homebrew entry | It leaves the library. The confirm says "Characters keep the copies they have." |
| Homebrew pack | Its entries leave the library. The confirm says "Its 4 entries go too." and "Characters keep the copies they have." (no lines for a pack without entries). Campaigns keep its id, ignored: a new pack gets a new id. |

Items held by an archived character stay with it.

## Error messages

**Floating at the bottom.** The message floats over the page near the bottom edge, above the bottom bar on narrow
screens and in the bottom right corner on wide ones (at most 24 rem wide). It stays until dismissed. The live
region stays in the page and is filled when a message arrives (see `lessons.md` on `role="alert"`).

## Campaign page

In this order:
1. **Your characters**, with New character and Import character (see Import character below). Archived
   characters sit below them in a collapsed "Archived · 2" group, closed each time the page opens. Its rows keep
   the round initial but are muted. With only archived characters, the list says "All your characters are
   archived."
2. **Allies**, their own group: "Characters the DM gave you for now." under the heading, then Add ally (Phase 5).
   Each ally is a tappable row, oldest first: the round initial, the name in the heading font, under it the ally's
   conditions as small plain chips (left out when there are none), then one muted line "HP 7 / 11" ("HP 7 / 11 · 3
   temporary" with temporary HP). Set-aside allies sit below them in a collapsed "Set aside · 2" group, closed each
   time the page opens, with muted rows like archived characters. With only set-aside allies, the list says "All
   your allies are set aside." (see Allies below).
3. **Party**, the other players' characters (Phase 4), with Add party member. Every member's card is shown here,
   so HP can be changed without leaving the page. All, next to the heading once there is a member, opens the
   party page (`/party?campaign=...`) with the same cards and Add.
4. **Places**, where items and coins are left (Phase 4), with a New place field and Create, like New campaign.
   Every place is a row here, oldest first: the name in the heading font, opening the place page.
   All, next to the heading once there is a place, opens the places page (`/places?campaign=...`) with the same
   rows and New place.
5. **Notes** (Phase 4), with Add note: the latest 3 as note rows (see Notes below). All, next to the heading once
   there is a note, opens the campaign's Notes page (`/notes?campaign=...`).
6. **Content** (Phase 6, core rules Phase 8, PHB as a pack Phase 19): "Packs this campaign uses. The SRD is always
   on." under the heading. The core rules, only the SRD since Phase 19, have no switch. First a flat card with a small
   muted "SRD rules" heading and a switch per optional rule of the core rules ("Feats", on in every campaign at first).
   Then a flat card per pack, imported packs in name order, then homebrew packs in name order with a muted "Homebrew"
   tag, each with a switch labelled with the pack's name in the heading font (`role="switch"`). Imported and
   homebrew packs start off, except the Player's Handbook: a new campaign has it on when it is installed on the
   device, and it is on in every campaign that existed when it stopped being built in (Phase 19). Homebrew made
   before homebrew packs is in the "Homebrew" pack, which is on in every campaign that existed then. Without
   imported or homebrew packs, a muted "No packs yet. Import one on the Library page." and a tappable row "Browse the
   library" that opens the Library page. Homebrew packs have no optional rules. Under a pack that is on and declares
   optional rules, an "Optional rules" group with a switch per rule. A switch saves at once. A failed save puts the
   switch back and shows an error message. When a core rules file can't be loaded, the pack switches stay, the SRD
   rules card shows only the rules that did load, and the error message says "The SRD could not be loaded.".
7. **Levelling** (Phase 9, `level-up`): "How characters in this campaign gain levels." under the heading, then a flat
   card with two radio buttons, Milestone (the default) with the muted "You level up when the DM says so." under it,
   and Experience points with "Add XP after a session. The sheet says when a level up is due.". A choice saves at
   once; a failed save puts the old one back and shows an error message.

## Place page

`/place?id=...`: the place's name as the title, an up arrow back to the campaign, and Rename and Delete as icon
buttons in the header. Rename opens a form dialog with the name. Delete asks first and words what goes from the
delete table: "Its items, its containers and their contents, and its coins are deleted too.", "So are notes about
The Gilded Goose and those items." and "This cannot be undone."

The content is the Gear tab's Coins card and Items list for what is left there: the same fields, Move coins, Add
item, the item dialog and Move. A place has no carried weight and no attunement, so there is no Carrying card and
no Attune. Deleting a container there says "Its contents stay at The Gilded Goose." Wide: Coins on the left, Items
on the right. The place's Notes list goes below them, across the full width.

## Switching characters

**Tap the name.** On a character or ally page, the title has a small down arrow. Tapping it opens a short list
just under the title: your characters and your allies in this campaign, allies tagged "Ally", the current one
highlighted. Choosing one opens its page in the same tab. It is a menu button with a list (`aria-haspopup`),
closed by Escape, a tap outside or Android Back.

The list holds your characters first, then the campaign's allies, each ally with an "Ally" tag after its name.
Archived characters and set-aside allies are not in the list. On an archived character or a set-aside ally the
title still shows its name and the list holds the others; when no one else is left, it holds only the current one.
The ally page belongs to the Character section of the bottom bar and rail, like the character page; the Character
item still opens the character you opened last.

Companions (Phase 16, `companion-sheet`) follow their owner in the list, indented, each with its role as a tag
("Familiar", "Companion", "Steed", "Summoned"). Dismissed companions and those of an archived character are not in
the list. The companion page belongs to the Character section like the ally page.

## Character sheet

**Tabs** under the header: Overview, Skills, Gear (Phase 4), Actions (Phase 9), Spells (Phase 5), Features (Phase 13,
`features-tab`), Notes (Phase 4). Only tabs whose content exists are shown. The tab bar stays visible while the tab scrolls *(default)*. When the tabs don't fit the
width, the bar scrolls sideways on its own and the selected tab is scrolled into view. The page never scrolls
sideways.

**Undo** (Phase 5): after a play action, a small bar floats at the bottom like an error message (above the bottom
bar on narrow screens, bottom right on wide ones, on `--color-surface-raised`). It holds a button that says what it
takes back: "Undo long rest", "Undo cast Bless", "Undo damage", "Undo Channel Divinity", "Undo level 2 slot", "Undo
ending Bless", and a × that hides the bar until the next play action. Undo brings back the whole play state from
before that action as one change. The bar floats over the page so nothing moves when it comes or goes, and error
messages float above it. While it shows, the sheet gets extra bottom padding so its last controls can scroll clear
of it. Equip, Unequip, Attune and Unattune on the Gear tab count as play actions ("Undo equipping Shield", "Undo
unequipping Longsword", "Undo attuning Ring of Protection", "Undo unattuning Ring of Protection"): Undo switches the
item back and brings back the play state from before in the same save, so a state the gear ended (Bladesong by a
shield) holds again as it was (`gear-undo`). Undo of a cast or a line's Use that brought a companion up
(`companion-from-cast`, `companion-from-line`) also takes it back in the same save: a new one is deleted, one that came
back returns to how it was (dismissed, its hit points); a companion changed or deleted since stays as it is and only
the cast or Use is undone. It lasts until the next play
action, any other change (build, typed HP, coins, Prepared, adding, editing, moving or deleting gear, notes, adding,
bringing back or deleting a companion on the Companions card, Archive) or leaving the page, and isn't saved. A
long label is cut off with an ellipsis. After Undo or × the bar goes and focus moves to the selected tab; after Undo a
hidden status line says "Undone." Any change also clears a "Bless ended." line on the Overview or the Spells tab. Not
shown on an archived sheet.

- **Overview:** the HP card first (current, maximum and temporary HP, then an Amount field with Damage and Heal,
  then AC, speed and initiative in the same card), then Resources, Hit dice and Rest, then the ability scores
  grid, basics, and classes with proficiency bonus. On a locked sheet that isn't archived, each ability card's
  Modifier and Save and the HP card's Initiative open the Roll dialog (see Sheet rolls).
  - **HP bar** (Phase 18, `overview-visuals`): a full-width bar right under the HP numbers, `--hp-bar-height` high
    with round ends, its track the page colour washed with 8% text and edged in `--color-input-border`. Current HP
    fills from the left in `--color-hp`, temporary HP follows as a segment striped in `--color-temp-hp`
    (`repeating-linear-gradient`, 135 degrees), the rest stays empty. The bar spans the maximum, or current plus
    temporary HP when they reach past it, so both still show and the bar is full (`hitPointShares`). The bar has no
    number of its own: the Temporary HP field right above it says how much. At 0 HP, or with a maximum of 0, the
    track is empty. The bar is `aria-hidden`: the HP fields above already say the numbers, and a `meter` (WAI-ARIA
    1.2) holds one value, not two segments.
  - **Damage and Heal** apply the amount and save at once; the amount field clears after. Damage takes temporary
    HP first, then current HP down to 0. Heal raises current HP up to max and leaves temporary HP alone. Damage is
    off at 0 HP without temporary HP and Heal at max; an off button stays focusable (`aria-disabled`). An empty
    or invalid amount shows "Enter a number from 1 to 999." under the field and focuses it. Current and temporary
    HP stay typable. After an apply, a hidden status line reads out "Current HP 12. Temporary HP 0." On an
    archived sheet there is no amount field.
  - **Concentration reminder:** Damage while concentrating shows a bold line under the amount field, "Concentration
    save DC 11" (10 or half the whole damage, temporary HP included), with Dismiss. It is a live region, so it is
    read out. It goes away on the next change to the sheet, on Dismiss (focus then goes to the HP card's heading),
    or when the damage drops HP to 0, which ends concentration instead.
  - **Death saves** sit in the HP card while current HP is 0: "Death saves", a row of three marks for Successes
    (accent) and one for Failures (danger), read out as "2 of 3", then "Stable" at three successes or "Dead" at
    three failures, and the buttons Success and Failure, each marking one (a crit is two taps). Success is off once
    stable or dead, Failure once dead; a failure on a stable character starts over at one failure. After a mark the
    status line reads out the new count, "Successes 2 of 3.", unless stable or dead. Healing clears them. On an
    archived sheet only the marks and status show.
    **Roll** (`sheet-rolls`, step 5): on a locked sheet that isn't archived a secondary Roll comes first, before
    Success and Failure, named "Roll death save", with `aria-haspopup="dialog"`. It is off unless the character is
    dying (stable or dead), and stays focusable. It opens the Roll dialog titled "Death save", or "Death save +1"
    with bonuses (`roll-rules`): a death save takes every bonus to all saving throws, those that name no ability
    (a Cloak or Ring of Protection), never an ability's own save bonus or proficiency (SRD 5.1, Death Saving Throws: "aided only by
    spells and features that improve your chances of succeeding on a saving throw"). A bonus with `when: 'conscious'`
    stays out, as a dying character is unconscious: Aura of Protection (SRD 5.1, Paladin: "You must be conscious to grant
    this bonus") and a bonus that holds only while an item is held (the SRD's Staff of Power), as an unconscious
    creature "drops whatever it's holding" (SRD 5.1, Conditions, Unconscious). A manual sheet, or one with missing content, rolls a plain
    d20 for death saves. The parts are a muted line under the title, "Cloak of Protection +1". Then the tags and lines of the markers on death saves and on
    every save ("Advantage on death saves while holding the charm · From Lucky Charm" as a
    line), "d20 roll" with Normal ticked, Close and Roll. Roll rolls a d20 plus the bonuses and marks the result
    itself, as one play change with "Undo death save": a total of 10 or higher one success, 9 or lower one failure, a
    natural 1 two failures, a natural 20 back to 1 HP with the saves cleared (SRD 5.1, Death Saving Throws); the
    natural 1 and 20 go by the die. The dialog rolls once: Roll goes away, the d20 radios are off and focus moves to
    Close, as each save is its own turn. Under the result (`RollOutcomeView`, "Death save · 1d20 + 1") a muted line
    says what was marked, "Success, 2 of 3.", "Failure, 1 of 3.", "Two failures, 3 of 3. Dead.", "Success, 3 of 3.
    Stable." or "Back to 1 hit point.", read out after the roll. Close, Escape and Back return focus to Roll, or to
    the HP card's heading when a natural 20 took the card away. The roll goes into the history as "Death save · 1d20",
    or "Death save · 1d20 + 1" with bonuses.
  - **Conditions** (after the HP card): one flat card with the conditions that are on as chips, in SRD order, then
    "Exhaustion 2" ("Exhaustion 6 · Dead" at 6), or "No conditions." Each chip is a secondary button with its
    condition's game icon in the accent before the name (`condition.exhaustion` for exhaustion), and opens the
    **condition dialog** (Phase 18, `overview-visuals`): the icon and name as its title, a short plain explanation
    from SRD 5.1 Appendix PH-A (`conditions.explain.*`; exhaustion explains its current level with the levels below
    it, `conditions.exhaustionExplain.*`), then Close and Remove, Remove last as the main action since Undo takes it
    back. For exhaustion it is "Remove one level", which lowers it by one; above level 1 "Remove all" (secondary)
    comes before it and clears exhaustion in one change. With those three buttons they stack, full width, in the
    order Close, Remove all, Remove one level, since three don't fit in a row even at the dialog's widest. Close,
    Escape and Back return focus to the chip; after Remove focus goes to the next chip, else the one before (the
    exhaustion chip while a level is left after Remove one level), or to Conditions when none is left. The card
    ends in Conditions, which opens a form dialog "Conditions for Veylan": a "Conditions" group with a checkbox per
    condition (two columns when they fit) and an Exhaustion select (None, Level 1 to Level 6, "Level 6 · Dead").
    Save makes it one change; focus returns to Conditions. Switching on Incapacitated, Paralysed, Petrified, Stunned
    or Unconscious ends concentration, and a muted live line under the chips says "Bless ended." until the next
    change to the sheet. On an archived sheet the chips open the dialog without Remove and there is no Conditions
    button. Companion, ally and party member pages offer Remove wherever their Conditions button shows (not on a
    companion page that is read-only or an ally set aside), saved the same way as their Conditions button, with no
    Undo there; a companion's exhaustion has Remove one level and Remove all like a character's. In list cards that
    open a page (companion, ally and party member rows) the chips stay small plain tags with a small icon.
  - **Resources** (after Conditions): one flat card, a row per resource, the same layout for every resource: a top
    line with the name (heading font) on the left and the controls together in the top right corner (Amount for a
    pool, Use, Regain, Edit in Edit mode), then the dots on their own line under the name, then the muted lines. The
    name keeps at least `--item-name-min-width`; when the controls don't fit next to it they wrap onto a second line,
    still on the right, and next to controls the name is as tall as a button.
    **Dots** (Phase 18, `overview-visuals`) up to a maximum of 20, the same dots as spell slots
    (`_dots.scss`): filled while left, outlined once spent, the left ones first, in rows of exactly 10 so rows read as
    tens, with no number. A screen reader hears "2 of 3 left" instead. Above 20, such as Lay on Hands from paladin
    level 5, the dots line shows "35 of 50 left" instead. The dots are one shared component (`ResourceLeft`) with the
    Actions tab. A resource without a limit has "Unlimited" on that line. A pool (spent in any amount) has an Amount
    field before Use; an empty or invalid amount shows "Enter a number from 1 to 5." under the row. Use is off with nothing left and Regain with nothing spent (both
    stay focusable). Regain opens a form dialog "Regain Channel Divinity": How much, All or This many, with How
    many. Empty: "No resources yet." In Edit mode each line also shows its recovery in muted text ("Long rest · All
    back · 4 on a short rest · Any amount at once") and an Edit button, and Add resource sits under the card (off at
    50 with "You can add at most 50."). Add and Edit open the same form dialog: Name, Maximum, Spend any amount at
    once, Comes back (After a short rest, After a long rest, At dawn, By hand), How much (All, A set number, An
    amount I enter) with How many come back for a set number, and for a long rest Also on a short rest with How
    many on a short rest. Delete asks first in the same dialog ("Delete Channel Divinity?", "This cannot be
    undone."), then focus goes to the Resources heading. A hidden status line reads out "Channel Divinity 0 of 1
    left." after Use or Regain.
  - **Hit dice:** a flat card with "3 of 4 d8" per die size in use, or "No hit dice yet."; then Spend and one muted
    line "Spent on a short rest." Spend opens the same Short rest dialog as the Rest card and focus returns to it.
    It is off with nothing left ("No hit dice left.", or the "No hit dice yet." line) and not shown on an archived
    sheet. In Edit mode a Max d6, Max d8, Max d10 and Max d12 field, 20 dice at most in total.
  - **Rest:** a flat card with Short rest, Long rest and Dawn. Each opens a form dialog with one muted line on what
    comes back and the button Rest. Short rest asks "d8 to spend, 3 left" per die size in use, "HP regained" (the
    roll with Constitution), and "Wand regained" for each spent resource that comes back by an amount the player
    enters. Long rest and Dawn ask only those amounts, and are a confirm dialog when there are none. An empty field
    counts as 0. An amount goes up to what is spent ("Enter a number from 0 to 3."). HP regained without a hit die
    spent shows "Spend at least one hit die to regain HP." under the HP field. At 0 HP Long rest is off with "A
    long rest needs at least 1 HP." under the buttons. Focus returns to the button; a hidden status line says
    "Short rest taken.", read out again for the same rest twice. Not shown on an archived sheet.
    **Rolling hit dice** (`sheet-rolls`, step 5): each die field with dice left has a secondary Roll beside it
    ("Roll d8 hit dice"). It rolls the number in the field of that die and adds the Constitution modifier per die
    (SRD 5.1, Short Rest). "HP regained" counts the newest roll of each die size, never below 0, so rolling the d8s
    and then the d10s fills their sum; each roll adds only the change in that sum to the number in the field, so an
    amount typed in (Song of Rest) stays, and an empty field takes the sum. Editing a die's count after its roll
    takes that roll back out of "HP regained" and clears its line. An empty or too large number shows "Enter a number
    from 1 to 3." under the die field, which takes focus, and rolls nothing. Under the die field a muted line says
    what was rolled, "Rolled 12 · d8: 5, 3 · Modifier +4", read out with the field after it ("HP regained 19.") by a
    hidden status line in the dialog. Both fields stay editable and nothing is saved before Rest. The roll goes into the history as "Hit dice · 2d8 + 4".
    With Durable (`roll-rules`, PHB p. 166) each die plus the Constitution modifier counts at least twice the
    Constitution modifier, and at least 2. The line and the history name the dice it raised, "Rolled 11 · d8: 1, 5 ·
    Modifier +4 · Durable minimum 4 on 1 die" and "Hit dice · 2d8 + 4 · Durable minimum 4 on 1 die", and the
    status line reads it out after the dice. A roll with no die below the minimum shows nothing more.
    **After a short rest** (`regain-resources`), the same dialog offers each line used then (Arcane Recovery,
    Natural Recovery) that has a use left and a spent slot to regain, one at a time: "Use Arcane Recovery?" with
    what the rest and the offers so far did ("Short rest taken.", then "Level 1: 4 of 4 left. Arcane Recovery 0 of
    1 left." after a recovery) and its details ("Up to 3 slot levels · Level 5 at most · After a short rest"), Not
    now and Use. Use opens the line's dialog from the Actions tab; Not now, Cancel or Back keeps the use. Each next
    offer is checked against the character as the last one left it, so a line with nothing left to regain is no
    longer offered. The recovery is its own play change after the rest: the undo bar holds one action, so "Undo
    Arcane Recovery" replaces "Undo short rest" and takes back only the recovery. After that Undo the recovery is
    offered again only after the next short rest. When the last offer closes, the hidden status line reads out
    all of it, the rest and every recovery or refusal. Focus returns to the button that opened the rest. On the
    Resources card such a resource has a muted line "Used after a short rest". A resource a line gives back on
    initiative (`roll-moments`) has a muted line "4 back on initiative with none left", or "All back on initiative
    with none left".
  - **Companions** (Phase 16, `companion-sheet`): a flat card after Hit dice and Rest, in the left column. Each
    companion that isn't dismissed is a tappable row, oldest first: the round initial, the nickname or the creature's
    name in the heading font, its conditions as small plain chips, a muted line with the creature's name when
    nicknamed and what grants it ("Owl · Find Familiar", "Loose Shadow · While Riptide"; none for one added
    by hand without a nickname), and a muted "HP 7 / 12" line ("HP 7 / 12 · 3 temporary"). Empty: "No companions yet."
    Under the card, a secondary button per role with a grant without a companion out: "Add familiar", "Add companion",
    "Add steed", and one per summons, "Add Shadow". Grants that share a role share its button. A summons that
    holds only in a state shows its button only while the state holds and more than one creature fits; with one it
    comes up by itself, and one added by its button is bound to the state the same way. Then "Add any creature", on
    every character. At 20 (dismissed ones counted) the buttons are off with "You can add at most 20." A grant no
    creature fits says "No creature in the library fits Shadow." under the buttons, and its button is off when no grant
    on it has a creature that fits. Dismissed companions sit in a
    collapsed "Dismissed · 2" group with muted rows, Bring back and Delete (the page's confirm). Bring back is off with
    "Only one familiar at a time." ("Only one Shadow at a time." for a summons) while another of the same grant is
    out. After either, focus goes to the Companions heading. An add moves focus to the new row and a hidden status line
    says "Added Owl." On an archived sheet only the rows show, the dismissed group without its buttons. A manual
    character has only "Add any creature".
    - **Choice:** a button shared by grants that each offer a creature first opens a dialog titled like the button
      ("Add companion"): a tappable row per grant with its name ("Homunculus Servant") and, in a muted line under it,
      what grants it ("Infuse Item: Homunculus Servant"), left out when that has the same name (Steel Defender), then
      Cancel. A tap swaps in the library picker for that grant, titled "Add Homunculus Servant".
    - **Add:** the button opens the library picker with its own title ("Add familiar"): creatures only, those the
      grant allows at its level, no chips and no pack select; "No creature in the library fits." when none does,
      "Nothing matches." for a search. A tap adds at once. When the grant makes the owner pick a type (Find Familiar:
      celestial, fey or fiend, unless the creature already is one) or the summons follows the slot level, a form
      dialog "Add Owl" swaps in: "Type" radio buttons with none picked ("Pick a type." under the group when left
      empty) and "Cast at" (Level 1 to Level 9 from the spell's level, the spell's own level first), then Cancel and
      Add. A refusal ("Only one familiar at a time.", "You can add at most 20.") says why above the buttons, or under
      the picker's list. Cancel and Android Back close the whole flow and focus returns to the button.
  - Every play action (Damage, Heal, Use, Regain, a rest, Dawn, a death save, a condition) saves as one change.
    Wide: HP, Conditions, Resources, Hit dice, Rest and Companions on the left; abilities, basics and classes on the
    right.
- **Skills:** the skill list with its proficiency marks (see Visual language), passive Perception and initiative. Worn armour with a Stealth
  disadvantage gives Stealth a Disadvantage tag and "Disadvantage from Plate" in its line, unless a feat lifts it for
  that armour's category (Medium Armor Master, medium armour). On a locked sheet that
  isn't archived each skill's bonus and Initiative open the Roll dialog (see Sheet rolls); passive Perception stays
  text.
- **Proficiencies** (Skills tab, after the skill list): tools as rows (name, the ability and level as "Dexterity ·
  Expertise", and the bonus: that ability's modifier plus PB, or plus 2×PB for Expertise), then Languages, Armour
  and Weapons as short lists; an empty group says "None yet." in one muted line. A tool without an ability shows
  only its level and PB or 2×PB; a bonus that needs a missing score or level shows nothing. All in the body font.
  In Edit mode each tool is a card with its name, an Ability select ("No ability" or one of the six), the two
  choices as radio buttons and Remove; each list entry is a field with Remove; every group ends in an Add button,
  turned off with a short reason at 50 entries. A blank entry is kept on screen but not saved. Add tool, Add
  language and Add weapon open the Add from library flow (Library section): a picked tool comes as Proficient with
  its usual ability, a language or weapon as its name, and Simple weapons or Martial weapons as that text, all plain
  entries that stay editable; Armour stays free text (`check-run-small`). The
  creation guide uses the same editor. Wide: the four groups in two columns.
  On a locked sheet that isn't archived each tool row's bonus opens the Roll dialog for a tool check (see Sheet
  rolls).
- **Gear:** play, so always editable except on an archived character (then all text). A Coins card with a field
  per coin (Copper to Platinum), then Carrying: carried weight against capacity ("42.5 of 150 lb") and attuned
  items ("2 of 3"); the attunement limit is build data, a field only in Edit mode. Then Items, with Add item above
  the list, oldest first: each row a card with the name (the whole card opens the item dialog), "×3" when more
  than one, the total weight, an Attuned tag, and Attune or Unattune (only on items that need it) and Move. All of
  that stays on one line when it fits. The name always keeps room for about eight characters
  (`--item-name-min-width`); when the rest doesn't fit next to that, the buttons (then the tag and details if
  needed) move to a second line under the name, aligned to the end. A long name is cut off with an ellipsis within
  the space it gets (screen readers and the item dialog still get the full name). The refusal line below always
  takes a row of its own. A container's contents
  sit indented under it: first its own Add item, right under the container's row, then the contents or "Empty.", "Contents weigh nothing" when set, and the total weight of the container and its contents.
  Weight and value 0 show nothing. A refused action says why in one short line under its row or above the dialog
  buttons. The line under a row clears once a tap anywhere outside that row has landed (never on the press, so
  the page doesn't shift under the finger), or when the keyboard moves focus out of the row, and only comes back
  when the button is pressed again; a line above dialog buttons stays until the next submit. Wide: Coins and Carrying on
  the left, Items on the right.
  - **Item dialog:** name, quantity, weight per item in lb, value per item with its coin, Description (stored as the
    item's notes), Needs attunement, Is a container (not for an item inside a container), Contents weigh nothing
    (only for a container, whose quantity is always 1). Buttons Cancel, Delete (edit only), Save. Delete asks first
    in the same dialog; for a container with contents it says "Its contents stay with Veylan.", then "Notes about Backpack are deleted too."
    When editing, the dialog ends with "Notes about Backpack": a button per note (its heading, cut off with an
    ellipsis) and Add note. Either one swaps the item dialog for the note dialog, the same way Delete swaps in its
    confirm, so dialogs never stack and the item's unsaved fields are kept. Closing the note dialog brings the item
    dialog back with focus on the note's button, or on Add note after adding or deleting. Android Back on the note
    dialog or on the delete confirm also brings the item dialog back, with its unsaved fields.
  - **Move dialog:** "Where to" as radio buttons and, for a stack, "How many of 5". A container moves with its
    contents. The choices, in this order: the owner itself (On Veylan, or At The Gilded Goose on a place page),
    its own containers (In Backpack), each of your other characters that is not archived (Give to Brom) followed by
    its containers (In Quiver on Brom), then each other place (Leave at The Gilded Goose) followed by its containers
    (In Chest at The Gilded Goose). After a move or delete, focus goes to the item's Move button in its new
    place, or to the Items heading when it left the list.
  - **Move coins** sits under the Coins card and opens a form dialog: "Where to" (Give to Brom, Leave at The
    Gilded Goose) and a field per coin, where an empty field moves none. Nothing moves when one coin can't: "There
    are not that many coins here." or "That would put more than 999999 of a coin there." above the buttons, and
    "Enter how many coins to move." when every field is empty or 0. Focus returns to Move coins.
- **Spells:** using slots, casting, Prepared and ending concentration are play (always, except on an archived
  character, where everything is text); the spell list and the slot maximums are build (Edit mode). Wide:
  Concentration and Spell slots on the left, Spells on the right.
  - **Concentration:** while concentrating, a flat card "Concentrating on Bless" with End above Spell slots. After
    End, focus goes to the Spell slots heading. A cast that ends another concentration says so in a short muted
    line under it ("Bless ended."), until the next cast or End.
  - **Spell slots:** a flat card with a line per level that has a maximum, then the pact slots; "No spell slots
    yet." without any. A line shows the level ("Level 1", "Pact level 3") and a dot per slot, filled while left and
    outlined once spent, wrapping when there are many; extra slots follow as filled dots after a small gap. A screen
    reader hears the line as text ("Level 1: 2 of 4 left", "Pact slots, level 3: 1 of 2 left", the extra slots as
    below), the same text the status line announces after Use or Regain (`spell-rows`). Each line has Use and Regain (by hand); Use is
    off with none left and Regain with all left, staying focusable (`aria-disabled`). In Edit mode the card ends in
    a field per level (Level 1 slots to Level 9 slots, 0 to 9), Pact slots (0 to 9) and Pact slot level (1 to 5).
    **Extra slots** (a slot Font of Magic creates past the maximum, `regain-resources`) are a part of their own:
    "Level 1: 4 of 4 left · 2 extra", or "Level 6: 1 extra" for a level without a maximum. Use spends an extra slot
    first, and Use stays on while one is left; Regain only refills normal slots. A long rest takes extra slots
    away. When Use spends the last extra slot of a level without a maximum, its line goes, the status line says
    "Level 6: 0 extra" and focus moves to the Spell slots heading. The Cast dialog counts them in its slot
    choices ("Level 6 slot, 1 left"); the print and the highest slot level leave them out.
  - **Spells:** Add spell above the list in Edit mode (off with "You can add at most 300." at the limit). When the
    character has spell slots, its library picker starts on cantrips and spells up to the highest slot level (pact
    slots count), with an "All levels" switch above the search. A spell above that level is still added, and the
    status line says "Added Wish. No slot is high enough for it yet." instead of "Added Wish.". Then
    Cantrips and Level 1 to Level 9 as small headings, empty levels left out, names in alphabetical order; "No
    spells yet." without any. Each level heading is a disclosure button with the level and the number of rows
    shown ("Level 1 · 12") and an arrow, open by default; a tap folds or unfolds that level, locked or in Edit
    mode, and the folds stay while the sheet is open. Each row a card like an item row: the spell's badge (see
    Visual language) centred on the name, the name (a long name wraps onto more lines, never cut off), small
    outlined C and R marks for concentration and ritual (read out as "Concentration" and "Ritual"), the tag Always
    prepared, then on the right the Prepared checkbox (levelled spells that aren't always prepared) and Cast side by
    side. The checkbox stands alone without a visible label, read out as "Bless prepared", with a full touch target.
    Prepared and Cast stay on the right on a phone too; the name and its details wrap in the space left. The whole
    card is tappable, Prepared and Cast stay on it: in Edit mode it opens the spell dialog, otherwise the spell view
    (also on an archived sheet). On an archived sheet there
    are no buttons and a prepared spell gets a Prepared tag. **The details line** sits under the name, beside the
    badge, muted in the small size, for a spell from the library: the casting time symbol, then the parts in the
    order of the spell's line, the attack with what it deals, then the save with what it deals: "Attack +7",
    "Attack" or "On a weapon hit", the count ("3 darts"), each damage roll as its type icons and dice ("8d6"), the
    save with its DC, "DC 15 DEX", or "DEX save" without the rules' numbers (`actions-spells`), the count when only
    the save deals damage, the save's damage, each condition as its icon and name,
    healing as the healing icon and its amount (temporary hit points in `--color-temp-hp` with "temp" after the amount, "5 temp"), then the range icon and a short range ("60 ft", "Self, 15 ft",
    "Touch"). So Magic Missile reads "3 darts · 1d4 + 1" and Branding Smite "On a weapon hit · 2d6 · Self". The parts wrap between each other on a narrow screen; every icon is read out by name ("Action", "8d6
    Fire", "Range 60 ft"), and Cast takes the line as its description. On a character filled in from the rules the
    numbers are the spell's at the level it is cast at without a choice; on a manual character, or for a spell the
    rules give no numbers, the line shows what the entry gives: its dice as written, a cantrip at its first dice, no
    to-hit or DC, and "+ modifier" where the spell adds the caster's modifier ("1d8 + modifier"). Half on save,
    growth and the rest of the old line are in the spell dialog. A spell added by hand gets a plain badge with its
    level in muted text (0 for a cantrip) and no details line. While the rules or the library load, a library
    spell's badge stays empty and it has no details line yet (`spell-rows`).
  - **Search and filters** (`spell-filters`): above the levels, once the list has a spell, a search field with the
    search icon (read out as "Search spells", no placeholder) and beside it the Filters icon button, read out as
    "Filters", or "Filters, 2 on" with the count also as a small accent badge on its corner. At 360 px the field takes
    the width the button leaves. The search matches part of a name in any case. Filters opens a centred dialog
    "Filters" with a small heading and a wrap of toggle chips per group, in this order: Casting time (Action, Bonus
    action, Reaction, Longer cast, with their symbols), What it does (Damage, Healing, Conditions, Utility,
    with their glyphs; Summons waits for a pack field), Damage type (the 13 types, each glyph in its damage colour on a small round disc of the raised
    surface, so it keeps its contrast on a chip that is on), Save or attack, Concentration (Any, Concentration, No
    concentration: one choice), School (the eight schools with their glyphs), then the Prepared only switch while a
    class prepares from its whole list. A spell matches any choice within a group and must match every group. A
    spell without a library entry (added by hand, or while the rules or the library load) matches only while no
    group that needs the entry is on (casting time, what it does, damage type, save or attack, school); the search,
    Concentration and Prepared only still apply to it. Changes apply at once. The groups scroll between the title and
    the buttons, Clear all (every choice off, the search text stays) and the main "Show 6 spells", which closes.
    Escape and Android Back close too and keep the filters; focus returns to Filters. While a filter is on, a chip per
    choice sits under the search with its icon, its name and a cross, read out as "Remove Fire"; removing one moves
    focus to the next chip, else the one before, else Filters. Under them, also with only search text, the muted
    "Showing 6 of 36": the rows left of all the rows the list has. Level headings count the rows left and keep their
    folds. When nothing is left, "No spells match." instead of the levels. The search and filters are kept per
    character in memory only: they stay when switching tabs or characters and are gone when the app closes. A tick,
    untick or save that takes a spell out of the filtered list moves focus to its level heading, or the Spells
    heading when the level is gone.
  - **Cast dialog:** "Cast Bless", a bold danger line "Stunned means you can't take actions." while an
    incapacitating condition is on (casting stays allowed), the spell's notes in muted text, then on a character
    filled in from the rules the spell's line for the slot chosen, muted in the small size and without the growth:
    a slot at its level (Fireball's "8d6 fire" becomes "9d6 fire" with "Level 4 slot"), the pact slot at the pact
    slot level, "No slot" at the spell's own level, or at the level a free cast casts it while that free cast's
    resource is chosen (Infernal Legacy's Hellish Rebuke as a 2nd-level spell), a cantrip at the character's level.
    The line is read out again when it changes (`spell-lines`). Then Slot as radio
    buttons: each level with a slot left from the spell's level up ("Level 2 slot, 1 left"), "Pact slot, level 3"
    when it is high enough, and "No slot" with "For rituals, cantrips or a feature." under it; the lowest slot is
    chosen first. With resources, "Also use a resource" shows a Resource select ("Channel Divinity, 1 left") and,
    for a pool, an Amount (1 to what is left). A resource with none left says "Channel Divinity has none left."
    above the buttons. **Roll after casting** (`sheet-rolls`, slice 4): a checkbox after the resource, only on a
    locked sheet that isn't archived and only while the spell's line at the chosen slot and resource has something to
    roll (a spell attack or dice; not Hold Person, Aid or a heal Supreme Healing maximises). It is remembered on the
    device, off at first. Cast saves the slot, the resource and concentration at once; focus returns to the spell's
    Cast. **Temporary hit points for the caster** come from a spell with a range of Self that gives them. A flat
    amount ("5 temporary hit points per slot level") is given at Cast, at the level cast, in the same save, keeping
    the higher of that and what the character has; the status line says "Gained 10 temporary hit points." or "Kept 12
    temporary hit points. The spell gave 10.", and Undo takes them back with the cast. Roll after casting then leaves
    the amount out. Dice (False Life, 1d4 + 4) are not given at Cast: Roll after casting rolls them in the Roll
    dialog, which gives them to the caster, or takes the player's own roll (see Sheet rolls). With Roll after casting
    off the player rolls their own dice and types the result into the Overview's Temporary HP field, as with damage.
    With Roll
    after casting ticked, Cast saves the same way and the spell's Roll dialog (see Sheet rolls) takes the Cast dialog's
    place at the level the spell was cast at, the same level the Cast dialog's line shows: the
    slot's, the pact slot's, a free cast's own or the spell's. The Cast dialog is gone first, and the Roll dialog
    keeps the history entry the Cast tap opened, so Back or Close closes it and focus returns to Cast.
    **A spell that summons** (`companion-from-cast`: Find Familiar, Find Steed, Pact of the Chain's Find Familiar)
    brings its companion up as part of the cast, from the Spells tab and the Actions tab alike, with rules only (not on
    a manual character). The one of its grant that is out, else the one dismissed last, comes back at full hit points
    with its form, nickname, conditions and spent uses, at the level cast when its creature follows the slot level;
    the status line says "Owl is back at full hit points." With none, the creature pick of the Companions card's Add
    takes the Cast dialog's place under the same history entry, "Cast at" not asked; a pick saves the cast and the new
    companion together and says "Added Owl.", a refusal ("You can add at most 20.") shows in the pick, and Cancel or
    Back closes it with nothing saved, no slot spent, and focus back on Cast. Exactly one creature that fits and no type
    to pick: added at once without the picker. No creature fits: the cast saves as before and nothing comes up. While
    the companions load, Cast on such a spell is off, on both tabs, with "Wait until the companions have loaded." under
    the row, and after they failed to load with "The companions could not be loaded.", so a cast never spends a slot
    without bringing one up; a Cast dialog already open then saves nothing and the status line says why. Other spells
    cast as before. With Roll after casting, the Roll dialog follows once saved. "Add familiar" on the Companions card
    stays the way to add one without a slot, and the card has no Cast.
  - **Spell view:** what a spell does, read-only, opened from its card outside Edit mode. The spell's name as the
    title, under it a muted line with the spell's own level and the library entry's school ("Level 3 evocation", "Conjuration cantrip"), or only the
    level for a spell added by hand ("Level 2", "Cantrip"). Then for a spell from the library the spell dialog's strip
    and effect lines (below), the spell's notes, and its library text. While the rules or the library load it shows
    the level from the spell and the library text's loading line, and fills in once loaded. Close is the only
    button; focus starts on the title, and Close, Escape and Android Back return focus to the spell's name
    (`spell-rows`).
  - **Spell dialog:** for a spell from the library, a strip on top with an icon per fact: the casting time symbol
    and the time without a reaction's trigger, and without the "1" of an action, bonus action or reaction ("action",
    "1 minute", "10 minutes", "reaction"), the range icon and the range as written, the duration icon and the
    duration without "Up to", then the components "V S M" with the C and R marks. Each fact is read out with its
    name ("Casting time"), the components by their names ("Verbal, Somatic, Material"). Under it a line per thing the spell does, in
    the words of the row's old line and with its icon where it has one: "+7 to hit" or "On a weapon hit", each
    damage roll with its type icons ("3 darts · 1d4 + 1 force each · +4 to one dart", "8d6 fire · half on save",
    "+1d6 psychic", "4d8 lightning instead of weapon damage", "1d8 + 4 fire to a second creature"), "DC 15 DEX",
    each condition with its icon ("Paralysed"), healing with its icon ("1d8 + 4 hit points"), the growth ("+1d6 per
    slot level") and "ignores resistance". The numbers are the row's; without them the entry's own, with "Attack"
    and "DEX save" for the to-hit and DC and "+ modifier" where the spell adds the caster's modifier ("1d8 +
    modifier hit points") (`spell-rows`). Then the form: Name, Level (Cantrip, Level 1 to Level 9), Always prepared and Prepared (levelled spells
    only, Prepared hidden while always prepared), Counts for (see Counts for below), Concentration, Ritual, Notes. Buttons Cancel, Delete (edit only,
    asks first in the same dialog: "Delete Bless?", "This cannot be undone."), then Add or Save. A save that
    raises a class over its maximum asks first (see Too many prepared). After saving,
    focus returns to Add spell or the spell's row; after a delete, to the Spells heading.
- **Notes:** the character's Notes list (see Notes below). Play, like Gear: always editable except on an
  archived character, where the rows are text and there is no Add note.
- **Wide:** the tab's content in two columns.

## Locked and editing

**One Edit button for the sheet.**
- Locked is the normal state. The build (name, race, classes, ability scores, saves, skills, maximum HP, AC,
  speed) shows as text.
- Play values always work, locked or not: current and temporary HP, resources, rests, death saves, spell slots,
  casting, Prepared and concentration, conditions and exhaustion. Resource definitions, hit dice maximums, the
  spell list and slot maximums are build, so only in Edit mode.
- Edit sits in the header actions. Editing shows a bar at the top of the content: "Editing. Changes save as you
  type." with Done. The fields become inputs; saving works as today (each valid change saves at once).
- Leaving the character or closing the app returns it to locked *(default)*.

**Archive and delete.** The trash button in the header opens one dialog: Cancel, Delete and Archive. After
Archive the page stays open in its archived state with focus on Restore; Delete returns to the campaign as before.
- An archived sheet is read-only: no Edit, and play values (current and temporary HP) show as text too. The tabs
  still work.
- A bar at the top of the content says "Archived. Restore to make changes." with Restore, which moves focus to
  Edit.
- Its trash button offers Cancel, Delete and Restore.
- The Character tab still opens the last character, archived or not.
- The Delete button on a character's row (campaign page) opens the same dialog: Cancel, Delete and Archive on an
  active row, Cancel, Delete and Restore on an archived one. Its accessible name is "Archive or delete Veylan" or
  "Restore or delete Veylan". After Archive, Restore or Delete the row leaves its list and focus moves to the
  "Your characters" heading, as after Delete before.

## Print sheet (Phase 7)

Written for the night run of 2026-12-06 (`sheet-export`), still to be approved.

- **Where:** Print sheet is a secondary button at the end of the Overview tab, below both columns (across the full
  width when wide), like "Done with this ally" at the end of the ally page. Not in the header: the header already
  holds Edit and the trash button, and the guide allows two actions there. Only on your own characters, locked or
  editing and on an archived one (making a PDF changes nothing); not on an ally or a party member.
- **Dialog:** a form dialog "Print sheet": a "Pages" group of checkboxes, one per page that would print something
  for this character (Character, Gear, Spells, Features and notes, Companions, Spell details, Feature details; Spells
  only with spells or slots, Companions only with a companion, the details pages only on a character filled in from
  the rules), the first five ticked. Under it the muted "Save the PDF, then print it from a PDF viewer.". Buttons
  Cancel and Make PDF.
  - In the Android app (Phase 12, `print-button`) the buttons are Cancel, Save PDF and Print, Print the main one, and
    the hint is left out. Print makes the PDF as Save PDF does, then opens Android's print dialog with the
    character's name as the job name (the file name without ".pdf" when the name is blank) and the save file name as
    the document name. Back from the print dialog keeps the page picker open, as a cancelled save does. After
    printing the dialog closes and the status line says "Sheet sent to the printer.", with the font notes as after
    saving. A phone without printing shows "This phone can't print."; any other failure "The sheet could not be
    printed.". Windows and the browser keep Make PDF and the hint.
  - While the character's items, notes and library load, a muted status line says "Getting the sheet ready." and
    no checkboxes show; if loading fails it says "The sheet could not be loaded." and an error message shows.
  - Make PDF with no page ticked says "Pick at least one page." above the buttons.
  - While the PDF is made, the checkboxes are off and the status line says "Making the PDF."; Make PDF does nothing
    more until it is done. Then the Windows and Android apps open the save dialog with the character's name as the
    file name ("Veylan Ostré.pdf"); the browser downloads the file.
  - Cancelling the save dialog keeps the dialog open, so another try or Cancel follows. A failed PDF or save shows
    an error message ("The sheet could not be made.", "The sheet could not be saved.") and keeps the dialog open.
  - After saving the dialog closes, focus returns to Print sheet, and a muted status line under the button says
    "Sheet saved." or "Sheet downloaded.", followed by "It uses a plain font because your chosen font can't go in a
    PDF yet." when the Looks font couldn't be embedded. The line clears when the dialog opens again.
- **Death saves** print on one row under their heading: "Successes" and three boxes, " · ", then "Failures" and
  three boxes (approved 2026-12-08). The row never splits across columns; in a column too narrow for both,
  Failures starts a second line.
- **Stealth disadvantage:** worn armour with a Stealth disadvantage prints "Stealth checks" in the combat part's
  "Disadvantage:" field, with the other disadvantages that always hold (`sheet-rolls`).
- **Spells page:** the spellcasting lines, the slots, then one table per level (cantrips first) with every spell the
  character can prepare, sorted by name: the stored spells plus, for a class that prepares from its whole list
  (cleric, druid, paladin), every spell on that list up to the highest level it can prepare, held or not
  (`prepare-from-list`, decided 2026-12-11: "1 list with all the spells, prepared or not"). Each row has the same
  facts, whether the spell is stored or only on the list. The From column names the class for a list spell ("Cleric"),
  also when the player stored it; in a multiclass, as on the Spells tab, a prepared spell names the class it counts
  for and any other the classes whose list has it ("Cleric · Druid"). The Prepared column is the pencil column: only
  an always-ready spell (domain or oath spells, a spell from outside a class) comes with the doubled mark; every
  other row has an empty box, prepared today or not. The Notes column starts with the spell's line as the Spells tab
  row shows it, growth included, then Concentration and Ritual, then the player's notes, all joined by " · " ("DC 14
  Dex · 8d6 fire · half on save · +1d6 per slot level · Mind the allies"); the column takes an equal share of the
  page width with the other wide columns and wraps the line inside it, between words (`spell-lines`). A manual
  character prints no line. Spell sets close the page, naming every spell of a set, also a list spell that isn't
  stored. A manual character and a class without a whole list (wizard, known casters) print their stored spells only.
- **Companions page** (`companion-share-print`, decided 2026-12-19): every stored companion, out, dismissed or held in a
  state (the cloak's shadow), oldest first, in two columns, each one section with the numbers its own page shows: read
  against the owner in its stored states, while the character's own pages print out of every state. The title is the
  companion's name, the subtitle its page subtitle and the creature summary ("Companion of Brom · Medium beast,
  challenge 1/4"). Then its page's marks as lines: "Dismissed.", "Not granted any more.", "Ends with Riptide.", "Spell numbers need a spellcasting class.". Then Armour class, Initiative, Speed in feet, Max HP and
  Current and Temporary HP left blank, three to a row, with "Max HP: At least 12 from Ranger's Companion" when a rule
  raised the maximum and "Other speeds" when it has them; the six scores with their modifiers, three to a row; the
  saves and the skills its stat block lists as tables; the other stat block lines; its Rules, Traits and one list per
  action timing, an attack with its stat block line and its uses as text ("Fire Breath · Recharge 5-6", "Howl · 1 per
  day"), headed by "Can't attack." or "One attack as a reaction." when a rule says so. No conditions. Its creature's
  pack adds its attribution to the footer.

## Export character (Phase 10)

Written for `character-share` (slice 1, 2026-12-12), with the decisions of that day.

- **Where:** "Export character" is a secondary button next to Print sheet at the end of the Overview tab; the two
  wrap onto two lines when the width runs out. Only on your own characters, in any state (locked, editing,
  archived); not on an ally or a party member.
- **Dialog:** a form dialog "Export Veylan" with one checkbox "Include notes", off by default because notes can be
  private, and under it the muted "3 notes about Veylan and its gear." ("1 note" for one). With no notes about the
  character or its items, neither shows. Buttons Cancel and Export.
  - While the character loads, a muted status line says "Getting the character ready."; if it can't load (the core
    rules included) it says "The character could not be loaded.", an error message shows and Export does nothing.
  - Export saves the file: the Windows and Android apps open the save dialog with the character's name as the file
    name ("Veylan Ostré.json"); the browser downloads it. Cancelling the save dialog keeps the dialog open.
  - A failed save shows the error message "The character could not be exported." and keeps the dialog open.
  - After saving the dialog closes, focus returns to Export character, and a muted status line under the button says
    "Character saved." or "Character downloaded.". The line clears when the dialog opens again.
- **What the file holds:** the character with its play state, the items it holds and those in its containers, its
  notes when ticked, all its companions (dismissed ones and those held in a state too), and the homebrew it and its
  companions use, the creatures of its held and recent Wild Shape forms included. Items left at a place, the
  campaign, the party and allies stay behind. Files are character share version 2; version 1 files still import.

## Import character (Phase 10)

Written for `character-share` (slices 2 and 3, 2026-12-12), with the decisions of that day.

- **Where:** "Import character" is a secondary button next to New character under Your characters on the campaign
  page; the two wrap onto two lines when the width runs out. A muted status line sits under them. The character
  comes into this campaign; there is no campaign picker.
- **Opening a file** works like Import backup. A refused file says why in the status line: "This file is not a
  Gefera character.", "This character is from a newer version of Gefera.", "This file is too large.", "This is a
  backup. Import it on the Campaigns page.", "This is a pack. Import it on the Library page.".
- **Dialog:** a form dialog "Import Veylan?" with one short line each, only those that apply, in this order:
  - "Veylan joins The Salt Road as a new character."
  - "With 14 items, 3 notes and 2 companions." ("With 1 item.", a zero part left out, no line for none).
  - Per homebrew pack: "Adds the homebrew pack Ember Brew with 2 entries." for a pack new to the device, or "Adds 2
    entries to your pack Ember Brew." for one already here. A new pack whose name is taken gets a number ("Ember
    Brew 2").
  - "1 entry is already here and stays as it is." The device's version is kept, even when it differs.
  - "This device lacks Tasha's Cauldron of Everything." then "What comes from it stays missing until you import it."
    An older version of an installed pack counts as there.
  - "Switch these on under Content: Xanathar's Guide to Everything, Ember Brew." for packs and optional rules that
    are off in this campaign, a new homebrew pack included. Nothing is switched on by the import.
  - "The Salt Road already has a Veylan. Both are kept."
  - Buttons Cancel and Import. Past 100 homebrew packs the refusal line says "You can have at most 100 packs." and
    Import adds nothing.
- **After Import** the dialog closes, focus returns to Import character, the status line says "Imported Veylan."
  and the character shows in the list. It comes in active, even when it was archived, with new ids for it, its items,
  its notes and its companions; each companion keeps its dismissed state and hit points, and its grant follows the
  new item ids. Nothing already on the device changes, and a companion that can't be stored stops the whole import. A failed import shows the error message "The character could
  not be imported." and keeps the dialog open.

## Sheet rolls (Phase 10)

Written for `sheet-rolls` (step 2, d20 rolls, 2026-12-12), with the decisions of that day. The attacks and their
damage (step 3), the spells (step 4) and the other rolls (step 5) were added the same day.

- **Where:** on a locked sheet that isn't archived, and on companion and ally pages that aren't read-only (Phase 16,
  `companion-rolls`, see Companion page and Ally page). In Edit mode, on an archived character, in the creation
  guide, on a dismissed or read-only companion, a set-aside ally and party pages the same numbers stay plain text.
  Rollable: on the Overview each ability card's Modifier (an ability check) and Save, and the HP card's Initiative;
  on the Skills tab each skill's bonus, Initiative, and each tool row's bonus (a tool check); on the Actions tab each
  weapon, natural weapon and unarmed strike line through its Roll button (see Attacks below). Not rollable: the score, passive Perception, AC, speed, HP,
  and a number the sheet doesn't know.
- **The number is the button.** Same font and weight as the text it replaces, on the tappable wash
  (`--color-surface-tappable`) with `--radius-button`, at least `--touch-target` both ways, so rows keep their
  height. It is a real button with `aria-haspopup="dialog"`, and its accessible name holds the visible text: "Roll
  Strength save +5", "Roll Athletics check +5", "Roll initiative +2", "Roll Thieves' tools check +5". An ability
  check's number is the modifier, so its name says so: "Roll Strength check, modifier +2".
- **What it rolls:** exactly the number the sheet shows, on a manual sheet and one with missing content too. An
  ability check adds what the rules add to checks without a skill (Jack of All Trades, Remarkable Athlete), so it can
  roll more than the modifier: its dialog names the parts.
- **Roll dialog:** opens first on every tap, never rolling by itself. Centred like every dialog, focus on the title.
  In this order:
  - The title with the bonus rolled: "Strength check +3", "Strength save +5", "Athletics check +5", "Initiative +2",
    "Thieves' tools check +5".
  - For an ability check with more than its modifier, a muted line with the parts: "Strength +2 · Jack of All Trades
    +1".
  - For a tool check, an Ability select on the tool's usual ability, the six abilities, and "No ability" first only
    for a tool without one. Another ability changes the title's bonus and the tags.
  - The advantage and disadvantage that always hold on this roll as accent tags, "Advantage from Rage",
    "Disadvantage from Plate" (armour with a Stealth disadvantage tags Stealth), and those with a condition as muted
    lines, "Advantage on Stealth checks that rely on moving silently · From Boots of Elvenkind". A check takes the
    markers on checks of its ability or of any; a skill those plus its own; a save those on its ability's saves or on
    every save; initiative, a Dexterity check, its own and those on Dexterity checks or on any. Nothing is applied for
    the player.
  - "d20 roll" with Normal, Advantage and Disadvantage, Normal ticked each time it opens.
  - Close and Roll; after a roll Roll reads "Roll again".
  - The result under the buttons, drawn by `RollOutcomeView` with the label ("Strength check · 1d20 + 3 · Advantage"),
    scrolled into view after each roll and read out by the same hidden status line as the tray's.
  - **Initiative moments** (`roll-moments`): an initiative roll gives back the resources of lines like Superior
    Inspiration that are at none, in the same tap and as one play change. Under the result a muted line per line
    applied, "Superior Inspiration: Bardic Inspiration 1 back.", also read out after the roll; nothing applied, no
    line. The undo bar names the lines ("Undo Superior Inspiration", several joined as "Undo Superior Inspiration and
    Perfect Self") and takes back only what came back; the roll stays in the history. Roll again applies again only
    when a resource is at none again. The tray never does this.
- Close, Escape and Android Back close it; focus returns to the number that opened it.
- **Attacks** (step 3): on the Actions tab every weapon line, natural weapon line and "Unarmed strike" has a "Roll"
  button in the row's button slot, before Use, in the secondary button style. Its accessible name is "Roll Longsword"
  ("Roll Dagger, thrown", "Roll Unarmed strike"); it opens the Roll dialog for the attack, always first:
  - The title "Longsword attack +5" ("Dagger attack, thrown +5" on a thrown line), then the tags and lines of the
    markers on this attack: those on every attack, on a weapon kind the line matched ("Advantage from Reckless
    Attack" on a Strength melee line), and those of the weapon item itself ("Advantage on attacks with Oathbow
    against your sworn enemy · From Oathbow"). A thrown line is a ranged weapon attack here, so it takes the markers
    on ranged weapon attacks and none on melee or one-handed ones, though its bonuses stay those of the thrown line.
  - "d20 roll" with Normal, Advantage and Disadvantage, then Close and Roll ("Roll again"), then the attack's result,
    labelled "Longsword attack · 1d20 + 5", as for the other rolls. A critical hit (see Critical below) adds a
    "Critical hit" tag under the result, and the status line reads "Critical hit." after it. Each attack roll, Roll
    again included, clears the damage result, so a damage result shown always belongs to the attack shown.
  - Then a flat card "Damage". A versatile weapon's melee line has a radio group "Grip" with "One hand · 1d8 + 3" and
    "Two hands · 1d10 + 3", one hand ticked; with Dueling each grip shows its own modifier ("One hand · 1d8 + 5",
    "Two hands · 1d10 + 3"). A thrown line has no grip. Then the "Critical" checkbox with "Doubles the dice." under
    it, muted. It is ticked after each attack roll that is a critical hit, and unticked after one that isn't: the
    kept d20 shows 20, or a number in the character's critical range (19 or 20 with Improved Critical, 18 to 20 with
    Superior Critical). The player can tick or untick it. While ticked, a muted line per feature that adds dice to the
    critical: "Brutal Critical +1d12", "Savage Attacks +1d12". These come only on a melee line of a weapon or natural
    weapon with damage dice, never a thrown, ranged or unarmed one, and use the weapon's own die (the grip's die for a
    versatile weapon). A natural weapon whose attacks are unarmed strikes, the Astral arms, is unarmed here and gets
    none (`roll-rules`: an unarmed strike is made "instead of using a weapon", SRD 5.1 p. 95); Form of the Beast's
    weapons count as simple melee weapons and get them. Then "Roll damage" (secondary, at the end), and its result under it, scrolled into view:
    "Longsword damage · 1d8 + 3", or with Critical the doubled dice plus the extra ones and a "Critical" tag ("Greataxe
    damage · 3d12 + 3 · Critical" with Brutal Critical). A damage roll never goes below 0.
  - A fixed damage shows as text in the card and has no button: "4 bludgeoning" for a plain unarmed strike (1 +
    Strength), "4 piercing" for a natural weapon that deals 1. A weapon without damage (a net) has no Damage card.
  - The hidden status line reads out the newest roll of the two.
- **Other rolls** (step 5): a death save on the HP card's death saves (see Overview), hit dice in the Short rest
  dialog (see Rest), HP in the level-up's Hit points step, starting gold in creation's Starting equipment, and
  Bolstering Magic's d3 in its regain dialog. Except the death save, each is a secondary Roll beside its field that
  rolls at once in Normal and fills the field, which stays editable; a muted line under it says what was rolled
  ("Rolled 12 · d8: 5, 3 · Modifier +4") and a hidden status line reads it out.
- **Spells** (step 4, decisions of 2026-12-12): one Cast button everywhere and no Roll on a spell line or a
  spellcasting line such as "Cleric spells". A spell rolls only through Roll after casting in the Cast dialog, from
  the Spells tab or the Actions tab. Its Roll dialog opens unrolled at the level cast. In this order:
  - The spell's name as the title. The save from the spell line as a muted line, "DC 15 DEX · half on save", unless
    a Save damage section has it. A heal without dice as text: "15 hit points" (Supreme Healing), "+10 hit point
    maximum" (Aid).
  - A **spell attack**: the advantage tags and lines from markers on attacks that name no weapon, then "d20 roll".
    Roll rolls the attack; a natural 20 ticks Critical on its damage, any other roll unticks it. Roll again rolls new
    attacks and clears the damage results that went with the old ones, each beam's and the Damage card's.
  - With **beams or rays** (Eldritch Blast, Scorching Ray), Roll rolls one attack each, "Eldritch Blast attack · Beam
    2". Under the buttons a card per beam, "Beam 1", with its attack result, its own Critical ticked on its own natural
    20, "Roll damage for beam 1" and that damage's result. A bonus to one beam is a muted line after them, "+3 to
    one beam".
  - **Darts without an attack** (Magic Missile): "Roll each dart" above the buttons, off at first and remembered per
    campaign. Off, one roll serves every dart as in the 2014 rules: the result shows that dart once per dart, the
    same dice each time, with a subtotal each, then "3 darts · 4 each · 12 total". On, each dart rolls on its own
    with a subtotal each. Either way the bonus to one dart is counted once in the total as its own subtotal and named
    under it, "+3 to one dart". The label counts the darts and shows one dart's roll: "Magic Missile damage · 3
    darts · 1d4 + 1".
  - **No attack and no darts**: Roll rolls the first part with dice. Save damage (Fireball, Ice Storm) adds "Half
    14", rounded down, under the result when a save halves it. Healing adds "11 hit points" or "9 temporary hit
    points", labelled "Cure Wounds healing". A spell on a weapon hit (Green-Flame Blade, a smite) names its part as a
    muted line, "On a weapon hit" or "Instead of weapon damage", with Critical above the buttons. It starts ticked
    when the newest roll of the session is a critical weapon attack: a natural 20, or a number in the character's
    critical range (19 with Improved Critical). After any other roll, a spell attack's natural 20 included, it starts
    unticked.
  - Then a flat card per other part, each with its heading, its button and its result: "Damage" with Critical after a
    spell attack (Fire Bolt, Ice Knife), "Second creature" (Green-Flame Blade's leaping fire), "Save damage" with the
    save as a muted line (Ice Knife, Lightning Arrow) and "Healing". Their button reads "Roll damage" or "Roll
    healing". A part without dice shows its number instead, "4 fire", and a part with a die the app does not roll
    (a d3) shows the spell line's text, "1d3 + 2 fire", with nothing to roll.
  - **Temporary hit points for the caster** (a spell with a range of Self, False Life): rolling them gives them to
    the character at once, keeping the higher of the roll and what the character has, as a play change joined to the
    cast's, so one Undo takes back both. The result says "Gained 7 temporary hit points." or "Kept 9 temporary hit
    points. The spell gave 6." in place of "7 temporary hit points", read out like any result. They are given once:
    their Roll, or Roll healing on their card, goes away and focus moves to Close. A sheet that refuses the change
    says "The temporary hit points weren't saved."
    A player rolling real dice types what the dice showed into "Your 1d4 roll", just above the Roll (on their card,
    above Roll healing), with "Use" beside it. It is like the level-up field for a typed roll, except that Use applies
    the number instead of a Roll filling it. Above the field, a muted line gives what the spell grants, "1d4 + 4
    temporary hit points" (on their card, under the "Healing" heading). A whole number from the dice's least to their
    most (1 to 4; 2 to 8 for 2d4) is needed, or the field says so under it, takes focus and nothing is given. Use adds
    the spell's modifier at the level cast (+4, or +9 with a level 2 slot) and gives the total the same way as a roll,
    once: the result shows what was added, "Your roll 3 · Modifier +4", then the Gained or Kept line, and both are
    read out. The field, its line and the Roll go away and focus moves to Close. After the app's Roll the field and
    its line go away too. A typed roll throws no dice and is not added to the roll history.
  - Critical ("Doubles the dice.") doubles only the dice of damage on the hit: a spell attack's damage and damage
    instead of a weapon's. Damage to a second creature and save damage never double. Several damage types each show
    a subtotal, then the total. A damage part never goes below 0.
- **History:** every roll goes into the tray's "Rolls this session" with its label:
  - d20 rolls: "Strength check · 1d20 + 3", "Wisdom save · 1d20 + 5", "Athletics · 1d20 + 5", "Initiative · 1d20 +
    2", "Thieves' tools check · 1d20 + 5".
  - Attacks: "Longsword attack · 1d20 + 5", and "Longsword attack · 1d20 + 5 · Critical hit" for a weapon attack's
    critical hit, a natural 20 or one in the critical range. "Longsword damage · 2d8 + 3 · Critical".
  - Other rolls: "Death save · 1d20", "Death save · 1d20 + 1" with a Cloak of Protection, "Hit dice · 2d8 + 4", "Hit
    dice · 2d8 + 4 · Durable minimum 4 on 1 die", "Hit points · 1d8", "Starting gold · 5d4 × 10", "Bolstering Magic ·
    1d3".
  - Spells: "Fire Bolt attack · 1d20 + 7", "Eldritch Blast attack · Beam 2 · 1d20 + 7", "Fire Bolt damage · 2d10",
    "Ice Knife damage · Save · 2d6", "Magic Missile damage · 3 darts · 1d4 + 1", "Cure Wounds healing · 1d8 + 3". A
    part is named only when the spell deals damage in more than one way.
  - A companion's or an ally's rolls carry its name first, in the dialog's result, the history and the read-out:
    "Wolf · Bite attack · 1d20 + 6", "Wolf · Dexterity save · 1d20 + 2" (the nickname when it has one). The
    character's own rolls stay unnamed. A companion's or an ally's critical hit never ticks Critical on the
    character's spell on a weapon hit (a smite).
- **Thrown dice** (Phase 14, `dice-throw`): every Roll dialog throws its dice as the Dice tray does (see Dice tray,
  Thrown dice): the same dice area, reveal after landing, tap to settle, "and 10 more", the Settings switches "Throw
  dice" and "Sound and vibration" (`dice-settings`), reduced motion, no WebGL2 and the load error. The roll, its history entry, the death save marks, initiative moments and play changes are
  saved at once; only what shows the result waits for the landing.
  - **One dice area per dialog, under the button that rolled.** The dice land where that roll's result will show,
    and the result replaces them there: under Close and Roll for a d20 roll, an attack, a death save and a spell's
    main roll; under "Roll damage" for an attack's damage; under each card's button for a spell's Damage, Save
    damage or Healing card and for a beam's damage. Each new roll in the dialog throws in its own place and cuts
    the throw before it short, which then shows its result at once. A result card whose dice were drawn is at least
    as tall as the dice area it replaces, as in the tray, so Critical, "Roll damage", the death save line and the
    moment lines under it stay put when the dice land. A result shown without dice (reduced motion, no WebGL2, after
    the dice failed, or after the 5 s wait for a slow first load) keeps its own height, as does a beam's attack card
    under the dice area all beams share.
  - **Several results from one tap** (one attack per beam or ray): all their d20s are thrown together under Close
    and Roll, and every beam card shows its result when they land. Shared darts (Magic Missile with "Roll each dart"
    off) throw the one dart rolled, once.
  - **What waits with the result:** the result card, the hidden status line, the death save's "Success, 1 of 3."
    line, the initiative moment lines, and Critical being ticked or unticked by an attack roll (so a natural 20 is
    not given away while the dice fly). Rolling damage while the attack's dice are still in the air lands them
    first: it uses that attack's own critical result and Critical shows ticked or unticked to match. The same holds
    for a spell attack: a beam's damage uses that beam's own attack, and the Damage card of a single spell attack
    uses that attack. Once the attack has landed, the box is the player's, and a change they make there wins.
  - **What stays instant:** the Roll buttons that fill a field (hit dice, HP in the level-up, starting gold, the
    d3) throw no dice and fill the field at once.
  - In a dialog with Roll gone after one roll (the death save), focus still moves to Close at once.

## Sheet filled in from the rules (Phase 9)

Added by `sheet-automation` in the night run of 2026-12-06 (authorised with "open decisions take the
recommended option and are logged"; to be checked). A character whose build comes from the library ("automated")
shows where its numbers come from and keeps hand edits as marked edits. A manual character looks and works as
before; the Details fields and the Spell sets card are new for every character.

- **Where a number comes from.** One muted line in the small size under the value it explains, words joined by
  " · ": "Base 15 · High Elf +1 · Shadow Touched +1", "From Cleric 2". A value set by hand (an override) adds an
  "Edited" tag on that line, and in Edit mode a Reset button ("Reset Max HP") that goes back to the calculated
  value. Sources name the class level when they have one ("Cleric 2"), else the entry ("Elf", "Criminal").
- **Filled in from the rules** (Edit mode only): a flat card at the top of the Overview, across both columns, with
  one switch. Turning it off asks "Keep the numbers, stop calculating them?" with "Most numbers stay as they are now
  and you change them by hand. Bonuses from features and items stop counting on saves, skills and initiative, and an
  initiative edit is dropped." and Cancel, Stop calculating. Turning it on opens a form dialog "Fill in from the
  rules": one muted line, then selects for Race, Subrace (only when the race has subraces), "High Elf subrace" and
  so on (only when the picked subrace has subraces, `subrace-chain`), Background and, per class
  row, "Class 1, level 4" and "Subclass for class 1" (only when the class has subclasses), each with None first. The
  selects start on the entries whose names match the sheet's race and classes. Race text that isn't the picked race
  or subrace name ("Wood Elf" picked as Elf) becomes the name shown; with no race picked the text stays as it is. A class row without a class says
  "Pick a class." under it. Fill in saves; the old HP, AC and speed and the hand-set marks become edits. Focus
  returns to the switch.
  - **Picks step** (`fill-in-picks`, 2026-12-11): when the entries bring choices, the button is Next instead of Fill
    in and leads to a second step in the same dialog: the muted "These come with what you picked. Pick them now or
    later on the Features tab.", then one pick card per choice as the sheet's Pick dialog shows it (checkboxes, or the
    library picker for spells and feats): the race's, subrace's, background's, each class's and subclass's choices up to
    the class levels, the choices of a feat one of them picks, then each class's cantrips and spells known. Buttons
    Cancel, Back and Fill in. Picks are optional: a choice left unpicked stays open on the Features tab. Fill in with a
    choice over its count says "Untick the extra picks first." Back returns to the entries as they were, and the picks
    start again on the next Next. Focus moves to the step on Next and Back.
- **Missing content bar:** when the library lacks an entry the build names (a pack switched off, removed or not yet
  imported on this device), a bar under the header like the Editing bar: "Shadow Touched is not in the library.
  Import or switch on its pack or rule to change the build." ("… are not in the library. Import or switch on their
  packs or rules …" for several, names joined by ", "). It
  also shows when the entry's optional rule is off in the campaign (Martial Adept with Feats off). A held state change
  whose state no entry declares, or that drops a line its entry doesn't show, and a note going with a line its own
  entry doesn't show, gets a bar of its own in the same place,
  a line per holder: "Gloam Cloak names Steer the current, which the library does not have." A state whose entry
  the library has but without that state gets a line per entry and state after those: "Rage has no state Calm."
  (`phase-15-final`). Nothing stored hangs on
  it, so that bar locks nothing and the numbers stay worked out (Phase 15, `effect-additions`). Play keeps
  working; in Edit mode only the name, the Details and the switch can change, the rest shows as text. While the
  library is still loading the same holds, without the bar. While the bar shows, the numbers are the stored ones and
  the lines that break them down don't show (score parts, save and skill lines, Passive Perception, the Max HP, AC,
  speed and initiative formulas, a pool's shares on a resource's "From" line); Edited tags stay. Saves, skills,
  Passive Perception and initiative are totalled from the stored scores and marks as on a manual sheet.
- **Abilities:** each card ends with the parts line. In Edit mode the field is "Base score" and the line ends with
  "· Score 17". A cap that cut a bonus off ends the parts ("Base 19 · Elf +2 · Max 20"), and so does a minimum
  that raised the score ("Base 8 · Minimum 19 from Gauntlets of Ogre Power"). The save stat shows the total with
  every bonus. The save line "Save from Cleric" sits under it when a class grants the save; the save checkbox makes
  an edit, and save bonuses follow on that line ("Save from Paladin · Paladin 6 +3 · Cloak of Protection +1"). An
  edited score or save gets the tag and Reset. Moving a racial bonus stays in the creation guide.
- **Advantage and disadvantage** are markers: they never change a number, and Phase 10's roller reads them. A save
  that always has one gets an accent "Advantage" or "Disadvantage" tag after its total, and its line names the
  source: "Save from Barbarian · Advantage from Rage". Advantage on saves under a condition gets one muted line per
  source under the six cards: "Advantage on saves against being charmed · From Fey Ancestry". The source is the
  feature, feat or item that gives it, not its class level. They follow the active states and gear, as bonuses do,
  and stay while the missing-content bar shows (`advantage`).
- **Skills:** a skill has its line under its row when something adds to it: the source of its mark, then its bonuses
  ("Criminal", "Bard 2 +1"); in Edit mode the mark still cycles on a tap, which makes an edit with the tag and Reset.
  Under the passive Perception and initiative stats, one line "Passive Perception: Base 10 · Perception +3 ·
  Observant +5". Bonuses worth 0 are left out. A skill that always has advantage or disadvantage gets the accent tag
  after its bonus and the source on its line ("Advantage from Bladesong"); one on its ability's checks counts, so
  Rage's Strength checks tag Athletics. Under the list, one muted line per source for ability checks and for skills
  under a condition: "Advantage on Strength checks · From Rage", "Disadvantage on Perception checks that rely on
  sight, in sunlight · From Sunlight Sensitivity" (`advantage`).
- **Combat card:** after the stats, one line per calculated value: "Max HP: 8 + 5 + 5 + 5 · Constitution +4",
  "Armour class: Leather armor 11 · Dexterity +3", "Speed in feet: Elf 30", "Initiative: Dexterity +3". In Edit
  mode Max HP, Armour class and Speed set an edit, and an "Initiative bonus" field takes the place of the
  initiative stat. Then one muted line per flying, swimming, climbing or burrowing speed, also when locked: "Climbing
  speed 35 ft · From Ranger 6" (`small-additions`; the print lists them as "Other speeds" before the senses). Then one
  muted line per sense, also when locked: "Darkvision 60 ft · From Elf" (`sheet-gaps`). Then one muted line per
  source of resistances, then per source of immunities, also when locked: "Resistance to bludgeoning, piercing and
  slashing · From Barbarian 1", "Immune to charmed and frightened · From Path of the Berserker 6". They follow the active states,
  so Rage's show only while raging, and they stay while the missing-content bar shows, as the senses do
  (`resistances-on-sheet`). The print lists them as "Resistances" and "Immunities" after the senses
  (`small-additions`). Initiative with advantage ends its formula line with the source: "Initiative: Dexterity +2 ·
  Advantage from Feral Instinct". Markers on Dexterity checks and on any check count too, as in the Roll dialog.
  After the immunities, one muted line per source for death saves and for initiative
  under a condition: "Advantage on death saves while holding the charm · From Lucky
  Charm". The print has an "Advantage" and a "Disadvantage" field after Immunities, the rolls without the word:
  "Saves against being charmed · Initiative". With no source there, an attack with this weapon names the item:
  "Attacks with Oathbow against your sworn enemy". A state's advantage prints on its state line ("Raging: 1 minute · … ·
  Advantage on Strength checks and saves"), never in a total (`advantage`).
- **Hit dice, spell slots and classes** follow the rules: their maximum fields and the class rows are not offered in
  Edit mode on an automated character (the level-up dialog changes classes).
- **Resources:** a resource from the rules has its "From Cleric 2" line and under it its recovery line ("Short rest ·
  All back"), both also when locked, since the rules set them (`sheet-gaps`). In Edit mode its Edit
  opens a short form dialog "Edit Channel Divinity" with the source line and Maximum, and Cancel, Reset (when
  edited), Save; it has no Delete. A resource the rules make unlimited at this level (Rage at 20th) is a row with
  its name and "Unlimited" and no buttons. A pool another entry adds to names it with its share and notes: "From
  Fighter 3 · Martial Adept +1 · Superiority die d6".
- **Proficiencies:** locked, granted entries carry "From Criminal" after the name (tools on a line of their own). In
  Edit mode each group starts with its granted entries as rows (name, source, Remove); a removed one stays in the
  list struck through with "Removed · From High Elf" and Restore. The player's own entries follow in the existing
  editor.
- **Features tab** (after Spells, before Notes): only on a character filled in from the rules, once the library has
  loaded, like the Actions tab; it was a section on the Overview after Classes until `features-tab` (2026-12-11,
  changes Phase 9's D3), since the Overview got long on the phone. The tab holds the Features section, its heading
  first. Grouped by where they come from, a small heading per group (Cleric,
  Trickery, Elf, High Elf, Criminal, a feat, a magic item), each feature a flat card: the name in the heading font
  with a down arrow when it has rule text (a toggle button, `aria-expanded`), a muted line with "Level 2" and its
  notes ("Superiority die d6"), and a line per choice, "Tools: Playing card set" or "Spells: nothing picked yet",
  with a "1 choice open" or "1 too many" tag. The rule text opens under it. A race, subrace or background has a card
  of its own only when it has choices or notes, a class or subclass only while one of its choices is open ("Skills:
  nothing picked yet" with "2 choices open"). A complete choice of features ("Options") has no line when each pick
  has its own card, so an option shows once: Shadow Touched, then a "Shadow Touched: Wisdom" card. A pick named
  after its owner isn't prefixed again; the level-up summary says "Shadow Touched: Wisdom", not "Shadow Touched:
  Shadow Touched: Wisdom" (`sheet-gaps`). Empty: "No features yet." In Edit mode a choice with picks open or
  over has a secondary Pick button under its line ("Pick Skills for Cleric" as its name). It opens a form dialog
  "Skills from Cleric" with the same choice card as the level-up (checkboxes, or for spells the picked rows and Add
  spell), and Cancel, Save. Save makes it one build change; focus returns to Pick, or to the Features heading when
  the choice is complete and Pick (or the whole card) is gone (`level-up`). A choice the book lets the player change
  at a rest (the Armorer's model, Bestial Soul) keeps its line in Edit mode once complete, even when its pick has a
  card, with a secondary Change ("Change Options for Armorer" as its name) that opens the same dialog; focus returns to
  Change (`paragraph-picks`). The cantrips and spells known a class's level gives that its known spells don't hold yet
  (a pick skipped in a level-up) are choices on the class's card too: "Cantrips: Guidance, Sacred Flame, Thaumaturgy"
  with "1 choice open", or "Spells: Shield, Sleep". Pick ("Pick Cantrips for Cleric") opens "Cantrips from Cleric" with
  the level-up's Cantrips or Spells known card: the class's known ones as rows with Remove, and Add cantrip or Add
  spell for the levels the class can learn, starting on its list with All spells and its schools as a hint. Save
  changes the class's known spells as one build change. A class that prepares gets only the cantrips, a spellbook's
  free spells stay with Add to spellbook, and nothing is raised while content is missing. The printed Features page
  leaves these choices off, since the Spells page lists the class's spells (`open-spell-picks`). A
  feature that replaces another (Blessed
  Strikes, Favored Foe) leaves the replaced one off the list. In Edit mode a feature an optional rule adds, other
  than an option picked through a choice, has a secondary Remove at the end of its card ("Remove Blessed Strikes" as
  its name). A removed one stays in its group, after the others, as a card with its name struck through, a muted
  "Removed · Level 8" line and Restore ("Restore Blessed Strikes"); the feature it replaced comes back. Locked, a
  removed feature isn't shown. After Remove or Restore focus moves to the Features heading (`replaces`). A picked
  option or feat whose requirement no longer holds stops working until it holds again (PHB p. 165) and gets a tag per
  pick after the choice's other tags, naming only what fails: "Eldritch Invocation: Thirsting Blade not working, needs
  Pact of the Blade", "… needs Warlock level 5", "… needs a level in Warlock", "level 5" for the character level,
  "Strength 13", "medium armour proficiency", "the ability to cast a spell", a race or size joined by "or", several
  parts by "and". The pick keeps its card, and so does what it grants, but none of its effects apply: no bonuses,
  proficiencies, spells, resources, actions, states or notes, and a pick that needed it stops too. Its stored uses,
  spell rows with their notes and states stay stored but hidden (also from the Cast dialog's resources, the rest
  dialog's amounts and the Add spell list), and come back when it works again. Adding by hand a proficiency such a
  pick grants is refused under the field or in the picker: "Heavy armour comes from Heavily Armored, which is not
  working." Switching the sheet to manual keeps the hidden rows as hand-made rows the player can delete. The choice keeps
  its line while a pick is marked, in Edit mode the choice gets Pick, and a class or subclass keeps its card for it. A
  feat taken at an improvement level whose requirement fails gets the same tag on its own card ("Grappler not working,
  needs Strength 13"), with no Pick. Nothing is marked or stopped while content is missing. A choice card (creation,
  the level-up, the Pick dialog) shows the same text as a muted line under its count while the pick is ticked, and the
  printed Features page adds the marks to the choice's or the feat's line (`requirement-checks`, `lapsed-picks`).
- **Spells:** above the list, one muted line per casting class: "Cleric · 7 of 8 prepared · 4 of 4 cantrips", with
  "· Over by 1" when over (never blocks). A cantrips or known spells count still short is an open choice on the Features
  tab, where Edit mode has its Pick (`open-spell-picks`). A spell from the rules shows its source after its tags ("Trickery"); its
  dialog has the source line, Prepared and Notes only, and no Delete. Add spell's library picker starts on the
  spell lists of the casting classes that don't prepare from their whole list, with an "All spells" switch above the
  search (none when every casting class prepares from its whole list), followed by the "All levels" switch from the
  Spells tab; each switch drops only its own narrowing. It leaves out the spells already shown from a class's list
  (`prepare-from-list`). A class that keeps a spellbook (the
  wizard) leads its line with the book: "Wizard · Spellbook 8 · 5 of 6 prepared · 3 of 3 cantrips", with "· 2 free
  spells to add" while the book holds fewer than its levels give. Its book spells are rows from the rules that start
  unprepared, so the player prepares from the book; a spell a feature adds to the book (Undead Thralls) is one of them.
  In Edit mode a secondary Add to spellbook follows Add spell ("Add to Wizard spellbook" when more than one class
  keeps a book; off with "You can add at most 100." at the limit). It opens the library picker "Copy a spell into the
  book" with the spells of 1st level up to the class's highest slot level that aren't in the book or on the sheet yet,
  starting on the class's list with All spells; a pick adds it to the book (a build change), the status line says
  "Shield added to the spellbook." and focus returns to Add to spellbook. In Edit mode the dialog of a book spell the
  player picked or copied has a secondary Remove from spellbook where Delete would be; it takes the spell out of the
  book (a build change) without a confirm, as a feature's Remove, and focus moves to the Spells heading (`spellbook`).
  - **Whole list:** a class that prepares from its whole list (cleric, druid, paladin; not the wizard, who keeps a
    book) shows every spell on that list from 1st level up to the highest level it casts as if single-classed, from
    the campaign's packs, held or not. A list spell not on the sheet is a row like any other with a Prepared checkbox
    and no Cast; ticking it stores it, unticking a plain one takes it off the sheet again and the row stays,
    unprepared. In a multiclass such a row names its class or classes after its tags ("Druid", "Cleric · Druid"), as
    does a stored one that isn't prepared, and a prepared spell of the player's names the class it counts for. In
    Edit mode tapping a list spell opens its dialog with "From Cleric list", Prepared and Notes, and no Delete;
    saving it prepared or with notes stores it, refused with "You can add at most 300." at the limit (a save that
    stores nothing is never refused). When the rules later give the character a stored list spell (an oath or
    domain spell at a new level, a new subclass, a feat), the rules row takes its place and keeps its notes.
  - **Prepared only:** a switch at the end of the filter dialog (see Search and filters), only while a class prepares
    from its whole list. On, the list keeps cantrips, always prepared and prepared spells.
  - **Too many prepared:** a tick that raises a class over its maximum, also when it was over already, asks first
    in a confirm dialog "Prepare Bless?" with a line per class over, "That makes 9 prepared. Your maximum is 8." (in a
    multiclass "Cleric: that makes 9 prepared. Your maximum is 8."), and Cancel, Prepare anyway. Cancel and Back
    leave the spell unprepared; either way focus returns to the checkbox. Prepare on a spell set asks the same way
    ("Prepare Morning?") before preparing, with a line for every class over after it, also one the set doesn't
    raise; Cancel changes nothing, Prepare anyway prepares and says "Prepared Morning.", and focus returns to the
    set's Prepare. Saving the spell dialog asks the same way ("Prepare Bless?") before saving when the save raises
    a class over its maximum, also when it was over already: Prepared ticked, or Counts for moved to a full class. A
    save that raises no class, such as one that only changes the notes, never asks. Its Cancel and Back return to the spell dialog with the form as it was
    and focus on Prepared; Prepare anyway saves, and focus returns to the spell's row. Nothing asks while the rules
    are loading. While a class is over, a box under the count lines says "Too many spells prepared" with a line
    per class, "9 prepared, maximum 8." (in a multiclass "Cleric: 9 prepared, maximum 8."). The box and dialog
    lines wrap.
  - **Counts for:** the spell dialog of a prepared spell that is on more than one preparing class's list has a
    "Counts for" select below Prepared: first the class the rules pick for it (the one with the most room left), then
    the other classes whose list has it. The rules' pick saves nothing fixed, so the spell can move to another class
    later. A book spell, also one a feature adds to the book, counts for the book's class unless the player picks
    another class that can prepare it, and its row then names that class. Unpreparing a book spell keeps the pick,
    so a set prepares it for that class again. Copying a prepared list spell into the book keeps the class it
    counted for, and taking it out of the book keeps it prepared for that class as a list spell, which a set that
    named the book row names from then on.
- **Spell sets** (Spells tab, under Spell slots, every character): a flat card with a row per set: the name in the
  heading font, "5 spells", then Prepare, Rename and Delete. Prepare makes the set's spells the prepared ones at once
  and the status line in the card says "Prepared Morning."; it is play, so it works locked. When that would leave a class over its maximum it asks first (see Too many prepared above). Save as set sits under the
  card (off at 20 sets with "You can have at most 20 sets.") and opens a form dialog with Name; a name another set has
  asks "Replace Morning?" with "Its spells become the ones prepared now." and Cancel, Replace. Rename refuses a taken
  name with "You already have a set with that name." Delete asks "Delete Morning?" with "This cannot be undone."
  Empty: "No sets yet." Archived: rows without buttons.
- **Basics:** in Edit mode the race field of an automated character is "Race shown as" with "Leave it empty to show
  High Elf." under it. An automated character with a background shows "Background" with its name ("Criminal") after
  the race, locked or not, as text (`sheet-gaps`). Then "Size" ("Medium") when the race or subrace sets one or the
  player picked one (Custom Lineage), also as text and also in the print's top fields (`small-additions`). Then a small "Details" heading and Alignment, Personality traits, Ideals, Bonds, Flaws, Age,
  Height, Weight, Eyes, Skin, Hair, Deity and Backstory (traits, ideals, bonds, flaws and backstory as text areas),
  saved as typed. Locked, the filled-in details show under the race as label and text.
  - **Alignment** in Edit mode is a radio group "Alignment": the nine PHB alignments as a 3 by 3 grid of bordered
    choices (Lawful good, Neutral good, Chaotic good; Lawful neutral, Neutral, Chaotic neutral; Lawful evil, Neutral
    evil, Chaotic evil), three columns at every width with the radio above the centred name so whole words fit at
    360 px, then "Other" on a row of its own with the radio before the name. The picked choice takes the
    accent border and tint. A choice saves its name at once; arrow keys move through all ten. Other shows an "Other
    alignment" field that saves on leaving it or Enter. Picking Other from a grid choice brings back the Other text
    typed before on this screen, or leaves the field empty. Emptying the Other field keeps Other picked; text that
    matches a grid name picks that choice, and after Enter focus moves to it. Saved text that matches
    a grid name, in any case or as "True neutral", shows that choice; any other text shows under Other. A secondary
    Clear ("Clear alignment" as its name) follows while anything is picked; it empties the field and focus moves to
    Lawful good (`check-run-small`).

## Gear and actions (Phase 9)

Added by `gear-actions` in the night run of 2026-12-06 (authorised with "open decisions take the recommended
option and are logged"; to be checked). Equip works on every character; the numbers follow only on a character filled
in from the rules.

- **Equip** (Gear tab): an item the character holds outside a container that is a weapon, armour, a shield or a magic
  item gets Equip next to Attune ("Equip Rapier"); an equipped item gets Unequip and an "Equipped" tag after the
  Attuned tag. Both stay on the row's one line when they fit, like Attune. An item picked from the library before items
  had weapon and armour numbers gets Equip too on a character filled in from the rules, and takes the numbers from the
  library when equipped. A refused Equip says why under the row: "Only weapons, armour and magic items can be
  equipped." or "Only items carried outside a container can be equipped." On a character filled in from the rules,
  equipping, unequipping, attuning, moving, deleting or editing an equipped item changes AC, attacks and the item's
  resources in the same save. Moving an equipped item into a container or off the character unequips it. A magic item's
  spent charges and uses stay with the item while it is not equipped or not attuned, and come back with it. On a
  manual character Equip only marks the item. While the rules of a character filled in from the rules are still
  loading, Equip and Unequip, and Attune, Move and Delete of an equipped item, are off; tapping one says "Wait until
  the rules have loaded." under the row, or in the item dialog for Delete. Equip, Unequip, Attune and Unattune offer
  Undo on the sheet's undo bar; Move, Delete and the item dialog don't (`gear-undo`).
- **Item dialog:** after Contents weigh nothing, two groups, each a flat card with a bold legend and one checkbox that
  opens its fields:
  - **Weapon**, "It is a weapon": Weapon type (Simple, Martial) and Used for (Melee, Ranged) side by side, then
    "Damage dice, optional" and Damage type side by side (empty dice is a weapon that deals no damage, like a net),
    "Two-handed damage, optional", Properties as checkboxes in two columns (Light, Finesse, Thrown, Two-handed,
    Versatile, Ammunition, Loading, Heavy, Reach, Special), "Range in feet, optional" and "Long range in feet, optional"
    side by side, and "Magic bonus, optional" (0 to 5).
  - **Armour**, "It is armour or a shield": Kind (Light armour, Medium armour, Heavy armour, Shield) and Armour class
    side by side (no Armour class for a shield, which always adds 2), Adds Dexterity, "Dexterity at most, optional" while Adds Dexterity is on, "Strength needed,
    optional", Disadvantage on Stealth, and "Magic bonus, optional". On the Gear tab of a character filled in from the
    rules, light, medium or heavy armour then gets one checkbox per state of the character's rules that armour can be
    made for, named from the data: "Made for Dragon Wings". Never on a shield, never at a place. Ticked, that armour
    no longer blocks or ends the state. Unticking Armour or changing Kind to Shield drops the mark on Save; a mark for
    a state this character doesn't have stays on the item (`dragon-wings-armour`).
  - Every item has both groups, library copies too. Refused values say why under their field ("Enter dice such as
    1d8.", "Enter a damage type.", "Enter both ranges or neither."); the first refused field takes focus, the item's
    own fields first. Unticking a group drops its numbers on Save, and an equipped item that is then no weapon, armour or
    magic item is unequipped.
- **Combat card:** right under the "Armour class:" formula line, one muted line per armour warning: "Not proficient with medium
  armour.", "Plate needs Strength 15.", "More than one armour is equipped. The best one counts.", "More than one
  shield is equipped. Only one counts." Armour that needs more Strength also slows the character, as a part of the
  speed line: "Speed in feet: Base 30 · Plate -10".
- **Actions tab** (after Gear): only on a character filled in from the rules, once the library has loaded. The tab
  that was selected stays selected when the tab appears. Five sections in this order: Action, Bonus action, Reaction,
  Longer than a turn, Other. The first four headings start with their symbol from the Visual language (a filled dot, a
  plus in a circle, a return arrow, an hourglass) at `--icon-size`, decorative since the heading says the same; Other
  has none (`actions-spells`). Each holds flat cards, one per line, laid out like a resource row on the Overview: a
  top line with the name in the heading font on the left and the row's buttons (Use, Change, End, Roll) in the top
  right corner, then on its own line under the name what is left of the resource it spends, as the Overview's dots
  (`ResourceLeft`: dots up to 20, "35 of 50 left" above, "1 of 1 left" for a screen reader), or "Unlimited". When
  Use spends more than one resource, that line has each resource's name followed by its dots ("Turning", then
  "Channel Divinity"), wrapping between them, and a screen reader hears "Turning 1 of 1 left". While the line's
  state is on, its accent text follows on a line of its own. Then one muted line in the small size with the
  details, joined by " · ". Weapon attacks and spells have their own row layout (below). An empty section says
  "Nothing here yet." Wide: the sections in two columns.
  - **Action** starts with the attacks: a line per equipped weapon, a thrown weapon twice ("Dagger, thrown" with its
    range), and always "Unarmed strike". **On the tab** (`actions-spells`) an attack row has the spell rows' layout:
    the framed badge of its damage type (`damageParts`, the physical types in the physical colour; no badge without
    damage), the name in the heading font (a long one wraps), and under it the muted details line: "Attack +5", the
    type icon with the damage dice ("1d8 + 3", a versatile one "1d8 (1d10) + 3" or, when only the one-handed grip gets
    a bonus (Dueling), "1d8 + 5 (1d10 + 3)"; read out with the type, "1d8 + 3 Piercing"), the range icon with "80/320
    ft" (read out "Range 80/320 ft") or "Reach 10 ft", then as plain items "Magical", "From Form of the Beast" and "Not
    proficient". The items wrap between each other. On a locked sheet that isn't archived each attack row has "Roll" on
    the right, which opens the attack's Roll dialog (see Sheet rolls, Attacks). At 360 px the text column next to the
    badge is about 170 px with Roll beside it, so "Crossbow, light" stays on one line and its details take two. **The
    print's Actions** keep the text: "Rapier" with "+5 to hit · 1d8 + 3 piercing", "Crossbow, light" with "+5 to hit ·
    1d8 + 3 piercing · 80/320 ft", a versatile one as "1d8 (1d10) + 3 slashing". A weapon the character isn't
    proficient with ends its details with "Not proficient" ("Longsword" with "+2 to hit · 1d8 + 2 slashing · Not
    proficient"); the unarmed strike and natural weapons are proficient unless their rules say not
    (`check-run-small`). A form's attacks keep the card with the text line. **On the tab** the cantrips follow the
    attacks, then the feature actions, then the "Spells" fold last (`actions-spells`). **In the print** a line per
    spellcasting source follows the attacks, "Cleric spells" with "+5 to hit · Save DC 13" ("High Elf spells",
    "Shadow Touched spells"); the tab has no such line, as each spell row's details carry the to-hit or DC. Then the
    feature actions in the sheet's order, with their notes as the details ("Martial Arts die: 1d6"). A note
    that names a line goes with each of its entry's lines by that name only. One without a line, or naming a line its
    entry no longer has, that is only in a state goes with each line shown now that starts that state, whichever entry
    has it; any other, or one whose state no shown line starts, goes with the entry's first line in this order only,
    so an entry with one line shows all its notes there ("Gloam Cloak": the Turn the weave note on Turn the weave, the
    shadow's notes on Channel Divinity: Riptide while Riptide holds). The print's Actions follow the
    same rule; the print is made with every state off, so a note only in a state prints under that state in Combat
    only. The Features section and a resource's notes still show all of an entry's
    notes.
  - A spell cast for free (Shadow Touched's Invisibility) **on the tab** is one spell row in the fold of its casting
    time, whether a slot can also cast it or only the free use can (Infernal Legacy's Hellish Rebuke, a Mystic Arcanum
    spell); it has no line of its own (`actions-spells`). Its details line starts, after the level square, with the
    free uses left, "1 free left" or "0 free left", or one item per use named by what grants it when it has more
    than one ("Shadow Touched 1 free left"). While a free use is left, the Cast dialog opens on No slot with that use's
    resource ticked, so its line shows the free cast's level; with none left it opens on the lowest slot as usual. A
    spell only a free use casts keeps its row when the use is spent, with Cast off and "Hellish Rebuke has none
    left." under it. Its level square shows the level the free cast casts it at (a 2nd-level Hellish Rebuke shows
    2), while a spell a slot can also cast keeps the spell's own level. **In the print** a spell cast for free is a line in the section of its casting time, with its
    source and the spell's own line at the level the free cast casts it and its uses: "Tiefling · DC 12 Dex · 3d10
    fire · half on save" for Infernal Legacy's Hellish Rebuke as a 2nd-level spell, "Shadow Touched" alone for a
    spell without a line (`spell-lines`).
  - **Spells that can be cast now** (`spell-damage`, `spell-lines`, `actions-spells`): each cantrip the character
    knows and each spell of 1st level and up that is prepared or always prepared (any spell it knows for a class that
    prepares none, such as the sorcerer), with or without a line (Bless, Detect Magic), sits in the section of its
    casting time (Longer than a turn for minutes or hours). In the print they follow the spellcasting lines, and a
    spell whose only way to be cast is a free cast has no spell line of its own there: its free-cast line carries it.
    **Cantrips** are rows of their own, by name, after the attacks. **Spells that use a slot**, and those only a free
    use casts, fold under one "Spells · 3" row last in the section, after the features, only in a section that has
    them: a full-width tappable
    row in the heading font with the count and an arrow, at least `--touch-target` high, a disclosure button
    (`aria-expanded`), closed at first. A tap unfolds the spells under it by level, then name. The folds stay while the
    sheet is open, like the Spells tab's level folds. **A spell row** is a tappable card like the Spells tab's row: the
    spell's badge, the name with the C and R marks, under it the Spells tab's details line without the casting time
    symbol (the heading gives it), from the same row line, and Cast on the right. A spell that uses a slot starts its
    details with its level as a small filled square (`--letter-mark-size`, `--letter-mark-radius`, the muted text
    colour with the number in the surface colour, bold, read out "Level 3"), so it doesn't read like the outlined C and
    R marks. A save shows its DC, "DC 15 WIS", as on the Spells tab and in the spell and Cast dialogs; the printed sheet keeps "DC 15 Wis". A spell without a line shows only its range.
    Cast takes the details line as its description. The whole
    card opens the spell view (the Spells tab's read-only view); Close, Escape and Back return focus to the spell's
    name. At 360 px the text column is about 170 px with Cast beside it. **The print's Actions** list only the spells
    with a line, as text, with the ones cast in minutes or hours under Other. The details show only what the spell's data gives, in
    this order: the spell attack, or "On a weapon hit" for a spell that rides on one; the beams, darts or rays with the damage of each; the damage; the save with its
    DC and ability, then "half on save"; a bonus to one roll kept apart from the darts ("+3 to one dart"); the
    conditions it causes, helpful ones too; the healing; how it grows with a higher slot as the books put it; and
    "ignores resistance" for the damage type an Elemental Adept feat names ("ignores fire resistance" when the spell
    deals another type too). "Fire Bolt" with "+7 to hit · 2d10 fire", "Eldritch Blast" with "+7 to hit · 2 beams ·
    1d10 + 4 force each", "Magic Missile" with "3 darts · 1d4 + 1 force each · +1 dart per slot level", "Fireball"
    with "DC 15 Dex · 8d6 fire · half on save · +1d6 per slot level · ignores resistance", "Ice Storm" with "DC 15
    Dex · 2d8 bludgeoning + 4d6 cold · half on save · +1d8 bludgeoning per slot level", "Spiritual Weapon" with "+5
    to hit · 1d8 + 3 force · +1d8 per two slot levels", "Hold Person" with "DC 13 Wis · paralysed", "Cure Wounds"
    with "1d8 + 3 hit points · +1d8 per slot level", "Aid" with "+5 hit point maximum · +5 per slot level", a smite
    with "On a weapon hit · +1d6 psychic · DC 13 Wis · frightened". A spell attack without a save shows no DC
    (Guiding Bolt). A cantrip shows the character's level, a spell the lowest slot it can be cast with through its
    class: its own level, or the pact slot level for a warlock ("Hellish Rebuke" with "DC 14 Dex · 4d10 fire · half
    on save · +1d10 per slot level" at warlock 5). A spell its source casts at a fixed level shows that level without
    growth (Fiendish Vigor's False Life). The numbers are those of the spellcasting line
    the spell is cast with; a bonus to spell damage goes on the first damage roll (Potent Spellcasting: "Sacred
    Flame" with "DC 14 Dex · 2d8 + 3 radiant") or on each beam when it names the spell (Agonizing Blast). Known
    limit: damage to a second creature reads as more damage to the first (Green-Flame Blade's leaping fire). The parts
    wrap between each other on a narrow screen. No Use but **Cast** (`sheet-rolls`, slice 4): the Spells tab's Cast
    button and Cast dialog, offered when the Spells tab offers it (not on an archived sheet, also in Edit mode), with
    "Bless ended." read out when the cast ends another concentration. The text above is the print's; the tab shows the
    same numbers in the details line.
  - **Longer than a turn** holds the spells cast in minutes or hours, and shows only when it has one. **Other** holds free actions, then "Attacks per
    action: 2" when Extra Attack gives more than one.
  - **Use** spends what the line costs at once, as the Resources card's Use does ("Use Channel Divinity: Turn
    Undead"): the undo bar says "Undo Channel Divinity" and a hidden status line reads out "Channel Divinity 0 of 1
    left." Use is off when not enough is left and stays focusable. A refused Use says why under its line, as on the
    Resources card. A line that spends two resources (Harness Divine Power) shows each one's name followed by its dots,
    the text "35 of 50 left" above 20; read out as "Harness Divine Power 1 of 1 left". Use spends both at once, or neither when one is short; the undo bar names the
    line ("Undo Harness Divine Power") and the status line reads out each resource (`small-additions`).
  - **A line that gives back** (`regain-resources`): spent spell slots, pact slots or uses of a resource. Its
    details say what, each part wrapping on its own: "Up to 3 slot levels · Level 5 at most" (Arcane Recovery), "1
    spell slot · Level 2 at most" (Harness Divine Power), "All pact slots" (Eldritch Master), "1 spell slot · Level
    5 at most · Sorcery points 2 to 7" (creating a slot), "Spell slot to Sorcery points" (converting one),
    "Psionic Energy dice +1", "1 spell slot · Level up to a d3 roll · Or nothing back" (Bolstering Magic). A line
    without a cost shows what the resource it pays with or gives back has left, as dots. Use is off when
    nothing can come back, with a muted line under the row that says why and that the button points to: "No spent
    slot of level 2 or lower.", "No pact slot is spent.", "No spell slot is spent.", "Nothing to regain.", "No
    spell slot left.", "Not enough Sorcery points."; a cost that ran out shows only in its dots. All slots and a
    resource come back at once on Use. The others open a form dialog titled with the line's name, with Cancel and
    Use, even with only one option:
    - a budget (Arcane Recovery) asks a number field per spent level up to the cap, "Level 1 slots, up to 2" (an
      empty field is 0, "Enter a number from 0 to 2." past what is spent), with a live line "2 of 3 slot levels
      picked." under them;
    - one slot is a radio group Slot, "Level 1 slot, 2 spent", a bought slot with its price ("Level 4 slot, 0
      spent · 6 Sorcery points"), the lowest ticked and focused. A bought slot refills a spent one of its level, or
      else is an extra slot (see Spell slots);
    - converting is a radio group Slot, "Level 3 slot, 2 left", then "Sorcery points 18 of 20 left" and, when the
      gain doesn't all fit, "Only 2 fit." (allowed, the rest is lost);
    - Bolstering Magic first asks What comes back: Regain a slot (on yourself) or Nothing back (on someone else).
      Regain a slot asks the "d3 roll" (1 to 3) and the Slot radio shows only spent slots up to the roll. A
      secondary Roll beside the field ("Roll d3", `sheet-rolls` step 5) rolls the d3 and fills it, with a muted
      "Rolled 2 · d3: 2" under it, read out; the field stays editable. History: "Bolstering Magic · 1d3".
    A refusal shows above the buttons ("That is more than 3 slot levels.", "Pick a slot.") and the dialog stays
    open. Use pays the costs and gives back in one play change: the undo bar says "Undo Arcane Recovery" and the
    hidden status line reads out the changed slot lines, then the resources ("Level 1: 3 of 4 left. Arcane Recovery
    0 of 1 left."). Cancel or Back closes the dialog and focus returns to Use. A line used after a short rest
    (Arcane Recovery, Natural Recovery) has no Use: its details end in "After a short rest" and the rest offers it
    (see Rest). The print lists the same details. A line given back on initiative (Superior Inspiration,
    Relentless) has no Use either: its details end in "When you roll initiative with none left" and the initiative
    roll applies it (see Sheet rolls). The print lists these details too.
  - **A line that starts a state** (Rage, Bladesong, Avenging Angel, Dragon Wings): Use spends its cost and puts
    the character in the state in one play change (a line without a cost gets Use for the start alone); the status
    line adds "Raging active." While the state holds, the line shows an accent "Active" tag on its own line under the name line, under its dots when it has a cost, and End
    in place of Use ("End Raging" as its name); End takes the character out of it, the undo bar says "Undo ending
    Raging" and the status line "Raging ended." A short rest, a long rest and Dawn end every state. The state's
    numbers show on the sheet only while it holds, each with its source as any bonus: "Armour class: Unarmoured 10 ·
    Dexterity +2 · Bladesong +3", "Speed in feet: Base 30 · Bladesong +10", a resistance from Rage; a line that holds
    only in a state (Frenzy) shows only then. The print leaves every state off and lists what each gives as text
    after Immunities in the Combat fields: "Raging: Resistance to bludgeoning, piercing and slashing · Damage +2 with
    Strength melee weapons" (`states`).
  - **A state with a pick** (Starry Form's constellation, Form of the Beast's weapon): Use opens a small form dialog
    titled with the state's name ("Starry Form"), a radio group "Pick one" with the options by their short names
    ("Archer", "Chalice", "Dragon"), the first ticked and focused, and Cancel and Use. Use in the dialog spends the
    cost and starts the state with that option in one play change (the undo bar names the line as any Use); the status
    line says "Starry Form active with Archer." A refused Use says why in the dialog, which stays open. While the state
    holds, its tag reads "Active · Archer". When the book lets the pick change while the state holds (Starry Form from
    10th, not Form of the Beast), a secondary Change sits before End ("Change Starry Form" as its name):
    it opens the same dialog with the held option ticked and focused and Change as its main button, which swaps the
    option at no cost; the undo bar says "Undo changing Starry Form" and the status line "Starry Form changed to
    Dragon." Change on the option already held just closes the dialog. Cancel or Back closes the dialog and focus
    returns to the button that opened it; after Use, focus lands on
    End. The picked option shows as its own card on the Features tab ("Starry Form: Archer") only while the state
    holds, and its lines and numbers with it. A state within another (Form of the Beast in the rage) holds only while
    that one does, and End on the rage ends both. The print lists each option with what it gives after the state's own
    benefits: "Starry Form: Archer: Bonus action: Archer · Archer radiant damage: 1d8 + Wisdom modifier · Chalice: …
    · Dragon" (`state-picks-and-weapons`).
  - **A line that spends a slot or brings a companion up** (Primal Companion's Revive beast, Steel Defender's Revive
    defender, `companion-from-line`): a slot cost is a part of its details, "Level 1 slot or higher", and the line has
    Use even without another cost. With no slot of that level or higher left, pact slots included, Use is off and the
    line says "No spell slot left." (or "No slot of level 3 or higher left."). Use opens a form dialog titled with the
    line's name: the Cast dialog's Slot radio group without No slot, the lowest ticked, and Cancel and Use. Use spends
    the slot and the line's costs in one play change; the undo bar names it as any Use ("Undo Revive beast") and the
    status line gives the slot line, "Level 1: 1 of 4 left." A line that names a companion brings it up as a spell
    that summons does (see the Spells tab), with rules only: the one of its grant that is out, else the one dismissed
    last, comes back at full hit points ("Beast of the Land is back at full hit points."), its cast level as it was;
    with none, the creature pick takes the slot dialog's place under the same history entry (a line without a slot
    opens it on Use), and Cancel or Back saves nothing and spends no slot. Undo takes the companion back too. When the
    character doesn't hold the companion's grant, Use is off and the line says why: "Needs the spell Find Familiar."
    for a spell's summons the character lacks or whose row has lapsed, named from the library, or from the character's
    row of the spell when the library lacks its entry; else "Nothing to bring up.". While the companions load Use is
    off too, with "Wait until the companions have loaded.", and after they failed to load with "The companions could
    not be loaded.", so a Use, like a Cast of a spell that summons (see the Spells tab), never spends without bringing
    one up. A line that spends a slot and names a spell's
    summons casts it at the spent slot's level (a pact slot's level for a pact slot), or at the spell's own level when
    that is higher (Phase 16, `line-state-summons-forms`): a creature that follows the slot level
    comes up at that level, the pick never asks "Cast at", and one that comes back takes that level too, as after a
    cast. Any other line casts nothing.
  - **A line that heals** (Second Wind, Heal in beast form, `line-heal-roll`): its details say how much, "Hit points
    regained: 1d10 + 3" (the fighter level added) or "Hit points regained: 1d8 per slot level", on the print's
    Actions too; it is no feature note. With Roll after casting off (the Cast dialog's switch, remembered on the
    device), Use only spends and the player heals on the HP card. With it on, on a locked sheet that isn't archived,
    Use opens the heal dialog once the Use is saved, after the slot pick for a line that spends a slot, which takes
    the slot dialog's place under the same history entry. The dialog: the line's name as the title, a muted line with
    the amount at the spent slot ("Hit points regained: 3d8" for a 3rd level slot, the pact slot's level for a pact
    slot), then Close and Roll. Roll rolls once and heals in the same tap: the character's current HP up to the
    maximum, death saves cleared as Heal on the HP card does, or the form's hit points up to the form's maximum while
    in a form. Roll then goes away, and the result shows with "Current HP 14. Temporary HP 0." or "Form HP 30 of 34.
    Temporary HP 0." under it. A form whose creature isn't in the library heals nothing and says "This form is not in
    the library.". The roll history names it "Second Wind healing". Close or Back without rolling keeps the Use
    spent. One Undo after the roll takes back the Use and the healing together, named as the Use ("Undo Second
    Wind").
  - **Wild Shape and other forms** (Phase 16, `form-start`): Use on a line that starts a form opens the library
    picker titled with the state's name ("Wild Shape"), showing only the creatures that fit at the druid's level.
    Creatures the character took before and that fit come first under "Recently used", the last one first, then the
    others under "Other forms", none twice (`form-moon-recent`); with none of them fitting the list has no headings.
    Search narrows both groups. The character keeps its last 10 forms; Undo of the Use takes the entry back off, and
    End, rests and the form dropping leave the list alone. Tapping one spends the line's cost and starts the form in one play change, with no confirm step; the undo bar
    names it as any Use and the status line says "Wild Shape active with Wolf." Cancel or Back saves nothing. With no
    creature in the library that fits, Use is off and the line says "No creature in the library fits." While the form
    holds the line shows End, so changing shape is End, then Use again. The HP card opens with a form block: the
    state's name over the creature's ("Wild Shape" / "Wolf"), "Form HP" as text ("8 / 11", not typable) and a
    secondary "End Wild Shape", which moves focus to the Combat heading once saved. Damage and Heal in the Amount field act on the form: damage takes the character's
    temporary HP first, then the form's; Heal stops at the form's maximum. At 0 the form ends and the rest of the hit
    lands on the character's own HP; the status line says "Wolf ended at 0 hit points. 4 damage carried over." The
    character's own Current, Maximum and Temporary stay below as before. A form whose creature isn't in the library
    shows "This form is not in the library." with End only. Damage still acts on the form and its stored HP, with the
    status line "Form HP 4. Temporary HP 0." and the same carry-over at 0, where it says "Wild Shape ended at 0 hit
    points."; Heal is off, as the form's maximum is unknown. Undo of the Use takes the form away; Undo of a hit that
    ended it brings it back. Any rest, falling unconscious and dropping to 0 hit points end the form.
    While the form holds, the sheet shows the creature where Wild Shape replaces the character (`form-overlay`). The
    ability cards show the creature's Strength, Dexterity and Constitution, with "From Wolf" in the derived line, and
    the checks, tool checks and initiative use its modifiers; Intelligence, Wisdom and Charisma stay the character's. A
    save or skill is the better of the character's own (proficiency, expertise and bonuses kept, with the creature's
    modifier) and the creature's printed bonus; where the printed one wins, its derived line says "From Wolf". Passive
    Perception follows the Perception shown. The HP card's AC and Speed are the creature's, AC as one part with no
    armour, shield or other bonus, and its speeds and senses are the creature's only; Size on Basics is the creature's.
    Hit points, hit dice, proficiency bonus, resources, resistances and advantages stay the character's. A form card
    follows the HP card, titled "Wolf form": the creature's summary ("Medium beast, challenge 1/4"), the stat block
    lines the sheet doesn't show already (resistances, immunities, condition immunities, languages) and its traits. On
    the Actions tab the weapon and unarmed attack lines give way to the creature's attacks, "Bite" with "+4 to hit ·
    2d4 + 2 piercing · Reach 5 ft", then "Magical" when a rule makes them so, the attack's own text and its uses
    ("Recharge 5-6"); each rolls with the creature's numbers and the character's features (SRD 5.1, Wild Shape), into the
    character's roll history: a weapon attack takes the character's critical range, a melee one its extra critical
    dice, and the Roll dialog shows the character's markers that reach a natural weapon attack. A form whose rules say it
    can't attack shows "Can't attack" in place of its attacks, one that attacks only as a reaction "One attack as a
    reaction" before them, and "Attacks per action" counts the larger of the character's and the form's. The
    creature's other actions (Multiattack, a bonus action) are rows in their group with their text as details, and the
    line that started the form reads "Active · Wolf". Without a rule that lets the form cast, the spell rows leave the
    Actions tab and the Spells tab says "Can't cast spells in this form." with no Cast.
    Edit mode, print and the character file keep the character's own numbers.
    A Circle of the Moon druid (`form-moon-recent`) also starts the form from its Combat Wild Shape bonus line, with
    the same picker, which offers beasts up to challenge 1 from 2nd and the druid level divided by 3 from 6th, the
    table's swimming, flying and swarm limits kept. While the form holds a "Heal in beast form" bonus line shows, with
    "Hit points regained: 1d8 per slot level"; Use asks for a slot of 1st level or higher and spends it, then with Roll
    after casting on rolls the healing at that slot's level and heals the form (see A line that heals, `line-heal-roll`);
    with it off the player rolls and taps Heal on the HP card. From 6th the form's attacks show "Magical". From 10th the Elemental Wild Shape
    line spends two uses and its picker offers only the air, earth, fire and water elementals. From 18th Beast Spells
    lets any druid cast in a form, so the spell rows and the Spells tab's Cast stay.
  - **A natural weapon** (Form of the Beast's Bite, the Astral arms) is an attack line after the weapons while what
    gives it holds, its details with the reach and magic when it has them and where it comes from: "Bite" with "+5 to
    hit · 1d8 + 5 piercing · From Form of the Beast", "Tail" with "+6 to hit · 1d8 + 5 piercing · Reach 10 ft · Magical ·
    From Form of the Beast" (`state-picks-and-weapons`).
  - **How long a state lasts** follows on its Active tag when the book gives it: "Active · 1 minute", "Active · Archer
    · 10 minutes", "Active · Until dismissed". It is a reminder: nothing counts the time, and End stays the way out.
    The print's state line starts with it: "Raging: 1 minute · Resistance to …" (`state-endings`). A state change the
    character holds puts its own duration there instead, on the tag and the print alike: with the "Gloam Cloak"
    cloak attuned, Riptide reads "Active · 10 minutes" (Phase 15, `effect-additions`).
  - **A line off in a state** stays while that state holds, as a line that can't be used now (below): no Use, and its
    muted details end with "Not while Riptide" (the cloak's Draw the hood, Hide and Turn the weave while Riptide
    is up). A line that started a state keeps End, so a hood that is up can still come down. It is no short rest or
    initiative offer then either. **A line a held state change drops** doesn't show at all (Riptide's "Steer
    the current" while the cloak is attuned), and a state's benefits on the print leave it out too (Phase 15,
    `effect-additions`).
  - **A line that can't be used now** shows no Use, and no Cast or Roll either (a free cast's line off in a state can't
    be cast from the Actions tab, `phase-15-final`), and its muted details end with why: "Needs no heavy armour" (the
    Eagle totem's Dash in plate), "Needs light or no armour and no shield" (Bladesong's start in chain mail or with a
    shield), "Not while incapacitated" or "Not while unconscious" (a state that a condition ends), "Not while Riptide" (a line off in a state that holds). A state the app sees
    end (armour donned, a condition set) ends at once, with every state within it: its tag, End and its benefits go
    in the same save. Taking the armour off doesn't bring it back; Undo of the condition change or of the Equip does
    (`state-endings`, `gear-undo`). Dragon Wings in body armour says "Needs no armour" and equipping body armour ends
    them; a shield doesn't, and neither does armour marked "Made for Dragon Wings" in the item dialog
    (`dragon-wings-armour`).
  - **The unarmed strike** takes melee weapon bonuses, so a raging barbarian's reads "+5 to hit · 6 bludgeoning", but
    not Dueling's one-handed bonus (`state-endings`).
  - **Advantage on attacks** is one muted line per source after the last attack line, not a card: "Disadvantage on
    attacks in sunlight · From Sunlight Sensitivity", "Advantage on weapon attacks · From Fighting Spirit" while that
    state holds (`advantage`).
  - Archived: the same lines without Use, Change and End.

## Settings

Reached from the bottom bar or rail (Settings sits at the bottom of the rail). The page header "Settings", then
one group of radio buttons per choice, each option a card row: Theme (Follow system, Light, Dark), Colours (three
dots in that set: page, accent, text), Fonts ("Veylan Ostré" in the heading font over "Wisdom save +6" in
the body font) and Buttons (an inert "Cast" button in that shape). Radio circles are plain, in the accent colour.
A choice applies at once and is saved on the device, not in the backup.

Under the choices, a **Dice** group (Phase 14, `dice-settings`): the section title "Dice", then two switches, each
a tappable card row with the switch (`role="switch"`, in the accent colour like the radio circles) before its name.
Like the looks, a switch applies at once and is saved on the device, not in the backup. A failed save keeps the
choice for the session and shows "Your dice setting could not be saved on this device." once. No hint lines under
them: the settings rows have none.

- **Throw dice**, on at first. Off, no dice are thrown anywhere (the Dice tray and every Roll dialog): the result
  shows at once, as with reduced motion, and the dice code is never loaded. With it on, the system's reduced motion
  setting still turns the throw off.
- **Sound and vibration**, off at first. On, thrown dice clack as they hit the table and the phone buzzes once
  (30 ms) when they come to rest (see Dice tray, Thrown dice). Vibration is Android only: Windows, the iPhone and
  desktop browsers get the sound alone.

Under those, a **Library** group (Phase 6) with one tappable card, "Browse the library", which opens the
Library page. The Library page belongs to the Settings section of the bottom bar and rail. The SRD's CC-BY
attribution lives on the Library page, on the SRD 5.1 pack card.

Last, a **Credits** group (Phase 18): the section title "Credits" and one flat card with the game-icons.net line
("Game icons by Lorc, Delapouite, Sbed, Skoll and DarkZaitzev from game-icons.net, CC BY 3.0,
https://creativecommons.org/licenses/by/3.0/"), plain text since the app opens no outside links. The licence URI is
there because CC BY 3.0 §4(a) asks for it with every copy, and the line wraps anywhere so the URI fits a narrow screen.

## Library

Phase 6. Pack text is always shown as plain text.

- **Library page** (`/library`): "Library" as the title and an up arrow back to Settings, then a Packs section, a
  Homebrew section and a Browse section.
- **Packs:** an Import pack button, a muted status line under it, then a flat card per pack: the core rules first,
  SRD 5.1 with a "Built in" tag and no Remove, then imported packs in name order with Remove, the Player's Handbook
  among them. Homebrew packs have their own cards under Homebrew. A card shows the pack's name in the heading font,
  one muted line "Version 3 · 2014 rules · 5 entries", the attribution, and its notices in a collapsed "Notices · 2"
  group, all as plain text.
  - **Import pack** opens a file the same way as Import backup. A refused file says why in the status line: "This
    file is not a Gefera pack.", "This pack needs a newer version of Gefera.", "This file is too large.", "This pack
    can't take the place of the SRD or Homebrew.", "Already installed." (same version), "A newer version is
    installed." A new pack is installed at once ("Installed Example pack."). A higher version of an installed pack
    first asks "Replace Example pack version 2 with version 3?" with "Characters keep the spells and items copied
    from it." and Cancel, Replace ("Updated Example pack to version 3."). Focus returns to Import pack. When the
    pack changes while it is being imported, for example an older version is installed meanwhile or the pack is
    removed before Replace, an error message says "The pack changed in the meantime. Try again.".
  - **Remove** asks "Remove Example pack?" with "Characters keep the spells and items copied from it." and
    "Campaigns keep their switch for when you import it again.", then Cancel, Remove. After removing, "Removed
    Example pack." and focus moves to the Packs heading.
- **Homebrew:** the heading "Homebrew", one muted line "Your own races, backgrounds, feats, spells, items,
  creatures and more, in packs you switch on per campaign.", then New pack and New entry, and a muted status line under them ("Created My Brew.",
  "Renamed to Our Brew.", "Saved Ember Staff.", "Copied Ember Staff to Our Brew.", "Deleted My Brew.", "Exported 4
  entries.") until the next dialog opens. Then a flat card per homebrew pack in name order: the name in the heading
  font, one muted line "4 entries" ("1 entry", "No entries yet."), and Rename, Export and Delete (labelled "Rename
  My Brew" and so on). Export is off on a pack without entries, with a muted "Nothing to export yet." under it.
  Without homebrew packs, one muted line "No homebrew packs yet." and New entry is off with a muted "Make a pack
  first." next to it. At 100 packs New pack is off with "You can have at most 100 packs.". Homebrew entries are
  listed under Browse like any other entry, with their pack's name in their summary ("· My Brew").
  - **New pack** opens a form dialog "New pack" with Name, Cancel, Create; focus returns to New pack, or to the
    Homebrew heading when that was the 100th pack.
  - **Rename** opens a form dialog "Rename My Brew" with Name filled in, Cancel, Save; focus returns to Rename.
  - Both refuse a name another homebrew pack has, in any case, with "You already have a pack with that name.".
  - **Delete** asks "Delete My Brew?" with "Its 4 entries go too." and "Characters keep the copies they have.",
    then Cancel, Delete. After deleting, focus goes to the Homebrew heading.
  - **New entry** opens a dialog "New entry" with "What do you want to make?", the types as buttons in groups under
    small headings: Character (Class, Subclass, Race, Subrace, Background, Feat, Feature), Spells and gear (Spell, Item, Magic item), Lists (Tool, Language) and Creatures (Creature), then Cancel. References are never
    made here. A choice swaps in the editor ("New spell", "New magic item"). Android Back from either closes the
    whole flow. Save stores the entry, closes, and focus returns to New entry.
  - **Editor:** a form dialog with Name, the type's fields, then Effects for every type but spell, tool, language and creature,
    then Description (a text area: a blank line starts a new
    paragraph, a block where every line starts with "- " is a list), and Cancel, Save. A new entry's editor starts
    with a "Pack" select of the homebrew packs by name: the pack last saved into on this page visit, else the first.
    Editing an entry has no Pack select; an entry stays in its pack. Refused values say why under their field; the
    first takes focus. What no field can show is refused on the line above the buttons ("This entry does not fit in
    a pack yet. Check the fields."), so a saved entry always fits a pack. An edit keeps what the form doesn't show
    (an item's contents, source and facts), so saving an unchanged entry stores the same entry.
    - **Effects** (Phase 15): a group "Effects" with a card per effect in creation order, each one plain line ("+2
      Dexterity", "Darkvision 60 ft", "Proficient in Stealth", "Resistant to fire · While Raging", "Grants Forge
      Friends · From level 3"), or the muted "No effects yet.", then a secondary "Add effect", off at 30 with "You can
      add at most 30.". A refusal of the whole list shows under the group on Save and moves focus to Add effect, or to the group while
      Add effect is off: "You
      can add at most 30.", "Two effects clash. Delete one.", "A magic item cannot share a resource
      with other entries.", "One replacement among all its swaps needs two swaps or more.", "Only a weapon or armour
      can have effects. Remove them.". Nothing is stored until the entry's Save; the entry's Cancel drops every change to its
      effects too. A plain item shows the group only while "It is a weapon" or "It is armour or a shield" is ticked,
      since only those can be equipped, or while it still has effects, so they can be removed (`copy-and-items`).
      - **Add effect** opens a dialog "Add effect" with "What does it do?" and every kind as buttons in groups under
        small headings: Scores and proficiencies (Ability score increase, Ability score minimum, Proficiency,
        Advantage, Disadvantage), Combat and movement (Armour class formula, Speed, Sense, Resistance, Immunity,
        Bonus, Critical hit range, Extra critical dice, Quiet armour, Natural weapon), Resources and actions
        (Resource, Action, State, State change), Companions and forms (Companion, Creature rule), Spells (Spells, Spell list addition, Bonus to spells, Ignoring resistance, Healing
        dice at their highest), Options and features (Feature it grants, Choice, Swap, Note) and Rest (Hit Die
        minimum), then Cancel. A group that offers only some kinds (a class's proficiency groups: Proficiency and
        Choice) shows only those, and a group without any is left out. A choice swaps in the kind's form on the same
        history entry, so Android Back closes the whole flow.
      - **An effect's form** is a form dialog titled with the kind ("Speed"), its fields, a collapsed "More" row with
        the rare fields ("From level, optional" on every kind; "Highest score, optional" on an ability score
        increase; "Feet added if it has the sense already, optional" on a sense; "Replace a pick" and, with free casts,
        "Free casts at level, optional" on a choice; "One replacement among all its swaps" on a swap; those of the
        play forms and the companion forms below; and Edit as JSON last on every kind), open at first when one of them holds a value, then Cancel, Delete when editing, Save. Save checks every field and the pack's rules for the effect
        (a field's message under it, the first takes focus and opens More if it is there; what no field can show says
        "This effect does not fit yet. Check the fields." above the buttons), so a card is always a valid effect. Save
        and Cancel on an effect return focus to its card; on a new one Save moves focus to the new card and Cancel to
        Add effect; Delete moves focus to Add effect.
      - **Edit as JSON** (Phase 15, `effect-json`): the last row under More, a muted toggle like More ("Edit as JSON",
        `aria-expanded`). Opening it fills a monospace text area "Effect as JSON" (`--font-mono`, no spelling or
        capital help) with the effect as Save would store it now, pretty-printed; while the form doesn't fit yet, the
        saved effect, or `{ "kind": … }` for a new one. A field changed while it is open fills it again, unless the
        text was edited since it was filled. Enter in it starts a new line and never saves. A secondary
        Apply under it reads the text: "This is not valid JSON."; then the pack schema in plain words where it can
        ("\"bonus\" is missing.", "\"extra\" does not belong here.", "\"bonus\" must be at most 10.", "Check the value
        of \"ability\".", "\"teleport\" is not a kind of effect.", "Write one effect, starting with {."), else "This
        effect does not fit yet. Check the text."; then what the group takes ("That kind of effect cannot go here.":
        the kinds Add effect offers it, and no saving throw where its saves come from elsewhere, but always the kind
        and the saving throw of the effect being edited, so unchanged text applies); then a choice id the saved entry
        holds that isn't the edited choice's own ("Another choice has or had this id. Use a new one.", so a deleted
        choice's picks never move over); then the form's own Save checks, by the first field's message. A refusal shows under the area, which takes focus. On success the
        fields are replaced from the effect (another kind swaps in that kind's form and title), More stays open,
        focus stays on Apply, the text is pretty-printed again and a muted status line says "The fields now show this
        effect. Save to keep it." until a field changes. Choice, resource and state ids stay as written; a clash is
        refused by the entry's Save as for any list ("Two effects clash. Delete one."). Nothing is stored until the
        effect's Save and then the entry's Save.
      - The dialogs sit on the body, with their own Escape, Enter and close handling, as the library picker does
        (`lessons.md`, 2026-12-06), so Escape or Enter in an effect's form never reaches the editor.
      - The forms: Proficiency ("Proficiency in": A skill with Skill and Expertise, A saving throw with Ability,
        Armour with Light armour, Medium armour, Heavy armour, Shields, Weapons with Simple weapons, Martial weapons
        or One weapon and a Weapon pick of the library's weapons, A tool with a Tool pick, A language with a Language
        pick). Ability score increase (Ability, "Increase", from -10 to 10 but not 0: "Enter a number other than
        0."). Ability score minimum (Ability, "Score at least"). Speed ("Speed": Walking, Flying, Swimming, Climbing,
        Burrowing; "How": Set to a number with "Feet", Equal to walking speed for any speed but walking, or Added on
        top with "Feet added" as a How much and Only while). Sense (Darkvision, Blindsight, Tremorsense, Truesight;
        "Range in feet"). Resistance ("Damage type", Only while). Immunity ("Damage type or condition", Only while).
        Feature it grants (a "Feature" pick of any feature but the entry itself, picker "Pick the feature it
        grants"; on a background only the features of other backgrounds, picker "Pick a feature from another
        background", and "No other background has a feature yet." in place of Pick without any). Note ("Label", "Text by level" as steps, "Goes with line", a select with "No line" first and then each of the
        entry's own lines by the name the Actions tab shows, as the entry's effects hold them now; a line kept from
        before that the entry no longer shows stays an option, first after "No line", with the muted "This entry has
        no line by this name." under the select while picked; with "No line" a note only in a state goes with each
        shown line that starts that state, else with the entry's first line, see the Actions tab; Only in state; its card
        adds "Goes with Turn the weave" after the text when it has a line). Armour class formula ("Base", 10 and Dexterity at first,
        "Plus these modifiers" a checkbox per ability, "Only while" Wearing no armour or Wearing no armour and no
        shield, and "A shield still counts", ticked at first and hidden while it needs no shield; its card says
        "without armour or shield" when a shield doesn't count). Critical hit range ("Critical hit on a roll of at least", 2 to 19). Extra critical dice ("How many
        dice" as a How much). Quiet armour ("Armour": Light, Medium or Heavy armour). Ignoring resistance ("Damage
        type"). Hit Die minimum and Healing dice at their highest have only the muted "Nothing to fill in.". A pick
        not made on Save says "Pick one first." under it.
        Choice ("Pick from": Skills, Expertise, Tools, Languages, Weapons, An ability score increase, Options of a
        feature, Feats, A size, Spells; "How many to pick" as a How much, not 0), then by type: Skills ("Any skill",
        else "From these skills" a checkbox per skill); Expertise ("Expertise in": Skills it is proficient in, as the sheet
        offers only skills there, or These skills and tools with "Skills" checkboxes and a Tools list); Tools ("Tools from": These tools as
        a Tools list, or A category with "Category"); Languages ("Languages from": Any language, Standard languages,
        Exotic languages, or These languages as a list, "Add language"); Weapons ("Weapons from": Simple weapons,
        Martial weapons, or These weapons as a list of the library's weapons, "Add weapon"); An ability score increase
        ("Increase" +1 or +2, "Any ability" ticked at first, else "From these abilities", and "Each pick a different
        ability", ticked at first); Options of a feature ("Options from": Its own options, offered only on a feature
        and first there, Options of another feature with a "Feature" pick of the features that have options, picker
        "Pick the feature whose options it offers", "No other feature has options yet." without any, or These
        features as a list, "Add feature"); Feats ("Any feat" ticked at first, else a Feats list, "Add feat"); A size
        ("Sizes" Small, Medium); Spells ("Spells from": A spell list with "Spell list" Any class or a class, the muted
        "Level 0 is a cantrip.", "Lowest level, optional" and "Highest level" side by side, "Only from these
        schools" and "Only ritual spells"; or These spells as a list, "Add spell"; then "Spellcasting ability", Its class's ability
        first and on it at first on a class, a subclass and a feature, Intelligence at first elsewhere, and "Free casts without a slot", which adds the free casts part the spell forms share, see there). A list holds at most 60. An empty list or no box ticked says "Pick at least one."; a fixed
        count, or the highest of a by-level count, above what a list offers says "Offer at least as many as it picks."
        (an ability pick that may take one ability twice is exempt); a lowest level above the highest is refused on the
        lowest, and free casts cast below the highest level offered on "Free casts at level": a spell list's "Highest level", or
        the highest of the listed spells the library has. Changing "Spells from", "Highest level" or the listed spells
        clears that message. Changing "Pick from"
        clears the messages of the fields it replaces. Its id is never typed: a new choice gets the books' id for
        its type (skills, expertise, tools, languages, weapons, ability, option, feat, size, spell; in a class's
        multiclass group multiclass- and the type, as multiclass-skill), with -2, -3 and on when an effect list of
        the entry has it, or the saved entry still holds it, so a choice deleted since the last save never hands its
        picks to a new one. An edit of a saved choice keeps its id, so picks made with it stay; a choice added since
        the last save takes a fresh id when its type changes. Editing a choice on a feature starts Options from on Its
        own options. "Replace a pick" leaves out At any time on a class's or subclass's own choice, since that choice
        has no sheet row for a Change button once it is complete, unless it is set already. Swap ("Replaces": A pick of
        a choice, or A cantrip of its class, offered only on a class, a subclass and a feature of either; for a pick, "Entry", a
        pick of the library's other entries that make a choice, picker "Pick the entry with the choice", "No other
        entry makes a choice yet." without any, then "Choice", a select of that entry's choices by their card line,
        numbered when two read the same, set when the entry has one; "When": At each level, At Ability Score
        Improvement levels, When it gives more picks, At any time, which a cantrip swap and a swap of a class's or
        subclass's choice leave out unless it is set already; picking such an entry moves At any time to At each level). Numbers that may be negative ("Increase", "Plus,
        optional") open the full keyboard, since Android's number keyboard may have no minus; a leading "+" is fine.
        Changing "Worked out as" or a speed's "How" clears the messages of the fields it replaces.
      - **The spell forms** (Phase 15 item 6): Spells ("Spellcasting ability": Its class's ability, then the abilities, on Its class's ability at first
        on a class, a subclass and a feature and on Intelligence elsewhere, as a spell choice;
        then "Spells", a box per spell with its name in the heading font, "Type" (Always prepared or Known; Always
        prepared at first with the class's own ability, else Known), "From level, optional" with Remove ("Remove
        Bless"), and a More row of its own: "Free casts without a slot" and, ticked, the free casts part ("How many free casts"
        as a How much, 1 at first, and "Free casts come back" as a resource's recovery, whose messages clear when it
        changes; one part for these rows and a spell choice), then "Free casts at level, optional", or "At will at level, optional" without
        free casts. A row's More is open at first when it holds a value, and a refusal of one of its fields opens it.
        "Add spell" under the boxes opens the spell picker without the spells already listed, at most 20; a pick moves
        focus to its From level, Remove to Add spell; Save without a spell says "Pick one first." under Add spell).
        Spell list addition (a "Spells" list with "Add spell", at most 200, and a "Whole class lists" list of
        classes with "Add class list"; Save with both empty says "Pick one first." under them). Bonus to spells, a
        form titled "Bonus" ("Bonus to": Cantrip damage, Spell damage, Spell healing; for spell damage "Damage of"
        One spell with a "Spell" pick, picker "Pick a spell", or A school's spells with "School"; "How much"; "Plus
        the spell's level" for spell healing only, not offered while the bonus holds in a state; Only while without
        Not proficient in the roll, which a spell never checks; Only in state, see there). A spell is in a spells
        effect once. Their cards read "Always prepared: Bless, Spiritual Weapon" when every
        spell is always prepared, else "Spells: Fire Bolt", followed by "Cast with Intelligence" for a named ability;
        "Spell list adds Sleep, Wizard spells"; "Cantrip damage + Wisdom modifier · From level 8", "Evocation spell
        damage + Intelligence modifier", "Spell healing +2 + spell level".
      - **How much** (shared): a box with "Worked out as" (A fixed number, By level, Ability modifier, Proficiency
        bonus, Level) and its fields: "Number"; "Number by level" as steps; Ability, "Plus, optional" and "At least,
        optional"; "Times, optional", "Divided" (Not divided, In half, In thirds for Level only) and "Round up" while
        divided, with "At least, optional" for Level. By level is stored as the table of all 20 levels.
      - **Steps** (shared, by level): rows of "From level" and the value ("Number", or "Text" for a note), each with a
        secondary Remove ("Remove level 5", by the row's level) while there are two or more, and "Add level" under them, off at 20. Add
        moves focus into the new row's level, Remove to Add level. Empty rows are left out; at least one is needed
        ("Add at least one level."), each level once ("That one is in the list already."). The value holds from its
        level until the next step; a number is 0 before the first step, a note's text is the first step's.
      - **Only while** (shared): Always, Wearing no armour, Wearing no armour and no shield, Not wearing heavy armour,
        Wearing light or no armour and no shield, Wearing armour, Holding a shield, Not proficient in the roll,
        Holding one weapon only, Conscious. Not proficient in the roll is only for bonuses to rolls: speed, resistance
        and immunity leave it out, as they are no roll. The variant for action lines and states leaves out Not
        proficient in the roll and Conscious. A value an effect holds that its variant doesn't offer stays offered.
      - **Only in state** (shared, on Speed, Sense, Resistance, Immunity, Bonus, Bonus to spells, Action, Natural
        weapon, Advantage, Disadvantage and Note): a select of "No state", this entry's states by name, and "A state of
        another entry", which adds an "Entry with the state" pick of the library's other entries that declare a state
        (picker "Pick the entry with the state", "No other entry has a state yet." without any) and a "State" select
        of that entry's states, set when it has one. A resource is referenced the same way ("Resource", "A resource of
        another entry", "Entry with the resource", picker "Pick the entry with the resource"), without "No state" where
        one is needed. A creature rule's companion or form is referenced the same way too ("Companion or form", "A
        companion or form of another entry", "Entry with the companion or form", picker "Pick the entry with the
        companion or form", "No other entry has a companion or form yet."): this entry's companions and states that
        pick a creature, another entry's, and a spell's summons by the spell's name. Items and magic items are never
        offered for a state or a companion, and for a resource only with one they
        share by key, since each held copy keeps its own states and uses. A reference stores "#id" for this entry's and "<slug>#id" for another's, so it is never typed;
        one whose state or resource has gone stays offered under a name made from its id. The card says "While
        Raging", the state's name.
      - **Generated ids** (resource, state and companion): a new one takes its name as an id (Luck points is
        luck-points), with -2, -3 and on when another of its kind in the entry's effect lists has it, a companion and a
        state never sharing one; an edit keeps the id it has, even when the name changes, so the lines and effects
        naming it still find it.
      - **The play forms** (Phase 15 item 5): Resource ("Name", "How many uses" as a How much, with the muted "A 0
        after the first uses means no limit from that level." while By level, "Uses come back" as a resource's
        recovery; More: "Spend any amount at once", "Shares its uses with" No other entry, the shared pools the library
        has by their resources' names, or A new shared pool, keyed by the resource's id or that id numbered when the
        library has a pool by it, with the muted "Entries that share a pool use the largest
        number of uses." and left out on a magic item, and "Comes back another way from a level", boxes of "From
        level" with Remove and the recovery, "Add level" at most 20, a level twice refused). State ("Name", "How long
        it lasts, optional" as the book says it, Only while in the line variant, "Unless the armour is made for it"
        while Only while is about body armour, "Ends at once when" Incapacitated, Unconscious, At 0 hit points; More:
        "Inside another state" as a state reference without itself, "Pick an option when it starts" with "Pick from"
        Options of a feature, with "Options from" as a choice of features has it, or Creatures, the companion forms'
        Creatures part with its limits after it, which makes the state a form (Phase 16, `line-state-summons-forms`;
        a new pick of creatures has the id form, a new pick of options option, and a stored pick keeps its id), and
        "The pick may change while it holds" Never, At any time, From a level with "From level"). Action ("Used as" Action, Bonus action, Reaction, Free; "Name, optional" with the muted
        "Without one, the line takes the entry's name."; "Spends", the muted "Nothing" or a box per resource with
        "How many, optional" and Remove ("Remove resource 2"), "Add resource" at most 5, one row stored as the line's
        uses and two or more as its costs; "Starts a state"; Only while in the line variant; Only in state; More:
        "Off while in state", a state reference with "No state" first, as Only in state (Phase 15 item 7: the line has
        no Use while that state holds; changing Only in state clears its message), then "Gives back" Nothing, Spell slots, Uses of a resource or Uses for a spent slot, with "Slots" Spell slots or
        Pact slots, "Every spent slot", else "Number of slots, optional", "Limit the slot levels in total" with a How
        much, "Highest slot level" Any level, Worked out with a How much, or A die the player rolls with "Die size",
        "Bought with a resource" with a resource and "Price by slot level" as "2, 3, 5", "The player may take nothing
        back"; for a resource, the resource, "How many back" One, A number or All, "Back on rolling initiative with
        none left"; for a spent slot, the resource and "Uses by slot level, optional"; then "Only as a short rest
        ends"; then, Phase 16 `line-state-summons-forms`: "Creatures of its own for the form", offered only while
        "Starts a state" names a state that picks a creature, or while ticked, with the Creatures part and its limits,
        which take the place of the form's own creatures for this line (Elemental Wild Shape); "Brings up a
        companion", a reference of "No companion", this entry's companions without a state, and "A companion of another
        entry" with "Entry with the companion" (picker "Pick the entry with the companion", "No other entry has a
        companion yet.") and "Companion", a spell's summons by the spell's name; "Spends a spell slot" No slot, Level 1
        or higher to Level 9 or higher, with the muted "A pact slot of that level or higher counts too."; "Restores hit
        points" with "Healing dice" as "1d10", "Plus an amount" with "Amount added" as a How much, and "Dice per slot
        level"). Natural weapon ("Name", "Uses the Martial Arts die" or "Damage dice", "Damage type", "Abilities, the
        best counts" with the muted "With none ticked it uses Strength.", Only in state; More: "Reach in feet,
        optional", "Proficient" ticked at first, "Counts as magical" No, Always or From a level, "Its attacks are
        unarmed strikes"). Bonus, its own kind in Combat and movement beside Bonus to spells ("Bonus to": Armour class,
        To hit, Damage, Spell attack, Spell save DC, Saves, Skills, Initiative, Passive Perception, Max HP, Attacks per
        action; "Weapons" for To hit and Damage, Any weapon or a scope, This item only offered on an item; "This item
        only" for Armour class on an item; "Which saves" Every save or One ability, "Which checks" Every check, One
        skill or One ability; How much; Only while, with Not proficient in the roll only for saves, skills and
        initiative, the rolls whose proficiency the sheet checks; Only in state). Advantage and Disadvantage ("On"
        Attack rolls with "Weapons", Saving throws or Ability checks with "Ability" Any ability or one, One skill with
        "Skill", Initiative, Death saves; "Condition as text, optional" with the muted "It follows the roll, as in
        against being charmed."; Only while in the line variant; Only in state). State change (Phase 15 item 7: while
        the holder has it, another entry's state lasts as long as it says and that entry's lines it names are off; the
        form has "Entry with the state", a pick of the library's other entries that declare a state, not items, whose
        state is their copy's, picker "Pick the entry with the state", "No other entry has a state yet." without any,
        then "State", a select of that entry's states, set when it has one; "How long it lasts", needed, "10 minutes";
        and once an entry is picked "Lines it removes", a checkbox per line of that entry by the name the Actions tab
        shows, a line without a name of its own by the entry's name, each name once, or the muted "That entry has no
        lines."; a name kept from before that the entry no longer shows stays a checkbox, first, with the muted "That
        entry has no line by this name." under it; picking another entry clears the ticks). What the pack refuses that no plain
        field shows has its own message on the field it concerns: "Spell healing can't hold only in a state." (Only in
        state), "A state can't sit inside itself.", "A line can't start the state it needs.", "A line can't be off in
        the state it needs.", "A line can't be off in the state it starts." and, when the entry's own states show it,
        "A line can't be off in a state around the one it needs or starts." (Off while in state), "A line that gives
        something back can't start a state." (Gives back), "It can't give back what the line spends.", "Only a free
        line that spends nothing can do this." (Back on rolling initiative), "Pick this or the short rest, not
        both.", "Fill in a number of slots, or limit the slot levels in total.", "Pact slots can't be bought."
        (Slots), "Enter one number per slot level from 1st, like 2, 3, 5.", "Only a line that starts a form can have
        its own creatures." (Creatures of its own for the form, also when the entry and the library show the started
        state picks no creature), "A line that brings up a companion can't start a state or give something back."
        (Brings up a companion), "A line that spends a slot can't start a state or give something back." (Spends a
        spell slot), "Only a line that spends a slot can do this." (Dice per slot level), "A line that heals can't start
        a state, give something back or bring up a companion." (Restores hit points), "A line that heals needs a cost
        or a spell slot." (Restores hit points, as it would have no Use) and "Enter dice such as 1d8." (Healing dice). Cards: "Rage: 2 to 6 by level, no limit
        from level 20", "State: Raging · 1 minute", "Bonus action: Rage", "Damage with Strength melee weapons +2 · Not
        wearing heavy armour · While Raging", "Advantage on Stealth checks · Wearing no armour", "Claws 1d6 slashing",
        "Hood up: Others have disadvantage on … · While Hood up", "Bonus action: Turn the weave · Not while Riptide", "Riptide lasts 10 minutes · Without Steer the current".
      - **The companion forms** (Phase 16, `companion-rule-forms`), in their own Add effect group Companions and
        forms. Both share one Creatures part: "Creatures of these types", a checkbox per creature type, and "These
        creatures", a list of the library's creatures with "Add creature", picker "Pick a creature", at most 60; under
        More "Highest challenge by level" as steps whose value is a "Challenge" select (0 to 30, a new row on 0), "Largest
        size" Any size or a size, "Flying speed from level, optional", "Swimming speed from level, optional" and "No
        swarms". A highest challenge whose steps give the same limit at every level as before keeps its stored table
        as it was, however long; changed steps store all 20 levels, as a How much by level does, and a first step above
        level 1 holds from level 1, so it shows as level 1 on reopening. Companion ("Name",
        "Role" Familiar, Companion, Steed or Summon, Companion at first, then the Creatures part; More: the Creatures
        limits, then "While a state is active" as a state reference with "No state" first, as Only in state; its id is
        generated, see there). With no type ticked and no creature listed Save says "Pick a type or a creature." under
        the types. Creature rule ("Companion or form", a creature reference, see Only in state, needed; "Rule": Adds
        your proficiency bonus, Hit points at least, Raises a score, Attacks count as magical, More attacks per Attack
        action, Can't attack, Other creature types, More creatures, Can cast spells, One attack as a reaction; picking
        another rule starts its fields afresh on the same companion or form). Then by rule: "Adds it to", a checkbox
        per target (Armour class, Attacks, Damage, Saving throws, Skills, All saving throws, Ability checks), at least
        one; "Hit points at least" as a How much; Raises a score, "Ability" (Strength first) and "Score at least", 1 to
        30 (Find Steed's Intelligence 6: a lower score becomes it, a higher one stays, and the printed saves, skills,
        passive Perception and attacks that add its modifier move with it, armour class and hit points stay as
        printed); "Attacks per Attack action", 2 to 5; "It
        can be one of these types instead",
        a checkbox per type, at least one; More creatures, the Creatures part with the muted "Added types keep to the
        limits of the base pick. Limits set here raise those limits." under it and its limits under More, where No
        swarms shows only on one that holds it, and "Pick a type or a creature, or set a limit under More." when it
        has none; the other four have only a muted line of what they do ("The creature can make one attack as a
        reaction, even when it can't attack otherwise."). A companion or form the entry and the library no longer
        have is refused on Save: "That companion or form is gone. Pick another.". Cards: "Summon: Shadow · While Riptide", "Ranger's Companion adds your proficiency bonus to armour class, attacks, damage, saving throws
        and skills", "Steed has Intelligence at least 6", "Wild Shape can cast spells", the companion or form by its
        name.
    - **Picking an entry** inside the editor: the field's label, the picked name in the heading font or "None yet",
      and a secondary Pick or Change (described by the label) opening the library picker over the whole library,
      narrowed to what fits; Clear empties an optional pick. A pick closes the picker and focus returns to Pick or
      Change; Clear moves focus there too. The picker sits on the body, so Escape and Back close only the picker and
      Enter in its search never submits the editor. A pick stores the entry's slug; one whose entry has gone shows
      a name made from the slug and stays until changed. With nothing to pick, a muted line replaces Pick ("No
      other features belong to it."). A list of picks ("Races", "Features held", "Spells known") shows each name with
      Remove ("Remove Dwarf") and a secondary "Add race" ("Add feature", "Add spell") whose picker leaves out those
      already in the list; at 10 Add is off with "You can add at most 10.". Remove moves focus to Add; the pick that
      fills the list moves focus to the last Remove, since Add is off.
    - **Rows** (starting equipment, replaced features): each row's fields with a secondary Remove ("Remove Torches")
      beside the last one, and Add under them ("Add equipment", "Add feature to replace"), off at the limit with
      "You can add at most 50." (10 for replaced features). Add moves focus into the new row, Remove to Add.
    - **Requirements** (feat and feature): a folding box "Requirements" (see Boxes) with the muted "Checked when it
      is picked. Leave empty for none.", then Level, "Scores, all of these" and "Scores, any one of these" (a number
      field per ability in rows that wrap; any one of these needs two or more, else "Fill in at least two, or move it
      to all of these."), "Armour proficiency" (None, Light armour, Medium armour, Heavy armour, Shield), "Can cast a spell",
      "Race or size" with the muted "Either one is enough.", a Races list of races and subraces and Sizes (Small,
      Medium), "Features held" and "Spells known" lists, and "Other, as text". An edit keeps the stored order of the
      abilities and sizes while the same ones are filled in; an ability stored twice keeps its last minimum.
    - **Replaces** (feat and feature): a group "Replaces" with the muted "Features it takes the place of, by name."
      and a "Feature" text row each; empty rows are left out, and a row twice ("That one is in the list already.") or
      the entry's own name ("An entry cannot replace itself.") is refused.
    - **More:** rare fields sit under a collapsed "More" row (a muted toggle with a down arrow, `aria-expanded`); a
      refusal of one of its fields opens it, so that field can take focus, and it stays open while the field is fixed.
    - **Boxes** (`collapsible-boxes`): the tinted boxes Requirements, "Scores to multiclass", Spellcasting, "Starting
      equipment", "On the sheet" and "Summons" fold. The box's title is the toggle, in the text colour with a down arrow that
      turns when open (`aria-expanded`), and a closed box is only its title. A box is closed at first unless
      something in it is filled in, so an edit opens the boxes the entry uses: Requirements with any part, Scores to
      multiclass with any score, Spellcasting with an ability, Starting equipment with any piece or choice, On the
      sheet with any part of the line (the success alone doesn't count), Summons with a role. Like More, a refusal of a field in a closed
      box opens it so that field can take focus, and it stays open while the field is fixed. The boxes inside them
      ("Choice 1", "Roll 1"), the row boxes and an effect's How much box don't fold.
    - **Level steps** (cantrips and spells known): the Steps control of Effects (one component), with the muted "Each
      row holds until the next one." under the legend and rows of "From level" and "How many", each with Remove
      ("Remove level 5", by the row's level) even when it is the only one, since no rows is allowed, then "Add level"
      (off at 20 with "You can add at most 20."). Empty rows are left out, a level twice says "That one is in the list
      already.", and the rows are saved as the table of 20 counts the class needs (no rows, or only zeros, is none).
    - Class: a muted "Save the class first, then add its features from its page." while new, then "Hit die" (d6, d8,
      d10, d12; d8 at first) and "Subclass at level" (3 at first) side by side, "Subclasses are called" ("Divine Domain"),
      "Saving throws" (a checkbox per ability, in rows that wrap), then two groups "Proficiencies at level 1" and
      "Proficiencies when multiclassing", each an Effects group (see Effects) whose Add effect offers only Proficiency
      and Choice, and whose Proficiency in leaves out A saving throw at level 1: armour, weapons, tools and, when multiclassing, saving throws as proficiencies, and the skills to
      pick as a choice. The level 1 saving throws are the class's own above. A new skill choice gets the book classes'
      id, skills at level 1 and multiclass-skill when multiclassing, so a homebrew class keeps the shape of a book
      one. Each group holds at most 30 effects. The class's own Effects group comes after Starting gold and holds the
      class entry's effects only; a choice, resource or state id used twice across the three groups is refused under
      each group that holds it ("Two effects clash. Delete one."). Then a box "Scores to multiclass" with the muted "The character needs every
      score of one option.": options ("Option 1") of a number field per ability with Remove, and "Add option" (at most
      6); an option left empty is left out. Then a box "Spellcasting": "Spellcasting ability" (None first, then the
      abilities); with an ability, "Caster type" ("Full caster", "Half caster", "Half caster, rounded up", "Third
      caster", "Pact magic") and "Starts at level" side by side, "Spell list" ("This class", then the library's other classes), the
      "Cantrips known" steps, "Spells" ("Known, by level", "Prepares ability modifier plus level", "Prepares ability
      modifier plus half the level"), the "Spells known" steps while known, "Ritual casting", "Focus, optional", and under More
      "Spellbook spells at the start" and "Spellbook spells per level" side by side (both or neither; with spells known
      it says "Only a class that prepares its spells keeps a spellbook."), "Only from these schools" and, with a school
      ticked, "One from any school at levels" (a checkbox per level). Then "Ability Score Improvements at levels" (a
      checkbox per level, 4, 8, 12, 16 and 19 at first; saved in level order). Then a box "Starting equipment": "Everyone
      gets", pieces with Remove and "Add equipment", and "Choices": boxes "Choice 1" holding groups "Option 1", each with
      its pieces (Remove while it has two or more), "Add to this option" (two or more pieces are taken together) and
      "Remove option 1" (while the choice has two or more), then "Add option" and "Remove choice 1", and "Add choice"
      (each at most 20). A new choice starts with two options. A piece has "Kind" ("Item from the library", "Any weapon",
      "Focus or tools", "Other, as text"): an item is a pick of the library's items and tools ("Pick an item", refused with
      "Pick an item." while none is picked) and "How many"; any weapon has "Weapon kind" (Simple, Martial) and "Range"
      (Melee or ranged, Melee, Ranged) side by side and "How many"; focus or tools has "Category" (A holy symbol, An
      arcane focus, A druidic focus, A musical instrument, Artisan's tools); other has "Name". A piece's Remove is
      labelled by what it is ("Remove Any simple weapon"). Add moves focus to the new row's Kind, Remove to the Add above
      it. Last "Starting gold" with the muted "Dice like 5d4, times like 10. Empty means none." and "Dice" and "Times"
      side by side (empty times is 1).
    - Subclass: "Full name, optional" (the printed name, "Trickery Domain"; empty means the name), "Subclass of", a
      pick of the library's classes, one per class ("Pick the class it belongs to"; Save without it says "Pick the class
      it belongs to." under the field, which takes focus), then the "Spellcasting" box with the muted "Casts as a third caster from level 3." in place of
      the caster type and start, and "Its class" in place of "This class". Then "Always prepared spells": each spell's
      name in the heading font with "From level" (1 when added) and Remove, and "Add spell" opening the spell picker
      without the spells already listed (at most 20), saved as one effect of spells always prepared with the class's
      spellcasting ability. Then "Expanded spell list", a list of spells ("Add spell", at most 200), saved as a spell
      list effect. A subclass holds at most 30 effects; more says "You can add at most 30." under Add spell. Its
      Effects group leaves out the two effects these rows edit (the first spells effect of plain always prepared spells
      with the class's ability, and the first spell list effect of spells only), so they show once. Save puts them
      back where they were and new ones last, so no other effect moves (a granted spell's id holds its effect's
      place), but always before another effect of their shape, so the rows edit the same effects next time and an
      unchanged save stores the same entry. Its Add effect is off at 30 less the effects the rows write. A second spells effect (domain spells made under
      Effects) or a spell list of whole class lists is an Effects card of its own, and one made under Effects while
      the rows are empty becomes the rows' effect when the entry opens again.
    - Race: Size (Small, Medium, The player picks), Medium at first.
    - Subrace: "Subrace of", a pick of a race or a subrace (picker "Pick the race it belongs to"; never the subrace
      itself or any subrace under it, however deep; Save without it says "Pick the race it belongs to." under the field, which takes focus), Size
      (Small, Medium, Same as the race, which it starts on). Once picked, "Replaces these effects of the race or
      subraces above it", a checkbox per kind of effect carried by the picked parent and every level above it up to
      the race ("Speeds", "Senses", "Ability score increases"; "Nothing above it has effects to replace." without
      any), and "Replaces these traits of the race or subraces above it", a checkbox per feature of those levels by
      name, the race's first and each name once ("Nothing above it has traits to replace."). At 10 ticked traits the
      others are off with "You can add at most 10.". Kinds and traits the subrace replaces already stay ticked, also
      when nothing above it has them any more. Picking another parent empties both.
    - Background: a feature from another background, as a variant background reuses another one's feature in the
      Player's Handbook, is a "Feature it grants" card under Effects (see Effects). Its own features need no grant,
      since a background is granted them anyway. "Starting
      equipment" rows of Name, "Item, optional" (a pick of the library's items that fills an empty Name with the item's name,
      Clear) and "How many" (1 at first). "Starting coins": a number field per coin side by side, empty means none.
    - Feat: "Prerequisite, optional" (the text shown with the feat), Requirements, "Can be taken more than once",
      Replaces.
    - Spell: Level (Cantrip, Level 1 to Level 9) and School side by side, Casting time, Range, Duration, Verbal,
      Somatic, "Material" (empty means none), Concentration, Ritual, then Classes, a checkbox per class in the
      library in name order ("No classes in the library." without any), then the "On the sheet" group, then the
      "Summons" box.
    - **Summons** (spell, Phase 16 `line-state-summons-forms`): a folding box "Summons" like the others, open at first
      when the spell summons. "Role" No summons, Familiar, Companion, Steed or Summon; with a role, the companion forms'
      Creatures part ("Creatures of these types", "These creatures") with its limits under a More of its own, then
      "Rules for its creature", the muted "No rules yet." or a box per rule with "Rule" and its Remove ("Remove rule
      2"), then the rule's own fields as the Creature rule form has them, without "Companion or form", More creatures
      with its limits under a More of its own in the box, as on a Creature rule effect; "Add rule" under them, at most 10, a new rule on Adds your proficiency bonus. Picking
      another rule starts that box's fields afresh. A new summons takes its role as an id (familiar, steed), an edit
      keeps the stored id, so the lines and rules naming it still find it. No role saves no summons. Messages are the
      companion forms' own, under the field in the summons or in the rule's box.
    - **On the sheet** (spell, `spell-lines`): a box "On the sheet" with the muted "What the Spells tab, Cast and
      Actions show and roll.", then:
      - "Attack": None, Melee spell attack, Ranged spell attack, Rides on a weapon attack.
      - "Saving throw" (None or an ability) and, while one is picked, "On a success" beside it: The full effect still
        applies, Half damage, Nothing. Half damage without a damage roll says "Half damage needs a damage roll.".
      - "Damage": a box per roll, "Roll 1", with "Damage type" (text, the muted "One type, or a choice such as radiant
        or necrotic."), its level rows, "Adds the spellcasting modifier", "This roll is the save's" (shown with both an
        attack and a save, or while ticked), "Instead of the weapon's damage" (shown with a weapon attack, or while
        ticked), "To a second creature" and "Remove roll 1". "Add damage roll" under them, off at 3 with "You can add at
        most 3.". A new roll starts with one row at the spell's level.
      - **Level rows**, one per level the value changes at: "Level" (a slot level from the spell's own to 9th) or
        "Character level" for a cantrip (1, 5, 11, 17), and the value ("Dice" or "Number"), with Remove ("Remove level
        5") while there are two or more. "Add level" adds the next level offered above the last row with the last
        row's value, and is gone when none is left. A level between rows reads as the row below it, as on the sheet.
        Dice are written like "8d6", "3d4 + 3" or "20" ("8D6" and "3d4+3" are tidied); "0" is the modifier alone and
        needs "Adds the spellcasting modifier". A spell's rows start at its level, a cantrip's count at character level
        1 ("Start at the spell's level.", "Start at character level 1."); a cantrip's damage can start later. A level
        twice says "That one is in the list already.".
      - "How many": None, Beams, Darts, Rays, with level rows of numbers (1 to 20) while one is picked.
      - "Conditions it causes": a checkbox per condition.
      - "Healing" (not offered on a cantrip): None, Hit points, Temporary hit points, Raised maximum, with level rows
        and "Adds the spellcasting modifier" while one is picked.
      - "Preview": the muted "With a spellcasting modifier of +3." and up to two muted lines worded as the Spells tab
        shows them, each led by its level: the spell's level with its growth ("Level 3 · DC 14 DEX · 8d6 fire · half on
        save · +1d6 per slot level") and 9th without ("Level 9 · DC 17 DEX · 14d6 fire · half on save"), a cantrip at
        character level 1 and 17 ("Character level 17 · +9 to hit · 4d10 fire"). The numbers are a full caster's at the
        first character level with slots of that level. "Nothing to show yet." without a line, "Check the fields to see
        it." while a field is refused.
      - Changing Level from one levelled value to another moves every slot table that starts at the old level by the
        difference: damage, How many and Healing alike. Rows that would go past 9th are dropped, with the muted "Rows
        past 9th level were removed." under the group until the next Level change. A change to or from Cantrip starts
        every table over with one empty row at the new level, each roll keeping its type and ticks; Healing stays as it
        is, so on a cantrip Save refuses it under Level. A table that doesn't start at the old level stays as it is: when
        its rows no longer fit, Save refuses it under Level ("The spell's line on the sheet is set for another level.")
        and the player changes or removes the rows. The other refusals sit under their own field or checkbox: "Only
        with both an attack and a saving throw.", "Only when it rides on a weapon attack.", "Not on the save's roll.",
        "Not with the save's roll or the weapon's damage.". A spell without a line saves no line fields.
    - Item: Category, "Focus kind" while Category is Focus (None, Holy symbol, Arcane focus, Druidic focus), "Weight
      in lb" (two decimals, empty means none), Value and Coin side by side (empty means none), "Comes as" (how many
      come in one, 1 by default), Container, and Contents weigh nothing while Container is on. A container comes as
      1. Then the Weapon and Armour groups of the item form, without "Made for".
    - Magic item: Kind and Rarity side by side, Needs attunement, "By" while it is on (empty means anyone),
      Charges (empty means none), and while Charges is filled in the resource editor's recovery fields under
      "Recovery" (After a short rest, After a long rest, At dawn, By hand, How much, Also on a short rest), "Weight
      in lb", Container, Contents weigh nothing, then the Weapon and Armour groups.
    - Feature: "Belongs to" (Class, Subclass, Race, Subrace, Background, Feat) and "Which one", every library entry
      of that type by name and pack ("Wizard · SRD 5.1"), then Level (1 to 20) for a class or subclass feature only
      (a level stored on any other feature is dropped on save, since pack integrity refuses one there),
      "Option of", a pick of the other features of the same owner, never one of its own options however deep (picker
      "Pick the feature it is an option of", Clear; "No other features belong to it."), Requirements and Replaces.
      Changing the owner clears Option of.
      With no entry of that type, "Which one" is replaced by a muted line ("No classes in the library.") and Save
      says the same above the buttons.
    - Tool: Category (Artisan's tools, Gaming set, Musical instrument, Tool), Ability (None or one), "Weight in lb",
      Value and Coin.
    - Language: Kind (Standard, Exotic), "Script, optional", "Spoken by, optional".
    - Creature (Phase 16, `creature-entry-form`): a stat block, the test case the Loose Shadow. Size and Type side by
      side (Medium and Beast at first), "Alignment, optional" as the character's alignment picker (the 3 by 3 grid with
      the character's names, then Unaligned and Other, Other showing "Other alignment", and Clear while one is picked;
      nothing picked at first), stored the way stat blocks print it ("chaotic evil", "unaligned", nothing without one; a
      stored text that is none of these shows as Other with that text), Armour class and Hit points side by side (the
      average, always typed in), a group "Speed in feet" (Walking, 30 at first, then "Flying, optional", "Swimming, optional",
      "Climbing, optional", "Burrowing, optional", and a "Hover" tick on its own line under them while Flying is filled
      in; clearing Flying unticks it), a group "Ability scores" (a number per ability, 10 at first), Challenge (None, then 0 to 30, 0 at
      first), Skills (rows of Skill and Bonus, "Add skill") and Senses (rows of Sense and "Range in feet", "Add sense"),
      each row on one line ending in a trash can button named "Remove Stealth". Then three boxes "Damage
      vulnerabilities", "Damage resistances" and "Damage immunities", each a checkbox per damage type that isn't a
      weapon's (Acid to Thunder in alphabetical order), then a group "Weapon damage" with a row per weapon type
      (Bludgeoning, Piercing, Slashing), each its label and a select on one line while they fit, else stacked (None at
      first, Always, "Only nonmagical", "Nonmagical unless silvered", "Nonmagical unless adamantine"), and the text area
      "Other, one per line", blank lines dropped. Always saves the plain type. The weapon types sharing a nonmagical
      choice save as one line in the books' wording, in the order bludgeoning, piercing, slashing: "bludgeoning,
      piercing, and slashing from nonmagical attacks", "piercing and slashing from nonmagical attacks that aren't
      adamantine", "bludgeoning from nonmagical attacks that aren't silvered". They save the ticked and Always types in
      alphabetical order, then the nonmagical lines (plain, silvered, adamantine), then the other lines, but a stored
      list holding the same entries keeps its order. Reading back, a stored line of that shape sets its types' selects;
      a line that would give a type a second choice, or any other line, shows in Other as it is.
      "Condition immunities" is a checkbox per condition in alphabetical order, exhaustion included. Traits are boxes of
      Name with its trash can button beside it and a Text area, then "Add trait" and "Add from a creature" (at most 30,
      both off at the limit). "Add from a creature" opens a picker like the library's, titled "Add from a creature",
      with Search and a row per trait name the library's creatures have (each name once, those the creature has
      already left out, "From Wolf" under it naming the first creature that has it, "No creature traits to add."
      without any); a pick adds a trait with that name and that creature's text and focuses its Name, and Cancel or
      Back returns focus to the button. Attacks and "Other actions" are groups of cards like Effects ("No attacks yet.",
      "No other actions yet."), each card one line ("Bite · Melee attack · +4 to hit · reach 5 ft · 2d4 + 2 piercing",
      "Fey Step · A bonus action · Recharge 4-6"), then "Add attack" and "Add action" (at most 20 each). Under More:
      "Swarm of" (Not a swarm, then the sizes), "Armour class note, optional", "Hit die" (None, d4 to d20) with "Number
      of hit dice" beside it once a die is picked, "Saving throws" (rows of Ability and Bonus on one line like Skills,
      "Add saving throw"),
      "Passive Perception, optional" with the muted "Left empty, it is 10 plus its Perception bonus or Wisdom
      modifier.", "Proficiency bonus" with the muted "Left empty, it comes from the challenge." (needed without a
      challenge) and "Languages, optional". More opens at first when one of its fields other than passive Perception
      and proficiency bonus holds a value. A new row picks the first skill, sense or ability not listed yet; one listed
      twice says "That one is in the list already." under the later row. An edit shows the stored passive Perception
      and proficiency bonus, so saving an unchanged creature stores the same one, and an unchanged description keeps
      its paragraph leads and tables. Every number (Armour class, Hit points, a skill's or saving throw's Bonus, Number
      of hit dice, Passive Perception, Proficiency bonus, and an attack's To hit and damage Bonus) can follow its owner
      (Phase 16, `creature-owner-numbers`, "13 + proficiency bonus"): under its input come its term rows, then the
      secondary "Add from the owner" (at most 4, off at the limit). A term row wraps rather than overflowing on a narrow
      phone: "Plus" (Proficiency bonus, Class level, Spell attack bonus, Spell save DC, Ability modifier, Spell level
      above), Ability for an ability modifier, "Level" for spell levels (0 at first, the whole spell level), "Times,
      optional", and a trash can button named "Remove Proficiency bonus" ("Remove Wisdom modifier"). A kind another row
      of the number adds isn't offered, an ability modifier once per ability; Add picks the first kind left and focuses
      it, a row's Remove focuses Add. Without terms a number saves as a plain number; with terms a blank number is 0
      and it may go down to 0, except passive Perception, whose blank means worked out, so with terms it needs a typed
      number and an edit shows a stored 0. In a Skills or Saving throws row the select, Bonus and trash can stay on
      one line with the term rows under them. The passive Perception and proficiency bonus hints sit right under their
      input, above the term rows, and show only without terms; left empty
      with a Perception bonus that follows the owner, passive Perception is 10 plus that bonus with its terms, and only
      a number without terms follows a change to the challenge, skills or Wisdom. Refusals beyond a plain field: "That
      one is in the list already." on the later row's Plus for a term twice, the range message on Times, Level or the
      number itself, "Enter a number to add to." on Passive Perception left blank with terms, "Only a creature with a
      flying speed can hover." on Flying,
      "All its text together is too long. Keep it to at most 20000 characters." on Description when the description,
      traits, attacks and actions together pass the entry's text limit, "You can add at most 20." and "That one is in
      the list already." on a damage box's Other text area, and "Write some text." on "Other alignment" left empty.
      - **Attack and action forms**: tapping a card or Add opens a form dialog on the body like an effect's form,
        "Attack" or "Action", with Cancel, Delete when editing, Save; Save and Cancel return focus as for effects, and
        nothing is stored until the creature's Save. Attack: Name, Kind (Melee attack, Ranged attack), "To hit" with
        its term rows and Ability side by side (the abilities, then "Spell attack" for the owner's spell attack, saved
        as no ability), then "Reach in feet" for melee or "Range in feet" and "Long range in feet, optional" for
        ranged, then a group Damage of boxes with "Dice, optional" and a trash can button named
        "Remove Damage 1" on one line, then "Bonus, optional" with its term rows under it, then "Damage type" (the damage types, then
        Other with "Other damage type" beside it, Acid at first; a stored type not in the list shows as Other with its text), "Add damage" (at
        most 3; "No damage." without any). Under More: "Text, optional"
        and Uses (No limit, Per day, Recharge, "Back after a short or long rest", "Back after a long rest") with "How
        many", or "Recharges on a roll of at least" for Recharge. Action: Name, Takes (An action, A bonus action, A
        reaction), Text, and Uses under More. Refusals: "Another attack or action has this name." on Name, "Add Spell
        attack bonus to To hit, or pick an ability." and "To hit adds the spell attack bonus, so pick Spell attack." on
        Ability, "Enter a long range above the normal range.", "Enter dice such as 1d8." for dice other than a count and one die, and
        "Without dice, enter a bonus above 0." on Bonus; the first refused field takes focus and opens More if it is
        there.
  - **Levels** on the entry dialog of a homebrew class or subclass, after its text: the heading "Levels", then a row
    per level 1 to 20 with a line between rows: "Level 3" in bold, the level's lines (muted milestones first: "Subclass,
    Divine Domain", "Ability Score Improvement", "Spellcasting starts"; then the names of the features of that level
    from every pack, in name order) and a secondary "Add feature" labelled "Add feature at level 3". Add feature swaps in
    the feature editor "New feature" on its own history entry, with "Belongs to", "Which one" and Level filled in and the
    class's pack in the Pack select. Save stores the feature, says "Saved Spark." in the Homebrew status line and brings
    the entry dialog back with the new feature in its row; Save, Cancel and Android Back all return focus to that
    level's Add feature.
  - **Entry dialog** for a homebrew entry has Delete, Copy to pack (only with another homebrew pack) and Edit before
    Close. Copy to pack swaps in a form dialog "Copy Ember Staff" with "Pick the pack to copy it to.", a Pack select
    of the other homebrew packs by name, and Cancel, Copy. The copy gets a new id in that pack with the same content;
    a race, subrace, background, feat, class or subclass takes along the features its own pack gives it (options and
    level features alike), each with a new id, belonging to the copy, and what the copy and those features name of
    each other ("<slug>#id", options, grants, requirements) follows them (`copy-homebrew-owner`). A class also takes
    along the subclasses its own pack gives it, each with a new id and its own features, belonging to the copied class
    (`copy-and-items`); a subclass copied on its own stays with its original class. Subraces, the spells that name a
    class, a class's spell list (the copy casts from the original's list) and other packs' features and subclasses
    stay with the original. When anything the copy would add has a name that pack already gives one of its type and
    scope (the editor's rule), Copy copies nothing and shows "You already have one with that name in this pack." under
    the Pack select, which takes focus; picking another pack clears it. After copying, focus returns to the
    entry's card. Edit swaps in the editor with the values
    filled in ("Edit Ember Staff"); Save closes both and focus returns to the entry's card. Delete asks "Delete Ember
    Staff?" with "Characters keep the copies they have." and Cancel, Delete; after deleting, focus goes to the
    Homebrew heading. Cancel or Android Back on the editor, the copy dialog or the confirm brings the entry dialog
    back. An edit changes the entry in place; copies on characters keep their own fields and show the new text
    through their link, and after a delete they show "Not in the library any more."
  - **Export** on a pack card opens a form dialog "Export My Brew": Pack name (the homebrew pack's name at first),
    Pack id (filled in from the name until it is edited: lowercase letters, numbers, dots and dashes, never "srd-5.1",
    a book pack id ("phb-2014", "tashas", "xanathars") or a homebrew pack id such as "homebrew", which says "That id
    belongs to the SRD, a book or Homebrew."; a name that would give one of those gets "my-" in front, as in
    "my-homebrew"), Made by (empty says "Say who made it.") and Licence ("Personal use" at first), then Cancel,
    Export.
    Export saves that pack's entries as one pack file named after the pack id, the same way as Export backup, and
    focus returns to that card's Export. Cancelling the save dialog leaves the form open with its
    values. The pack's version is the export time in UTC as one number, such as 20261205143210, so a later export
    of the same pack id replaces the earlier one when imported.
- **Browse:** a "Search by name" field (matches anywhere in the name, any case), then a "Pack" select (All packs, then
  SRD 5.1, imported packs by name and homebrew packs by name; a pack removed while chosen falls
  back to All packs), then a row of filter chips that wraps: All, Spells, Items, Magic items, Tools, Classes,
  Subclasses, Races (subraces included), Backgrounds, Feats, Features, Languages, Creatures, Reference. The chips are toggle
  buttons (`aria-pressed`) in a "Show" group, one on at a time, All at first. The pack, the chips and the search combine, and
  choosing a pack or a chip goes back to the first 100 results. Then the entries in name order, each a tappable card:
  the name in the heading font and one muted line with a short summary and the pack ("Level 3 evocation · SRD 5.1",
  "Uncommon wondrous item · My Brew", "Weapon, 15 gp, 3 lb · SRD 5.1"). The page shows every installed pack, both core
  rules packs and every homebrew pack, also entries of an optional rule. Long lists show 100 results with a muted line
  "Showing 100 of 412." above the list and Show more under it, which adds 100 more and moves focus to the first new
  card. Empty: "Nothing in the library yet."; no match: "Nothing matches."
  - **Reference:** named book text and tables that are not rules entries (a tool's uses, Tasha's sidekicks),
    optionally about one entry. Summary "Reference · Tasha's", or "About Alchemist's supplies · Xanathar's" when that
    entry is in the library. No picker offers references and the homebrew editor doesn't make them.
  - **Creature** (Phase 16, pack format 4): a stat block for companions, forms and summons. Summary "Medium beast,
    challenge 1/4 · SRD 5.1", "Medium swarm of tiny beasts, challenge 1/2", or without a challenge "Small construct"
    (a book companion whose numbers follow its owner). The companion pickers offer them (Add familiar, Add any
    creature, Change form), and the homebrew editor makes them only with `homebrew-creatures`.
- **Entry dialog:** a card opens a dialog with the name as its title (a subclass shows its full printed name there,
  "Life Domain" where everything else says "Life"), the summary and the source ("SRD 5.1 · Basic Rules, page 241") in
  muted text, for an entry that belongs to an optional rule one more muted line ("Optional rule: Feats"), the facts as
  lines of a bold label and its value (for a spell: Casting time, Range, Components, Material, Duration,
  Concentration, Ritual, Classes; then the entry's own facts), then the text: paragraphs with a bold lead, bulleted
  lists, and tables that scroll sideways in their own box. Close is the only button; it and Android Back return focus
  to the card.
  - **A creature's stat block** comes before the entry's own facts and text, all plain text:
    - Lines of a bold label and its value, each only when the creature has it: Alignment, Armour class ("13, natural
      armor" with the pack's note), Hit points ("11 · 2d8 + 2", the dice worked out from the hit dice and Constitution;
      "5 + 5 × class level · d8 × class level" for a book companion), Speed ("30 ft, fly 60 ft, hovers, swim 30 ft"),
      Saving throws ("Dex +4"), Skills ("Perception +3, Stealth +4"), Damage vulnerabilities, Damage resistances,
      Damage immunities, Condition immunities, Senses ("darkvision 60 ft, passive Perception 13"), Languages ("None"
      without any), Challenge, Proficiency bonus.
    - A number the owner sets reads as its base and terms: "13 + proficiency bonus", "+1 + proficiency bonus", "2 +
      Intelligence modifier + 5 × class level", "30 + 5 × spell levels above 2", "spell attack modifier to hit".
    - The ability scores as a table of six columns (Str to Cha), each cell the score over its modifier in muted text,
      named "Ability scores" for screen readers.
    - "Traits" (heading font) with a paragraph per trait, its name as the bold lead.
    - "Actions" with a paragraph per attack, the name as the bold lead and one line "Melee attack · +4 to hit · reach
      5 ft · 2d4 + 2 piercing" ("reach 0 ft" for a swarm, "range 80/320 ft" for a ranged one, damage parts joined by
      "plus", flat damage as "1 piercing"), the rest of its prose on the next line; then a paragraph per other action.
      An attack's or action's uses follow its name ("Web · Recharge 5-6", "Scare · 1 per day", "Recharge 6", "1 per
      short or long rest", "2 per long rest"). Then "Bonus actions" and "Reactions" with the actions of that timing;
      attacks are always actions. A heading without anything under it is left out.
    - Condition immunities read in lower case ("grappled, exhaustion").
- **Add from library:** Add spell (Spells tab, Edit mode), Add item and a container's Add item (Gear tab and place
  page) first open a choice dialog with the same title: "Pick one from the library or make your own." with Cancel,
  Your own and From library. Your own swaps in the existing form. From library swaps in the picker ("Add spell from
  the library", "Add item from the library", "Add item to Quiver from the library"): the same search and cards, for
  spells without chips, for items with All, Items, Magic items and Tools, and no Pack select. The picker shows the
  core rules and only the packs and homebrew packs switched on for the campaign, and leaves out entries of an
  optional rule that is off there. Tapping a card adds a copy at once with a link back to
  the entry: a spell as prepared, an item with its weight and value per piece and a bundle as its count (Arrows
  come as 20). A refused add (the 300 spell limit, a container inside a container, an archived character) says why
  in one line above Cancel.
  After an add the dialog closes, focus returns to the Add button, and a muted status line under the top Add button
  says "Added Fireball." until the next dialog opens. Android Back from the choice or the picker closes the whole
  flow, back to the Add button.
  - **Tools and languages:** Add tool and Add language (Proficiencies, Edit mode and the creation guide) use the
    same flow. Your own adds a blank entry as before. The picker ("Add tool from the library", "Add language from
    the library") has no chips and leaves out what the character already has (same name, any case). Its cards say
    what the character gains: a tool "Artisan's tools · Dexterity · SRD 5.1" (no ability when it has none), a
    language "Standard · SRD 5.1". A tap adds a plain entry with no link back, and "Added Smith's tools." shows
    under that group's Add button. At 50 entries the Add button stays off, so the flow can't start.
  - **Weapons:** Add weapon uses the same flow. Its choice dialog adds Simple weapons and Martial weapons as
    secondary buttons before Your own, with "Pick a group, one from the library or make your own."; a group the list
    already holds, from the rules or the player's own (as "Simple weapons", "simple" or the like), is left out, and
    with both held the dialog is the plain
    one. A group button adds that text and says "Added Simple weapons.". The picker ("Add weapon from the library")
    shows only items that are weapons, no magic items, and its cards say "Martial weapon · SRD 5.1"
    (`check-run-small`).
- **Library text on the character:** a spell or item copied from the library ends its cast dialog and spell dialog,
  and its item dialog before the item's notes, with "From the library" and the same facts and text as the entry
  dialog, read through the link each time it opens. When the link no longer resolves (the pack was removed), one
  muted line says "Not in the library any more." The copy itself never changes on its own.

## Patterns for later phases

- **Creation (Phase 3): checklist.** A "New character" page with the progress ("2 of 6 parts done") and a Saved
  tag; a card per part with its state (done, what's missing, not started); any part opens in any order. Finish
  character stays disabled until everything required is filled in, with one line saying why. The parts are
  decided in Phase 3.
  - **The six parts:** Name and race; Classes; Ability scores; Saves and skills; HP, AC and speed; Proficiencies
    (optional, with an Optional tag on its card). A card's state line says "Done", "Not started" or "Missing:"
    with the missing fields ("Missing: Dexterity, Wisdom"). The line under Finish lists the parts still to do,
    separated by " · " because a part name can hold a comma.
  - **A part page** (`/creation?id=...&part=...`) has the part as its title with "New character" under it, an up
    arrow back to the checklist, the part's state line with the Saved tag, and the same fields the sheet has in
    Edit mode (empty numbers stay empty). Every valid change saves at once.
  - **Ability scores part:** a Method card above the scores, flat like the sheet's group cards, with three radio
    buttons: Standard array, Point buy and Enter scores (the default). Standard array takes 15, 14, 13, 12, 10 and
    8, each once, and a status line says "Still free: 13, 8" or "Every value is used.". Point buy takes 8 to 15
    within the budget: a "Points to spend" field (27 by default, 0 to 99, never below the points already spent) and
    a status line "Points left: 5 of 27". Enter scores takes any score from 1 to 30. A refused score says why under
    its field ("Use one of 15, 14, 13, 12, 10, 8.", "13 is already used.", "Not enough points left.").
  - **Switching method** keeps each score that the new method accepts, from Strength to Charisma, and empties the
    rest. Switching to Enter scores keeps them all. While the part stays open, switching straight back to the
    method the emptied scores came from brings them back; entering a score or leaving the part forgets them.
  - **Saved tag:** shown while every change has been saved; it goes away after a failed save, which also shows an
    error message.
  - **Header actions:** Delete (behind a confirm dialog) on the checklist only. Finish replaces the creation page
    with the new character's sheet.
  - **Unfinished characters** sit under "Your characters" after the finished ones, with a "Not finished" tag; an
    empty name shows "Unnamed" with "?" as its initial. The row opens the checklist. New character on the
    campaign page starts an empty one and opens its checklist.
- **Creation from the rules (Phase 9).** Written for the night run of 2026-12-06 (`creation-guide-v2`), still to be
  approved. The checklist and part pages keep the Phase 3 pattern above; this adds:
  - **Switch:** a flat card at the top of the checklist, under the progress line, with a "Fill in from the rules"
    switch and one muted line ("Pick from the library and the numbers are worked out." or "You enter every number
    yourself."). On by default for a new character. Turning it off after a race, class or background was picked asks
    first: "Stop filling in from the rules?", "The race, class and background you picked are cleared.", Cancel and
    Stop. Focus returns to the switch. Turning it on clears the typed Max HP, AC and speed and the save and skill
    marks, so the rules fill them in. Name, scores and your own tools, languages, armour and weapons stay either way.
    When the library
    can't load, the checklist still shows with the switch and Delete, the muted "Could not load the library." under
    Finish, and Finish off.
  - **Parts when on:** Name and race; Class; Background; Ability scores; Proficiencies (Optional); Spells (Optional,
    only when level 1 has spells to pick: a class with spells at level 1 or a spell choice such as the High Elf
    cantrip); HP, AC and speed (Optional, done once race, class and scores are in); Armour and weapons (Optional,
    always done, last before Finish and only when the starting gear holds armour or a weapon, so starting gold leaves
    it out). Finish needs only the first four.
    Choices never block Finish: a part that is done but has picks open says "2 choices open" (a level 1 subclass not
    yet picked counts as one), or "1 too many" for extra picks, and Finish stays on. A part whose pick is no longer in
    the library (a pack switched off) says "Not in the library", and Finish adds "Not in the library: Class" under it
    until it is picked again.
  - **Picking an entry:** a flat card with the picked name in the heading font, or "None yet", then a secondary
    button "Pick race" or "Change race" (class, subclass, background the same) that opens the library picker of the
    Library section, narrowed to what fits (a cleric's domains only). A pick closes the picker and saves; focus
    returns to the button. The subclass card shows the subclass's title ("Trickery Domain") and its picker is titled
    "Pick your Divine Domain".
  - **Choices:** one flat card per choice, legend "Pick 2 skills", a muted "From Cleric", the options as
    checkboxes in rows that wrap, and a muted count "1 of 2 picked" or "1 too many". Spell choices sit on the Spells
    part instead. What the character already has from elsewhere is left out of the options. A pick that another entry
    gives later keeps its tick with a muted "Also from Criminal" and counts as open, so it can be swapped. What an
    entry gives without a choice is one muted line "Gives: Perception, Common, Elvish, Darkvision 60 ft".
  - **Name and race:** Name; the race card; Subrace as radio buttons, None first, when the race has subraces; when
    the picked subrace has subraces of its own, a further group the same way titled "High Elf subrace", and so on
    down (`subrace-chain`, 2026-12-14: only the deepest pick is stored, and changing a higher pick clears the lower
    ones); "Shown as" with the muted hint "Optional. Shown on the sheet instead of the race name.", emptied when the
    race changes; the race's choices, the higher subraces' included.
  - **Class:** the class card with Starting level (1 to 20) and the muted hint "The character starts at level 1.
    Each level above that is a level up after Finish."; the subclass card only when the subclass comes at level 1,
    titled with the class's subclass title ("Divine Domain"); the class's choices. Then **Starting equipment**:
    radio buttons Take the equipment and Take gold instead. Equipment lists "You get" (the fixed pieces) and a card
    per "Choice 1" with an option per radio button, pieces joined with commas ("Crossbow, light, Crossbow bolts
    ×20"). A category piece ("Any simple weapon", "A holy symbol") is the category, then a row per item of its
    quantity (two for "Any martial weapon ×2") with a muted "Not picked yet" or the picked item and Pick item or
    Change item, which opens the picker narrowed to that category. A holy symbol, an arcane focus or a druidic focus
    shows only that kind of focus, with an "All focus items" switch above the search for every focus item. The rows
    fill in order, so only the first empty
    row has Pick item. Gold
    shows a Gold pieces field, the muted roll "Roll 5d4 × 10 gp." and "Gold replaces the equipment and coins from
    your class and background." Beside the field a secondary Roll ("Roll starting gold", `sheet-rolls` step 5)
    rolls the class's dice, multiplies them and saves the gold like typing would; a muted "Rolled 120 · d4: 3, 2, 4,
    1, 2 · × 10" under it is read out, and the field stays editable. No Roll for a class without dice in its starting gold.
    History: "Starting gold · 5d4 × 10".
  - **Background:** the background card, "Gives:", then "Gear: Crowbar, ..., 15 gp", or with gold taken "You took
    starting gold, so this gear and these coins are left out."; the background's choices.
  - **Ability scores:** the Method card as before, then a card per ability (two columns when wide): the base score
    field, under it each bonus that lands there, a racial one as a select "+2 Elf goes to" with the six abilities and
    others as a muted line "+1 Shadow Touched", then "Total 16 · +3" in the heading numbers. A move onto a score
    that already has another racial bonus is not saved and says "Those two bonuses can't go on the same score."
    under that select.
  - **Proficiencies:** Saves as rows with "From Cleric"; Skills as checkboxes, the ones the rules give ticked and
    off with "· from Criminal", the others free to tick (a tick fills an open class or background skill pick first, and
    such a pick can be unticked); "From the rules" with Tools, Languages, Armour and Weapons
    rows (name, "From Elf", Remove; a removed one shows a Removed tag and Restore); "Your own" with the sheet's
    Proficiencies editor.
  - **Spells:** a section per casting class with Cantrips and Spells known cards: the count line, the picked spells
    as rows with Remove, and Add cantrip or Add spell opening the picker of the levels it can cast, on the class
    list with an "All spells" switch (D10). A class that keeps a spellbook gets a Spellbook card instead of Spells
    known ("0 of 6 picked", Add spell for the 1st-level spells). A class whose spells are limited to some schools adds
    a muted line under the count: "Abjuration or evocation spells · 1 may be from any school", or "· 1 too many from
    other schools"; its Add spell picker narrows to those schools once no spell from another school is left, and All
    spells shows the rest (never blocks). A prepared caster adds the muted "Prepare spells on the Spells tab after finishing.". A known spell
    that is no longer in the library is listed under "Not in the library" with Remove. A spell choice (High Elf
    cantrip) gets the same card under its source's name.
  - **HP, AC and speed:** one card with the muted "Leave a field empty to use the rules.", then Max HP, Armour class
    and Speed fields, each with a muted "From the rules: 13 · Unarmoured 10, Dexterity +3". A number typed in is kept
    instead of the rules' value. With a starting level above 1, Max HP has no field, only the muted "Max HP follows
    the rules through the level ups."
  - **Armour and weapons** (`equip-at-start`, 2026-12-11): one card, legend "Equipped at the start", the muted
    "Ticked gear starts equipped. Change it later on the Gear tab.", then a checkbox per piece of starting armour,
    shield and weapon from the class and background, in rows that wrap like a choice card. A stack is one row
    ("Handaxe ×2"). Ticked by default: one body armour, one shield, one melee weapon and one ranged weapon, each the
    first that the player chose (an option or a picked item) before fixed gear. For melee a weapon that isn't thrown
    comes before a thrown one such as a dagger or javelin, which counts as melee, so a barbarian holds his greataxe
    and not the javelins. Any tick can change and saves at once. Two-handed weapons are not checked against the
    hands. A tick sticks to its piece, so picking another option, item or background drops it and that piece's row
    takes its default again.
  - **Finish** creates the level 1 character and opens its sheet, with exactly the ticked armour and weapons
    equipped; a higher starting level goes along in the address (`levelUpTo`) for the level-up dialog to continue
    from.
- **Level up (Phase 9): dialog over the sheet.** Built by `level-up` in the night run of 2026-12-06 (open
  decisions took the recommended option; to be checked).
  - **Classes card:** on a character filled in from the rules each class row reads "Cleric (Trickery) 4". Under the
    totals, when the campaign levels by XP: the muted "2,700 XP · 6,500 for level 5" ("355,000 XP" at level 20), a
    bold "Level up available" once the XP reach the next level, and an "XP to add" field with Add XP (play, so it
    works locked; "Enter a number from 1 to 999999." under the field; the Undo bar says "Undo add XP"). Manual
    characters get the XP line and field too. Then **Level up**, a secondary button (primary while a level up is
    due), on characters filled in from the rules, locked or editing, not archived, below level 20, and only while
    the library has loaded and nothing the build needs is missing. In Edit mode a secondary "Undo level up to
    Cleric (Trickery) 4" follows while the last level-up can be undone. With nothing changed since, it undoes at
    once; otherwise it asks "Undo the level up?" with "Changes since the level up are lost too." and "Levelled up on
    Dec 6, 2026, 3:10 PM.", Cancel and Undo level up (danger). After an undo focus goes to Level up; Cancel and
    Android Back return it to the undo button.
  - **The dialog:** one dialog, titled "Level 5" ("Level 2 of 4" while creation's starting level is levelled up to).
    One step at a time, each a flat card, with Cancel, Back (from the second step on) and Next, or Level up on the
    last step once the level is known (Next while a new class is still to be picked). Nothing is saved before Level
    up. Cancel, Escape and Android Back close it without saving. A step that can't go on says why in one line above
    the buttons ("Pick two different scores."), a line that is always there and empty until then; a refused roll says
    it under its field and the field takes focus. A level up the sheet refuses to save (the build locked while the
    dialog was open) says "The build can't change now, so the level up wasn't saved." in that line and shows no
    summary. Each step change moves focus to the step. When the dialog closes, focus goes to Level up, or with Level
    up gone (level 20) to the undo button, else to the Classes heading. A library picker opened from a step sits
    over the dialog: Escape closes only the picker and Enter in its search never submits the step.
  - **Steps,** only those the level needs, in this order: **Class** (radio buttons "Cleric (Trickery), level 4 → 5"
    per class and "New class", which shows the picked class or "None yet" with Pick class, the library picker of the
    classes not taken; when the scores fall short, a muted "Wizard needs Intelligence 13 to multiclass." that never
    blocks). **Hit points** (radio buttons "Average: 5 + 1 Constitution = 6" and Roll, which shows "Your d8 roll"
    with a secondary Roll beside it, "Roll d8 for hit points", `sheet-rolls` step 5: it rolls the class's hit die
    alone, as the Constitution modifier is added with the level, fills the field and shows a muted "Rolled 6 · d8:
    6" under it, read out; the field stays editable. History: "Hit points · 1d8").
    **Subclass** when the class reaches its subclass level ("Pick your Martial Archetype", radio buttons). Then a
    **Replace one** card per choice whose picks the level may replace (`swap-and-options`: invocations at each
    warlock level, maneuvers when new ones come, Tasha's Versatility features at improvement levels): "From
    Warlock", the muted "You can replace one of these now.", a "Replace" select of the picks held before the level
    (Keep all first) and, once set, a "With" select of the options not held ("Not picked yet" first), or for a spell
    choice the picked spell or "Not picked yet" with Pick spell, the spell picker of that choice. A replacement's own
    choices follow as cards, and a choice card of the same choice shows the replacement as picked. A Replace one
    card also comes, whatever the swap timing, for a choice the level as picked leaves with a pick whose requirement
    fails (Tasha's p. 70, Eldritch Versatility), with a muted "Eldritch Invocation:
    Thirsting Blade not working, needs Pact of the Blade" under the hint; Next refuses with "Replace Eldritch Invocation:
    Thirsting Blade." until one such pick is replaced by one that qualifies. A card whose picks another card's picks
    require comes first, so the Pact Boon comes before the invocations. A choice card refuses the same way for a new
    pick that no longer qualifies, and Level up on the last card goes back to the first card that refuses, with its
    line (a cantrip replaced on the Spells card can leave Agonizing Blast without eldritch blast)
    (`requirement-checks`). A feature that allows one of several replacements (Tasha's Sorcerous, Eldritch, Bardic and
    the fighter's Martial Versatility) gets one Replace one card for all of them:
    "From Sorcerous Versatility", the same hint, and radio buttons Keep all, then each choice it may replace by the name
    of the feature that makes it ("Metamagic", "Pact Boon", "Fighting Style", "Maneuvers") and "Cantrip", with the
    picks added when two share a name ("Expertise: Stealth, Perception"). The picked one shows its Replace and With
    selects below the card, or for Cantrip the "Cantrip to replace" and "New cantrip" pair, which the Spells card then
    leaves out. Picking another radio button drops what the earlier one replaced, and Next refuses with "Replace only
    one of these." should two be set. A choice the level leaves with a pick whose requirement fails gets its own card
    outside the group (`swap-groups`). Then a card per **choice** the level brings, the same card as in creation (checkboxes with "From Cleric" and the count,
    or for spells the picked rows with Remove and Add spell). **Ability score improvement** at its levels: radio
    buttons Two scores +1 (selects First score and Second score), One score +2 (select Score), and Feat while the
    campaign's Feats rule is on (the picked feat or "None yet" with Pick feat, the library picker of the feats whose
    requirements hold and that weren't taken before); each select lists "Wisdom 15" per score, only the scores that
    stay at 20 or less with the increase ("A score can't go above 20." refuses one otherwise). The picked feat's own
    choices follow as cards. **Spells** for the class's new cantrips and spells known (Cantrips and Spells known
    cards with "0 of 1 picked", counting only the picks the step asks for, the picked rows and Add cantrip or Add
    spell, the picker of the levels its own slots reach and the spells not known yet, starting on the class list with
    an "All spells" switch, D10), and for known
    casters a "Replace a spell" card: a "Spell to replace" select (None first) and, once set, "New spell" with Pick
    spell, the same picker. When a cantrip may be replaced outside a group (Tasha's Cantrip Versatility and the like), a
    "Replace a cantrip" card: "Cantrip to replace" (None first) and "New cantrip" with Pick cantrip, the class's cantrip picker.
    A class that keeps a spellbook gets a Spellbook card for the level's free spells ("0 of 2
    picked") and a Copied spells card with the muted "Spells you found and copied into your book.", the picked rows
    and Add spell, no count (off with "You can add at most 100." at the limit); a spellbook has no Replace a spell. A
    class limited to some schools gets the school line on its Spells known card as in creation, and its pickers,
    Replace a spell's included, narrow the same way (`spellbook`). Another subclass clears the spell picks, and only
    what the step still asks for is saved.
  - **Summary,** after Level up saves: a "Level 5" tag, "Veylan is now Cleric (Trickery) 5." in the heading font,
    then one row per change: "+6 Max HP, 27 → 33", "New: Destroy Undead", "Spells: Blink, Dispel Magic", "Spell
    slots: level 3 × 2", "Cleric cantrips known: 4 → 5", "Wizard spellbook: 6 → 9", "Channel Divinity: 1 → 2", "Ability scores: Wisdom +1,
    Charisma +1" or "Feat: Shadow Touched", "Warlock: Eldritch Invocation: Armor of Shadows → Eldritch Invocation:
    Mire the Mind" for a replaced pick, "Shadow Touched: Wisdom", "Proficiency bonus +3" and "Prepare spells on
    the Spells tab." for a class that prepares. Buttons Undo level up and Done. Undo level up puts everything back
    as it was before and closes; Done, Escape and Android Back close and keep it. In a chain only Done goes on to
    the next level; Escape and Android Back stop it.
  - **Starting above level 1:** the sheet opened with `levelUpTo` drops it from the address at once and opens the
    dialog for the next level when the library has loaded, only if the character can level up then. Each Done opens the next level until the target; Cancel, Undo
    level up or Android Back stop the chain and the character keeps the levels done.
- **Allies (Phase 5):** a short sheet: the HP card with AC, speed and initiative, attacks (name, to hit, damage),
  an About note, and "Done with this ally", which sets the ally aside. Allies hold no items and have no notes.
  Conditions as on a party member: plain chips on the ally's row, and on the ally sheet the chips with Conditions,
  which opens the same dialog without Exhaustion (`setAllyConditions` saves it).
  - **Ally page** (`/ally?id=...`): the name as the title with the switcher (see Switching characters), the
    campaign under it, an up arrow back to the campaign, and Edit as an icon button in the header. No locking:
    the stats change only through Edit, play values always work.
  - **Combat card:** like the sheet's HP card. Current and temporary HP stay typable, Max HP is text, then the
    Amount field with Damage and Heal (temporary HP first, same rules and read-out as the sheet), then Armour class,
    Speed ("Not set" when empty) and Initiative ("+2"), numbers in `layout.heading-numbers`. Initiative rolls as on
    the sheet (see Sheet rolls), from the initiative bonus; it changes nothing else.
  - **Conditions** (after the combat card): one flat card with the conditions as chips, or "No conditions.", then
    Conditions, which opens "Conditions for Wolf" without Exhaustion and saves at once; focus returns to
    Conditions. A chip opens the condition dialog with Remove, saved at once. A set-aside ally shows the chips
    without the button, and there a chip's dialog has no Remove.
  - **Attacks:** a flat card per attack, the name in the heading font and under it one muted line "+4 to hit ·
    2d4 + 2 piercing" (either part left out when empty). Empty: "No attacks yet." An attack with a to hit has a
    secondary Roll at the end of its name line ("Roll Bite"), which opens the sheet's attack Roll dialog: "Bite attack
    +4", no advantage tags, a critical hit on a natural 20 only, no extra critical dice. Its damage rolls only when the
    text reads as dice: one part with or without a type ("1d6+3", "2d4 - 1 slashing"), parts joined by "plus" each
    with a one-word type ("1 piercing plus 3d4 poison"), the stat block's "7 (2d4 + 2) piercing" rolling the bracket,
    and anything after the first full stop left out. At least one die. Other text ("2d6 fire, half on a save")
    shows in the Damage card without a button. No to hit, no Roll. A set-aside ally rolls nothing.
  - **About:** the note in a flat card, line breaks kept. Empty: "Nothing written yet."
  - **Done with this ally** sits at the end of the page as a secondary button. It asks first: "Done with Wolf?",
    "Set aside keeps everything and moves Wolf out of the way.", Cancel and Set aside. After Set aside the page
    stays open, set aside, with focus on Bring back.
  - **Set aside:** the page is read-only (HP as text, no amount field, no Edit, no Conditions button, no Done) with
    a bar "Set aside. Bring back to make changes." and Bring back, which moves focus to Edit. Delete sits in the
    header instead of
    Edit and asks first: "Delete Wolf?", "Delete removes Wolf for good." and "This cannot be undone." Delete returns
    to the campaign. A set-aside row on the campaign page has Bring back and Delete (the same confirm) as text
    buttons; after either the row leaves its list and focus moves to the Allies heading.
  - **Add and Edit** open the same form dialog: Name, then Max HP, Armour class and Initiative bonus side by side
    (a new ally starts at 0; "+2" and "-1" both work), "Speed, optional" as free text ("30 ft., fly 60 ft."), then
    Attacks: each a group "Attack 1" with Name, "To hit, optional" and "Damage, optional", and Remove (focus moves
    to Add attack); Add attack ends the list and turns off with "You can add at most 20." Last "About, optional"
    as a text area. An attack left entirely blank is dropped; one with only a to hit or damage asks for a name.
  - **Add ally from the library** (Phase 16) sits next to Add ally as a secondary button. It opens the library
    picker with the creatures whose numbers need no owner ("No creature in the library can be an ally." when none
    fit); picking one opens the Add ally form filled in from it: the name, Max HP, Armour class, the Dexterity
    modifier as Initiative bonus, Speed, each attack's name (with its uses), to hit and damage (with the attack's
    prose when it fits there), and in About the summary, the other facts, the traits and the other actions as
    "Name. text". Add saves a plain ally. Cancel or Back anywhere closes the flow and focus returns to the button.
- **Companions (Phase 16, `companion-sheet`):** a creature a character has from a feature, a spell or an item, or
  added by hand, on its own page like an ally. Its numbers follow the creature, the owner's sheet and the rules aimed
  at its grant; a companion whose grant is gone (or added by hand) is read with the owner as a whole and no rules.
  - **Companion page** (`/companion?id=...`): the nickname or the creature's name as the title with the switcher;
    under it "Familiar of Brom" ("Companion of", "Steed of", "Summoned by"; "Companion of" without a grant), led by
    the creature's name when nicknamed ("Owl · Familiar of Brom"); an up arrow back to the owner ("Back to Brom");
    Rename as an icon button, or Delete once dismissed, and neither on an archived owner's companion or after its
    state ended. No locking: play values always work, the stats follow the creature and its owner. While an
    automated owner's rules load, the page shows "Loading companion."
  - **Bars:** "Dismissed. Bring back to make changes." with Bring back (off with its reason line, "Only one familiar
    at a time.", while another of its grant is out; after it focus goes to Rename; no Bring back on an archived
    owner's companion); "Brom is archived." on an archived owner's companion; and after a summons held in a state
    drops to 0, "Riptide ended at 0 hit points." with "Back to Brom", focused, the page showing its last
    values. All three make the page read-only: HP as text, no amount field, Conditions button, Change form or
    Dismiss. Muted lines under the header: "Not granted any more." when the owner no longer has what granted it (its
    numbers lose those rules, no Change form), "Ends with Riptide." for a summons held in a state, "Spell
    numbers need a spellcasting class." when a number follows a spell attack the owner lacks, and the sheet's
    "could not load" line when the owner's rules fail to load. That last one makes the page read-only like the bars,
    so a granted companion is never changed with the numbers of one added by hand.
  - **Combat card:** the ally's (`CreatureCombatCard`), with the creature's numbers: Current HP (typable, except on a
    summons held in a state, where only Damage and Heal change it, so a stray typed 0 can't end the state), Max HP as
    text with "At least 12 from Ranger's Companion" under it when a rule raised it, Temporary HP, the Amount field with
    Damage and Heal, Armour class, Speed ("40 ft, swim 30 ft") and Initiative (the Dexterity modifier, plus the
    proficiency bonus under Primal Bond). A current HP stored above a lowered maximum shows as the maximum. At 0 a
    muted "At 0 hit points." Nothing else happens, except that a summons held in a state ends that state and goes, in
    the same save. There is no undo on this page.
  - **Conditions:** the sheet's dialog with Exhaustion, "Conditions for Owl", saved at once. Where the Conditions
    button shows, a chip opens the condition dialog with Remove (exhaustion also has Remove one level and Remove
    all), saved at once; on a read-only page the dialog has no Remove.
  - **Abilities, Saving throws, Skills, Details, Traits and Actions:** the library's stat block parts with the
    numbers worked out, each in a flat card: the score table; "Saving throws" with all six abilities ("Strength +1":
    a listed save's bonus, else the modifier); "Skills" with the listed skills only, left out when there are none;
    Details with the summary first ("Tiny fey, challenge 0", the picked type in place of the creature's own), then
    Alignment, and Damage vulnerabilities to Proficiency bonus (Armour class, Hit points and Speed are in the combat
    card); Traits; Actions, Bonus actions and Reactions, uses as text ("Web · Recharge 5-6"). A familiar that can't
    attack shows "Can't attack." in place of its attacks; one Pact of the Chain lets attack shows "One attack as a
    reaction." above them.
  - **Rolls** (`companion-rolls`, decisions of 2026-12-18): unless the page is read-only (the bars and the
    "could not load" line above), every number with a bonus rolls through the sheet's Roll dialog (see Sheet rolls):
    each modifier in the score table is its ability check ("Roll Strength check, modifier +1"), with the parts line
    under Primal Bond ("Dexterity +2 · Primal Bond +2"); the six saves; the listed skills (any other skill is an
    ability check); Initiative on the combat card, which changes nothing on the owner and has no Undo. Each attack
    ends with a secondary Roll ("Roll Bite") that opens the attack Roll dialog: "Bite attack +6", no advantage tags
    from the owner, a critical hit on a natural 20 only, and its Damage card with Critical and Roll damage. A
    critical doubles the dice of every damage part ("4d4 + 4"); a part without dice is added as it is, and an attack
    whose damage has no dice at all ("1 piercing") shows it as text without a button. An attack without damage (Web)
    has no Damage card. Rolling spends no uses and rolls no recharge. The Rules card says Magical attacks and the
    attacks per action; the Roll dialog doesn't. A companion that can't attack has no attacks to roll; one under Pact
    of the Chain rolls its attacks as usual. Every roll carries the companion's name (see Sheet rolls, History).
  - **Rules:** one muted line per rule from the owner, what then where: "Proficiency bonus added to armour class,
    attacks, damage, saves and skills · Ranger's Companion", "Hit points at least 12 · Ranger's Companion", "Magical
    attacks · Exceptional Training", "2 attacks with the Attack action · Bestial Fury", "Can't attack · Find
    Familiar", "One attack as a reaction · Pact of the Chain", "Fey in place of beast · Find Familiar" (only when a
    type was picked), "Intelligence at least 6 · Find Steed", "Can cast spells · ...". Left out when there are none.
    The score table, checks, saves, skills, passive Perception and attacks already show the raised score.
  - **Source:** the library's source line, or "Not in the library any more." The copy stays.
  - **Change form and Dismiss** sit at the end as secondary buttons (not on a summons held in a state, not when read
    only). Change form opens the picker titled "Change form" with what the grant allows (every creature for one added
    by hand); a tap changes at once, or through "Change to Owl" (Type, Cast at, Cancel, Change). The new form starts at
    its full HP with no temporary HP and no uses spent, and keeps the conditions; "Changed to Owl." in a hidden status
    line, focus back on Change form. A name belongs to the form and comes back with it; a form it has never been keeps
    the current name. Dismiss asks first: "Dismiss Owl?", "Dismiss keeps everything and
    moves Owl out of the way.", Cancel and Dismiss. The page then stays open, dismissed, with focus on Bring back.
  - **Delete** (header, dismissed only): "Delete Owl?", "Delete removes Owl for good." and "This cannot be undone." It
    returns to the owner's sheet.
  - **Rename:** a form dialog "Rename Owl" with Name and "Leave it empty to show Owl." under it, then Cancel and
    Save. The name is trimmed; empty takes the nickname away. It names only the current form. Focus returns to Rename.
    When the save fails, Rename opens again with the typed name.
  - **Summons held in a state** (the shadow of "Gloam Cloak"): it comes up when the state starts, and only one is
    ever up. The state's end, by End, a rest, Dawn, Undo or what ends the state on its own, ends it in the same save.
    Undo of the sheet action that ended it (End, a rest, Dawn, a condition, a switch on the Gear tab) brings the same
    one back in the same save, as it was: its hit points, conditions and name (decided 2026-12-21). Its 0 hit points end
    the state.
- **Party (Phase 4):** a card per party member: name, class, who plays them, and limited stats you keep yourself:
  current and maximum HP with Damage and Heal, AC, conditions. Notes per member. No full
  sheet, no locking or archive, and no syncing between devices.
  - **Card:** the round initial and the name (heading font). Under it one muted line with the class and "Played
    by Sam", separated by " · " (left out when both are empty). Then the member's conditions as small plain chips
    (left out when there are none). Then HP as "23 / 30" and AC, and under them an
    Amount field with Damage and Heal. HP and AC numbers use `layout.heading-numbers`, like the sheet's HP; the
    labels stay in the body font. The card opens the member page only from its top line and summary
    line: the whole HP, AC and amount block is raised above the link (like `list.row-actions`), so a near miss on
    Damage or Heal mid-combat doesn't open the page.
  - **Damage and Heal** are `--touch-target` buttons that apply the amount to current HP and save at once; the
    amount field clears after. Damage stops at 0 and Heal at max HP (at 999 while max is unknown). They are off
    while current HP is unknown (it stays typable in the edit dialog), Damage at 0 and Heal at max, and an off
    button stays focusable (`aria-disabled`), so reaching 0 or max doesn't drop focus. Their accessible names
    carry the member's name ("Damage Brom", "Amount for Brom"). An empty or invalid amount shows "Enter a number
    from 1 to 999." under the field and focuses it.
  - **Unknown stats** show "?" ("? / 30", "AC ?"), read out as "not known". A new member starts with HP and AC
    unknown.
  - **Member page** (`/party-member?id=...`): the name as the title, the class and player line as its subtitle,
    an up arrow back to the campaign, and Edit and Delete as icon buttons in the header. The HP and AC card sits
    under the header; under the amount field it shows the conditions as chips (or "No conditions.") and
    Conditions, which opens the character's conditions dialog without Exhaustion and saves at once. A chip opens
    the condition dialog with Remove, saved at once. The member's Notes list goes below the card.
  - **Add and Edit** open the same form dialog: Name, Class, Player, then Current HP, Max HP and Armour class with
    "Leave a number empty if you don't know it." Delete asks first and says the member's notes go too.
- **Notes (Phase 4):** plain text with an optional title, about one thing: the campaign, a session (with its date),
  a place, an item, a party member or one of your characters.
  - **Notes list:** a "Notes" heading, Add note, then the notes newest first, each a row card. Empty: "No notes
    yet." The campaign page shows the latest 3 with All; each thing's own page shows all of its notes: the
    character's Notes tab, the place page, the member page, and the item dialog (see Item dialog).
  - **Row:** the title, or the first line of the text without one, in the heading font on one line cut off with
    an ellipsis, then one muted line: "About The Prancing Pony", "Session 2026-12-05" or "About the campaign",
    then "Written 2026-12-05", with " · edited" once it changed. On a thing's own page the row leaves out what
    it's about. The whole row opens the note dialog; there is no separate note page.
    A note about an archived character, or about an item it holds, is a plain text row everywhere, and About
    doesn't offer those items unless the note is already about one.
  - **Notes page** (`/notes?campaign=...`): "Notes" as the title with the campaign under it, an up arrow back to
    the campaign, Add note, then a row of filter chips that wraps: All, Campaign, Sessions, Places, Items, Party,
    Characters. The chips are toggle buttons (`aria-pressed`) in a "Show" group, one on at a time, All at first.
    A filter with no notes says "No notes of this kind yet." Add note there starts on the kind being shown.
  - **Note dialog:** a form dialog "Add note" or "Edit note": "Title, optional", Text (a text area), then About
    (The campaign, A session, A place, An item, A party member, A character; only kinds with something to pick)
    and its second field: Date for a session (today by default, local date), or a list of that campaign's places,
    items ("Rope on Veylan", "Chest at The Gilded Goose"), party members or characters (archived ones only when
    the note is already about one). A new note from the campaign starts on today's session. On a thing's own page
    About is not shown; a muted "About Veylan" line sits above the fields instead. Buttons Cancel, Delete (edit
    only), then Add or Save. Delete asks first in the same dialog: "Delete this note?", "This cannot be undone."
    Text is required ("Write some text."), title and text are trimmed, and a session needs a real date ("Enter a
    date."). Saving without changes leaves the note unedited. After saving, focus returns to Add note or to the
    note's row; after a delete, or when the note leaves the filtered list, to the Notes heading (to Add note on
    the Notes page, which has no such heading).
- **Dice tray (Phase 10, `dice-roller`):** a free roller for when the real dice are missing.
  - **Where:** Dice in the bottom bar and the rail, between Character and Settings, so the tray opens over any
    page that shows them. Dice is a button, not a link: it never takes the current item's accent.
  - **Dialog:** "Roll dice", centred like every dialog. Focus starts on the title. In this order: the roll being
    built, the dice, the modifier, the d20 choice or Critical, the buttons Close and Roll, the result, then the
    history. The result sits under Roll, so a roll never moves the buttons, and it scrolls into view after each
    roll. Close, Escape and Android Back close it; focus returns to Dice. The tray starts empty each time it opens.
  - **The roll being built:** one chip per die kind in die size order with "+" between them ("3d6 + 1d8"), then the
    modifier as "+ 2" or "- 1". Each chip takes one die of its kind off ("Remove a d6 from 3d6", the condition chip
    pattern); focus stays on it, or moves to the next chip, the previous one, or that die's button. Nothing built
    says "Pick dice to roll." Clear empties the dice, the modifier, the d20 choice and Critical; off with nothing to
    clear.
  - **Dice:** d4, d6, d8, d10, d12, d20 and d100 as secondary buttons in a grid of four, each adding one die ("Add a
    d6"). At 20 of one kind its button is off and "At most 20 of each die." shows under the grid.
  - **Modifier:** "Modifier", a minus button, the value ("+2", "-1", "0") in `layout.heading-numbers`, a plus
    button ("Lower the modifier", "Raise the modifier"). From -20 to +20; the button at the edge is off.
  - **d20 roll:** only while the roll is exactly one d20 with any modifier, a flat card "d20 roll" with the radio
    buttons Normal, Advantage and Disadvantage. Adding or taking off a die so it is no longer one d20 sets it back to
    Normal.
  - **Critical** (decided 2026-12-12): while the roll has dice and is not exactly one d20, a "Critical" checkbox with
    "Doubles the dice." under it in muted small text. Off by default. When it hides (nothing built, or one d20 left)
    it goes back to off. On, every die kind is rolled twice as often and the modifier is kept (SRD 5.1, Critical Hits), so
    "2d6 + 3" rolls as "4d6 + 3".
  - **Roll** is off without dice. Off buttons in the tray stay focusable (`aria-disabled`).
  - **Result:** a flat card with "No roll yet." until the first roll. Then a muted line with the roll ("1d20 + 2 ·
    Advantage"), the total large (`--font-size-display`, heading numbers), and a muted line per die kind with each
    die ("d6: 4, 2, 6", "Modifier +2"), the parts wrapping between each other. With advantage or disadvantage both
    d20s show and the one not kept is struck through and dimmed (`--opacity-disabled`). A lone d20, or the kept one,
    showing 20 or 1 gets a "Natural 20" accent tag or a "Natural 1" tag in `--color-danger`. A hidden polite status
    line reads it out, again for the same result twice: "Rolled 1d20 + 2 with advantage. Total 18. d20: 16, 8 not
    counted. Natural 20." A critical roll shows the doubled dice in the roll line ("4d6 + 3"), a "Critical" accent tag
    beside the total, and reads "Rolled 4d6 + 3. Critical. Total 17. ...".
  - **One drawing of a result:** `RollOutcomeView` draws every roll result, here and in the sheet's Roll dialog
    (see Sheet rolls). A labelled roll puts its label before the roll text ("Longsword attack · 1d20 + 5",
    "Eldritch Blast attack · Beam 2 · 1d20 + 5"). With several damage types, each part's line ends in its subtotal
    ("9 bludgeoning", "14 cold"), and the total comes last as "Total 23".
  - **History:** "Rolls this session" under a rule, the last 20 rolls newest first, each the roll text and its total
    in heading numbers, a labelled roll with its label ("Longsword damage · 2d8 + 3 · Critical"), a critical one
    ending in "Critical"; "No rolls yet." without any. Kept in memory only: it survives closing the tray and
    switching characters but not an app restart, and is never saved or in backups. After a roll, the newest row is
    the result above it, once the dice have landed.
  - **Randomness:** Web Crypto `getRandomValues` with rejection sampling, so every face is equally likely
    (`src/platform/random`).
  - **Thrown dice** (Phase 14, `dice-throw`): Roll decides and saves the roll at once, as before, then throws 3D
    dice (pollyroll, loaded on the first throw) that land on those values. They fly in the dice area, a flat card
    of a fixed height (five touch targets) that takes the result card's place, seen from above, in the theme's
    accent colour with `--color-on-accent` numbers, read before each throw so light and dark both follow. The
    result card is as tall as the dice area, so a roll never moves the history. A 6 and a 9 are underlined, so a
    die seen upside down still reads right, on the d6, d8, d10, d12, d20 and the d100's ones die. The dice use
    pollyroll's default size (`dieScale` 2); a roll with many dice shrinks them to fit the area.
    - **Reveal:** the dice land in about 1 to 1.5 s and stay 0.6 s, then the result card replaces them. Until then
      the result, the hidden status line and the roll's row in "Rolls this session" wait. A tap on the dice area
      shows the result at once. Roll again or Close cuts the throw short; the roll it cut short is already saved.
    - **Many dice:** at most 30 are drawn (pollyroll's cap; a d100 is two dice, tens and ones). Past that the first
      30 are drawn and a muted "and 10 more" sits in the area's bottom corner. The result lists every die.
    - **Start:** the dice start scattered at random over the area, never overlapping, never in a grid.
    - **No throw:** with "Throw dice" off in Settings (then the dice code never loads), with the system's reduced
      motion setting on, or without WebGL2, the result shows at once as before. If the dice have not started 5 s after Roll, as on a slow first load, the result shows without them
      while loading goes on, so a later roll can throw. If the dice code fails to load or draw, the roll shows as numbers, "The dice could not be shown."
      shows once in the app's error messages, and the dice stay off until the app restarts.
    - **Sound and vibration** (`dice-settings`, with the Settings switch on): the dice clack each time they hit the
      table while they fall and roll (pollyroll's recorded clacks, louder for harder hits), and once they come to
      rest the phone buzzes once for 30 ms, before the 0.6 s wait for the result. The sound starts in the Roll tap,
      as browsers allow sound only after a tap. A throw cut short by a tap, Roll again or Close stops its sound and
      never buzzes; a result shown without dice makes no sound and no buzz. Vibration is Android only. A device
      that refuses sound or vibration rolls in silence, without a message: there is nothing in the app to fix.
    - **Screen readers:** the dice area is hidden from them (`aria-hidden`); the status line reads the result
      once the dice land.
