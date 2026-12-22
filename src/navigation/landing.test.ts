import { describe, expect, it } from 'vitest';
import { campaignHref, HOME_HREF } from './hrefs';
import { landingAfterDelete, upLinkStepsBack, type LinkClick } from './landing';

const origin = 'http://tauri.localhost';

describe('landingAfterDelete', () => {
  it('goes back when the previous entry is the parent page', () => {
    expect(landingAfterDelete(`${origin}/campaign?id=a`, campaignHref('a'), `${origin}/character?id=c`)).toBe('back');
  });

  it('goes back to home from a campaign', () => {
    expect(landingAfterDelete(`${origin}/`, HOME_HREF, `${origin}/campaign?id=a`)).toBe('back');
  });

  it('ignores a hash on the previous entry', () => {
    expect(landingAfterDelete(`${origin}/#top`, HOME_HREF, `${origin}/campaign?id=a`)).toBe('back');
  });

  it('replaces when there is no previous entry or it is unknown', () => {
    expect(landingAfterDelete(null, HOME_HREF, `${origin}/campaign?id=a`)).toBe('replace');
  });

  it('replaces when the previous entry is another campaign', () => {
    expect(landingAfterDelete(`${origin}/campaign?id=b`, campaignHref('a'), `${origin}/character?id=c`)).toBe(
      'replace',
    );
  });

  it('replaces when the previous entry is the same page', () => {
    expect(landingAfterDelete(`${origin}/character?id=c`, campaignHref('a'), `${origin}/character?id=c`)).toBe(
      'replace',
    );
  });

  it('replaces when the previous entry is on another origin', () => {
    expect(landingAfterDelete('http://localhost:3000/', HOME_HREF, `${origin}/campaign?id=a`)).toBe('replace');
  });
});

describe('upLinkStepsBack', () => {
  const plain: LinkClick = {
    button: 0,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    altKey: false,
    defaultPrevented: false,
  };
  const characterUrl = `${origin}/character?id=c`;

  it('steps back on a plain click when the previous entry is the up page', () => {
    expect(upLinkStepsBack(plain, `${origin}/campaign?id=a`, campaignHref('a'), characterUrl)).toBe(true);
  });

  it('steps back to home from a campaign, ignoring a hash', () => {
    expect(upLinkStepsBack(plain, `${origin}/#top`, HOME_HREF, `${origin}/campaign?id=a`)).toBe(true);
  });

  it('follows the link when the previous entry is unknown', () => {
    expect(upLinkStepsBack(plain, null, campaignHref('a'), characterUrl)).toBe(false);
  });

  it('follows the link when the previous entry is another page', () => {
    expect(upLinkStepsBack(plain, `${origin}/campaign?id=b`, campaignHref('a'), characterUrl)).toBe(false);
    expect(upLinkStepsBack(plain, `${origin}/`, campaignHref('a'), characterUrl)).toBe(false);
  });

  it.each<[string, Partial<LinkClick>]>([
    ['ctrl', { ctrlKey: true }],
    ['meta', { metaKey: true }],
    ['shift', { shiftKey: true }],
    ['alt', { altKey: true }],
    ['middle button', { button: 1 }],
    ['already handled', { defaultPrevented: true }],
  ])('leaves a %s click to the browser', (_, change) => {
    expect(upLinkStepsBack({ ...plain, ...change }, `${origin}/campaign?id=a`, campaignHref('a'), characterUrl)).toBe(
      false,
    );
  });
});
