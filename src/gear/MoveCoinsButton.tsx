import { useEffect, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { useOtherChange } from '@/characters/otherChange';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { FormDialog } from '@/components/FormDialog';
import {
  blankCoinForm,
  parseCoinMoveForm,
  withoutCoinIssue,
  type CoinForm,
  type CoinFormIssues,
} from '@/domain/coinInput';
import { COIN_LIMITS, COINS, type Coin } from '@/domain/coins';
import { sameHolder } from '@/domain/inventory';
import { useReportError } from '@/errors/useReportError';
import { useBackToClose } from '@/hooks/useBackToClose';
import { moveCoins } from '@/platform/storage/places';
import { DestinationField } from './DestinationField';
import { DialogField } from './DialogField';
import { ownerHolder, type GearOwner } from './gearView';
import { coinDestinations, type CoinDestination, type MoveTargetLists } from './moveDestinations';
import { coinDestinationText } from './moveText';
import styles from './MoveCoinsButton.module.scss';

interface MoveCoinsButtonProps {
  owner: GearOwner;
  targets: MoveTargetLists;
}

export function MoveCoinsButton({ owner, targets }: MoveCoinsButtonProps) {
  const { t } = useTranslation();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);
  const dialog = useBackToClose(() => {
    returnFocus.current = true;
  });

  useEffect(() => {
    if (!returnFocus.current) {
      return;
    }
    returnFocus.current = false;
    buttonRef.current?.focus();
  });

  async function close() {
    returnFocus.current = true;
    await dialog.close();
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={styles.button}
        onClick={() => {
          dialog.open();
        }}
      >
        {t('gear.moveCoins')}
      </button>
      {dialog.isOpen && (
        <MoveCoinsDialog owner={owner} destinations={coinDestinations(owner, targets)} onClose={close} />
      )}
    </>
  );
}

interface MoveCoinsDialogProps {
  owner: GearOwner;
  destinations: readonly CoinDestination[];
  onClose: () => Promise<void>;
}

function MoveCoinsDialog({ owner, destinations, onClose }: MoveCoinsDialogProps) {
  const { t } = useTranslation();
  const report = useReportError();
  const otherChange = useOtherChange();
  const [chosen, setChosen] = useState<CoinDestination['holder'] | null>(null);
  const [form, setForm] = useState<CoinForm>(blankCoinForm);
  const [issues, setIssues] = useState<CoinFormIssues>({});
  const [refusal, setRefusal] = useState<string | null>(null);
  const pending = useRef(false);
  const cpRef = useRef<HTMLInputElement>(null);
  const spRef = useRef<HTMLInputElement>(null);
  const epRef = useRef<HTMLInputElement>(null);
  const gpRef = useRef<HTMLInputElement>(null);
  const ppRef = useRef<HTMLInputElement>(null);
  const refs: Record<Coin, RefObject<HTMLInputElement | null>> = {
    cp: cpRef,
    sp: spRef,
    ep: epRef,
    gp: gpRef,
    pp: ppRef,
  };
  const selected =
    destinations.find((destination) => chosen !== null && sameHolder(destination.holder, chosen)) ?? destinations[0];

  if (selected === undefined) {
    return (
      <ConfirmDialog
        title={t('gear.moveCoins')}
        message={t('gear.coinsNowhere')}
        cancelLabel={t('actions.cancel')}
        actions={[]}
        onCancel={() => {
          void onClose();
        }}
      />
    );
  }
  const to = selected.holder;

  async function move() {
    if (pending.current) {
      return;
    }
    const parsed = parseCoinMoveForm(form);
    if (!parsed.ok) {
      if (parsed.reason === 'nothing') {
        setRefusal(t('gear.coinRefusals.nothing'));
        return;
      }
      setIssues(parsed.issues);
      const first = COINS.find((coin) => parsed.issues[coin] !== undefined);
      if (first !== undefined) {
        refs[first].current?.focus();
      }
      return;
    }
    pending.current = true;
    setRefusal(null);
    let result: Awaited<ReturnType<typeof moveCoins>>;
    try {
      result = await moveCoins(ownerHolder(owner), to, parsed.amount);
    } catch (error) {
      report(error);
      pending.current = false;
      return;
    }
    if (!result.ok) {
      setRefusal(
        result.reason === 'archived'
          ? t('gear.refusals.archived')
          : t(`gear.coinRefusals.${result.reason}`, { max: COIN_LIMITS.amount.max }),
      );
      pending.current = false;
      return;
    }
    otherChange();
    await onClose();
  }

  return (
    <FormDialog
      title={t('gear.moveCoins')}
      cancelLabel={t('actions.cancel')}
      submitLabel={t('gear.move')}
      refusal={refusal}
      onSubmit={() => {
        void move();
      }}
      onCancel={() => {
        void onClose();
      }}
    >
      <DestinationField
        destinations={destinations}
        selected={selected}
        label={(destination) => coinDestinationText(destination, t)}
        onSelect={(destination) => {
          setChosen(destination.holder);
          setRefusal(null);
        }}
      />
      <fieldset className={styles.amounts}>
        <legend className={styles.legend}>{t('gear.coinAmounts')}</legend>
        {COINS.map((coin) => (
          <DialogField
            key={coin}
            label={t(`gear.coinNames.${coin}`)}
            value={form[coin]}
            issue={issues[coin]}
            inputMode="numeric"
            inputRef={refs[coin]}
            onChange={(value) => {
              setForm((current) => ({ ...current, [coin]: value }));
              setIssues((current) => withoutCoinIssue(current, coin));
              setRefusal(null);
            }}
          />
        ))}
      </fieldset>
    </FormDialog>
  );
}
