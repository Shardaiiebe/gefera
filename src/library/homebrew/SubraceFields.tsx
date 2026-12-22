import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { FieldMessage } from '@/characters/FieldMessage';
import { parentOffer, replaceableAbove, REPLACES_MAX, type SubraceHomebrewForm } from '@/domain/homebrewForm';
import { slugOf } from '@/domain/library';
import { Check, toggled, type Cleared, type FieldsProps } from './parts';
import { PickField } from './PickField';
import { SizeSelect } from './RaceFields';
import styles from './homebrew.module.scss';

const PARENT_TYPES = ['race', 'subrace'] as const;

export function SubraceFields({ form, issues, library, packId, slug, nameOf, register, onChange }: FieldsProps<SubraceHomebrewForm>) {
  const { t } = useTranslation();
  const limitId = useId();
  const errorId = useId();
  const { parent } = form;
  const { kinds, traits } =
    parent === null
      ? { kinds: [], traits: [] }
      : replaceableAbove(library.entries, packId, parent, { effects: form.replacesEffects, features: form.replacesFeatures });
  const full = form.replacesFeatures.length >= REPLACES_MAX;
  const traitsIssue = issues.replacesFeatures ?? null;

  function change(patch: Partial<SubraceHomebrewForm>, cleared?: Cleared) {
    onChange({ ...form, ...patch }, cleared);
  }

  return (
    <>
      <PickField
        label={t('library.homebrew.form.parent')}
        name={parent === null ? null : nameOf(packId, parent.type, parent.slug)}
        picker={{ library, title: t('library.homebrew.pickers.parent'), types: PARENT_TYPES, only: parentOffer(library.entries, slug) }}
        issue={issues.parent}
        register={register('parent')}
        onPick={(entry) => {
          const type = PARENT_TYPES.find((candidate) => candidate === entry.type);
          if (type !== undefined) {
            change({ parent: { type, slug: slugOf(entry) }, replacesEffects: [], replacesFeatures: [] }, ['replacesFeatures', 'parent']);
          }
        }}
      />
      <SizeSelect
        value={form.size}
        none={t('library.homebrew.form.sameAsRace')}
        onChange={(size) => {
          change({ size });
        }}
      />
      {parent !== null && (
        <>
          <fieldset className={styles.group}>
            <legend className={styles.legend}>{t('library.homebrew.form.replacesEffects')}</legend>
            {kinds.length === 0 ? (
              <p className={styles.none}>{t('library.homebrew.form.noEffectsToReplace')}</p>
            ) : (
              kinds.map((kind) => (
                <Check
                  key={kind}
                  label={t(`library.homebrew.effectKinds.${kind}`)}
                  checked={form.replacesEffects.includes(kind)}
                  onChange={(checked) => {
                    change({ replacesEffects: toggled(form.replacesEffects, kind, checked, kinds) });
                  }}
                />
              ))
            )}
          </fieldset>
          <fieldset className={styles.group} {...(traitsIssue === null ? {} : { 'aria-describedby': errorId })}>
            <legend className={styles.legend}>{t('library.homebrew.form.replacesTraits')}</legend>
            {traits.length === 0 ? (
              <p className={styles.none}>{t('library.homebrew.form.noTraitsToReplace')}</p>
            ) : (
              traits.map((name, index) => {
                const checked = form.replacesFeatures.includes(name);
                return (
                  <Check
                    key={name}
                    label={name}
                    checked={checked}
                    disabled={full && !checked}
                    {...(full && !checked ? { describedBy: limitId } : {})}
                    {...(index === 0 ? { inputRef: register('replacesFeatures') } : {})}
                    onChange={(on) => {
                      change({ replacesFeatures: toggled(form.replacesFeatures, name, on, traits) }, 'replacesFeatures');
                    }}
                  />
                );
              })
            )}
            {full && (
              <p id={limitId} className={styles.none}>
                {t('library.homebrew.atMost', { max: REPLACES_MAX })}
              </p>
            )}
            <FieldMessage id={errorId} issue={traitsIssue} />
          </fieldset>
        </>
      )}
    </>
  );
}
