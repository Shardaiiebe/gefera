import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Section } from '@/characters/Section';
import { ValidatedField } from '@/characters/ValidatedField';
import { CHARACTER_LIMITS } from '@/domain/character';
import { parseNumberField } from '@/domain/characterInput';
import { startLevelOf } from '@/domain/draft';
import { slugOf } from '@/domain/library';
import { libraryRefOf } from '@/domain/pack';
import { entryTitle } from '@/library/libraryView';
import { DraftChoices } from './DraftChoices';
import { DraftEquipmentSection } from './DraftEquipmentSection';
import { DraftGranted } from './DraftGranted';
import { grantedBy, partChoices, withClass, withStartLevel, withSubclass } from './draftBuild';
import type { BuildPartProps } from './draftTypes';
import { PickButton } from './PickButton';
import styles from './DraftBuild.module.scss';

export function DraftClassSection(props: BuildPartProps) {
  const { t } = useTranslation();
  const subclassTitleId = useId();
  const { draft, build, sheet, rules, save, saveBuild } = props;
  const [buildClass] = build.classes;
  const found = buildClass === undefined ? undefined : rules.library.get(buildClass.class);
  const classEntry = found?.type === 'class' ? found : undefined;
  const subclass = buildClass === undefined || buildClass.subclass === null ? undefined : rules.library.get(buildClass.subclass);
  // A subclass gained after level 1 comes with its level-up after Finish.
  const subclassNow = classEntry !== undefined && classEntry.entry.progression.subclassLevel <= 1;

  return (
    <>
      <Section title={t('creationRules.class')}>
        <div className={styles.group}>
          <p className={styles.picked}>{classEntry?.entry.name ?? t('creationRules.noneYet')}</p>
          <PickButton
            campaignId={draft.campaignId}
            label={classEntry === undefined ? t('creationRules.pickClass') : t('creationRules.changeClass')}
            title={t('creationRules.pickClassTitle')}
            types={['class']}
            onPick={(entry) => {
              saveBuild(withClass(build, libraryRefOf(entry)));
            }}
          />
          {classEntry !== undefined && (
            <div className={styles.fields}>
              <ValidatedField
                numeric
                label={t('creationRules.startLevel')}
                savedText={String(startLevelOf(build))}
                parse={(text) => parseNumberField(text, CHARACTER_LIMITS.classLevel)}
                onValid={(value) => {
                  saveBuild(withStartLevel(build, value));
                  if (value > 1 && draft.hitPoints.max !== null) {
                    save({ field: 'hitPoints', part: 'max', value: null });
                  }
                }}
              />
              <p className={styles.muted}>{t('creationRules.startLevelHint')}</p>
            </div>
          )}
        </div>
        {classEntry !== undefined && subclassNow && (
          <div className={styles.group}>
            <h3 id={subclassTitleId} className={styles.subheading}>
              {classEntry.entry.subclassTitle}
            </h3>
            <p className={styles.picked}>{subclass === undefined ? t('creationRules.noneYet') : entryTitle(subclass)}</p>
            <PickButton
              campaignId={draft.campaignId}
              label={subclass === undefined ? t('creationRules.pickSubclass') : t('creationRules.changeSubclass')}
              title={t('creationRules.pickSubclassTitle', { title: classEntry.entry.subclassTitle })}
              types={['subclass']}
              describedBy={subclassTitleId}
              only={(entry) => entry.type === 'subclass' && entry.entry.class === slugOf(classEntry)}
              onPick={(entry) => {
                saveBuild(withSubclass(build, libraryRefOf(entry)));
              }}
            />
          </div>
        )}
        {classEntry !== undefined && <DraftGranted granted={grantedBy(sheet, [classEntry.id, ...(subclass === undefined ? [] : [subclass.id])])} />}
        <DraftChoices campaignId={draft.campaignId} choices={partChoices(sheet, build, 'class')} sheet={sheet} rules={rules} build={build} saveBuild={saveBuild} />
      </Section>
      {classEntry !== undefined && <DraftEquipmentSection {...props} classEntry={classEntry} />}
    </>
  );
}
