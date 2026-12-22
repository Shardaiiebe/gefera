import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { FieldMessage } from '@/characters/FieldMessage';
import { CHALLENGE_RATINGS, CREATURE_SIZES, CREATURE_TYPES } from '@/domain/creature';
import { CHALLENGE_PREFIX, type CreatureFilterForm, type EffectField, type EffectFormIssues } from '@/domain/effectForm';
import { PACK_LIMITS } from '@/domain/pack';
import { DialogField } from '@/gear/DialogField';
import type { Library } from '@/platform/storage/packs';
import { upperFirst, type NameLookup } from '../libraryView';
import { Check, CheckGroup, EnumSelect } from './parts';
import { PickList } from './PickList';
import { StepsField, type RegisterEffectField } from './StepsField';
import effects from './effects.module.scss';

interface CreatureFilterBaseProps {
  form: CreatureFilterForm;
  register: RegisterEffectField;
  onChange: (form: CreatureFilterForm, cleared: readonly EffectField[]) => void;
}

interface CreatureFilterFieldsProps extends CreatureFilterBaseProps {
  issues: EffectFormIssues;
  library: Library;
  packId: string;
  nameOf: NameLookup;
  typesDescribedBy?: string;
}

interface CreatureFilterMoreFieldsProps extends CreatureFilterBaseProps {
  // A widen of another pick, which offers No swarms only when it holds it.
  widen: boolean;
  issues: EffectFormIssues;
}

const SIZE_CHOICES = ['', ...CREATURE_SIZES] as const;
const CHALLENGE_CHOICES = CHALLENGE_RATINGS.map((challenge) => ({ value: challenge, label: challenge }));

// The creatures it can be: any of the ticked types, and the listed creatures. Changing either clears their message.
export function CreatureFilterFields({ form, issues, library, packId, nameOf, typesDescribedBy, register, onChange }: CreatureFilterFieldsProps) {
  const { t } = useTranslation();
  const errorId = useId();
  const issue = issues.creatureTypes;

  return (
    <div ref={register('creatureTypes')} tabIndex={-1} className={effects.lists} {...(issue === undefined ? {} : { 'aria-describedby': errorId })}>
      <CheckGroup
        legend={t('library.homebrew.effects.form.creatureTypes')}
        values={form.types}
        options={CREATURE_TYPES}
        optionLabel={(type) => upperFirst(t(`library.creatureTypes.${type}`))}
        {...(typesDescribedBy === undefined ? {} : { describedBy: typesDescribedBy })}
        onChange={(types) => {
          onChange({ ...form, types }, ['creatureTypes']);
        }}
      />
      <PickList
        legend={t('library.homebrew.effects.form.creatureList')}
        addLabel={t('library.homebrew.effects.form.addCreature')}
        slugs={form.slugs}
        max={PACK_LIMITS.choiceOptionsMax}
        picker={{ library, title: t('library.homebrew.effects.pickers.creature'), types: ['creature'] }}
        nameOf={(slug) => nameOf(packId, 'creature', slug)}
        onChange={(slugs) => {
          onChange({ ...form, slugs }, ['creatureTypes']);
        }}
      />
      <FieldMessage id={errorId} issue={issue ?? null} />
    </div>
  );
}

// The limits under More: the highest challenge by level, the largest size, flying and swimming speeds from a level, and
// no swarms.
export function CreatureFilterMoreFields({ form, widen, issues, register, onChange }: CreatureFilterMoreFieldsProps) {
  const { t } = useTranslation();

  function change(patch: Partial<CreatureFilterForm>, cleared: readonly EffectField[] = []) {
    onChange({ ...form, ...patch }, [...cleared, ...(widen ? ['creatureTypes' as const] : [])]);
  }

  return (
    <>
      <StepsField
        legend={t('library.homebrew.effects.form.maxChallenge')}
        prefix={CHALLENGE_PREFIX}
        rows={form.challenge}
        valueLabel={t('library.homebrew.effects.form.challenge')}
        numeric={false}
        choices={CHALLENGE_CHOICES}
        issues={issues}
        register={register}
        onChange={(challenge, cleared) => {
          change({ challenge }, cleared);
        }}
      />
      <EnumSelect
        label={t('library.homebrew.effects.form.maxSize')}
        value={form.maxSize}
        options={SIZE_CHOICES}
        optionLabel={(size) => (size === '' ? t('library.homebrew.effects.form.anySize') : upperFirst(t(`library.creatureSizes.${size}`)))}
        onChange={(maxSize) => {
          change({ maxSize });
        }}
      />
      <DialogField
        label={t('library.homebrew.effects.form.flyFrom')}
        value={form.flyFrom}
        issue={issues.flyFrom}
        inputMode="numeric"
        inputRef={register('flyFrom')}
        onChange={(flyFrom) => {
          change({ flyFrom }, ['flyFrom']);
        }}
      />
      <DialogField
        label={t('library.homebrew.effects.form.swimFrom')}
        value={form.swimFrom}
        issue={issues.swimFrom}
        inputMode="numeric"
        inputRef={register('swimFrom')}
        onChange={(swimFrom) => {
          change({ swimFrom }, ['swimFrom']);
        }}
      />
      {(!widen || form.noSwarms) && (
        <Check
          label={t('library.homebrew.effects.form.noSwarms')}
          checked={form.noSwarms}
          onChange={(noSwarms) => {
            change({ noSwarms });
          }}
        />
      )}
    </>
  );
}
