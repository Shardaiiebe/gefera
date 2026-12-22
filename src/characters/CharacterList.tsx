import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CollapsedGroup } from '@/components/CollapsedGroup';
import { ListSection } from '@/components/ListSection';
import type { Character } from '@/domain/character';
import type { Companion } from '@/domain/companion';
import type { Draft } from '@/domain/draft';
import { useReportError } from '@/errors/useReportError';
import { creationHref } from '@/navigation/hrefs';
import { createDraft } from '@/platform/storage/drafts';
import { ImportCharacterButton } from '@/share/ImportCharacterButton';
import { splitArchived } from './characterGroups';
import { CharacterRow } from './CharacterRow';
import { DraftRow } from './DraftRow';
import styles from './CharacterList.module.scss';

interface CharacterListProps {
  campaignId: string;
  characters: readonly Character[];
  drafts: readonly Draft[];
  companions: readonly Companion[];
}

export function CharacterList({ campaignId, characters, drafts, companions }: CharacterListProps) {
  const { t } = useTranslation();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { active, archived } = splitArchived(characters);
  const owners = new Set(companions.map((companion) => companion.characterId));

  function focusHeading() {
    headingRef.current?.focus();
  }

  return (
    <ListSection
      heading={t('characters.heading')}
      headingRef={headingRef}
      create={
        <ImportCharacterButton campaignId={campaignId}>
          <NewCharacterButton campaignId={campaignId} />
        </ImportCharacterButton>
      }
      busy={false}
      status={
        active.length > 0 || drafts.length > 0
          ? null
          : t(archived.length > 0 ? 'characters.allArchived' : 'characters.empty')
      }
      footer={
        archived.length > 0 && (
          <CollapsedGroup label={t('characters.archivedGroup', { amount: archived.length })}>
            {archived.map((character) => (
              <CharacterRow key={character.id} character={character} hasCompanions={owners.has(character.id)} onRemoved={focusHeading} />
            ))}
          </CollapsedGroup>
        )
      }
    >
      {active.map((character) => (
        <CharacterRow key={character.id} character={character} hasCompanions={owners.has(character.id)} onRemoved={focusHeading} />
      ))}
      {drafts.map((draft) => (
        <DraftRow key={draft.id} draft={draft} />
      ))}
    </ListSection>
  );
}

function NewCharacterButton({ campaignId }: { campaignId: string }) {
  const { t } = useTranslation();
  const report = useReportError();
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function create() {
    setPending(true);
    let id: string;
    try {
      id = (await createDraft(campaignId)).id;
    } catch (error) {
      report(error);
      setPending(false);
      return;
    }
    router.push(creationHref(id));
  }

  return (
    <button
      type="button"
      className={styles.create}
      aria-disabled={pending ? true : undefined}
      onClick={() => {
        if (!pending) {
          void create();
        }
      }}
    >
      {t('characters.newLabel')}
    </button>
  );
}
