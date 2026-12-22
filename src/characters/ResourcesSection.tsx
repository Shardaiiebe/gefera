import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Character } from '@/domain/character';
import { newId } from '@/domain/id';
import { PLAY_LIMITS, playStateOf, type Resource } from '@/domain/play';
import { canAddResource, savedResources, withoutResource } from '@/domain/resourceInput';
import { useBackToClose } from '@/hooks/useBackToClose';
import { shownRows } from '@/rules/lapsedRows';
import { recoverByHand, resourceLeft, spendResource } from '@/rules/resources';
import { PlayButton } from './PlayButton';
import { recoverySummary } from './playText';
import { ResourceDialog } from './ResourceDialog';
import { ResourceRow, UnlimitedRow, type SourcedResource } from './ResourceRow';
import { Section } from './Section';
import type { SaveChange } from './sheetTypes';
import styles from './ResourcesSection.module.scss';

export interface ResourceRules {
  sourced: (resource: Resource) => SourcedResource | null;
  unlimited: { id: string; name: string; from: string }[];
  // Rows of picks whose requirement fails: kept, not shown.
  lapsed: ReadonlySet<string>;
  // Resources spent by a line used after a short rest.
  afterShortRest: ReadonlySet<string>;
  // What an initiative roll gives back of a resource with none left.
  initiativeBack: ReadonlyMap<string, number | 'all'>;
}

interface ResourcesSectionProps {
  character: Character;
  editing: boolean;
  playValues: boolean;
  rules: ResourceRules | null;
  save: SaveChange;
}

export function ResourcesSection({ character, editing, playValues, rules, save }: ResourcesSectionProps) {
  const { t } = useTranslation();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const focusAfter = useRef<'heading' | 'add' | null>(null);
  const limitId = useId();
  const [applied, setApplied] = useState('');
  const addDialog = useBackToClose(() => {
    focusAfter.current = 'add';
  });
  const { resources } = character;
  const canAdd = canAddResource(resources);
  const unlimited = rules?.unlimited ?? [];
  const shown = rules === null ? resources : shownRows(resources, rules.lapsed);

  useEffect(() => {
    if (focusAfter.current === 'heading') {
      headingRef.current?.focus();
    } else if (focusAfter.current === 'add') {
      addRef.current?.focus();
    }
    focusAfter.current = null;
  });

  function play(next: Character, used: Resource) {
    save({ field: 'play', value: playStateOf(next) }, { kind: 'resource', name: used.name });
    const changed = next.resources.find((resource) => resource.id === used.id);
    if (changed !== undefined) {
      setApplied(t('resources.applied', { name: changed.name, left: resourceLeft(changed), max: changed.max }));
    }
  }

  function saveResources(value: Resource[]) {
    save({ field: 'resources', value });
  }

  async function closeAdd() {
    focusAfter.current = 'add';
    await addDialog.close();
  }

  return (
    <Section title={t('resources.title')} headingRef={headingRef}>
      <div className={styles.card}>
        {shown.length === 0 && unlimited.length === 0 ? (
          <p className={styles.none}>{t('resources.none')}</p>
        ) : (
          <ul className={styles.list}>
            {shown.map((resource) => (
              <ResourceRow
                key={resource.id}
                resource={resource}
                playValues={playValues}
                editing={editing}
                summary={recoverySummary(resource, t)}
                sourced={rules?.sourced(resource) ?? null}
                afterShortRest={rules?.afterShortRest.has(resource.id) ?? false}
                initiativeBack={rules?.initiativeBack.get(resource.id) ?? null}
                onUse={(amount) => {
                  const result = spendResource(character, resource.id, amount);
                  if (!result.ok) {
                    return result.reason;
                  }
                  play(result.character, resource);
                  return null;
                }}
                onRegain={(amount) => {
                  const result = recoverByHand(character, resource.id, amount);
                  if (result.ok) {
                    play(result.character, resource);
                  }
                }}
                onSave={(fields) => {
                  saveResources(savedResources(resources, resource.id, fields));
                }}
                onDelete={() => {
                  focusAfter.current = 'heading';
                  saveResources(withoutResource(resources, resource.id));
                }}
              />
            ))}
            {unlimited.map((row) => (
              <UnlimitedRow key={row.id} name={row.name} from={row.from} />
            ))}
          </ul>
        )}
        <p role="status" className={styles.status}>
          {applied}
        </p>
      </div>
      {editing && (
        <div className={styles.add}>
          <PlayButton
            className={styles.addButton}
            off={!canAdd}
            buttonRef={addRef}
            {...(canAdd ? {} : { describedBy: limitId })}
            onPress={() => {
              addDialog.open();
            }}
          >
            {t('resources.add')}
          </PlayButton>
          {!canAdd && (
            <p id={limitId} className={styles.limit}>
              {t('sheet.entryLimit', { max: PLAY_LIMITS.resourcesMax })}
            </p>
          )}
        </div>
      )}
      {addDialog.isOpen && (
        <ResourceDialog
          resource={null}
          title={t('resources.add')}
          submitLabel={t('actions.add')}
          onCancel={() => {
            void closeAdd();
          }}
          onSave={(fields) => {
            saveResources(savedResources(resources, newId(), fields));
            void closeAdd();
          }}
        />
      )}
    </Section>
  );
}

