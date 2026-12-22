import { useId, type ReactNode, type RefObject } from 'react';
import styles from './Section.module.scss';

interface SectionProps {
  title: string;
  // A decorative symbol before the title, which says the same.
  icon?: ReactNode;
  headingRef?: RefObject<HTMLHeadingElement | null>;
  children: ReactNode;
}

// A heading with a ref takes focus when the control that had it goes away.
export function Section({ title, icon, headingRef, children }: SectionProps) {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className={styles.section}>
      <h2
        ref={headingRef}
        id={headingId}
        {...(headingRef === undefined ? {} : { tabIndex: -1 })}
        className={icon === undefined ? styles.title : styles.iconTitle}
      >
        {icon !== undefined && (
          <span className={styles.icon} aria-hidden="true">
            {icon}
          </span>
        )}
        {title}
      </h2>
      {children}
    </section>
  );
}
