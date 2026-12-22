import { useTranslation } from 'react-i18next';
import { ConfirmButton } from '@/components/ConfirmButton';
import { TrashIcon } from '@/components/icons/icons';
import styles from './ArchiveOrDeleteButton.module.scss';

interface ArchiveOrDeleteButtonProps {
  look: 'icon' | 'text';
  name: string;
  archived: boolean;
  hasCompanions: boolean;
  onArchive: () => Promise<void>;
  onRestore: () => Promise<void>;
  onDelete: () => Promise<void>;
}

export function ArchiveOrDeleteButton({
  look,
  name,
  archived,
  hasCompanions,
  onArchive,
  onRestore,
  onDelete,
}: ArchiveOrDeleteButtonProps) {
  const { t } = useTranslation();

  return (
    <ConfirmButton
      className={styles[look]}
      label={t(archived ? 'characters.restoreOrDeleteLabel' : 'characters.archiveOrDeleteLabel', { name })}
      title={t(archived ? 'characters.restoreOrDeleteTitle' : 'characters.archiveOrDeleteTitle', { name })}
      message={[
        t(archived ? 'characters.restoreMessage' : 'characters.archiveMessage', { name }),
        t('characters.deleteForGoodMessage', { name }),
        t('characters.deleteContents'),
        t('characters.deleteNotes', { name }),
        ...(hasCompanions ? [t('characters.deleteCompanions')] : []),
        t('gear.deleteForGood'),
      ]}
      actions={[
        { label: t('actions.delete'), kind: 'danger', run: onDelete, staysDisabled: true },
        {
          label: t(archived ? 'actions.restore' : 'actions.archive'),
          kind: 'main',
          run: archived ? onRestore : onArchive,
        },
      ]}
    >
      {look === 'icon' ? <TrashIcon /> : t('actions.delete')}
    </ConfirmButton>
  );
}
