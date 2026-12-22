import Link from 'next/link';
import { HOME_HREF } from '@/navigation/hrefs';
import styles from './NotFoundView.module.scss';

export function NotFoundView({ message, homeLabel }: { message: string; homeLabel: string }) {
  return (
    <main className={styles.main}>
      <p className={styles.message}>{message}</p>
      <Link href={HOME_HREF} className={styles.home}>
        {homeLabel}
      </Link>
    </main>
  );
}
