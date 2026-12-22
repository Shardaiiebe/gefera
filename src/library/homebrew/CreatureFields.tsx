import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  CHALLENGE_RATINGS,
  CREATURE_CONDITIONS,
  CREATURE_HIT_DICE,
  CREATURE_SIZES,
  CREATURE_TYPES,
  type CreatureAction,
  type CreatureAttack,
} from '@/domain/creature';
import { SENSES } from '@/domain/effects';
import {
  bonusRowsFields,
  creatureMoreFields,
  creatureMoreFilled,
  CREATURE_SPEED_FIELDS,
  DAMAGE_TRAIT_FIELDS,
  followWorkedOut,
  hasIssue,
  numberFields,
  plainNumberForm,
  rowsFields,
  saveFields,
  senseFields,
  skillFields,
  takenPartNames,
  traitFields,
  type CreatureHomebrewForm,
  type HomebrewField,
} from '@/domain/homebrewForm';
import { PACK_LIMITS } from '@/domain/pack';
import { DialogField } from '@/gear/DialogField';
import { ABILITIES } from '@/rules/abilities';
import { SKILL_IDS } from '@/rules/skills';
import { attackLine, usesText } from '../creatureView';
import { upperFirst } from '../libraryView';
import { CreatureNumberField } from './CreatureNumberField';
import { ActionFormDialog, AttackFormDialog } from './CreaturePartDialogs';
import { CreaturePartsField } from './CreaturePartsField';
import { CreatureAlignmentField } from './CreatureAlignmentField';
import { DamageTraitsField } from './DamageTraitsField';
import {
  AddButton,
  Check,
  CheckGroup,
  EnumSelect,
  MoreFields,
  RemoveButton,
  useFocusAfter,
  type AlsoAddProps,
  type Cleared,
  type FieldsProps,
} from './parts';
import { TraitPickButton } from './TraitPickButton';
import styles from './homebrew.module.scss';

const CHALLENGE_CHOICES = ['', ...CHALLENGE_RATINGS] as const;
const SWARM_CHOICES = ['', ...CREATURE_SIZES] as const;
const HIT_DIE_CHOICES = ['', ...CREATURE_HIT_DICE] as const;
// In the order stat blocks list them.
const CONDITION_CHOICES = [...CREATURE_CONDITIONS].sort((a, b) => a.localeCompare(b));

interface RowsProps<R> {
  legend: string;
  addLabel: string;
  rows: readonly R[];
  max: number;
  rowName: (row: R, index: number) => string;
  // `first` takes the row's first field, which a new row focuses. `remove` is the row's Remove, for the row to place.
  row: (row: R, index: number, first: (element: HTMLElement | null) => void, remove: ReactNode) => ReactNode;
  // Another way to add a row, beside Add. `focusNew` moves focus to the row it adds.
  alsoAdd?: (props: AlsoAddProps, focusNew: () => void) => ReactNode;
  onAdd: () => void;
  onRemove: (index: number) => void;
}

function Rows<R>({ legend, addLabel, rows, max, rowName, row, alsoAdd, onAdd, onRemove }: RowsProps<R>) {
  const { t } = useTranslation();
  const focus = useFocusAfter();
  const focusNew = () => {
    focus.focusNext(`row.${String(rows.length)}`);
  };

  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>{legend}</legend>
      {rows.length > 0 && (
        <ul className={styles.rows}>
          {rows.map((each, index) => (
            <li key={index}>
              {row(
                each,
                index,
                focus.track(`row.${String(index)}`),
                <RemoveButton
                  label={t('library.homebrew.removeLabel', { name: rowName(each, index) })}
                  onRemove={() => {
                    focus.focusNext('add');
                    onRemove(index);
                  }}
                />,
              )}
            </li>
          ))}
        </ul>
      )}
      <AddButton
        label={addLabel}
        count={rows.length}
        max={max}
        buttonRef={focus.track('add')}
        {...(alsoAdd === undefined ? {} : { also: (props: AlsoAddProps) => alsoAdd(props, focusNew) })}
        onAdd={() => {
          focusNew();
          onAdd();
        }}
      />
    </fieldset>
  );
}

const unused = <T,>(options: readonly T[], used: readonly T[]): T | undefined => options.find((option) => !used.includes(option));

// A changed select can settle a duplicate on another row, so every row's select is cleared.
const selectFields = (count: number, fields: (index: number) => readonly [HomebrewField, HomebrewField]) =>
  rowsFields(count, (index) => [fields(index)[0]]);

export function CreatureFields({ form, issues, library, register, onChange }: FieldsProps<CreatureHomebrewForm>) {
  const { t } = useTranslation();

  function change(patch: Partial<CreatureHomebrewForm>, cleared?: Cleared) {
    onChange(followWorkedOut(form, { ...form, ...patch }), cleared);
  }

  const both = (...refs: ((element: HTMLElement | null) => void)[]) => (element: HTMLElement | null) => {
    for (const ref of refs) {
      ref(element);
    }
  };

  const optional = (field: 'armorNote' | 'languages', label: string) => (
    <DialogField
      label={label}
      value={form[field]}
      issue={issues[field]}
      inputRef={register(field)}
      onChange={(value) => {
        change({ [field]: value }, field);
      }}
    />
  );

  const withUses = (text: string, part: CreatureAttack | CreatureAction) =>
    part.uses === null ? text : t('library.creature.withUses', { name: text, uses: usesText(part.uses, t) });

  return (
    <>
      <div className={styles.pair}>
        <EnumSelect
          label={t('library.homebrew.creature.size')}
          value={form.size}
          options={CREATURE_SIZES}
          optionLabel={(size) => t(`sizes.${size}`)}
          onChange={(size) => {
            change({ size });
          }}
        />
        <EnumSelect
          label={t('library.homebrew.creature.creatureType')}
          value={form.creatureType}
          options={CREATURE_TYPES}
          optionLabel={(type) => upperFirst(t(`library.creatureTypes.${type}`))}
          onChange={(creatureType) => {
            change({ creatureType });
          }}
        />
      </div>
      <CreatureAlignmentField
        picked={form.alignment}
        other={form.otherAlignment}
        issue={issues.alignment}
        otherRef={register('alignment')}
        onChange={(alignment, otherAlignment) => {
          change({ alignment, otherAlignment }, 'alignment');
        }}
      />
      <div className={styles.pair}>
        <CreatureNumberField
          label={t('library.homebrew.creature.armorClass')}
          field="armorClass"
          value={form.armorClass}
          issues={issues}
          register={register}
          onChange={(armorClass, cleared) => {
            change({ armorClass }, cleared);
          }}
        />
        <CreatureNumberField
          label={t('library.homebrew.creature.hitPoints')}
          field="hitPoints"
          value={form.hitPoints}
          issues={issues}
          register={register}
          onChange={(hitPoints, cleared) => {
            change({ hitPoints }, cleared);
          }}
        />
      </div>
      <fieldset className={styles.group}>
        <legend className={styles.legend}>{t('library.homebrew.creature.speed')}</legend>
        <div className={styles.pair}>
          {CREATURE_SPEED_FIELDS.map((speed) => {
            const field = `speed.${speed}` as const;
            return (
              <DialogField
                key={speed}
                label={t(`library.homebrew.creature.speeds.${speed}`)}
                value={form.speed[speed]}
                issue={issues[field]}
                inputMode="numeric"
                inputRef={register(field)}
                onChange={(value) => {
                  const speeds = { speed: { ...form.speed, [speed]: value } };
                  change(speed === 'fly' && value.trim() === '' ? { ...speeds, hover: false } : speeds, field);
                }}
              />
            );
          })}
        </div>
        {form.speed.fly.trim() !== '' && (
          <Check
            label={t('library.homebrew.creature.hover')}
            checked={form.hover}
            onChange={(hover) => {
              change({ hover }, 'speed.fly');
            }}
          />
        )}
      </fieldset>
      <fieldset className={styles.group}>
        <legend className={styles.legend}>{t('library.homebrew.creature.scores')}</legend>
        <div className={styles.pair}>
          {ABILITIES.map((ability) => {
            const field = `score.${ability}` as const;
            return (
              <DialogField
                key={ability}
                label={t(`abilities.${ability}`)}
                value={form.scores[ability]}
                issue={issues[field]}
                inputMode="numeric"
                inputRef={register(field)}
                onChange={(value) => {
                  change({ scores: { ...form.scores, [ability]: value } }, ability === 'wis' ? [field, 'passivePerception'] : field);
                }}
              />
            );
          })}
        </div>
      </fieldset>
      <EnumSelect
        label={t('library.homebrew.creature.challenge')}
        value={form.challenge ?? ''}
        options={CHALLENGE_CHOICES}
        optionLabel={(challenge) => (challenge === '' ? t('library.homebrew.creature.noChallenge') : challenge)}
        onChange={(challenge) => {
          change({ challenge: challenge === '' ? null : challenge }, 'proficiencyBonus');
        }}
      />
      <Rows
        legend={t('library.homebrew.creature.skills')}
        addLabel={t('library.homebrew.creature.addSkill')}
        rows={form.skills}
        max={SKILL_IDS.length}
        rowName={(row) => t(`skills.${row.skill}`)}
        row={(row, index, first, remove) => {
          const [skillField, bonusField] = skillFields(index);
          return (
            <CreatureNumberField
              label={t('library.homebrew.creature.bonus')}
              field={bonusField}
              value={row.bonus}
              issues={issues}
              bonus
              lead={
                <EnumSelect
                  label={t('library.homebrew.creature.skill')}
                  value={row.skill}
                  options={SKILL_IDS}
                  optionLabel={(skill) => t(`skills.${skill}`)}
                  issue={issues[skillField]}
                  selectRef={both(register(skillField), first)}
                  onChange={(skill) => {
                    change({ skills: form.skills.map((each, at) => (at === index ? { ...each, skill } : each)) }, [
                      ...selectFields(form.skills.length, skillFields),
                      'passivePerception',
                    ]);
                  }}
                />
              }
              remove={remove}
              register={register}
              onChange={(bonus, cleared) => {
                change({ skills: form.skills.map((each, at) => (at === index ? { ...each, bonus } : each)) }, [...cleared, 'passivePerception']);
              }}
            />
          );
        }}
        onAdd={() => {
          const skill = unused(SKILL_IDS, form.skills.map((row) => row.skill));
          if (skill !== undefined) {
            change({ skills: [...form.skills, { skill, bonus: plainNumberForm('') }] });
          }
        }}
        onRemove={(index) => {
          change({ skills: form.skills.filter((_, at) => at !== index) }, [...bonusRowsFields(form.skills, skillFields), 'passivePerception']);
        }}
      />
      <Rows
        legend={t('library.homebrew.creature.senses')}
        addLabel={t('library.homebrew.creature.addSense')}
        rows={form.senses}
        max={SENSES.length}
        rowName={(row) => upperFirst(t(`library.creature.senseNames.${row.sense}`))}
        row={(row, index, first, remove) => {
          const [senseField, rangeField] = senseFields(index);
          return (
            <div className={styles.line}>
              <EnumSelect
                label={t('library.homebrew.creature.sense')}
                value={row.sense}
                options={SENSES}
                optionLabel={(sense) => upperFirst(t(`library.creature.senseNames.${sense}`))}
                issue={issues[senseField]}
                selectRef={both(register(senseField), first)}
                onChange={(sense) => {
                  change(
                    { senses: form.senses.map((each, at) => (at === index ? { ...each, sense } : each)) },
                    selectFields(form.senses.length, senseFields),
                  );
                }}
              />
              <DialogField
                label={t('library.homebrew.creature.senseRange')}
                value={row.range}
                issue={issues[rangeField]}
                inputMode="numeric"
                inputRef={register(rangeField)}
                onChange={(range) => {
                  change({ senses: form.senses.map((each, at) => (at === index ? { ...each, range } : each)) }, rangeField);
                }}
              />
              {remove}
            </div>
          );
        }}
        onAdd={() => {
          const sense = unused(SENSES, form.senses.map((row) => row.sense));
          if (sense !== undefined) {
            change({ senses: [...form.senses, { sense, range: '' }] });
          }
        }}
        onRemove={(index) => {
          change({ senses: form.senses.filter((_, at) => at !== index) }, rowsFields(form.senses.length, senseFields));
        }}
      />
      {DAMAGE_TRAIT_FIELDS.map((field) => (
        <DamageTraitsField
          key={field}
          legend={t(`library.homebrew.creature.${field}`)}
          form={form[field]}
          issue={issues[field]}
          otherRef={register(field)}
          onChange={(value) => {
            change({ [field]: value }, field);
          }}
        />
      ))}
      <CheckGroup
        legend={t('library.homebrew.creature.conditionImmunities')}
        values={form.conditionImmunities}
        options={CONDITION_CHOICES}
        optionLabel={(condition) => (condition === 'exhaustion' ? t('conditions.exhaustion') : t(`conditions.names.${condition}`))}
        onChange={(conditionImmunities) => {
          change({ conditionImmunities });
        }}
      />
      <Rows
        legend={t('library.homebrew.creature.traits')}
        addLabel={t('library.homebrew.creature.addTrait')}
        rows={form.traits}
        max={PACK_LIMITS.creatureTraitsMax}
        rowName={(row, index) => (row.name.trim() === '' ? t('library.homebrew.creature.trait', { number: index + 1 }) : row.name.trim())}
        row={(row, index, first, remove) => {
          const [nameField, textField] = traitFields(index);
          return (
            <div className={styles.box}>
              <div className={styles.line}>
                <DialogField
                  label={t('library.homebrew.creature.traitName')}
                  value={row.name}
                  issue={issues[nameField]}
                  inputRef={both(register(nameField), first)}
                  onChange={(name) => {
                    change({ traits: form.traits.map((each, at) => (at === index ? { ...each, name } : each)) }, nameField);
                  }}
                />
                {remove}
              </div>
              <DialogField
                label={t('library.homebrew.creature.traitText')}
                value={row.text}
                issue={issues[textField]}
                textareaRef={register(textField)}
                onChange={(text) => {
                  change({ traits: form.traits.map((each, at) => (at === index ? { ...each, text } : each)) }, [textField, 'description']);
                }}
              />
            </div>
          );
        }}
        alsoAdd={(props, focusNew) => (
          <TraitPickButton
            {...props}
            entries={library.entries}
            taken={form.traits.map((row) => row.name.trim())}
            onPick={({ name, text }) => {
              focusNew();
              change({ traits: [...form.traits, { name, text }] });
            }}
          />
        )}
        onAdd={() => {
          change({ traits: [...form.traits, { name: '', text: '' }] });
        }}
        onRemove={(index) => {
          change({ traits: form.traits.filter((_, at) => at !== index) }, [...rowsFields(form.traits.length, traitFields), 'description']);
        }}
      />
      <CreaturePartsField
        legend={t('library.homebrew.creature.attacks')}
        none={t('library.homebrew.creature.noAttacks')}
        addLabel={t('library.homebrew.creature.addAttack')}
        parts={form.attacks}
        max={PACK_LIMITS.creatureAttacksMax}
        cardText={(attack) => withUses(t('library.homebrew.creature.card', { name: attack.name, line: attackLine(attack, t) }), attack)}
        taken={(index) => takenPartNames(form.attacks, form.actions, 'attacks', index)}
        dialog={AttackFormDialog}
        onChange={(attacks) => {
          change({ attacks }, 'description');
        }}
      />
      <CreaturePartsField
        legend={t('library.homebrew.creature.actions')}
        none={t('library.homebrew.creature.noActions')}
        addLabel={t('library.homebrew.creature.addAction')}
        parts={form.actions}
        max={PACK_LIMITS.creatureActionsMax}
        cardText={(action) =>
          withUses(t('library.homebrew.creature.card', { name: action.name, line: t(`library.homebrew.creature.timings.${action.timing}`) }), action)
        }
        taken={(index) => takenPartNames(form.attacks, form.actions, 'actions', index)}
        dialog={ActionFormDialog}
        onChange={(actions) => {
          change({ actions }, 'description');
        }}
      />
      <MoreFields refused={hasIssue(issues, creatureMoreFields(form))} filled={creatureMoreFilled(form)}>
        <EnumSelect
          label={t('library.homebrew.creature.swarm')}
          value={form.swarm ?? ''}
          options={SWARM_CHOICES}
          optionLabel={(size) => (size === '' ? t('library.homebrew.creature.notSwarm') : t(`sizes.${size}`))}
          onChange={(swarm) => {
            change({ swarm: swarm === '' ? null : swarm });
          }}
        />
        {optional('armorNote', t('library.homebrew.creature.armorNote'))}
        <div className={styles.pair}>
          <EnumSelect
            label={t('library.homebrew.creature.hitDie')}
            value={form.hitDie ?? ''}
            options={HIT_DIE_CHOICES}
            optionLabel={(die) => (die === '' ? t('library.homebrew.creature.noHitDice') : die)}
            onChange={(die) => {
              change({ hitDie: die === '' ? null : die }, numberFields('hitDiceCount', form.hitDiceCount));
            }}
          />
          {form.hitDie !== null && (
            <CreatureNumberField
              label={t('library.homebrew.creature.hitDiceCount')}
              field="hitDiceCount"
              value={form.hitDiceCount}
              issues={issues}
              register={register}
              onChange={(hitDiceCount, cleared) => {
                change({ hitDiceCount }, cleared);
              }}
            />
          )}
        </div>
        <Rows
          legend={t('library.homebrew.creature.saves')}
          addLabel={t('library.homebrew.creature.addSave')}
          rows={form.saves}
          max={ABILITIES.length}
          rowName={(row) => t(`abilities.${row.ability}`)}
          row={(row, index, first, remove) => {
            const [abilityField, bonusField] = saveFields(index);
            return (
              <CreatureNumberField
                label={t('library.homebrew.creature.bonus')}
                field={bonusField}
                value={row.bonus}
                issues={issues}
                bonus
                lead={
                  <EnumSelect
                    label={t('library.homebrew.creature.ability')}
                    value={row.ability}
                    options={ABILITIES}
                    optionLabel={(ability) => t(`abilities.${ability}`)}
                    issue={issues[abilityField]}
                    selectRef={both(register(abilityField), first)}
                    onChange={(ability) => {
                      change(
                        { saves: form.saves.map((each, at) => (at === index ? { ...each, ability } : each)) },
                        selectFields(form.saves.length, saveFields),
                      );
                    }}
                  />
                }
                remove={remove}
                register={register}
                onChange={(bonus, cleared) => {
                  change({ saves: form.saves.map((each, at) => (at === index ? { ...each, bonus } : each)) }, cleared);
                }}
              />
            );
          }}
          onAdd={() => {
            const ability = unused(ABILITIES, form.saves.map((row) => row.ability));
            if (ability !== undefined) {
              change({ saves: [...form.saves, { ability, bonus: plainNumberForm('') }] });
            }
          }}
          onRemove={(index) => {
            change({ saves: form.saves.filter((_, at) => at !== index) }, bonusRowsFields(form.saves, saveFields));
          }}
        />
        <CreatureNumberField
          label={t('library.homebrew.creature.passivePerception')}
          field="passivePerception"
          value={form.passivePerception}
          issues={issues}
          hint={t('library.homebrew.creature.passivePerceptionHint')}
          register={register}
          onChange={(passivePerception, cleared) => {
            change({ passivePerception }, cleared);
          }}
        />
        <CreatureNumberField
          label={t('library.homebrew.creature.proficiencyBonus')}
          field="proficiencyBonus"
          value={form.proficiencyBonus}
          issues={issues}
          bonus
          hint={t('library.homebrew.creature.proficiencyBonusHint')}
          register={register}
          onChange={(proficiencyBonus, cleared) => {
            change({ proficiencyBonus }, cleared);
          }}
        />
        {optional('languages', t('library.homebrew.creature.languages'))}
      </MoreFields>
    </>
  );
}
