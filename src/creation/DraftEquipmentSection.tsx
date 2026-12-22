import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Section } from '@/characters/Section';
import { ValidatedField } from '@/characters/ValidatedField';
import { FillRoll } from '@/dice/FillRoll';
import { performTimesRoll } from '@/dice/roller';
import { BUILD_LIMITS } from '@/domain/character';
import { parseNumberField } from '@/domain/characterInput';
import { categoryQuantity, equipmentPickKey, equipmentSlot, optionPieces } from '@/domain/draft';
import type { EquipmentOption, EquipmentPiece } from '@/domain/effects';
import { slugOf } from '@/domain/library';
import type { LibraryEntryOf } from '@/domain/pack';
import { startingGoldPlan } from '@/rules/otherRolls';
import { equipmentOptionText, equipmentPieceText, startingGoldText } from './creationText';
import { categoryOffers, categoryTypes, focusKindKeep, withEquipmentChoice, withItemPick, withStartingGold } from './draftBuild';
import type { BuildPartProps } from './draftTypes';
import { PickButton } from './PickButton';
import styles from './DraftBuild.module.scss';

type EquipmentProps = BuildPartProps & { classEntry: LibraryEntryOf<'class'> };

type CategoryPiece = Extract<EquipmentPiece, { kind: 'category' }>;

// Starting gold replaces the class and background equipment and coins (SRD 5.1 Backgrounds > Equipment).
export function DraftEquipmentSection({ draft, build, rules, saveBuild, classEntry }: EquipmentProps) {
  const { t } = useTranslation();
  const takeName = useId();
  const { startingEquipment, startingGold } = classEntry.entry.progression;
  const gold = build.startingGold;
  const goldRoll = startingGold === null ? null : startingGoldPlan(startingGold);

  return (
    <Section title={t('creationRules.equipment')}>
      <fieldset className={styles.group}>
        <legend className={styles.legend}>{t('creationRules.equipmentOrGold')}</legend>
        <div className={styles.checks}>
          <label className={styles.check}>
            <input
              type="radio"
              name={takeName}
              checked={gold === null}
              onChange={() => {
                saveBuild(withStartingGold(build, null));
              }}
            />
            {t('creationRules.takeEquipment')}
          </label>
          <label className={styles.check}>
            <input
              type="radio"
              name={takeName}
              checked={gold !== null}
              onChange={() => {
                saveBuild(withStartingGold(build, 0));
              }}
            />
            {t('creationRules.takeGold')}
          </label>
        </div>
      </fieldset>
      {gold === null ? (
        <>
          {startingEquipment.fixed.length > 0 && (
            <div className={styles.group}>
              <h3 className={styles.subheading}>{t('creationRules.fixedEquipment')}</h3>
              <ul className={styles.rows}>
                {startingEquipment.fixed.map((option, index) =>
                  option.kind === 'category' ? null : (
                    <li key={equipmentSlot('fixed', index, 0)} className={styles.row}>
                      <span className={styles.rowText}>{equipmentOptionText(option, rules.library, t)}</span>
                    </li>
                  ),
                )}
              </ul>
              {startingEquipment.fixed.map((option, index) => (
                <CategoryPicks key={equipmentSlot('fixed', index, 0)} group="fixed" index={index} option={option} {...{ draft, build, rules, saveBuild, classEntry }} />
              ))}
            </div>
          )}
          {startingEquipment.choices.map((choice, number) => (
            <EquipmentChoice key={choice.id} choiceId={choice.id} number={number + 1} options={choice.options} {...{ draft, build, rules, saveBuild, classEntry }} />
          ))}
        </>
      ) : (
        <div className={styles.group}>
          <div className={styles.fields}>
            <ValidatedField
              numeric
              label={t('creationRules.gold')}
              savedText={String(gold)}
              parse={(text) => parseNumberField(text, BUILD_LIMITS.startingGold)}
              onValid={(value) => {
                saveBuild(withStartingGold(build, value));
              }}
              action={
                goldRoll === null ? undefined : (
                  <FillRoll
                    name={t('rolls.fill.startingGold')}
                    onRoll={() => {
                      const entry = performTimesRoll(goldRoll.parts, goldRoll.label);
                      saveBuild(withStartingGold(build, entry.outcome.total));
                      return entry;
                    }}
                  />
                )
              }
            />
          </div>
          {startingGold !== null && <p className={styles.muted}>{startingGoldText(startingGold, t)}</p>}
          <p className={styles.muted}>{t('creationRules.goldReplaces')}</p>
        </div>
      )}
    </Section>
  );
}

type PickProps = Pick<EquipmentProps, 'draft' | 'build' | 'rules' | 'saveBuild' | 'classEntry'>;

function EquipmentChoice({ choiceId, number, options, ...props }: PickProps & { choiceId: string; number: number; options: readonly EquipmentOption[] }) {
  const { t } = useTranslation();
  const radioName = useId();
  const { build, rules, saveBuild, classEntry } = props;
  const chosen = build.equipmentChoices[choiceId];
  const option = chosen === undefined ? undefined : options[chosen];

  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>{t('creationRules.equipmentChoice', { number })}</legend>
      <div className={styles.checks}>
        {options.map((each, index) => (
          <label key={equipmentSlot(choiceId, index, 0)} className={styles.check}>
            <input
              type="radio"
              name={radioName}
              checked={chosen === index}
              onChange={() => {
                saveBuild(withEquipmentChoice(build, classEntry.id, choiceId, index));
              }}
            />
            {equipmentOptionText(each, rules.library, t)}
          </label>
        ))}
      </div>
      {chosen !== undefined && option !== undefined && <CategoryPicks group={choiceId} index={chosen} option={option} {...props} />}
    </fieldset>
  );
}

// A category piece ("any simple weapon") gets its item from the library.
function CategoryPicks({ group, index, option, ...props }: PickProps & { group: string; index: number; option: EquipmentOption }) {
  return optionPieces(option).map((piece, pieceIndex) => {
    const slot = equipmentSlot(group, index, pieceIndex);
    return piece.kind === 'category' ? <CategoryRows key={slot} slot={slot} piece={piece} {...props} /> : null;
  });
}

// One row per item of the piece's quantity ("two martial weapons"), picked in order: only the first empty row can pick.
function CategoryRows({ slot, piece, draft, build, rules, saveBuild, classEntry }: PickProps & { slot: string; piece: CategoryPiece }) {
  const { t } = useTranslation();
  const categoryId = useId();
  const key = equipmentPickKey(classEntry.id, slot);
  const picks = build.picks[key] ?? [];
  const category = equipmentPieceText(piece, rules.library, t);
  const focusKeep = focusKindKeep(piece);

  return (
    <div className={styles.group}>
      <p id={categoryId} className={styles.rowText}>
        {category}
      </p>
      {Array.from({ length: categoryQuantity(piece) }, (_, at) => {
        const picked = picks[at];
        const entry = picked === undefined ? undefined : (rules.library.bySlug('item', picked) ?? rules.library.bySlug('tool', picked));
        return (
          <div key={at} className={styles.row}>
            <span className={styles.muted}>{entry === undefined ? t('creationRules.notPicked') : entry.entry.name}</span>
            {at <= picks.length && (
              <PickButton
                campaignId={draft.campaignId}
                label={entry === undefined ? t('creationRules.pickItem') : t('creationRules.changeItem')}
                title={t('creationRules.pickItemTitle', { category })}
                types={categoryTypes(piece)}
                only={(candidate) => categoryOffers(piece, candidate)}
                narrow={focusKeep === null ? undefined : { label: t('creationRules.allFocusItems'), keep: focusKeep }}
                describedBy={categoryId}
                onPick={(candidate) => {
                  saveBuild(withItemPick(build, key, at, slugOf(candidate)));
                }}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
