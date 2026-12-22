import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { DurationIcon, RangeIcon } from '@/components/icons/icons';
import { RadialIcon } from '@/components/icons/RadialIcon';
import { Parts } from '@/components/Parts';
import type { SpellEntry } from '@/domain/pack';
import { castingTimeText, componentsOf, durationText, spellEffectLines, type EffectIcon } from './spellDetails';
import { CastingIcon, SmallIcon, SpellMarks } from './SpellDetailsLine';
import type { SpellLineSource } from './spellLineText';
import type { SpellMark } from './spellView';
import { castingKind, conditionPart, damageParts, HEALING_PART, TEMP_HP_PART } from './spellVisual';
import styles from './SpellFacts.module.scss';

function EffectIconOf({ icon }: { icon: EffectIcon }) {
  switch (icon.kind) {
    case 'damage':
      return <RadialIcon parts={damageParts(icon.types)} />;
    case 'heal':
      return <RadialIcon parts={[icon.temporary ? TEMP_HP_PART : HEALING_PART]} />;
    case 'condition':
      return <RadialIcon parts={[conditionPart(icon.condition)]} />;
  }
}

// The spell dialog's strip of a library spell's facts, then a line per thing it does.
export function SpellFacts({ entry, source }: { entry: SpellEntry; source: SpellLineSource | null }) {
  const { t } = useTranslation();
  const effects = spellEffectLines(entry, source, t);
  const components = componentsOf(entry);
  const marks: SpellMark[] = [...(entry.concentration ? ['concentration' as const] : []), ...(entry.ritual ? ['ritual' as const] : [])];

  return (
    <div className={styles.facts}>
      <dl className={styles.strip}>
        <div className={styles.fact}>
          <dt className={styles.hidden}>{t('library.facts.castingTime')}</dt>
          <dd className={styles.value}>
            <CastingIcon kind={castingKind(entry.castingTime)} />
            {castingTimeText(entry.castingTime)}
          </dd>
        </div>
        <div className={styles.fact}>
          <dt className={styles.hidden}>{t('library.facts.range')}</dt>
          <dd className={styles.value}>
            <SmallIcon>
              <RangeIcon />
            </SmallIcon>
            {entry.range}
          </dd>
        </div>
        <div className={styles.fact}>
          <dt className={styles.hidden}>{t('library.facts.duration')}</dt>
          <dd className={styles.value}>
            <SmallIcon>
              <DurationIcon />
            </SmallIcon>
            {durationText(entry.duration)}
          </dd>
        </div>
        <div className={styles.fact}>
          <dt className={styles.hidden}>{t('library.facts.components')}</dt>
          <dd className={styles.value}>
            <span aria-hidden="true">{components.map((component) => t(`spells.components.${component}`)).join(' ')}</span>
            <span className={styles.hidden}>
              {components.map((component) => t(`library.homebrew.form.${component}`)).join(t('automation.namesSeparator'))}
            </span>
            {marks.map((mark, index) => (
              <Fragment key={mark}>
                {(index > 0 || components.length > 0) && <span className={styles.hidden}>{t('automation.separator')}</span>}
                <SpellMarks marks={[mark]} />
              </Fragment>
            ))}
          </dd>
        </div>
      </dl>
      {effects.length > 0 && (
        <ul className={styles.effects}>
          {effects.map((effect, index) => (
            <li key={index} className={styles.effect}>
              <span className={styles.effectIcon}>{effect.icon !== null && <EffectIconOf icon={effect.icon} />}</span>
              <Parts parts={effect.texts} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
