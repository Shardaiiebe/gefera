import type { TFunction } from 'i18next';
import type { Resource } from '@/domain/play';
import type { RestField } from '@/domain/restInput';

export function recoverySummary(resource: Resource, t: TFunction): string {
  const { recovery } = resource;
  const parts = [t(`resources.summary.on.${recovery.on}`)];
  if (recovery.on !== 'manual') {
    const { amount } = recovery;
    parts.push(
      amount.kind === 'fixed'
        ? t('resources.summary.fixed', { amount: amount.amount })
        : t(`resources.summary.${amount.kind}`),
    );
  }
  if (recovery.on === 'longRest' && recovery.onShortRest !== null) {
    parts.push(t('resources.summary.onShortRest', { amount: recovery.onShortRest }));
  }
  if (resource.pool) {
    parts.push(t('resources.summary.pool'));
  }
  return parts.join(t('resources.summary.separator'));
}

export function initiativeBackText(amount: number | 'all', t: TFunction): string {
  return amount === 'all' ? t('resources.onInitiativeAll') : t('resources.onInitiative', { amount });
}

export function restFieldLabel(field: RestField, t: TFunction): string {
  switch (field.kind) {
    case 'hitDie':
      return t('rests.hitDieField', { die: field.die, left: field.left });
    case 'hitPoints':
      return t('rests.hitPointsRegained');
    case 'resource':
      return t('rests.amountRegained', { name: field.resource.name });
  }
}
