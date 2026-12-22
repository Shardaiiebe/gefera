import Link from 'next/link';
import { useId, type ReactNode, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import styles from './ListSection.module.scss';

interface ListSectionProps {
  heading?: string;
  headingRef?: RefObject<HTMLHeadingElement | null>;
  all?: { href: string; label: string };
  intro?: string;
  create: ReactNode;
  status: string | null;
  busy: boolean;
  footer?: ReactNode;
  children: ReactNode;
}

// The heading takes focus after a row is deleted, so focus does not fall back to the page start.
export function ListSection({
  heading,
  headingRef,
  all,
  intro,
  create,
  status,
  busy,
  footer,
  children,
}: ListSectionProps) {
  const { t } = useTranslation();
  const headingId = useId();

  return (
    <section className={styles.section} aria-labelledby={heading === undefined ? undefined : headingId}>
      {heading !== undefined && (
        <div className={styles.top}>
          <h2 ref={headingRef} id={headingId} tabIndex={-1} className={styles.heading}>
            {heading}
          </h2>
          {all !== undefined && (
            <Link href={all.href} className={styles.all} aria-label={all.label}>
              {t('actions.all')}
            </Link>
          )}
        </div>
      )}
      {intro !== undefined && <p className={styles.intro}>{intro}</p>}
      {create}
      <div aria-busy={busy}>
        {status === null ? <ul className={styles.list}>{children}</ul> : <p className={styles.status}>{status}</p>}
      </div>
      {footer}
    </section>
  );
}
