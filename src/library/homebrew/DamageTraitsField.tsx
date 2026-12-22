import { useTranslation } from 'react-i18next';
import type { FieldIssue } from '@/domain/characterInput';
import { WEAPON_DAMAGE_TYPES } from '@/domain/creature';
import { TICKED_DAMAGE_TYPES, WEAPON_DAMAGE_PICKS, type DamageTraitsForm } from '@/domain/homebrewForm';
import { DialogField } from '@/gear/DialogField';
import { Check, EnumSelect, toggled } from './parts';
import styles from './homebrew.module.scss';

interface DamageTraitsFieldProps {
  legend: string;
  form: DamageTraitsForm;
  issue: FieldIssue | undefined;
  // The Other text area, which takes the list's refusals.
  otherRef: (element: HTMLElement | null) => void;
  onChange: (form: DamageTraitsForm) => void;
}

export function DamageTraitsField({ legend, form, issue, otherRef, onChange }: DamageTraitsFieldProps) {
  const { t } = useTranslation();

  return (
    <fieldset className={styles.box}>
      <legend className={styles.boxLegend}>{legend}</legend>
      <div className={styles.checks}>
        {TICKED_DAMAGE_TYPES.map((type) => (
          <Check
            key={type}
            label={t(`library.homebrew.creature.damageTypes.${type}`)}
            checked={form.types.includes(type)}
            onChange={(checked) => {
              onChange({ ...form, types: toggled(form.types, type, checked, TICKED_DAMAGE_TYPES) });
            }}
          />
        ))}
      </div>
      <fieldset className={styles.group}>
        <legend className={styles.legend}>{t('library.homebrew.creature.weaponDamage')}</legend>
        <div className={styles.rows}>
          {WEAPON_DAMAGE_TYPES.map((type) => (
            <EnumSelect
              key={type}
              label={t(`library.homebrew.creature.damageTypes.${type}`)}
              value={form.weapons[type]}
              options={WEAPON_DAMAGE_PICKS}
              optionLabel={(pick) => t(`library.homebrew.creature.weaponDamagePicks.${pick}`)}
              inline
              onChange={(pick) => {
                onChange({ ...form, weapons: { ...form.weapons, [type]: pick } });
              }}
            />
          ))}
        </div>
      </fieldset>
      <DialogField
        label={t('library.homebrew.creature.otherDamageTraits')}
        value={form.other}
        issue={issue}
        textareaRef={otherRef}
        onChange={(other) => {
          onChange({ ...form, other });
        }}
      />
    </fieldset>
  );
}
