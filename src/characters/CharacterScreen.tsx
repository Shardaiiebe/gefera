'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NotFoundView } from '@/components/NotFoundView';
import { ScreenStatus } from '@/components/ScreenStatus';
import { useReportError } from '@/errors/useReportError';
import { useLeaveDeletedPage } from '@/hooks/useLeaveDeletedPage';
import { useLiveValue } from '@/hooks/useLiveValue';
import { campaignHref, levelUpToFrom } from '@/navigation/hrefs';
import { rememberLastCharacter } from '@/platform/device/lastCharacter';
import { deleteCharacter, watchCharacter, type CharacterWithCampaign } from '@/platform/storage/characters';
import { CharacterSheet } from './CharacterSheet';

let rememberFailureReported = false;

export function CharacterScreen() {
  const { t } = useTranslation();
  const params = useSearchParams();
  const id = params.get('id') ?? '';
  if (id === '') {
    return <NotFoundView message={t('character.none')} homeLabel={t('character.toCampaigns')} />;
  }
  return <CharacterContent key={id} id={id} levelUpTo={levelUpToFrom(params.get('levelUpTo'))} />;
}

function CharacterContent({ id, levelUpTo }: { id: string; levelUpTo: number | null }) {
  const { t } = useTranslation();
  const report = useReportError();
  const [source] = useState(() => watchCharacter(id));
  const live = useLiveValue(source);
  const [leaving, setLeaving] = useState<CharacterWithCampaign | null>(null);
  const leave = useLeaveDeletedPage();
  const found = live.status === 'ready' && live.value !== undefined;

  useEffect(() => {
    if (!found) {
      return;
    }
    try {
      rememberLastCharacter(id);
    } catch (error) {
      if (!rememberFailureReported) {
        rememberFailureReported = true;
        report(error);
      }
    }
  }, [id, found, report]);

  const shown = leaving ?? (live.status === 'ready' ? live.value : undefined);
  if (shown === undefined) {
    return live.status === 'loading' ? (
      <ScreenStatus text={t('character.loading')} busy />
    ) : live.status === 'failed' ? (
      <ScreenStatus text={t('character.loadFailed')} busy={false} />
    ) : (
      <NotFoundView message={t('character.missing')} homeLabel={t('actions.home')} />
    );
  }

  async function remove(snapshot: CharacterWithCampaign) {
    setLeaving(snapshot);
    try {
      await deleteCharacter(snapshot.character.id);
    } catch (error) {
      setLeaving(null);
      throw error;
    }
    leave(campaignHref(snapshot.campaign.id));
  }

  return <CharacterSheet initial={shown.character} campaign={shown.campaign} levelUpTo={levelUpTo} onDelete={remove} />;
}
