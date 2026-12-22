import { useTranslation } from 'react-i18next';
import { ProficienciesEditor } from '@/characters/ProficienciesEditor';
import { Section } from '@/characters/Section';
import { ABILITIES } from '@/rules/abilities';
import type { SourcedEntry } from '@/rules/derive';
import { grantedKeys } from '@/rules/deriveProficiencies';
import { SKILL_IDS } from '@/rules/skills';
import { draftSheet, skillChoiceFor, withChoicePick, withRemoved } from './draftBuild';
import type { BuildPartProps } from './draftTypes';
import styles from './DraftBuild.module.scss';

const GROUPS = ['tools', 'languages', 'armor', 'weapons'] as const;

// Saves come from the class; skills the rules give are fixed here, except the class and background skill picks, and a
// ticked skill fills an open class or background pick before it becomes a hand mark. Granted tools, languages, armour
// and weapons can be removed; the player's own entries use the sheet's editor.
export function DraftBuildProficienciesSection({ draft, build, sheet, rules, save, saveBuild }: BuildPartProps) {
  const { t } = useTranslation();
  const granted = draftSheet(draft, { ...build, removed: [] }, rules.library).proficiencies;
  const saves = ABILITIES.filter((ability) => sheet.saves[ability].proficient);

  return (
    <>
      <Section title={t('creation.saves')}>
        <div className={styles.group}>
          {saves.length === 0 ? (
            <p className={styles.muted}>{t('creationRules.noneYet')}</p>
          ) : (
            <ul className={styles.rows}>
              {saves.map((ability) => {
                const { source } = sheet.saves[ability];
                return (
                  <li key={ability} className={styles.row}>
                    <span className={styles.rowText}>
                      {t(`abilities.${ability}`)}
                      {source !== null && <span className={styles.muted}>{t('creationRules.from', { name: source.name })}</span>}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </Section>
      <Section title={t('sheet.skills')}>
        <fieldset className={styles.group}>
          <legend className={styles.legend}>{t('creationRules.skillsLegend')}</legend>
          <div className={styles.checks}>
            {SKILL_IDS.map((skill) => {
              const { level, source, edited } = sheet.skills[skill];
              const fromRules = source !== null && level !== 'none' && !edited;
              const picked = fromRules && skillChoiceFor(sheet, build, rules.library, skill, false) !== undefined;
              return (
                <label key={skill} className={styles.check}>
                  <input
                    type="checkbox"
                    checked={level !== 'none'}
                    disabled={fromRules && !picked}
                    onChange={(event) => {
                      const on = event.target.checked;
                      const choice = skillChoiceFor(sheet, build, rules.library, skill, on);
                      if (choice !== undefined) {
                        saveBuild(withChoicePick(build, choice, rules.library, skill, on));
                      }
                      if (choice === undefined || (!on && draft.skills[skill] !== 'none')) {
                        save({ field: 'skill', skill, value: on ? 'proficient' : 'none' });
                      }
                    }}
                  />
                  {fromRules ? t('creationRules.skillFrom', { skill: t(`skills.${skill}`), name: source.name }) : t(`skills.${skill}`)}
                </label>
              );
            })}
          </div>
        </fieldset>
      </Section>
      <Section title={t('creationRules.grantedTitle')}>
        {GROUPS.map((group) => {
          const entries = granted[group].flatMap(({ name, key, source }: SourcedEntry) => (key === null ? [] : [{ name, key, source }]));
          return entries.length === 0 ? null : (
            <div key={group} className={styles.group}>
              <h3 className={styles.subheading}>{t(`creationRules.groups.${group}`)}</h3>
              <ul className={styles.rows}>
                {entries.map((entry) => {
                  const removed = build.removed.includes(entry.key);
                  return (
                    <li key={entry.key} className={styles.row}>
                      <span className={styles.rowText}>
                        {entry.name}
                        {entry.source !== null && <span className={styles.muted}>{t('creationRules.from', { name: entry.source.name })}</span>}
                      </span>
                      {removed && <span className={styles.tag}>{t('creationRules.removed')}</span>}
                      <button
                        type="button"
                        className={styles.button}
                        aria-label={t(removed ? 'creationRules.restoreNamed' : 'creationRules.removeNamed', { name: entry.name })}
                        onClick={() => {
                          saveBuild(withRemoved(build, entry.key, !removed));
                        }}
                      >
                        {removed ? t('actions.restore') : t('creationRules.remove')}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </Section>
      <Section title={t('creationRules.ownTitle')}>
        <ProficienciesEditor
          campaignId={draft.campaignId}
          proficiencies={draft.proficiencies}
          abilityScores={sheet.abilityScores}
          proficiencyBonus={sheet.proficiencyBonus}
          grantedWeapons={grantedKeys(sheet.proficiencies.weapons)}
          save={save}
        />
      </Section>
    </>
  );
}
