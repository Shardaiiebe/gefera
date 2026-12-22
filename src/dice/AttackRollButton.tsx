import { useTranslation } from 'react-i18next';
import { useDialogButton } from '@/hooks/useDialogButton';
import type { AttackRollRequest } from '@/rules/attackRolls';
import { AttackRollDialog } from './AttackRollDialog';
import { useSheetRolls } from './sheetRolls';

// Roll on an attack line where rolls are on: opens the attack's Roll dialog, and focus comes back here.
export function AttackRollButton({ request, className }: { request: AttackRollRequest; className: string | undefined }) {
  const { t } = useTranslation();
  const rolls = useSheetRolls();
  const { buttonRef, open, close, portal } = useDialogButton();

  if (rolls === null) {
    return null;
  }
  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={className}
        aria-haspopup="dialog"
        aria-label={t('rolls.attack.name', { name: request.name })}
        onClick={() => {
          open();
        }}
      >
        {t('rolls.attack.button')}
      </button>
      {portal(
        <AttackRollDialog
          request={request}
          advantages={rolls.advantages}
          by={rolls.by}
          onClose={() => {
            void close();
          }}
        />,
      )}
    </>
  );
}
