import styles from './ScreenStatus.module.scss';

// Also the Suspense fallback of a page, so its markup must not depend on client state.
export function ScreenStatus({ text, busy }: { text: string; busy: boolean }) {
  return (
    <main className={styles.main} aria-busy={busy}>
      <p className={styles.status}>{text}</p>
    </main>
  );
}
