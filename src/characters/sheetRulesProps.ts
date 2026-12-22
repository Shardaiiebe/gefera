import type { TFunction } from 'i18next';
import { applyChange } from '@/domain/applyChange';
import type { Build, Character, OverrideChange } from '@/domain/character';
import { slugOfId, type Library } from '@/domain/library';
import { listSlugOf } from '@/domain/listSpells';
import type { SpellEntry } from '@/domain/pack';
import type { Resource, Spell } from '@/domain/play';
import { withSpell } from '@/domain/spellInput';
import { abilityModifier, ABILITIES, initiativeBonus, savingThrowBonus, type Ability } from '@/rules/abilities';
import { rollMarkers, saveMarkers, skillMarkers } from '@/rules/advantages';
import { derive, type BonusPart, type DerivedResource, type Sheet, type SheetSource } from '@/rules/derive';
import { heldWeaponKeys, lapsedGrantOf } from '@/rules/deriveProficiencies';
import { FORM_ABILITIES, type FormView } from '@/rules/form';
import { formatBonus } from '@/rules/format';
import { lapsedSpellOf } from '@/rules/lapsedRows';
import { proficiencyBonus, totalLevel } from '@/rules/level';
import { PASSIVE_BASE, passivePerception, SKILL_ABILITY, SKILL_IDS, skillBonus, type SkillId } from '@/rules/skills';
import { withoutBookSpell } from '@/rules/spellbook';
import { classesOver, preparedOver } from '@/rules/preparedOver';
import { isEmptyLine } from '@/rules/spellLine';
import { mergedSpellLists, onSpellList, spellListsOf } from '@/rules/spellList';
import type { AbilityRules } from './AbilitiesSection';
import {
  abilityPartsText,
  armorClassText,
  constitutionOf,
  hitPointsText,
  initiativeText,
  otherSpeedText,
  senseText,
  slugLabel,
  sourceName,
  speedText,
  spellcastingCountsText,
} from './automationText';
import { advantageLines, advantageParts, advantageTags } from './advantageText';
import type { BasicsRules } from './BasicsSection';
import type { CombatRules } from './CombatSection';
import type { FeatureRules } from './FeaturesSection';
import type { ProficiencyRules } from './ProficienciesSection';
import type { ResourceRules } from './ResourcesSection';
import type { SkillRules } from './SkillsSection';
import { defenceTexts } from './stateText';
import type { SheetRules } from './useSheetRules';
import type { SpellRules } from '@/spells/SpellsTab';
import { spellDetails, type SpellDetails } from '@/spells/spellDetails';
import { rowLineAt, spellLineSource, type SpellLineSource } from '@/spells/spellLineText';
import { bookCountedFor, countsForChoices } from '@/spells/spellView';
import { afterShortRestResources, initiativeResources } from '@/actions/regainView';
import { armorWarningText } from '@/gear/gearView';

interface Edits {
  override: (value: OverrideChange) => void;
  editBuild: (change: (build: Build) => Build) => void;
}

export interface RuledSections {
  abilities: AbilityRules;
  skills: SkillRules;
  combat: CombatRules;
  proficiencies: ProficiencyRules;
  features: FeatureRules;
  resources: ResourceRules;
  spells: SpellRules;
  basics: BasicsRules;
}

function perAbility<T>(value: (ability: Ability) => T): Record<Ability, T> {
  return Object.fromEntries(ABILITIES.map((ability) => [ability, value(ability)])) as Record<Ability, T>;
}

// A spell row's line source for Cast, null without a line, and its details.
interface RowLine {
  source: SpellLineSource | null;
  details: SpellDetails | null;
}

// The props are built on every render, so each spell row's line is read once per sheet, by spell id.
const rowLines = new WeakMap<Sheet, Map<string, RowLine>>();

function rowLineOf(spell: Spell, sheet: Sheet, library: Library): RowLine {
  let lines = rowLines.get(sheet);
  if (lines === undefined) {
    lines = new Map();
    rowLines.set(sheet, lines);
  }
  const kept = lines.get(spell.id);
  if (kept !== undefined) {
    return kept;
  }
  const entry = spellEntryOf(spell, library);
  const source = spellLineSource(spell, sheet, library);
  const line = source === null ? null : rowLineAt(source).line;
  const cast = line === null || isEmptyLine(line) ? null : line;
  const read = { source: cast === null ? null : source, details: entry === null ? null : spellDetails(entry, cast) };
  lines.set(spell.id, read);
  return read;
}

function spellEntryOf(spell: Spell, library: Library): SpellEntry | null {
  const entry = spell.libraryRef === null ? undefined : library.get(spell.libraryRef);
  return entry?.type === 'spell' ? entry.entry : null;
}

function perSkill<T>(value: (skill: SkillId) => T): Record<SkillId, T> {
  return Object.fromEntries(SKILL_IDS.map((skill) => [skill, value(skill)])) as Record<SkillId, T>;
}

// `form`: the form the character is in, whose sheet the abilities, saves, skills, AC, speeds, senses and size show.
export function sheetRulesProps(
  { sheet, library, context, missing, storedNames }: SheetRules,
  character: Character,
  t: TFunction,
  { override, editBuild }: Edits,
  form: FormView | null = null,
): RuledSections {
  // Without the missing content the rules can't account for the stored numbers, so totals come from them as on a manual sheet.
  const vouched = missing.length === 0;
  const breakdown = (text: string | null) => (vouched ? text : null);
  const shown = form?.sheet ?? sheet;
  const abilityScores = form?.sheet.abilityScores ?? character.abilityScores;
  const fromForm = form === null ? null : t('automation.from', { source: form.name });
  const formAbility = (ability: Ability) => form !== null && FORM_ABILITIES.includes(ability);
  const storedBonus = proficiencyBonus(totalLevel(character.classes));
  const skillTotal = (skill: SkillId) =>
    vouched ? shown.skills[skill].bonus : skillBonus(abilityScores[SKILL_ABILITY[skill]], character.skills[skill], storedBonus);
  const initiative = vouched ? shown.initiative.value : initiativeBonus(abilityScores.dex);
  const nameOf = (source: SheetSource | null) => (source === null ? null : sourceName(source, t));
  const bonusText = (name: string, value: number) => t('automation.parts.bonus', { name, bonus: formatBonus(value) });
  const partsText = (parts: readonly BonusPart[]) => parts.map((part) => bonusText(sourceName(part.source, t), part.value));
  const lineOf = (texts: readonly (string | null)[]) => {
    const shown = texts.filter((text) => text !== null);
    return shown.length === 0 ? null : shown.join(t('automation.separator'));
  };
  const resourceFrom = (resource: DerivedResource) =>
    [
      sourceName(resource.source, t),
      ...(vouched ? resource.fedBy : []).flatMap((feed) => [
        bonusText(sourceName(feed.source, t), feed.max),
        ...feed.notes.map((note) => t('automation.features.note', { label: note.label, value: note.value })),
      ]),
    ].join(t('automation.separator'));
  const { build } = character;
  const race = build?.race ?? null;
  const background = build?.background ?? null;
  const fromOfResource = (resource: Resource) => sheet.resources.find((derived) => derived.id === resource.id);
  const fromOfSpell = (spell: Spell) => sheet.spells.find((derived) => derived.id === spell.id);
  const knownOf = (classEntryId: string) => build?.classes.find((held) => held.class.entryId === classEntryId)?.spellsKnown ?? [];
  const onRemove = (key: string) => {
    editBuild((current) => ({ ...current, removed: [...new Set([...current.removed, key])] }));
  };
  const onRestore = (key: string) => {
    editBuild((current) => ({ ...current, removed: current.removed.filter((candidate) => candidate !== key) }));
  };
  const sourcedFrom = (spell: Spell) => {
    const derived = spell.source === null ? undefined : fromOfSpell(spell);
    return derived === undefined ? null : sourceName(derived.from, t);
  };
  const preparing = sheet.spellcasting.filter((line) => line.prepared !== null);
  const multiclass = preparing.length > 1;
  const classNames = (keys: readonly string[]) =>
    keys.flatMap((key) => sheet.spellcasting.find((line) => line.key === key)?.name ?? []).join(t('automation.separator'));
  const notWholeList = spellListsOf(sheet.spellcasting.filter((line) => line.listUpTo === null));

  return {
    abilities: {
      base: perAbility((ability) => sheet.abilityBreakdown[ability].base),
      parts: perAbility((ability) => (formAbility(ability) ? fromForm : breakdown(abilityPartsText(sheet.abilityBreakdown[ability], t)))),
      scoreEdited: perAbility((ability) => shown.abilityBreakdown[ability].edited),
      saves: perAbility((ability) => {
        const { bonus, source, bonuses, edited } = shown.saves[ability];
        const markers = saveMarkers(sheet.advantages, ability);
        const fromCreature = vouched && form?.fromCreature.saves.includes(ability) === true;
        return {
          bonus: vouched ? bonus : savingThrowBonus(abilityScores[ability], character.saveProficiencies[ability], storedBonus),
          text: lineOf([
            fromCreature
              ? fromForm
              : breakdown(lineOf([source === null ? null : t('automation.saveFrom', { source: sourceName(source, t) }), ...partsText(bonuses)])),
            ...advantageParts(markers, t),
          ]),
          tags: advantageTags(markers, t),
          edited,
        };
      }),
      checks: perAbility((ability) => {
        const { bonus, bonuses } = shown.checks[ability];
        const modifier = abilityModifier(abilityScores[ability]);
        return {
          bonus: vouched ? bonus : modifier,
          text: bonuses.length === 0 ? null : breakdown(lineOf([bonusText(t(`abilities.${ability}`), modifier), ...partsText(bonuses)])),
        };
      }),
      advantages: advantageLines(
        sheet.advantages.filter((marker) => marker.on === 'save' && marker.against !== null),
        t,
      ),
      onResetScore: (ability) => {
        override({ key: 'abilityScore', ability, value: null });
      },
      onResetSave: (ability) => {
        override({ key: 'saveProficiency', ability, value: null });
      },
    },
    skills: {
      skills: perSkill((skill) => {
        const markers = skillMarkers(sheet.advantages, skill);
        const { source, bonuses, edited, halfProficiency } = shown.skills[skill];
        const printed = form?.fromCreature.skills.includes(skill) === true;
        return {
          bonus: skillTotal(skill),
          halfProficiency: vouched && !printed && halfProficiency,
          text: lineOf([
            vouched && printed ? fromForm : breakdown(lineOf([nameOf(source), ...partsText(bonuses)])),
            ...advantageParts(markers, t),
          ]),
          tags: advantageTags(markers, t),
          edited,
        };
      }),
      // Ability checks reach beyond the skills, so their markers get a line even when they always hold.
      advantages: advantageLines(
        sheet.advantages.filter((marker) => marker.on === 'check' || (marker.on === 'skill' && marker.against !== null)),
        t,
      ),
      passivePerception: vouched ? shown.passivePerception.value : passivePerception(skillTotal('perception')),
      passiveText: breakdown(
        [
          t('automation.parts.base', { value: PASSIVE_BASE }),
          bonusText(t('skills.perception'), shown.passivePerception.perception),
          ...partsText(shown.passivePerception.bonuses),
        ].join(t('automation.separator')),
      ),
      initiative,
      onReset: (skill) => {
        override({ key: 'skill', skill, value: null });
      },
    },
    combat: {
      values: {
        maxHitPoints: { text: breakdown(hitPointsText(sheet.maxHitPoints, constitutionOf(sheet), t)), edited: sheet.maxHitPoints.edited },
        armorClass: { text: breakdown(armorClassText(shown.armorClass.parts, t)), edited: shown.armorClass.edited },
        speed: { text: breakdown(speedText(shown.speed, t)), edited: shown.speed.edited },
        initiative: {
          text: lineOf([
            breakdown(initiativeText(shown.initiative, t)),
            ...advantageParts(rollMarkers(sheet.advantages, { on: 'initiative' }).always, t),
          ]),
          edited: shown.initiative.edited,
        },
      },
      formNumbers: form === null ? null : { armorClass: form.sheet.armorClass.value, speed: form.sheet.speed.value },
      armorWarnings: shown.armorClass.warnings.map((warning) => armorWarningText(warning, t)),
      speeds: shown.speeds.map((speed) => otherSpeedText(speed, t)),
      senses: shown.senses.map((sense) => senseText(sense, t)),
      defences: defenceTexts(sheet, t),
      advantages: advantageLines(
        sheet.advantages.filter((marker) => marker.on === 'deathSave' || (marker.on === 'initiative' && marker.against !== null)),
        t,
      ),
      deathSave: { bonus: vouched ? sheet.deathSave.bonus : 0, line: breakdown(lineOf(partsText(sheet.deathSave.bonuses))) },
      initiative,
      onInitiative: (value) => {
        override({ key: 'initiative', value });
      },
      onReset: (key) => {
        override({ key, value: null });
      },
    },
    proficiencies: {
      lists: sheet.proficiencies,
      removed: sheet.removedProficiencies,
      sourceOf: (entry) => nameOf(entry.source),
      lapsedSource: (group, name) => lapsedGrantOf(sheet.lapsedGrants, group, name)?.name ?? null,
      grantedWeapons: heldWeaponKeys(sheet.proficiencies.weapons, sheet.lapsedGrants),
      onRemove,
      onRestore,
    },
    features: { removed: sheet.removedFeatures, onRemove, onRestore },
    resources: {
      sourced: (resource) => {
        const derived = resource.source === null ? undefined : fromOfResource(resource);
        return derived === undefined
          ? null
          : {
              from: resourceFrom(derived),
              edited: derived.edited,
              onMax: (max) => {
                override({ key: 'resource', source: derived.id, value: max });
              },
              onReset: () => {
                override({ key: 'resource', source: derived.id, value: null });
              },
            };
      },
      unlimited: sheet.unlimitedResources.map((resource) => ({ id: resource.id, name: resource.name, from: sourceName(resource.source, t) })),
      lapsed: sheet.lapsedRows.resources,
      afterShortRest: afterShortRestResources(sheet.actions),
      initiativeBack: initiativeResources(sheet.actions),
    },
    spells: {
      fromOf: sourcedFrom,
      rowFrom: ({ spell, classes }) => {
        if (spell.source !== null) {
          const counted = bookCountedFor(sheet, spell);
          return counted === null ? sourcedFrom(spell) : classNames([counted]);
        }
        if (!multiclass) {
          return null;
        }
        const counted = spell.prepared ? sheet.preparedFor.get(spell.id) : undefined;
        const names = classNames(counted === undefined ? classes : [counted]);
        return names === '' ? null : names;
      },
      listFrom: ({ spell, virtual, classes }) =>
        classes.length > 0 && (virtual || (listSlugOf(spell.id) !== null && spell.source === null))
          ? t('spells.listFrom', { name: classNames(classes) })
          : null,
      countsFor: (spell) => {
        const entry = spell.libraryRef === null ? undefined : library.get(spell.libraryRef);
        const inBook = (fromOfSpell(spell)?.book ?? null) !== null;
        if (build === null || (spell.libraryRef !== null && entry?.type !== 'spell') || (spell.source !== null && !inBook) || spell.level === 0 || spell.alwaysPrepared) {
          return null;
        }
        // A hand-made spell is on every class's list, as derive counts it.
        if (entry?.type === 'spell' && preparing.filter((line) => line.list !== null && onSpellList(line.list, entry)).length < 2) {
          return null;
        }
        const automatic = { ...spell, prepared: true, countsFor: null };
        const { preparedFor, preparedClasses } = derive({ ...character, build, spells: withSpell(character.spells, automatic) }, library, context.items);
        const able = preparedClasses.get(spell.id) ?? [];
        const classes = preparing.filter((line) => able.includes(line.key));
        return classes.length < 2 ? null : countsForChoices(classes, preparedFor.get(spell.id) ?? '');
      },
      listSpells: sheet.listSpells,
      preparesFromList: sheet.spellcasting.some((line) => line.listUpTo !== null),
      multiclass,
      over: classesOver(sheet),
      overAfter: (change) => {
        const changed = applyChange(character, change, context);
        if (changed.build === null) {
          return [];
        }
        const after = derive({ ...changed, build: changed.build }, library, context.items);
        // A set asks about every class it leaves over; one spell only about the classes it raised.
        return change.field === 'prepareSet' ? classesOver(after) : preparedOver(sheet, after);
      },
      readyOutsideClass: (spell) => {
        const derived = spell.source === null ? undefined : fromOfSpell(spell);
        return derived !== undefined && derived.alwaysPrepared && !derived.alwaysPreparedByClass;
      },
      counts: sheet.spellcasting
        .filter((line) => line.prepared !== null || line.cantripsKnown !== null || line.spellsKnown !== null)
        .map((line) => spellcastingCountsText(line, t)),
      listNarrow: notWholeList.length === 0 ? null : mergedSpellLists(notWholeList),
      books: sheet.spellcasting.flatMap(({ key, name, list, book }) =>
        book === null || list === null
          ? []
          : [{ key, name, list, maxLevel: book.maxLevel, known: knownOf(key), held: sheet.spells.map((spell) => spell.slug) }],
      ),
      removeFromBook: (spell) => {
        const derived = spell.source === null ? undefined : fromOfSpell(spell);
        const key = derived?.book ?? null;
        return derived === undefined || key === null || !knownOf(key).includes(derived.slug)
          ? null
          : () => {
              editBuild((current) => withoutBookSpell(current, key, derived.slug));
            };
      },
      lapsed: sheet.lapsedRows,
      lapsedSource: (ref) => lapsedSpellOf(sheet.lapsedSpellGrants, ref)?.name ?? null,
      entryOf: (spell) => spellEntryOf(spell, library),
      castLineOf: (spell) => rowLineOf(spell, sheet, library).source,
      detailsOf: (spell) => rowLineOf(spell, sheet, library).details,
    },
    basics: {
      ruleRace: race === null ? null : (library.get(race.subrace ?? race.race)?.entry.name ?? null),
      label: race?.label ?? '',
      background: background === null ? null : (library.get(background)?.entry.name ?? storedNames.byId.get(background.entryId) ?? slugLabel(slugOfId(background.entryId), t)),
      size: shown.size === null ? null : t(`sizes.${shown.size.value}`),
    },
  };
}
