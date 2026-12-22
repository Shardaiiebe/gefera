import type { TFunction } from 'i18next';
import type { CoinDestination, MoveDestination } from './moveDestinations';

export function destinationText(destination: MoveDestination, t: TFunction): string {
  const { name } = destination;
  switch (destination.kind) {
    case 'self':
      return t(destination.holder.kind === 'place' ? 'gear.moveToSelfPlace' : 'gear.moveToSelf', { name });
    case 'container':
      if (destination.heldBy === null) {
        return t('gear.moveToContainer', { name });
      }
      return destination.heldBy.kind === 'place'
        ? t('gear.moveToContainerAt', { name, place: destination.heldBy.name })
        : t('gear.moveToContainerOn', { name, character: destination.heldBy.name });
    case 'character':
      return t('gear.moveToCharacter', { name });
    case 'place':
      return t('gear.moveToPlace', { name });
  }
}

export function coinDestinationText({ holder, name }: CoinDestination, t: TFunction): string {
  return t(holder.kind === 'place' ? 'gear.moveToPlace' : 'gear.moveToCharacter', { name });
}
