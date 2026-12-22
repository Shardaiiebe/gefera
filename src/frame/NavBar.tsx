'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { BookIcon, DiceIcon, GearIcon, PersonIcon } from '@/components/icons/icons';
import { DiceButton } from '@/dice/DiceButton';
import { HOME_HREF, SETTINGS_HREF } from '@/navigation/hrefs';
import { characterNavHref, navCurrentFor, type CharacterPresence, type NavSection } from '@/navigation/navSection';
import { readLastCharacter, subscribeLastCharacter } from '@/platform/device/lastCharacter';
import { watchCharacter } from '@/platform/storage/characters';
import styles from './NavBar.module.scss';

type NavItem = { label: string; icon: ReactNode; end?: boolean } & (
  | { section: NavSection; href: string }
  | { section: 'dice' }
);

export function NavBar() {
  const { t } = useTranslation();
  const pathname = usePathname();
  const lastCharacter = useSyncExternalStore(subscribeLastCharacter, readLastCharacter, () => null);
  const presence = useCharacterPresence(lastCharacter);

  const items: NavItem[] = [
    { section: 'campaigns', href: HOME_HREF, label: t('nav.campaigns'), icon: <BookIcon /> },
    {
      section: 'character',
      href: characterNavHref(lastCharacter, presence),
      label: t('nav.character'),
      icon: <PersonIcon />,
    },
    { section: 'dice', label: t('nav.dice'), icon: <DiceIcon /> },
    { section: 'settings', href: SETTINGS_HREF, label: t('nav.settings'), icon: <GearIcon />, end: true },
  ];

  return (
    <nav className={styles.nav} aria-label={t('nav.label')}>
      <ul className={styles.list}>
        {items.map((item) => (
          <li key={item.section} className={item.end === true ? `${styles.item ?? ''} ${styles.end ?? ''}` : styles.item}>
            {item.section === 'dice' ? (
              <DiceButton className={styles.link}>
                {item.icon}
                <span className={styles.label}>{item.label}</span>
              </DiceButton>
            ) : (
              <Link href={item.href} className={styles.link} aria-current={navCurrentFor(item.section, pathname)}>
                {item.icon}
                <span className={styles.label}>{item.label}</span>
              </Link>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}

function useCharacterPresence(id: string | null): CharacterPresence {
  const [latest, setLatest] = useState<{ id: string; presence: CharacterPresence } | null>(null);

  useEffect(() => {
    if (id === null) {
      return;
    }
    const subscription = watchCharacter(id).subscribe({
      next: (value) => {
        setLatest({ id, presence: value === undefined ? 'gone' : 'exists' });
      },
      // The character page reports its own storage failures; reporting here too would show them twice.
      error: () => undefined,
    });
    return () => {
      subscription.unsubscribe();
    };
  }, [id]);

  return latest !== null && latest.id === id ? latest.presence : 'checking';
}
