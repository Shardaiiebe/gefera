import { describe, expect, it } from 'vitest';
import { i18n } from '@/i18n/i18n';
import { placeDeleteMessage, placeListStatus } from './placeText';

const t = i18n.t;

describe('placeListStatus', () => {
  it('says when the places are loading, failed or missing', () => {
    expect(placeListStatus({ status: 'loading' }, t)).toBe('Loading places.');
    expect(placeListStatus({ status: 'failed' }, t)).toBe('Could not load places.');
    expect(placeListStatus({ status: 'ready', value: [] }, t)).toBe('No places yet.');
  });

  it('shows the list once there is a place', () => {
    expect(placeListStatus({ status: 'ready', value: [{}] }, t)).toBeNull();
  });
});

describe('placeDeleteMessage', () => {
  it('says what goes with the place, from the guide', () => {
    expect(placeDeleteMessage('The Gilded Goose', t)).toEqual([
      'Its items, its containers and their contents, and its coins are deleted too.',
      'So are notes about The Gilded Goose and those items.',
      'This cannot be undone.',
    ]);
  });
});
