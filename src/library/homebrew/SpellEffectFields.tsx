import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { FieldMessage } from '@/characters/FieldMessage';
import {
  blankGrantForm,
  GRANT_PREPARED,
  grantField,
  grantFields,
  grantMoreFilled,
  grantPrefix,
  SPELL_DAMAGE_OF,
  SPELLS_ABILITIES,
  spellBonusTargets,
  type EffectField,
  type FormOf,
  type SpellGrantForm,
} from '@/domain/effectForm';
import { slugOf } from '@/domain/library';
import { PACK_LIMITS, SPELL_SCHOOLS } from '@/domain/pack';
import { DialogField } from '@/gear/DialogField';
import { upperFirst } from '../libraryView';
import type { EffectFieldsProps } from './EffectFields';
import { Check, EnumSelect, MoreFields, useFocusAfter } from './parts';
import { PickButton, PickField } from './PickField';
import { FreeCastsFields } from './FreeCastsFields';
import { PickList } from './PickList';
import { InStateField } from './PlayFields';
import { ValueField, WhenField } from './ValueField';
import styles from './effects.module.scss';
import homebrew from './homebrew.module.scss';

const ADD_SPELL = 'addSpell';
const fromKey = (index: number) => `from.${String(index)}`;

// Rows of spells, each kept as always prepared or known, with free casts and a cast level under its own More.
export function SpellsFields({ form, issues, library, packId, nameOf, register, onChange }: EffectFieldsProps & { form: FormOf<'spells'> }) {
  const { t } = useTranslation();
  const focus = useFocusAfter();
  const limitId = useId();
  const errorId = useId();
  const full = form.grants.length >= PACK_LIMITS.spellsPerEffectMax;
  const issue = issues.spells;
  const addDescribedBy = [full ? limitId : '', issue === undefined ? '' : errorId].filter((id) => id !== '').join(' ');

  function changeRow(index: number, patch: Partial<SpellGrantForm>, cleared: readonly EffectField[] = []) {
    onChange({ ...form, grants: form.grants.map((row, at) => (at === index ? { ...row, ...patch } : row)) }, cleared);
  }

  return (
    <>
      <EnumSelect
        label={t('library.homebrew.effects.form.castingAbility')}
        value={form.ability}
        options={SPELLS_ABILITIES}
        optionLabel={(ability) => (ability === 'spellcasting' ? t('library.homebrew.effects.form.classAbility') : t(`abilities.${ability}`))}
        onChange={(ability) => {
          onChange({ ...form, ability });
        }}
      />
      <fieldset className={homebrew.group}>
        <legend className={homebrew.legend}>{t('library.homebrew.effects.form.spells')}</legend>
        {form.grants.length > 0 && (
          <ul className={homebrew.rows}>
            {form.grants.map((row, index) => {
              const name = nameOf(packId, 'spell', row.spell);
              const fromField = grantField(index, 'from');
              const castLevelField = grantField(index, 'castLevel');
              const moreFields = grantFields(row, index).filter((field) => field !== fromField);
              return (
                <li key={row.spell} className={homebrew.box}>
                  <p className={homebrew.pickedName}>{name}</p>
                  <EnumSelect
                    label={t('library.homebrew.effects.form.prepared')}
                    value={row.prepared}
                    options={GRANT_PREPARED}
                    optionLabel={(prepared) => t(`library.homebrew.effects.form.preparedKinds.${prepared}`)}
                    onChange={(prepared) => {
                      changeRow(index, { prepared });
                    }}
                  />
                  <DialogField
                    label={t('library.homebrew.effects.form.fromLevel')}
                    value={row.from}
                    issue={issues[fromField]}
                    inputMode="numeric"
                    inputRef={(element) => {
                      register(fromField)(element);
                      focus.track(fromKey(index))(element);
                    }}
                    action={
                      <button
                        type="button"
                        className={homebrew.button}
                        aria-label={t('library.homebrew.removeLabel', { name })}
                        onClick={() => {
                          focus.focusNext(ADD_SPELL);
                          onChange(
                            { ...form, grants: form.grants.filter((_, at) => at !== index) },
                            [...form.grants.flatMap(grantFields), 'spells'],
                          );
                        }}
                      >
                        {t('library.homebrew.remove')}
                      </button>
                    }
                    onChange={(from) => {
                      changeRow(index, { from }, [fromField]);
                    }}
                  />
                  <MoreFields refused={moreFields.some((field) => issues[field] !== undefined)} filled={grantMoreFilled(row)}>
                    <Check
                      label={t('library.homebrew.effects.form.freeCasts')}
                      checked={row.freeCasts}
                      onChange={(freeCasts) => {
                        changeRow(index, { freeCasts }, moreFields);
                      }}
                    />
                    {row.freeCasts && (
                      <FreeCastsFields
                        prefix={grantPrefix(index)}
                        form={row}
                        issues={issues}
                        register={register}
                        onChange={(patch, cleared) => {
                          changeRow(index, patch, cleared);
                        }}
                      />
                    )}
                    <DialogField
                      label={t(row.freeCasts ? 'library.homebrew.effects.form.freeCastLevel' : 'library.homebrew.effects.form.atWillLevel')}
                      value={row.castLevel}
                      issue={issues[castLevelField]}
                      inputMode="numeric"
                      inputRef={register(castLevelField)}
                      onChange={(castLevel) => {
                        changeRow(index, { castLevel }, [castLevelField]);
                      }}
                    />
                  </MoreFields>
                </li>
              );
            })}
          </ul>
        )}
        <div className={homebrew.picked}>
          <PickButton
            label={t('library.homebrew.pickers.spell')}
            disabled={full}
            {...(addDescribedBy === '' ? {} : { describedBy: addDescribedBy })}
            picker={{
              library,
              title: t('library.homebrew.pickers.spell'),
              types: ['spell'],
              only: (entry) => !form.grants.some((row) => row.spell === slugOf(entry)),
            }}
            register={(element) => {
              register('spells')(element);
              focus.track(ADD_SPELL)(element);
            }}
            onPick={(entry) => {
              focus.focusNext(fromKey(form.grants.length));
              onChange({ ...form, grants: [...form.grants, blankGrantForm(slugOf(entry), form.ability)] }, ['spells']);
            }}
          />
          {full && (
            <p id={limitId} className={homebrew.none}>
              {t('library.homebrew.atMost', { max: PACK_LIMITS.spellsPerEffectMax })}
            </p>
          )}
        </div>
        {issue !== undefined && <FieldMessage id={errorId} issue={issue} />}
      </fieldset>
    </>
  );
}

// Spells and whole class lists added to the holding class's list; the wrapper takes focus when both are empty on Save.
export function SpellListFields({ form, issues, library, packId, nameOf, register, onChange }: EffectFieldsProps & { form: FormOf<'spellList'> }) {
  const { t } = useTranslation();
  const errorId = useId();
  const issue = issues.spells;

  return (
    <div ref={register('spells')} tabIndex={-1} className={styles.lists} {...(issue === undefined ? {} : { 'aria-describedby': errorId })}>
      <PickList
        legend={t('library.homebrew.effects.form.spells')}
        addLabel={t('library.homebrew.pickers.spell')}
        slugs={form.spells}
        max={PACK_LIMITS.spellListMax}
        picker={{ library, title: t('library.homebrew.pickers.spell'), types: ['spell'] }}
        nameOf={(slug) => nameOf(packId, 'spell', slug)}
        onChange={(spells) => {
          onChange({ ...form, spells }, ['spells']);
        }}
      />
      <PickList
        legend={t('library.homebrew.effects.form.classLists')}
        addLabel={t('library.homebrew.effects.form.addClassList')}
        slugs={form.lists}
        max={PACK_LIMITS.choiceOptionsMax}
        picker={{ library, title: t('library.homebrew.effects.form.addClassList'), types: ['class'] }}
        nameOf={(slug) => nameOf(packId, 'class', slug)}
        onChange={(lists) => {
          onChange({ ...form, lists }, ['spells']);
        }}
      />
      <FieldMessage id={errorId} issue={issue ?? null} />
    </div>
  );
}

// A bonus to cantrip damage, to one spell's or a school's damage, or to spell healing.
export function SpellBonusFields(props: EffectFieldsProps & { form: FormOf<'bonus'> }) {
  const { form, issues, library, packId, nameOf, register, onChange } = props;
  const { t } = useTranslation();

  return (
    <>
      <EnumSelect
        label={t('library.homebrew.effects.form.bonusTo')}
        value={form.to}
        options={spellBonusTargets(form)}
        optionLabel={(to) => t(`automation.states.targets.${to}`)}
        onChange={(to) => {
          onChange({ ...form, to }, ['spell']);
        }}
      />
      {form.to === 'spellDamage' && (
        <>
          <EnumSelect
            label={t('library.homebrew.effects.form.damageOf')}
            value={form.damageOf}
            options={SPELL_DAMAGE_OF}
            optionLabel={(damageOf) => t(`library.homebrew.effects.form.damageOfs.${damageOf}`)}
            onChange={(damageOf) => {
              onChange({ ...form, damageOf }, ['spell']);
            }}
          />
          {form.damageOf === 'spell' ? (
            <PickField
              label={t('library.homebrew.effects.form.spell')}
              name={form.spell === null ? null : nameOf(packId, 'spell', form.spell)}
              picker={{ library, title: t('library.homebrew.effects.pickers.spell'), types: ['spell'] }}
              issue={issues.spell}
              register={register('spell')}
              onPick={(entry) => {
                onChange({ ...form, spell: slugOf(entry) }, ['spell']);
              }}
            />
          ) : (
            <EnumSelect
              label={t('library.homebrew.form.school')}
              value={form.school}
              options={SPELL_SCHOOLS}
              optionLabel={(school) => upperFirst(t(`library.schools.${school}`))}
              onChange={(school) => {
                onChange({ ...form, school });
              }}
            />
          )}
        </>
      )}
      <ValueField
        legend={t('library.homebrew.effects.form.howMuch')}
        form={form.amount}
        issues={issues}
        register={register}
        onChange={(amount, cleared) => {
          onChange({ ...form, amount }, cleared);
        }}
      />
      {form.to === 'spellHealing' && (
        <Check
          label={t('library.homebrew.effects.form.plusSpellLevel')}
          checked={form.plusSpellLevel}
          onChange={(plusSpellLevel) => {
            onChange({ ...form, plusSpellLevel });
          }}
        />
      )}
      <WhenField
        value={form.when}
        variant="holder"
        onChange={(when) => {
          onChange({ ...form, when });
        }}
      />
      <InStateField
        state={form.state}
        props={props}
        onChange={(state, cleared) => {
          onChange({ ...form, state }, cleared);
        }}
      />
    </>
  );
}
