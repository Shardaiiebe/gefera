import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { GameIcon } from '@/components/icons/GameIcon';
import { CloseGlyph, FilterIcon, SearchIcon } from '@/components/icons/icons';
import { RadialIcon } from '@/components/icons/RadialIcon';
import { CastingIcon, SmallIcon } from './SpellDetailsLine';
import { filterKey, filterLabel, type FilterChoice } from './spellFilter';
import { damageParts } from './spellVisual';
import styles from './SpellFilterBar.module.scss';

export function FilterChoiceIcon({ choice }: { choice: FilterChoice }) {
  switch (choice.group) {
    case 'cast':
      return <CastingIcon kind={choice.value} />;
    case 'does':
      return (
        <SmallIcon>
          <GameIcon icon={`does.${choice.value}`} />
        </SmallIcon>
      );
    case 'damage':
      // On its own disc, so the damage colour keeps its contrast on a chip that is on.
      return (
        <span className={styles.disc}>
          <RadialIcon parts={damageParts([choice.value])} />
        </span>
      );
    case 'school':
      return (
        <SmallIcon>
          <GameIcon icon={`school.${choice.value}`} />
        </SmallIcon>
      );
    case 'check':
    case 'concentration':
    case 'preparedOnly':
      return null;
  }
}

interface SpellFilterBarProps {
  query: string;
  count: number;
  buttonRef: (element: HTMLButtonElement | null) => void;
  onQuery: (query: string) => void;
  onOpen: () => void;
}

export function SpellFilterBar({ query, count, buttonRef, onQuery, onOpen }: SpellFilterBarProps) {
  const { t } = useTranslation();
  const searchId = useId();

  return (
    <div className={styles.bar}>
      <div className={styles.search}>
        <label htmlFor={searchId} className={styles.hidden}>
          {t('spells.search')}
        </label>
        <span className={styles.searchIcon}>
          <SearchIcon />
        </span>
        <input
          id={searchId}
          type="search"
          className={styles.input}
          value={query}
          autoComplete="off"
          onChange={(event) => {
            onQuery(event.target.value);
          }}
        />
      </div>
      <span className={styles.filter}>
        <button
          ref={buttonRef}
          type="button"
          className={styles.filterButton}
          aria-label={count > 0 ? t('spells.filters.buttonCount', { count }) : t('spells.filters.button')}
          onClick={onOpen}
        >
          <FilterIcon />
        </button>
        {count > 0 && (
          <span className={styles.badge} aria-hidden="true">
            {count}
          </span>
        )}
      </span>
    </div>
  );
}

interface ActiveFilterChipsProps {
  chips: readonly FilterChoice[];
  chipRef: (choice: FilterChoice, element: HTMLButtonElement | null) => void;
  onRemove: (choice: FilterChoice, index: number) => void;
}

export function ActiveFilterChips({ chips, chipRef, onRemove }: ActiveFilterChipsProps) {
  const { t } = useTranslation();

  return (
    <ul className={styles.chips} aria-label={t('spells.filters.active')}>
      {chips.map((choice, index) => {
        const label = filterLabel(choice, t);
        return (
          <li key={filterKey(choice)}>
            <button
              ref={(element) => {
                chipRef(choice, element);
              }}
              type="button"
              className={styles.chip}
              aria-label={t('spells.filters.remove', { label })}
              onClick={() => {
                onRemove(choice, index);
              }}
            >
              <FilterChoiceIcon choice={choice} />
              {label}
              <CloseGlyph />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
