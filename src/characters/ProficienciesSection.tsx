import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { RollButton } from '@/dice/RollButton';
import { PROFICIENCY_LISTS, type Character, type ProficiencyList } from '@/domain/character';
import type { Ability } from '@/rules/abilities';
import type { RemovedProficiency, SourcedEntry, SourcedTool } from '@/rules/derive';
import type { SourcedLists } from '@/rules/deriveProficiencies';
import { formatBonusIfKnown } from '@/rules/format';
import { toolBonus } from '@/rules/tools';
import { ProficienciesEditor, type ProficiencyGroup } from './ProficienciesEditor';
import { Section } from './Section';
import type { SaveChange } from './sheetTypes';
import styles from './ProficienciesSection.module.scss';

export interface ProficiencyRules {
  lists: SourcedLists;
  removed: RemovedProficiency[];
  sourceOf: (entry: { source: RemovedProficiency['source'] | null }) => string | null;
  lapsedSource: (group: ProficiencyGroup, name: string) => string | null;
  grantedWeapons: readonly string[];
  onRemove: (key: string) => void;
  onRestore: (key: string) => void;
}

interface ProficienciesSectionProps {
  character: Character;
  // The scores tool checks use outside Edit mode, a form's while one is held.
  abilityScores: Readonly<Record<Ability, number>>;
  proficiencyBonus: number;
  editing: boolean;
  rules: ProficiencyRules | null;
  save: SaveChange;
}

const GROUPS: readonly ProficiencyGroup[] = ['tools', ...PROFICIENCY_LISTS];

export function ProficienciesSection({ character, abilityScores, proficiencyBonus, editing, rules, save }: ProficienciesSectionProps) {
  const { t } = useTranslation();
  const tools: (SourcedTool | Character['proficiencies']['tools'][number])[] = rules?.lists.tools ?? character.proficiencies.tools;
  const entriesOf = (list: ProficiencyList): (SourcedEntry | string)[] => rules?.lists[list] ?? character.proficiencies[list];

  if (editing) {
    return (
      <Section title={t('sheet.proficiencies')}>
        <ProficienciesEditor
          campaignId={character.campaignId}
          proficiencies={
            rules === null
              ? character.proficiencies
              : {
                  tools: rules.lists.tools.filter((tool) => tool.source === null).map(({ name, proficiency, ability }) => ({ name, proficiency, ability })),
                  languages: extras(rules.lists.languages),
                  armor: extras(rules.lists.armor),
                  weapons: extras(rules.lists.weapons),
                }
          }
          abilityScores={character.abilityScores}
          proficiencyBonus={proficiencyBonus}
          {...(rules === null ? {} : { before: grantedRows(rules), grantedWeapons: rules.grantedWeapons, lapsedSource: rules.lapsedSource })}
          save={save}
        />
      </Section>
    );
  }

  return (
    <Section title={t('sheet.proficiencies')}>
      <div className={styles.groups}>
        <Group title={t('sheet.tools')} empty={tools.length === 0}>
          <ul className={styles.tools}>
            {tools.map((tool, index) => {
              const from = rules === null || !('source' in tool) ? null : rules.sourceOf(tool);
              return (
                // Duplicate entries are allowed and this list never reorders, so the position is the key.
                <li key={index} className={styles.tool}>
                  <span className={styles.name}>{tool.name}</span>
                  <span className={styles.level}>
                    {tool.ability === null
                      ? t(`sheet.toolLevel.${tool.proficiency}`)
                      : t('sheet.toolDetails', {
                          ability: t(`abilities.${tool.ability}`),
                          level: t(`sheet.toolLevel.${tool.proficiency}`),
                        })}
                  </span>
                  <span className={styles.bonus}>
                    <RollButton
                      text={formatBonusIfKnown(toolBonus(tool, abilityScores, proficiencyBonus))}
                      request={{
                        kind: 'tool',
                        tool: { name: tool.name, proficiency: tool.proficiency },
                        ability: tool.ability,
                        abilityScores,
                        proficiencyBonus,
                      }}
                    />
                  </span>
                  {from !== null && <span className={styles.from}>{t('automation.from', { source: from })}</span>}
                </li>
              );
            })}
          </ul>
        </Group>
        {PROFICIENCY_LISTS.map((list) => {
          const entries = entriesOf(list);
          return (
            <Group key={list} title={t(`sheet.proficiencyLists.${list}.title`)} empty={entries.length === 0}>
              <ul className={styles.entries}>
                {entries.map((entry, index) => {
                  const from = rules === null || typeof entry === 'string' ? null : rules.sourceOf(entry);
                  return (
                    <li key={index} className={styles.entry}>
                      {typeof entry === 'string' ? entry : entry.name}
                      {from !== null && <span className={styles.from}>{t('automation.from', { source: from })}</span>}
                    </li>
                  );
                })}
              </ul>
            </Group>
          );
        })}
      </div>
    </Section>
  );
}

function extras(entries: readonly SourcedEntry[]): string[] {
  return entries.filter((entry) => entry.source === null).map((entry) => entry.name);
}

function grantedRows(rules: ProficiencyRules): Record<ProficiencyGroup, ReactNode> {
  return Object.fromEntries(
    GROUPS.map((group) => [
      group,
      <GrantedRows
        key={group}
        granted={rules.lists[group].filter((entry) => entry.key !== null && entry.source !== null)}
        removed={rules.removed.filter((entry) => entry.list === group)}
        rules={rules}
      />,
    ]),
  ) as Record<ProficiencyGroup, ReactNode>;
}

function GrantedRows({
  granted,
  removed,
  rules,
}: {
  granted: readonly { name: string; key: string | null; source: RemovedProficiency['source'] | null }[];
  removed: readonly RemovedProficiency[];
  rules: ProficiencyRules;
}) {
  const { t } = useTranslation();

  if (granted.length === 0 && removed.length === 0) {
    return null;
  }
  return (
    <ul className={styles.granted}>
      {granted.map((entry) => (
        <li key={entry.key} className={styles.grant}>
          <span className={styles.name}>{entry.name}</span>
          <span className={styles.from}>{t('automation.from', { source: rules.sourceOf(entry) })}</span>
          <button
            type="button"
            className={styles.action}
            aria-label={t('automation.proficiencies.removeLabel', { name: entry.name })}
            onClick={() => {
              if (entry.key !== null) {
                rules.onRemove(entry.key);
              }
            }}
          >
            {t('sheet.remove')}
          </button>
        </li>
      ))}
      {removed.map((entry) => (
        <li key={entry.key} className={styles.grant}>
          <span className={styles.struck}>{entry.name}</span>
          <span className={styles.from}>
            {[t('automation.proficiencies.removed'), t('automation.from', { source: rules.sourceOf(entry) })].join(t('automation.separator'))}
          </span>
          <button
            type="button"
            className={styles.action}
            aria-label={t('automation.proficiencies.restoreLabel', { name: entry.name })}
            onClick={() => {
              rules.onRestore(entry.key);
            }}
          >
            {t('automation.proficiencies.restore')}
          </button>
        </li>
      ))}
    </ul>
  );
}

function Group({ title, empty, children }: { title: string; empty: boolean; children: ReactNode }) {
  const { t } = useTranslation();

  return (
    <div className={styles.group}>
      <h3 className={styles.heading}>{title}</h3>
      {empty ? <p className={styles.none}>{t('sheet.noneYet')}</p> : children}
    </div>
  );
}
