export type Landing = 'back' | 'replace';

export interface LinkClick {
  button: number;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  defaultPrevented: boolean;
}

export function isPreviousEntry(previousEntryUrl: string | null, href: string, currentUrl: string): boolean {
  if (previousEntryUrl === null) {
    return false;
  }
  const previous = new URL(previousEntryUrl, currentUrl);
  const target = new URL(href, currentUrl);
  return previous.origin === target.origin && previous.pathname === target.pathname && previous.search === target.search;
}

export function landingAfterDelete(previousEntryUrl: string | null, parentHref: string, currentUrl: string): Landing {
  return isPreviousEntry(previousEntryUrl, parentHref, currentUrl) ? 'back' : 'replace';
}

export function upLinkStepsBack(
  click: LinkClick,
  previousEntryUrl: string | null,
  upHref: string,
  currentUrl: string,
): boolean {
  const plainClick =
    click.button === 0 && !click.ctrlKey && !click.metaKey && !click.shiftKey && !click.altKey && !click.defaultPrevented;
  return plainClick && isPreviousEntry(previousEntryUrl, upHref, currentUrl);
}
