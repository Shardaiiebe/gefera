import { useTranslation } from 'react-i18next';
import { ConditionChips } from '@/conditions/ConditionChips';
import { ConditionsButton } from '@/conditions/ConditionsButton';
import { afterRemoval, focusAfterRemoval } from '@/conditions/conditionsView';
import { useRemoveFocus } from '@/conditions/useRemoveFocus';
import type { Character } from '@/domain/character';
import { playStateOf } from '@/domain/play';
import { endedConcentration } from '@/rules/concentration';
import { sameConditions, setConditions } from '@/rules/conditions';
import { Section } from './Section';
import type { SaveChange } from './sheetTypes';
import styles from './ConditionsSection.module.scss';

interface ConditionsSectionProps {
  character: Character;
  playValues: boolean;
  save: SaveChange;
  ended: string | null;
  onEnded: (ended: string | null) => void;
}

export function ConditionsSection({ character, playValues, save, ended, onEnded }: ConditionsSectionProps) {
  const { t } = useTranslation();
  const { conditions, exhaustion } = character;
  const none = conditions.length === 0 && exhaustion === 0;
  const { buttonRef, removed } = useRemoveFocus(!none);

  function play(next: Character) {
    save({ field: 'play', value: playStateOf(next) }, { kind: 'conditions' });
    onEnded(endedConcentration(character, next));
  }

  return (
    <Section title={t('conditions.title')}>
      <div className={styles.card}>
        {none ? (
          <p className={styles.none}>{t('conditions.none')}</p>
        ) : (
          <ConditionChips
            conditions={conditions}
            exhaustion={exhaustion}
            tap={{
              onRemove: playValues
                ? (chip, removal) => {
                    removed(focusAfterRemoval(conditions, exhaustion, chip, removal));
                    const left = afterRemoval(conditions, exhaustion, chip, removal);
                    play(setConditions(character, left.conditions, left.exhaustion));
                  }
                : null,
            }}
          />
        )}
        <p role="status" className={styles.ended}>
          {ended === null ? '' : t('spells.ended', { name: ended })}
        </p>
        {playValues && (
          <div>
            <ConditionsButton
              className={styles.button}
              name={character.name}
              value={{ conditions, exhaustion }}
              buttonRef={buttonRef}
              onSave={(form) => {
                const nextExhaustion = form.exhaustion ?? exhaustion;
                if (sameConditions(form.conditions, conditions) && nextExhaustion === exhaustion) {
                  return;
                }
                play(setConditions(character, form.conditions, nextExhaustion));
              }}
            />
          </div>
        )}
      </div>
    </Section>
  );
}
