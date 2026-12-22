import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HitPointAmount } from '@/characters/HitPointAmount';
import { Section } from '@/characters/Section';
import { Stat } from '@/characters/Stat';
import { ValidatedField } from '@/characters/ValidatedField';
import type { HitPoints, Range } from '@/domain/character';
import { parseNumberField } from '@/domain/characterInput';
import { useReportError } from '@/errors/useReportError';
import { formatBonus } from '@/rules/format';
import { applyHitPoints, canApplyHitPoints, type HitPointDirection } from '@/rules/hitPoints';
import styles from './CreatureCombatCard.module.scss';

export type PlayPart = 'current' | 'temporary';

const PLAY_LABELS = { current: 'sheet.hitPointsCurrent', temporary: 'sheet.hitPointsTemporary' } as const;

interface CreatureCombatCardProps {
  hitPoints: HitPoints;
  limits: Record<PlayPart, Range>;
  // Off: HP as text and no amount field.
  playValues: boolean;
  // Current HP typable; when off only Damage and Heal change it.
  currentTypable: boolean;
  maxNote: string | null;
  note: string | null;
  armorClass: number;
  speed: string;
  initiative: number;
  onAdjust: (direction: HitPointDirection, amount: number) => Promise<void>;
  onSetPart: (part: PlayPart, value: number) => Promise<void>;
}

// The HP card of an ally or a companion: like the sheet's, without death saves.
export function CreatureCombatCard({
  hitPoints,
  limits,
  playValues,
  currentTypable,
  maxNote,
  note,
  armorClass,
  speed,
  initiative,
  onAdjust,
  onSetPart,
}: CreatureCombatCardProps) {
  const { t } = useTranslation();
  const report = useReportError();
  const [applied, setApplied] = useState<Pick<HitPoints, 'current' | 'temporary'> | null>(null);
  const writeFailed = useRef(false);

  // One message per run of failed writes, since typing writes on every keystroke.
  function write(run: () => Promise<void>) {
    run().then(
      () => {
        writeFailed.current = false;
      },
      (error: unknown) => {
        if (!writeFailed.current) {
          writeFailed.current = true;
          report(error);
        }
      },
    );
  }

  function adjust(direction: HitPointDirection, amount: number) {
    const { current, temporary } = applyHitPoints(hitPoints, direction, amount);
    setApplied({ current, temporary });
    write(() => onAdjust(direction, amount));
  }

  function setPart(part: PlayPart, value: number) {
    write(() => onSetPart(part, value));
  }

  return (
    <Section title={t('sheet.combat')}>
      <div className={styles.fields}>
        <PlayField part="current" value={hitPoints.current} limits={limits} editable={playValues && currentTypable} onChange={setPart} />
        {maxNote === null ? (
          <Stat label={t('sheet.hitPointsMax')} value={String(hitPoints.max)} heading="number" />
        ) : (
          <div className={styles.withNote}>
            <Stat label={t('sheet.hitPointsMax')} value={String(hitPoints.max)} heading="number" />
            <p className={styles.note}>{maxNote}</p>
          </div>
        )}
        <PlayField part="temporary" value={hitPoints.temporary} limits={limits} editable={playValues} onChange={setPart} />
        {note !== null && <p className={styles.line}>{note}</p>}
        {playValues && (
          <div className={styles.amount}>
            <HitPointAmount
              name={null}
              damageOff={!canApplyHitPoints(hitPoints, 'damage')}
              healOff={!canApplyHitPoints(hitPoints, 'heal')}
              onApply={adjust}
            />
            <p role="status" className={styles.status}>
              {applied === null ? '' : t('hitPoints.applied', applied)}
            </p>
          </div>
        )}
        <Stat label={t('sheet.armorClass')} value={String(armorClass)} heading="number" />
        <Stat label={t('allies.speed')} value={speed} heading="number" />
        <Stat
          label={t('sheet.initiative')}
          value={formatBonus(initiative)}
          heading="number"
          roll={{ kind: 'd20', roll: { kind: 'initiative' }, bonus: initiative, line: null }}
        />
      </div>
    </Section>
  );
}

interface PlayFieldProps {
  part: PlayPart;
  value: number;
  limits: Record<PlayPart, Range>;
  editable: boolean;
  onChange: (part: PlayPart, value: number) => void;
}

function PlayField({ part, value, limits, editable, onChange }: PlayFieldProps) {
  const { t } = useTranslation();

  return editable ? (
    <ValidatedField
      numeric
      label={t(PLAY_LABELS[part])}
      savedText={String(value)}
      parse={(text) => parseNumberField(text, limits[part])}
      onValid={(parsed) => {
        onChange(part, parsed);
      }}
    />
  ) : (
    <Stat label={t(PLAY_LABELS[part])} value={String(value)} heading="number" />
  );
}
