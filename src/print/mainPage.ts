import type { TFunction } from 'i18next';
import { actionGroups, printActionGroups, type ActionRow } from '@/actions/actionsView';
import { senseLabel, slugLabel, shownFeatures, sourceName, speedLabel } from '@/characters/automationText';
import { recoverySummary } from '@/characters/playText';
import { conditionedRolls } from '@/characters/advantageText';
import { stateBenefitsText, stateOptionTexts } from '@/characters/stateText';
import { PROFICIENCY_LISTS, type Character } from '@/domain/character';
import type { AdvantageKind } from '@/domain/effects';
import { slugOfId } from '@/domain/library';
import { HIT_DICE, PLAY_LIMITS } from '@/domain/play';
import { xpStatus } from '@/levelup/levelling';
import { xpText } from '@/levelup/levelUpText';
import { upperFirst } from '@/library/libraryView';
import { ABILITIES, abilityModifier, initiativeBonus, savingThrowBonus, type Ability } from '@/rules/abilities';
import type { DerivedFeature, Sheet } from '@/rules/derive';
import { formatBonus } from '@/rules/format';
import { proficiencyBonus, totalLevel } from '@/rules/level';
import { passivePerception, SKILL_ABILITY, SKILL_IDS, skillBonus, type SkillId, type SkillProficiency } from '@/rules/skills';
import { toolBonus } from '@/rules/tools';
import type { PrintInput } from './printInput';
import {
  ABILITIES_SECTION,
  boxRow,
  column,
  entry,
  IDENTITY_SECTION,
  mark,
  row,
  section,
  text,
  type PrintBlock,
  type PrintBoxRow,
  type PrintEntry,
  type PrintField,
  type PrintMark,
  type PrintPage,
  type PrintSection,
} from './sheetModel';

const PROFICIENCY_MARKS: Readonly<Record<SkillProficiency, PrintMark>> = { none: 'empty', proficient: 'filled', expertise: 'double' };

function classLineOf(character: Pick<Character, 'classes'>, sheet: Sheet | null, t: TFunction): string {
  if (sheet !== null) {
    return sheet.classLine;
  }
  return character.classes
    .map(({ name, level }) => (name === '' ? t('sheet.levelOnly', { level }) : t('sheet.classLevel', { name, level })))
    .join(t('print.classSeparator'));
}

function proficiencyOf({ character, sheet }: Pick<PrintInput, 'character' | 'sheet'>): number {
  return sheet?.proficiencyBonus ?? proficiencyBonus(totalLevel(character.classes));
}

function saveBonusOf({ character, sheet }: Pick<PrintInput, 'character' | 'sheet'>, ability: Ability): number {
  return (
    sheet?.saves[ability].bonus ??
    savingThrowBonus(character.abilityScores[ability], character.saveProficiencies[ability], proficiencyOf({ character, sheet }))
  );
}

function skillBonusOf({ character, sheet }: Pick<PrintInput, 'character' | 'sheet'>, skill: SkillId): number {
  return (
    sheet?.skills[skill].bonus ??
    skillBonus(character.abilityScores[SKILL_ABILITY[skill]], character.skills[skill], proficiencyOf({ character, sheet }))
  );
}

function backgroundOf(input: PrintInput): string {
  const { character, library } = input;
  const background = character.build?.background ?? null;
  if (background === null) {
    return '';
  }
  return library?.get(background)?.entry.name ?? slugLabel(slugOfId(background.entryId), input.t);
}

function identity(input: PrintInput): PrintSection {
  const { character, sheet, levelling, t } = input;
  const level = sheet?.level ?? totalLevel(character.classes);
  const size = sheet?.size ?? null;
  const fields: PrintField[] = [
    { label: t('sheet.name'), value: character.name },
    { label: t('print.main.class'), value: classLineOf(character, sheet, t) },
    { label: t('sheet.race'), value: character.race },
    { label: t('automation.basics.background'), value: backgroundOf(input) },
    ...(size === null ? [] : [{ label: t('automation.basics.size'), value: t(`sizes.${size.value}`) }]),
    ...(levelling === 'xp' ? [{ label: t('print.main.experience'), value: xpText(xpStatus(character.xp, level), t) }] : []),
  ];
  return section(IDENTITY_SECTION, null, [{ kind: 'fields', fields }]);
}

function abilities({ character, t }: PrintInput): PrintSection {
  return section(ABILITIES_SECTION, t('sheet.abilities'), [
    {
      kind: 'stats',
      stats: ABILITIES.map((ability) => {
        const score = character.abilityScores[ability];
        return { label: t(`abilities.${ability}`), value: String(score), note: formatBonus(abilityModifier(score)) };
      }),
    },
  ]);
}

function saves(input: PrintInput): PrintSection {
  const { character, t } = input;
  return section('saves', t('print.main.saves'), [
    {
      kind: 'table',
      columns: [column(''), column(t('print.columns.save')), column(t('print.columns.bonus'), 'end')],
      rows: ABILITIES.map((ability) =>
        row([
          mark(character.saveProficiencies[ability] ? 'filled' : 'empty'),
          text(t(`abilities.${ability}`)),
          text(formatBonus(saveBonusOf(input, ability))),
        ]),
      ),
    },
  ]);
}

function skills(input: PrintInput): PrintSection {
  const { character, t } = input;
  return section('skills', t('sheet.skills'), [
    {
      kind: 'table',
      columns: [column(''), column(t('print.columns.skill')), column(t('print.columns.ability')), column(t('print.columns.bonus'), 'end')],
      rows: SKILL_IDS.map((skill) =>
        row([
          mark(PROFICIENCY_MARKS[character.skills[skill]]),
          text(t(`skills.${skill}`)),
          text(t(`abilityShort.${SKILL_ABILITY[skill]}`)),
          text(formatBonus(skillBonusOf(input, skill))),
        ]),
      ),
    },
  ]);
}

function combat(input: PrintInput): PrintSection {
  const { character, sheet, t } = input;
  const separator = t('automation.namesSeparator');
  const speeds = (sheet?.speeds ?? []).map((speed) => speedLabel(speed, t));
  const senses = (sheet?.senses ?? []).map((sense) => senseLabel(sense, t));
  const resistances = (sheet?.resistances ?? []).map(({ damage }) => upperFirst(damage));
  const immunities = (sheet?.immunities ?? []).map(({ to }) => upperFirst(to));
  const marked = (kind: AdvantageKind) => conditionedRolls(sheet?.advantages ?? [], kind, t).map(upperFirst);
  const advantage = marked('advantage');
  const disadvantage = marked('disadvantage');
  const blocks: PrintBlock[] = [
    {
      kind: 'stats',
      stats: [
        { label: t('sheet.proficiencyBonus'), value: formatBonus(proficiencyOf(input)), note: null },
        { label: t('sheet.armorClass'), value: String(character.armorClass), note: null },
        { label: t('sheet.initiative'), value: formatBonus(sheet?.initiative.value ?? initiativeBonus(character.abilityScores.dex)), note: null },
        { label: t('sheet.speed'), value: String(character.speed), note: null },
        {
          label: t('sheet.passivePerception'),
          value: String(sheet?.passivePerception.value ?? passivePerception(skillBonusOf(input, 'perception'))),
          note: null,
        },
        { label: t('sheet.hitPointsMax'), value: String(character.hitPoints.max), note: null },
        { label: t('sheet.hitPointsCurrent'), value: '', note: null },
        { label: t('sheet.hitPointsTemporary'), value: '', note: null },
      ],
    },
  ];
  const entries: PrintEntry[] = [
    ...(speeds.length === 0 ? [] : [entry(t('print.main.speeds'), speeds.join(separator), t)]),
    ...(senses.length === 0 ? [] : [entry(t('print.main.senses'), senses.join(separator), t)]),
    ...(resistances.length === 0 ? [] : [entry(t('print.main.resistances'), resistances.join(separator), t)]),
    ...(immunities.length === 0 ? [] : [entry(t('print.main.immunities'), immunities.join(separator), t)]),
    // A marker for the player and the dice, never in a total.
    ...(advantage.length === 0 ? [] : [entry(t('print.main.advantage'), advantage.join(t('automation.separator')), t)]),
    ...(disadvantage.length === 0 ? [] : [entry(t('print.main.disadvantage'), disadvantage.join(t('automation.separator')), t)]),
    // A state's benefits print as text, never in the totals (the sheet is derived with every state off).
    ...(sheet?.states ?? []).flatMap((state) => {
      const texts = [state.lasts, stateBenefitsText(state, t)].filter((text) => text !== null);
      const options = stateOptionTexts(state, t).map((option) => entry(option.name, option.text, t, 1));
      return texts.length === 0 && options.length === 0 ? [] : [entry(state.name, texts.join(t('automation.separator')), t), ...options];
    }),
  ];
  return section('combat', t('sheet.combat'), entries.length === 0 ? blocks : [...blocks, { kind: 'entries', entries }]);
}

function hitDice({ character, t }: PrintInput): PrintSection | null {
  const rows = HIT_DICE.filter((die) => character.hitDice[die].max > 0).map((die) =>
    boxRow(t('print.main.hitDice', { amount: character.hitDice[die].max, die }), character.hitDice[die].max),
  );
  return rows.length === 0 ? null : section('hitDice', t('hitDice.title'), [{ kind: 'boxes', rows }]);
}

function deathSaves({ t }: PrintInput): PrintSection {
  const count = PLAY_LIMITS.deathSaves.max;
  return section('deathSaves', t('deathSaves.title'), [
    {
      kind: 'boxGroups',
      groups: [
        { label: t('deathSaves.successes'), count },
        { label: t('deathSaves.failures'), count },
      ],
      separator: t('automation.separator'),
    },
  ]);
}

function actionDetail({ details, costs, unlimited }: ActionRow, t: TFunction): string | null {
  const parts = [
    ...details,
    ...costs.map(({ resource, amount }) => t('print.main.uses', { count: amount, name: resource.name })),
    ...(unlimited ? [t('automation.unlimited')] : []),
  ];
  return parts.length === 0 ? null : parts.join(t('automation.separator'));
}

function actions({ character, t }: PrintInput, sheet: Sheet): PrintSection | null {
  const blocks: PrintBlock[] = printActionGroups(actionGroups(sheet, character.resources, t))
    .filter((group) => group.rows.length > 0)
    .map((group) => ({
      kind: 'list',
      title: t(`actionsTab.groups.${group.kind}`),
      items: group.rows.map((actionRow) => ({ text: actionRow.name, detail: actionDetail(actionRow, t) })),
    }));
  return blocks.length === 0 ? null : section('actions', t('actionsTab.title'), blocks);
}

function resources({ character, sheet, t }: PrintInput): PrintSection | null {
  const rows: PrintBoxRow[] = [
    ...character.resources.map((resource) => boxRow(resource.name, resource.max, recoverySummary(resource, t), resource.pool)),
    ...(sheet?.unlimitedResources ?? []).map((resource) => boxRow(resource.name, 0, t('automation.unlimited'))),
  ];
  return rows.length === 0 ? null : section('resources', t('resources.title'), [{ kind: 'boxes', rows }]);
}

function proficiencies(input: PrintInput): PrintSection {
  const { character, sheet, t } = input;
  const separator = t('automation.namesSeparator');
  const tools = (sheet?.proficiencies.tools ?? character.proficiencies.tools).map((tool) => {
    const bonus = toolBonus(tool, character.abilityScores, proficiencyOf(input));
    return bonus === null ? tool.name : t('automation.parts.bonus', { name: tool.name, bonus: formatBonus(bonus) });
  });
  const entries = (list: (typeof PROFICIENCY_LISTS)[number]) =>
    sheet === null ? character.proficiencies[list] : sheet.proficiencies[list].map((entry) => entry.name);
  return section('proficiencies', t('sheet.proficiencies'), [
    {
      kind: 'fields',
      fields: [
        { label: t('sheet.tools'), value: tools.join(separator) },
        ...PROFICIENCY_LISTS.map((list) => ({ label: t(`sheet.proficiencyLists.${list}.title`), value: entries(list).join(separator) })),
      ],
    },
  ]);
}

// A card that only holds choices says nothing on its own: its picks print where they apply.
function onlyChoices({ text: rules, notes, level, choices }: DerivedFeature): boolean {
  return choices.length > 0 && rules.length === 0 && notes.length === 0 && level === null;
}

function features({ t }: PrintInput, sheet: Sheet): PrintSection | null {
  const items = shownFeatures(sheet.features)
    .filter((feature) => !onlyChoices(feature))
    .map((feature) => ({ text: feature.name, detail: sourceName(feature.source, t) }));
  return items.length === 0 ? null : section('features', t('automation.features.title'), [{ kind: 'list', title: null, items }]);
}

export function mainPage(input: PrintInput): PrintPage {
  const { sheet, t } = input;
  const sections = [
    identity(input),
    abilities(input),
    saves(input),
    skills(input),
    combat(input),
    hitDice(input),
    deathSaves(input),
    sheet === null ? null : actions(input, sheet),
    resources(input),
    proficiencies(input),
    sheet === null ? null : features(input, sheet),
  ];
  return { id: 'main', title: t('print.pages.main'), sections: sections.filter((candidate) => candidate !== null) };
}
