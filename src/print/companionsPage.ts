import type { TFunction } from 'i18next';
import { attacksNote, companionName, companionSubtitle, IN_OWN_CARDS, ruleLines, saveRolls, skillRolls } from '@/companions/companionView';
import type { CreatureUses } from '@/domain/creature';
import { actionGroups, attackLine, creatureFacts, otherSpeedTexts, usesText, type ActionGroup } from '@/library/creatureView';
import { creatureSummary } from '@/library/libraryView';
import { ABILITIES, abilityModifier } from '@/rules/abilities';
import type { CompanionSheet } from '@/rules/companionSheet';
import { plainNumber } from '@/rules/creatureNumbers';
import { formatBonus } from '@/rules/format';
import type { PrintedCompanion } from './printedCompanions';
import type { PrintInput } from './printInput';
import {
  column,
  entry,
  row,
  section,
  text,
  type PrintBlock,
  type PrintEntry,
  type PrintListItem,
  type PrintPage,
  type PrintSection,
  type PrintStat,
} from './sheetModel';

function notes({ companion, sheet, notGranted, stateName }: PrintedCompanion, t: TFunction): PrintBlock[] {
  const lines = [
    ...(companion.setAside ? [t('print.companions.dismissed')] : []),
    ...(notGranted ? [t('companions.notGranted')] : []),
    ...(stateName === null ? [] : [t('companions.endsWith', { state: stateName })]),
    ...(sheet.noCasting ? [t('companions.noCasting')] : []),
  ];
  return lines.length === 0 ? [] : [{ kind: 'text', blocks: lines.map((line) => ({ kind: 'paragraph', lead: null, text: line })) }];
}

// Three to a row, so a narrow column doesn't leave one alone on a row of its own.
function statRows(stats: readonly PrintStat[]): PrintBlock[] {
  return [stats.slice(0, 3), stats.slice(3)].filter((part) => part.length > 0).map((part) => ({ kind: 'stats', stats: part }));
}

function combat(sheet: CompanionSheet, t: TFunction): PrintBlock[] {
  const { creature, hitPointFloor } = sheet;
  const others = otherSpeedTexts(creature.speed, t);
  const entries: PrintEntry[] = [
    ...(hitPointFloor === null
      ? []
      : [entry(t('sheet.hitPointsMax'), t('companions.atLeast', { value: hitPointFloor.value, source: hitPointFloor.source.name }), t)]),
    ...(others.length === 0 ? [] : [entry(t('print.main.speeds'), others.join(t('automation.namesSeparator')), t)]),
  ];
  return [
    ...statRows([
      { label: t('sheet.armorClass'), value: String(plainNumber(creature.armorClass.value)), note: null },
      { label: t('sheet.initiative'), value: formatBonus(sheet.initiative), note: null },
      { label: t('sheet.speed'), value: String(creature.speed.walk), note: null },
      { label: t('sheet.hitPointsMax'), value: String(sheet.maxHitPoints), note: null },
      { label: t('sheet.hitPointsCurrent'), value: '', note: null },
      { label: t('sheet.hitPointsTemporary'), value: '', note: null },
    ]),
    ...(entries.length === 0 ? [] : [{ kind: 'entries' as const, entries }]),
  ];
}

function scores({ creature }: CompanionSheet, t: TFunction): PrintBlock[] {
  return statRows(
    ABILITIES.map((ability) => {
      const score = creature.scores[ability];
      return { label: t(`abilityShort.${ability}`), value: String(score), note: formatBonus(abilityModifier(score)) };
    }),
  );
}

function savesAndSkills(sheet: CompanionSheet, t: TFunction): PrintBlock[] {
  const skills = skillRolls(sheet);
  return [
    {
      kind: 'table',
      columns: [column(t('print.columns.save')), column(t('print.columns.bonus'), 'end')],
      rows: saveRolls(sheet).map(({ ability, roll }) => row([text(t(`abilities.${ability}`)), text(formatBonus(roll.bonus))])),
    },
    ...(skills.length === 0
      ? []
      : [
          {
            kind: 'table' as const,
            columns: [column(t('print.columns.skill')), column(t('print.columns.bonus'), 'end')],
            rows: skills.map(({ skill, roll }) => row([text(t(`skills.${skill}`)), text(formatBonus(roll.bonus))])),
          },
        ]),
  ];
}

function named(name: string, uses: CreatureUses | null, t: TFunction): string {
  return uses === null ? name : t('library.creature.withUses', { name, uses: usesText(uses, t) });
}

function actionItems(group: ActionGroup, sheet: CompanionSheet, t: TFunction): PrintListItem[] {
  const note = attacksNote(group, sheet, t);
  const attacks = note === null || note.attacks ? group.attacks : [];
  return [
    ...(note === null ? [] : [{ text: note.text, detail: null }]),
    ...attacks.map((attack) => ({
      text: named(attack.name, attack.uses, t),
      detail: [attackLine(attack, t), ...(attack.text === null ? [] : [attack.text])].join(t('automation.separator')),
    })),
    ...group.actions.map((action) => ({ text: named(action.name, action.uses, t), detail: action.text === '' ? null : action.text })),
  ];
}

function details(printed: PrintedCompanion, t: TFunction): PrintBlock[] {
  const { companion, sheet } = printed;
  const facts = creatureFacts(sheet.creature, t, IN_OWN_CARDS).map((fact) => entry(fact.label, fact.value, t));
  const rules = ruleLines(sheet, companion.creature.creatureType, t);
  const { traits } = sheet.creature;
  return [
    ...(facts.length === 0 ? [] : [{ kind: 'entries' as const, entries: facts }]),
    ...(rules.length === 0 ? [] : [{ kind: 'list' as const, title: t('companions.rulesTitle'), items: rules.map((line) => ({ text: line, detail: null })) }]),
    ...(traits.length === 0
      ? []
      : [
          {
            kind: 'list' as const,
            title: t('library.creature.traits'),
            items: traits.map((trait) => ({ text: trait.name, detail: trait.text === '' ? null : trait.text })),
          },
        ]),
    ...actionGroups(sheet.creature, t).map((group): PrintBlock => ({ kind: 'list', title: group.heading, items: actionItems(group, sheet, t) })),
  ];
}

function companionSection(printed: PrintedCompanion, owner: string, t: TFunction): PrintSection {
  const { companion, sheet } = printed;
  const subtitle = [companionSubtitle(companion, owner, t), creatureSummary({ ...sheet.creature, creatureType: sheet.creatureType }, t)].join(
    t('companions.separator'),
  );
  return section(
    `companion:${companion.id}`,
    companionName(companion),
    [...notes(printed, t), ...combat(sheet, t), ...scores(sheet, t), ...savesAndSkills(sheet, t), ...details(printed, t)],
    subtitle,
  );
}

// Every stored companion in the list's order, dismissed and state ones too, with the numbers its own page shows.
export function companionsPage({ character, companions, t }: PrintInput): PrintPage | null {
  if (companions.length === 0) {
    return null;
  }
  return { id: 'companions', title: t('print.pages.companions'), sections: companions.map((printed) => companionSection(printed, character.name, t)) };
}
