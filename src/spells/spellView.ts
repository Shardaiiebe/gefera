import type { TFunction } from 'i18next';
import { companionsNotReadyText } from '@/companions/companionView';
import type { Character } from '@/domain/character';
import { slugOfId } from '@/domain/library';
import { listSlugOf, listSpellId } from '@/domain/listSpells';
import type { SpellSchool } from '@/domain/pack';
import { extraSlotsAt, slotAt, slotsLeftAt, SPELL_LEVELS, type Resource, type Spell } from '@/domain/play';
import { SPELL_LEVEL_CHOICES } from '@/domain/spellInput';
import type { LiveValue } from '@/hooks/liveValueState';
import { spellSummary } from '@/library/libraryView';
import { summonsGrantOf } from '@/rules/bringUp';
import type { CompanionGrant } from '@/rules/companionGrants';
import type { ListSpell, Sheet } from '@/rules/derive';
import type { PreparedOver } from '@/rules/preparedOver';
import { resourceLeft } from '@/rules/resources';
import type { SlotChoice, SlotRef, TemporaryGain } from '@/rules/spellcasting';

export interface SpellGroup {
  level: number;
  spells: Spell[];
}

export function spellGroups(spells: readonly Spell[]): SpellGroup[] {
  return SPELL_LEVEL_CHOICES.map((level) => ({
    level,
    spells: spells.filter((spell) => spell.level === level).sort((a, b) => a.name.localeCompare(b.name, 'en')),
  })).filter((group) => group.spells.length > 0);
}

// `classes`: the keys of the class lines whose whole list has the spell; a virtual row is a list spell not stored yet.
export interface ShownSpell {
  spell: Spell;
  virtual: boolean;
  classes: readonly string[];
}

export interface ShownGroup {
  level: number;
  rows: ShownSpell[];
}

export function listRow({ slug, name, level, concentration, ritual, libraryRef }: ListSpell): Spell {
  return {
    id: listSpellId(slug),
    name,
    level,
    prepared: false,
    alwaysPrepared: false,
    concentration,
    ritual,
    notes: '',
    libraryRef: { ...libraryRef },
    source: null,
    countsFor: null,
  };
}

// A prepared spellbook spell counts for the book's class unless the player picked another class that can prepare it:
// that class, which its row names instead of the book's, or null.
export function bookCountedFor(sheet: Pick<Sheet, 'spells' | 'preparedFor'>, spell: Spell): string | null {
  const book = spell.source === null ? null : (sheet.spells.find((derived) => derived.id === spell.id)?.book ?? null);
  const counted = book === null || !spell.prepared ? undefined : sheet.preparedFor.get(spell.id);
  return counted === undefined || counted === book ? null : counted;
}

export function keptWhenPreparedOnly(spell: Pick<Spell, 'level' | 'alwaysPrepared' | 'prepared'>): boolean {
  return spell.level === 0 || spell.alwaysPrepared || spell.prepared;
}

// A list spell, also one stored for its notes, casts only while ready; any other stored row always has Cast.
export function castable({ spell, virtual }: Pick<ShownSpell, 'spell' | 'virtual'>): boolean {
  return !virtual && (listSlugOf(spell.id) === null || keptWhenPreparedOnly(spell));
}

// Why Cast is off for a spell that summons: the companions it brings up are still loading or failed to load.
export function summonsWaitText(
  spell: Pick<Spell, 'libraryRef'>,
  grants: readonly CompanionGrant[],
  companions: LiveValue<unknown>['status'],
  t: TFunction,
): string | null {
  return summonsGrantOf(spell, grants) === null ? null : companionsNotReadyText(companions, t);
}

// The stored spells, then a virtual row for each list spell no stored spell holds (by slug).
export function shownSpells(stored: readonly Spell[], listSpells: readonly ListSpell[]): ShownSpell[] {
  const bySlug = new Map(listSpells.map((spell) => [spell.slug, spell]));
  const held = new Set<string>();
  const rows = stored.map((spell): ShownSpell => {
    const slug = spell.libraryRef === null ? null : slugOfId(spell.libraryRef.entryId);
    if (slug !== null) {
      held.add(slug);
    }
    return { spell, virtual: false, classes: (slug === null ? undefined : bySlug.get(slug))?.classes ?? [] };
  });
  for (const listed of listSpells) {
    if (!held.has(listed.slug)) {
      rows.push({ spell: listRow(listed), virtual: true, classes: listed.classes });
    }
  }
  return rows;
}

export function shownGroups(rows: readonly ShownSpell[]): ShownGroup[] {
  return SPELL_LEVEL_CHOICES.map((level) => ({
    level,
    rows: rows.filter((row) => row.spell.level === level).sort((a, b) => a.spell.name.localeCompare(b.spell.name, 'en')),
  })).filter((group) => group.rows.length > 0);
}

// The fields a spell row draws, so a row rebuilt with the same ones needn't draw again.
export function sameDrawnSpell(a: Spell, b: Spell): boolean {
  return (
    a.id === b.id &&
    a.name === b.name &&
    a.level === b.level &&
    a.prepared === b.prepared &&
    a.alwaysPrepared === b.alwaysPrepared &&
    a.concentration === b.concentration &&
    a.ritual === b.ritual
  );
}

// A character with one preparing class needn't hear its name.
export function overBoxLines(over: readonly PreparedOver[], named: boolean, t: TFunction): string[] {
  return over.map(({ name, have, max }) => (named ? t('spells.over.box', { name, have, max }) : t('spells.over.boxSingle', { have, max })));
}

export function overDialogLines(over: readonly PreparedOver[], named: boolean, t: TFunction): string[] {
  return over.map(({ name, have, max }) =>
    named ? t('spells.over.lineNamed', { name, have, max }) : t('spells.over.line', { have, max }),
  );
}

// `value` null is the rules' pick, shown as the class it picks.
export interface CountsForChoice {
  value: string | null;
  name: string;
}

export function countsForChoices(classes: readonly { key: string; name: string }[], automatic: string): CountsForChoice[] {
  const picked = classes.find((cls) => cls.key === automatic) ?? classes[0];
  if (picked === undefined) {
    return [];
  }
  return [
    { value: null, name: picked.name },
    ...classes.filter((cls) => cls.key !== picked.key).map((cls) => ({ value: cls.key, name: cls.name })),
  ];
}

// A stored class no choice offers counts as the rules' pick.
export function countsForValue(stored: string | null, choices: readonly CountsForChoice[]): string | null {
  return choices.find((choice) => choice.value !== null && choice.value === stored)?.value ?? null;
}

export function spellLevelText(level: number, t: TFunction): string {
  return level === 0 ? t('spells.cantrips') : t('spells.level', { level });
}

export function spellViewLine(level: number, school: SpellSchool | null, t: TFunction): string {
  if (school !== null) {
    return spellSummary({ level, school }, t);
  }
  return level === 0 ? t('spells.form.cantrip') : t('spells.level', { level });
}

export function hasPreparedToggle(spell: Spell): boolean {
  return spell.level > 0 && !spell.alwaysPrepared;
}

export type SpellTag = 'concentration' | 'ritual' | 'alwaysPrepared' | 'prepared';

// The tags a spell row shows as a letter beside the name.
export type SpellMark = Extract<SpellTag, 'concentration' | 'ritual'>;

export function isSpellMark(tag: SpellTag): tag is SpellMark {
  return tag === 'concentration' || tag === 'ritual';
}

// Without the Prepared checkbox (a read-only sheet), a prepared spell says so in a tag.
// A spell learned outside a class is ready without being prepared, so it gets no Always prepared tag.
export function spellTags(spell: Spell, preparedToggleShown: boolean, readyOutsideClass = false): SpellTag[] {
  const tags: SpellTag[] = [];
  if (spell.concentration) {
    tags.push('concentration');
  }
  if (spell.ritual) {
    tags.push('ritual');
  }
  if (spell.level > 0 && spell.alwaysPrepared && !readyOutsideClass) {
    tags.push('alwaysPrepared');
  }
  if (!preparedToggleShown && hasPreparedToggle(spell) && spell.prepared) {
    tags.push('prepared');
  }
  return tags;
}

// `left` and `max` are the normal slots; `extra` the unspent ones past the maximum.
export interface SlotLine {
  ref: SlotRef;
  level: number;
  left: number;
  max: number;
  extra: number;
}

type SlotFields = Pick<Character, 'spellSlots' | 'extraSlots' | 'pactSlots'>;

export function slotLines(character: SlotFields): SlotLine[] {
  const lines: SlotLine[] = [];
  for (let level = 1; level <= SPELL_LEVELS; level += 1) {
    const { max, used } = slotAt(character.spellSlots, level);
    const extra = extraSlotsAt(character.extraSlots, level);
    if (max > 0 || extra > 0) {
      lines.push({ ref: level, level, left: Math.max(0, max - used), max, extra });
    }
  }
  const { count, level, used } = character.pactSlots;
  if (count > 0) {
    lines.push({ ref: 'pact', level, left: Math.max(0, count - used), max: count, extra: 0 });
  }
  return lines;
}

// A level's line also once it is gone, after its last extra slot was spent.
export function slotLineOf(character: SlotFields, ref: SlotRef): SlotLine {
  const level = ref === 'pact' ? character.pactSlots.level : ref;
  return slotLines(character).find((line) => line.ref === ref) ?? { ref, level, left: 0, max: 0, extra: 0 };
}

export function highestSlotLevel(character: SlotFields): number {
  return Math.max(0, ...slotLines(character).flatMap((line) => (line.max > 0 ? [line.level] : [])));
}

// No slots at all gives no warning: such a character casts its spells some other way.
export function aboveHighestSlot(level: number, highest: number): boolean {
  return highest > 0 && level > highest;
}

export function slotLineText({ ref, level, left, max, extra }: SlotLine, t: TFunction): string {
  if (ref === 'pact') {
    return t('spells.pactLine', { level, left, max });
  }
  if (max === 0) {
    return t('spells.extraLine', { level, extra });
  }
  return extra === 0 ? t('spells.slotLine', { level, left, max }) : t('spells.slotLineExtra', { level, left, max, extra });
}

export function slotChoiceText(
  choice: SlotChoice,
  character: SlotFields,
  t: TFunction,
): string {
  switch (choice.kind) {
    case 'slot':
      return t('spells.castDialog.slot', { level: choice.level, left: slotsLeftAt(character, choice.level) });
    case 'pact':
      return t('spells.castDialog.pact', { level: character.pactSlots.level });
    case 'none':
      return t('spells.castDialog.none');
  }
}

export function resourceChoiceText(resource: Resource, t: TFunction): string {
  return t('spells.castDialog.resourceChoice', { name: resource.name, left: resourceLeft(resource) });
}

export function temporaryGainText(gain: TemporaryGain, t: TFunction): string {
  return gain.kind === 'gained'
    ? t('spells.temporaryGained', { count: gain.amount })
    : t('spells.temporaryKept', { count: gain.temporary, amount: gain.amount });
}
