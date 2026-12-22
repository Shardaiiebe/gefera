import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Section } from '@/characters/Section';
import { ValidatedField } from '@/characters/ValidatedField';
import { CHARACTER_LIMITS } from '@/domain/character';
import { parseOptionalNameField, parseTextField } from '@/domain/characterInput';
import { libraryRefOf } from '@/domain/pack';
import { DraftChoices } from './DraftChoices';
import { DraftGranted } from './DraftGranted';
import { grantedBy, partChoices, racialIds, subracePicks, withRace, withRaceLabel, withSubrace } from './draftBuild';
import type { BuildPartProps } from './draftTypes';
import { PickButton } from './PickButton';
import styles from './DraftBuild.module.scss';

export function DraftRaceSection({ draft, build, sheet, rules, save, saveBuild }: BuildPartProps) {
  const { t } = useTranslation();
  const subraceName = useId();
  const race = build.race === null ? undefined : rules.library.get(build.race.race);

  return (
    <>
      <Section title={t('sheet.basics')}>
        <div className={styles.fields}>
          <ValidatedField
            label={t('sheet.name')}
            savedText={draft.name}
            parse={parseOptionalNameField}
            onValid={(value) => {
              save({ field: 'name', value });
            }}
          />
        </div>
      </Section>
      <Section title={t('sheet.race')}>
        <div className={styles.group}>
          <p className={styles.picked}>{race?.entry.name ?? t('creationRules.noneYet')}</p>
          <PickButton
            campaignId={draft.campaignId}
            label={race === undefined ? t('creationRules.pickRace') : t('creationRules.changeRace')}
            title={t('creationRules.pickRaceTitle')}
            types={['race']}
            onPick={(entry) => {
              saveBuild(withRace(build, libraryRefOf(entry)));
            }}
          />
          {subracePicks(build, rules).map(({ parent, options, picked, none }, index) => (
            <fieldset key={parent.id} className={styles.group}>
              <legend className={styles.legend}>
                {parent.type === 'race' ? t('creationRules.subrace') : t('creationRules.subraceOf', { name: parent.entry.name })}
              </legend>
              <div className={styles.checks}>
                <label className={styles.check}>
                  <input
                    type="radio"
                    name={`${subraceName}-${String(index)}`}
                    checked={picked === null}
                    onChange={() => {
                      saveBuild(withSubrace(build, none));
                    }}
                  />
                  {t('creationRules.noSubrace')}
                </label>
                {options.map((subrace) => (
                  <label key={subrace.id} className={styles.check}>
                    <input
                      type="radio"
                      name={`${subraceName}-${String(index)}`}
                      checked={picked !== 'notFound' && picked?.id === subrace.id}
                      onChange={() => {
                        saveBuild(withSubrace(build, libraryRefOf(subrace)));
                      }}
                    />
                    {subrace.entry.name}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          {build.race !== null && (
            <div className={styles.fields}>
              <ValidatedField
                label={t('creationRules.raceLabel')}
                savedText={build.race.label ?? ''}
                parse={(text) => parseTextField(text, CHARACTER_LIMITS.raceMaxLength)}
                onValid={(value) => {
                  saveBuild(withRaceLabel(build, value));
                }}
              />
              <p className={styles.muted}>{t('creationRules.raceLabelHint')}</p>
            </div>
          )}
          <DraftGranted granted={grantedBy(sheet, racialIds(build, rules.library))} />
        </div>
        <DraftChoices campaignId={draft.campaignId} choices={partChoices(sheet, build, 'basics')} sheet={sheet} rules={rules} build={build} saveBuild={saveBuild} />
      </Section>
    </>
  );
}
