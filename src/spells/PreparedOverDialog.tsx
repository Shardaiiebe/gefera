import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '@/components/ConfirmDialog';

interface PreparedOverDialogProps {
  name: string;
  lines: readonly string[];
  onCancel: () => void;
  onConfirm: () => void;
}

export function PreparedOverDialog({ name, lines, onCancel, onConfirm }: PreparedOverDialogProps) {
  const { t } = useTranslation();

  return (
    <ConfirmDialog
      title={t('spells.over.title', { name })}
      message={lines}
      cancelLabel={t('actions.cancel')}
      actions={[{ label: t('spells.over.confirm'), kind: 'main', onSelect: onConfirm }]}
      onCancel={onCancel}
    />
  );
}
