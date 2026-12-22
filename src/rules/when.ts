import type { LineWhen, When } from '@/domain/effects';

export interface WhenState {
  armor: boolean;
  mediumArmor: boolean;
  heavyArmor: boolean;
  shield: boolean;
  // How many weapons are equipped.
  weapons: number;
  // Whether the character is proficient in what the bonus adds to; null where proficiency means nothing (AC, speed).
  proficient: boolean | null;
  // False only for a death save, the one roll made unconscious.
  conscious: boolean;
}

export function whenHolds(when: When, state: WhenState): boolean {
  switch (when) {
    case 'always':
      return true;
    case 'noArmor':
      return !state.armor;
    case 'noArmorNoShield':
      return !state.armor && !state.shield;
    case 'noHeavyArmor':
      return !state.heavyArmor;
    // Tasha's p. 76, Bladesong: only in light or no armour and without a shield.
    case 'lightOrNoArmorNoShield':
      return !state.mediumArmor && !state.heavyArmor && !state.shield;
    case 'armor':
      return state.armor;
    case 'shield':
      return state.shield;
    case 'notProficient':
      return state.proficient === false;
    // SRD 5.1 p. 24, Dueling: "wielding a melee weapon in one hand and no other weapons".
    case 'oneWeapon':
      return state.weapons === 1;
    case 'conscious':
      return state.conscious;
  }
}

export type NeededWhen = Exclude<LineWhen, 'always'>;

// The `when` a line or state needs that fails now, or null when it holds or there is none.
export function failingWhen(when: LineWhen | undefined, state: WhenState): NeededWhen | null {
  return when === undefined || when === 'always' || whenHolds(when, state) ? null : when;
}
