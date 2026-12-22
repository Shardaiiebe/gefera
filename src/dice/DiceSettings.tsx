'use client';

import { useId, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { useReportError } from '@/errors/useReportError';
import type { DeviceSwitch } from '@/platform/device/deviceSwitch';
import { diceFeelSetting, throwDiceSetting } from '@/platform/device/diceSettings';
import styles from './DiceSettings.module.scss';

let saveFailureReported = false;

export function DiceSettings() {
  const { t } = useTranslation();
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className={styles.section}>
      <h2 id={headingId} className={styles.heading}>
        {t('settings.dice')}
      </h2>
      <div className={styles.options}>
        <SettingSwitch setting={throwDiceSetting} label={t('settings.throwDice')} />
        <SettingSwitch setting={diceFeelSetting} label={t('settings.soundAndVibration')} />
      </div>
    </section>
  );
}

function SettingSwitch({ setting, label }: { setting: DeviceSwitch; label: string }) {
  const report = useReportError();
  const on = useSyncExternalStore(setting.subscribe, setting.read, () => setting.initial);

  return (
    <label className={styles.option}>
      <input
        type="checkbox"
        role="switch"
        className={styles.switch}
        checked={on}
        onChange={(event) => {
          try {
            setting.choose(event.target.checked);
          } catch (error) {
            if (!saveFailureReported) {
              saveFailureReported = true;
              report(error, 'errors.diceSettingNotSaved');
            }
          }
        }}
      />
      <span className={styles.name}>{label}</span>
    </label>
  );
}
