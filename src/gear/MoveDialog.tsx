import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useOtherChange } from '@/characters/otherChange';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { FormDialog } from '@/components/FormDialog';
import { parseNumberField, type FieldIssue } from '@/domain/characterInput';
import { sameHolder, type Holder, type Item } from '@/domain/inventory';
import { useReportError } from '@/errors/useReportError';
import { moveItem } from '@/platform/storage/items';
import { DestinationField } from './DestinationField';
import { DialogField } from './DialogField';
import { useGearRules } from './gearLibrary';
import type { MoveDestination } from './moveDestinations';
import { destinationText } from './moveText';

interface MoveDialogProps {
  item: Item;
  destinations: readonly MoveDestination[];
  onCancel: () => void;
  onMoved: (to: Holder, count: number) => Promise<void>;
}

export function MoveDialog({ item, destinations, onCancel, onMoved }: MoveDialogProps) {
  const { t } = useTranslation();
  const report = useReportError();
  const otherChange = useOtherChange();
  const { library } = useGearRules();
  const [chosen, setChosen] = useState<Holder | null>(null);
  const [count, setCount] = useState(String(item.quantity));
  const [issue, setIssue] = useState<FieldIssue | undefined>(undefined);
  const [refusal, setRefusal] = useState<string | null>(null);
  const pending = useRef(false);
  const countRef = useRef<HTMLInputElement>(null);
  const title = t('gear.moveTitle', { name: item.name });
  const selected =
    destinations.find((destination) => chosen !== null && sameHolder(destination.holder, chosen)) ?? destinations[0];

  if (selected === undefined) {
    return (
      <ConfirmDialog
        title={title}
        message={t('gear.nowhere')}
        cancelLabel={t('actions.cancel')}
        actions={[]}
        onCancel={onCancel}
      />
    );
  }
  const to = selected.holder;

  async function move() {
    if (pending.current) {
      return;
    }
    const parsed =
      item.quantity > 1 ? parseNumberField(count, { min: 1, max: item.quantity }) : { ok: true as const, value: 1 };
    if (!parsed.ok) {
      setIssue(parsed.issue);
      countRef.current?.focus();
      return;
    }
    pending.current = true;
    setRefusal(null);
    let result: Awaited<ReturnType<typeof moveItem>>;
    try {
      result = await moveItem(item.id, to, parsed.value, library);
    } catch (error) {
      report(error);
      pending.current = false;
      return;
    }
    if (!result.ok) {
      setRefusal(t(`gear.refusals.${result.reason}`));
      pending.current = false;
      return;
    }
    otherChange();
    await onMoved(to, parsed.value);
  }

  return (
    <FormDialog
      title={title}
      cancelLabel={t('actions.cancel')}
      submitLabel={t('gear.move')}
      refusal={refusal}
      onSubmit={() => {
        void move();
      }}
      onCancel={onCancel}
    >
      <DestinationField
        destinations={destinations}
        selected={selected}
        label={(destination) => destinationText(destination, t)}
        onSelect={(destination) => {
          setChosen(destination.holder);
          setRefusal(null);
        }}
      />
      {item.quantity > 1 && (
        <DialogField
          label={t('gear.moveCount', { total: item.quantity })}
          value={count}
          issue={issue}
          inputMode="numeric"
          inputRef={countRef}
          onChange={(value) => {
            setCount(value);
            setIssue(undefined);
          }}
        />
      )}
    </FormDialog>
  );
}
