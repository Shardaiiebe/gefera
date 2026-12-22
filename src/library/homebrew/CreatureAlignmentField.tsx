import { useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Choice } from '@/characters/AlignmentField';
import type { FieldIssue } from '@/domain/characterInput';
import { ALIGNMENTS } from '@/domain/alignment';
import type { CreatureAlignmentPick } from '@/domain/homebrewForm';
import { DialogField } from '@/gear/DialogField';
import alignment from '@/characters/AlignmentField.module.scss';

interface CreatureAlignmentFieldProps {
  picked: CreatureAlignmentPick;
  other: string;
  issue: FieldIssue | undefined;
  otherRef: (element: HTMLElement | null) => void;
  onChange: (picked: CreatureAlignmentPick, other: string) => void;
}

// The character's alignment grid, with Unaligned, and Other keeping its text while another choice is picked.
export function CreatureAlignmentField({ picked, other, issue, otherRef, onChange }: CreatureAlignmentFieldProps) {
  const { t } = useTranslation();
  const name = useId();
  const groupRef = useRef<HTMLFieldSetElement>(null);

  const choice = (value: CreatureAlignmentPick, label: string) => (
    <Choice
      key={value}
      name={name}
      checked={picked === value}
      onCheck={() => {
        onChange(value, other);
      }}
    >
      {label}
    </Choice>
  );

  return (
    <fieldset ref={groupRef} className={alignment.alignment}>
      <legend className={alignment.legend}>{t('library.homebrew.creature.alignment')}</legend>
      <div className={alignment.grid}>{ALIGNMENTS.map((each) => choice(each, t(`automation.basics.alignments.${each}`)))}</div>
      {choice('unaligned', t('library.homebrew.creature.unaligned'))}
      {choice('other', t('automation.basics.alignments.other'))}
      {picked === 'other' && (
        <DialogField
          label={t('automation.basics.otherAlignment')}
          value={other}
          issue={issue}
          inputRef={otherRef}
          onChange={(text) => {
            onChange('other', text);
          }}
        />
      )}
      {picked !== 'none' && (
        <button
          type="button"
          className={alignment.clear}
          aria-label={t('automation.basics.clearAlignment')}
          onClick={() => {
            onChange('none', other);
            groupRef.current?.querySelector('input')?.focus();
          }}
        >
          {t('automation.basics.clear')}
        </button>
      )}
    </fieldset>
  );
}
