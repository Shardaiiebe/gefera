import i18next from 'i18next';
import en from './locales/en.json';

export const defaultNS = 'translation';
export const resources = { en: { [defaultNS]: en } } as const;

export const i18n = i18next.createInstance();

void i18n.init({
  lng: 'en',
  fallbackLng: 'en',
  defaultNS,
  resources,
  initAsync: false,
  interpolation: { escapeValue: false },
});
