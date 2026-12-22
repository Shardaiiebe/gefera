'use client';

import { useId, useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useReportError } from '@/errors/useReportError';
import { chooseLooks, currentLooks, subscribeLooks } from '@/platform/looks/looksStore';
import { DEFAULT_LOOKS, LOOK_CHOICES, withLook, type LookKey, type Looks } from './looks';
import styles from './LooksSettings.module.scss';

let saveFailureReported = false;

function serverLooks(): Looks {
  return DEFAULT_LOOKS;
}

export function LooksSettings() {
  const { t } = useTranslation();
  const report = useReportError();
  const looks = useSyncExternalStore(subscribeLooks, currentLooks, serverLooks);

  function choose<K extends LookKey>(key: K, value: Looks[K]) {
    try {
      chooseLooks(withLook(looks, key, value));
    } catch (error) {
      if (!saveFailureReported) {
        saveFailureReported = true;
        report(error, 'errors.looksNotSaved');
      }
    }
  }

  return (
    <div className={styles.groups}>
      <ChoiceGroup
        lookKey="theme"
        legend={t('settings.theme')}
        chosen={looks.theme}
        label={(theme) => t(`settings.themes.${theme}`)}
        onChoose={choose}
      />
      <ChoiceGroup
        lookKey="palette"
        legend={t('settings.palette')}
        chosen={looks.palette}
        label={(palette) => t(`settings.palettes.${palette}`)}
        sample={(palette) => (
          <span className={styles.swatches} data-palette={palette}>
            <span className={`${styles.dot ?? ''} ${styles.page ?? ''}`} />
            <span className={`${styles.dot ?? ''} ${styles.accent ?? ''}`} />
            <span className={`${styles.dot ?? ''} ${styles.text ?? ''}`} />
          </span>
        )}
        onChoose={choose}
      />
      <ChoiceGroup
        lookKey="fonts"
        legend={t('settings.fonts')}
        chosen={looks.fonts}
        label={(fonts) => t(`settings.fontSets.${fonts}`)}
        sample={(fonts) => (
          <span className={styles.fontSample} data-fonts={fonts}>
            <span className={styles.fontHeading}>{t('settings.fontSampleHeading')}</span>
            <span>{t('settings.fontSampleBody')}</span>
          </span>
        )}
        onChoose={choose}
      />
      <ChoiceGroup
        lookKey="buttons"
        legend={t('settings.buttons')}
        chosen={looks.buttons}
        label={(buttons) => t(`settings.buttonShapes.${buttons}`)}
        sample={(buttons) => (
          <span className={styles.buttonSample} data-buttons={buttons}>
            {t('settings.buttonSample')}
          </span>
        )}
        onChoose={choose}
      />
    </div>
  );
}

interface ChoiceGroupProps<K extends LookKey> {
  lookKey: K;
  legend: string;
  chosen: Looks[K];
  label: (value: Looks[K]) => string;
  sample?: (value: Looks[K]) => ReactNode;
  onChoose: (key: K, value: Looks[K]) => void;
}

function ChoiceGroup<K extends LookKey>({ lookKey, legend, chosen, label, sample, onChoose }: ChoiceGroupProps<K>) {
  const name = useId();

  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>{legend}</legend>
      <div className={styles.options}>
        {LOOK_CHOICES[lookKey].map((value) => (
          <label key={value} className={styles.option}>
            <input
              type="radio"
              className={styles.radio}
              name={name}
              value={value}
              checked={value === chosen}
              onChange={() => {
                onChoose(lookKey, value);
              }}
            />
            <span className={styles.name}>{label(value)}</span>
            {sample !== undefined && (
              <span className={styles.sample} aria-hidden="true">
                {sample(value)}
              </span>
            )}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
