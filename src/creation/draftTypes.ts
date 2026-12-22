import type { Draft, DraftBuild, DraftChange } from '@/domain/draft';
import type { Sheet } from '@/rules/derive';
import type { Rules } from './draftBuild';

export type SaveDraftChange = (change: DraftChange) => void;

// What every part of an automated draft works with: the draft, its build, the level 1 sheet it makes and the library.
export interface BuildPartProps {
  draft: Draft;
  build: DraftBuild;
  sheet: Sheet;
  rules: Rules;
  save: SaveDraftChange;
  saveBuild: (build: DraftBuild) => void;
}
