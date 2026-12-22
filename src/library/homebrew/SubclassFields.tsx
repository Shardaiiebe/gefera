import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { FieldMessage } from '@/characters/FieldMessage';
import {
  alwaysField,
  ALWAYS_PREPARED_MAX,
  EXPANDED_MAX,
  subclassClassOffers,
  type HomebrewField,
  type SubclassHomebrewForm,
} from '@/domain/homebrewForm';
import { slugOf } from '@/domain/library';
import { DialogField } from '@/gear/DialogField';
import { useFocusAfter, type Cleared, type FieldsProps } from './parts';
import { PickButton, PickField } from './PickField';
import { PickList } from './PickList';
import { SpellcastingFields } from './SpellcastingFields';
import styles from './homebrew.module.scss';

export function SubclassFields({ form, onChange, ...shared }: FieldsProps<SubclassHomebrewForm>) {
  const { t } = useTranslation();
  const focus = useFocusAfter();
  const limitId = useId();
  const issueId = useId();
  const { issues, library, packId, nameOf, register } = shared;
  const rowFields: HomebrewField[] = form.alwaysPrepared.map((_, index) => alwaysField(index));
  const full = form.alwaysPrepared.length >= ALWAYS_PREPARED_MAX;
  const addDescribedBy = [full ? limitId : '', issues['always.add'] === undefined ? '' : issueId].filter((id) => id !== '').join(' ');

  function change(patch: Partial<SubclassHomebrewForm>, cleared?: Cleared) {
    onChange({ ...form, ...patch }, cleared);
  }

  return (
    <>
      <DialogField
        label={t('library.homebrew.form.fullName')}
        value={form.title}
        issue={issues.title}
        inputRef={register('title')}
        onChange={(title) => {
          change({ title }, 'title');
        }}
      />
      <PickField
        label={t('library.homebrew.form.subclassOf')}
        name={form.class === null ? null : nameOf(packId, 'class', form.class)}
        picker={{ library, title: t('library.homebrew.pickers.class'), types: ['class'], only: subclassClassOffers(library.entries) }}
        empty={t('library.homebrew.noOwners.class')}
        issue={issues.ownerClass}
        register={register('ownerClass')}
        onPick={(entry) => {
          change({ class: slugOf(entry) }, 'ownerClass');
        }}
      />
      <SpellcastingFields
        form={form.spellcasting}
        variant="subclass"
        ownSlug={form.class}
        onChange={(spellcasting, cleared) => {
          change({ spellcasting }, cleared);
        }}
        {...shared}
      />
      <fieldset className={styles.group}>
        <legend className={styles.legend}>{t('library.homebrew.form.alwaysPrepared')}</legend>
        {form.alwaysPrepared.length > 0 && (
          <ul className={styles.rows}>
            {form.alwaysPrepared.map((row, index) => {
              const field = alwaysField(index);
              const name = nameOf(packId, 'spell', row.spell);
              return (
                <li key={row.spell} className={styles.box}>
                  <p className={styles.pickedName}>{name}</p>
                  <DialogField
                    label={t('library.homebrew.form.fromLevel')}
                    value={row.from}
                    issue={issues[field]}
                    inputMode="numeric"
                    inputRef={(element) => {
                      register(field)(element);
                      focus.track(field)(element);
                    }}
                    action={
                      <button
                        type="button"
                        className={styles.button}
                        aria-label={t('library.homebrew.removeLabel', { name })}
                        onClick={() => {
                          focus.focusNext('addAlways');
                          change({ alwaysPrepared: form.alwaysPrepared.filter((_, at) => at !== index) }, rowFields);
                        }}
                      >
                        {t('library.homebrew.remove')}
                      </button>
                    }
                    onChange={(from) => {
                      change({ alwaysPrepared: form.alwaysPrepared.map((each, at) => (at === index ? { ...each, from } : each)) }, field);
                    }}
                  />
                </li>
              );
            })}
          </ul>
        )}
        <div className={styles.picked}>
          <PickButton
            label={t('library.homebrew.pickers.spell')}
            disabled={full}
            {...(addDescribedBy === '' ? {} : { describedBy: addDescribedBy })}
            picker={{
              library,
              title: t('library.homebrew.pickers.spell'),
              types: ['spell'],
              only: (entry) => !form.alwaysPrepared.some((row) => row.spell === slugOf(entry)),
            }}
            register={(element) => {
              register('always.add')(element);
              focus.track('addAlways')(element);
            }}
            onPick={(entry) => {
              focus.focusNext(alwaysField(form.alwaysPrepared.length));
              change({ alwaysPrepared: [...form.alwaysPrepared, { spell: slugOf(entry), from: '1' }] });
            }}
          />
          {full && <p id={limitId} className={styles.none}>{t('library.homebrew.atMost', { max: ALWAYS_PREPARED_MAX })}</p>}
          {issues['always.add'] !== undefined && <FieldMessage id={issueId} issue={issues['always.add']} />}
        </div>
      </fieldset>
      <PickList
        legend={t('library.homebrew.form.expanded')}
        addLabel={t('library.homebrew.pickers.spell')}
        slugs={form.expanded}
        max={EXPANDED_MAX}
        picker={{ library, title: t('library.homebrew.pickers.spell'), types: ['spell'] }}
        nameOf={(slug) => nameOf(packId, 'spell', slug)}
        onChange={(expanded) => {
          change({ expanded });
        }}
      />
    </>
  );
}
