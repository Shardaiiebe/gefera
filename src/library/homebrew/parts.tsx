import { useEffect, useId, useRef, useState, type ReactNode, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { DownArrowIcon, TrashIcon } from '@/components/icons/icons';
import type { FieldIssue } from '@/domain/characterInput';
import type { HomebrewField, HomebrewFormIssues } from '@/domain/homebrewForm';
import type { Library } from '@/platform/storage/packs';
import type { NameLookup } from '../libraryView';
import { SelectField, type Choice } from '../SelectField';
import styles from './homebrew.module.scss';

export type RegisterField = (field: HomebrewField) => (element: HTMLElement | null) => void;

export type Cleared = HomebrewField | readonly HomebrewField[];

export interface FieldsProps<F> {
  form: F;
  issues: HomebrewFormIssues;
  library: Library;
  packId: string;
  // This entry's own slug, also for a new entry.
  slug: string;
  nameOf: NameLookup;
  register: RegisterField;
  onChange: (form: F, cleared?: Cleared) => void;
}

interface CheckProps {
  label: string;
  checked: boolean;
  disabled?: boolean;
  describedBy?: string;
  inputRef?: Ref<HTMLInputElement>;
  onChange: (checked: boolean) => void;
}

export function Check({ label, checked, disabled = false, describedBy, inputRef, onChange }: CheckProps) {
  return (
    <label className={styles.check}>
      <input
        ref={inputRef}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        aria-describedby={describedBy}
        onChange={(event) => {
          onChange(event.target.checked);
        }}
      />
      {label}
    </label>
  );
}

export function EnumSelect<T extends string>({
  label,
  value,
  options,
  optionLabel,
  issue,
  selectRef,
  inline = false,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly T[];
  optionLabel: (option: T) => string;
  issue?: FieldIssue | undefined;
  selectRef?: Ref<HTMLSelectElement>;
  inline?: boolean;
  onChange: (value: T) => void;
}) {
  return (
    <SelectField
      label={label}
      value={value}
      issue={issue}
      inline={inline}
      {...(selectRef === undefined ? {} : { selectRef })}
      choices={options.map((option) => ({ value: option, label: optionLabel(option) }))}
      onChange={(text) => {
        const picked = options.find((option) => option === text);
        if (picked !== undefined) {
          onChange(picked);
        }
      }}
    />
  );
}

// A value the entry holds that is no longer offered stays a choice, so editing doesn't drop it.
export function withKept(choices: readonly Choice[], kept: readonly string[], label: (value: string) => string): Choice[] {
  const missing = kept.filter((value) => !choices.some((choice) => choice.value === value));
  return [...missing.map((value) => ({ value, label: label(value) })), ...choices];
}

export function toggled<T>(values: readonly T[], value: T, on: boolean, order: readonly T[]): T[] {
  return order.filter((candidate) => (candidate === value ? on : values.includes(candidate)));
}

export function ContainerChecks({
  isContainer,
  contentsWeightless,
  onChange,
}: {
  isContainer: boolean;
  contentsWeightless: boolean;
  onChange: (patch: { isContainer?: boolean; contentsWeightless?: boolean }) => void;
}) {
  const { t } = useTranslation();

  return (
    <>
      <Check
        label={t('library.homebrew.form.container')}
        checked={isContainer}
        onChange={(checked) => {
          onChange({ isContainer: checked });
        }}
      />
      {isContainer && (
        <Check
          label={t('library.homebrew.form.contentsWeightless')}
          checked={contentsWeightless}
          onChange={(checked) => {
            onChange({ contentsWeightless: checked });
          }}
        />
      )}
    </>
  );
}

interface Folding {
  shown: boolean;
  bodyId: string;
  toggle: () => void;
}

// Collapsed until opened, or open at first when `filled`. A refusal opens it, so the refused field can take focus, and
// it stays open while that field is fixed.
function useFolding(refused: boolean, filled: boolean): Folding {
  const [open, setOpen] = useState(filled);
  const bodyId = useId();
  if (refused && !open) {
    setOpen(true);
  }
  const shown = open || refused;
  return {
    shown,
    bodyId,
    toggle: () => {
      setOpen(!shown);
    },
  };
}

function FoldToggle({ className, label, folding }: { className: string | undefined; label: string; folding: Folding }) {
  return (
    <button type="button" className={className} aria-expanded={folding.shown} aria-controls={folding.bodyId} onClick={folding.toggle}>
      {label}
      <span className={styles.arrow}>
        <DownArrowIcon />
      </span>
    </button>
  );
}

// Rare fields under a muted "More" row.
export function MoreFields({ refused, filled = false, children }: { refused: boolean; filled?: boolean; children: ReactNode }) {
  const { t } = useTranslation();
  const folding = useFolding(refused, filled);

  return (
    <div className={styles.more}>
      <FoldToggle className={styles.moreToggle} label={t('library.homebrew.form.more')} folding={folding} />
      <div id={folding.bodyId} className={styles.foldBody} hidden={!folding.shown}>
        {children}
      </div>
    </div>
  );
}

// A tinted box whose title opens and closes it, folding like More.
export function FoldingBox({ title, refused, filled, children }: { title: string; refused: boolean; filled: boolean; children: ReactNode }) {
  const folding = useFolding(refused, filled);

  return (
    <fieldset className={folding.shown ? styles.box : `${styles.box ?? ''} ${styles.boxClosed ?? ''}`}>
      <legend className={styles.boxLegend}>
        <FoldToggle className={styles.boxToggle} label={title} folding={folding} />
      </legend>
      <div id={folding.bodyId} className={styles.foldBody} hidden={!folding.shown}>
        {children}
      </div>
    </fieldset>
  );
}

export interface AlsoAddProps {
  disabled: boolean;
  describedBy: string | undefined;
}

interface AddButtonProps {
  label: string;
  count: number;
  max: number;
  buttonRef?: Ref<HTMLButtonElement>;
  // Another way to add, beside the button and off with it.
  also?: (props: AlsoAddProps) => ReactNode;
  onAdd: () => void;
}

// Off at the limit, with the limit said next to it.
export function AddButton({ label, count, max, buttonRef, also, onAdd }: AddButtonProps) {
  const { t } = useTranslation();
  const limitId = useId();
  const full = count >= max;

  return (
    <div className={styles.picked}>
      <button
        ref={buttonRef}
        type="button"
        className={styles.button}
        disabled={full}
        {...(full ? { 'aria-describedby': limitId } : {})}
        onClick={onAdd}
      >
        {label}
      </button>
      {also?.({ disabled: full, describedBy: full ? limitId : undefined })}
      {full && (
        <p id={limitId} className={styles.none}>
          {t('library.homebrew.atMost', { max })}
        </p>
      )}
    </div>
  );
}

export function RemoveButton({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <button type="button" className={styles.remove} aria-label={label} onClick={onRemove}>
      <TrashIcon />
    </button>
  );
}

// A checkbox per value, in the order given, in rows that wrap.
export function CheckGroup<T extends string | number>({
  legend,
  describedBy,
  values,
  options,
  optionLabel,
  onChange,
}: {
  legend: string;
  // A hint about the whole group.
  describedBy?: string;
  values: readonly T[];
  options: readonly T[];
  optionLabel: (option: T) => string;
  onChange: (values: T[]) => void;
}) {
  return (
    <fieldset className={styles.group} aria-describedby={describedBy}>
      <legend className={styles.legend}>{legend}</legend>
      <div className={styles.checks}>
        {options.map((option) => (
          <Check
            key={option}
            label={optionLabel(option)}
            checked={values.includes(option)}
            onChange={(checked) => {
              onChange(toggled(values, option, checked, options));
            }}
          />
        ))}
      </div>
    </fieldset>
  );
}

// Focus moves to the element registered under a key once the next render is in, after a row is added or removed.
export function useFocusAfter() {
  const elements = useRef(new Map<string, HTMLElement>());
  const target = useRef<string | null>(null);

  useEffect(() => {
    const key = target.current;
    target.current = null;
    if (key !== null) {
      elements.current.get(key)?.focus();
    }
  });

  return {
    track: (key: string) => (element: HTMLElement | null) => {
      if (element === null) {
        elements.current.delete(key);
      } else {
        elements.current.set(key, element);
      }
    },
    focusNext: (key: string) => {
      target.current = key;
    },
  };
}
