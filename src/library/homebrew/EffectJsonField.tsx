import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DownArrowIcon } from '@/components/icons/icons';
import type { FieldIssue } from '@/domain/characterInput';
import type { EffectForm } from '@/domain/effectForm';
import { effectFromJson, effectJsonOf, effectJsonText, refilledJson, type EffectJsonContext, type EffectJsonFill } from '@/domain/effectJson';
import type { Effect } from '@/domain/effects';
import { DialogField } from '@/gear/DialogField';
import styles from './effects.module.scss';

interface EffectJsonFieldProps {
  form: EffectForm;
  // The effect as the entry holds it, for an effect the entry has already.
  saved: Effect | undefined;
  context: EffectJsonContext;
  onApply: (form: EffectForm) => void;
}

// "Edit as JSON": the effect as text, read back into the form's fields on Apply. Nothing is stored until Save.
export function EffectJsonField({ form, saved, context, onApply }: EffectJsonFieldProps) {
  const { t } = useTranslation();
  const bodyId = useId();
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [issue, setIssue] = useState<FieldIssue | null>(null);
  const [applied, setApplied] = useState<EffectForm | null>(null);
  const [fill, setFill] = useState<EffectJsonFill | null>(null);

  const refill = open && fill !== null ? refilledJson(fill, text, form, saved, context) : null;
  if (refill !== null) {
    setFill(refill);
    setText(refill.text);
    setIssue(null);
  }

  function filled(next: EffectJsonFill) {
    setFill(next);
    setText(next.text);
  }

  function toggle() {
    if (!open) {
      filled({ form, text: effectJsonText(form, saved, context) });
      setIssue(null);
      setApplied(null);
    }
    setOpen(!open);
  }

  function apply() {
    const result = effectFromJson(text, saved, context);
    if (!result.ok) {
      setIssue(result.issue);
      setApplied(null);
      textRef.current?.focus();
      return;
    }
    setIssue(null);
    filled({ form: result.form, text: effectJsonOf(result.effect) });
    setApplied(result.form);
    onApply(result.form);
  }

  return (
    <div className={styles.more}>
      <button type="button" className={styles.toggle} aria-expanded={open} aria-controls={bodyId} onClick={toggle}>
        {t('library.homebrew.effects.json.toggle')}
        <span className={styles.arrow}>
          <DownArrowIcon />
        </span>
      </button>
      <div id={bodyId} className={styles.more} hidden={!open}>
        <DialogField
          label={t('library.homebrew.effects.json.label')}
          value={text}
          issue={issue}
          textareaRef={textRef}
          rows={12}
          code
          onChange={(next) => {
            setText(next);
            setIssue(null);
            setApplied(null);
          }}
        />
        <button type="button" className={styles.apply} onClick={apply}>
          {t('library.homebrew.effects.json.apply')}
        </button>
        <p role="status" className={styles.applied}>
          {applied !== null && applied === form ? t('library.homebrew.effects.json.applied') : ''}
        </p>
      </div>
    </div>
  );
}
