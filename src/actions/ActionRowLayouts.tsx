import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { RadialIcon } from '@/components/icons/RadialIcon';
import type { Spell } from '@/domain/play';
import { damageTypeNames, type SpellDetails } from '@/spells/spellDetails';
import { DetailsItems, RangeItem, SpellDetailsLine } from '@/spells/SpellDetailsLine';
import { SpellRowMain } from '@/spells/SpellRowMain';
import { isSpellMark, spellTags } from '@/spells/spellView';
import { damageParts, unknownDamageText } from '@/spells/spellVisual';
import type { AttackDetails } from './actionsView';
import styles from './ActionRowLayouts.module.scss';

interface SpellActionRowProps {
  name: string;
  spell: Spell;
  // 0 is a cantrip, which shows no level square.
  level: number;
  details: SpellDetails | null;
  // The free uses left, "1 free left".
  free: readonly string[];
  lineId: string;
  nameRef: (button: HTMLButtonElement | null) => void;
  onView: () => void;
  buttons: ReactNode;
  children: ReactNode;
}

export function SpellActionRow({ name, spell, level, details, free, lineId, nameRef, onView, buttons, children }: SpellActionRowProps) {
  return (
    <li className={styles.spellRow}>
      <SpellRowMain
        badge={details !== null && <RadialIcon parts={details.badge} frame />}
        name={name}
        openRef={nameRef}
        onOpen={onView}
        marks={spellTags(spell, true).filter(isSpellMark)}
        details={details === null ? null : <SpellDetailsLine id={lineId} details={details} castingTime={false} level={level === 0 ? null : level} free={free} />}
      />
      {buttons !== null && <div className={styles.actions}>{buttons}</div>}
      {children}
    </li>
  );
}

interface WeaponAttackRowProps {
  name: string;
  details: AttackDetails;
  buttons: ReactNode;
}

export function WeaponAttackRow({ name, details, buttons }: WeaponAttackRowProps) {
  const { t } = useTranslation();
  const { toHit, damage, distances, rest } = details;
  const otherType = damage === null ? null : unknownDamageText(damage.types, damage.typeText);
  return (
    <li className={styles.attackRow}>
      <div className={styles.main}>
        <span className={styles.badge}>{damage !== null && <RadialIcon parts={damageParts(damage.types)} frame />}</span>
        <div className={styles.head}>
          <span className={styles.name}>{name}</span>
        </div>
        <div className={styles.details}>
          <DetailsItems
            items={[
              { key: 'toHit', content: toHit },
              ...(damage === null
                ? []
                : [
                    {
                      key: 'damage',
                      content: (
                        <>
                          <RadialIcon parts={damageParts(damage.types)} />
                          {damage.amount}
                          {otherType === null ? (
                            <span className={styles.hidden}> {damage.types.length === 0 ? damage.typeText : damageTypeNames(damage.types, t)}</span>
                          ) : (
                            <span> {otherType}</span>
                          )}
                        </>
                      ),
                    },
                  ]),
              ...distances.map((distance) => ({
                key: distance.kind,
                content: <RangeItem label={distance.kind === 'range' ? t('library.facts.range') : null} text={distance.text} />,
              })),
              ...rest.map((text, index) => ({ key: `rest:${String(index)}`, content: text })),
            ]}
          />
        </div>
      </div>
      {buttons !== null && <div className={styles.actions}>{buttons}</div>}
    </li>
  );
}
