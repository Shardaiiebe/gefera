import { useTranslation } from 'react-i18next';
import { useDialogButton } from '@/hooks/useDialogButton';
import { RollDialog } from './RollDialog';
import { rollButtonName } from './sheetRollText';
import { useSheetRolls, type SheetRoll, type SheetRolls } from './sheetRolls';
import styles from './RollButton.module.scss';

// A number of the sheet: a button that opens the Roll dialog on a locked sheet, plain text everywhere else.
export function RollButton({ text, request }: { text: string; request: SheetRoll | null }) {
  const rolls = useSheetRolls();
  if (rolls === null || request === null) {
    return text;
  }
  return <RollDialogButton text={text} request={request} rolls={rolls} />;
}

function RollDialogButton({ text, request, rolls }: { text: string; request: SheetRoll; rolls: SheetRolls }) {
  const { t } = useTranslation();
  const { buttonRef, open, close, portal } = useDialogButton();

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={styles.roll}
        aria-haspopup="dialog"
        aria-label={rollButtonName(request, text, t)}
        onClick={() => {
          open();
        }}
      >
        {text}
      </button>
      {portal(
        <RollDialog
          request={request}
          advantages={rolls.advantages}
          onInitiative={rolls.onInitiative}
          by={rolls.by}
          onClose={() => {
            void close();
          }}
        />,
      )}
    </>
  );
}
