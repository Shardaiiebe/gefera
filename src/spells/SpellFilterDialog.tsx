import { useEffect, useId, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { dismissHandlers } from '@/components/dialogDismiss';
import {
  choicesOf,
  CONCENTRATION_FILTERS,
  filterKey,
  filterLabel,
  isOn,
  withoutChoices,
  withToggled,
  type ChoiceGroup,
  type FilterChoice,
  type SpellFilters,
} from './spellFilter';
import { FilterChoiceIcon } from './SpellFilterBar';
import styles from './SpellFilterDialog.module.scss';

const DIALOG_GROUPS = ['cast', 'does', 'damage', 'check', 'concentration', 'school'] as const satisfies readonly (ChoiceGroup | 'concentration')[];

interface SpellFilterDialogProps {
  filters: SpellFilters;
  preparedOnlyShown: boolean;
  matches: number | null;
  onChange: (change: (filters: SpellFilters) => SpellFilters) => void;
  onClose: () => void;
}

export function SpellFilterDialog({ filters, preparedOnlyShown, matches, onChange, onClose }: SpellFilterDialogProps) {
  const { t } = useTranslation();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const concentrationName = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog !== null && !dialog.open) {
      dialog.showModal();
      titleRef.current?.focus();
    }
  }, []);

  function toggle(choice: FilterChoice) {
    onChange((current) => withToggled(current, choice));
  }

  return (
    <dialog ref={dialogRef} className={styles.dialog} aria-labelledby={titleId} {...dismissHandlers(onClose)}>
      <h2 ref={titleRef} id={titleId} tabIndex={-1} className={styles.title}>
        {t('spells.filters.title')}
      </h2>
      <div className={styles.body}>
        {DIALOG_GROUPS.map((group) => (
          <ChoiceGroupSection key={group} title={t(`spells.filters.groups.${group}`)} role={group === 'concentration' ? 'radiogroup' : 'group'}>
            {group === 'concentration'
              ? CONCENTRATION_FILTERS.map((value) => (
                  <label key={value} className={styles.chip}>
                    <input
                      type="radio"
                      className={styles.radio}
                      name={concentrationName}
                      value={value}
                      checked={filters.concentration === value}
                      onChange={() => {
                        onChange((current) => ({ ...current, concentration: value }));
                      }}
                    />
                    {t(`spells.filters.concentration.${value}`)}
                  </label>
                ))
              : choicesOf(group).map((choice) => (
                  <ChoiceChip key={filterKey(choice)} choice={choice} pressed={isOn(filters, choice)} onPress={toggle} />
                ))}
          </ChoiceGroupSection>
        ))}
        {preparedOnlyShown && (
          <label className={styles.switch}>
            <input
              type="checkbox"
              role="switch"
              checked={filters.preparedOnly}
              onChange={(event) => {
                const preparedOnly = event.target.checked;
                onChange((current) => ({ ...current, preparedOnly }));
              }}
            />
            {t('spells.preparedOnly')}
          </label>
        )}
      </div>
      <div className={styles.actions}>
        <button
          type="button"
          className={styles.secondary}
          onClick={() => {
            onChange(withoutChoices);
          }}
        >
          {t('spells.filters.clearAll')}
        </button>
        <button type="button" className={styles.main} onClick={onClose}>
          {matches === null ? t('spells.filters.showWaiting') : t('spells.filters.show', { count: matches })}
        </button>
      </div>
    </dialog>
  );
}

function ChoiceGroupSection({ title, role, children }: { title: string; role: 'group' | 'radiogroup'; children: ReactNode }) {
  const headingId = useId();

  return (
    <div role={role} aria-labelledby={headingId} className={styles.group}>
      <h3 id={headingId} className={styles.groupTitle}>
        {title}
      </h3>
      <div className={styles.chips}>{children}</div>
    </div>
  );
}

function ChoiceChip({ choice, pressed, onPress }: { choice: FilterChoice; pressed: boolean; onPress: (choice: FilterChoice) => void }) {
  const { t } = useTranslation();

  return (
    <button
      type="button"
      className={styles.chip}
      aria-pressed={pressed}
      onClick={() => {
        onPress(choice);
      }}
    >
      <FilterChoiceIcon choice={choice} />
      {filterLabel(choice, t)}
    </button>
  );
}
