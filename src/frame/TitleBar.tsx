'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CloseGlyph, LanternIcon, MaximizeGlyph, MinimizeGlyph, RestoreGlyph } from '@/components/icons/icons';
import { useReportError } from '@/errors/useReportError';
import {
  attachMaximizeButton,
  closeWindow,
  isWindowMaximized,
  maximizeButtonPlace,
  minimizeWindow,
  toggleMaximizeWindow,
} from '@/platform/window/windowControls';
import { isWindowsApp, markTitleBar } from '@/platform/window/windowsApp';
import styles from './TitleBar.module.scss';

// Always rendered so server and client markup match; CSS shows it only once the root carries data-title-bar.
export function TitleBar() {
  const { t } = useTranslation();
  const report = useReportError();
  const [maximized, setMaximized] = useState(false);
  const [hover, setHover] = useState(false);
  const maximizeButton = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    // React clears attributes on <html> when global-error mounts, so the pre-paint mark is set again here.
    markTitleBar();
  }, []);

  useEffect(() => {
    const button = maximizeButton.current;
    if (!isWindowsApp() || !button) {
      return;
    }
    // The overlay keeps the last channel it was given, so every mount's channel sets this instance's state.
    attachMaximizeButton(maximizeButtonPlace(button.getBoundingClientRect(), window.innerWidth), setHover).catch(
      report,
    );
  }, [report]);

  useEffect(() => {
    if (!isWindowsApp()) {
      return;
    }
    let active = true;
    let reported = false;
    const update = () => {
      isWindowMaximized().then(
        (value) => {
          if (active) {
            setMaximized(value);
          }
        },
        (error: unknown) => {
          if (active && !reported) {
            reported = true;
            report(error);
          }
        },
      );
    };
    update();
    window.addEventListener('resize', update);
    return () => {
      active = false;
      window.removeEventListener('resize', update);
    };
  }, [report]);

  function run(action: () => Promise<void>) {
    action().catch(report);
  }

  return (
    <div className={styles.bar} data-tauri-drag-region="deep">
      <div className={styles.brand}>
        <LanternIcon />
        <span className={styles.name}>{t('app.name')}</span>
      </div>
      <div className={styles.buttons}>
        <button
          type="button"
          className={styles.button}
          aria-label={t('titleBar.minimize')}
          onClick={() => {
            run(minimizeWindow);
          }}
        >
          <MinimizeGlyph />
        </button>
        <button
          ref={maximizeButton}
          type="button"
          className={styles.button}
          aria-label={maximized ? t('titleBar.restore') : t('titleBar.maximize')}
          data-hover={hover ? '' : undefined}
          onClick={() => {
            run(toggleMaximizeWindow);
          }}
        >
          {maximized ? <RestoreGlyph /> : <MaximizeGlyph />}
        </button>
        <button
          type="button"
          className={`${styles.button ?? ''} ${styles.close ?? ''}`}
          aria-label={t('titleBar.close')}
          onClick={() => {
            run(closeWindow);
          }}
        >
          <CloseGlyph />
        </button>
      </div>
    </div>
  );
}
