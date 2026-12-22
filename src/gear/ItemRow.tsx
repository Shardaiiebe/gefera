import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useItemSwitch } from '@/characters/otherChange';
import type { Item } from '@/domain/inventory';
import { useReportError } from '@/errors/useReportError';
import { attuneItem, equipItem } from '@/platform/storage/items';
import { useGearRules } from './gearLibrary';
import { itemWeight, quantityText, waitsForRules, weightText } from './gearView';
import { dismissesRefusal, type LastInput } from './refusalDismissal';
import styles from './ItemRow.module.scss';

export type RegisterControl = (key: string, element: HTMLElement | null) => void;

export interface Attunement {
  limit: number;
  count: number;
}

interface ItemRowProps {
  item: Item;
  // Null where nobody can attune, such as at a place.
  attunement: Attunement | null;
  equip: boolean;
  playValues: boolean;
  register: RegisterControl;
  onEdit: () => void;
  onMove: () => void;
}

export function ItemRow({ item, attunement, equip, playValues, register, onEdit, onMove }: ItemRowProps) {
  const { t } = useTranslation();
  const report = useReportError();
  const reportSwitch = useItemSwitch();
  const rules = useGearRules();
  const { library } = rules;
  const equipWaits = waitsForRules(item, rules, 'equip');
  const otherWaits = waitsForRules(item, rules, 'other');
  const [refusal, setRefusal] = useState<string | null>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const pending = useRef(false);
  const quantity = quantityText(item.quantity);
  const weight = weightText(itemWeight(item));

  // A refusal stays until a tap lands, or the keyboard moves focus, anywhere outside this row.
  useEffect(() => {
    if (refusal === null) {
      return;
    }
    let lastInput: LastInput = 'pointer';
    let timer: ReturnType<typeof setTimeout> | undefined;
    const inside = (event: Event) => event.target instanceof Node && rowRef.current?.contains(event.target) === true;
    function notePointer() {
      lastInput = 'pointer';
    }
    function noteKeyboard() {
      lastInput = 'keyboard';
    }
    function dismissAfterClick(event: Event) {
      if (dismissesRefusal({ type: 'click', inside: inside(event), lastInput })) {
        // Removing the line shifts the page, so the tapped control handles its click first.
        timer = setTimeout(() => {
          setRefusal(null);
        }, 0);
      }
    }
    function dismissOnFocus(event: Event) {
      if (dismissesRefusal({ type: 'focusin', inside: inside(event), lastInput })) {
        setRefusal(null);
      }
    }
    const listeners = [
      ['pointerdown', notePointer],
      ['keydown', noteKeyboard],
      ['click', dismissAfterClick],
      ['focusin', dismissOnFocus],
    ] as const;
    for (const [type, listener] of listeners) {
      document.addEventListener(type, listener, true);
    }
    return () => {
      clearTimeout(timer);
      for (const [type, listener] of listeners) {
        document.removeEventListener(type, listener, true);
      }
    };
  }, [refusal]);

  async function toggleAttunement(current: Attunement) {
    if (pending.current) {
      return;
    }
    pending.current = true;
    setRefusal(null);
    const switched = reportSwitch(item, 'attuned');
    let result: Awaited<ReturnType<typeof attuneItem>>;
    try {
      result = await attuneItem(item.id, !item.attuned, library);
    } catch (error) {
      report(error);
      pending.current = false;
      return;
    }
    pending.current = false;
    if (!result.ok) {
      setRefusal(
        result.reason === 'limit'
          ? t('gear.refusals.limit', { limit: current.limit })
          : t(`gear.refusals.${result.reason}`),
      );
      return;
    }
    switched();
  }

  async function toggleEquipped() {
    if (pending.current) {
      return;
    }
    pending.current = true;
    setRefusal(null);
    const switched = reportSwitch(item, 'equipped');
    let result: Awaited<ReturnType<typeof equipItem>>;
    try {
      result = await equipItem(item.id, !item.equipped, library);
    } catch (error) {
      report(error);
      pending.current = false;
      return;
    }
    pending.current = false;
    if (!result.ok) {
      setRefusal(result.reason === 'archived' ? t('gear.refusals.archived') : t(`equipment.refusals.${result.reason}`));
      return;
    }
    switched();
  }

  return (
    <div ref={rowRef} className={playValues ? styles.tappable : styles.row}>
      <div className={styles.line}>
        <span className={styles.name}>
          {playValues ? (
            <button
              ref={(element) => {
                register(`edit:${item.id}`, element);
              }}
              type="button"
              className={styles.edit}
              aria-label={t('gear.edit', { name: item.name })}
              onClick={onEdit}
            >
              <span className={styles.nameText}>{item.name}</span>
            </button>
          ) : (
            item.name
          )}
        </span>
        {quantity !== null && <span className={styles.detail}>{t('gear.quantity', { quantity })}</span>}
        {weight !== null && <span className={styles.detail}>{t('gear.pounds', { weight })}</span>}
        {item.attuned && <span className={styles.tag}>{t('gear.attunedTag')}</span>}
        {item.equipped && <span className={styles.tag}>{t('equipment.equippedTag')}</span>}
        {playValues && (
          <div className={styles.actions}>
            {equip && (
              <button
                type="button"
                className={styles.action}
                aria-label={t(item.equipped ? 'equipment.unequipLabel' : 'equipment.equipLabel', { name: item.name })}
                aria-disabled={equipWaits ? true : undefined}
                onClick={() => {
                  if (equipWaits) {
                    setRefusal(t('gear.refusals.rulesLoading'));
                  } else {
                    void toggleEquipped();
                  }
                }}
              >
                {t(item.equipped ? 'equipment.unequip' : 'equipment.equip')}
              </button>
            )}
            {item.needsAttunement && attunement !== null && (
              <button
                type="button"
                className={styles.action}
                aria-label={t(item.attuned ? 'gear.unattuneLabel' : 'gear.attuneLabel', { name: item.name })}
                aria-disabled={otherWaits ? true : undefined}
                onClick={() => {
                  if (otherWaits) {
                    setRefusal(t('gear.refusals.rulesLoading'));
                  } else {
                    void toggleAttunement(attunement);
                  }
                }}
              >
                {t(item.attuned ? 'gear.unattune' : 'gear.attune')}
              </button>
            )}
            <button
              ref={(element) => {
                register(`move:${item.id}`, element);
              }}
              type="button"
              className={styles.action}
              aria-label={t('gear.moveLabel', { name: item.name })}
              aria-disabled={otherWaits ? true : undefined}
              onClick={() => {
                if (otherWaits) {
                  setRefusal(t('gear.refusals.rulesLoading'));
                } else {
                  onMove();
                }
              }}
            >
              {t('gear.move')}
            </button>
          </div>
        )}
      </div>
      <p role="status" className={styles.refusal}>
        {refusal}
      </p>
    </div>
  );
}
