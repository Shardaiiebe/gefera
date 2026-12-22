import Link from 'next/link';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { GameIcon } from '@/components/icons/GameIcon';
import type { Draft } from '@/domain/draft';
import { initialOf } from '@/domain/initial';
import { creationHref } from '@/navigation/hrefs';
import { classIconOf } from './classIcon';
import styles from './CharacterRow.module.scss';

export function DraftRow({ draft }: { draft: Draft }) {
  const { t } = useTranslation();
  const tagId = useId();
  const icon = classIconOf(draft.build?.classes ?? []);

  return (
    <li className={styles.row}>
      <span className={styles.initial} aria-hidden="true">
        {icon === null ? initialOf(draft.name) || t('characters.unnamedInitial') : <GameIcon icon={icon} />}
      </span>
      <span className={styles.name}>
        <Link href={creationHref(draft.id)} className={styles.link} aria-describedby={tagId}>
          {draft.name === '' ? t('characters.unnamed') : draft.name}
        </Link>
      </span>
      <span id={tagId} className={styles.tag}>{t('characters.notFinished')}</span>
    </li>
  );
}
