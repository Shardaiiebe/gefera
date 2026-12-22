'use client';

import { useRef, type ReactNode } from 'react';
import { connectCorePacks } from '@/platform/library/bundled';
import { NavBar } from './NavBar';
import { TitleBar } from './TitleBar';
import { useScrollRestore } from './useScrollRestore';
import styles from './AppFrame.module.scss';

connectCorePacks();

export function AppFrame({ children }: { children: ReactNode }) {
  const contentRef = useRef<HTMLDivElement>(null);
  useScrollRestore(contentRef);

  return (
    <>
      <TitleBar />
      <NavBar />
      <div ref={contentRef} className={styles.content}>
        {children}
      </div>
    </>
  );
}
