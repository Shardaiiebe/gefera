import type { TFunction } from 'i18next';
import type { AdvantageMarker } from '@/rules/advantages';
import type { DerivedState, Sheet, SheetSource, StateBenefit } from '@/rules/derive';
import { formatBonus } from '@/rules/format';
import { advantageTexts } from './advantageText';
import { listed, senseLabel, sourceName } from './automationText';

type Bonus = Extract<StateBenefit, { kind: 'bonus' }>;

function resistanceText(types: readonly string[], t: TFunction): string {
  return t('automation.states.resistance', { types: listed(types, t) });
}

function immunityText(types: readonly string[], t: TFunction): string {
  return t('automation.states.immunity', { types: listed(types, t) });
}

function bonusText(bonus: Bonus, t: TFunction): string {
  let name: string;
  if (bonus.skill !== null) {
    name = t(`skills.${bonus.skill}`);
  } else if (bonus.ability !== null) {
    name = t(bonus.to === 'save' ? 'automation.saveName' : 'automation.states.abilitySkills', { ability: t(`abilities.${bonus.ability}`) });
  } else {
    name = t(`automation.states.targets.${bonus.to}`);
  }
  const text = t('automation.parts.bonus', { name, bonus: formatBonus(bonus.value) });
  return bonus.weapon === null ? text : t('automation.states.withWeapons', { text, weapons: t(`automation.states.weapons.${bonus.weapon}`) });
}

// Resistances, immunities and advantages grouped, the rest each on its own.
function benefitTexts(gives: readonly StateBenefit[], t: TFunction): string[] {
  const resistances: string[] = [];
  const immunities: string[] = [];
  const markers: AdvantageMarker[] = [];
  const parts: string[] = [];
  for (const benefit of gives) {
    switch (benefit.kind) {
      case 'resistance':
        resistances.push(benefit.damage);
        break;
      case 'immunity':
        immunities.push(benefit.to);
        break;
      case 'bonus':
        parts.push(bonusText(benefit, t));
        break;
      case 'speed': {
        const mode = t(`automation.speeds.${benefit.mode}`);
        if (benefit.set !== null) {
          parts.push(t('automation.speed', { mode, value: benefit.set + benefit.bonus }));
        } else if (benefit.bonus !== 0) {
          parts.push(t('automation.states.speedBonus', { mode, bonus: formatBonus(benefit.bonus) }));
        }
        break;
      }
      case 'sense':
        parts.push(senseLabel(benefit, t));
        break;
      case 'action':
        parts.push(t('automation.states.action', { type: t(`actionsTab.groups.${benefit.type === 'free' ? 'other' : benefit.type}`), name: benefit.name }));
        break;
      case 'naturalWeapon':
        parts.push(t('automation.states.naturalWeapon', { name: benefit.name, dice: benefit.dice, type: benefit.type }));
        break;
      case 'note':
        parts.push(t('automation.features.note', { label: benefit.label, value: benefit.value }));
        break;
      case 'advantage':
      case 'disadvantage':
        markers.push(benefit);
        break;
    }
  }
  return [
    ...(resistances.length === 0 ? [] : [resistanceText(resistances, t)]),
    ...(immunities.length === 0 ? [] : [immunityText(immunities, t)]),
    ...parts,
    ...advantageTexts(markers, t),
  ];
}

// What a state gives, as one line of text.
export function stateBenefitsText(state: Pick<DerivedState, 'gives'>, t: TFunction): string | null {
  const lines = benefitTexts(state.gives, t);
  return lines.length === 0 ? null : lines.join(t('automation.separator'));
}

// What each option of a state's pick gives, as one line of text, empty when it gives nothing.
export function stateOptionTexts(state: Pick<DerivedState, 'pick'>, t: TFunction): { name: string; text: string }[] {
  return (state.pick?.options ?? []).map((option) => ({ name: option.name, text: benefitTexts(option.gives, t).join(t('automation.separator')) }));
}

function perSource(
  held: readonly { name: string; source: SheetSource }[],
  text: (names: readonly string[], t: TFunction) => string,
  t: TFunction,
): string[] {
  const groups = new Map<string, string[]>();
  for (const { name, source } of held) {
    const from = sourceName(source, t);
    groups.set(from, [...(groups.get(from) ?? []), name]);
  }
  return [...groups].map(([from, names]) => [text(names, t), t('automation.from', { source: from })].join(t('automation.separator')));
}

// "Resistance to bludgeoning, piercing and slashing · From Barbarian 1", one line per source.
export function defenceTexts({ resistances, immunities }: Pick<Sheet, 'resistances' | 'immunities'>, t: TFunction): string[] {
  return [
    ...perSource(resistances.map(({ damage, source }) => ({ name: damage, source })), resistanceText, t),
    ...perSource(immunities.map(({ to, source }) => ({ name: to, source })), immunityText, t),
  ];
}
