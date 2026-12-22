import { useTranslation } from 'react-i18next';
import { COMPANION_ROLES, CREATURE_RULES } from '@/domain/creature';
import { blankCreatureRuleParts, type CreatureRuleParts, type EffectField } from '@/domain/effectForm';
import {
  hasIssue,
  SUMMONS_PREFIX,
  summonsFields,
  summonsIssuesUnder,
  summonsMoreFields,
  summonsMoreFilled,
  summonsRuleFields,
  summonsRuleMoreFields,
  summonsRuleMoreFilled,
  summonsRulePrefix,
  type SummonsField,
  type SummonsForm,
} from '@/domain/homebrewForm';
import { PACK_LIMITS } from '@/domain/pack';
import { SelectField } from '../SelectField';
import { CreatureRulePartFields } from './CompanionFields';
import { CreatureFilterFields, CreatureFilterMoreFields } from './CreatureFilterFields';
import { AddButton, EnumSelect, FoldingBox, MoreFields, useFocusAfter, type Cleared, type FieldsProps } from './parts';
import styles from './homebrew.module.scss';

const ROLES = ['', ...COMPANION_ROLES] as const;
const ADD_RULE = 'addRule';
const ruleKey = (index: number) => `rule.${String(index)}`;

type SummonsFieldsProps = Pick<FieldsProps<SummonsForm>, 'form' | 'issues' | 'library' | 'packId' | 'nameOf' | 'register'> & {
  onChange: (form: SummonsForm, cleared?: Cleared) => void;
};

// A spell's summons: its role, the creatures it can be and the rules the spell gives them. The creatures part and each
// rule are the companion forms' own, their fields under the summons' prefix.
export function SummonsFields({ form, issues, library, packId, nameOf, register, onChange }: SummonsFieldsProps) {
  const { t } = useTranslation();
  const focus = useFocusAfter();
  const allRuleFields = form.rules.flatMap(summonsRuleFields);

  const scoped = (prefix: typeof SUMMONS_PREFIX | SummonsField) => ({
    issues: summonsIssuesUnder(issues, prefix),
    register: (field: EffectField) => register(`${prefix}.${field}`),
    cleared: (fields: readonly EffectField[]) => fields.map((field): SummonsField => `${prefix}.${field}`),
  });
  const creatures = scoped(SUMMONS_PREFIX);

  function change(patch: Partial<SummonsForm>, cleared?: Cleared) {
    onChange({ ...form, ...patch }, cleared);
  }

  function changeRule(index: number, rule: CreatureRuleParts, cleared: Cleared) {
    change({ rules: form.rules.map((held, at) => (at === index ? rule : held)) }, cleared);
  }

  return (
    <FoldingBox title={t('library.homebrew.summons.title')} refused={hasIssue(issues, summonsFields(form))} filled={form.role !== ''}>
      <EnumSelect
        label={t('library.homebrew.effects.form.role')}
        value={form.role}
        options={ROLES}
        optionLabel={(role) => (role === '' ? t('library.homebrew.summons.none') : t(`library.homebrew.effects.summary.companionRoles.${role}`))}
        onChange={(role) => {
          change({ role }, summonsFields(form));
        }}
      />
      {form.role !== '' && (
        <>
          <CreatureFilterFields
            form={form.creatures}
            issues={creatures.issues}
            library={library}
            packId={packId}
            nameOf={nameOf}
            register={creatures.register}
            onChange={(next, cleared) => {
              change({ creatures: next }, creatures.cleared(cleared));
            }}
          />
          <MoreFields refused={hasIssue(issues, summonsMoreFields(form))} filled={summonsMoreFilled(form)}>
            <CreatureFilterMoreFields
              form={form.creatures}
              widen={false}
              issues={creatures.issues}
              register={creatures.register}
              onChange={(next, cleared) => {
                change({ creatures: next }, creatures.cleared(cleared));
              }}
            />
          </MoreFields>
          <fieldset className={styles.group}>
            <legend className={styles.legend}>{t('library.homebrew.summons.rules')}</legend>
            {form.rules.length === 0 ? (
              <p className={styles.none}>{t('library.homebrew.summons.noRules')}</p>
            ) : (
              <ul className={styles.rows}>
                {form.rules.map((rule, index) => {
                  const row = scoped(summonsRulePrefix(index));
                  return (
                    <li key={index} className={styles.box}>
                      <SelectField
                        label={t('library.homebrew.effects.form.rule')}
                        value={rule.rule}
                        choices={CREATURE_RULES.map((each) => ({ value: each, label: t(`library.homebrew.effects.form.rules.${each}`) }))}
                        selectRef={focus.track(ruleKey(index))}
                        action={
                          <button
                            type="button"
                            className={styles.button}
                            aria-label={t('library.homebrew.summons.removeRule', { number: index + 1 })}
                            onClick={() => {
                              focus.focusNext(ADD_RULE);
                              change({ rules: form.rules.filter((_, at) => at !== index) }, allRuleFields);
                            }}
                          >
                            {t('library.homebrew.remove')}
                          </button>
                        }
                        onChange={(text) => {
                          const next = CREATURE_RULES.find((candidate) => candidate === text);
                          if (next !== undefined) {
                            changeRule(index, blankCreatureRuleParts(next), summonsRuleFields(rule, index));
                          }
                        }}
                      />
                      <CreatureRulePartFields
                        key={rule.rule}
                        form={rule}
                        issues={row.issues}
                        library={library}
                        packId={packId}
                        nameOf={nameOf}
                        register={row.register}
                        onChange={(parts, cleared) => {
                          changeRule(index, parts, row.cleared(cleared));
                        }}
                      />
                      {rule.rule === 'widen' && (
                        <MoreFields refused={hasIssue(issues, summonsRuleMoreFields(rule, index))} filled={summonsRuleMoreFilled(rule)}>
                          <CreatureFilterMoreFields
                            form={rule.widen}
                            widen
                            issues={row.issues}
                            register={row.register}
                            onChange={(widen, cleared) => {
                              changeRule(index, { ...rule, widen }, row.cleared(cleared));
                            }}
                          />
                        </MoreFields>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            <AddButton
              label={t('library.homebrew.summons.addRule')}
              count={form.rules.length}
              max={PACK_LIMITS.creatureRulesMax}
              buttonRef={focus.track(ADD_RULE)}
              onAdd={() => {
                focus.focusNext(ruleKey(form.rules.length));
                change({ rules: [...form.rules, blankCreatureRuleParts(CREATURE_RULES[0])] });
              }}
            />
          </fieldset>
        </>
      )}
    </FoldingBox>
  );
}
