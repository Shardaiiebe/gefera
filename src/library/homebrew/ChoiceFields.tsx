import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { FieldMessage } from '@/characters/FieldMessage';
import { choicesOf, type ChooseEffect } from '@/domain/choiceIds';
import {
  ABILITY_BONUSES,
  CHOICE_CASTS,
  CHOICE_TYPES,
  EXPERTISE_FROMS,
  FEATURE_FROMS,
  fieldsUnder,
  freeCastsFields,
  LANGUAGE_FROMS,
  SPELLS_ABILITIES,
  SPELL_FROMS,
  SWAP_GROUP,
  SWAP_TARGETS,
  TOOL_FROMS,
  WEAPON_FROMS,
  type ChooseForm,
  type EffectField,
  type FormOf,
} from '@/domain/effectForm';
import { SIZES, SWAP_AT } from '@/domain/effects';
import { CHOICE_OWNERS, effectSummary, type EffectNames } from '@/domain/effectText';
import { ownerOptions } from '@/domain/homebrewForm';
import { slugOf } from '@/domain/library';
import { PACK_LIMITS, SPELL_SCHOOLS, TOOL_CATEGORIES, type EntryType, type LibraryEntry } from '@/domain/pack';
import { DialogField } from '@/gear/DialogField';
import { ABILITIES } from '@/rules/abilities';
import { formatBonus } from '@/rules/format';
import { SKILL_IDS } from '@/rules/skills';
import { upperFirst } from '../libraryView';
import { SelectField } from '../SelectField';
import type { EffectFieldsProps, EffectScope } from './EffectFields';
import { Check, CheckGroup, EnumSelect, withKept } from './parts';
import { isWeapon, Picked } from './Picked';
import { PickList } from './PickList';
import { FreeCastsFields } from './FreeCastsFields';
import { ValueField } from './ValueField';
import effects from './effects.module.scss';
import homebrew from './homebrew.module.scss';

const SPEC_FIELDS: readonly EffectField[] = ['options', 'parent', 'minLevel', 'maxLevel', 'castLevel'];
const CLASS_TYPES: readonly EntryType[] = ['class', 'subclass'];

// A class, a subclass and their features have the class's cantrips to swap.
function inClass(entryType: EntryType, scope: EffectScope): boolean {
  return CLASS_TYPES.includes(entryType) || (entryType === 'feature' && scope.featureOwner !== undefined && CLASS_TYPES.includes(scope.featureOwner));
}

// "At any time" keeps a Change button on the choice's sheet row, which a class's or subclass's own choice no longer has
// once it is complete (EFFECTS.md); a value already set stays offered.
function anyTimeFits(holder: EntryType, held: boolean): boolean {
  return held || !CLASS_TYPES.includes(holder);
}

type ChooseProps = EffectFieldsProps & { form: FormOf<'choose'> };
type SwapProps = EffectFieldsProps & { form: FormOf<'swap'> };

// The choice's options with their message; it takes focus when they are refused on Save.
function Options({ issue, register, children }: { issue: ChooseProps['issues']['options']; register: ChooseProps['register']; children: ReactNode }) {
  const errorId = useId();

  return (
    <div ref={register('options')} tabIndex={-1} className={effects.pick} {...(issue === undefined ? {} : { 'aria-describedby': errorId })}>
      <div className={homebrew.row}>
        {children}
        <FieldMessage id={errorId} issue={issue ?? null} />
      </div>
    </div>
  );
}

// Options are the features naming it as their parent under the same owner, as the library finds them.
export function hasOptions(library: ChooseProps['library'], entry: LibraryEntry): boolean {
  if (entry.type !== 'feature') {
    return false;
  }
  const { owner } = entry.entry;
  return library.entries.some(
    (child) =>
      child.type === 'feature' &&
      child.entry.parent === slugOf(entry) &&
      child.entry.owner.type === owner.type &&
      child.entry.owner.slug === owner.slug,
  );
}

function SpellFields({ form, issues, library, packId, nameOf, register, onChange }: ChooseProps) {
  const { t } = useTranslation();
  const lists = withKept(
    ownerOptions(library.entries, 'class').map((option) => ({ value: option.slug, label: option.name })),
    form.spellList === '' ? [] : [form.spellList],
    (list) => nameOf(packId, 'class', list),
  );

  function change(patch: Partial<ChooseForm>, cleared?: readonly EffectField[]) {
    onChange({ ...form, ...patch }, cleared);
  }

  return (
    <>
      <Options issue={issues.options} register={register}>
        <EnumSelect
          label={t('library.homebrew.effects.form.spellFrom')}
          value={form.spellFrom}
          options={SPELL_FROMS}
          optionLabel={(from) => t(`library.homebrew.effects.form.spellFroms.${from}`)}
          onChange={(spellFrom) => {
            change({ spellFrom }, ['options', 'minLevel', 'maxLevel', 'castLevel']);
          }}
        />
        {form.spellFrom === 'class' ? (
          <>
            <SelectField
              label={t('library.homebrew.form.spellList')}
              value={form.spellList}
              choices={[{ value: '', label: t('library.homebrew.effects.form.anyClass') }, ...lists]}
              onChange={(spellList) => {
                change({ spellList });
              }}
            />
            <p className={homebrew.none}>{t('library.homebrew.effects.form.cantripLevel')}</p>
            <div className={homebrew.pair}>
              <DialogField
                label={t('library.homebrew.effects.form.minLevel')}
                value={form.minLevel}
                issue={issues.minLevel}
                inputMode="numeric"
                inputRef={register('minLevel')}
                onChange={(minLevel) => {
                  change({ minLevel }, ['minLevel']);
                }}
              />
              <DialogField
                label={t('library.homebrew.effects.form.maxLevel')}
                value={form.maxLevel}
                issue={issues.maxLevel}
                inputMode="numeric"
                inputRef={register('maxLevel')}
                onChange={(maxLevel) => {
                  change({ maxLevel }, ['minLevel', 'maxLevel', 'castLevel']);
                }}
              />
            </div>
            <CheckGroup
              legend={t('library.homebrew.form.schools')}
              values={form.schools}
              options={SPELL_SCHOOLS}
              optionLabel={(school) => upperFirst(t(`library.schools.${school}`))}
              onChange={(schools) => {
                change({ schools });
              }}
            />
            <Check
              label={t('library.homebrew.effects.form.ritualOnly')}
              checked={form.ritual}
              onChange={(ritual) => {
                change({ ritual });
              }}
            />
          </>
        ) : (
          <PickList
            legend={t('library.homebrew.effects.form.spells')}
            addLabel={t('library.homebrew.pickers.spell')}
            slugs={form.spells}
            max={PACK_LIMITS.choiceOptionsMax}
            picker={{ library, title: t('library.homebrew.effects.pickers.spell'), types: ['spell'] }}
            nameOf={(spell) => nameOf(packId, 'spell', spell)}
            onChange={(spells) => {
              change({ spells }, ['options', 'castLevel']);
            }}
          />
        )}
      </Options>
      <EnumSelect
        label={t('library.homebrew.effects.form.castingAbility')}
        value={form.spellAbility}
        options={SPELLS_ABILITIES}
        optionLabel={(ability) => (ability === 'spellcasting' ? t('library.homebrew.effects.form.classAbility') : t(`abilities.${ability}`))}
        onChange={(spellAbility) => {
          change({ spellAbility });
        }}
      />
      <Check
        label={t('library.homebrew.effects.form.freeCasts')}
        checked={form.freeCasts}
        onChange={(freeCasts) => {
          change({ freeCasts }, [...fieldsUnder(issues, CHOICE_CASTS), 'castLevel']);
        }}
      />
      {form.freeCasts && (
        <FreeCastsFields
          prefix={CHOICE_CASTS}
          form={form}
          issues={issues}
          register={register}
          onChange={(patch, cleared) => {
            change(patch, cleared);
          }}
        />
      )}
    </>
  );
}

function SpecFields(props: ChooseProps) {
  const { t } = useTranslation();
  const { form, issues, library, packId, slug, entryType, nameOf, register, onChange } = props;
  const options = (children: ReactNode) => (
    <Options issue={issues.options} register={register}>
      {children}
    </Options>
  );

  function change(patch: Partial<ChooseForm>, cleared: readonly EffectField[] = ['options']) {
    onChange({ ...form, ...patch }, cleared);
  }

  function list(legend: string, addLabel: string, title: string, slugs: readonly string[], types: readonly EntryType[], apply: (slugs: string[]) => Partial<ChooseForm>, only?: (entry: LibraryEntry) => boolean) {
    const type = types[0] ?? 'feature';
    return (
      <PickList
        legend={legend}
        addLabel={addLabel}
        slugs={slugs}
        max={PACK_LIMITS.choiceOptionsMax}
        picker={{ library, title, types, ...(only === undefined ? {} : { only }) }}
        nameOf={(picked) => nameOf(packId, type, picked)}
        onChange={(next) => {
          change(apply(next));
        }}
      />
    );
  }

  const skills = (legend: string) => (
    <CheckGroup
      legend={legend}
      values={form.skills}
      options={SKILL_IDS}
      optionLabel={(skill) => t(`skills.${skill}`)}
      onChange={(next) => {
        change({ skills: next });
      }}
    />
  );
  const tools = list(t('library.homebrew.form.tools'), t('library.homebrew.pickers.tool'), t('library.homebrew.effects.pickers.tool'), form.tools, ['tool'], (next) => ({ tools: next }));

  switch (form.type) {
    case 'skill':
      return options(
        <>
          <Check
            label={t('library.homebrew.form.anySkill')}
            checked={form.anySkill}
            onChange={(anySkill) => {
              change({ anySkill });
            }}
          />
          {!form.anySkill && skills(t('library.homebrew.form.skillsFrom'))}
        </>,
      );
    case 'expertise':
      return options(
        <>
          <EnumSelect
            label={t('library.homebrew.effects.form.expertiseFrom')}
            value={form.expertiseFrom}
            options={EXPERTISE_FROMS}
            optionLabel={(from) => t(`library.homebrew.effects.form.expertiseFroms.${from}`)}
            onChange={(expertiseFrom) => {
              change({ expertiseFrom });
            }}
          />
          {form.expertiseFrom === 'list' && (
            <>
              {skills(t('library.homebrew.effects.form.skills'))}
              {tools}
            </>
          )}
        </>,
      );
    case 'tool':
      return options(
        <>
          <EnumSelect
            label={t('library.homebrew.effects.form.toolFrom')}
            value={form.toolFrom}
            options={TOOL_FROMS}
            optionLabel={(from) => t(`library.homebrew.effects.form.toolFroms.${from}`)}
            onChange={(toolFrom) => {
              change({ toolFrom });
            }}
          />
          {form.toolFrom === 'category' ? (
            <EnumSelect
              label={t('library.homebrew.form.category')}
              value={form.toolCategory}
              options={TOOL_CATEGORIES}
              optionLabel={(category) => t(`library.toolCategories.${category}`)}
              onChange={(toolCategory) => {
                change({ toolCategory });
              }}
            />
          ) : (
            tools
          )}
        </>,
      );
    case 'language':
      return options(
        <>
          <EnumSelect
            label={t('library.homebrew.effects.form.languageFrom')}
            value={form.languageFrom}
            options={LANGUAGE_FROMS}
            optionLabel={(from) => t(`library.homebrew.effects.form.languageFroms.${from}`)}
            onChange={(languageFrom) => {
              change({ languageFrom });
            }}
          />
          {form.languageFrom === 'list' &&
            list(t('library.homebrew.effects.form.languages'), t('library.homebrew.effects.form.addLanguage'), t('library.homebrew.effects.pickers.language'), form.languages, ['language'], (next) => ({ languages: next }))}
        </>,
      );
    case 'weapon':
      return options(
        <>
          <EnumSelect
            label={t('library.homebrew.effects.form.weaponFrom')}
            value={form.weaponFrom}
            options={WEAPON_FROMS}
            optionLabel={(from) => t(`library.homebrew.effects.form.weaponFroms.${from}`)}
            onChange={(weaponFrom) => {
              change({ weaponFrom });
            }}
          />
          {form.weaponFrom === 'list' &&
            list(t('library.homebrew.form.weapons'), t('library.homebrew.effects.form.addWeapon'), t('library.homebrew.effects.pickers.weapon'), form.weapons, ['item'], (next) => ({ weapons: next }), isWeapon)}
        </>,
      );
    case 'ability':
      return (
        <>
          <SelectField
            label={t('library.homebrew.effects.form.bonus')}
            value={String(form.abilityBonus)}
            choices={ABILITY_BONUSES.map((bonus) => ({ value: String(bonus), label: formatBonus(bonus) }))}
            onChange={(text) => {
              const abilityBonus = ABILITY_BONUSES.find((bonus) => String(bonus) === text);
              if (abilityBonus !== undefined) {
                change({ abilityBonus }, []);
              }
            }}
          />
          {options(
            <>
              <Check
                label={t('library.homebrew.effects.form.anyAbility')}
                checked={form.anyAbility}
                onChange={(anyAbility) => {
                  change({ anyAbility });
                }}
              />
              {!form.anyAbility && (
                <CheckGroup
                  legend={t('library.homebrew.effects.form.abilitiesFrom')}
                  values={form.abilities}
                  options={ABILITIES}
                  optionLabel={(ability) => t(`abilities.${ability}`)}
                  onChange={(abilities) => {
                    change({ abilities });
                  }}
                />
              )}
              <Check
                label={t('library.homebrew.effects.form.distinct')}
                checked={form.distinct}
                onChange={(distinct) => {
                  change({ distinct });
                }}
              />
            </>,
          )}
        </>
      );
    case 'feature': {
      const froms = FEATURE_FROMS.filter((from) => from !== 'children' || entryType === 'feature' || form.featureFrom === 'children');
      return (
        <>
          <EnumSelect
            label={t('library.homebrew.effects.form.featureFrom')}
            value={form.featureFrom}
            options={froms}
            optionLabel={(from) => t(`library.homebrew.effects.form.featureFroms.${from}`)}
            onChange={(featureFrom) => {
              change({ featureFrom }, ['options', 'parent']);
            }}
          />
          {form.featureFrom === 'childrenOf' && (
            <Picked
              field="parent"
              label={t('library.homebrew.effects.form.feature')}
              title={t('library.homebrew.effects.pickers.parent')}
              types={['feature']}
              only={(entry) => slugOf(entry) !== slug && hasOptions(library, entry)}
              empty={t('library.homebrew.effects.form.noParents')}
              slug={form.parent}
              issue={issues.parent}
              library={library}
              packId={packId}
              nameOf={nameOf}
              register={register}
              onPick={(parent) => {
                change({ parent }, ['parent']);
              }}
            />
          )}
          {form.featureFrom === 'list' &&
            options(
              list(
                t('library.homebrew.effects.form.features'),
                t('library.homebrew.pickers.requiredFeature'),
                t('library.homebrew.effects.pickers.option'),
                form.features,
                ['feature'],
                (next) => ({ features: next }),
                (entry) => slugOf(entry) !== slug,
              ),
            )}
        </>
      );
    }
    case 'feat':
      return options(
        <>
          <Check
            label={t('library.homebrew.effects.form.anyFeat')}
            checked={form.anyFeat}
            onChange={(anyFeat) => {
              change({ anyFeat });
            }}
          />
          {!form.anyFeat &&
            list(t('library.homebrew.effects.form.feats'), t('library.homebrew.effects.form.addFeat'), t('library.homebrew.effects.pickers.feat'), form.feats, ['feat'], (next) => ({ feats: next }), (entry) => slugOf(entry) !== slug)}
        </>,
      );
    case 'size':
      return options(
        <CheckGroup
          legend={t('library.homebrew.form.sizes')}
          values={form.sizes}
          options={SIZES}
          optionLabel={(size) => t(`sizes.${size}`)}
          onChange={(sizes) => {
            change({ sizes });
          }}
        />,
      );
    case 'spell':
      return <SpellFields {...props} />;
  }
}

// A choice: what it picks from and how many, the options by type.
export function ChooseFields(props: ChooseProps) {
  const { t } = useTranslation();
  const { form, issues, register, onChange } = props;

  return (
    <>
      <EnumSelect
        label={t('library.homebrew.effects.form.chooseType')}
        value={form.type}
        options={CHOICE_TYPES}
        optionLabel={(type) => t(`library.homebrew.effects.form.chooseTypes.${type}`)}
        onChange={(type) => {
          onChange({ ...form, type }, [...SPEC_FIELDS, ...freeCastsFields(form, CHOICE_CASTS)]);
        }}
      />
      <ValueField
        legend={t('library.homebrew.effects.form.pickCount')}
        form={form.count}
        issues={issues}
        register={register}
        onChange={(count, cleared) => {
          onChange({ ...form, count }, [...cleared, 'options']);
        }}
      />
      <SpecFields {...props} />
    </>
  );
}

export function ChooseMoreFields({ form, issues, entryType, register, onChange }: ChooseProps) {
  const { t } = useTranslation();

  return (
    <>
      <EnumSelect
        label={t('library.homebrew.effects.form.replacePick')}
        value={form.swap}
        options={(['', ...SWAP_AT] as const).filter((at) => at !== 'anyTime' || anyTimeFits(entryType, form.swap === 'anyTime'))}
        optionLabel={(at) => t(`library.homebrew.effects.form.swapAts.${at === '' ? 'never' : at}`)}
        onChange={(swap) => {
          onChange({ ...form, swap });
        }}
      />
      {form.type === 'spell' && form.freeCasts && (
        <DialogField
          label={t('library.homebrew.effects.form.freeCastLevel')}
          value={form.castLevel}
          issue={issues.castLevel}
          inputMode="numeric"
          inputRef={register('castLevel')}
          onChange={(castLevel) => {
            onChange({ ...form, castLevel }, ['castLevel']);
          }}
        />
      )}
    </>
  );
}

// The first entry by this slug that makes a choice, and its choices.
function choiceHolder(entries: readonly LibraryEntry[], slug: string): { entry: LibraryEntry; choices: ChooseEffect[] } | null {
  for (const entry of entries) {
    if (CHOICE_OWNERS.some((type) => type === entry.type) && slugOf(entry) === slug) {
      const choices = choicesOf(entry.entry);
      if (choices.length > 0) {
        return { entry, choices };
      }
    }
  }
  return null;
}

function holdsChoices(entry: LibraryEntry): boolean {
  return choicesOf(entry.entry).length > 0;
}

// A swap: which choice's picks may be replaced, or the class's cantrips, and when.
export function SwapFields({ form, issues, library, packId, slug, entryType, scope, nameOf, register, onChange }: SwapProps) {
  const { t } = useTranslation();
  const holder = form.owner === null ? null : choiceHolder(library.entries, form.owner);
  const targets = SWAP_TARGETS.filter((target) => target !== 'cantrips' || inClass(entryType, scope) || form.target === 'cantrips');
  const ats = SWAP_AT.filter(
    (at) => at !== 'anyTime' || (form.target === 'choice' && anyTimeFits(holder?.entry.type ?? 'feature', form.at === 'anyTime')),
  );
  const names: EffectNames = {
    entry: (types, entrySlug) => nameOf(packId, typeof types === 'string' ? types : (types[0] ?? 'feature'), entrySlug),
    own: '',
    state: () => null,
    creature: () => null,
  };
  const labels = holder?.choices.map((choice) => effectSummary(choice, names, t)) ?? [];
  const choices = withKept(
    (holder?.choices ?? []).map((choice, index) => {
      const label = labels[index] ?? choice.id;
      return {
        value: choice.id,
        label: labels.filter((other) => other === label).length > 1 ? [label, String(index + 1)].join(t('automation.separator')) : label,
      };
    }),
    form.choice === null ? [] : [form.choice],
    upperFirst,
  );

  function change(patch: Partial<FormOf<'swap'>>, cleared?: readonly EffectField[]) {
    onChange({ ...form, ...patch }, cleared);
  }

  return (
    <>
      <EnumSelect
        label={t('library.homebrew.effects.form.swapTarget')}
        value={form.target}
        options={targets}
        optionLabel={(target) => t(`library.homebrew.effects.form.swapTargets.${target}`)}
        onChange={(target) => {
          change({ target, ...(target === 'cantrips' && form.at === 'anyTime' ? { at: 'eachLevel' as const } : {}) }, ['swapOf', 'choice']);
        }}
      />
      {form.target === 'choice' && (
        <>
          <Picked
            field="swapOf"
            label={t('library.homebrew.effects.form.swapEntry')}
            title={t('library.homebrew.effects.pickers.swapEntry')}
            types={CHOICE_OWNERS}
            only={(entry) => slugOf(entry) !== slug && holdsChoices(entry)}
            empty={t('library.homebrew.effects.form.noChoiceHolders')}
            slug={form.owner}
            issue={issues.swapOf}
            {...(holder === null ? {} : { name: holder.entry.entry.name })}
            library={library}
            packId={packId}
            nameOf={nameOf}
            register={register}
            onPick={(owner) => {
              const picked = choiceHolder(library.entries, owner);
              change(
                {
                  owner,
                  choice: picked?.choices.length === 1 ? (picked.choices[0]?.id ?? null) : null,
                  ...(form.at === 'anyTime' && !anyTimeFits(picked?.entry.type ?? 'feature', false) ? { at: 'eachLevel' as const } : {}),
                },
                ['swapOf', 'choice'],
              );
            }}
          />
          {form.owner !== null && (
            <SelectField
              label={t('library.homebrew.effects.form.swapChoice')}
              value={form.choice ?? ''}
              choices={form.choice === null ? [{ value: '', label: t('library.homebrew.noneYet') }, ...choices] : choices}
              issue={issues.choice}
              selectRef={register('choice')}
              onChange={(choice) => {
                change({ choice: choice === '' ? null : choice }, ['choice']);
              }}
            />
          )}
        </>
      )}
      <EnumSelect
        label={t('library.homebrew.effects.form.swapAt')}
        value={form.at}
        options={ats}
        optionLabel={(at) => t(`library.homebrew.effects.form.swapAts.${at}`)}
        onChange={(at) => {
          change({ at });
        }}
      />
    </>
  );
}

export function SwapMoreFields({ form, onChange }: SwapProps) {
  const { t } = useTranslation();

  return (
    <Check
      label={t('library.homebrew.effects.form.swapGroup')}
      checked={form.group !== null}
      onChange={(checked) => {
        onChange({ ...form, group: checked ? SWAP_GROUP : null });
      }}
    />
  );
}
