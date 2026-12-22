import type { Value, ValueContext } from '@/domain/effects';

function perLevel(values: readonly number[], level: number): number {
  if (values.length === 0) {
    return 0;
  }
  const index = Math.min(Math.max(level, 1), values.length) - 1;
  return values[index] ?? 0;
}

function scaled(amount: number, times: number, divide: number, round: 'down' | 'up'): number {
  const exact = (amount * times) / divide;
  return round === 'up' ? Math.ceil(exact) : Math.floor(exact);
}

function exactValue(value: Value, { level, abilityModifiers, proficiencyBonus }: ValueContext): number {
  switch (value.kind) {
    case 'fixed':
      return value.value;
    case 'perLevel':
      return perLevel(value.values, level);
    case 'abilityModifier':
      return Math.max(abilityModifiers[value.ability] + (value.plus ?? 0), value.min ?? 0);
    case 'level':
      return Math.max(scaled(level, value.times ?? 1, value.divide ?? 1, value.round ?? 'down'), value.min ?? 0);
    case 'proficiencyBonus':
      return scaled(proficiencyBonus, value.times ?? 1, value.divide ?? 1, value.round ?? 'down');
  }
}

export function evaluate(value: Value, context: ValueContext): number {
  return Math.max(0, exactValue(value, context));
}
