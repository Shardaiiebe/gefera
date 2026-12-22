import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ALIGNMENT_TEXT, ALIGNMENTS, alignmentChoice, otherToKeep, savedOnOther, type Alignment } from '@/domain/alignment';
import { CHARACTER_LIMITS } from '@/domain/character';
import { parseTextField } from '@/domain/characterInput';
import { ValidatedField } from './ValidatedField';
import styles from './AlignmentField.module.scss';

interface AlignmentFieldProps {
  stored: string;
  onSave: (value: string) => void;
}

export function AlignmentField({ stored, onSave }: AlignmentFieldProps) {
  const { t } = useTranslation();
  const name = useId();
  const radios = useRef<Partial<Record<Alignment, HTMLInputElement | null>>>({});
  const otherFieldRef = useRef<HTMLDivElement>(null);
  const focusAfterSave = useRef<Alignment | null>(null);
  const [pickedOther, setPickedOther] = useState(false);
  const [keptOther, setKeptOther] = useState(() => otherToKeep(stored));
  const choice = alignmentChoice(stored);
  const other = choice.kind === 'other' || (pickedOther && choice.kind === 'none');

  // Enter on a grid name in the Other field removes that field, so focus moves to the matching choice.
  useEffect(() => {
    const alignment = focusAfterSave.current;
    if (alignment === null) {
      return;
    }
    focusAfterSave.current = null;
    radios.current[alignment]?.focus();
  });

  return (
    <fieldset className={styles.alignment}>
      <legend className={styles.legend}>{t('automation.basics.fields.alignment')}</legend>
      <div className={styles.grid}>
        {ALIGNMENTS.map((alignment) => (
          <Choice
            key={alignment}
            inputRef={(element) => {
              radios.current[alignment] = element;
            }}
            name={name}
            checked={!other && choice.kind === 'grid' && choice.alignment === alignment}
            onCheck={() => {
              setPickedOther(false);
              onSave(ALIGNMENT_TEXT[alignment]);
            }}
          >
            {t(`automation.basics.alignments.${alignment}`)}
          </Choice>
        ))}
      </div>
      <Choice
        name={name}
        checked={other}
        onCheck={() => {
          setPickedOther(true);
          const saved = savedOnOther(stored, keptOther);
          if (saved !== null) {
            onSave(saved);
          }
        }}
      >
        {t('automation.basics.alignments.other')}
      </Choice>
      {other && (
        <div ref={otherFieldRef}>
          <ValidatedField
            label={t('automation.basics.otherAlignment')}
            savedText={stored}
            commitOnBlur
            parse={(text) => parseTextField(text, CHARACTER_LIMITS.detailMaxLength)}
            onValid={(value) => {
              const saved = alignmentChoice(value);
              setPickedOther(true);
              setKeptOther(otherToKeep(value));
              if (saved.kind === 'grid' && otherFieldRef.current?.contains(document.activeElement) === true) {
                focusAfterSave.current = saved.alignment;
              }
              onSave(value);
            }}
          />
        </div>
      )}
      {(other || choice.kind !== 'none') && (
        <button
          type="button"
          className={styles.clear}
          aria-label={t('automation.basics.clearAlignment')}
          onClick={() => {
            setPickedOther(false);
            setKeptOther('');
            onSave('');
            radios.current.lawfulGood?.focus();
          }}
        >
          {t('automation.basics.clear')}
        </button>
      )}
    </fieldset>
  );
}

export function Choice({
  inputRef,
  name,
  checked,
  onCheck,
  children,
}: {
  inputRef?: (element: HTMLInputElement | null) => void;
  name: string;
  checked: boolean;
  onCheck: () => void;
  children: ReactNode;
}) {
  return (
    <label className={`${styles.choice ?? ''} ${checked ? (styles.selected ?? '') : ''}`}>
      <input ref={inputRef} type="radio" className={styles.radio} name={name} checked={checked} onChange={onCheck} />
      <span className={styles.name}>{children}</span>
    </label>
  );
}
