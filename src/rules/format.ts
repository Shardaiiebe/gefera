export function formatBonus(bonus: number): string {
  return bonus >= 0 ? `+${String(bonus)}` : String(bonus);
}

export function formatBonusIfKnown(bonus: number | null): string {
  return bonus === null ? '' : formatBonus(bonus);
}

export function formatNumberIfKnown(value: number | null): string {
  return value === null ? '' : String(value);
}

export function formatHundredths(hundredths: number): string {
  const whole = Math.trunc(hundredths / 100);
  const fraction = hundredths % 100;
  return fraction === 0
    ? String(whole)
    : `${String(whole)}.${String(fraction).padStart(2, '0').replace(/0$/, '')}`;
}
