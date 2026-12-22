import { describe, expect, it } from 'vitest';
import {
  allyHref,
  campaignHref,
  characterHref,
  companionHref,
  creationHref,
  creationPartFrom,
  levelUpToFrom,
  notesHref,
  partyHref,
  partyMemberHref,
  placeHref,
  placesHref,
} from './hrefs';

describe('campaignHref', () => {
  it('puts the id in the query', () => {
    expect(campaignHref('0123-abcd')).toBe('/campaign?id=0123-abcd');
  });

  it('encodes the id', () => {
    expect(new URL(campaignHref('a&b c'), 'http://x').searchParams.get('id')).toBe('a&b c');
  });
});

describe('characterHref', () => {
  it('puts the id in the query', () => {
    expect(characterHref('0123-abcd')).toBe('/character?id=0123-abcd');
  });

  it('adds the level a new character still levels up to', () => {
    expect(characterHref('0123-abcd', 4)).toBe('/character?id=0123-abcd&levelUpTo=4');
    expect(levelUpToFrom(new URL(characterHref('a', 4), 'http://x').searchParams.get('levelUpTo'))).toBe(4);
  });
});

describe('levelUpToFrom', () => {
  it.each([
    [null, null],
    ['', null],
    ['1', null],
    ['2', 2],
    ['20', 20],
    ['21', null],
    ['04', 4],
    ['4.5', null],
    ['four', null],
  ])('reads %s as %s', (param, level) => {
    expect(levelUpToFrom(param)).toBe(level);
  });
});

describe('companionHref', () => {
  it('puts the id in the query', () => {
    expect(companionHref('0123-abcd')).toBe('/companion?id=0123-abcd');
  });

  it('encodes the id', () => {
    expect(new URL(companionHref('a&b c'), 'http://x').searchParams.get('id')).toBe('a&b c');
  });
});

describe('allyHref', () => {
  it('puts the id in the query', () => {
    expect(allyHref('0123-abcd')).toBe('/ally?id=0123-abcd');
  });

  it('encodes the id', () => {
    expect(new URL(allyHref('a&b c'), 'http://x').searchParams.get('id')).toBe('a&b c');
  });
});

describe('partyHref', () => {
  it('puts the campaign id in the query', () => {
    expect(partyHref('0123-abcd')).toBe('/party?campaign=0123-abcd');
  });

  it('encodes the campaign id', () => {
    expect(new URL(partyHref('a&b c'), 'http://x').searchParams.get('campaign')).toBe('a&b c');
  });
});

describe('partyMemberHref', () => {
  it('puts the id in the query', () => {
    expect(partyMemberHref('0123-abcd')).toBe('/party-member?id=0123-abcd');
  });
});

describe('placesHref', () => {
  it('puts the campaign id in the query', () => {
    expect(placesHref('0123-abcd')).toBe('/places?campaign=0123-abcd');
  });

  it('encodes the campaign id', () => {
    expect(new URL(placesHref('a&b c'), 'http://x').searchParams.get('campaign')).toBe('a&b c');
  });
});

describe('placeHref', () => {
  it('puts the id in the query', () => {
    expect(placeHref('0123-abcd')).toBe('/place?id=0123-abcd');
  });
});

describe('notesHref', () => {
  it('puts the campaign id in the query', () => {
    expect(notesHref('0123-abcd')).toBe('/notes?campaign=0123-abcd');
  });

  it('encodes the campaign id', () => {
    expect(new URL(notesHref('a&b c'), 'http://x').searchParams.get('campaign')).toBe('a&b c');
  });
});

describe('creationHref', () => {
  it('opens the checklist without a part', () => {
    expect(creationHref('0123-abcd')).toBe('/creation?id=0123-abcd');
  });

  it('adds the part', () => {
    expect(creationHref('0123-abcd', 'abilities')).toBe('/creation?id=0123-abcd&part=abilities');
  });

  it('round-trips the part', () => {
    const params = new URL(creationHref('a&b', 'saves'), 'http://x').searchParams;
    expect(params.get('id')).toBe('a&b');
    expect(creationPartFrom(params.get('part'))).toBe('saves');
  });
});

describe('creationPartFrom', () => {
  it.each(['basics', 'classes', 'abilities', 'saves', 'combat', 'proficiencies'] as const)('reads %s', (part) => {
    expect(creationPartFrom(part)).toBe(part);
  });

  it.each(['class', 'background', 'spells'] as const)('reads the automated part %s', (part) => {
    expect(creationPartFrom(part)).toBe(part);
  });

  it.each([null, '', 'Basics', 'feats', 'toString'])('treats %s as the checklist', (param) => {
    expect(creationPartFrom(param)).toBeNull();
  });
});
