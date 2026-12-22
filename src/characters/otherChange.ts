import { createContext, useContext } from 'react';
import type { Item, ItemSwitch } from '@/domain/inventory';

// Writes that skip the sheet's save, such as gear and notes, report here so the sheet can drop its undo.
export const OtherChangeContext = createContext<() => void>(() => undefined);

export function useOtherChange(): () => void {
  return useContext(OtherChangeContext);
}

// Equip and Attune report before they write, so the sheet keeps the play state from before; the call it returns offers
// the Undo once the write went through.
export type ReportItemSwitch = (item: Item, flag: ItemSwitch['flag']) => () => void;

export const ItemSwitchContext = createContext<ReportItemSwitch>(() => () => undefined);

export function useItemSwitch(): ReportItemSwitch {
  return useContext(ItemSwitchContext);
}
