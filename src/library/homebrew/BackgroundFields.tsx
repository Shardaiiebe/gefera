import { useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { COINS } from '@/domain/coins';
import {
  blankEquipmentRow,
  EQUIPMENT_ROWS_MAX,
  type BackgroundHomebrewForm,
  type EquipmentRowForm,
  type HomebrewField,
} from '@/domain/homebrewForm';
import { slugOf } from '@/domain/library';
import { DialogField } from '@/gear/DialogField';
import type { Cleared, FieldsProps } from './parts';
import { PickField } from './PickField';
import styles from './homebrew.module.scss';

const rowFields = (count: number): HomebrewField[] =>
  Array.from({ length: count }, (_, index) => [`equipmentName.${String(index)}` as const, `equipmentQuantity.${String(index)}` as const]).flat();

export function BackgroundFields({ form, issues, library, packId, nameOf, register, onChange }: FieldsProps<BackgroundHomebrewForm>) {
  const { t } = useTranslation();
  const limitId = useId();
  const addRef = useRef<HTMLButtonElement>(null);
  const names = useRef(new Map<number, HTMLInputElement>());
  const focusAfter = useRef<number | 'add' | null>(null);
  const full = form.equipment.length >= EQUIPMENT_ROWS_MAX;

  useEffect(() => {
    const target = focusAfter.current;
    focusAfter.current = null;
    if (target === 'add') {
      addRef.current?.focus();
    } else if (target !== null) {
      names.current.get(target)?.focus();
    }
  });

  function change(patch: Partial<BackgroundHomebrewForm>, cleared?: Cleared) {
    onChange({ ...form, ...patch }, cleared);
  }

  function changeRow(index: number, patch: Partial<EquipmentRowForm>, cleared?: HomebrewField) {
    change({ equipment: form.equipment.map((row, at) => (at === index ? { ...row, ...patch } : row)) }, cleared);
  }

  return (
    <>
      <fieldset className={styles.group}>
        <legend className={styles.legend}>{t('library.homebrew.form.equipment')}</legend>
        {form.equipment.length > 0 && (
          <ul className={styles.rows}>
            {form.equipment.map((row, index) => {
              const nameField = `equipmentName.${String(index)}` as const;
              const quantityField = `equipmentQuantity.${String(index)}` as const;
              const shown = row.name.trim() === '' ? t('library.homebrew.form.equipmentName') : row.name.trim();
              return (
                <li key={nameField} className={styles.box}>
                  <DialogField
                    label={t('library.homebrew.form.equipmentName')}
                    value={row.name}
                    issue={issues[nameField]}
                    inputRef={(element) => {
                      register(nameField)(element);
                      if (element === null) {
                        names.current.delete(index);
                      } else {
                        names.current.set(index, element);
                      }
                    }}
                    onChange={(name) => {
                      changeRow(index, { name }, nameField);
                    }}
                  />
                  <PickField
                    label={t('library.homebrew.form.equipmentItem')}
                    name={row.item === null ? null : nameOf(packId, 'item', row.item)}
                    picker={{ library, title: t('library.homebrew.pickers.item'), types: ['item'] }}
                    onPick={(entry) => {
                      changeRow(
                        index,
                        { item: slugOf(entry), ...(row.name.trim() === '' ? { name: entry.entry.name } : {}) },
                        nameField,
                      );
                    }}
                    onClear={() => {
                      changeRow(index, { item: null });
                    }}
                  />
                  <DialogField
                    label={t('library.homebrew.form.quantity')}
                    value={row.quantity}
                    issue={issues[quantityField]}
                    inputMode="numeric"
                    inputRef={register(quantityField)}
                    action={
                      <button
                        type="button"
                        className={styles.button}
                        aria-label={t('library.homebrew.removeLabel', { name: shown })}
                        onClick={() => {
                          focusAfter.current = 'add';
                          change(
                            { equipment: form.equipment.filter((_, at) => at !== index) },
                            rowFields(form.equipment.length),
                          );
                        }}
                      >
                        {t('library.homebrew.remove')}
                      </button>
                    }
                    onChange={(quantity) => {
                      changeRow(index, { quantity }, quantityField);
                    }}
                  />
                </li>
              );
            })}
          </ul>
        )}
        <div className={styles.picked}>
          <button
            ref={addRef}
            type="button"
            className={styles.button}
            disabled={full}
            {...(full ? { 'aria-describedby': limitId } : {})}
            onClick={() => {
              focusAfter.current = form.equipment.length;
              change({ equipment: [...form.equipment, blankEquipmentRow()] });
            }}
          >
            {t('library.homebrew.form.addEquipment')}
          </button>
          {full && (
            <p id={limitId} className={styles.none}>
              {t('library.homebrew.atMost', { max: EQUIPMENT_ROWS_MAX })}
            </p>
          )}
        </div>
      </fieldset>
      <fieldset className={styles.group}>
        <legend className={styles.legend}>{t('library.homebrew.form.coins')}</legend>
        <div className={styles.pair}>
          {COINS.map((coin) => (
            <DialogField
              key={coin}
              label={t(`gear.coinNames.${coin}`)}
              value={form.coins[coin]}
              issue={issues[coin]}
              inputMode="numeric"
              inputRef={register(coin)}
              onChange={(value) => {
                change({ coins: { ...form.coins, [coin]: value } }, coin);
              }}
            />
          ))}
        </div>
      </fieldset>
    </>
  );
}
