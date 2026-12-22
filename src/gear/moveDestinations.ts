import type { Character } from '@/domain/character';
import { checkMove, sameHolder, type Holder, type InventoryWorld, type Item } from '@/domain/inventory';
import type { Place } from '@/domain/place';
import { ownerHolder, type GearOwner } from './gearView';

type CharacterRef = Pick<Character, 'id' | 'campaignId' | 'name' | 'archived'>;
type PlaceRef = Pick<Place, 'id' | 'campaignId' | 'name'>;

export interface MoveTargetLists {
  characters: readonly CharacterRef[];
  places: readonly PlaceRef[];
  containers: readonly Item[];
}

export const NO_MOVE_TARGETS: MoveTargetLists = { characters: [], places: [], containers: [] };

export interface ContainerHolder {
  kind: 'character' | 'place';
  name: string;
}

export interface MoveDestination {
  kind: 'self' | 'container' | 'character' | 'place';
  holder: Holder;
  name: string;
  // Who holds a container, when that is not the owner.
  heldBy: ContainerHolder | null;
}

function isOwner(owner: GearOwner, kind: GearOwner['kind'], id: string): boolean {
  return owner.kind === kind && owner.id === id;
}

function containersOf(holder: Holder, containers: readonly Item[], heldBy: ContainerHolder | null): MoveDestination[] {
  return containers
    .filter((container) => container.isContainer && sameHolder(container.holder, holder))
    .map(
      (container): MoveDestination => ({
        kind: 'container',
        holder: { kind: 'container', id: container.id },
        name: container.name,
        heldBy,
      }),
    );
}

// The owner's own containers come from its live items; everyone else's come from the campaign's targets.
export function moveDestinations(
  item: Item,
  owner: GearOwner,
  items: readonly Item[],
  targets: MoveTargetLists,
): MoveDestination[] {
  const self = ownerHolder(owner);
  const candidates: MoveDestination[] = [
    { kind: 'self', holder: self, name: owner.name, heldBy: null },
    ...containersOf(self, items, null),
    ...targets.characters
      .filter((character) => !isOwner(owner, 'character', character.id))
      .flatMap((character): MoveDestination[] => {
        const holder: Holder = { kind: 'character', id: character.id };
        return [
          { kind: 'character', holder, name: character.name, heldBy: null },
          ...containersOf(holder, targets.containers, { kind: 'character', name: character.name }),
        ];
      }),
    ...targets.places
      .filter((place) => !isOwner(owner, 'place', place.id))
      .flatMap((place): MoveDestination[] => {
        const holder: Holder = { kind: 'place', id: place.id };
        return [
          { kind: 'place', holder, name: place.name, heldBy: null },
          ...containersOf(holder, targets.containers, { kind: 'place', name: place.name }),
        ];
      }),
  ];
  // The owner holds the item, so it shares its campaign and, with gear that can change, is not archived.
  const ownerRecord = { id: owner.id, campaignId: item.campaignId, name: owner.name, archived: false };
  const world: InventoryWorld = {
    itemsById: new Map([...targets.containers, ...items, item].map((entry) => [entry.id, entry])),
    characters: new Map(
      [...targets.characters, ...(owner.kind === 'character' ? [ownerRecord] : [])].map((entry) => [entry.id, entry]),
    ),
    places: new Map(
      [...targets.places, ...(owner.kind === 'place' ? [ownerRecord] : [])].map((entry) => [entry.id, entry]),
    ),
  };
  return candidates.filter((destination) => checkMove(item, destination.holder, world).ok);
}

export interface CoinDestination {
  holder: { kind: 'character' | 'place'; id: string };
  name: string;
}

export function coinDestinations(
  owner: GearOwner,
  targets: Pick<MoveTargetLists, 'characters' | 'places'>,
): CoinDestination[] {
  return [
    ...targets.characters
      .filter((character) => !character.archived && !isOwner(owner, 'character', character.id))
      .map((character): CoinDestination => ({ holder: { kind: 'character', id: character.id }, name: character.name })),
    ...targets.places
      .filter((place) => !isOwner(owner, 'place', place.id))
      .map((place): CoinDestination => ({ holder: { kind: 'place', id: place.id }, name: place.name })),
  ];
}
