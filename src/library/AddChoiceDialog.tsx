import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '@/components/ConfirmDialog';

export interface AddGroupChoice {
  label: string;
  onSelect: () => void;
}

interface AddChoiceDialogProps {
  title: string;
  groups?: readonly AddGroupChoice[];
  onOwn: () => void;
  onLibrary: () => void;
  onCancel: () => void;
}

export function AddChoiceDialog({ title, groups = [], onOwn, onLibrary, onCancel }: AddChoiceDialogProps) {
  const { t } = useTranslation();

  return (
    <ConfirmDialog
      title={title}
      message={t(groups.length === 0 ? 'library.chooseMessage' : 'library.chooseGroupMessage')}
      cancelLabel={t('actions.cancel')}
      actions={[
        ...groups.map((group) => ({ ...group, kind: 'secondary' as const })),
        { label: t('library.yourOwn'), kind: 'secondary', onSelect: onOwn },
        { label: t('library.pick'), kind: 'main', onSelect: onLibrary },
      ]}
      onCancel={onCancel}
    />
  );
}
