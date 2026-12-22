import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Character } from '@/domain/character';
import { PLAY_LIMITS, playStateOf } from '@/domain/play';
import { deathSaveStatus, markDeathSave, type DeathSaveKind } from '@/rules/deathSaves';
import { PlayButton } from './PlayButton';
import { deathSaveOff } from './playView';
import type { SaveChange } from './sheetTypes';
import styles from './DeathSaves.module.scss';

interface DeathSavesProps {
  character: Character;
  playValues: boolean;
  save: SaveChange;
  // On a locked sheet that isn't archived: opens the death save's Roll dialog.
  onRoll?: (opener: HTMLButtonElement | null) => void;
}

const KINDS: readonly DeathSaveKind[] = ['success', 'failure'];

export function DeathSaves({ character, playValues, save, onRoll }: DeathSavesProps) {
  const { t } = useTranslation();
  const headingId = useId();
  const saves = character.deathSaves;
  const status = deathSaveStatus(saves);
  const [lastMarked, setLastMarked] = useState<DeathSaveKind | null>(null);
  const rollRef = useRef<HTMLButtonElement>(null);

  function mark(kind: DeathSaveKind) {
    const result = markDeathSave(character, kind, 1);
    if (result.ok) {
      save({ field: 'play', value: playStateOf(result.character) }, { kind: 'deathSave' });
      setLastMarked(kind);
    }
  }

  return (
    <div role="group" aria-labelledby={headingId} className={styles.saves}>
      <h3 id={headingId} className={styles.heading}>
        {t('deathSaves.title')}
      </h3>
      <Marks label={t('deathSaves.successes')} marked={saves.successes} kind="success" />
      <Marks label={t('deathSaves.failures')} marked={saves.failures} kind="failure" />
      <p role="status" className={styles.status}>
        {status === 'stable' && t('deathSaves.stable')}
        {status === 'dead' && t('deathSaves.dead')}
        {status === 'dying' &&
          lastMarked !== null &&
          t('deathSaves.marked', {
            label: t(lastMarked === 'success' ? 'deathSaves.successes' : 'deathSaves.failures'),
            marked: lastMarked === 'success' ? saves.successes : saves.failures,
            max: PLAY_LIMITS.deathSaves.max,
          })}
      </p>
      {playValues && (
        <div className={styles.buttons}>
          {onRoll !== undefined && (
            <PlayButton
              className={styles.button}
              label={t('deathSaves.rollName')}
              off={status !== 'dying'}
              opensDialog
              buttonRef={rollRef}
              onPress={() => {
                onRoll(rollRef.current);
              }}
            >
              {t('deathSaves.roll')}
            </PlayButton>
          )}
          {KINDS.map((kind) => (
            <PlayButton
              key={kind}
              className={styles.button}
              off={deathSaveOff(saves, kind)}
              onPress={() => {
                mark(kind);
              }}
            >
              {t(`deathSaves.${kind}`)}
            </PlayButton>
          ))}
        </div>
      )}
    </div>
  );
}

function Marks({ label, marked, kind }: { label: string; marked: number; kind: DeathSaveKind }) {
  const { t } = useTranslation();
  const max = PLAY_LIMITS.deathSaves.max;

  return (
    <p className={styles.row}>
      <span className={styles.label}>{label}</span>
      <span className={styles.marks} aria-hidden="true">
        {Array.from({ length: max }, (_, index) => (
          <span key={index} className={index < marked ? [styles.mark, styles[kind]].join(' ') : styles.mark} />
        ))}
      </span>
      <span className={styles.hidden}>{t('deathSaves.count', { marked, max })}</span>
    </p>
  );
}
