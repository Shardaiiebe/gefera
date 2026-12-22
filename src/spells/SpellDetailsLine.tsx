import type { TFunction } from 'i18next';
import { Fragment, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionIcon, BonusActionIcon, LongerCastIcon, RangeIcon, ReactionIcon } from '@/components/icons/icons';
import { RadialIcon } from '@/components/icons/RadialIcon';
import { checkText, damageTypeNames, shortRangeText, type SpellDetailItem, type SpellDetails } from './spellDetails';
import { countText, spellAmountText } from './spellLineText';
import type { SpellMark } from './spellView';
import { conditionPart, damageParts, HEALING_PART, TEMP_HP_PART, type CastingKind } from './spellVisual';
import styles from './SpellDetailsLine.module.scss';

const CASTING_ICONS = { action: ActionIcon, bonus: BonusActionIcon, reaction: ReactionIcon, longer: LongerCastIcon } as const;

// A line icon at the small size of a details line.
export function SmallIcon({ children }: { children: ReactNode }) {
  return <span className={styles.symbol}>{children}</span>;
}

export function CastingIcon({ kind }: { kind: CastingKind }) {
  const Icon = CASTING_ICONS[kind];
  return (
    <SmallIcon>
      <Icon />
    </SmallIcon>
  );
}

export function SpellMarks({ marks }: { marks: readonly SpellMark[] }) {
  const { t } = useTranslation();
  return marks.map((mark) => (
    <span key={mark} className={styles.mark}>
      <span aria-hidden="true">{t(`spells.marks.${mark}`)}</span>
      <span className={styles.hidden}>{t(`spells.tags.${mark}`)}</span>
    </span>
  ));
}

function itemContent(item: SpellDetailItem, t: TFunction): ReactNode {
  switch (item.kind) {
    case 'check':
      return checkText(item.check, t);
    case 'count':
      return countText(item.noun, item.amount, t);
    case 'damage':
      return (
        <>
          <RadialIcon parts={damageParts(item.types)} />
          {spellAmountText(item.dice, item.modifier, item.plusModifier, t)}
          {item.otherType === null ? <span className={styles.hidden}> {damageTypeNames(item.types, t)}</span> : <span> {item.otherType}</span>}
        </>
      );
    case 'heal':
      return (
        <>
          <RadialIcon parts={[item.heal === 'temporary' ? TEMP_HP_PART : HEALING_PART]} />
          <span>
            {spellAmountText(item.dice, item.modifier, item.plusModifier, t)}
            {item.heal === 'temporary' && <span aria-hidden="true"> {t('spells.details.temp')}</span>}
          </span>
          <span className={styles.hidden}> {t(`spells.details.heal.${item.heal}`)}</span>
        </>
      );
    case 'condition':
      return (
        <>
          <RadialIcon parts={[conditionPart(item.condition)]} />
          {t(`conditions.names.${item.condition}`)}
        </>
      );
  }
}

// The spell level as a small filled square, read out as "Level 3".
function LevelSquare({ level }: { level: number }) {
  const { t } = useTranslation();
  return (
    <>
      <span className={styles.level} aria-hidden="true">
        {level}
      </span>
      <span className={styles.hidden}>{t('spells.level', { level })}</span>
    </>
  );
}

// Items of a details line, each wrapping on its own, with a separator read out between them.
export function DetailsItems({ id, items }: { id?: string; items: readonly { key: string; content: ReactNode }[] }) {
  const { t } = useTranslation();
  return (
    <p id={id} className={styles.details}>
      {items.map((item, index) => (
        <Fragment key={item.key}>
          {index > 0 && <span className={styles.hidden}>{t('automation.separator')}</span>}
          <span className={styles.item}>{item.content}</span>
        </Fragment>
      ))}
    </p>
  );
}

export function RangeItem({ label, text }: { label: string | null; text: string }) {
  return (
    <>
      <SmallIcon>
        <RangeIcon />
      </SmallIcon>
      {label !== null && <span className={styles.hidden}>{label} </span>}
      {text}
    </>
  );
}

interface SpellDetailsLineProps {
  id: string;
  details: SpellDetails;
  // Without the casting time symbol where a heading already gives it.
  castingTime?: boolean;
  // The level of a spell that uses a slot, shown first.
  level?: number | null;
  // The free uses left, after the level.
  free?: readonly string[];
}

// The muted line under a spell row's name: casting time, the spell's line as icons and short texts, and range.
export function SpellDetailsLine({ id, details, castingTime = true, level = null, free = [] }: SpellDetailsLineProps) {
  const { t } = useTranslation();
  const { cast, items, range } = details;

  return (
    <DetailsItems
      id={id}
      items={[
        ...(level === null ? [] : [{ key: 'level', content: <LevelSquare level={level} /> }]),
        ...free.map((text, index) => ({ key: `free:${String(index)}`, content: text })),
        ...(castingTime
          ? [
              {
                key: 'cast',
                content: (
                  <>
                    <CastingIcon kind={cast} />
                    <span className={styles.hidden}>{t(`spells.details.cast.${cast}`)}</span>
                  </>
                ),
              },
            ]
          : []),
        ...items.map((item, index) => ({ key: String(index), content: itemContent(item, t) })),
        { key: 'range', content: <RangeItem label={t('library.facts.range')} text={shortRangeText(range, t)} /> },
      ]}
    />
  );
}
