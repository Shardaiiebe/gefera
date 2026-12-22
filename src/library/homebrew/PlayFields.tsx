import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { FieldMessage } from '@/characters/FieldMessage';
import { RecoveryFields } from '@/characters/RecoveryFields';
import type { FieldIssue } from '@/domain/characterInput';
import { namedHolder, sharedPoolsOf } from '@/domain/choiceIds';
import {
  blankRecoveryStep,
  BONUS_CHECKS,
  dropChoices,
  effectMoreFields,
  FEATURE_FROMS,
  featurePickFrom,
  MAGICAL_KINDS,
  PICK_CHANGES,
  PICK_KINDS,
  PROFICIENCY_ROLLS,
  recoveryIssuesUnder,
  recoveryStepFields,
  referenceFields,
  ROLL_BONUS_TARGETS,
  SHARED_NEW,
  WEAPON_BONUS_TARGETS,
  type EffectField,
  type FormOf,
  type RecoveryStepForm,
  type ReferenceForm,
} from '@/domain/effectForm';
import { ADVANTAGE_ON, BONUS_WEAPON_SCOPES, lineNames, MADE_FOR_WHEN, STATE_ENDS, type WeaponScope } from '@/domain/effects';
import { slugOf } from '@/domain/library';
import { PACK_LIMITS } from '@/domain/pack';
import { FEATURE_LEVEL } from '@/domain/packSchema';
import { DialogField } from '@/gear/DialogField';
import { ABILITIES } from '@/rules/abilities';
import { SKILL_IDS } from '@/rules/skills';
import { upperFirst } from '../libraryView';
import { SelectField } from '../SelectField';
import type { EffectFieldsProps } from './EffectFields';
import { hasOptions } from './ChoiceFields';
import { CreatureFilterFields, CreatureFilterMoreFields } from './CreatureFilterFields';
import { AddButton, Check, CheckGroup, EnumSelect, toggled, useFocusAfter, withKept } from './parts';
import { Picked } from './Picked';
import { PickList } from './PickList';
import { ReferenceField } from './ReferenceField';
import type { RegisterEffectField } from './StepsField';
import { ValueField, WhenField } from './ValueField';
import effects from './effects.module.scss';
import homebrew from './homebrew.module.scss';

type Props<K extends FormOf<'bonus' | 'resource' | 'state' | 'stateChange' | 'naturalWeapon' | 'advantage' | 'disadvantage'>['kind']> = EffectFieldsProps & {
  form: FormOf<K>;
};

// A checkbox whose refusal shows under it, taking focus on Save.
export function IssueCheck({
  field,
  label,
  checked,
  issue,
  register,
  onChange,
}: {
  field: EffectField;
  label: string;
  checked: boolean;
  issue: FieldIssue | undefined;
  register: RegisterEffectField;
  onChange: (checked: boolean) => void;
}) {
  const errorId = useId();

  return (
    <div>
      <Check
        label={label}
        checked={checked}
        inputRef={register(field)}
        {...(issue === undefined ? {} : { describedBy: errorId })}
        onChange={onChange}
      />
      <FieldMessage id={errorId} issue={issue ?? null} />
    </div>
  );
}

// "Only in state": a state of this entry or of another the effect holds in.
export function InStateField({
  state,
  props,
  onChange,
}: {
  state: ReferenceForm;
  props: EffectFieldsProps;
  onChange: (state: ReferenceForm, cleared: readonly EffectField[]) => void;
}) {
  const { t } = useTranslation();
  const { issues, library, packId, slug, nameOf, own, register } = props;

  return (
    <ReferenceField
      kind="state"
      prefix="state"
      label={t('library.homebrew.effects.form.stateRef')}
      noneLabel={t('library.homebrew.effects.form.noState')}
      form={state}
      own={own.state}
      issues={issues}
      library={library}
      packId={packId}
      slug={slug}
      nameOf={nameOf}
      register={register}
      onChange={onChange}
    />
  );
}

const isItem = (entryType: EffectFieldsProps['entryType']) => entryType === 'item' || entryType === 'magic-item';

// The weapon scopes a roll offers; "this item" only on an item, or when it is set already.
function WeaponScopeSelect({ value, entryType, onChange }: { value: WeaponScope | ''; entryType: EffectFieldsProps['entryType']; onChange: (weapon: WeaponScope | '') => void }) {
  const { t } = useTranslation();
  const scopes = (['', ...BONUS_WEAPON_SCOPES] as const).filter((scope) => scope !== 'thisItem' || isItem(entryType) || value === 'thisItem');

  return (
    <EnumSelect
      label={t('library.homebrew.effects.form.weaponScope')}
      value={value}
      options={scopes}
      optionLabel={(scope) => t(`library.homebrew.effects.form.weaponScopes.${scope === '' ? 'any' : scope}`)}
      onChange={onChange}
    />
  );
}

function AbilitySelect({ value, onChange }: { value: (typeof ABILITIES)[number]; onChange: (ability: (typeof ABILITIES)[number]) => void }) {
  const { t } = useTranslation();

  return (
    <EnumSelect
      label={t('library.homebrew.form.ability')}
      value={value}
      options={ABILITIES}
      optionLabel={(ability) => t(`abilities.${ability}`)}
      onChange={onChange}
    />
  );
}

function SkillSelect({ value, onChange }: { value: (typeof SKILL_IDS)[number]; onChange: (skill: (typeof SKILL_IDS)[number]) => void }) {
  const { t } = useTranslation();

  return (
    <EnumSelect label={t('library.homebrew.effects.form.skill')} value={value} options={SKILL_IDS} optionLabel={(skill) => t(`skills.${skill}`)} onChange={onChange} />
  );
}

// A bonus to a roll, AC, hit points or attacks, narrowed by what its target reads.
export function BonusFields(props: Props<'bonus'>) {
  const { t } = useTranslation();
  const { form, issues, entryType, register, onChange } = props;
  const weapons = WEAPON_BONUS_TARGETS.some((to) => to === form.to);
  const checks = form.to === 'skill' ? BONUS_CHECKS : BONUS_CHECKS.filter((each) => each !== 'skill');

  function change(patch: Partial<FormOf<'bonus'>>, cleared: readonly EffectField[] = []) {
    onChange({ ...form, ...patch }, cleared);
  }

  return (
    <>
      <EnumSelect
        label={t('library.homebrew.effects.form.bonusTo')}
        value={form.to}
        options={ROLL_BONUS_TARGETS}
        optionLabel={(to) => t(`automation.states.targets.${to}`)}
        onChange={(to) => {
          change({
            to,
            ...(to !== 'skill' && form.checks === 'skill' ? { checks: 'all' as const } : {}),
            ...(form.when === 'notProficient' && !PROFICIENCY_ROLLS.some((roll) => roll === to) ? { when: '' as const } : {}),
          });
        }}
      />
      {weapons && (
        <WeaponScopeSelect
          value={form.weapon}
          entryType={entryType}
          onChange={(weapon) => {
            change({ weapon });
          }}
        />
      )}
      {form.to === 'ac' && (isItem(entryType) || form.weapon === 'thisItem') && (
        <Check
          label={t('library.homebrew.effects.form.weaponScopes.thisItem')}
          checked={form.weapon === 'thisItem'}
          onChange={(only) => {
            change({ weapon: only ? 'thisItem' : '' });
          }}
        />
      )}
      {(form.to === 'save' || form.to === 'skill') && (
        <>
          <EnumSelect
            label={t(form.to === 'save' ? 'library.homebrew.effects.form.saves' : 'library.homebrew.effects.form.checks')}
            value={form.checks}
            options={checks}
            optionLabel={(each) =>
              form.to === 'save' && each !== 'skill' ? t(`library.homebrew.effects.form.bonusSaves.${each}`) : t(`library.homebrew.effects.form.bonusChecks.${each}`)
            }
            onChange={(each) => {
              change({ checks: each });
            }}
          />
          {form.checks === 'skill' && (
            <SkillSelect
              value={form.skill}
              onChange={(skill) => {
                change({ skill });
              }}
            />
          )}
          {form.checks === 'ability' && (
            <AbilitySelect
              value={form.ability}
              onChange={(ability) => {
                change({ ability });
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
          change({ amount }, cleared);
        }}
      />
      <WhenField
        value={form.when}
        variant={PROFICIENCY_ROLLS.some((to) => to === form.to) ? 'roll' : 'holder'}
        onChange={(when) => {
          change({ when });
        }}
      />
      <InStateField
        state={form.state}
        props={props}
        onChange={(state, cleared) => {
          change({ state }, cleared);
        }}
      />
    </>
  );
}

// Advantage or disadvantage on a kind of roll, narrowed by at most one part.
export function AdvantageFields(props: Props<'advantage' | 'disadvantage'>) {
  const { t } = useTranslation();
  const { form, issues, entryType, register, onChange } = props;
  const hintId = useId();

  function change(patch: Partial<Omit<FormOf<'advantage'>, 'kind'>>, cleared: readonly EffectField[] = []) {
    onChange({ ...form, ...patch }, cleared);
  }

  return (
    <>
      <EnumSelect
        label={t('library.homebrew.effects.form.on')}
        value={form.on}
        options={ADVANTAGE_ON}
        optionLabel={(on) => t(`library.homebrew.effects.form.ons.${on}`)}
        onChange={(on) => {
          change({ on });
        }}
      />
      {form.on === 'attack' && (
        <WeaponScopeSelect
          value={form.weapon}
          entryType={entryType}
          onChange={(weapon) => {
            change({ weapon });
          }}
        />
      )}
      {(form.on === 'save' || form.on === 'check') && (
        <EnumSelect
          label={t('library.homebrew.form.ability')}
          value={form.ability}
          options={['', ...ABILITIES] as const}
          optionLabel={(ability) => (ability === '' ? t('library.homebrew.effects.form.anyAbility') : t(`abilities.${ability}`))}
          onChange={(ability) => {
            change({ ability });
          }}
        />
      )}
      {form.on === 'skill' && (
        <SkillSelect
          value={form.skill}
          onChange={(skill) => {
            change({ skill });
          }}
        />
      )}
      <DialogField
        label={t('library.homebrew.effects.form.against')}
        value={form.against}
        issue={issues.against}
        hintId={hintId}
        inputRef={register('against')}
        onChange={(against) => {
          change({ against }, ['against']);
        }}
      />
      <p id={hintId} className={homebrew.none}>
        {t('library.homebrew.effects.form.againstHint')}
      </p>
      <WhenField
        value={form.when}
        variant="line"
        onChange={(when) => {
          change({ when });
        }}
      />
      <InStateField
        state={form.state}
        props={props}
        onChange={(state, cleared) => {
          change({ state }, cleared);
        }}
      />
    </>
  );
}

// An attack of the character's own body: its name, damage and the abilities it may use.
export function NaturalWeaponFields(props: Props<'naturalWeapon'>) {
  const { t } = useTranslation();
  const { form, issues, register, onChange } = props;
  const hintId = useId();

  function change(patch: Partial<FormOf<'naturalWeapon'>>, cleared: readonly EffectField[] = []) {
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
      <Check
        label={t('library.homebrew.effects.form.martialArts')}
        checked={form.martialArts}
        onChange={(martialArts) => {
          change({ martialArts }, ['dice']);
        }}
      />
      {!form.martialArts && (
        <DialogField
          label={t('library.homebrew.effects.form.dice')}
          value={form.dice}
          issue={issues.dice}
          inputRef={register('dice')}
          onChange={(dice) => {
            change({ dice }, ['dice']);
          }}
        />
      )}
      <DialogField
        label={t('library.homebrew.effects.form.damage')}
        value={form.damageType}
        issue={issues.damageType}
        inputRef={register('damageType')}
        onChange={(damageType) => {
          change({ damageType }, ['damageType']);
        }}
      />
      <CheckGroup
        legend={t('library.homebrew.effects.form.weaponAbilities')}
        describedBy={hintId}
        values={form.abilities}
        options={ABILITIES}
        optionLabel={(ability) => t(`abilities.${ability}`)}
        onChange={(abilities) => {
          change({ abilities });
        }}
      />
      <p id={hintId} className={homebrew.none}>
        {t('library.homebrew.effects.form.weaponAbilitiesHint')}
      </p>
      <InStateField
        state={form.state}
        props={props}
        onChange={(state, cleared) => {
          change({ state }, cleared);
        }}
      />
    </>
  );
}

export function NaturalWeaponMoreFields({ form, issues, register, onChange }: Props<'naturalWeapon'>) {
  const { t } = useTranslation();

  function change(patch: Partial<FormOf<'naturalWeapon'>>, cleared: readonly EffectField[] = []) {
    onChange({ ...form, ...patch }, cleared);
  }

  return (
    <>
      <DialogField
        label={t('library.homebrew.effects.form.reach')}
        value={form.reach}
        issue={issues.reach}
        inputMode="numeric"
        inputRef={register('reach')}
        onChange={(reach) => {
          change({ reach }, ['reach']);
        }}
      />
      <Check
        label={t('library.homebrew.effects.form.proficient')}
        checked={form.proficient}
        onChange={(proficient) => {
          change({ proficient, proficientStated: false });
        }}
      />
      <EnumSelect
        label={t('library.homebrew.effects.form.magical')}
        value={form.magical}
        options={MAGICAL_KINDS}
        optionLabel={(magical) => t(`library.homebrew.effects.form.magicals.${magical}`)}
        onChange={(magical) => {
          change({ magical, magicalStated: false }, ['magicalLevel']);
        }}
      />
      {form.magical === 'level' && (
        <DialogField
          label={t('library.homebrew.effects.form.magicalLevel')}
          value={form.magicalLevel}
          issue={issues.magicalLevel}
          inputMode="numeric"
          inputRef={register('magicalLevel')}
          onChange={(magicalLevel) => {
            change({ magicalLevel }, ['magicalLevel']);
          }}
        />
      )}
      <Check
        label={t('library.homebrew.effects.form.unarmed')}
        checked={form.unarmed}
        onChange={(unarmed) => {
          change({ unarmed });
        }}
      />
    </>
  );
}

// A resource: its name, how many uses, and when they come back.
export function ResourceFields({ form, issues, register, onChange }: Props<'resource'>) {
  const { t } = useTranslation();
  const hintId = useId();
  const byLevel = form.uses.kind === 'perLevel';
  const amountField = 'recovery.amount';
  const shortRestField = 'recovery.shortRestAmount';

  function change(patch: Partial<FormOf<'resource'>>, cleared: readonly EffectField[] = []) {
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
      <ValueField
        legend={t('library.homebrew.effects.form.uses')}
        {...(byLevel ? { describedBy: hintId } : {})}
        form={form.uses}
        issues={issues}
        register={register}
        onChange={(uses, cleared) => {
          change({ uses }, cleared);
        }}
      />
      {byLevel && (
        <p id={hintId} className={homebrew.none}>
          {t('library.homebrew.effects.form.unlimitedHint')}
        </p>
      )}
      <RecoveryFields
        legend={t('library.homebrew.effects.form.usesBack')}
        form={form.recovery}
        issues={recoveryIssuesUnder(issues, 'recovery')}
        amountRef={register(amountField)}
        shortRestRef={register(shortRestField)}
        onChange={(patch) => {
          change({ recovery: { ...form.recovery, ...patch } }, [amountField, shortRestField]);
        }}
        onChangeText={(field, value) => {
          change({ recovery: { ...form.recovery, [field]: value } }, [`recovery.${field}`]);
        }}
      />
    </>
  );
}

const ADD_STEP = 'addStep';

// Pool, a pool shared with other entries, and recovery that changes at a level.
export function ResourceMoreFields({ form, issues, library, entryType, register, onChange }: Props<'resource'>) {
  const { t } = useTranslation();
  const focus = useFocusAfter();
  const shared = withKept(
    [...sharedPoolsOf(library.entries)].map(([key, names]) => ({ value: key, label: names.join(t('automation.namesSeparator')) })),
    form.sharedAs === '' || form.sharedAs === SHARED_NEW ? [] : [form.sharedAs],
    (key) => upperFirst(key.replaceAll('-', ' ')),
  );

  function change(patch: Partial<FormOf<'resource'>>, cleared: readonly EffectField[] = []) {
    onChange({ ...form, ...patch }, cleared);
  }

  function changeStep(index: number, patch: Partial<RecoveryStepForm>, cleared: readonly EffectField[]) {
    change({ recoveryFrom: form.recoveryFrom.map((row, at) => (at === index ? { ...row, ...patch } : row)) }, cleared);
  }

  return (
    <>
      <Check
        label={t('resources.form.pool')}
        checked={form.pool}
        onChange={(pool) => {
          change({ pool, poolStated: false });
        }}
      />
      {(entryType !== 'magic-item' || form.sharedAs !== '') && (
        <>
          <SelectField
            label={t('library.homebrew.effects.form.sharedAs')}
            value={form.sharedAs}
            choices={[
              { value: '', label: t('library.homebrew.effects.form.sharedNone') },
              ...shared,
              { value: SHARED_NEW, label: t('library.homebrew.effects.form.sharedNew') },
            ]}
            onChange={(sharedAs) => {
              change({ sharedAs });
            }}
          />
          <p className={homebrew.none}>{t('library.homebrew.effects.form.sharedHint')}</p>
        </>
      )}
      <fieldset className={homebrew.group}>
        <legend className={homebrew.legend}>{t('library.homebrew.effects.form.recoveryFrom')}</legend>
        {form.recoveryFrom.length > 0 && (
          <ul className={homebrew.rows}>
            {form.recoveryFrom.map((row, index) => {
              const [levelField = 'recoveryFrom', amountField = 'recoveryFrom', shortRestField = 'recoveryFrom'] = recoveryStepFields(index);
              const prefix = `recoveryFrom.${String(index)}` as const;
              return (
                <li key={index} className={homebrew.box}>
                  <DialogField
                    label={t('library.homebrew.form.stepLevel')}
                    value={row.level}
                    issue={issues[levelField]}
                    inputMode="numeric"
                    inputRef={(element) => {
                      register(levelField)(element);
                      focus.track(`level.${String(index)}`)(element);
                    }}
                    action={
                      <button
                        type="button"
                        className={homebrew.button}
                        aria-label={t('library.homebrew.form.removeLevel', { level: row.level.trim() === '' ? String(index + 1) : row.level.trim() })}
                        onClick={() => {
                          focus.focusNext(ADD_STEP);
                          change(
                            { recoveryFrom: form.recoveryFrom.filter((_, at) => at !== index) },
                            [...form.recoveryFrom.flatMap((_, at) => recoveryStepFields(at)), 'recoveryFrom'],
                          );
                        }}
                      >
                        {t('library.homebrew.remove')}
                      </button>
                    }
                    onChange={(level) => {
                      changeStep(index, { level }, [levelField]);
                    }}
                  />
                  <RecoveryFields
                    legend={t('library.homebrew.effects.form.usesBack')}
                    form={row.recovery}
                    issues={recoveryIssuesUnder(issues, prefix)}
                    amountRef={register(amountField)}
                    shortRestRef={register(shortRestField)}
                    onChange={(patch) => {
                      changeStep(index, { recovery: { ...row.recovery, ...patch } }, [amountField, shortRestField]);
                    }}
                    onChangeText={(field, value) => {
                      changeStep(index, { recovery: { ...row.recovery, [field]: value } }, [`${prefix}.${field}`]);
                    }}
                  />
                </li>
              );
            })}
          </ul>
        )}
        <AddButton
          label={t('library.homebrew.form.addStep')}
          count={form.recoveryFrom.length}
          max={FEATURE_LEVEL.max}
          buttonRef={(element) => {
            register('recoveryFrom')(element);
            focus.track(ADD_STEP)(element);
          }}
          onAdd={() => {
            focus.focusNext(`level.${String(form.recoveryFrom.length)}`);
            change({ recoveryFrom: [...form.recoveryFrom, blankRecoveryStep()] }, ['recoveryFrom']);
          }}
        />
      </fieldset>
    </>
  );
}

// A state: its name, how long it lasts, the gear it needs and what ends it.
export function StateFields({ form, issues, register, onChange }: Props<'state'>) {
  const { t } = useTranslation();

  function change(patch: Partial<FormOf<'state'>>, cleared: readonly EffectField[] = []) {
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
      <DialogField
        label={t('library.homebrew.effects.form.lasts')}
        value={form.lasts}
        issue={issues.lasts}
        inputRef={register('lasts')}
        onChange={(lasts) => {
          change({ lasts }, ['lasts']);
        }}
      />
      <WhenField
        value={form.when}
        variant="line"
        onChange={(when) => {
          change({ when });
        }}
      />
      {MADE_FOR_WHEN.some((when) => when === form.when) && (
        <Check
          label={t('library.homebrew.effects.form.unlessMadeFor')}
          checked={form.unlessMadeFor}
          onChange={(unlessMadeFor) => {
            change({ unlessMadeFor });
          }}
        />
      )}
      <CheckGroup
        legend={t('library.homebrew.effects.form.endsOn')}
        values={form.endsOn}
        options={STATE_ENDS}
        optionLabel={(end) => t(`library.homebrew.effects.form.stateEnds.${end}`)}
        onChange={(endsOn) => {
          change({ endsOn });
        }}
      />
    </>
  );
}

// Another entry's state: how long it lasts while the holder has this, and the lines of that entry it removes.
export function StateChangeFields(props: Props<'stateChange'>) {
  const { t } = useTranslation();
  const { form, issues, library, packId, slug, nameOf, register, onChange } = props;
  const holder = form.target.owner === null ? null : namedHolder(library.entries, form.target.owner, 'state');
  const lines = holder === null ? [] : lineNames(holder.entry.entry);
  const choices = dropChoices(form.drops, lines);
  const goneId = useId();

  function change(patch: Partial<FormOf<'stateChange'>>, cleared: readonly EffectField[] = []) {
    onChange({ ...form, ...patch }, cleared);
  }

  return (
    <>
      <ReferenceField
        kind="state"
        prefix="target"
        label={t('library.homebrew.effects.form.stateEntry')}
        otherOnly
        form={form.target}
        own={[]}
        issues={issues}
        library={library}
        packId={packId}
        slug={slug}
        nameOf={nameOf}
        register={register}
        onChange={(target, cleared) => {
          change({ target, ...(target.owner === form.target.owner ? {} : { drops: [] }) }, cleared);
        }}
      />
      <DialogField
        label={t('library.homebrew.effects.form.changedLasts')}
        value={form.lasts}
        issue={issues.lasts}
        inputRef={register('lasts')}
        onChange={(lasts) => {
          change({ lasts }, ['lasts']);
        }}
      />
      {form.target.owner !== null && (
        <fieldset className={homebrew.group}>
          <legend className={homebrew.legend}>{t('library.homebrew.effects.form.drops')}</legend>
          {lines.length === 0 && <p className={homebrew.none}>{t('library.homebrew.effects.form.noLines')}</p>}
          {choices.length > 0 && (
            <div className={homebrew.checks}>
              {choices.map(({ name, gone }, index) => (
                <div key={name}>
                  <Check
                    label={name}
                    checked={form.drops.includes(name)}
                    {...(gone ? { describedBy: `${goneId}-${String(index)}` } : {})}
                    onChange={(on) => {
                      change({ drops: toggled(form.drops, name, on, choices.map((choice) => choice.name)) });
                    }}
                  />
                  {gone && (
                    <p id={`${goneId}-${String(index)}`} className={homebrew.none}>
                      {t('library.homebrew.effects.form.lineGone')}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </fieldset>
      )}
    </>
  );
}

// "Goes with line": one of the entry's own lines a note shows with on the Actions tab, or none for its first line.
export function NoteLineField({ line, lines, onChange }: { line: string; lines: readonly string[]; onChange: (line: string) => void }) {
  const { t } = useTranslation();
  const goneId = useId();
  const choices = dropChoices(line === '' ? [] : [line], lines);
  const gone = choices.some((choice) => choice.gone);

  return (
    <div>
      <SelectField
        label={t('library.homebrew.effects.form.noteLine')}
        value={line}
        choices={[{ value: '', label: t('library.homebrew.effects.form.noLine') }, ...choices.map(({ name }) => ({ value: name, label: name }))]}
        {...(gone ? { describedBy: goneId } : {})}
        onChange={onChange}
      />
      {gone && (
        <p id={goneId} className={homebrew.none}>
          {t('library.homebrew.effects.form.noteLineGone')}
        </p>
      )}
    </div>
  );
}

const WITHIN_FIELDS: readonly EffectField[] = [...referenceFields('within'), 'from'];

// The state it sits inside, and an option picked when it starts: one of a feature's options, or a creature, which makes
// the state a form.
export function StateMoreFields(props: Props<'state'>) {
  const { t } = useTranslation();
  const { form, issues, library, packId, slug, entryType, nameOf, own, register, onChange } = props;
  const optionsErrorId = useId();
  const froms = FEATURE_FROMS.filter((from) => from !== 'children' || entryType === 'feature' || form.pickFrom === 'children');
  const pickFields = effectMoreFields(form).filter((field) => !WITHIN_FIELDS.includes(field));

  function change(patch: Partial<FormOf<'state'>>, cleared: readonly EffectField[] = []) {
    onChange({ ...form, ...patch }, cleared);
  }

  return (
    <>
      <ReferenceField
        kind="state"
        prefix="within"
        label={t('library.homebrew.effects.form.within')}
        noneLabel={t('library.homebrew.effects.form.noWithin')}
        form={form.within}
        own={own.state.filter((state) => state.id !== form.id)}
        issues={issues}
        library={library}
        packId={packId}
        slug={slug}
        nameOf={nameOf}
        register={register}
        onChange={(within, cleared) => {
          change({ within }, cleared);
        }}
      />
      <Check
        label={t('library.homebrew.effects.form.statePick')}
        checked={form.pick}
        onChange={(pick) => {
          change({ pick, ...(pick && !froms.includes(form.pickFrom) ? { pickFrom: 'childrenOf' as const } : {}) }, pickFields);
        }}
      />
      {form.pick && (
        <>
          <EnumSelect
            label={t('library.homebrew.effects.form.pickKind')}
            value={form.pickKind}
            options={PICK_KINDS}
            optionLabel={(kind) => t(`library.homebrew.effects.form.pickKinds.${kind}`)}
            onChange={(pickKind) => {
              change({ pickKind, ...(pickKind === 'feature' ? { pickFrom: featurePickFrom(form.pickFrom, entryType === 'feature') } : {}) }, pickFields);
            }}
          />
          {form.pickKind === 'creature' && (
            <>
              <CreatureFilterFields
                form={form.pickCreatures}
                issues={issues}
                library={library}
                packId={packId}
                nameOf={nameOf}
                register={register}
                onChange={(pickCreatures, cleared) => {
                  change({ pickCreatures }, cleared);
                }}
              />
              <CreatureFilterMoreFields
                form={form.pickCreatures}
                widen={false}
                issues={issues}
                register={register}
                onChange={(pickCreatures, cleared) => {
                  change({ pickCreatures }, cleared);
                }}
              />
            </>
          )}
          {form.pickKind === 'feature' && (
            <EnumSelect
              label={t('library.homebrew.effects.form.featureFrom')}
              value={form.pickFrom}
              options={froms}
              optionLabel={(from) => t(`library.homebrew.effects.form.featureFroms.${from}`)}
              onChange={(pickFrom) => {
                change({ pickFrom }, ['pickParent', 'pickOptions']);
              }}
            />
          )}
          {form.pickKind === 'feature' && form.pickFrom === 'childrenOf' && (
            <Picked
              field="pickParent"
              label={t('library.homebrew.effects.form.feature')}
              title={t('library.homebrew.effects.pickers.parent')}
              types={['feature']}
              only={(entry) => slugOf(entry) !== slug && hasOptions(library, entry)}
              empty={t('library.homebrew.effects.form.noParents')}
              slug={form.pickParent}
              issue={issues.pickParent}
              library={library}
              packId={packId}
              nameOf={nameOf}
              register={register}
              onPick={(pickParent) => {
                change({ pickParent }, ['pickParent']);
              }}
            />
          )}
          {form.pickKind === 'feature' && form.pickFrom === 'list' && (
            <div
              ref={register('pickOptions')}
              tabIndex={-1}
              className={effects.pick}
              {...(issues.pickOptions === undefined ? {} : { 'aria-describedby': optionsErrorId })}
            >
              <PickList
                legend={t('library.homebrew.effects.form.features')}
                addLabel={t('library.homebrew.pickers.requiredFeature')}
                slugs={form.pickFeatures}
                max={PACK_LIMITS.choiceOptionsMax}
                picker={{ library, title: t('library.homebrew.effects.pickers.option'), types: ['feature'], only: (entry) => slugOf(entry) !== slug }}
                nameOf={(picked) => nameOf(packId, 'feature', picked)}
                onChange={(pickFeatures) => {
                  change({ pickFeatures }, ['pickOptions']);
                }}
              />
              <FieldMessage id={optionsErrorId} issue={issues.pickOptions ?? null} />
            </div>
          )}
          <EnumSelect
            label={t('library.homebrew.effects.form.pickChange')}
            value={form.change}
            options={PICK_CHANGES}
            optionLabel={(each) => t(`library.homebrew.effects.form.pickChanges.${each}`)}
            onChange={(each) => {
              change({ change: each }, ['changeLevel']);
            }}
          />
          {form.change === 'level' && (
            <DialogField
              label={t('library.homebrew.effects.form.changeLevel')}
              value={form.changeLevel}
              issue={issues.changeLevel}
              inputMode="numeric"
              inputRef={register('changeLevel')}
              onChange={(changeLevel) => {
                change({ changeLevel }, ['changeLevel']);
              }}
            />
          )}
        </>
      )}
    </>
  );
}
