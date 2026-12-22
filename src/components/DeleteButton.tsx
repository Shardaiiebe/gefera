import { useTranslation } from 'react-i18next';
import { ConfirmButton } from './ConfirmButton';
import styles from './DeleteButton.module.scss';

interface DeleteButtonProps {
  title: string;
  message?: string;
  disabled?: boolean;
  onDelete: () => Promise<void>;
}

export function DeleteButton({ title, message, disabled = false, onDelete }: DeleteButtonProps) {
  const { t } = useTranslation();

  return (
    <ConfirmButton
      className={styles.button}
      disabled={disabled}
      title={title}
      {...(message === undefined ? {} : { message })}
      actions={[{ label: t('actions.delete'), kind: 'danger', run: onDelete, staysDisabled: true }]}
    >
      {t('actions.delete')}
    </ConfirmButton>
  );
}
