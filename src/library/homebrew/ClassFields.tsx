import { useTranslation } from 'react-i18next';
import {
  blankScoreForm,
  CLASS_EFFECT_FIELDS,
  hasIssue,
  LEVEL_CHOICES,
  prerequisiteField,
  prerequisiteFields,
  prerequisitesFilled,
  PREREQUISITE_GROUPS_MAX,
  type ClassHomebrewForm,
  type HomebrewField,
} from '@/domain/homebrewForm';
import { PACK_LIMITS } from '@/domain/pack';
import { HIT_DICE } from '@/domain/play';
import { DialogField } from '@/gear/DialogField';
import { ABILITIES } from '@/rules/abilities';
import { AddButton, CheckGroup, EnumSelect, FoldingBox, useFocusAfter, type Cleared, type FieldsProps } from './parts';
import { EquipmentFields } from './EquipmentFields';
import { EffectsField } from './EffectsField';
import { SpellcastingFields } from './SpellcastingFields';
import styles from './homebrew.module.scss';

type ClassText = 'subclassTitle' | 'subclassLevel' | 'goldDice' | 'goldTimes';

// A class grants proficiencies and choices of them at level 1 and when multiclassing.
const PROFICIENCY_KINDS = ['proficiency', 'choose'] as const;

// `isNew`: features come from the class's page once it is saved.
// `saved`: the choice ids the saved class holds.
export function ClassFields({ isNew, saved, form, onChange, ...shared }: FieldsProps<ClassHomebrewForm> & { isNew: boolean; saved: readonly string[] }) {
  const { t } = useTranslation();
  const focus = useFocusAfter();
  const { issues, register, slug, library, packId, nameOf } = shared;
  const ownName = form.name.trim() === '' ? t('library.homebrew.types.class') : form.name.trim();
  const groupFields = prerequisiteFields(form.prerequisites);

  function change(patch: Partial<ClassHomebrewForm>, cleared?: Cleared) {
    onChange({ ...form, ...patch }, cleared);
  }

  const text = (field: ClassText, label: string, numeric = false) => (
    <DialogField
      label={label}
      value={form[field]}
      issue={issues[field]}
      {...(numeric ? { inputMode: 'numeric' as const } : {})}
      inputRef={register(field)}
      onChange={(value) => {
        change({ [field]: value }, field);
      }}
    />
  );

  return (
    <>
      {isNew && <p className={styles.none}>{t('library.homebrew.form.newClassHint')}</p>}
      <div className={styles.pair}>
        <EnumSelect
          label={t('library.homebrew.form.hitDie')}
          value={form.hitDie}
          options={HIT_DICE}
          optionLabel={(die) => die}
          onChange={(hitDie) => {
            change({ hitDie });
          }}
        />
        {text('subclassLevel', t('library.homebrew.form.subclassLevel'), true)}
      </div>
      {text('subclassTitle', t('library.homebrew.form.subclassTitle'))}
      <CheckGroup
        legend={t('library.homebrew.form.saves')}
        values={form.saves}
        options={ABILITIES}
        optionLabel={(ability) => t(`abilities.${ability}`)}
        onChange={(saves) => {
          change({ saves });
        }}
      />
      <EffectsField
        legend={t('library.homebrew.form.proficiencies')}
        scope={{ noSaves: true }}
        effects={form.proficiencies}
        others={[form.effects, form.multiclassProficiencies]}
        kinds={PROFICIENCY_KINDS}
        saved={saved}
        max={PACK_LIMITS.effectsMax}
        entryType="class"
        issue={issues.proficiencies}
        library={library}
        packId={packId}
        slug={slug}
        ownName={ownName}
        nameOf={nameOf}
        register={register('proficiencies')}
        onChange={(proficiencies) => {
          change({ proficiencies }, CLASS_EFFECT_FIELDS);
        }}
      />
      <EffectsField
        legend={t('library.homebrew.form.multiclassProficiencies')}
        effects={form.multiclassProficiencies}
        others={[form.effects, form.proficiencies]}
        kinds={PROFICIENCY_KINDS}
        idStyle="multiclass"
        saved={saved}
        max={PACK_LIMITS.effectsMax}
        entryType="class"
        issue={issues.multiclassProficiencies}
        library={library}
        packId={packId}
        slug={slug}
        ownName={ownName}
        nameOf={nameOf}
        register={register('multiclassProficiencies')}
        onChange={(multiclassProficiencies) => {
          change({ multiclassProficiencies }, CLASS_EFFECT_FIELDS);
        }}
      />
      <FoldingBox
        title={t('library.homebrew.form.prerequisites')}
        refused={hasIssue(issues, groupFields)}
        filled={prerequisitesFilled(form.prerequisites)}
      >
        <p className={styles.none}>{t('library.homebrew.form.prerequisitesHint')}</p>
        {form.prerequisites.map((group, index) => {
          const name = t('library.homebrew.form.prerequisiteOption', { number: index + 1 });
          return (
            <fieldset key={`prereq.${String(index)}`} className={styles.group}>
              <legend className={styles.legend}>{name}</legend>
              <div className={styles.pair}>
                {ABILITIES.map((ability) => {
                  const field: HomebrewField = prerequisiteField(index, ability);
                  return (
                    <DialogField
                      key={ability}
                      label={t(`abilities.${ability}`)}
                      value={group[ability]}
                      issue={issues[field]}
                      inputMode="numeric"
                      inputRef={(element) => {
                        register(field)(element);
                        if (ability === 'str') {
                          focus.track(`prereq.${String(index)}`)(element);
                        }
                      }}
                      onChange={(value) => {
                        change(
                          { prerequisites: form.prerequisites.map((each, at) => (at === index ? { ...each, [ability]: value } : each)) },
                          field,
                        );
                      }}
                    />
                  );
                })}
              </div>
              <div className={styles.picked}>
                <button
                  type="button"
                  className={styles.button}
                  aria-label={t('library.homebrew.removeLabel', { name })}
                  onClick={() => {
                    focus.focusNext('addPrereq');
                    change({ prerequisites: form.prerequisites.filter((_, at) => at !== index) }, groupFields);
                  }}
                >
                  {t('library.homebrew.remove')}
                </button>
              </div>
            </fieldset>
          );
        })}
        <AddButton
          label={t('library.homebrew.form.addPrerequisite')}
          count={form.prerequisites.length}
          max={PREREQUISITE_GROUPS_MAX}
          buttonRef={focus.track('addPrereq')}
          onAdd={() => {
            focus.focusNext(`prereq.${String(form.prerequisites.length)}`);
            change({ prerequisites: [...form.prerequisites, blankScoreForm()] });
          }}
        />
      </FoldingBox>
      <SpellcastingFields
        form={form.spellcasting}
        variant="class"
        ownSlug={slug}
        onChange={(spellcasting, cleared) => {
          change({ spellcasting }, cleared);
        }}
        {...shared}
      />
      <CheckGroup
        legend={t('library.homebrew.form.asiLevels')}
        values={form.asiLevels}
        options={LEVEL_CHOICES}
        optionLabel={String}
        onChange={(asiLevels) => {
          change({ asiLevels });
        }}
      />
      <EquipmentFields
        form={form.equipment}
        onChange={(equipment, cleared) => {
          change({ equipment }, cleared);
        }}
        {...shared}
      />
      <fieldset className={styles.group}>
        <legend className={styles.legend}>{t('library.homebrew.form.gold')}</legend>
        <p className={styles.none}>{t('library.homebrew.form.goldHint')}</p>
        <div className={styles.pair}>
          {text('goldDice', t('library.homebrew.form.goldDice'))}
          {text('goldTimes', t('library.homebrew.form.goldTimes'), true)}
        </div>
      </fieldset>
    </>
  );
}
