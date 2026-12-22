import { useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { Character } from '@/domain/character';
import { parseNumberField } from '@/domain/characterInput';
import { HIT_DICE } from '@/domain/play';
import { PlayButton } from './PlayButton';
import { hitDiceLeft, hitDiceLines, hitDiceMaxRange } from './playView';
import { Section } from './Section';
import type { SaveChange } from './sheetTypes';
import { ValidatedField } from './ValidatedField';
import styles from './HitDiceSection.module.scss';

interface HitDiceSectionProps {
  character: Character;
  editing: boolean;
  save: SaveChange;
  onSpend?: (opener: HTMLButtonElement | null) => void;
}

export function HitDiceSection({ character, editing, save, onSpend }: HitDiceSectionProps) {
  const { t } = useTranslation();
  const reasonId = useId();
  const spendRef = useRef<HTMLButtonElement>(null);
  const { hitDice } = character;
  const lines = hitDiceLines(hitDice);
  const noneLeft = hitDiceLeft(hitDice) === 0;

  return (
    <Section title={t('hitDice.title')}>
      <div className={styles.card}>
        {lines.length === 0 ? (
          <p id={reasonId} className={styles.note}>
            {t('hitDice.none')}
          </p>
        ) : (
          <ul className={styles.lines}>
            {lines.map((line) => (
              <li key={line.die}>{t('hitDice.line', { ...line })}</li>
            ))}
          </ul>
        )}
        {onSpend !== undefined && (
          <>
            <PlayButton
              className={styles.spend}
              off={noneLeft}
              {...(noneLeft ? { describedBy: reasonId } : {})}
              buttonRef={spendRef}
              onPress={() => {
                onSpend(spendRef.current);
              }}
            >
              {t('hitDice.spend')}
            </PlayButton>
            <p className={styles.note}>{t('hitDice.spentOnRest')}</p>
            {noneLeft && lines.length > 0 && (
              <p id={reasonId} className={styles.note}>
                {t('hitDice.noneLeft')}
              </p>
            )}
          </>
        )}
        {editing && (
          <div className={styles.fields}>
            {HIT_DICE.map((die) => (
              <ValidatedField
                key={die}
                numeric
                label={t('hitDice.max', { die })}
                savedText={String(hitDice[die].max)}
                parse={(text) => parseNumberField(text, hitDiceMaxRange(hitDice, die))}
                onValid={(value) => {
                  save({ field: 'hitDiceMax', die, value });
                }}
              />
            ))}
          </div>
        )}
      </div>
    </Section>
  );
}
