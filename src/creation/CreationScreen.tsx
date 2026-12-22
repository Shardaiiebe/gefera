'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NotFoundView } from '@/components/NotFoundView';
import { ScreenStatus } from '@/components/ScreenStatus';
import type { Campaign } from '@/domain/campaign';
import {
  applyDraftChange,
  draftProgress,
  emptyDraftBuild,
  type Draft,
  type DraftBuild,
  type DraftChange,
  type DraftPart,
  type FinishResult,
} from '@/domain/draft';
import type { Library } from '@/domain/library';
import { useReportError } from '@/errors/useReportError';
import { useLeaveDeletedPage } from '@/hooks/useLeaveDeletedPage';
import type { Sheet } from '@/rules/derive';
import { useLiveValue } from '@/hooks/useLiveValue';
import { campaignHref, characterHref, creationPartFrom } from '@/navigation/hrefs';
import {
  changeDraft,
  deleteDraft,
  finishCharacter,
  watchDraft,
  type DraftWithCampaign,
} from '@/platform/storage/drafts';
import { CreationChecklist } from './CreationChecklist';
import { CreationPart } from './CreationPart';
import { draftSheet, previewOf, prunedBuild, type Rules } from './draftBuild';
import type { SaveDraftChange } from './draftTypes';
import { useDraftRules } from './useDraftRules';

export function CreationScreen() {
  const { t } = useTranslation();
  const params = useSearchParams();
  const id = params.get('id') ?? '';
  if (id === '') {
    return <NotFoundView message={t('character.missing')} homeLabel={t('actions.home')} />;
  }
  return <CreationContent key={id} id={id} part={creationPartFrom(params.get('part'))} />;
}

function CreationContent({ id, part }: { id: string; part: DraftPart | null }) {
  const { t } = useTranslation();
  const router = useRouter();
  const [source] = useState(() => watchDraft(id));
  const live = useLiveValue(source);
  const [leaving, setLeaving] = useState<DraftWithCampaign | null>(null);
  const leave = useLeaveDeletedPage();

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

  async function finish(snapshot: DraftWithCampaign, library: Library | null): Promise<FinishResult> {
    setLeaving(snapshot);
    let result: FinishResult;
    try {
      result = await finishCharacter(snapshot.draft.id, library);
    } catch (error) {
      setLeaving(null);
      throw error;
    }
    if (result.ok) {
      router.replace(characterHref(result.character.id, result.levelUpTo));
    } else {
      setLeaving(null);
    }
    return result;
  }

  async function remove(snapshot: DraftWithCampaign) {
    setLeaving(snapshot);
    try {
      await deleteDraft(snapshot.draft.id);
    } catch (error) {
      setLeaving(null);
      throw error;
    }
    leave(campaignHref(snapshot.campaign.id));
  }

  return <CreationEditor initial={shown.draft} campaign={shown.campaign} part={part} onFinish={finish} onDelete={remove} />;
}

interface CreationEditorProps {
  initial: Draft;
  campaign: Campaign;
  part: DraftPart | null;
  onFinish: (snapshot: DraftWithCampaign, library: Library | null) => Promise<FinishResult>;
  onDelete: (snapshot: DraftWithCampaign) => Promise<void>;
}

// Like the sheet, this page is the draft's only writer while open, so it keeps the draft itself.
function CreationEditor({ initial, campaign, part, onFinish, onDelete }: CreationEditorProps) {
  const report = useReportError();
  const [draft, setDraft] = useState(initial);
  const [writeFailed, setWriteFailed] = useState(false);
  const failureReported = useRef(false);

  function save(change: DraftChange) {
    setDraft((current) => applyDraftChange(current, change));
    changeDraft(draft.id, change).then(
      () => {
        failureReported.current = false;
      },
      (error: unknown) => {
        setWriteFailed(true);
        if (!failureReported.current) {
          failureReported.current = true;
          report(error);
        }
      },
    );
  }

  const page: DraftPageProps = { draft, campaign, part, saved: !writeFailed, save, onFinish, onDelete };
  return draft.build === null ? <DraftPage {...page} rules={{ status: 'manual' }} /> : <RulesDraftPage {...page} build={draft.build} />;
}

interface DraftPageProps {
  draft: Draft;
  campaign: Campaign;
  part: DraftPart | null;
  saved: boolean;
  save: SaveDraftChange;
  onFinish: CreationEditorProps['onFinish'];
  onDelete: CreationEditorProps['onDelete'];
}

type DraftRules = { status: 'manual' } | { status: 'failed' } | { status: 'ready'; rules: Rules; build: DraftBuild; sheet: Sheet };

// Only a draft filled in from the rules loads the library.
function RulesDraftPage({ build, ...page }: DraftPageProps & { build: DraftBuild }) {
  const { t } = useTranslation();
  const loaded = useDraftRules(page.draft.campaignId);
  const rules = loaded.status === 'ready' ? loaded.value : null;
  const { draft } = page;
  const sheet = useMemo(() => (rules === null ? null : draftSheet(draft, build, rules.library)), [draft, build, rules]);

  if (loaded.status === 'loading') {
    return <ScreenStatus text={t('library.loading')} busy />;
  }
  return <DraftPage {...page} rules={rules === null || sheet === null ? { status: 'failed' } : { status: 'ready', rules, build, sheet }} />;
}

function DraftPage({ draft, campaign, part, saved, save, onFinish, onDelete, rules }: DraftPageProps & { rules: DraftRules }) {
  const progress = draftProgress(draft, rules.status === 'ready' ? previewOf(rules.sheet, rules.build, rules.rules.library) : undefined);
  const state = part === null ? undefined : progress.parts[part];

  // Finish and delete live on the checklist, where no field is open that could save after the draft is gone. Without
  // the library, the checklist still lets the draft be switched to manual or deleted.
  if (part === null || state === undefined || rules.status === 'failed') {
    return (
      <CreationChecklist
        draft={draft}
        campaign={campaign}
        progress={progress}
        saved={saved}
        rulesFailed={rules.status === 'failed'}
        onAutomate={(on) => {
          save({ field: 'build', value: on ? emptyDraftBuild() : null });
        }}
        onFinish={() => onFinish({ draft, campaign }, rules.status === 'ready' ? rules.rules.library : null)}
        onDelete={() => onDelete({ draft, campaign })}
      />
    );
  }
  return (
    <CreationPart
      part={part}
      draft={draft}
      state={state}
      saved={saved}
      save={save}
      buildProps={
        rules.status === 'ready'
          ? {
              draft,
              build: rules.build,
              sheet: rules.sheet,
              rules: rules.rules,
              saveBuild: (next: DraftBuild) => {
                save({ field: 'build', value: prunedBuild(next, rules.rules.library) });
              },
            }
          : null
      }
    />
  );
}
