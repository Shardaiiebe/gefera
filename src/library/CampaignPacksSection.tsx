import Link from 'next/link';
import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Campaign } from '@/domain/campaign';
import { useReportError } from '@/errors/useReportError';
import { useLiveValue } from '@/hooks/useLiveValue';
import { useLoaded } from '@/hooks/useLoaded';
import { LIBRARY_HREF } from '@/navigation/hrefs';
import { setCampaignOptionalRule, setCampaignPack } from '@/platform/storage/campaigns';
import { loadCorePacks, watchHomebrewPacks, watchPacks } from '@/platform/storage/packs';
import { coreProblem } from './libraryView';
import { campaignPackRows, coreRuleSwitches, type CampaignPackRow, type PackSwitch } from './packsView';
import styles from './CampaignPacksSection.module.scss';

export function CampaignPacksSection({ campaign }: { campaign: Campaign }) {
  const { t } = useTranslation();
  const headingId = useId();
  const [source] = useState(watchPacks);
  const [homebrewSource] = useState(watchHomebrewPacks);
  const installed = useLiveValue(source);
  const homebrew = useLiveValue(homebrewSource);
  const core = useLoaded('core', loadCorePacks, coreProblem);

  const failed = installed.status === 'failed' || homebrew.status === 'failed';
  const coreRules = core.status === 'ready' ? coreRuleSwitches(core.value.packs, campaign) : [];
  const rows =
    installed.status === 'ready' && homebrew.status === 'ready' && core.status !== 'loading'
      ? campaignPackRows(installed.value, homebrew.value, campaign)
      : null;

  return (
    <section className={styles.section} aria-labelledby={headingId}>
      <h2 id={headingId} className={styles.heading}>
        {t('campaign.content')}
      </h2>
      <p className={styles.intro}>{t('campaign.contentIntro')}</p>
      {rows === null ? (
        <p className={styles.intro} aria-busy={!failed}>
          {t(failed ? 'campaign.contentLoadFailed' : 'campaign.contentLoading')}
        </p>
      ) : (
        <>
          {coreRules.length > 0 && (
            <div className={styles.card}>
              <fieldset className={styles.rules}>
                <legend className={styles.legend}>{t('campaign.coreRules')}</legend>
                {coreRules.map((rule) => (
                  <Switch
                    key={rule.id}
                    item={rule}
                    className={styles.rule}
                    onChange={(on) => setCampaignOptionalRule(campaign.id, rule.id, on)}
                  />
                ))}
              </fieldset>
            </div>
          )}
          {rows.length === 0 ? (
            <>
              <p className={styles.intro}>{t('campaign.noPacks')}</p>
              <div className={styles.linkRow}>
                <Link href={LIBRARY_HREF} className={styles.link}>
                  {t('library.browse')}
                </Link>
              </div>
            </>
          ) : (
            <PackRows rows={rows} campaignId={campaign.id} />
          )}
        </>
      )}
    </section>
  );
}

function PackRows({ rows, campaignId }: { rows: readonly CampaignPackRow[]; campaignId: string }) {
  const { t } = useTranslation();

  return (
    <ul className={styles.list}>
      {rows.map((row) => (
        <li key={row.id} className={styles.card}>
          <div className={styles.top}>
            <Switch item={row} className={styles.pack} onChange={(on) => setCampaignPack(campaignId, row.id, on)} />
            {row.homebrew && <span className={styles.tag}>{t('campaign.homebrewTag')}</span>}
          </div>
          {row.rules.length > 0 && (
            <fieldset className={styles.rules}>
              <legend className={styles.legend}>{t('campaign.optionalRules')}</legend>
              {row.rules.map((rule) => (
                <Switch
                  key={rule.id}
                  item={rule}
                  className={styles.rule}
                  onChange={(on) => setCampaignOptionalRule(campaignId, rule.id, on)}
                />
              ))}
            </fieldset>
          )}
        </li>
      ))}
    </ul>
  );
}

function Switch({
  item,
  className,
  onChange,
}: {
  item: PackSwitch;
  className: string | undefined;
  onChange: (on: boolean) => Promise<void>;
}) {
  const report = useReportError();
  const writes = useRef(0);
  const [wanted, setWanted] = useState<{ on: boolean; settled: boolean } | null>(null);
  // Shows the tapped value until every write is done and the live campaign row shows it.
  if (wanted !== null && wanted.settled && wanted.on === item.on) {
    setWanted(null);
  }

  return (
    <label className={className}>
      <input
        type="checkbox"
        role="switch"
        checked={wanted?.on ?? item.on}
        onChange={(event) => {
          const on = event.target.checked;
          writes.current += 1;
          setWanted({ on, settled: false });
          onChange(on).then(
            () => {
              writes.current -= 1;
              if (writes.current === 0) {
                setWanted((current) => (current === null ? null : { ...current, settled: true }));
              }
            },
            (error: unknown) => {
              writes.current -= 1;
              setWanted(null);
              report(error);
            },
          );
        }}
      />
      {item.name}
    </label>
  );
}
