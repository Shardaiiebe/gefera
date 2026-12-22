import type { CharacterChange } from '@/domain/character';
import type { PlayAction } from './undo';

export type PlayChange = Extract<CharacterChange, { field: 'play' }>;

// `joinUndo`: the play change finishes the last one for the same action, so one Undo takes back both.
export interface SaveOptions {
  joinUndo: true;
}

// False when the sheet refuses the change (locked, archived, or the build can't change now).
export interface SaveChange {
  (change: Exclude<CharacterChange, PlayChange>): boolean;
  (change: PlayChange, action: PlayAction, options?: SaveOptions): boolean;
}
