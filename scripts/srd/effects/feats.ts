import type { Effect } from '@/domain/effects';
import { advantage } from '../map/effects.ts';

// Checked effects of SRD 5.1 feats (page 75), keyed by feat slug. The pin of Grappler stays text.
export const FEAT_EFFECTS: Readonly<Record<string, Effect[]>> = {
  grappler: [advantage('attack', { against: 'against a creature you are grappling' })],
};
