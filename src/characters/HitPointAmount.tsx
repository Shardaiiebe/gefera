import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { parseNumberField, type FieldIssue } from '@/domain/characterInput';
import { HIT_POINT_AMOUNT, type HitPointDirection } from '@/rules/hitPoints';
import { FieldMessage } from './FieldMessage';
import styles from './HitPointAmount.module.scss';

interface HitPointAmountProps {
  // Whose HP, for the accessible names when several cards share a page.
  name: string | null;
  damageOff: boolean;
  healOff: boolean;
  onApply: (direction: HitPointDirection, amount: number) => void;
}

export function HitPointAmount({ name, damageOff, healOff, onApply }: HitPointAmountProps) {
  const { t } = useTranslation();
  const inputId = useId();
  const errorId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [issue, setIssue] = useState<FieldIssue | null>(null);

  function apply(direction: HitPointDirection) {
    const parsed = parseNumberField(text, HIT_POINT_AMOUNT);
    if (!parsed.ok) {
      setIssue(parsed.issue);
      inputRef.current?.focus();
      return;
    }
    setText('');
    setIssue(null);
    onApply(direction, parsed.value);
  }

  return (
    <div className={styles.amount}>
      <div className={styles.field}>
        <label htmlFor={inputId} className={styles.label}>
          {t('hitPoints.amount')}
        </label>
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          className={styles.input}
          value={text}
          {...(name === null ? {} : { 'aria-label': t('hitPoints.amountFor', { name }) })}
          aria-invalid={issue !== null}
          aria-describedby={issue === null ? undefined : errorId}
          onChange={(event) => {
            setText(event.target.value);
            setIssue(null);
          }}
        />
      </div>
      <AmountButton
        text={t('hitPoints.damage')}
        label={name === null ? null : t('hitPoints.damageFor', { name })}
        off={damageOff}
        onPress={() => {
          apply('damage');
        }}
      />
      <AmountButton
        text={t('hitPoints.heal')}
        label={name === null ? null : t('hitPoints.healFor', { name })}
        off={healOff}
        onPress={() => {
          apply('heal');
        }}
      />
      <FieldMessage id={errorId} issue={issue} />
    </div>
  );
}

interface AmountButtonProps {
  text: string;
  label: string | null;
  off: boolean;
  onPress: () => void;
}

// Off stays focusable, so reaching 0 or max does not drop focus while tapping.
function AmountButton({ text, label, off, onPress }: AmountButtonProps) {
  return (
    <button
      type="button"
      className={styles.button}
      {...(label === null ? {} : { 'aria-label': label })}
      aria-disabled={off ? true : undefined}
      onClick={() => {
        if (!off) {
          onPress();
        }
      }}
    >
      {text}
    </button>
  );
}
