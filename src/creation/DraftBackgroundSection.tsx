import { useTranslation } from 'react-i18next';
import { Section } from '@/characters/Section';
import { libraryRefOf } from '@/domain/pack';
import { backgroundGearText } from './creationText';
import { DraftChoices } from './DraftChoices';
import { DraftGranted } from './DraftGranted';
import { grantedBy, partChoices, withBackground } from './draftBuild';
import type { BuildPartProps } from './draftTypes';
import { PickButton } from './PickButton';
import styles from './DraftBuild.module.scss';

export function DraftBackgroundSection({ draft, build, sheet, rules, saveBuild }: BuildPartProps) {
  const { t } = useTranslation();
  const found = build.background === null ? undefined : rules.library.get(build.background);
  const background = found?.type === 'background' ? found : undefined;
  const gear = background === undefined ? '' : backgroundGearText(background.entry, t);

  return (
    <Section title={t('creation.parts.background')}>
      <div className={styles.group}>
        <p className={styles.picked}>{background?.entry.name ?? t('creationRules.noneYet')}</p>
        <PickButton
          campaignId={draft.campaignId}
          label={background === undefined ? t('creationRules.pickBackground') : t('creationRules.changeBackground')}
          title={t('creationRules.pickBackgroundTitle')}
          types={['background']}
          onPick={(entry) => {
            saveBuild(withBackground(build, libraryRefOf(entry)));
          }}
        />
        {background !== undefined && <DraftGranted granted={grantedBy(sheet, [background.id])} />}
        {gear !== '' &&
          (build.startingGold === null ? (
            <p className={styles.muted}>{t('creationRules.backgroundGear', { list: gear })}</p>
          ) : (
            <p className={styles.muted}>{t('creationRules.backgroundGearGold')}</p>
          ))}
      </div>
      <DraftChoices campaignId={draft.campaignId} choices={partChoices(sheet, build, 'background')} sheet={sheet} rules={rules} build={build} saveBuild={saveBuild} />
    </Section>
  );
}
