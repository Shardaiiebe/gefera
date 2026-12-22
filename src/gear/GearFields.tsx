import { useTranslation } from 'react-i18next';
import { ARMOR_CLASSES, WEAPON_CLASSES, WEAPON_PROPERTIES } from '@/domain/effects';
import { SelectField } from '@/library/SelectField';
import { DialogField } from './DialogField';
import type { ArmorForm, GearForm, GearFormIssues, GearFormTextField, WeaponForm } from './gearForm';
import { offersMadeFor, toggledMadeFor, type MadeForOffer } from './gearView';
import styles from './GearFields.module.scss';

export type RegisterGearField = (field: GearFormTextField) => (element: HTMLInputElement | null) => void;

interface GearFieldsProps {
  form: GearForm;
  issues: GearFormIssues;
  register: RegisterGearField;
  onChange: (form: GearForm, cleared?: GearFormTextField) => void;
  // The states the character's body armour can be made for, and the keys the item holds.
  madeFor?: { offers: readonly MadeForOffer[]; held: readonly string[]; onChange: (held: string[]) => void };
}

const WEAPON_RANGES = ['melee', 'ranged'] as const;

function Select<T extends string>({
  label,
  value,
  options,
  optionLabel,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly T[];
  optionLabel: (option: T) => string;
  onChange: (value: T) => void;
}) {
  return (
    <SelectField
      label={label}
      value={value}
      choices={options.map((option) => ({ value: option, label: optionLabel(option) }))}
      onChange={(text) => {
        const picked = options.find((option) => option === text);
        if (picked !== undefined) {
          onChange(picked);
        }
      }}
    />
  );
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className={styles.check}>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => {
          onChange(event.target.checked);
        }}
      />
      {label}
    </label>
  );
}

export function GearFields({ form, issues, register, onChange, madeFor }: GearFieldsProps) {
  const { t } = useTranslation();
  const { weapon, armor } = form;
  const changeWeapon = (patch: Partial<WeaponForm>, cleared?: GearFormTextField) => {
    onChange({ ...form, weapon: { ...weapon, ...patch } }, cleared);
  };
  const changeArmor = (patch: Partial<ArmorForm>, cleared?: GearFormTextField) => {
    onChange({ ...form, armor: { ...armor, ...patch } }, cleared);
  };
  const weaponText = (field: GearFormTextField, key: 'dice' | 'damageType' | 'versatile' | 'normal' | 'long' | 'bonus', label: string, numeric = false) => (
    <DialogField
      label={label}
      value={weapon[key]}
      issue={issues[field]}
      inputRef={register(field)}
      {...(numeric ? { inputMode: 'numeric' as const } : {})}
      onChange={(value) => {
        changeWeapon({ [key]: value }, field);
      }}
    />
  );
  const armorText = (field: GearFormTextField, key: 'base' | 'maxDex' | 'strength' | 'bonus', label: string) => (
    <DialogField
      label={label}
      value={armor[key]}
      issue={issues[field]}
      inputRef={register(field)}
      inputMode="numeric"
      onChange={(value) => {
        changeArmor({ [key]: value }, field);
      }}
    />
  );

  return (
    <>
      <fieldset className={styles.group}>
        <legend className={styles.legend}>{t('equipment.weapon.title')}</legend>
        <Check
          label={t('equipment.weapon.on')}
          checked={weapon.on}
          onChange={(on) => {
            changeWeapon({ on });
          }}
        />
        {weapon.on && (
          <>
            <div className={styles.pair}>
              <Select
                label={t('equipment.weapon.class')}
                value={weapon.class}
                options={WEAPON_CLASSES}
                optionLabel={(option) => t(`equipment.weapon.classes.${option}`)}
                onChange={(value) => {
                  changeWeapon({ class: value });
                }}
              />
              <Select
                label={t('equipment.weapon.range')}
                value={weapon.range}
                options={WEAPON_RANGES}
                optionLabel={(option) => t(`equipment.weapon.ranges.${option}`)}
                onChange={(value) => {
                  changeWeapon({ range: value });
                }}
              />
            </div>
            <div className={styles.pair}>
              {weaponText('dice', 'dice', t('equipment.weapon.dice'))}
              {weaponText('damageType', 'damageType', t('equipment.weapon.damageType'))}
            </div>
            {weaponText('versatile', 'versatile', t('equipment.weapon.versatile'))}
            <fieldset className={styles.properties}>
              <legend className={styles.label}>{t('equipment.weapon.properties')}</legend>
              {WEAPON_PROPERTIES.map((property) => (
                <Check
                  key={property}
                  label={t(`equipment.weapon.propertyNames.${property}`)}
                  checked={weapon.properties.includes(property)}
                  onChange={(checked) => {
                    changeWeapon({
                      properties: checked ? [...weapon.properties, property] : weapon.properties.filter((held) => held !== property),
                    });
                  }}
                />
              ))}
            </fieldset>
            <div className={styles.pair}>
              {weaponText('normal', 'normal', t('equipment.weapon.normal'), true)}
              {weaponText('long', 'long', t('equipment.weapon.long'), true)}
            </div>
            {weaponText('weaponBonus', 'bonus', t('equipment.weapon.bonus'), true)}
          </>
        )}
      </fieldset>
      <fieldset className={styles.group}>
        <legend className={styles.legend}>{t('equipment.armor.title')}</legend>
        <Check
          label={t('equipment.armor.on')}
          checked={armor.on}
          onChange={(on) => {
            changeArmor({ on });
          }}
        />
        {armor.on && (
          <>
            <div className={styles.pair}>
              <Select
                label={t('equipment.armor.category')}
                value={armor.category}
                options={ARMOR_CLASSES}
                optionLabel={(option) => t(`equipment.armor.categories.${option}`)}
                onChange={(value) => {
                  changeArmor({ category: value });
                }}
              />
              {armor.category !== 'shield' && armorText('armorBase', 'base', t('equipment.armor.base'))}
            </div>
            <Check
              label={t('equipment.armor.dexBonus')}
              checked={armor.dexBonus}
              onChange={(dexBonus) => {
                changeArmor({ dexBonus }, 'maxDex');
              }}
            />
            {armor.dexBonus && armorText('maxDex', 'maxDex', t('equipment.armor.maxDex'))}
            {armorText('strength', 'strength', t('equipment.armor.strength'))}
            <Check
              label={t('equipment.armor.stealth')}
              checked={armor.stealthDisadvantage}
              onChange={(stealthDisadvantage) => {
                changeArmor({ stealthDisadvantage });
              }}
            />
            {armorText('armorBonus', 'bonus', t('equipment.armor.bonus'))}
            {madeFor !== undefined &&
              offersMadeFor(armor) &&
              madeFor.offers.map((offer) => (
                <Check
                  key={offer.key}
                  label={t('equipment.armor.madeFor', { name: offer.name })}
                  checked={madeFor.held.includes(offer.key)}
                  onChange={(checked) => {
                    madeFor.onChange(toggledMadeFor(madeFor.held, offer.key, checked));
                  }}
                />
              ))}
          </>
        )}
      </fieldset>
    </>
  );
}
