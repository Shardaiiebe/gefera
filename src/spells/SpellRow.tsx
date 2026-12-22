import { memo, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { PlayButton } from '@/characters/PlayButton';
import { RadialIcon, TextBadge } from '@/components/icons/RadialIcon';
import type { Spell } from '@/domain/play';
import { sameRowDetails, type RowDetails } from './spellDetails';
import { SpellDetailsLine } from './SpellDetailsLine';
import { SpellRowMain } from './SpellRowMain';
import { hasPreparedToggle, isSpellMark, sameDrawnSpell, spellTags } from './spellView';
import styles from './SpellRow.module.scss';

export type RegisterControl = (key: string, element: HTMLElement | null) => void;

// Taken by spell id, so the same functions serve every row and a row needn't draw again when the list does.
export interface SpellRowActions {
  view: (id: string) => void;
  edit: (id: string) => void;
  cast: (id: string) => void;
  prepared: (id: string, prepared: boolean) => void;
}

interface SpellRowProps {
  spell: Spell;
  castable: boolean;
  // Why Cast is off, null while it is on.
  castWait: string | null;
  editing: boolean;
  playValues: boolean;
  register: RegisterControl;
  from: string | null;
  readyOutsideClass: boolean;
  // A spell without a library entry gets a plain badge and no details line, and while waiting the badge stays empty.
  details: RowDetails;
  actions: SpellRowActions;
}

export const SpellRow = memo(SpellRowContent, sameRowProps);

function sameRowProps(before: SpellRowProps, after: SpellRowProps): boolean {
  return (
    sameDrawnSpell(before.spell, after.spell) &&
    before.castable === after.castable &&
    before.castWait === after.castWait &&
    before.editing === after.editing &&
    before.playValues === after.playValues &&
    before.register === after.register &&
    before.from === after.from &&
    before.readyOutsideClass === after.readyOutsideClass &&
    sameRowDetails(before.details, after.details) &&
    before.actions === after.actions
  );
}

function SpellRowContent({ spell, castable, castWait, editing, playValues, register, from, readyOutsideClass, details, actions }: SpellRowProps) {
  const { t } = useTranslation();
  const lineId = useId();
  const reasonId = useId();
  const preparedToggle = playValues && hasPreparedToggle(spell);
  const tags = spellTags(spell, preparedToggle, readyOutsideClass);
  const castReason = playValues && castable ? castWait : null;
  const shown = typeof details === 'object' ? details : null;
  const describedBy = [castReason === null ? null : reasonId, shown === null ? null : lineId].filter((id) => id !== null).join(' ');

  return (
    <div className={styles.row}>
      <SpellRowMain
        badge={
          <>
            {details === null && <TextBadge text={String(spell.level)} />}
            {shown !== null && <RadialIcon parts={shown.badge} frame />}
          </>
        }
        name={spell.name}
        openRef={(element) => {
          register(`${editing ? 'edit' : 'view'}:${spell.id}`, element);
        }}
        {...(editing ? { openLabel: t('spells.edit', { name: spell.name }) } : {})}
        onOpen={() => {
          if (editing) {
            actions.edit(spell.id);
          } else {
            actions.view(spell.id);
          }
        }}
        marks={tags.filter(isSpellMark)}
        details={shown === null ? null : <SpellDetailsLine id={lineId} details={shown} />}
      >
        {tags
          .filter((tag) => !isSpellMark(tag))
          .map((tag) => (
            <span key={tag} className={styles.tag}>
              {t(`spells.tags.${tag}`)}
            </span>
          ))}
        {from !== null && <span className={styles.from}>{from}</span>}
      </SpellRowMain>
      {playValues && (preparedToggle || castable) && (
        <div className={styles.actions}>
          {preparedToggle && (
            <label className={styles.prepared}>
              <input
                ref={(element) => {
                  register(`prepared:${spell.id}`, element);
                }}
                type="checkbox"
                checked={spell.prepared}
                aria-label={t('spells.preparedLabel', { name: spell.name })}
                onChange={(event) => {
                  actions.prepared(spell.id, event.target.checked);
                }}
              />
            </label>
          )}
          {castable && (
            <PlayButton
              buttonRef={(element) => {
                register(`cast:${spell.id}`, element);
              }}
              className={styles.action}
              label={t('spells.castLabel', { name: spell.name })}
              off={castReason !== null}
              {...(describedBy === '' ? {} : { describedBy })}
              onPress={() => {
                actions.cast(spell.id);
              }}
            >
              {t('spells.cast')}
            </PlayButton>
          )}
        </div>
      )}
      {castReason !== null && (
        <p id={reasonId} className={styles.reason}>
          {castReason}
        </p>
      )}
    </div>
  );
}
