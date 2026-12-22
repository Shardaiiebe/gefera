import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { CHARACTER_LIMITS } from '@/domain/character';
import {
  addClass,
  canAddClass,
  changeClass,
  parseClassLevelField,
  parseTextField,
  removeClass,
  type ClassRow,
  type NumberParser,
} from '@/domain/characterInput';
import { formatNumberIfKnown } from '@/rules/format';
import { totalLevel } from '@/rules/level';
import { Section } from './Section';
import { Stat } from './Stat';
import { ValidatedField } from './ValidatedField';
import styles from './ClassesSection.module.scss';

interface ClassesSectionProps<L extends number | null> {
  character: { classes: readonly ClassRow<L>[] };
  proficiency: string;
  editing: boolean;
  parseNumber: NumberParser<L>;
  blankLevel: L;
  // Shown instead of the class names when the rules know the subclass: "Cleric (Trickery)".
  labels?: readonly (string | null)[] | null;
  headingRef?: RefObject<HTMLHeadingElement | null>;
  save: (change: { field: 'classes'; value: readonly ClassRow<L>[] }) => void;
  children?: ReactNode;
}

interface RowKeys {
  list: readonly number[];
  next: number;
}

export function ClassesSection<L extends number | null>({
  character,
  proficiency,
  editing,
  parseNumber,
  blankLevel,
  labels = null,
  headingRef,
  save,
  children,
}: ClassesSectionProps<L>) {
  const { t } = useTranslation();
  const { classes } = character;
  const [keys, setKeys] = useState<RowKeys>(() => ({
    list: classes.map((_, index) => index),
    next: classes.length,
  }));

  const addRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);

  // The focused Remove button is gone after a removal.
  useEffect(() => {
    if (!returnFocus.current) {
      return;
    }
    returnFocus.current = false;
    addRef.current?.focus();
  });

  return (
    <Section title={t('sheet.classes')} {...(headingRef === undefined ? {} : { headingRef })}>
      {!editing && (
        <div className={styles.summary}>
          {classes.map((entry, index) => (
            <Stat
              key={keys.list[index]}
              label={t('sheet.classRow', { number: index + 1 })}
              heading="name"
              value={
                entry.name === ''
                  ? t('sheet.levelOnly', { level: formatNumberIfKnown(entry.level) })
                  : t('sheet.classLevel', { name: labels?.[index] ?? entry.name, level: formatNumberIfKnown(entry.level) })
              }
            />
          ))}
        </div>
      )}
      {editing &&
        classes.map((entry, index) => {
          const number = index + 1;
          return (
            <fieldset key={keys.list[index]} className={styles.row}>
              <legend className={styles.legend}>{t('sheet.classRow', { number })}</legend>
              <div className={styles.fields}>
                <div className={styles.name}>
                  <ValidatedField
                    label={t('sheet.className')}
                    savedText={entry.name}
                    parse={(text) => parseTextField(text, CHARACTER_LIMITS.classNameMaxLength)}
                    onValid={(name) => {
                      save({ field: 'classes', value: changeClass(classes, index, { name }) });
                    }}
                  />
                </div>
                <ValidatedField
                  numeric
                  label={t('sheet.level')}
                  savedText={formatNumberIfKnown(entry.level)}
                  parse={(text) => parseClassLevelField(classes, index, text, parseNumber)}
                  onValid={(level) => {
                    save({ field: 'classes', value: changeClass(classes, index, { level }) });
                  }}
                />
              </div>
              {classes.length > 1 && (
                <button
                  type="button"
                  className={styles.remove}
                  aria-label={t('sheet.removeClass', { number })}
                  onClick={() => {
                    setKeys((current) => ({
                      ...current,
                      list: current.list.filter((_, position) => position !== index),
                    }));
                    save({ field: 'classes', value: removeClass(classes, index) });
                    returnFocus.current = true;
                  }}
                >
                  {t('sheet.remove')}
                </button>
              )}
            </fieldset>
          );
        })}
      {editing && (
        <button
          ref={addRef}
          type="button"
          className={styles.add}
          disabled={!canAddClass(classes)}
          onClick={() => {
            if (!canAddClass(classes)) {
              return;
            }
            setKeys((current) => ({ list: [...current.list, current.next], next: current.next + 1 }));
            save({ field: 'classes', value: addClass(classes, blankLevel) });
          }}
        >
          {t('sheet.addClass')}
        </button>
      )}
      <div className={styles.totals}>
        <Stat label={t('sheet.totalLevel')} value={String(totalLevel(classes))} />
        <Stat label={t('sheet.proficiencyBonus')} value={proficiency} />
      </div>
      {children}
    </Section>
  );
}
