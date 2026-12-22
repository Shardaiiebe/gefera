import { describe, expect, it } from 'vitest';
import { mapLanguage } from './language';

describe('mapLanguage', () => {
  it('maps kind, script and speakers', () => {
    expect(
      mapLanguage({
        index: 'draconic',
        name: 'Draconic',
        type: 'Exotic',
        typical_speakers: ['Dragons', 'Dragonborn'],
        script: 'Draconic',
        desc: 'Old.',
      }),
    ).toMatchObject({
      id: 'srd-5.1:language:draconic',
      kind: 'exotic',
      script: 'Draconic',
      speakers: 'Dragons, Dragonborn',
      text: [{ text: 'Old.' }],
    });
  });

  it('has no script or text when the source has none', () => {
    expect(
      mapLanguage({ index: 'deep-speech', name: 'Deep Speech', type: 'Exotic', typical_speakers: ['Aboleths'] }),
    ).toMatchObject({
      script: null,
      text: [],
    });
  });
});
