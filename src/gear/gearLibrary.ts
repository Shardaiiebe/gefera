import { createContext, useContext } from 'react';
import type { Library } from '@/domain/library';
import type { MadeForOffer } from './gearView';

// Whether the Gear tab belongs to an automated character, and the library its sheet holds, so item writes there
// re-derive its numbers, and the states of its rules that body armour can be made for. None of them at a place.
export interface GearRules {
  automated: boolean;
  library: Library | undefined;
  madeFor: readonly MadeForOffer[];
}

export const GearLibraryContext = createContext<GearRules>({ automated: false, library: undefined, madeFor: [] });

export function useGearRules(): GearRules {
  return useContext(GearLibraryContext);
}
