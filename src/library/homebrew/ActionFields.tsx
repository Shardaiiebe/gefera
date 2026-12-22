import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { referencedName } from '@/domain/choiceIds';
import {
  blankCostForm,
  costFields,
  creatureFilterFields,
  effectMoreFields,
  HEAL_PREFIX,
  MAX_LEVEL_KINDS,
  REGAIN_AMOUNTS,
  REGAIN_KINDS,
  regainFields,
  type EffectField,
  type FormOf,
  type HealForm,
  type ReferenceForm,
  type RegainForm,
} from '@/domain/effectForm';
import { ACTION_TYPES, SLOT_KINDS } from '@/domain/effects';
import { ACTION_COSTS_MAX, LINE_SLOT } from '@/domain/packSchema';
import { DialogField } from '@/gear/DialogField';
import type { Library } from '@/platform/storage/packs';
import { SelectField } from '../SelectField';
import { CreatureFilterFields, CreatureFilterMoreFields } from './CreatureFilterFields';
import type { EffectFieldsProps } from './EffectFields';
import { AddButton, Check, EnumSelect, useFocusAfter } from './parts';
import { InStateField, IssueCheck } from './PlayFields';
import { ReferenceField, type OwnNamed } from './ReferenceField';
import { ValueField, WhenField } from './ValueField';
import homebrew from './homebrew.module.scss';

type ActionProps = EffectFieldsProps & { form: FormOf<'action'> };

const ADD_COST = 'addCost';
const costKey = (index: number) => `cost.${String(index)}`;
// The messages of the rare parts that refuse a started state or a regain, which change with them.
const LINE_RULE_FIELDS = ['ownCreatures', 'bringsUp', 'slot', 'heal'] as const satisfies readonly EffectField[];
const SLOT_LEVELS = Array.from({ length: LINE_SLOT.max - LINE_SLOT.min + 1 }, (_, index) => LINE_SLOT.min + index);

// Whether the state a line starts picks a creature, as this entry's effects or the library declare it.
function startsForm(starts: ReferenceForm, own: OwnNamed, library: Library): boolean {
  const reference = starts.id === null ? null : starts.of === 'own' ? `#${starts.id}` : starts.of === 'other' && starts.owner !== null ? `${starts.owner}#${starts.id}` : null;
  return reference !== null && referencedName(reference, 'creature', own.creature, library.entries) !== null;
}

// A line on the Actions tab: how it is used, what it spends, the state it starts, and when it can be used.
export function ActionFields(props: ActionProps) {
  const { t } = useTranslation();
  const { form, issues, library, packId, slug, nameOf, own, register, onChange } = props;
  const focus = useFocusAfter();
  const hintId = useId();
  const allCostFields = [...form.costs.flatMap((_, index) => costFields(index)), 'costs'] as const;

  function change(patch: Partial<FormOf<'action'>>, cleared: readonly EffectField[] = []) {
    onChange({ ...form, ...patch }, cleared);
  }

  return (
    <>
      <EnumSelect
        label={t('library.homebrew.effects.form.actionType')}
        value={form.type}
        options={ACTION_TYPES}
        optionLabel={(type) => t(`library.homebrew.effects.summary.actionTypes.${type}`)}
        onChange={(type) => {
          change({ type }, ['onInitiative']);
        }}
      />
      <DialogField
        label={t('library.homebrew.effects.form.lineName')}
        value={form.name}
        issue={issues.name}
        hintId={hintId}
        inputRef={register('name')}
        onChange={(name) => {
          change({ name }, ['name']);
        }}
      />
      <p id={hintId} className={homebrew.none}>
        {t('library.homebrew.effects.form.lineNameHint')}
      </p>
      <fieldset className={homebrew.group}>
        <legend className={homebrew.legend}>{t('library.homebrew.effects.form.costs')}</legend>
        {form.costs.length === 0 ? (
          <p className={homebrew.none}>{t('library.homebrew.effects.form.noCosts')}</p>
        ) : (
          <ul className={homebrew.rows}>
            {form.costs.map((cost, index) => {
              const prefix = `costs.${String(index)}` as const;
              return (
                <li key={index} className={homebrew.box}>
                  <ReferenceField
                    kind="resource"
                    prefix={prefix}
                    label={t('library.homebrew.effects.form.resource')}
                    form={cost.resource}
                    own={own.resource}
                    issues={issues}
                    library={library}
                    packId={packId}
                    slug={slug}
                    nameOf={nameOf}
                    register={(field) => (element) => {
                      register(field)(element);
                      if (field === prefix) {
                        focus.track(costKey(index))(element);
                      }
                    }}
                    onChange={(resource, cleared) => {
                      change({ costs: form.costs.map((row, at) => (at === index ? { ...row, resource } : row)) }, [...cleared, 'regainResource']);
                    }}
                  />
                  <DialogField
                    label={t('library.homebrew.effects.form.costAmount')}
                    value={cost.amount}
                    issue={issues[`${prefix}.amount`]}
                    inputMode="numeric"
                    inputRef={register(`${prefix}.amount`)}
                    action={
                      <button
                        type="button"
                        className={homebrew.button}
                        aria-label={t('library.homebrew.effects.form.removeCost', { number: index + 1 })}
                        onClick={() => {
                          focus.focusNext(ADD_COST);
                          change({ costs: form.costs.filter((_, at) => at !== index) }, [...allCostFields, 'regainResource', 'onInitiative', 'heal']);
                        }}
                      >
                        {t('library.homebrew.remove')}
                      </button>
                    }
                    onChange={(amount) => {
                      change({ costs: form.costs.map((row, at) => (at === index ? { ...row, amount } : row)) }, [`${prefix}.amount`]);
                    }}
                  />
                </li>
              );
            })}
          </ul>
        )}
        <AddButton
          label={t('library.homebrew.effects.form.addCost')}
          count={form.costs.length}
          max={ACTION_COSTS_MAX}
          buttonRef={(element) => {
            register('costs')(element);
            focus.track(ADD_COST)(element);
          }}
          onAdd={() => {
            focus.focusNext(costKey(form.costs.length));
            change({ costs: [...form.costs, blankCostForm()] }, ['costs', 'onInitiative', 'heal']);
          }}
        />
      </fieldset>
      <ReferenceField
        kind="state"
        prefix="starts"
        label={t('library.homebrew.effects.form.starts')}
        noneLabel={t('library.homebrew.effects.form.noState')}
        form={form.starts}
        own={own.state}
        issues={issues}
        library={library}
        packId={packId}
        slug={slug}
        nameOf={nameOf}
        register={register}
        onChange={(starts, cleared) => {
          change({ starts }, [...cleared, 'regain', ...LINE_RULE_FIELDS]);
        }}
      />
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
          change({ state }, [...cleared, 'starts', 'unlessState']);
        }}
      />
    </>
  );
}

// The state the line is off in, and what one use gives back: spell slots, uses of a resource, or uses for a spent slot.
export function ActionMoreFields(props: ActionProps) {
  const { t } = useTranslation();
  const { form, issues, library, packId, slug, nameOf, own, register, onChange } = props;
  const { regain } = form;
  const ownResources = own.resource;

  function change(patch: Partial<RegainForm>, cleared: readonly EffectField[] = []) {
    onChange({ ...form, regain: { ...regain, ...patch } }, cleared);
  }

  const resourceField = (prefix: 'price' | 'regainResource', label: string) => (
    <ReferenceField
      kind="resource"
      prefix={prefix}
      label={label}
      form={prefix === 'price' ? regain.price : regain.resource}
      own={ownResources}
      issues={issues}
      library={library}
      packId={packId}
      slug={slug}
      nameOf={nameOf}
      register={register}
      onChange={(reference, cleared) => {
        change(prefix === 'price' ? { price: reference } : { resource: reference }, cleared);
      }}
    />
  );
  const slotKind = (
    <SelectField
      label={t('library.homebrew.effects.form.slotKind')}
      value={regain.of}
      choices={SLOT_KINDS.map((of) => ({ value: of, label: t(`library.homebrew.effects.form.slotKinds.${of}`) }))}
      issue={issues.regainOf}
      selectRef={register('regainOf')}
      onChange={(text) => {
        const of = SLOT_KINDS.find((candidate) => candidate === text);
        if (of !== undefined) {
          change({ of, ofStated: false }, ['regainOf']);
        }
      }}
    />
  );

  return (
    <>
      <ReferenceField
        kind="state"
        prefix="unlessState"
        label={t('library.homebrew.effects.form.unlessState')}
        noneLabel={t('library.homebrew.effects.form.noState')}
        form={form.unlessState}
        own={own.state}
        issues={issues}
        library={library}
        packId={packId}
        slug={slug}
        nameOf={nameOf}
        register={register}
        onChange={(unlessState, cleared) => {
          onChange({ ...form, unlessState }, cleared);
        }}
      />
      <SelectField
        label={t('library.homebrew.effects.form.regain')}
        value={regain.kind}
        choices={REGAIN_KINDS.map((kind) => ({ value: kind, label: t(`library.homebrew.effects.form.regainKinds.${kind}`) }))}
        issue={issues.regain}
        selectRef={register('regain')}
        onChange={(text) => {
          const kind = REGAIN_KINDS.find((candidate) => candidate === text);
          if (kind !== undefined) {
            change({ kind }, [...regainFields(regain), ...LINE_RULE_FIELDS]);
          }
        }}
      />
      {regain.kind === 'slots' && (
        <>
          {slotKind}
          <Check
            label={t('library.homebrew.effects.form.allSlots')}
            checked={regain.all}
            onChange={(all) => {
              change({ all }, regainFields(regain));
            }}
          />
          {!regain.all && (
            <>
              <DialogField
                label={t('library.homebrew.effects.form.slotCount')}
                value={regain.count}
                issue={issues.regainCount}
                inputMode="numeric"
                inputRef={register('regainCount')}
                onChange={(count) => {
                  change({ count }, ['regainCount']);
                }}
              />
              <Check
                label={t('library.homebrew.effects.form.limitLevels')}
                checked={regain.limitLevels}
                onChange={(limitLevels) => {
                  change({ limitLevels }, ['regainCount', ...regainFields(regain).filter((field) => field.startsWith('regainLevels'))]);
                }}
              />
              {regain.limitLevels && (
                <ValueField
                  legend={t('library.homebrew.effects.form.levelsTotal')}
                  prefix="regainLevels"
                  form={regain.levels}
                  issues={issues}
                  register={register}
                  onChange={(levels, cleared) => {
                    change({ levels }, cleared);
                  }}
                />
              )}
              <EnumSelect
                label={t('library.homebrew.effects.form.highestSlot')}
                value={regain.maxLevel}
                options={MAX_LEVEL_KINDS}
                optionLabel={(kind) => t(`library.homebrew.effects.form.highestSlots.${kind}`)}
                onChange={(maxLevel) => {
                  change({ maxLevel }, ['regainDie', ...regainFields(regain).filter((field) => field.startsWith('regainMax'))]);
                }}
              />
              {regain.maxLevel === 'value' && (
                <ValueField
                  legend={t('library.homebrew.effects.form.highestSlot')}
                  prefix="regainMax"
                  form={regain.maxValue}
                  issues={issues}
                  register={register}
                  onChange={(maxValue, cleared) => {
                    change({ maxValue }, cleared);
                  }}
                />
              )}
              {regain.maxLevel === 'rolled' && (
                <DialogField
                  label={t('library.homebrew.effects.form.die')}
                  value={regain.die}
                  issue={issues.regainDie}
                  inputMode="numeric"
                  inputRef={register('regainDie')}
                  onChange={(die) => {
                    change({ die }, ['regainDie']);
                  }}
                />
              )}
              <Check
                label={t('library.homebrew.effects.form.buy')}
                checked={regain.buy}
                onChange={(buy) => {
                  change({ buy }, ['price', 'price.entry', 'prices', 'regainOf']);
                }}
              />
              {regain.buy && (
                <>
                  {resourceField('price', t('library.homebrew.effects.form.resource'))}
                  <DialogField
                    label={t('library.homebrew.effects.form.prices')}
                    value={regain.prices}
                    issue={issues.prices}
                    inputRef={register('prices')}
                    onChange={(prices) => {
                      change({ prices }, ['prices']);
                    }}
                  />
                </>
              )}
              <Check
                label={t('library.homebrew.effects.form.mayDecline')}
                checked={regain.optional}
                onChange={(optional) => {
                  change({ optional });
                }}
              />
            </>
          )}
        </>
      )}
      {regain.kind === 'resource' && (
        <>
          {resourceField('regainResource', t('library.homebrew.effects.form.resource'))}
          <EnumSelect
            label={t('library.homebrew.effects.form.regainAmount')}
            value={regain.amount}
            options={REGAIN_AMOUNTS}
            optionLabel={(amount) => t(`library.homebrew.effects.form.regainAmounts.${amount}`)}
            onChange={(amount) => {
              change({ amount }, ['regainAmount']);
            }}
          />
          {regain.amount === 'number' && (
            <DialogField
              label={t('library.homebrew.effects.form.number')}
              value={regain.amountNumber}
              issue={issues.regainAmount}
              inputMode="numeric"
              inputRef={register('regainAmount')}
              onChange={(amountNumber) => {
                change({ amountNumber }, ['regainAmount']);
              }}
            />
          )}
          <IssueCheck
            field="onInitiative"
            label={t('library.homebrew.effects.form.onInitiative')}
            checked={regain.onInitiative}
            issue={issues.onInitiative}
            register={register}
            onChange={(onInitiative) => {
              change({ onInitiative }, ['onInitiative', 'afterShortRest']);
            }}
          />
        </>
      )}
      {regain.kind === 'fromSlot' && (
        <>
          {slotKind}
          {resourceField('regainResource', t('library.homebrew.effects.form.resource'))}
          <DialogField
            label={t('library.homebrew.effects.form.perSlotLevel')}
            value={regain.perLevel}
            issue={issues.perLevel}
            inputRef={register('perLevel')}
            onChange={(perLevel) => {
              change({ perLevel }, ['perLevel']);
            }}
          />
        </>
      )}
      {regain.kind !== 'none' && (
        <IssueCheck
          field="afterShortRest"
          label={t('library.homebrew.effects.form.afterShortRest')}
          checked={regain.afterShortRest}
          issue={issues.afterShortRest}
          register={register}
          onChange={(afterShortRest) => {
            change({ afterShortRest }, ['afterShortRest', 'onInitiative']);
          }}
        />
      )}
      <LineRareFields {...props} />
    </>
  );
}

// The creatures of the form the line starts, offered only when it starts one, the companion it brings up, the slot it
// spends and what it heals.
function LineRareFields(props: ActionProps) {
  const { t } = useTranslation();
  const { form, issues, library, packId, slug, nameOf, own, register, onChange } = props;
  const slotHintId = useId();
  const filter = creatureFilterFields(form.creatures);
  const healFields = effectMoreFields(form).filter((field) => field.startsWith('heal'));

  function change(patch: Partial<FormOf<'action'>>, cleared: readonly EffectField[] = []) {
    onChange({ ...form, ...patch }, cleared);
  }

  function changeHeal(patch: Partial<HealForm>, cleared: readonly EffectField[] = []) {
    change({ heal: { ...form.heal, ...patch } }, cleared);
  }

  return (
    <>
      {(form.ownCreatures || startsForm(form.starts, own, library)) && (
        <IssueCheck
          field="ownCreatures"
          label={t('library.homebrew.effects.form.ownCreatures')}
          checked={form.ownCreatures}
          issue={issues.ownCreatures}
          register={register}
          onChange={(ownCreatures) => {
            change({ ownCreatures }, ['ownCreatures', ...filter.own, ...filter.more]);
          }}
        />
      )}
      {form.ownCreatures && (
        <>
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
          <CreatureFilterMoreFields
            form={form.creatures}
            widen={false}
            issues={issues}
            register={register}
            onChange={(creatures, cleared) => {
              change({ creatures }, cleared);
            }}
          />
        </>
      )}
      <ReferenceField
        kind="companion"
        prefix="bringsUp"
        label={t('library.homebrew.effects.form.bringsUp')}
        noneLabel={t('library.homebrew.effects.form.noCompanion')}
        form={form.bringsUp}
        own={own.companion}
        issues={issues}
        library={library}
        packId={packId}
        slug={slug}
        nameOf={nameOf}
        register={register}
        onChange={(bringsUp, cleared) => {
          change({ bringsUp }, [...cleared, 'heal']);
        }}
      />
      <SelectField
        label={t('library.homebrew.effects.form.lineSlot')}
        value={form.slot}
        choices={[
          { value: '', label: t('library.homebrew.effects.form.noSlot') },
          ...SLOT_LEVELS.map((level) => ({ value: String(level), label: t('library.homebrew.effects.form.slotLevel', { level }) })),
        ]}
        issue={issues.slot}
        describedBy={slotHintId}
        selectRef={register('slot')}
        onChange={(slot) => {
          change({ slot }, ['slot', 'healPerSlotLevel', 'heal']);
        }}
      />
      <p id={slotHintId} className={homebrew.none}>
        {t('library.homebrew.effects.form.lineSlotHint')}
      </p>
      <IssueCheck
        field="heal"
        label={t('library.homebrew.effects.form.heals')}
        checked={form.heals}
        issue={issues.heal}
        register={register}
        onChange={(heals) => {
          change({ heals }, healFields);
        }}
      />
      {form.heals && (
        <>
          <DialogField
            label={t('library.homebrew.effects.form.healDice')}
            value={form.heal.dice}
            issue={issues.healDice}
            inputRef={register('healDice')}
            onChange={(dice) => {
              changeHeal({ dice }, ['healDice']);
            }}
          />
          <Check
            label={t('library.homebrew.effects.form.healPlus')}
            checked={form.heal.plus}
            onChange={(plus) => {
              changeHeal({ plus }, healFields.filter((field) => field.startsWith(HEAL_PREFIX)));
            }}
          />
          {form.heal.plus && (
            <ValueField
              legend={t('library.homebrew.effects.form.healAmount')}
              prefix={HEAL_PREFIX}
              form={form.heal.amount}
              issues={issues}
              register={register}
              onChange={(amount, cleared) => {
                changeHeal({ amount }, cleared);
              }}
            />
          )}
          <IssueCheck
            field="healPerSlotLevel"
            label={t('library.homebrew.effects.form.healPerSlotLevel')}
            checked={form.heal.perSlotLevel}
            issue={issues.healPerSlotLevel}
            register={register}
            onChange={(perSlotLevel) => {
              changeHeal({ perSlotLevel }, ['healPerSlotLevel']);
            }}
          />
        </>
      )}
    </>
  );
}
