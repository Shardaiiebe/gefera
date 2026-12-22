import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { FormDialog } from '@/components/FormDialog';
import { CREATURE_ACTION_TIMINGS, CREATURE_ATTACK_TYPES, DAMAGE_TYPES, type CreatureAction, type CreatureAttack } from '@/domain/creature';
import {
  ACTION_FIELDS,
  ACTION_MORE_FIELDS,
  actionFormFrom,
  ATTACK_MORE_FIELDS,
  attackFields,
  attackFormFrom,
  blankActionForm,
  blankAttackForm,
  blankDamagePart,
  damagePartFields,
  parseActionForm,
  parseAttackForm,
  usesFilled,
  USES_KINDS,
  type ActionForm,
  type AttackForm,
  type CreaturePartField,
  type CreaturePartIssues,
  type DamagePartForm,
  type UsesForm,
} from '@/domain/homebrewForm';
import { PACK_LIMITS } from '@/domain/pack';
import { DialogField } from '@/gear/DialogField';
import { ABILITIES } from '@/rules/abilities';
import { CreatureNumberField } from './CreatureNumberField';
import { AddButton, EnumSelect, MoreFields, RemoveButton, useFocusAfter } from './parts';
import effects from './effects.module.scss';
import styles from './homebrew.module.scss';

const DAMAGE_TYPE_CHOICES = [...DAMAGE_TYPES, 'other'] as const;
const SPELL_ATTACK = 'spellAttack';
// Spell attack stands for the owner's spell attack, stored as no ability.
const ABILITY_CHOICES = [...ABILITIES, SPELL_ATTACK] as const;

export interface PartDialogProps<P> {
  // The part as the creature holds it, only for one it has already.
  saved?: P;
  // The names of the creature's other attacks and actions.
  taken: readonly string[];
  onSave: (part: P) => void;
  onDelete?: () => void;
  onCancel: () => void;
}

type Register = (field: CreaturePartField) => (element: HTMLElement | null) => void;

function usePartForm<F>(initial: () => F, fieldsOf: (form: F) => readonly CreaturePartField[]) {
  const [form, setForm] = useState(initial);
  const [issues, setIssues] = useState<CreaturePartIssues>({});
  const fields = useRef(new Map<CreaturePartField, HTMLElement>());
  const focusField = useRef<CreaturePartField | null>(null);

  useEffect(() => {
    const field = focusField.current;
    focusField.current = null;
    if (field !== null) {
      fields.current.get(field)?.focus();
    }
  });

  const register: Register = (field) => (element) => {
    if (element === null) {
      fields.current.delete(field);
    } else {
      fields.current.set(field, element);
    }
  };

  return {
    form,
    issues,
    register,
    change: (patch: Partial<F>, cleared: readonly CreaturePartField[] = []) => {
      setForm({ ...form, ...patch });
      if (cleared.length > 0) {
        setIssues((current) => Object.fromEntries(Object.entries(current).filter(([field]) => !cleared.some((gone) => gone === field))));
      }
    },
    refuse: (refused: CreaturePartIssues) => {
      setIssues(refused);
      focusField.current = fieldsOf(form).find((field) => refused[field] !== undefined) ?? null;
    },
  };
}

function PartDialog({
  title,
  onDelete,
  onSubmit,
  onCancel,
  children,
}: {
  title: string;
  onDelete: (() => void) | undefined;
  onSubmit: () => void;
  onCancel: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();

  return (
    <FormDialog
      title={title}
      cancelLabel={t('actions.cancel')}
      submitLabel={t('actions.save')}
      portal
      extraAction={
        onDelete !== undefined && (
          <button type="button" className={effects.secondary} onClick={onDelete}>
            {t('actions.delete')}
          </button>
        )
      }
      onSubmit={onSubmit}
      onCancel={onCancel}
    >
      {children}
    </FormDialog>
  );
}

function UsesFields({
  uses,
  issues,
  register,
  onChange,
}: {
  uses: UsesForm;
  issues: CreaturePartIssues;
  register: Register;
  onChange: (uses: UsesForm, cleared: readonly CreaturePartField[]) => void;
}) {
  const { t } = useTranslation();

  return (
    <div className={styles.pair}>
      <EnumSelect
        label={t('library.homebrew.creature.uses')}
        value={uses.kind}
        options={USES_KINDS}
        optionLabel={(kind) => t(`library.homebrew.creature.usesKinds.${kind}`)}
        onChange={(kind) => {
          onChange({ ...uses, kind }, ['usesCount', 'usesMin']);
        }}
      />
      {uses.kind === 'recharge' && (
        <DialogField
          label={t('library.homebrew.creature.rechargeMin')}
          value={uses.min}
          issue={issues.usesMin}
          inputMode="numeric"
          inputRef={register('usesMin')}
          onChange={(min) => {
            onChange({ ...uses, min }, ['usesMin']);
          }}
        />
      )}
      {uses.kind !== 'none' && uses.kind !== 'recharge' && (
        <DialogField
          label={t('library.homebrew.creature.usesCount')}
          value={uses.count}
          issue={issues.usesCount}
          inputMode="numeric"
          inputRef={register('usesCount')}
          onChange={(count) => {
            onChange({ ...uses, count }, ['usesCount']);
          }}
        />
      )}
    </div>
  );
}

function hasPartIssue(issues: CreaturePartIssues, fields: readonly CreaturePartField[]): boolean {
  return fields.some((field) => issues[field] !== undefined);
}

function DamageRows({
  damage,
  issues,
  register,
  onChange,
}: {
  damage: readonly DamagePartForm[];
  issues: CreaturePartIssues;
  register: Register;
  onChange: (damage: DamagePartForm[], cleared: readonly CreaturePartField[]) => void;
}) {
  const { t } = useTranslation();
  const focus = useFocusAfter();

  function changeRow(index: number, patch: Partial<DamagePartForm>, cleared: readonly CreaturePartField[]) {
    onChange(
      damage.map((part, at) => (at === index ? { ...part, ...patch } : part)),
      cleared,
    );
  }

  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>{t('library.homebrew.creature.damage')}</legend>
      {damage.length === 0 ? (
        <p className={styles.none}>{t('library.homebrew.creature.noDamage')}</p>
      ) : (
        <ul className={styles.rows}>
          {damage.map((part, index) => {
            const diceField = `damageDice.${String(index)}` as const;
            const bonusField = `damageBonus.${String(index)}` as const;
            const typeField = `damageType.${String(index)}` as const;
            return (
              <li key={diceField} className={styles.box}>
                <div className={styles.line}>
                  <DialogField
                    label={t('library.homebrew.creature.dice')}
                    value={part.dice}
                    issue={issues[diceField]}
                    width="number"
                    inputRef={(element) => {
                      register(diceField)(element);
                      focus.track(diceField)(element);
                    }}
                    onChange={(dice) => {
                      changeRow(index, { dice }, [diceField, bonusField]);
                    }}
                  />
                  <RemoveButton
                    label={t('library.homebrew.removeLabel', { name: t('library.homebrew.creature.damagePart', { number: index + 1 }) })}
                    onRemove={() => {
                      focus.focusNext('addDamage');
                      onChange(
                        damage.filter((_, at) => at !== index),
                        damagePartFields(damage),
                      );
                    }}
                  />
                </div>
                <CreatureNumberField
                  label={t('library.homebrew.creature.damageBonus')}
                  field={bonusField}
                  value={part.bonus}
                  issues={issues}
                  bonus
                  register={register}
                  onChange={(bonus, cleared) => {
                    changeRow(index, { bonus }, cleared);
                  }}
                />
                <div className={styles.pair}>
                  <EnumSelect
                    label={t('library.homebrew.creature.damageType')}
                    value={part.type}
                    options={DAMAGE_TYPE_CHOICES}
                    optionLabel={(type) => t(`library.homebrew.creature.damageTypes.${type}`)}
                    onChange={(type) => {
                      changeRow(index, { type }, [typeField]);
                    }}
                  />
                  {part.type === 'other' && (
                    <DialogField
                      label={t('library.homebrew.creature.otherDamageType')}
                      value={part.otherType}
                      issue={issues[typeField]}
                      inputRef={register(typeField)}
                      onChange={(otherType) => {
                        changeRow(index, { otherType }, [typeField]);
                      }}
                    />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <AddButton
        label={t('library.homebrew.creature.addDamage')}
        count={damage.length}
        max={PACK_LIMITS.creatureDamagePartsMax}
        buttonRef={focus.track('addDamage')}
        onAdd={() => {
          focus.focusNext(`damageDice.${String(damage.length)}`);
          onChange([...damage, blankDamagePart()], []);
        }}
      />
    </fieldset>
  );
}

export function AttackFormDialog({ saved, taken, onSave, onDelete, onCancel }: PartDialogProps<CreatureAttack>) {
  const { t } = useTranslation();
  const { form, issues, register, change, refuse } = usePartForm<AttackForm>(
    () => (saved === undefined ? blankAttackForm() : attackFormFrom(saved)),
    attackFields,
  );

  return (
    <PartDialog
      title={t('library.homebrew.creature.attack')}
      onDelete={onDelete}
      onSubmit={() => {
        const parsed = parseAttackForm(form, taken);
        if (parsed.ok) {
          onSave(parsed.value);
        } else {
          refuse(parsed.issues);
        }
      }}
      onCancel={onCancel}
    >
      <DialogField
        label={t('library.homebrew.form.name')}
        value={form.name}
        issue={issues.name}
        inputRef={register('name')}
        onChange={(name) => {
          change({ name }, ['name']);
        }}
      />
      <EnumSelect
        label={t('library.homebrew.creature.attackType')}
        value={form.type}
        options={CREATURE_ATTACK_TYPES}
        optionLabel={(type) => t(`library.creature.attackTypes.${type}`)}
        onChange={(type) => {
          change({ type }, ['reach', 'rangeNormal', 'rangeLong']);
        }}
      />
      <div className={styles.pair}>
        <CreatureNumberField
          label={t('library.homebrew.creature.toHit')}
          field="toHit"
          value={form.toHit}
          issues={issues}
          bonus
          register={register}
          onChange={(toHit, cleared) => {
            change({ toHit }, [...cleared, 'ability']);
          }}
        />
        <EnumSelect
          label={t('library.homebrew.creature.ability')}
          value={form.ability ?? SPELL_ATTACK}
          options={ABILITY_CHOICES}
          optionLabel={(ability) => (ability === SPELL_ATTACK ? t('library.homebrew.creature.spellAttack') : t(`abilities.${ability}`))}
          issue={issues.ability}
          selectRef={register('ability')}
          onChange={(ability) => {
            change({ ability: ability === SPELL_ATTACK ? null : ability }, ['ability']);
          }}
        />
      </div>
      {form.type === 'melee' ? (
        <DialogField
          label={t('library.homebrew.creature.reach')}
          value={form.reach}
          issue={issues.reach}
          inputMode="numeric"
          inputRef={register('reach')}
          onChange={(reach) => {
            change({ reach }, ['reach']);
          }}
        />
      ) : (
        <div className={styles.pair}>
          <DialogField
            label={t('library.homebrew.creature.range')}
            value={form.rangeNormal}
            issue={issues.rangeNormal}
            inputMode="numeric"
            inputRef={register('rangeNormal')}
            onChange={(rangeNormal) => {
              change({ rangeNormal }, ['rangeNormal', 'rangeLong']);
            }}
          />
          <DialogField
            label={t('library.homebrew.creature.longRange')}
            value={form.rangeLong}
            issue={issues.rangeLong}
            inputMode="numeric"
            inputRef={register('rangeLong')}
            onChange={(rangeLong) => {
              change({ rangeLong }, ['rangeLong']);
            }}
          />
        </div>
      )}
      <DamageRows
        damage={form.damage}
        issues={issues}
        register={register}
        onChange={(damage, cleared) => {
          change({ damage }, cleared);
        }}
      />
      <MoreFields refused={hasPartIssue(issues, ATTACK_MORE_FIELDS)} filled={form.text.trim() !== '' || usesFilled(form.uses)}>
        <DialogField
          label={t('library.homebrew.creature.attackText')}
          value={form.text}
          issue={issues.text}
          textareaRef={register('text')}
          onChange={(text) => {
            change({ text }, ['text']);
          }}
        />
        <UsesFields
          uses={form.uses}
          issues={issues}
          register={register}
          onChange={(uses, cleared) => {
            change({ uses }, cleared);
          }}
        />
      </MoreFields>
    </PartDialog>
  );
}

export function ActionFormDialog({ saved, taken, onSave, onDelete, onCancel }: PartDialogProps<CreatureAction>) {
  const { t } = useTranslation();
  const { form, issues, register, change, refuse } = usePartForm<ActionForm>(
    () => (saved === undefined ? blankActionForm() : actionFormFrom(saved)),
    () => ACTION_FIELDS,
  );

  return (
    <PartDialog
      title={t('library.homebrew.creature.action')}
      onDelete={onDelete}
      onSubmit={() => {
        const parsed = parseActionForm(form, taken);
        if (parsed.ok) {
          onSave(parsed.value);
        } else {
          refuse(parsed.issues);
        }
      }}
      onCancel={onCancel}
    >
      <DialogField
        label={t('library.homebrew.form.name')}
        value={form.name}
        issue={issues.name}
        inputRef={register('name')}
        onChange={(name) => {
          change({ name }, ['name']);
        }}
      />
      <EnumSelect
        label={t('library.homebrew.creature.timing')}
        value={form.timing}
        options={CREATURE_ACTION_TIMINGS}
        optionLabel={(timing) => t(`library.homebrew.creature.timings.${timing}`)}
        onChange={(timing) => {
          change({ timing });
        }}
      />
      <DialogField
        label={t('library.homebrew.creature.actionText')}
        value={form.text}
        issue={issues.text}
        textareaRef={register('text')}
        onChange={(text) => {
          change({ text }, ['text']);
        }}
      />
      <MoreFields refused={hasPartIssue(issues, ACTION_MORE_FIELDS)} filled={usesFilled(form.uses)}>
        <UsesFields
          uses={form.uses}
          issues={issues}
          register={register}
          onChange={(uses, cleared) => {
            change({ uses }, cleared);
          }}
        />
      </MoreFields>
    </PartDialog>
  );
}
