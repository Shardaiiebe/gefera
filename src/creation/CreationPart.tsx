import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AbilitiesSection } from '@/characters/AbilitiesSection';
import { ClassesSection } from '@/characters/ClassesSection';
import { ProficienciesEditor } from '@/characters/ProficienciesEditor';
import { Section } from '@/characters/Section';
import { SkillsSection } from '@/characters/SkillsSection';
import { PageHeader } from '@/components/PageHeader';
import { parseMethodScoreField, parseOptionalNumberField } from '@/domain/characterInput';
import type { Draft, DraftChange, DraftPart, PartState } from '@/domain/draft';
import { creationHref } from '@/navigation/hrefs';
import { formatBonus } from '@/rules/format';
import { proficiencyBonusIfKnown } from '@/rules/level';
import { partStatusText } from './creationText';
import { DraftAbilityMethodSection } from './DraftAbilityMethodSection';
import { DraftBackgroundSection } from './DraftBackgroundSection';
import { DraftBasicsSection } from './DraftBasicsSection';
import { DraftBuildAbilitiesSection } from './DraftBuildAbilitiesSection';
import { DraftBuildCombatSection } from './DraftBuildCombatSection';
import { DraftBuildProficienciesSection } from './DraftBuildProficienciesSection';
import { DraftClassSection } from './DraftClassSection';
import { DraftCombatSection } from './DraftCombatSection';
import { DraftEquipSection } from './DraftEquipSection';
import { DraftRaceSection } from './DraftRaceSection';
import { DraftSavesSection } from './DraftSavesSection';
import { DraftSpellsSection } from './DraftSpellsSection';
import type { BuildPartProps, SaveDraftChange } from './draftTypes';
import { switchMethod, type MethodMemory } from './methodMemory';
import styles from './Creation.module.scss';

interface CreationPartProps {
  part: DraftPart;
  draft: Draft;
  state: PartState;
  saved: boolean;
  save: SaveDraftChange;
  buildProps: Omit<BuildPartProps, 'save'> | null;
}

export function CreationPart({ part, draft, state, saved, save, buildProps }: CreationPartProps) {
  const { t } = useTranslation();

  return (
    <main className={styles.main}>
      <PageHeader
        up={{ href: creationHref(draft.id), label: t('creation.backToParts') }}
        title={t(`creation.parts.${part}`)}
        subtitle={t('creation.title')}
      />
      <div className={styles.status}>
        <p>{partStatusText(state, t)}</p>
        {saved && <span className={styles.tag}>{t('creation.saved')}</span>}
      </div>
      {buildProps === null ? (
        <PartFields part={part} draft={draft} save={save} />
      ) : (
        <BuildPartFields part={part} {...buildProps} save={save} />
      )}
    </main>
  );
}

function BuildPartFields({ part, ...props }: BuildPartProps & { part: DraftPart }) {
  switch (part) {
    case 'basics':
      return <DraftRaceSection {...props} />;
    case 'class':
      return <DraftClassSection {...props} />;
    case 'background':
      return <DraftBackgroundSection {...props} />;
    case 'abilities':
      return (
        <AbilitiesPart draft={props.draft} save={props.save}>
          {(save) => <DraftBuildAbilitiesSection {...props} save={save} />}
        </AbilitiesPart>
      );
    case 'proficiencies':
      return <DraftBuildProficienciesSection {...props} />;
    case 'spells':
      return <DraftSpellsSection {...props} />;
    case 'combat':
      return <DraftBuildCombatSection {...props} />;
    case 'equip':
      return <DraftEquipSection {...props} />;
    case 'classes':
    case 'saves':
      return null;
  }
}

function PartFields({ part, draft, save }: { part: DraftPart; draft: Draft; save: SaveDraftChange }) {
  const { t } = useTranslation();
  const bonus = proficiencyBonusIfKnown(draft.classes);

  switch (part) {
    case 'basics':
      return <DraftBasicsSection draft={draft} save={save} />;
    case 'classes':
      return (
        <ClassesSection
          character={draft}
          proficiency={bonus === null ? t('sheet.notSet') : formatBonus(bonus)}
          editing
          parseNumber={parseOptionalNumberField}
          blankLevel={null}
          save={save}
        />
      );
    case 'abilities':
      return (
        <AbilitiesPart draft={draft} save={save}>
          {(saveAbilities) => (
            <AbilitiesSection
              character={draft}
              proficiencyBonus={bonus}
              editing
              parseScore={(text, ability) => parseMethodScoreField(text, draft, draft.abilityScores, ability)}
              saveChecks={false}
              save={saveAbilities}
            />
          )}
        </AbilitiesPart>
      );
    case 'saves':
      return (
        <>
          <DraftSavesSection draft={draft} proficiencyBonus={bonus} save={save} />
          <SkillsSection character={draft} proficiencyBonus={bonus} editing save={save} />
        </>
      );
    case 'combat':
      return <DraftCombatSection draft={draft} save={save} />;
    case 'proficiencies':
      return (
        <Section title={t('sheet.proficiencies')}>
          <ProficienciesEditor
            campaignId={draft.campaignId}
            proficiencies={draft.proficiencies}
            abilityScores={draft.abilityScores}
            proficiencyBonus={bonus}
            save={save}
          />
        </Section>
      );
    case 'class':
    case 'background':
    case 'spells':
    case 'equip':
      return null;
  }
}

interface AbilitiesPartProps {
  draft: Draft;
  save: SaveDraftChange;
  children: (save: SaveDraftChange) => ReactNode;
}

// The scores a method switch emptied live only while this part is open.
function AbilitiesPart({ draft, save, children }: AbilitiesPartProps) {
  const [memory, setMemory] = useState<MethodMemory | null>(null);

  function saveAbilities(change: DraftChange) {
    if (change.field === 'abilityMethod') {
      const next = switchMethod(draft, change.value, memory);
      setMemory(next.memory);
      save({ ...change, scores: next.scores });
      return;
    }
    if (change.field === 'abilityScore') {
      setMemory(null);
    }
    save(change);
  }

  return (
    <>
      <DraftAbilityMethodSection draft={draft} save={saveAbilities} />
      {children(saveAbilities)}
    </>
  );
}
