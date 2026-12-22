import { describe, expect, it } from 'vitest';
import { mapFeat } from './feat';

describe('mapFeat', () => {
  it('writes the ability prerequisite as the SRD does', () => {
    expect(
      mapFeat({
        index: 'grappler',
        name: 'Grappler',
        prerequisites: [{ ability_score: { index: 'str', name: 'STR' }, minimum_score: 13 }],
        desc: ['You grapple well.'],
      }),
    ).toMatchObject({
      id: 'srd-5.1:feat:grappler',
      prerequisite: 'Strength 13 or higher',
      text: [{ text: 'You grapple well.' }],
    });
  });

  it('has no prerequisite when there is none', () => {
    expect(mapFeat({ index: 'keen-ear', name: 'Keen Ear', prerequisites: [], desc: [] }).prerequisite).toBeNull();
  });
});
