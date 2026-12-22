import { useTranslation } from 'react-i18next';
import { slugLabel } from '@/characters/automationText';
import { choiceTitle, pickCountText, schoolsText } from '@/creation/creationText';
import { ChoiceChecks, FeatChoice } from '@/creation/DraftChoices';
import {
  choiceOptions,
  choicePickReplaced,
  choicePickToggled,
  grantsOf,
  knownSchools,
  spellChoiceOffers,
  spellHeldElsewhere,
  spellLevelOffers,
  spellSchoolOffers,
  type Rules,
} from '@/creation/draftBuild';
import { classListNarrow, isCantripChoice, PickGroup } from '@/creation/DraftSpellsSection';
import { BUILD_LIMITS, type Build } from '@/domain/character';
import { slugOf } from '@/domain/library';
import type { OpenChoice, Sheet } from '@/rules/derive';
import { alsoFrom } from '@/rules/deriveProficiencies';
import { bookFull, otherSchoolsLeft } from '@/rules/spellbook';

interface ChoiceStepProps {
  choice: OpenChoice;
  sheet: Sheet;
  build: Build;
  rules: Rules;
  campaignId: string;
  // A tick in a full one-pick choice replaces its pick: the sheet's Change.
  replacing?: boolean;
  onChange: (picks: string[]) => void;
}

// One choice to pick: checkboxes, or for spells and feats the library picker. The level-up and the sheet's open choices
// use it.
export function ChoiceStep({ choice, sheet, build, rules, campaignId, replacing = false, onChange }: ChoiceStepProps) {
  const { t } = useTranslation();
  const { spec } = choice;
  const also = alsoFrom(choice, grantsOf(build, rules.library));
  const toggle = (id: string, picked: boolean) => {
    onChange((replacing ? choicePickReplaced : choicePickToggled)(choice, also, id, picked));
  };

  if (spec.type === 'spell' && choice.classSpells !== null && !Array.isArray(spec.from)) {
    return (
      <ClassSpellsStep
        choice={choice}
        maxLevel={spec.from.maxLevel}
        sheet={sheet}
        build={build}
        rules={rules}
        campaignId={campaignId}
        onToggle={toggle}
      />
    );
  }
  if (spec.type === 'spell') {
    const nameOf = (slug: string) => rules.library.bySlug('spell', slug)?.entry.name ?? slugLabel(slug, t);
    return (
      <PickGroup
        campaignId={campaignId}
        title={choiceTitle(choice, t)}
        status={pickCountText(choice, t)}
        pickLabel={isCantripChoice(spec) ? t('creationRules.pickCantrip') : t('creationRules.pickSpell')}
        types={['spell']}
        picked={choice.picked}
        offers={(entry) => spellChoiceOffers(spec, entry, sheet, choice.classId)}
        nameOf={nameOf}
        onChange={toggle}
      />
    );
  }
  if (spec.type === 'feat') {
    return <FeatChoice choice={choice} rules={rules} campaignId={campaignId} onToggle={toggle} />;
  }
  return (
    <ChoiceChecks
      choice={choice}
      options={choiceOptions(choice, rules, sheet)}
      also={also}
      library={rules.library}
      onToggle={toggle}
    />
  );
}

type ClassSpellsStepProps = Omit<ChoiceStepProps, 'replacing' | 'onChange'> & { maxLevel: number; onToggle: (id: string, picked: boolean) => void };

// A class's cantrips or spells known, offered as the level-up's Spells step offers them: the levels the class can learn,
// starting on its list with All spells, its schools as a hint.
function ClassSpellsStep({ choice, maxLevel, sheet, build, rules, campaignId, onToggle }: ClassSpellsStepProps) {
  const { t } = useTranslation();
  const { library } = rules;
  const cantrips = choice.classSpells === 'cantrips';
  const line = sheet.spellcasting.find((candidate) => candidate.key === choice.classId);
  const buildClass = build.classes.find((held) => held.class.entryId === choice.classId);
  const known = buildClass?.spellsKnown ?? [];
  const levelOf = (slug: string) => library.bySlug('spell', slug)?.entry.level ?? null;
  const nameOf = (slug: string) => library.bySlug('spell', slug)?.entry.name ?? slugLabel(slug, t);
  const knownNow = [...known.filter((slug) => (levelOf(slug) === 0) !== cantrips), ...choice.picked];
  const schools = cantrips ? null : (line?.schools ?? null);
  const left = schools === null ? 0 : otherSchoolsLeft(schools, buildClass?.levels.length ?? 0, knownSchools(choice.picked, library));

  return (
    <PickGroup
      campaignId={campaignId}
      title={t(cantrips ? 'creationRules.cantrips' : 'creationRules.spellsKnown')}
      status={pickCountText(choice, t)}
      {...(schools === null ? {} : { note: schoolsText(schools, left, t) })}
      pickLabel={t(cantrips ? 'creationRules.pickCantrip' : 'creationRules.pickSpell')}
      types={['spell']}
      picked={choice.picked}
      offers={(entry) => spellLevelOffers(cantrips, maxLevel, entry)}
      held={(entry) => spellHeldElsewhere(sheet.spells, known, slugOf(entry))}
      narrow={classListNarrow(line?.list ?? { classes: [], spells: [] }, t, (entry) => spellSchoolOffers(schools, left, entry))}
      nameOf={nameOf}
      onChange={onToggle}
      {...(bookFull(knownNow) ? { noOptions: t('sheet.entryLimit', { max: BUILD_LIMITS.spellsKnownMax }) } : {})}
    />
  );
}
