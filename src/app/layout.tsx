import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { PersistStorage } from '@/components/PersistStorage';
import { ErrorProvider } from '@/errors/ErrorProvider';
import { AppFrame } from '@/frame/AppFrame';
import { I18nProvider } from '@/i18n/I18nProvider';
import { i18n } from '@/i18n/i18n';
import { LooksSync } from '@/looks/LooksSync';
import { LOOKS_SCRIPT } from '@/platform/looks/looksScript';
import { TITLE_BAR_SCRIPT } from '@/platform/window/windowsApp';
import { fontVariables } from '@/styles/fonts';
import '@/styles/globals.scss';

export const metadata: Metadata = {
  title: i18n.t('app.name'),
  appleWebApp: {
    capable: true,
    title: i18n.t('app.name'),
    statusBarStyle: 'default',
  },
};

export const viewport: Viewport = {
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-GB" className={fontVariables} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: LOOKS_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: TITLE_BAR_SCRIPT }} />
      </head>
      <body>
        <I18nProvider>
          <ErrorProvider>
            <LooksSync />
            <PersistStorage />
            <AppFrame>{children}</AppFrame>
          </ErrorProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
