import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DeleteButton } from '@/components/DeleteButton';
import { NameErrorMessage } from '@/components/NameErrorMessage';
import type { Campaign } from '@/domain/campaign';
import { NAME_MAX_LENGTH, parseName, type NameError } from '@/domain/name';
import { useReportError } from '@/errors/useReportError';
import { campaignHref } from '@/navigation/hrefs';
import { deleteCampaign, renameCampaign } from '@/platform/storage/campaigns';
import styles from './CampaignRow.module.scss';

export function CampaignRow({ campaign, onDeleted }: { campaign: Campaign; onDeleted: () => void }) {
  const { t } = useTranslation();
  const report = useReportError();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<NameError | null>(null);
  const [pending, setPending] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const renameRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);
  const errorId = useId();

  // The Rename button only exists again after the field is gone.
  useEffect(() => {
    if (!returnFocus.current) {
      return;
    }
    returnFocus.current = false;
    renameRef.current?.focus();
  });

  function startRename() {
    setDraft(campaign.name);
    setError(null);
    setEditing(true);
  }

  function stopRename() {
    setEditing(false);
    returnFocus.current = true;
  }

  async function save() {
    const parsed = parseName(draft);
    if (!parsed.ok) {
      setError(parsed.reason);
      inputRef.current?.focus();
      return;
    }
    setPending(true);
    try {
      await renameCampaign(campaign.id, parsed.name);
    } catch (storageError) {
      report(storageError);
      inputRef.current?.focus();
      return;
    } finally {
      setPending(false);
    }
    stopRename();
  }

  async function remove() {
    setPending(true);
    try {
      await deleteCampaign(campaign.id);
    } finally {
      setPending(false);
    }
    onDeleted();
  }

  return (
    <li className={editing ? styles.renaming : styles.row}>
      {editing ? (
        <form
          className={styles.renameForm}
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <input
            ref={inputRef}
            type="text"
            className={styles.input}
            aria-label={t('campaigns.nameLabel')}
            value={draft}
            maxLength={NAME_MAX_LENGTH}
            autoComplete="off"
            autoFocus
            aria-invalid={error !== null}
            aria-describedby={error === null ? undefined : errorId}
            onChange={(event) => {
              setDraft(event.target.value);
              setError(null);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && !pending) {
                stopRename();
              }
            }}
          />
          <NameErrorMessage id={errorId} reason={error} />
          <div className={styles.actions}>
            <button type="button" className={styles.secondary} disabled={pending} onClick={stopRename}>
              {t('actions.cancel')}
            </button>
            <button type="submit" className={styles.primary} disabled={pending}>
              {t('actions.save')}
            </button>
          </div>
        </form>
      ) : (
        <>
          <span className={styles.name}>
            <Link href={campaignHref(campaign.id)} className={styles.link}>
              {campaign.name}
            </Link>
          </span>
          <div className={styles.actions}>
            <button ref={renameRef} type="button" className={styles.secondary} disabled={pending} onClick={startRename}>
              {t('actions.rename')}
            </button>
            <DeleteButton
              title={t('campaigns.deleteTitle', { name: campaign.name })}
              message={t('campaigns.deleteMessage')}
              disabled={pending}
              onDelete={remove}
            />
          </div>
        </>
      )}
    </li>
  );
}
