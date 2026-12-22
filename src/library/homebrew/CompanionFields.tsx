import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { FieldMessage } from '@/characters/FieldMessage';
import type { FieldIssue } from '@/domain/characterInput';
import { COMPANION_ROLES, CREATURE_PROFICIENCY_TARGETS, CREATURE_RULES, CREATURE_TYPES } from '@/domain/creature';
import {
  blankCreatureRuleForm,
  effectFormFields,
  referenceFields,
  type CreatureRuleParts,
  type EffectField,
  type EffectFormIssues,
  type FormOf,
} from '@/domain/effectForm';
import { DialogField } from '@/gear/DialogField';
import type { Library } from '@/platform/storage/packs';
import { ABILITIES } from '@/rules/abilities';
import { upperFirst, type NameLookup } from '../libraryView';
import type { EffectFieldsProps } from './EffectFields';
import { CreatureFilterFields, CreatureFilterMoreFields } from './CreatureFilterFields';
import { CheckGroup, EnumSelect } from './parts';
import { ReferenceField } from './ReferenceField';
import type { RegisterEffectField } from './StepsField';
import { ValueField } from './ValueField';
import effects from './effects.module.scss';
import homebrew from './homebrew.module.scss';

const ON_FIELDS: readonly EffectField[] = [...referenceFields('on'), 'from'];

type CompanionProps = EffectFieldsProps & { form: FormOf<'companion'> };
type RuleProps = EffectFieldsProps & { form: FormOf<'creatureRule'> };

// What a rule's own fields need, on a creature rule effect and on a spell's summons alike.
interface RulePartProps {
  form: CreatureRuleParts;
  issues: EffectFormIssues;
  library: Library;
  packId: string;
  nameOf: NameLookup;
  register: RegisterEffectField;
  onChange: (form: CreatureRuleParts, cleared: readonly EffectField[]) => void;
}

// A checkbox group whose refusal shows under it, taking focus on Save.
function IssueGroup({ field, issue, register, children }: { field: EffectField; issue: FieldIssue | undefined; register: RegisterEffectField; children: ReactNode }) {
  const errorId = useId();

  return (
    <div ref={register(field)} tabIndex={-1} className={effects.pick} {...(issue === undefined ? {} : { 'aria-describedby': errorId })}>
      {children}
      <FieldMessage id={errorId} issue={issue ?? null} />
    </div>
  );
}

// A companion: its name, its role and the creatures it can be.
export function CompanionFields({ form, issues, library, packId, nameOf, register, onChange }: CompanionProps) {
  const { t } = useTranslation();

  function change(patch: Partial<FormOf<'companion'>>, cleared: readonly EffectField[] = []) {
    onChange({ ...form, ...patch }, cleared);
  }

  return (
    <>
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
        label={t('library.homebrew.effects.form.role')}
        value={form.role}
        options={COMPANION_ROLES}
        optionLabel={(role) => t(`library.homebrew.effects.summary.companionRoles.${role}`)}
        onChange={(role) => {
          change({ role });
        }}
      />
      <CreatureFilterFields
        form={form.creatures}
        issues={issues}
        library={library}
        packId={packId}
        nameOf={nameOf}
        register={register}
        onChange={(creatures, cleared) => {
          change({ creatures }, cleared);
        }}
      />
    </>
  );
}

// The creatures' limits, and the state it holds in.
export function CompanionMoreFields({ form, issues, library, packId, slug, nameOf, own, register, onChange }: CompanionProps) {
  const { t } = useTranslation();

  function change(patch: Partial<FormOf<'companion'>>, cleared: readonly EffectField[] = []) {
    onChange({ ...form, ...patch }, cleared);
  }

  return (
    <>
      <CreatureFilterMoreFields
        form={form.creatures}
        widen={false}
        issues={issues}
        register={register}
        onChange={(creatures, cleared) => {
          change({ creatures }, cleared);
        }}
      />
      <ReferenceField
        kind="state"
        prefix="state"
        label={t('library.homebrew.effects.form.whileState')}
        noneLabel={t('library.homebrew.effects.form.noState')}
        form={form.state}
        own={own.state}
        issues={issues}
        library={library}
        packId={packId}
        slug={slug}
        nameOf={nameOf}
        register={register}
        onChange={(state, cleared) => {
          change({ state }, cleared);
        }}
      />
    </>
  );
}

// The fields of the rule picked; the rules without any have a line saying what they do.
export function CreatureRulePartFields({ form, issues, library, packId, nameOf, register, onChange }: RulePartProps) {
  const { t } = useTranslation();
  const widenHintId = useId();

  function change(patch: Partial<CreatureRuleParts>, cleared: readonly EffectField[] = []) {
    onChange({ ...form, ...patch }, cleared);
  }

  switch (form.rule) {
    case 'proficiencyBonus':
      return (
        <IssueGroup field="proficiencyTargets" issue={issues.proficiencyTargets} register={register}>
          <CheckGroup
            legend={t('library.homebrew.effects.form.proficiencyTargets')}
            values={form.to}
            options={CREATURE_PROFICIENCY_TARGETS}
            optionLabel={(target) => upperFirst(t(`library.homebrew.effects.summary.creatureTargets.${target}`))}
            onChange={(to) => {
              change({ to }, ['proficiencyTargets']);
            }}
          />
        </IssueGroup>
      );
    case 'minHitPoints':
      return (
        <ValueField
          legend={t('library.homebrew.effects.form.minHitPoints')}
          form={form.value}
          issues={issues}
          register={register}
          onChange={(value, cleared) => {
            change({ value }, cleared);
          }}
        />
      );
    case 'minScore':
      return (
        <>
          <EnumSelect
            label={t('library.homebrew.form.ability')}
            value={form.ability}
            options={ABILITIES}
            optionLabel={(ability) => t(`abilities.${ability}`)}
            onChange={(ability) => {
              change({ ability });
            }}
          />
          <DialogField
            label={t('library.homebrew.effects.form.minimum')}
            value={form.score}
            issue={issues.score}
            inputMode="numeric"
            inputRef={register('score')}
            onChange={(score) => {
              change({ score }, ['score']);
            }}
          />
        </>
      );
    case 'attacksPerAction':
      return (
        <DialogField
          label={t('library.homebrew.effects.form.attacksPerAction')}
          value={form.attacks}
          issue={issues.attacks}
          inputMode="numeric"
          inputRef={register('attacks')}
          onChange={(attacks) => {
            change({ attacks }, ['attacks']);
          }}
        />
      );
    case 'types':
      return (
        <IssueGroup field="creatureTypes" issue={issues.creatureTypes} register={register}>
          <CheckGroup
            legend={t('library.homebrew.effects.form.ruleTypes')}
            values={form.types}
            options={CREATURE_TYPES}
            optionLabel={(type) => upperFirst(t(`library.creatureTypes.${type}`))}
            onChange={(types) => {
              change({ types }, ['creatureTypes']);
            }}
          />
        </IssueGroup>
      );
    case 'widen':
      return (
        <>
          <CreatureFilterFields
            form={form.widen}
            issues={issues}
            library={library}
            packId={packId}
            nameOf={nameOf}
            typesDescribedBy={widenHintId}
            register={register}
            onChange={(widen, cleared) => {
              change({ widen }, cleared);
            }}
          />
          <p id={widenHintId} className={homebrew.none}>
            {t('library.homebrew.effects.form.widenHint')}
          </p>
        </>
      );
    case 'magicalAttacks':
    case 'noAttacks':
    case 'canCast':
    case 'reactionAttack':
      return <p className={homebrew.none}>{t(`library.homebrew.effects.form.ruleHints.${form.rule}`)}</p>;
  }
}

// A rule on a companion or form: which one, the rule, and the rule's own fields. Picking another rule starts its
// fields afresh.
export function CreatureRuleFields(props: RuleProps) {
  const { t } = useTranslation();
  const { form, issues, library, packId, slug, nameOf, own, register, onChange } = props;
  const ruleFields = effectFormFields(form).filter((field) => !ON_FIELDS.includes(field));

  return (
    <>
      <ReferenceField
        kind="creature"
        prefix="on"
        label={t('library.homebrew.effects.form.ruleOn')}
        form={form.on}
        own={own.creature}
        issues={issues}
        library={library}
        packId={packId}
        slug={slug}
        nameOf={nameOf}
        register={register}
        onChange={(on, cleared) => {
          onChange({ ...form, on }, cleared);
        }}
      />
      <EnumSelect
        label={t('library.homebrew.effects.form.rule')}
        value={form.rule}
        options={CREATURE_RULES}
        optionLabel={(rule) => t(`library.homebrew.effects.form.rules.${rule}`)}
        onChange={(rule) => {
          onChange({ ...blankCreatureRuleForm(rule, form.on), from: form.from }, ruleFields);
        }}
      />
      <CreatureRulePartFields
        key={form.rule}
        form={form}
        issues={issues}
        library={library}
        packId={packId}
        nameOf={nameOf}
        register={register}
        onChange={(parts, cleared) => {
          onChange({ ...form, ...parts }, cleared);
        }}
      />
    </>
  );
}

// A widen's limits.
export function CreatureRuleMoreFields({ form, issues, register, onChange }: RuleProps) {
  if (form.rule !== 'widen') {
    return null;
  }
  return (
    <CreatureFilterMoreFields
      form={form.widen}
      widen
      issues={issues}
      register={register}
      onChange={(widen, cleared) => {
        onChange({ ...form, widen }, cleared);
      }}
    />
  );
}
