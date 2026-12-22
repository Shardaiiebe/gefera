import { useId, type Ref } from 'react';
import styles from './ChoiceField.module.scss';

interface ChoiceFieldProps<V extends string> {
  legend: string;
  choices: readonly V[];
  selected: V;
  label: (choice: V) => string;
  onSelect: (choice: V) => void;
  selectedRef?: Ref<HTMLInputElement>;
}

export function ChoiceField<V extends string>({ legend, choices, selected, label, onSelect, selectedRef }: ChoiceFieldProps<V>) {
  const radioName = useId();

  return (
    <fieldset className={styles.choices}>
      <legend className={styles.legend}>{legend}</legend>
      {choices.map((choice) => (
        <label key={choice} className={styles.choice}>
          <input
            {...(choice === selected && selectedRef !== undefined ? { ref: selectedRef } : {})}
            type="radio"
            name={radioName}
            value={choice}
            checked={choice === selected}
            onChange={() => {
              onSelect(choice);
            }}
          />
          {label(choice)}
        </label>
      ))}
    </fieldset>
  );
}
