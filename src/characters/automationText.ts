import type { TFunction } from 'i18next';
import { isSize, SENSES } from '@/domain/effects';
import type { Item } from '@/domain/inventory';
import { isRandomId } from '@/domain/id';
import { slugOf, slugOfId, type Library } from '@/domain/library';
import { ENTRY_TYPES, type EntryType, type LibraryEntry } from '@/domain/pack';
import { upperFirst } from '@/library/libraryView';
import { ABILITIES, abilityModifier, type Ability } from '@/rules/abilities';
import type { AcPart } from '@/rules/armorClass';
import type { BonusPart, DerivedFeature, InvalidPick, OpenChoice, RemovedFeature, Sheet, SheetSource, SpellcastingSource, Unmet, Warning } from '@/rules/derive';
import { TOOL_PICK_PREFIX } from '@/rules/deriveProficiencies';
import { formatBonus } from '@/rules/format';
import { SKILL_IDS, type SkillId } from '@/rules/skills';

// "bludgeoning, piercing and slashing"
export function listed(names: readonly string[], t: TFunction): string {
  const last = names.at(-1);
  if (names.length < 2 || last === undefined) {
    return names.join('');
  }
  return `${names.slice(0, -1).join(t('automation.namesSeparator'))}${t('automation.states.lastSeparator')}${last}`;
}

export function sourceName(source: SheetSource, t: TFunction): string {
  return source.level === null ? source.name : t('sheet.classLevel', { name: source.name, level: source.level });
}

function bonusPartsText(parts: readonly BonusPart[], t: TFunction): string[] {
  return parts.map((part) => t('automation.parts.bonus', { name: sourceName(part.source, t), bonus: formatBonus(part.value) }));
}

export function abilityPartsText(breakdown: Sheet['abilityBreakdown'][Ability], t: TFunction): string {
  return [
    t('automation.parts.base', { value: breakdown.base }),
    ...breakdown.parts.map((part) => t('automation.parts.bonus', { name: sourceName(part.source, t), bonus: formatBonus(part.bonus) })),
    ...(breakdown.cap === null ? [] : [t('automation.parts.max', { value: breakdown.cap })]),
    ...(breakdown.minimum === null
      ? []
      : [t('automation.parts.minimum', { value: breakdown.minimum.value, name: sourceName(breakdown.minimum.source, t) })]),
  ].join(t('automation.separator'));
}

// "8 + 5 + 5 + 5 · Constitution +4": each level's die result, then the Constitution modifier over all levels.
export function hitPointsText(maxHitPoints: Sheet['maxHitPoints'], constitution: number, t: TFunction): string {
  const { parts, bonuses } = maxHitPoints;
  const dice = parts.map((part) => String(part.gained - constitution)).join(t('automation.diceSeparator'));
  const total = constitution * parts.length;
  return [
    ...(dice === '' ? [] : [dice]),
    ...(total === 0 ? [] : [t('automation.parts.constitution', { bonus: formatBonus(total) })]),
    ...bonusPartsText(bonuses, t),
  ].join(t('automation.separator'));
}

function acPartText(part: AcPart, t: TFunction): string {
  switch (part.kind) {
    case 'unarmored':
      return t('automation.parts.unarmored', { value: part.value });
    case 'armor':
      return t('automation.parts.value', { name: part.name, value: part.value });
    case 'formula':
      return t('automation.parts.value', { name: part.source, value: part.value });
    case 'ability':
      return t('automation.parts.bonus', { name: t(`abilities.${part.ability}`), bonus: formatBonus(part.value) });
    case 'magic':
    case 'shield':
      return t('automation.parts.bonus', { name: part.name, bonus: formatBonus(part.value) });
    case 'bonus':
      return t('automation.parts.bonus', { name: part.source, bonus: formatBonus(part.value) });
  }
}

export function armorClassText(parts: readonly AcPart[], t: TFunction): string {
  return parts.map((part) => acPartText(part, t)).join(t('automation.separator'));
}

export function speedText(speed: Sheet['speed'], t: TFunction): string {
  const { base } = speed;
  return [
    base.source === null
      ? t('automation.parts.base', { value: base.value })
      : t('automation.parts.value', { name: sourceName(base.source, t), value: base.value }),
    ...bonusPartsText(speed.bonuses, t),
  ].join(t('automation.separator'));
}

export function initiativeText(initiative: Sheet['initiative'], t: TFunction): string {
  return [
    t('automation.parts.bonus', { name: t('abilities.dex'), bonus: formatBonus(initiative.dexterity) }),
    ...bonusPartsText(initiative.bonuses, t),
  ].join(t('automation.separator'));
}

function isSense(value: string): value is (typeof SENSES)[number] {
  return SENSES.some((sense) => sense === value);
}

export function senseLabel({ sense, range }: Pick<Sheet['senses'][number], 'sense' | 'range'>, t: TFunction): string {
  return t('creationRules.sense', { sense: isSense(sense) ? t(`creationRules.senses.${sense}`) : sense, range });
}

export function senseText(sense: Sheet['senses'][number], t: TFunction): string {
  return [senseLabel(sense, t), t('automation.from', { source: sourceName(sense.source, t) })].join(t('automation.separator'));
}

export function speedLabel({ mode, value }: Pick<Sheet['speeds'][number], 'mode' | 'value'>, t: TFunction): string {
  return t('automation.speed', { mode: t(`automation.speeds.${mode}`), value });
}

export function otherSpeedText(speed: Sheet['speeds'][number], t: TFunction): string {
  return [speedLabel(speed, t), t('automation.from', { source: sourceName(speed.source, t) })].join(t('automation.separator'));
}

export function constitutionOf(sheet: Pick<Sheet, 'abilityScores'>): number {
  return abilityModifier(sheet.abilityScores.con);
}

// "Shadow Touched" from "shadow-touched": the best name there is once the entry is gone.
function nameFromSlug(slug: string): string {
  return slug
    .split('-')
    .filter((word) => word !== '')
    .map((word) => word.charAt(0).toLocaleUpperCase('en') + word.slice(1))
    .join(' ');
}

// The names of every stored entry, whether or not the campaign has its pack on, for what the campaign's library lacks.
export interface StoredNames {
  byId: ReadonlyMap<string, string>;
  // By "<type>:<slug>".
  bySlug: ReadonlyMap<string, string>;
}

export const NO_STORED_NAMES: StoredNames = { byId: new Map(), bySlug: new Map() };

export function storedNamesOf(entries: readonly LibraryEntry[]): StoredNames {
  return {
    byId: new Map(entries.map((entry) => [entry.id, entry.entry.name])),
    bySlug: new Map(entries.map((entry) => [`${entry.type}:${slugOf(entry)}`, entry.entry.name])),
  };
}

// The name of an entry from its slug alone, within a sentence. A homebrew entry's slug is a random id, which names
// nothing, so it gets a generic name.
export function slugName(slug: string, t: TFunction): string {
  return isRandomId(slug) ? t('automation.unknownEntry') : nameFromSlug(slug);
}

// The same, at the start of a label or sentence.
export function slugLabel(slug: string, t: TFunction): string {
  return upperFirst(slugName(slug, t));
}

function storedSlugName(slug: string, types: readonly EntryType[], names: StoredNames, t: TFunction): string {
  for (const type of types) {
    const name = names.bySlug.get(`${type}:${slug}`);
    if (name !== undefined) {
      return name;
    }
  }
  return slugName(slug, t);
}

// The slug of the entry a "<slug>#<id>" reference names.
function referenceSlug(reference: string): string {
  return reference.slice(0, reference.indexOf('#'));
}

// Whether a warning names an entry the campaign's library lacks, whose name only the other stored entries know.
function needsStoredName(warning: Warning, items: readonly Item[]): boolean {
  switch (warning.kind) {
    case 'missingEntry':
      return !items.some((item) => item.libraryRef?.entryId === warning.ref.entryId);
    case 'missingSlug':
      return true;
    case 'missingState':
      return warning.owner === null;
    default:
      return false;
  }
}

// Changes when the warnings name other entries that only the other stored entries can name, '' while none do.
export function storedNamesKey(warnings: readonly Warning[], items: readonly Item[]): string {
  const named = warnings.filter((warning) => needsStoredName(warning, items));
  return named.length === 0 ? '' : JSON.stringify(named);
}

// What the library lacks for this build: entries of the build or an equipped item, and slugs it names.
export function missingContentNames(warnings: readonly Warning[], items: readonly Item[], names: StoredNames, t: TFunction): string[] {
  const found = warnings.flatMap((warning) => {
    switch (warning.kind) {
      case 'missingEntry': {
        const { entryId } = warning.ref;
        return [items.find((item) => item.libraryRef?.entryId === entryId)?.name ?? names.byId.get(entryId) ?? slugName(slugOfId(entryId), t)];
      }
      case 'missingSlug':
        return [storedSlugName(warning.slug, [warning.type], names, t)];
      default:
        return [];
    }
  });
  return [...new Set(found)];
}

// What held state changes name that the library lacks, a line per holder: "Gloam Cloak names Steer the current, which
// the library does not have." A state whose entry is there but lacks it says so: "Rage has no state Calm." Unlike
// missing content, nothing stored hangs on them, so the build stays open.
export function missingReferenceTexts(warnings: readonly Warning[], names: StoredNames, t: TFunction): string[] {
  const named = new Map<string, string[]>();
  const states: string[] = [];
  for (const warning of warnings) {
    if (warning.kind !== 'missingState' && warning.kind !== 'missingLine') {
      continue;
    }
    if (warning.kind === 'missingState' && warning.owner !== null) {
      const text = t('automation.missingState', { owner: warning.owner, state: slugName(warning.reference.slice(warning.reference.indexOf('#') + 1), t) });
      if (!states.includes(text)) {
        states.push(text);
      }
      continue;
    }
    const name = warning.kind === 'missingState' ? storedSlugName(referenceSlug(warning.reference), ENTRY_TYPES, names, t) : warning.name;
    const held = named.get(warning.source.name) ?? [];
    named.set(warning.source.name, held.includes(name) ? held : [...held, name]);
  }
  return [
    ...[...named].map(([source, names]) => t('automation.missingReference', { source, names: names.join(t('automation.namesSeparator')) })),
    ...states,
  ];
}

export function missingContentText(names: readonly string[], t: TFunction): string {
  return upperFirst(t(names.length === 1 ? 'automation.missing.one' : 'automation.missing.many', { names: names.join(t('automation.namesSeparator')) }));
}

export function spellcastingCountsText(line: SpellcastingSource, t: TFunction): string {
  const counts = [
    ...(line.prepared === null ? [] : [{ ...line.prepared, key: 'automation.spells.prepared' as const }]),
    ...(line.cantripsKnown === null ? [] : [{ ...line.cantripsKnown, key: 'automation.spells.cantrips' as const }]),
    ...(line.spellsKnown === null ? [] : [{ ...line.spellsKnown, key: 'automation.spells.known' as const }]),
  ];
  const over = counts.reduce((sum, count) => sum + Math.max(0, count.have - count.max), 0);
  const { book } = line;
  return [
    line.name,
    ...(book === null ? [] : [t('automation.spells.book', { count: book.have })]),
    ...(book === null || book.have - book.granted >= book.free ? [] : [t('automation.spells.bookOpen', { count: book.free - book.have + book.granted })]),
    ...counts.map((count) => t(count.key, { have: count.have, max: count.max })),
    ...(over > 0 ? [t('automation.spells.over', { count: over })] : []),
  ].join(t('automation.separator'));
}

export function choiceStatusText(choice: Pick<OpenChoice, 'count' | 'picked' | 'wasted'>, t: TFunction): string | null {
  const difference = choice.count - (choice.picked.length - choice.wasted.length);
  if (difference === 0) {
    return null;
  }
  return difference > 0
    ? t('automation.features.open', { count: difference })
    : t('automation.features.over', { count: -difference });
}

function isSkillId(value: string): value is SkillId {
  return SKILL_IDS.some((skill) => skill === value);
}

function isAbilityId(value: string): value is Ability {
  return ABILITIES.some((ability) => ability === value);
}

// A pick's name as a list, a label or the text after a colon shows it, the way a name from the library shows.
export function pickName(choice: OpenChoice, pick: string, library: Library, t: TFunction): string {
  return pickNameWith(choice, pick, library, t, slugLabel);
}

// The same within a sentence.
export function pickNameInText(choice: OpenChoice, pick: string, library: Library, t: TFunction): string {
  return pickNameWith(choice, pick, library, t, slugName);
}

function pickNameWith(choice: OpenChoice, pick: string, library: Library, t: TFunction, fromSlug: (slug: string, t: TFunction) => string): string {
  switch (choice.spec.type) {
    case 'skill':
      return isSkillId(pick) ? t(`skills.${pick}`) : pick;
    case 'expertise':
      if (isSkillId(pick)) {
        return t(`skills.${pick}`);
      }
      return library.bySlug('tool', pick.slice(TOOL_PICK_PREFIX.length))?.entry.name ?? fromSlug(pick.slice(TOOL_PICK_PREFIX.length), t);
    case 'ability':
      return isAbilityId(pick) ? t(`abilities.${pick}`) : pick;
    case 'tool':
      return library.bySlug('tool', pick)?.entry.name ?? fromSlug(pick, t);
    case 'language':
      return library.bySlug('language', pick)?.entry.name ?? fromSlug(pick, t);
    case 'weapon':
      return library.bySlug('item', pick)?.entry.name ?? fromSlug(pick, t);
    case 'feature':
      return library.bySlug('feature', pick)?.entry.name ?? fromSlug(pick, t);
    case 'feat':
      return library.bySlug('feat', pick)?.entry.name ?? fromSlug(pick, t);
    case 'size':
      return isSize(pick) ? t(`sizes.${pick}`) : pick;
    case 'spell':
      return library.bySlug('spell', pick)?.entry.name ?? fromSlug(pick, t);
  }
}

// "Skills", or "Cantrips" for a class's cantrips still to pick.
export function choiceKind(choice: Pick<OpenChoice, 'spec' | 'classSpells'>, t: TFunction): string {
  return choice.classSpells === 'cantrips' ? t('automation.features.kinds.cantrip') : t(`automation.features.kinds.${choice.spec.type}`);
}

export function choiceText(choice: OpenChoice, library: Library, t: TFunction): string {
  const kind = choiceKind(choice, t);
  return choice.picked.length === 0
    ? t('automation.features.nothingPicked', { kind })
    : t('automation.features.picks', { kind, names: choice.picked.map((pick) => pickName(choice, pick, library, t)).join(t('automation.namesSeparator')) });
}

function levelText({ needs: { level }, levelIn, noClassLevel }: Unmet, library: Library, t: TFunction): string[] {
  const className = levelIn === null ? null : (library.bySlug('class', levelIn)?.entry.name ?? slugName(levelIn, t));
  if (level !== undefined) {
    return [className === null ? t('automation.features.needs.level', { level }) : t('automation.features.needs.classLevel', { className, level })];
  }
  return noClassLevel && className !== null ? [t('automation.features.needs.inClass', { className })] : [];
}

function needsText(unmet: Unmet, library: Library, t: TFunction): string {
  const or = (names: readonly string[]) => names.join(t('automation.features.needs.or'));
  const named = (type: 'feature' | 'spell', slug: string) => library.bySlug(type, slug)?.entry.name ?? slugName(slug, t);
  const score = ({ ability, min }: { ability: Ability; min: number }) => t('automation.features.needs.ability', { ability: t(`abilities.${ability}`), min });
  const { needs } = unmet;
  const { anyAbility, armor, spellcaster, origin } = needs;
  return [
    ...levelText(unmet, library, t),
    ...(needs.features ?? []).map((slug) => named('feature', slug)),
    ...(needs.spells ?? []).map((slug) => named('spell', slug)),
    ...(needs.abilities ?? []).map(score),
    ...(anyAbility === undefined ? [] : [or(anyAbility.map(score))]),
    ...(armor === undefined ? [] : [t(`automation.features.needs.armor.${armor}`)]),
    ...(spellcaster === true ? [t('automation.features.needs.spellcaster')] : []),
    ...(origin === undefined
      ? []
      : [
          or([
            ...(origin.races ?? []).map((slug) => (library.bySlug('race', slug) ?? library.bySlug('subrace', slug))?.entry.name ?? slugName(slug, t)),
            ...(origin.sizes ?? []).map((size) => t(`sizes.${size}`)),
          ]),
        ]),
  ].join(t('automation.features.needs.and'));
}

// "Eldritch Invocation: Thirsting Blade needs Pact of the Blade", naming only the parts that fail.
export function invalidPickText(choice: OpenChoice, invalid: InvalidPick, library: Library, t: TFunction): string {
  return t('automation.features.needs.text', { name: pickName(choice, invalid.pick, library, t), needs: needsText(invalid, library, t) });
}

// "Grappler needs Strength 13", for a feat taken at an improvement level.
export function unmetFeatureText(feature: DerivedFeature, library: Library, t: TFunction): string | null {
  return feature.unmet === null ? null : t('automation.features.needs.text', { name: feature.name, needs: needsText(feature.unmet, library, t) });
}

// The marks of a choice's invalid picks that are still picked, as a picker edits them.
export function invalidPicksText(choice: OpenChoice, library: Library, t: TFunction): string[] {
  return choice.invalid.filter(({ pick }) => choice.picked.includes(pick)).map((invalid) => invalidPickText(choice, invalid, library, t));
}

// "Shadow Touched: Wisdom" already names its owner Shadow Touched.
export function namedAfter(name: string, owner: string): boolean {
  return name.startsWith(owner) && !/[\p{L}\p{N}]/u.test(name.charAt(owner.length));
}

// A finished choice of features or feats whose picks each have a card of their own is left off, so an option shows
// once, unless a pick's requirement fails or it is one of the `kept` choices (changeable on the sheet in Edit mode). A
// card left with nothing to show goes too.
export function shownFeatures(features: readonly DerivedFeature[], kept: ReadonlySet<string> = new Set()): DerivedFeature[] {
  const carded = new Set(features.map((feature) => slugOfId(feature.id)));
  return features.flatMap((feature) => {
    const choices = feature.choices.filter(
      (choice) =>
        kept.has(choice.key) ||
        (choice.spec.type !== 'feature' && choice.spec.type !== 'feat') ||
        choice.picked.length !== choice.count ||
        choice.invalid.length > 0 ||
        !choice.picked.every((pick) => carded.has(pick)),
    );
    const empty = choices.length === 0 && feature.choices.length > 0 && feature.text.length === 0 && feature.notes.length === 0 && feature.level === null;
    return empty ? [] : [{ ...feature, choices }];
  });
}

export interface FeatureGroup {
  source: SheetSource;
  features: DerivedFeature[];
  removed: RemovedFeature[];
}

// Features in sheet order, one group per owner (the class, its subclass, the race…), in the order they first appear,
// and each struck feature in its owner's group.
export function featureGroups(features: readonly DerivedFeature[], removed: readonly RemovedFeature[]): FeatureGroup[] {
  const groups: FeatureGroup[] = [];
  const groupOf = (source: SheetSource) => {
    const found = groups.find((candidate) => candidate.source.id === source.id);
    if (found !== undefined) {
      return found;
    }
    const group: FeatureGroup = { source, features: [], removed: [] };
    groups.push(group);
    return group;
  };
  for (const feature of features) {
    groupOf(feature.source).features.push(feature);
  }
  for (const feature of removed) {
    groupOf(feature.source).removed.push(feature);
  }
  return groups;
}
