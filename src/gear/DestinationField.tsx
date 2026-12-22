import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import styles from './DestinationField.module.scss';

interface DestinationFieldProps<D extends { holder: { kind: string; id: string } }> {
  destinations: readonly D[];
  selected: D;
  label: (destination: D) => string;
  onSelect: (destination: D) => void;
}

export function DestinationField<D extends { holder: { kind: string; id: string } }>({
  destinations,
  selected,
  label,
  onSelect,
}: DestinationFieldProps<D>) {
  const { t } = useTranslation();
  const radioName = useId();

  return (
    <fieldset className={styles.places}>
      <legend className={styles.legend}>{t('gear.moveTo')}</legend>
      {destinations.map((destination) => {
        const key = `${destination.holder.kind}:${destination.holder.id}`;
        return (
          <label key={key} className={styles.place}>
            <input
              type="radio"
              name={radioName}
              value={key}
              checked={destination === selected}
              onChange={() => {
                onSelect(destination);
              }}
            />
            <span className={styles.placeName}>{label(destination)}</span>
          </label>
        );
      })}
    </fieldset>
  );
}
