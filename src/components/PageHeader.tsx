import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ReactNode, RefObject } from 'react';
import { UpArrowIcon } from '@/components/icons/icons';
import { upLinkStepsBack } from '@/navigation/landing';
import { previousEntryUrl } from '@/navigation/previousEntryUrl';
import styles from './PageHeader.module.scss';

interface PageHeaderProps {
  up?: { href: string; label: string };
  title: ReactNode;
  subtitle?: string;
  menu?: ReactNode;
  titleRef?: RefObject<HTMLHeadingElement | null>;
  actions?: ReactNode;
  steady?: boolean;
}

export function PageHeader({ up, title, subtitle, menu, titleRef, actions, steady = false }: PageHeaderProps) {
  const router = useRouter();

  return (
    <header className={steady ? [styles.header, styles.steady].join(' ') : styles.header}>
      {up !== undefined && (
        <Link
          href={up.href}
          className={styles.up}
          aria-label={up.label}
          onClick={(event) => {
            if (upLinkStepsBack(event, previousEntryUrl(), up.href, window.location.href)) {
              event.preventDefault();
              router.back();
            }
          }}
        >
          <UpArrowIcon />
        </Link>
      )}
      <div className={styles.heading}>
        <h1 ref={titleRef} tabIndex={titleRef === undefined ? undefined : -1} className={styles.title}>
          {title}
        </h1>
        {subtitle !== undefined && <p className={styles.subtitle}>{subtitle}</p>}
        {menu}
      </div>
      {actions !== undefined && <div className={styles.actions}>{actions}</div>}
    </header>
  );
}
