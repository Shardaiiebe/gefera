import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Section } from '@/characters/Section';
import type { SaveChange } from '@/characters/sheetTypes';
import { Stat } from '@/characters/Stat';
import { ValidatedField } from '@/characters/ValidatedField';
import { CHARACTER_LIMITS, type Character } from '@/domain/character';
import { parseNumberField } from '@/domain/characterInput';
import type { Coins } from '@/domain/coins';
import { attunedCount, carriedWeight, type Item } from '@/domain/inventory';
import { useLiveValue } from '@/hooks/useLiveValue';
import { watchGear, watchMoveTargets } from '@/platform/storage/items';
import { carryingCapacity } from '@/rules/carrying';
import { formatHundredths } from '@/rules/format';
import { CoinsSection } from './CoinsSection';
import type { GearOwner } from './gearView';
import { ItemsSection } from './ItemsSection';
import { NO_MOVE_TARGETS } from './moveDestinations';
import styles from './GearTab.module.scss';

interface GearTabProps {
  character: Character;
  editing: boolean;
  playValues: boolean;
  save: SaveChange;
}

export function GearTab({ character, editing, playValues, save }: GearTabProps) {
  const { t } = useTranslation();
  const [gearSource] = useState(() => watchGear(character.id));
  const [targetsSource] = useState(() => watchMoveTargets(character.campaignId));
  const gear = useLiveValue(gearSource);
  const targets = useLiveValue(targetsSource);
  const owner: GearOwner = {
    kind: 'character',
    id: character.id,
    name: character.name,
    attunementLimit: character.attunementLimit,
  };
  const moveTargets = targets.status === 'ready' ? targets.value : NO_MOVE_TARGETS;
  // Coins can change from elsewhere (Move coins), so they come from the live record once it is there.
  const coins = gear.status === 'ready' ? (gear.value?.character.coins ?? character.coins) : character.coins;

  return (
    <div className={styles.gear}>
      <div className={styles.summary}>
        <CoinsSection
          owner={owner}
          coins={coins}
          targets={moveTargets}
          playValues={playValues}
          onChange={(coin, value) => {
            save({ field: 'coins', coin, value });
          }}
        />
        {gear.status === 'ready' && (
          <CarryingSection
            character={character}
            coins={coins}
            items={gear.value?.items ?? []}
            editing={editing}
            save={save}
          />
        )}
      </div>
      {gear.status === 'ready' ? (
        <ItemsSection
          owner={owner}
          campaignId={character.campaignId}
          items={gear.value?.items ?? []}
          targets={moveTargets}
          playValues={playValues}
        />
      ) : (
        <p className={styles.status} aria-busy={gear.status === 'loading'}>
          {t(gear.status === 'loading' ? 'gear.loading' : 'gear.loadFailed')}
        </p>
      )}
    </div>
  );
}

function CarryingSection({
  character,
  coins,
  items,
  editing,
  save,
}: {
  character: Character;
  coins: Readonly<Coins>;
  items: readonly Item[];
  editing: boolean;
  save: SaveChange;
}) {
  const { t } = useTranslation();
  const weight = formatHundredths(carriedWeight(character.id, items, coins));
  const capacity = carryingCapacity(character.abilityScores.str);

  return (
    <Section title={t('gear.carrying')}>
      <div className={styles.card}>
        <Stat label={t('gear.carriedWeight')} value={t('gear.carriedOf', { weight, capacity })} />
        <Stat
          label={t('gear.attunedItems')}
          value={t('gear.attunedOf', { count: attunedCount(character.id, items), limit: character.attunementLimit })}
        />
        {editing && (
          <ValidatedField
            numeric
            label={t('gear.attunementLimit')}
            savedText={String(character.attunementLimit)}
            parse={(text) => parseNumberField(text, CHARACTER_LIMITS.attunementLimit)}
            onValid={(value) => {
              save({ field: 'attunementLimit', value });
            }}
          />
        )}
      </div>
    </Section>
  );
}
