import { useTranslation } from 'react-i18next';
import { EQUIPMENT_CATEGORIES, WEAPON_CLASSES } from '@/domain/effects';
import {
  blankChoice,
  blankOption,
  blankPiece,
  choiceField,
  EQUIPMENT_ROWS_LIMIT,
  equipmentFields,
  equipmentFilled,
  fixedField,
  hasIssue,
  PIECE_KINDS,
  WEAPON_RANGES,
  type ChoiceForm,
  type EquipmentForm,
  type HomebrewField,
  type OptionForm,
  type PieceForm,
} from '@/domain/homebrewForm';
import { slugOf } from '@/domain/library';
import { DialogField } from '@/gear/DialogField';
import { AddButton, EnumSelect, FoldingBox, useFocusAfter, type Cleared, type FieldsProps } from './parts';
import { PickField } from './PickField';
import styles from './homebrew.module.scss';

type Part = 'item' | 'quantity' | 'name';

type Shared = Pick<FieldsProps<never>, 'issues' | 'library' | 'packId' | 'nameOf' | 'register'>;

interface EquipmentFieldsProps extends Shared {
  form: EquipmentForm;
  onChange: (form: EquipmentForm, cleared?: Cleared) => void;
}

const replaced = <T,>(list: readonly T[], index: number, next: T): T[] => list.map((value, at) => (at === index ? next : value));
const without = <T,>(list: readonly T[], index: number): T[] => list.filter((_, at) => at !== index);

// The fixed pieces everyone gets, then the choices: options to pick one of, each one piece or a bundle of pieces.
export function EquipmentFields({ form, onChange, ...shared }: EquipmentFieldsProps) {
  const { t } = useTranslation();
  const focus = useFocusAfter();
  const allFields = equipmentFields(form);

  function changeChoice(index: number, choice: ChoiceForm, cleared?: Cleared) {
    onChange({ ...form, choices: replaced(form.choices, index, choice) }, cleared);
  }

  function changeOption(c: number, o: number, option: OptionForm, cleared?: Cleared) {
    const choice = form.choices[c];
    if (choice !== undefined) {
      changeChoice(c, { ...choice, options: replaced(choice.options, o, option) }, cleared);
    }
  }

  return (
    <FoldingBox title={t('library.homebrew.form.equipment')} refused={hasIssue(shared.issues, allFields)} filled={equipmentFilled(form)}>
      <fieldset className={styles.group}>
        <legend className={styles.legend}>{t('library.homebrew.form.everyoneGets')}</legend>
        {form.fixed.length > 0 && (
          <ul className={styles.rows}>
            {form.fixed.map((piece, index) => (
              <li key={`fixed.${String(index)}`} className={styles.box}>
                <PieceFields
                  piece={piece}
                  field={(part) => fixedField(index, part)}
                  kindRef={focus.track(`fixed.${String(index)}`)}
                  onChange={(next, cleared) => {
                    onChange({ ...form, fixed: replaced(form.fixed, index, next) }, cleared);
                  }}
                  onRemove={() => {
                    focus.focusNext('addFixed');
                    onChange({ ...form, fixed: without(form.fixed, index) }, allFields);
                  }}
                  {...shared}
                />
              </li>
            ))}
          </ul>
        )}
        <AddButton
          label={t('library.homebrew.form.addEquipment')}
          count={form.fixed.length}
          max={EQUIPMENT_ROWS_LIMIT}
          buttonRef={focus.track('addFixed')}
          onAdd={() => {
            focus.focusNext(`fixed.${String(form.fixed.length)}`);
            onChange({ ...form, fixed: [...form.fixed, blankPiece('item')] });
          }}
        />
      </fieldset>
      <fieldset className={styles.group}>
        <legend className={styles.legend}>{t('library.homebrew.form.choices')}</legend>
        {form.choices.length > 0 && (
          <ul className={styles.rows}>
            {form.choices.map((choice, c) => (
              <li key={`choice.${String(c)}`}>
                <fieldset className={styles.box}>
                  <legend className={styles.boxLegend}>{t('library.homebrew.form.choiceNumber', { number: c + 1 })}</legend>
                  {choice.options.map((option, o) => (
                    <fieldset key={`option.${String(o)}`} className={styles.group}>
                      <legend className={styles.legend}>{t('library.homebrew.form.optionNumber', { number: o + 1 })}</legend>
                      <ul className={styles.rows}>
                        {option.pieces.map((piece, p) => (
                          <li key={`piece.${String(p)}`} className={styles.box}>
                            <PieceFields
                              piece={piece}
                              field={(part) => choiceField(c, o, p, part)}
                              kindRef={focus.track(`${String(c)}.${String(o)}.${String(p)}`)}
                              onChange={(next, cleared) => {
                                changeOption(c, o, { pieces: replaced(option.pieces, p, next) }, cleared);
                              }}
                              {...(option.pieces.length > 1
                                ? {
                                    onRemove: () => {
                                      focus.focusNext(`addPiece.${String(c)}.${String(o)}`);
                                      changeOption(c, o, { pieces: without(option.pieces, p) }, allFields);
                                    },
                                  }
                                : {})}
                              {...shared}
                            />
                          </li>
                        ))}
                      </ul>
                      <div className={styles.picked}>
                        <AddButton
                          label={t('library.homebrew.form.addToOption')}
                          count={option.pieces.length}
                          max={EQUIPMENT_ROWS_LIMIT}
                          buttonRef={focus.track(`addPiece.${String(c)}.${String(o)}`)}
                          onAdd={() => {
                            focus.focusNext(`${String(c)}.${String(o)}.${String(option.pieces.length)}`);
                            changeOption(c, o, { pieces: [...option.pieces, blankPiece('item')] });
                          }}
                        />
                        {choice.options.length > 1 && (
                          <button
                            type="button"
                            className={styles.button}
                            onClick={() => {
                              focus.focusNext(`addOption.${String(c)}`);
                              changeChoice(c, { ...choice, options: without(choice.options, o) }, allFields);
                            }}
                          >
                            {t('library.homebrew.form.removeOption', { number: o + 1 })}
                          </button>
                        )}
                      </div>
                    </fieldset>
                  ))}
                  <div className={styles.picked}>
                    <AddButton
                      label={t('library.homebrew.form.addOption')}
                      count={choice.options.length}
                      max={EQUIPMENT_ROWS_LIMIT}
                      buttonRef={focus.track(`addOption.${String(c)}`)}
                      onAdd={() => {
                        focus.focusNext(`${String(c)}.${String(choice.options.length)}.0`);
                        changeChoice(c, { ...choice, options: [...choice.options, blankOption()] });
                      }}
                    />
                    <button
                      type="button"
                      className={styles.button}
                      onClick={() => {
                        focus.focusNext('addChoice');
                        onChange({ ...form, choices: without(form.choices, c) }, allFields);
                      }}
                    >
                      {t('library.homebrew.form.removeChoice', { number: c + 1 })}
                    </button>
                  </div>
                </fieldset>
              </li>
            ))}
          </ul>
        )}
        <AddButton
          label={t('library.homebrew.form.addChoice')}
          count={form.choices.length}
          max={EQUIPMENT_ROWS_LIMIT}
          buttonRef={focus.track('addChoice')}
          onAdd={() => {
            focus.focusNext(`${String(form.choices.length)}.0.0`);
            onChange({ ...form, choices: [...form.choices, blankChoice()] });
          }}
        />
      </fieldset>
    </FoldingBox>
  );
}

interface PieceFieldsProps extends Shared {
  piece: PieceForm;
  field: (part: Part) => HomebrewField;
  kindRef: (element: HTMLElement | null) => void;
  onChange: (piece: PieceForm, cleared?: Cleared) => void;
  onRemove?: () => void;
}

function PieceFields({ piece, field, kindRef, issues, library, packId, nameOf, register, onChange, onRemove }: PieceFieldsProps) {
  const { t } = useTranslation();
  const itemName = (slug: string) => nameOf.found(packId, 'item', slug) ?? nameOf(packId, 'tool', slug);

  function shownName(): string {
    switch (piece.kind) {
      case 'item':
        return piece.item === null ? t('library.homebrew.form.item') : itemName(piece.item);
      case 'weapon':
        return piece.range === ''
          ? t(`creationRules.anyWeapon.${piece.weapon}`)
          : t(`creationRules.anyRangedWeapon.${piece.weapon}.${piece.range}`);
      case 'category':
        return t(`creationRules.equipmentCategories.${piece.category}`);
      case 'text':
        return piece.name.trim() === '' ? t('library.homebrew.form.equipmentName') : piece.name.trim();
    }
  }

  const quantity = (current: string, change: (quantity: string) => void) => (
    <DialogField
      label={t('library.homebrew.form.quantity')}
      value={current}
      issue={issues[field('quantity')]}
      inputMode="numeric"
      inputRef={register(field('quantity'))}
      onChange={(next) => {
        change(next);
      }}
    />
  );

  return (
    <>
      <EnumSelect
        label={t('library.homebrew.form.pieceKind')}
        value={piece.kind}
        options={PIECE_KINDS}
        optionLabel={(kind) => t(`library.homebrew.pieceKinds.${kind}`)}
        selectRef={kindRef}
        onChange={(kind) => {
          if (kind !== piece.kind) {
            onChange(blankPiece(kind), [field('item'), field('quantity'), field('name')]);
          }
        }}
      />
      {piece.kind === 'item' && (
        <>
          <PickField
            label={t('library.homebrew.form.item')}
            name={piece.item === null ? null : itemName(piece.item)}
            picker={{ library, title: t('library.homebrew.pickers.equipmentItem'), types: ['item', 'tool'] }}
            issue={issues[field('item')]}
            register={register(field('item'))}
            onPick={(entry) => {
              onChange({ ...piece, item: slugOf(entry) }, field('item'));
            }}
          />
          {quantity(piece.quantity, (next) => {
            onChange({ ...piece, quantity: next }, field('quantity'));
          })}
        </>
      )}
      {piece.kind === 'weapon' && (
        <>
          <div className={styles.pair}>
            <EnumSelect
              label={t('library.homebrew.form.weaponKind')}
              value={piece.weapon}
              options={WEAPON_CLASSES}
              optionLabel={(weapon) => t(`library.homebrew.weaponKinds.${weapon}`)}
              onChange={(weapon) => {
                onChange({ ...piece, weapon });
              }}
            />
            <EnumSelect
              label={t('library.homebrew.form.weaponRange')}
              value={piece.range}
              options={WEAPON_RANGES}
              optionLabel={(range) => t(`library.homebrew.weaponRanges.${range === '' ? 'any' : range}`)}
              onChange={(range) => {
                onChange({ ...piece, range });
              }}
            />
          </div>
          {quantity(piece.quantity, (next) => {
            onChange({ ...piece, quantity: next }, field('quantity'));
          })}
        </>
      )}
      {piece.kind === 'category' && (
        <EnumSelect
          label={t('library.homebrew.form.category')}
          value={piece.category}
          options={EQUIPMENT_CATEGORIES}
          optionLabel={(category) => t(`creationRules.equipmentCategories.${category}`)}
          onChange={(category) => {
            onChange({ ...piece, category });
          }}
        />
      )}
      {piece.kind === 'text' && (
        <DialogField
          label={t('library.homebrew.form.equipmentName')}
          value={piece.name}
          issue={issues[field('name')]}
          inputRef={register(field('name'))}
          onChange={(name) => {
            onChange({ ...piece, name }, field('name'));
          }}
        />
      )}
      {onRemove !== undefined && (
        <div className={styles.picked}>
          <button
            type="button"
            className={styles.button}
            aria-label={t('library.homebrew.removeLabel', { name: shownName() })}
            onClick={onRemove}
          >
            {t('library.homebrew.remove')}
          </button>
        </div>
      )}
    </>
  );
}
