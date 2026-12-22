import { ALLY_PATH, characterHref, COMPANION_PATH, LIBRARY_HREF, SETTINGS_HREF } from './hrefs';

export type NavSection = 'campaigns' | 'character' | 'settings';

export const CHARACTER_NAV_PATH = '/character';

const SECTION_PAGES: Record<NavSection, string> = {
  campaigns: '/',
  character: CHARACTER_NAV_PATH,
  settings: SETTINGS_HREF,
};

const CAMPAIGN_PAGES: readonly string[] = [
  '/',
  '/campaign',
  '/creation',
  '/party',
  '/party-member',
  '/places',
  '/place',
  '/notes',
];

function trimTrailingSlash(pathname: string): string {
  return pathname.replace(/\/+$/, '') || '/';
}

export function navSectionFor(pathname: string): NavSection | null {
  const path = trimTrailingSlash(pathname);
  if (CAMPAIGN_PAGES.includes(path)) {
    return 'campaigns';
  }
  if (path === CHARACTER_NAV_PATH || path === ALLY_PATH || path === COMPANION_PATH) {
    return 'character';
  }
  if (path === SETTINGS_HREF || path === LIBRARY_HREF) {
    return 'settings';
  }
  return null;
}

export function navCurrentFor(section: NavSection, pathname: string): 'page' | 'true' | undefined {
  if (navSectionFor(pathname) !== section) {
    return undefined;
  }
  return trimTrailingSlash(pathname) === SECTION_PAGES[section] ? 'page' : 'true';
}

export type CharacterPresence = 'checking' | 'exists' | 'gone';

export function characterNavHref(id: string | null, presence: CharacterPresence): string {
  return id === null || presence === 'gone' ? CHARACTER_NAV_PATH : characterHref(id);
}
