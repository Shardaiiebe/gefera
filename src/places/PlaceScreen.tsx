'use client';

import { useSearchParams } from 'next/navigation';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmButton } from '@/components/ConfirmButton';
import { TrashIcon } from '@/components/icons/icons';
import { NotFoundView } from '@/components/NotFoundView';
import { PageHeader } from '@/components/PageHeader';
import { ScreenStatus } from '@/components/ScreenStatus';
import { useReportError } from '@/errors/useReportError';
import { CoinsSection } from '@/gear/CoinsSection';
import type { GearOwner } from '@/gear/gearView';
import { ItemsSection } from '@/gear/ItemsSection';
import { NO_MOVE_TARGETS } from '@/gear/moveDestinations';
import { useLeaveDeletedPage } from '@/hooks/useLeaveDeletedPage';
import { useLiveValue } from '@/hooks/useLiveValue';
import { campaignHref } from '@/navigation/hrefs';
import { SubjectNotes } from '@/notes/SubjectNotes';
import { watchMoveTargets } from '@/platform/storage/items';
import { deletePlace, setPlaceCoins, watchPlace, type PlaceWithItems } from '@/platform/storage/places';
import { placeDeleteMessage } from './placeText';
import { RenamePlaceButton } from './RenamePlaceButton';
import styles from './PlaceScreen.module.scss';

export function PlaceScreen() {
  const id = useSearchParams().get('id') ?? '';
  return <PlaceContent key={id} id={id} />;
}

function PlaceContent({ id }: { id: string }) {
  const { t } = useTranslation();
  const [source] = useState(() => watchPlace(id));
  const live = useLiveValue(source);
  const [leaving, setLeaving] = useState<PlaceWithItems | null>(null);
  const leave = useLeaveDeletedPage();

  const shown = leaving ?? (live.status === 'ready' ? live.value : undefined);
  if (shown === undefined) {
    return live.status === 'loading' ? (
      <ScreenStatus text={t('places.place.loading')} busy />
    ) : live.status === 'failed' ? (
      <ScreenStatus text={t('places.place.loadFailed')} busy={false} />
    ) : (
      <NotFoundView message={t('places.place.missing')} homeLabel={t('actions.home')} />
    );
  }

  async function remove(snapshot: PlaceWithItems) {
    setLeaving(snapshot);
    try {
      await deletePlace(snapshot.place.id);
    } catch (error) {
      setLeaving(null);
      throw error;
    }
    leave(campaignHref(snapshot.campaign.id));
  }

  return <PlaceView shown={shown} onDelete={() => remove(shown)} />;
}

interface PlaceViewProps {
  shown: PlaceWithItems;
  onDelete: () => Promise<void>;
}

function PlaceView({ shown, onDelete }: PlaceViewProps) {
  const { t } = useTranslation();
  const report = useReportError();
  const writeFailed = useRef(false);
  const { place, campaign, items } = shown;
  const [targetsSource] = useState(() => watchMoveTargets(campaign.id));
  const targets = useLiveValue(targetsSource);
  const moveTargets = targets.status === 'ready' ? targets.value : NO_MOVE_TARGETS;
  const owner: GearOwner = { kind: 'place', id: place.id, name: place.name };

  return (
    <main className={styles.main}>
      <PageHeader
        up={{ href: campaignHref(campaign.id), label: t('places.backTo', { name: campaign.name }) }}
        title={place.name}
        actions={
          <>
            <RenamePlaceButton className={styles.action} place={place} />
            <ConfirmButton
              className={styles.action}
              label={t('places.deleteLabel', { name: place.name })}
              title={t('places.deleteTitle', { name: place.name })}
              message={placeDeleteMessage(place.name, t)}
              actions={[{ label: t('actions.delete'), kind: 'danger', run: onDelete, staysDisabled: true }]}
            >
              <TrashIcon />
            </ConfirmButton>
          </>
        }
      />
      <div className={styles.content}>
        <CoinsSection
          owner={owner}
          coins={place.coins}
          targets={moveTargets}
          playValues
          onChange={(coin, value) => {
            setPlaceCoins(place.id, coin, value).then(
              () => {
                writeFailed.current = false;
              },
              (error: unknown) => {
                if (!writeFailed.current) {
                  writeFailed.current = true;
                  report(error);
                }
              },
            );
          }}
        />
        <ItemsSection owner={owner} campaignId={campaign.id} items={items} targets={moveTargets} playValues />
      </div>
      <SubjectNotes campaignId={campaign.id} about={{ kind: 'place', id: place.id }} name={place.name} editable />
    </main>
  );
}
