import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { FieldIssue } from '@/domain/characterInput';
import { isOtherBackgroundFeature, type FeatureOwnerType, type HomebrewType } from '@/domain/homebrewForm';
import {
  BODY_ARMOR_CLASSES,
  fieldsUnder,
  isSpellBonusTarget,
  PROFICIENCY_TYPES,
  SPEED_HOWS,
  VALUE_PREFIX,
  WEAPON_KINDS,
  type EffectField,
  type EffectForm,
  type EffectFormIssues,
  type FormOf,
} from '@/domain/effectForm';
import { AC_FORMULA_WHEN, ARMOR_CLASSES, SENSES, SPEED_MODES } from '@/domain/effects';
import { slugOf } from '@/domain/library';
import { DialogField } from '@/gear/DialogField';
import type { Library } from '@/platform/storage/packs';
import { ABILITIES } from '@/rules/abilities';
import { SKILL_IDS } from '@/rules/skills';
import type { NameLookup } from '../libraryView';
import { SelectField } from '../SelectField';
import { Check, EnumSelect, toggled, withKept } from './parts';
import { ActionFields, ActionMoreFields } from './ActionFields';
import { ChooseFields, ChooseMoreFields, SwapFields, SwapMoreFields } from './ChoiceFields';
import { CompanionFields, CompanionMoreFields, CreatureRuleFields, CreatureRuleMoreFields } from './CompanionFields';
import {
  AdvantageFields,
  BonusFields,
  InStateField,
  NaturalWeaponFields,
  NaturalWeaponMoreFields,
  NoteLineField,
  ResourceFields,
  ResourceMoreFields,
  StateChangeFields,
  StateFields,
  StateMoreFields,
} from './PlayFields';
import type { OwnNamed } from './ReferenceField';
import { isWeapon, Picked } from './Picked';
import { SpellBonusFields, SpellListFields, SpellsFields } from './SpellEffectFields';
import { StepsField, type RegisterEffectField } from './StepsField';
import { MoreFields, ValueField, WhenField } from './ValueField';
import homebrew from './homebrew.module.scss';

// What narrows the forms besides the entry type: a feature's owner, and a group whose saving throws come from elsewhere.
export interface EffectScope {
  featureOwner?: FeatureOwnerType;
  noSaves?: true;
}

export interface EffectFieldsProps {
  form: EffectForm;
  issues: EffectFormIssues;
  library: Library;
  packId: string;
  // The slug of the entry the effect is on, which never grants itself.
  slug: string;
  entryType: HomebrewType;
  scope: EffectScope;
  nameOf: NameLookup;
  // The resources and states the entry declares now, which references offer by name.
  own: OwnNamed;
  moreOpen: boolean;
  register: RegisterEffectField;
  onToggleMore: () => void;
  onChange: (form: EffectForm, cleared?: readonly EffectField[]) => void;
}

function ProficiencyFields({ form, issues, library, packId, scope, nameOf, register, onChange }: EffectFieldsProps & { form: FormOf<'proficiency'> }) {
  const { t } = useTranslation();
  const shared = { library, packId, nameOf, register };
  const types = PROFICIENCY_TYPES.filter((type) => type !== 'save' || scope.noSaves !== true || form.type === 'save');

  function change(patch: Partial<FormOf<'proficiency'>>, cleared?: readonly EffectField[]) {
    onChange({ ...form, ...patch }, cleared);
  }

  return (
    <>
      <EnumSelect
        label={t('library.homebrew.effects.form.proficiencyType')}
        value={form.type}
        options={types}
        optionLabel={(type) => t(`library.homebrew.effects.form.proficiencyTypes.${type}`)}
        onChange={(type) => {
          change({ type }, ['weapon', 'tool', 'language']);
        }}
      />
      {form.type === 'skill' && (
        <>
          <EnumSelect
            label={t('library.homebrew.effects.form.skill')}
            value={form.skill}
            options={SKILL_IDS}
            optionLabel={(skill) => t(`skills.${skill}`)}
            onChange={(skill) => {
              change({ skill });
            }}
          />
          <Check
            label={t('library.homebrew.effects.form.expertise')}
            checked={form.expertise}
            onChange={(expertise) => {
              change({ expertise });
            }}
          />
        </>
      )}
      {form.type === 'save' && (
        <EnumSelect
          label={t('library.homebrew.form.ability')}
          value={form.ability}
          options={ABILITIES}
          optionLabel={(ability) => t(`abilities.${ability}`)}
          onChange={(ability) => {
            change({ ability });
          }}
        />
      )}
      {form.type === 'armor' && (
        <SelectField
          label={t('library.homebrew.form.armour')}
          value={form.armor}
          choices={withKept(
            ARMOR_CLASSES.map((armor) => ({ value: armor, label: t(`library.homebrew.effects.form.armorClasses.${armor}`) })),
            [form.armor],
            (armor) => nameOf(packId, 'item', armor),
          )}
          onChange={(armor) => {
            change({ armor });
          }}
        />
      )}
      {form.type === 'weapon' && (
        <>
          <EnumSelect
            label={t('library.homebrew.form.weapons')}
            value={form.weaponKind}
            options={WEAPON_KINDS}
            optionLabel={(kind) => (kind === 'item' ? t('library.homebrew.effects.form.oneWeapon') : t(`library.homebrew.weaponClasses.${kind}`))}
            onChange={(weaponKind) => {
              change({ weaponKind }, ['weapon']);
            }}
          />
          {form.weaponKind === 'item' && (
            <Picked
              field="weapon"
              label={t('library.homebrew.effects.form.weapon')}
              title={t('library.homebrew.effects.pickers.weapon')}
              types={['item']}
              only={isWeapon}
              slug={form.weapon}
              issue={issues.weapon}
              {...shared}
              onPick={(weapon) => {
                change({ weapon }, ['weapon']);
              }}
            />
          )}
        </>
      )}
      {form.type === 'tool' && (
        <Picked
          field="tool"
          label={t('library.homebrew.effects.form.tool')}
          title={t('library.homebrew.effects.pickers.tool')}
          types={['tool']}
          slug={form.tool}
          issue={issues.tool}
          {...shared}
          onPick={(tool) => {
            change({ tool }, ['tool']);
          }}
        />
      )}
      {form.type === 'language' && (
        <Picked
          field="language"
          label={t('library.homebrew.effects.form.language')}
          title={t('library.homebrew.effects.pickers.language')}
          types={['language']}
          slug={form.language}
          issue={issues.language}
          {...shared}
          onPick={(language) => {
            change({ language }, ['language']);
          }}
        />
      )}
    </>
  );
}

function SpeedFields(props: EffectFieldsProps & { form: FormOf<'speed'> }) {
  const { form, issues, register, onChange } = props;
  const { t } = useTranslation();
  const hows = SPEED_HOWS.filter((how) => how !== 'walk' || form.mode !== 'walk' || form.how === 'walk');

  function change(patch: Partial<FormOf<'speed'>>, cleared?: readonly EffectField[]) {
    onChange({ ...form, ...patch }, cleared);
  }

  return (
    <>
      <EnumSelect
        label={t('library.homebrew.effects.form.speedMode')}
        value={form.mode}
        options={SPEED_MODES}
        optionLabel={(mode) => t(`library.homebrew.effects.form.speedModes.${mode}`)}
        onChange={(mode) => {
          change({ mode, ...(mode === 'walk' && form.how === 'walk' ? { how: 'set' as const } : {}) }, ['how']);
        }}
      />
      <SelectField
        label={t('library.homebrew.effects.form.how')}
        value={form.how}
        choices={hows.map((how) => ({ value: how, label: t(`library.homebrew.effects.form.hows.${how}`) }))}
        issue={issues.how}
        selectRef={register('how')}
        onChange={(text) => {
          const how = SPEED_HOWS.find((candidate) => candidate === text);
          if (how !== undefined) {
            change({ how }, ['how', 'set', ...fieldsUnder(issues, VALUE_PREFIX)]);
          }
        }}
      />
      {form.how === 'set' && (
        <DialogField
          label={t('library.homebrew.effects.form.feet')}
          value={form.set}
          issue={issues.set}
          inputMode="numeric"
          inputRef={register('set')}
          onChange={(set) => {
            change({ set }, ['set']);
          }}
        />
      )}
      {form.how === 'bonus' && (
        <>
          <ValueField
            legend={t('library.homebrew.effects.form.bonusFeet')}
            form={form.amount}
            issues={issues}
            register={register}
            onChange={(amount, cleared) => {
              change({ amount }, cleared);
            }}
          />
          <WhenField
            value={form.when}
            variant="holder"
            onChange={(when) => {
              change({ when });
            }}
          />
        </>
      )}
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

function AbilityPick({ value, onChange }: { value: (typeof ABILITIES)[number]; onChange: (ability: (typeof ABILITIES)[number]) => void }) {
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

function KindFields(props: EffectFieldsProps) {
  const { t } = useTranslation();
  const { form, issues, library, packId, slug, entryType, nameOf, own, register, onChange } = props;

  // A signed number gets the full keyboard: Android's numeric one may have no minus.
  function text(field: EffectField, label: string, value: string, input: 'text' | 'number' | 'signed', apply: (value: string) => EffectForm) {
    return (
      <DialogField
        label={label}
        value={value}
        issue={issues[field]}
        {...(input === 'number' ? { inputMode: 'numeric' as const } : input === 'signed' ? { width: 'number' as const } : {})}
        inputRef={register(field)}
        onChange={(next) => {
          onChange(apply(next), [field]);
        }}
      />
    );
  }

  switch (form.kind) {
    case 'proficiency':
      return <ProficiencyFields {...props} form={form} />;
    case 'abilityBonus':
      return (
        <>
          <AbilityPick
            value={form.ability}
            onChange={(ability) => {
              onChange({ ...form, ability });
            }}
          />
          {text('bonus', t('library.homebrew.effects.form.bonus'), form.bonus, 'signed', (bonus) => ({ ...form, bonus }))}
        </>
      );
    case 'abilityMinimum':
      return (
        <>
          <AbilityPick
            value={form.ability}
            onChange={(ability) => {
              onChange({ ...form, ability });
            }}
          />
          {text('value', t('library.homebrew.effects.form.minimum'), form.value, 'number', (value) => ({ ...form, value }))}
        </>
      );
    case 'speed':
      return <SpeedFields {...props} form={form} />;
    case 'sense':
      return (
        <>
          <EnumSelect
            label={t('library.homebrew.effects.form.sense')}
            value={form.sense}
            options={SENSES}
            optionLabel={(sense) => t(`creationRules.senses.${sense}`)}
            onChange={(sense) => {
              onChange({ ...form, sense });
            }}
          />
          {text('range', t('library.homebrew.effects.form.range'), form.range, 'number', (range) => ({ ...form, range }))}
          <InStateField
            state={form.state}
            props={props}
            onChange={(state, cleared) => {
              onChange({ ...form, state }, cleared);
            }}
          />
        </>
      );
    case 'resistance':
    case 'immunity':
      return (
        <>
          {form.kind === 'resistance'
            ? text('damage', t('library.homebrew.effects.form.damage'), form.damage, 'text', (damage) => ({ ...form, damage }))
            : text('to', t('library.homebrew.effects.form.immunity'), form.to, 'text', (to) => ({ ...form, to }))}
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
    case 'ignoresResistance':
      return text('damage', t('library.homebrew.effects.form.damage'), form.damage, 'text', (damage) => ({ ...form, damage }));
    case 'feature':
      return (
        <Picked
          field="feature"
          label={t('library.homebrew.effects.form.feature')}
          title={t(entryType === 'background' ? 'library.homebrew.pickers.feature' : 'library.homebrew.effects.pickers.feature')}
          types={['feature']}
          only={(entry) => (entryType === 'background' ? isOtherBackgroundFeature(entry, slug) : slugOf(entry) !== slug)}
          {...(entryType === 'background' ? { empty: t('library.homebrew.form.noOtherBackgroundFeatures') } : {})}
          slug={form.feature}
          issue={issues.feature}
          library={library}
          packId={packId}
          nameOf={nameOf}
          register={register}
          onPick={(feature) => {
            onChange({ ...form, feature }, ['feature']);
          }}
        />
      );
    case 'note':
      return (
        <>
          {text('label', t('library.homebrew.effects.form.label'), form.label, 'text', (label) => ({ ...form, label }))}
          <StepsField
            legend={t('library.homebrew.effects.form.textByLevel')}
            prefix="steps"
            required="steps"
            rows={form.steps}
            valueLabel={t('library.homebrew.effects.form.text')}
            numeric={false}
            issues={issues}
            register={register}
            onChange={(steps, cleared) => {
              onChange({ ...form, steps }, cleared);
            }}
          />
          <NoteLineField
            line={form.line}
            lines={own.lines}
            onChange={(line) => {
              onChange({ ...form, line });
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
    case 'armorClass':
      return (
        <>
          {text('base', t('library.homebrew.effects.form.base'), form.base, 'number', (base) => ({ ...form, base }))}
          <fieldset className={homebrew.group}>
            <legend className={homebrew.legend}>{t('library.homebrew.effects.form.add')}</legend>
            <div className={homebrew.pair}>
              {ABILITIES.map((ability) => (
                <Check
                  key={ability}
                  label={t(`abilities.${ability}`)}
                  checked={form.add.includes(ability)}
                  onChange={(checked) => {
                    onChange({ ...form, add: toggled(form.add, ability, checked, ABILITIES) });
                  }}
                />
              ))}
            </div>
          </fieldset>
          <EnumSelect
            label={t('library.homebrew.effects.form.when')}
            value={form.when}
            options={AC_FORMULA_WHEN}
            optionLabel={(when) => t(`library.homebrew.effects.when.${when}`)}
            onChange={(when) => {
              onChange({ ...form, when });
            }}
          />
          {form.when !== 'noArmorNoShield' && (
            <Check
              label={t('library.homebrew.effects.form.shield')}
              checked={form.shield}
              onChange={(shield) => {
                onChange({ ...form, shield });
              }}
            />
          )}
        </>
      );
    case 'criticalRange':
      return text('min', t('library.homebrew.effects.form.critical'), form.min, 'number', (min) => ({ ...form, min }));
    case 'criticalDice':
      return (
        <ValueField
          legend={t('library.homebrew.effects.form.diceCount')}
          form={form.count}
          issues={issues}
          register={register}
          onChange={(count, cleared) => {
            onChange({ ...form, count }, cleared);
          }}
        />
      );
    case 'quietArmor':
      return (
        <EnumSelect
          label={t('library.homebrew.form.armour')}
          value={form.category}
          options={BODY_ARMOR_CLASSES}
          optionLabel={(category) => t(`library.homebrew.effects.form.armorClasses.${category}`)}
          onChange={(category) => {
            onChange({ ...form, category });
          }}
        />
      );
    case 'spells':
      return <SpellsFields {...props} form={form} />;
    case 'spellList':
      return <SpellListFields {...props} form={form} />;
    case 'bonus':
      return isSpellBonusTarget(form.to) ? <SpellBonusFields {...props} form={form} /> : <BonusFields {...props} form={form} />;
    case 'resource':
      return <ResourceFields {...props} form={form} />;
    case 'state':
      return <StateFields {...props} form={form} />;
    case 'action':
      return <ActionFields {...props} form={form} />;
    case 'stateChange':
      return <StateChangeFields {...props} form={form} />;
    case 'naturalWeapon':
      return <NaturalWeaponFields {...props} form={form} />;
    case 'advantage':
    case 'disadvantage':
      return <AdvantageFields {...props} form={form} />;
    case 'hitDieMinimum':
    case 'maxHealingDice':
      return <p className={homebrew.none}>{t('library.homebrew.effects.noFields')}</p>;
    case 'choose':
      return <ChooseFields {...props} form={form} />;
    case 'swap':
      return <SwapFields {...props} form={form} />;
    case 'companion':
      return <CompanionFields {...props} form={form} />;
    case 'creatureRule':
      return <CreatureRuleFields {...props} form={form} />;
  }
}

// The form of one effect kind, then its rare fields under More: the kind's own, from which level it holds, and `last`.
// A new `formKey` starts the kind's fields afresh, for a form replaced as a whole.
export function EffectFields({ formKey, last, ...props }: EffectFieldsProps & { formKey: number; last: ReactNode }) {
  const { form, issues, moreOpen, register, onToggleMore, onChange } = props;

  return (
    <>
      <KindFields key={formKey} {...props} />
      <MoreFields open={moreOpen} onToggle={onToggleMore}>
        <KindMoreFields key={formKey} {...props} />
        <FromLevelField
          value={form.from}
          issue={issues.from}
          register={register}
          onChange={(from) => {
            onChange({ ...form, from }, ['from']);
          }}
        />
        {last}
      </MoreFields>
    </>
  );
}

function KindMoreFields(props: EffectFieldsProps) {
  const { t } = useTranslation();
  const { form, issues, register, onChange } = props;

  return (
    <>
      {form.kind === 'abilityBonus' && (
        <DialogField
          label={t('library.homebrew.effects.form.max')}
          value={form.max}
          issue={issues.max}
          inputMode="numeric"
          inputRef={register('max')}
          onChange={(max) => {
            onChange({ ...form, max }, ['max']);
          }}
        />
      )}
      {form.kind === 'sense' && (
        <DialogField
          label={t('library.homebrew.effects.form.senseBonus')}
          value={form.bonus}
          issue={issues.senseBonus}
          inputMode="numeric"
          inputRef={register('senseBonus')}
          onChange={(bonus) => {
            onChange({ ...form, bonus }, ['senseBonus']);
          }}
        />
      )}
      {form.kind === 'choose' && <ChooseMoreFields {...props} form={form} />}
      {form.kind === 'swap' && <SwapMoreFields {...props} form={form} />}
      {form.kind === 'resource' && <ResourceMoreFields {...props} form={form} />}
      {form.kind === 'state' && <StateMoreFields {...props} form={form} />}
      {form.kind === 'action' && <ActionMoreFields {...props} form={form} />}
      {form.kind === 'naturalWeapon' && <NaturalWeaponMoreFields {...props} form={form} />}
      {form.kind === 'companion' && <CompanionMoreFields {...props} form={form} />}
      {form.kind === 'creatureRule' && <CreatureRuleMoreFields {...props} form={form} />}
    </>
  );
}

function FromLevelField({
  value,
  issue,
  register,
  onChange,
}: {
  value: string;
  issue: FieldIssue | undefined;
  register: RegisterEffectField;
  onChange: (from: string) => void;
}) {
  const { t } = useTranslation();

  return (
    <DialogField
      label={t('library.homebrew.effects.form.fromLevel')}
      value={value}
      issue={issue}
      inputMode="numeric"
      inputRef={register('from')}
      onChange={onChange}
    />
  );
}
