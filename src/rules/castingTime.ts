import type { ActionType } from '@/domain/effects';

// The action line a spell's casting time takes. Minutes and hours take the free line, the Actions tab's Other.
export function castingActionType(castingTime: string): ActionType {
  const time = castingTime.trim().toLowerCase();
  const unit = /^(?:1 )?(bonus action|reaction)\b/.exec(time)?.[1];
  if (unit === 'reaction') {
    return 'reaction';
  }
  if (unit === 'bonus action') {
    return 'bonus';
  }
  return /^\d+ (minute|hour)s?\b/.test(time) ? 'free' : 'action';
}
