import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CollapsedGroup } from '@/components/CollapsedGroup';
import { ListSection } from '@/components/ListSection';
import type { Ally, AllyFields } from '@/domain/ally';
import type { AllyFormText } from '@/domain/allyInput';
import type { EntryType, LibraryEntry } from '@/domain/pack';
import { useReportError } from '@/errors/useReportError';
import { useBackToClose } from '@/hooks/useBackToClose';
import { LibraryPickerDialog } from '@/library/LibraryPickerDialog';
import { createAlly } from '@/platform/storage/allies';
import { AllyDialogButton, AllyFormDialog } from './AllyDialogButton';
import { allyFormFromCreature, hasFixedNumbers } from './allyFromCreature';
import { AllyRow } from './AllyRow';
import { splitSetAside } from './allyView';
import styles from './AllySection.module.scss';

export function AllySection({ campaignId, allies }: { campaignId: string; allies: readonly Ally[] }) {
  const { t } = useTranslation();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { active, setAside } = splitSetAside(allies);

  function focusHeading() {
    headingRef.current?.focus();
  }

  return (
    <ListSection
      heading={t('allies.heading')}
      headingRef={headingRef}
      intro={t('allies.intro')}
      create={
        <div className={styles.buttons}>
          <AddAllyButton campaignId={campaignId} />
          <AddFromLibraryButton campaignId={campaignId} />
        </div>
      }
      busy={false}
      status={active.length > 0 ? null : t(setAside.length > 0 ? 'allies.allSetAside' : 'allies.empty')}
      footer={
        setAside.length > 0 && (
          <CollapsedGroup label={t('allies.setAsideGroup', { amount: setAside.length })}>
            {setAside.map((ally) => (
              <AllyRow key={ally.id} ally={ally} onRemoved={focusHeading} />
            ))}
          </CollapsedGroup>
        )
      }
    >
      {active.map((ally) => (
        <AllyRow key={ally.id} ally={ally} onRemoved={focusHeading} />
      ))}
    </ListSection>
  );
}

function AddAllyButton({ campaignId }: { campaignId: string }) {
  const { t } = useTranslation();
  const buttonRef = useRef<HTMLButtonElement>(null);

  return (
    <AllyDialogButton
      buttonRef={buttonRef}
      className={styles.add}
      title={t('allies.add')}
      submitLabel={t('actions.add')}
      ally={null}
      save={(fields) => createAlly(campaignId, fields)}
    >
      {t('allies.add')}
    </AllyDialogButton>
  );
}

const CREATURES: readonly EntryType[] = ['creature'];

function fitsAnAlly(entry: LibraryEntry): boolean {
  return entry.type === 'creature' && hasFixedNumbers(entry.entry);
}

// Picker and form share one Back entry.
function AddFromLibraryButton({ campaignId }: { campaignId: string }) {
  const { t } = useTranslation();
  const report = useReportError();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [form, setForm] = useState<AllyFormText | null>(null);
  const [pending, setPending] = useState(false);
  const returnFocus = useRef(false);
  const failedText = useRef<AllyFormText | null>(null);
  const flow = useBackToClose(() => {
    returnFocus.current = true;
  });

  useEffect(() => {
    if (!returnFocus.current) {
      return;
    }
    returnFocus.current = false;
    buttonRef.current?.focus();
  });

  function cancel() {
    void flow.close();
    returnFocus.current = true;
  }

  async function save(fields: AllyFields, text: AllyFormText) {
    setPending(true);
    await flow.close();
    try {
      await createAlly(campaignId, fields);
    } catch (error) {
      failedText.current = text;
      report(error);
    }
    returnFocus.current = true;
    setPending(false);
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={styles.library}
        disabled={pending}
        onClick={() => {
          setForm(failedText.current);
          failedText.current = null;
          flow.open();
        }}
      >
        {t('allies.addFromLibrary')}
      </button>
      {flow.isOpen &&
        (form === null ? (
          <LibraryPickerDialog
            campaignId={campaignId}
            title={t('allies.addFromLibrary')}
            types={CREATURES}
            filters={null}
            only={fitsAnAlly}
            emptyText={t('allies.noneFitsPicker')}
            refusal={null}
            onPick={(entry) => {
              if (entry.type === 'creature') {
                setForm(allyFormFromCreature(entry.entry, t));
              }
            }}
            onCancel={cancel}
          />
        ) : (
          <AllyFormDialog
            title={t('allies.add')}
            submitLabel={t('actions.add')}
            initialText={form}
            onSubmit={(fields, text) => {
              void save(fields, text);
            }}
            onCancel={cancel}
          />
        ))}
    </>
  );
}
