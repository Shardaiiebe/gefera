import { useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { invalidPickText, pickName, slugLabel } from '@/characters/automationText';
import { WithAction } from '@/components/WithAction';
import { optionLabelText, schoolsText } from '@/creation/creationText';
import {
  choiceOptions,
  knownSchools,
  pickToggled,
  spellChoiceOffers,
  spellLevelOffers,
  spellSchoolOffers,
  type Rules,
} from '@/creation/draftBuild';
import { classListNarrow, PickGroup } from '@/creation/DraftSpellsSection';
import { PickButton } from '@/creation/PickButton';
import { FillRoll } from '@/dice/FillRoll';
import { performRoll } from '@/dice/roller';
import { BUILD_LIMITS } from '@/domain/character';
import { slugOf } from '@/domain/library';
import { libraryRefOf, type LibraryEntry, type LibraryRef } from '@/domain/pack';
import { SelectField, type Choice } from '@/library/SelectField';
import { ABILITIES, type Ability } from '@/rules/abilities';
import type { AutomatedCharacter, OpenChoice } from '@/rules/derive';
import { levelHitPointsPlan } from '@/rules/otherRolls';
import { bookFull, otherSchoolsLeft } from '@/rules/spellbook';
import type { SpellList } from '@/rules/spellList';
import type { PickSwap } from '@/rules/swaps';
import {
  featOptions,
  groupTarget,
  improvementFits,
  newClassOptions,
  spellFresh,
  spellHeld,
  targetId,
  withDraftPick,
  withDraftSwap,
  withGroupTarget,
  withLevelClass,
  type ImprovementDraft,
  type LevelUpDraft,
  type LevelUpPlan,
  type LevelUpStep,
  type StepRefusal,
  type SwapGroupStep,
} from './levelUpPlan';
import { averageText, countText, prerequisitesText, refusalText, stepPickCount, swapTargetText } from './levelUpText';
import { ChoiceStep } from './ChoiceStep';
import styles from './LevelUp.module.scss';

export interface StepProps {
  plan: LevelUpPlan;
  draft: LevelUpDraft;
  setDraft: (draft: LevelUpDraft) => void;
  character: AutomatedCharacter;
  rules: Rules;
  campaignId: string;
  featsOn: boolean;
  refusal: StepRefusal | null;
}

export function LevelUpStepView({ step, ...props }: StepProps & { step: LevelUpStep }) {
  switch (step.kind) {
    case 'class':
      return <ClassStep {...props} />;
    case 'hitPoints':
      return <HitPointsStep step={step} {...props} />;
    case 'subclass':
      return <SubclassStep step={step} {...props} />;
    case 'choice':
      return (
        <ChoiceStep
          choice={step.choice}
          sheet={props.plan.after}
          build={props.plan.build}
          rules={props.rules}
          campaignId={props.campaignId}
          onChange={(picks) => {
            props.setDraft(withDraftPick(props.draft, step.choice.key, picks));
          }}
        />
      );
    case 'swap':
      return <SwapStep step={step} {...props} />;
    case 'swapGroup':
      return <SwapGroupStep step={step} {...props} />;
    case 'improvement':
      return <ImprovementStep step={step} {...props} />;
    case 'spells':
      return <SpellsStep step={step} {...props} />;
  }
}

function ClassStep({ plan, draft, setDraft, character, rules, campaignId }: StepProps) {
  const { t } = useTranslation();
  const name = useId();
  const { build } = character;
  const options = newClassOptions(rules, build);
  const picked = draft.newClass && draft.class !== null ? (rules.library.get(draft.class)?.entry.name ?? null) : null;
  const refs: LibraryRef[] = [...build.classes.map((held) => held.class), ...(draft.class === null ? [] : [draft.class])];
  const unmet = plan.after.warnings.flatMap((warning) => {
    if (warning.kind !== 'multiclassPrerequisite') {
      return [];
    }
    const entry = refs.map((ref) => rules.library.get(ref)).find((found) => found?.type === 'class' && found.entry.name === warning.className);
    return entry?.type === 'class' ? [{ name: entry.entry.name, needs: prerequisitesText(entry.entry.progression.multiclass.prerequisites, t) }] : [];
  });

  return (
    <>
      <fieldset className={styles.group}>
        <legend className={styles.legend}>{t('levelUp.class.legend')}</legend>
        {build.classes.map((held, index) => (
          <label key={held.class.entryId} className={styles.check}>
            <input
              type="radio"
              name={name}
              checked={!draft.newClass && draft.class?.entryId === held.class.entryId}
              onChange={() => {
                setDraft(withLevelClass(draft, false, held.class));
              }}
            />
            {t('levelUp.class.existing', { name: plan.before.classLabels[index] ?? '', from: held.levels.length, to: held.levels.length + 1 })}
          </label>
        ))}
        {options.length > 0 && (
          <label className={styles.check}>
            <input
              type="radio"
              name={name}
              checked={draft.newClass}
              onChange={() => {
                setDraft(withLevelClass(draft, true, null));
              }}
            />
            {t('levelUp.class.new')}
          </label>
        )}
      </fieldset>
      {draft.newClass && (
        <div className={styles.group}>
          <p className={styles.picked}>{picked ?? t('levelUp.class.none')}</p>
          <PickButton
            campaignId={campaignId}
            label={t(picked === null ? 'levelUp.class.pick' : 'levelUp.class.change')}
            title={t('levelUp.class.pickTitle')}
            types={['class']}
            only={(entry) => options.some((option) => option.id === entry.id)}
            onPick={(entry) => {
              setDraft(withLevelClass(draft, true, libraryRefOf(entry)));
            }}
          />
        </div>
      )}
      {unmet.map((line) => (
        <p key={line.name} className={styles.muted}>
          {t('levelUp.class.needs', line)}
        </p>
      ))}
    </>
  );
}

function HitPointsStep({ step, draft, setDraft, rules, refusal }: StepProps & { step: Extract<LevelUpStep, { kind: 'hitPoints' }> }) {
  const { t } = useTranslation();
  const name = useId();
  const fieldId = useId();
  const errorId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const { hitPoints } = draft;
  const rollRefused = refusal?.kind === 'roll';

  useEffect(() => {
    if (refusal?.kind === 'roll') {
      inputRef.current?.focus();
    }
  }, [refusal]);

  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>{t('levelUp.hitPoints.legend')}</legend>
      <label className={styles.check}>
        <input
          type="radio"
          name={name}
          checked={hitPoints.kind === 'average'}
          onChange={() => {
            setDraft({ ...draft, hitPoints: { kind: 'average' } });
          }}
        />
        {averageText(step, t)}
      </label>
      <label className={styles.check}>
        <input
          type="radio"
          name={name}
          checked={hitPoints.kind === 'rolled'}
          onChange={() => {
            setDraft({ ...draft, hitPoints: { kind: 'rolled', text: '' } });
          }}
        />
        {t('levelUp.hitPoints.roll')}
      </label>
      {hitPoints.kind === 'rolled' && (
        <div className={styles.field}>
          <label htmlFor={fieldId} className={styles.label}>
            {t('levelUp.hitPoints.rollField', { die: step.die })}
          </label>
          <WithAction
            action={
              <FillRoll
                name={t('rolls.fill.hitPoints', { die: step.die })}
                onRoll={() => {
                  const { label, parts } = levelHitPointsPlan(step.die);
                  const entry = performRoll(parts, label, { critical: false });
                  setDraft({ ...draft, hitPoints: { kind: 'rolled', text: String(entry.outcome.total) } });
                  return entry;
                }}
              />
            }
          >
            <input
              ref={inputRef}
              id={fieldId}
              inputMode="numeric"
              className={styles.numberInput}
              value={hitPoints.text}
              aria-invalid={rollRefused}
              aria-describedby={errorId}
              onChange={(event) => {
                setDraft({ ...draft, hitPoints: { kind: 'rolled', text: event.target.value } });
              }}
            />
          </WithAction>
          <p id={errorId} role="status" className={styles.fieldError}>
            {refusal?.kind === 'roll' ? refusalText(refusal, rules.library, t) : ''}
          </p>
        </div>
      )}
    </fieldset>
  );
}

function SubclassStep({ step, draft, setDraft }: StepProps & { step: Extract<LevelUpStep, { kind: 'subclass' }> }) {
  const { t } = useTranslation();
  const name = useId();

  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>{t('levelUp.subclass.legend', { title: step.title })}</legend>
      {step.options.length === 0 ? (
        <p className={styles.muted}>{t('creationRules.noOptions')}</p>
      ) : (
        step.options.map((option) => (
          <label key={option.id} className={styles.check}>
            <input
              type="radio"
              name={name}
              checked={draft.subclass?.entryId === option.id}
              onChange={() => {
                setDraft({
                  ...draft,
                  subclass: libraryRefOf(option),
                  added: [],
                  copied: [],
                  swapOut: null,
                  swapIn: null,
                  cantripOut: null,
                  cantripIn: null,
                });
              }}
            />
            {option.entry.name}
          </label>
        ))
      )}
    </fieldset>
  );
}

function SwapStep({ step, ...props }: StepProps & { step: Extract<LevelUpStep, { kind: 'swap' }> }) {
  const { t } = useTranslation();
  const { choice } = step;

  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>{t('levelUp.swap.legend')}</legend>
      <p className={styles.muted}>{t('creationRules.from', { name: choice.source.name })}</p>
      <p className={styles.muted}>{t('levelUp.swap.hint')}</p>
      {choice.invalid
        .filter((invalid) => step.replace.includes(invalid.pick))
        .map((invalid) => (
          <p key={invalid.pick} className={styles.muted}>
            {invalidPickText(choice, invalid, props.rules.library, t)}
          </p>
        ))}
      <SwapFields choice={choice} held={step.held} {...props} />
    </fieldset>
  );
}

function SwapGroupStep({ step, ...props }: StepProps & { step: SwapGroupStep }) {
  const { t } = useTranslation();
  const name = useId();
  const { draft, setDraft, rules } = props;
  const target = groupTarget(step, draft);
  const picked = target === null ? null : targetId(target);

  return (
    <>
      <fieldset className={styles.group}>
        <legend className={styles.legend}>{t('levelUp.swap.legend')}</legend>
        <p className={styles.muted}>{t('creationRules.from', { name: step.name })}</p>
        <p className={styles.muted}>{t('levelUp.swap.hint')}</p>
        {[null, ...step.targets].map((each) => {
          const id = each === null ? null : targetId(each);
          return (
            <label key={id ?? ''} className={styles.check}>
              <input
                type="radio"
                name={name}
                checked={picked === id}
                onChange={() => {
                  setDraft(withGroupTarget(draft, step, id));
                }}
              />
              {each === null ? t('levelUp.swap.keep') : swapTargetText(step, each, rules.library, t)}
            </label>
          );
        })}
      </fieldset>
      {target?.kind === 'choice' && <SwapFields choice={target.choice} held={target.held} {...props} />}
      {target?.kind === 'cantrips' && <CantripSwapFields classId={target.classId} list={target.list} held={target.held} {...props} />}
    </>
  );
}

function SwapFields({ choice, held, plan, draft, setDraft, rules, campaignId }: StepProps & { choice: OpenChoice; held: readonly string[] }) {
  const { t } = useTranslation();
  const { spec } = choice;
  const swap = draft.swaps[choice.key] ?? { out: null, in: null };
  const set = (next: PickSwap) => {
    setDraft(withDraftSwap(draft, choice.key, next));
  };
  const nameOf = (pick: string) => pickName(choice, pick, rules.library, t);
  const free = (id: string) => id !== swap.out && (id === swap.in || !choice.picked.includes(id));
  const into = swap.in === null ? null : nameOf(swap.in);

  return (
    <>
      <SelectField
        label={t('levelUp.swap.out')}
        value={swap.out ?? ''}
        choices={[{ value: '', label: t('levelUp.swap.keep') }, ...held.map((pick) => ({ value: pick, label: nameOf(pick) }))]}
        onChange={(value) => {
          set({ out: value === '' ? null : value, in: value === '' ? null : swap.in });
        }}
      />
      {swap.out !== null &&
        (spec.type === 'spell' ? (
          <>
            <p className={styles.label}>{t('levelUp.swap.in')}</p>
            <p className={styles.picked}>{into ?? t('levelUp.spells.noReplacement')}</p>
            <PickButton
              campaignId={campaignId}
              label={t(into === null ? 'levelUp.spells.pickReplacement' : 'levelUp.spells.changeReplacement')}
              title={t('levelUp.swap.in')}
              types={['spell']}
              only={(entry) => spellChoiceOffers(spec, entry, plan.after, choice.classId) && free(slugOf(entry))}
              onPick={(entry) => {
                set({ ...swap, in: slugOf(entry) });
              }}
            />
          </>
        ) : (
          <SelectField
            label={t('levelUp.swap.in')}
            value={swap.in ?? ''}
            choices={[
              { value: '', label: t('levelUp.swap.none') },
              ...choiceOptions(choice, rules, plan.after)
                .filter((option) => free(option.id))
                .map((option) => ({ value: option.id, label: optionLabelText(option.label, t) })),
            ]}
            onChange={(value) => {
              set({ ...swap, in: value === '' ? null : value });
            }}
          />
        ))}
    </>
  );
}

function spellPickFilters(plan: LevelUpPlan, draft: LevelUpDraft, classId: string) {
  const fresh = spellFresh(plan, draft, classId);
  const held = spellHeld(plan, draft);
  return { fresh: (entry: LibraryEntry) => fresh(slugOf(entry)), held: (entry: LibraryEntry) => held(slugOf(entry)) };
}

function CantripSwapFields({
  classId,
  list,
  held,
  plan,
  draft,
  setDraft,
  rules,
  campaignId,
}: StepProps & { classId: string; list: SpellList; held: readonly string[] }) {
  const { t } = useTranslation();
  const nameOf = (slug: string) => rules.library.bySlug('spell', slug)?.entry.name ?? slugLabel(slug, t);
  const { fresh, held: heldElsewhere } = spellPickFilters(plan, draft, classId);
  const added = plan.levelUp?.spellsKnown.added ?? [];
  const cantripIn = draft.cantripIn === null ? null : nameOf(draft.cantripIn);

  return (
    <>
      <SelectField
        label={t('levelUp.spells.replaceCantripOut')}
        value={draft.cantripOut ?? ''}
        choices={[{ value: '', label: t('levelUp.spells.none') }, ...held.map((slug) => ({ value: slug, label: nameOf(slug) }))]}
        onChange={(value) => {
          setDraft({ ...draft, cantripOut: value === '' ? null : value, cantripIn: value === '' ? null : draft.cantripIn });
        }}
      />
      {draft.cantripOut !== null && (
        <>
          <p className={styles.label}>{t('levelUp.spells.replaceCantripIn')}</p>
          <p className={styles.picked}>{cantripIn ?? t('levelUp.spells.noReplacement')}</p>
          <PickButton
            campaignId={campaignId}
            label={t(cantripIn === null ? 'levelUp.spells.pickCantripReplacement' : 'levelUp.spells.changeCantripReplacement')}
            title={t('levelUp.spells.replaceCantripIn')}
            types={['spell']}
            only={(entry) => spellLevelOffers(true, 0, entry) && fresh(entry) && !added.includes(slugOf(entry))}
            held={heldElsewhere}
            narrow={classListNarrow(list, t)}
            onPick={(entry) => {
              setDraft({ ...draft, cantripIn: slugOf(entry) });
            }}
          />
        </>
      )}
    </>
  );
}

function abilityOf(value: string): Ability | null {
  return ABILITIES.find((ability) => ability === value) ?? null;
}

function ImprovementStep({ step, plan, draft, setDraft, character, rules, campaignId, featsOn }: StepProps & { step: Extract<LevelUpStep, { kind: 'improvement' }> }) {
  const { t } = useTranslation();
  const name = useId();
  const { improvement } = draft;
  const scoreChoices = (bonus: number): Choice[] => [
    { value: '', label: t('levelUp.improvement.none') },
    ...ABILITIES.filter((ability) => improvementFits(step.scores, ability, bonus)).map((ability) => ({
      value: ability,
      label: t('levelUp.improvement.scoreChoice', { ability: t(`abilities.${ability}`), score: step.scores[ability] }),
    })),
  ];
  const feats = featsOn ? featOptions(rules, character.build, plan.before) : [];
  const set = (next: ImprovementDraft) => {
    setDraft({ ...draft, improvement: next });
  };
  const kinds: { kind: ImprovementDraft['kind']; fresh: ImprovementDraft }[] = [
    { kind: 'two', fresh: { kind: 'two', first: null, second: null } },
    { kind: 'one', fresh: { kind: 'one', ability: null } },
    ...(featsOn ? [{ kind: 'feat' as const, fresh: { kind: 'feat' as const, feat: null } }] : []),
  ];
  const featName = improvement.kind === 'feat' && improvement.feat !== null ? (rules.library.get(improvement.feat)?.entry.name ?? null) : null;

  return (
    <>
      <fieldset className={styles.group}>
        <legend className={styles.legend}>{t('levelUp.improvement.legend')}</legend>
        {kinds.map(({ kind, fresh }) => (
          <label key={kind} className={styles.check}>
            <input
              type="radio"
              name={name}
              checked={improvement.kind === kind}
              onChange={() => {
                set(fresh);
              }}
            />
            {t(`levelUp.improvement.${kind}`)}
          </label>
        ))}
      </fieldset>
      {improvement.kind === 'two' && (
        <>
          <SelectField
            label={t('levelUp.improvement.first')}
            value={improvement.first ?? ''}
            choices={scoreChoices(1)}
            onChange={(value) => {
              set({ ...improvement, first: abilityOf(value) });
            }}
          />
          <SelectField
            label={t('levelUp.improvement.second')}
            value={improvement.second ?? ''}
            choices={scoreChoices(1)}
            onChange={(value) => {
              set({ ...improvement, second: abilityOf(value) });
            }}
          />
        </>
      )}
      {improvement.kind === 'one' && (
        <SelectField
          label={t('levelUp.improvement.score')}
          value={improvement.ability ?? ''}
          choices={scoreChoices(2)}
          onChange={(value) => {
            set({ kind: 'one', ability: abilityOf(value) });
          }}
        />
      )}
      {improvement.kind === 'feat' && (
        <div className={styles.group}>
          <p className={styles.picked}>{featName ?? t('levelUp.improvement.noFeat')}</p>
          <PickButton
            campaignId={campaignId}
            label={t(featName === null ? 'levelUp.improvement.pickFeat' : 'levelUp.improvement.changeFeat')}
            title={t('levelUp.improvement.pickFeatTitle')}
            types={['feat']}
            only={(entry) => feats.some((feat) => feat.id === entry.id)}
            onPick={(entry) => {
              set({ kind: 'feat', feat: libraryRefOf(entry) });
            }}
          />
        </div>
      )}
    </>
  );
}

function SpellsStep({ step, ...props }: StepProps & { step: Extract<LevelUpStep, { kind: 'spells' }> }) {
  const { plan, draft, setDraft, rules, campaignId } = props;
  const { t } = useTranslation();
  const { spells } = step;
  const { library } = rules;
  const levelOf = (slug: string) => library.bySlug('spell', slug)?.entry.level ?? null;
  const nameOf = (slug: string) => library.bySlug('spell', slug)?.entry.name ?? slugLabel(slug, t);
  const knownAfter = plan.build.classes.find((held) => held.class.entryId === spells.classId)?.spellsKnown ?? [];
  const { fresh, held } = spellPickFilters(plan, draft, spells.classId);
  const change = (slug: string, picked: boolean) => {
    setDraft({ ...draft, added: pickToggled(draft.added, slug, picked) });
  };
  const swapIn = draft.swapIn === null ? null : nameOf(draft.swapIn);
  const offered = plan.levelUp?.spellsKnown.added ?? [];
  const added = offered.filter((slug) => !draft.copied.includes(slug));
  const copied = offered.filter((slug) => draft.copied.includes(slug));
  const cantrips = added.filter((slug) => levelOf(slug) === 0);
  const levelled = added.filter((slug) => (levelOf(slug) ?? 0) > 0);
  const { schools } = spells;
  const leftOf = (slugs: readonly string[]) => (schools === null ? 0 : otherSchoolsLeft(schools, plan.classLevel, knownSchools(slugs, library)));
  const left = leftOf(knownAfter);
  const swapLeft = leftOf(knownAfter.filter((slug) => slug !== draft.swapOut && slug !== draft.swapIn));
  const narrow = classListNarrow(spells.list, t);
  const spellNarrow = classListNarrow(spells.list, t, (entry) => spellSchoolOffers(schools, left, entry));
  const freeCount =
    spells.known === null
      ? spells.book !== null && spells.book.free > 0
        ? { have: levelled.length, max: spells.book.free }
        : null
      : stepPickCount(spells.known, levelled.length);
  const full = bookFull(knownAfter) ? { noOptions: t('sheet.entryLimit', { max: BUILD_LIMITS.spellsKnownMax }) } : {};

  return (
    <>
      {spells.cantrips !== null && (
        <PickGroup
          campaignId={campaignId}
          title={t('creationRules.cantrips')}
          status={countText(stepPickCount(spells.cantrips, cantrips.length), t)}
          pickLabel={t('creationRules.pickCantrip')}
          types={['spell']}
          picked={cantrips}
          offers={(entry) => spellLevelOffers(true, 0, entry) && fresh(entry)}
          held={held}
          narrow={narrow}
          nameOf={nameOf}
          onChange={change}
          {...full}
        />
      )}
      {freeCount !== null && (
        <PickGroup
          campaignId={campaignId}
          title={t(spells.book === null ? 'creationRules.spellsKnown' : 'creationRules.spellbook')}
          status={countText(freeCount, t)}
          {...(schools === null ? {} : { note: schoolsText(schools, left, t) })}
          pickLabel={t('creationRules.pickSpell')}
          types={['spell']}
          picked={levelled}
          offers={(entry) => spellLevelOffers(false, spells.maxLevel, entry) && fresh(entry)}
          held={held}
          narrow={spellNarrow}
          nameOf={nameOf}
          onChange={change}
          {...full}
        />
      )}
      {spells.book !== null && (
        <PickGroup
          campaignId={campaignId}
          title={t('levelUp.spells.copied')}
          status={t('levelUp.spells.copiedHint')}
          pickLabel={t('creationRules.pickSpell')}
          types={['spell']}
          picked={copied}
          offers={(entry) => spellLevelOffers(false, spells.maxLevel, entry) && fresh(entry)}
          held={held}
          narrow={spellNarrow}
          nameOf={nameOf}
          onChange={(slug, picked) => {
            setDraft({ ...draft, copied: pickToggled(draft.copied, slug, picked) });
          }}
          {...full}
        />
      )}
      {spells.replaceable.length > 0 && (
        <div className={styles.group}>
          <h3 className={styles.subheading}>{t('levelUp.spells.replace')}</h3>
          <SelectField
            label={t('levelUp.spells.replaceOut')}
            value={draft.swapOut ?? ''}
            choices={[{ value: '', label: t('levelUp.spells.none') }, ...spells.replaceable.map((slug) => ({ value: slug, label: nameOf(slug) }))]}
            onChange={(value) => {
              setDraft({ ...draft, swapOut: value === '' ? null : value, swapIn: value === '' ? null : draft.swapIn });
            }}
          />
          {draft.swapOut !== null && (
            <>
              <p className={styles.label}>{t('levelUp.spells.replaceIn')}</p>
              <p className={styles.picked}>{swapIn ?? t('levelUp.spells.noReplacement')}</p>
              <PickButton
                campaignId={campaignId}
                label={t(swapIn === null ? 'levelUp.spells.pickReplacement' : 'levelUp.spells.changeReplacement')}
                title={t('levelUp.spells.replaceIn')}
                types={['spell']}
                only={(entry) => spellLevelOffers(false, spells.maxLevel, entry) && fresh(entry) && !added.includes(slugOf(entry))}
                held={held}
                narrow={classListNarrow(spells.list, t, (entry) => spellSchoolOffers(schools, swapLeft, entry))}
                onPick={(entry) => {
                  setDraft({ ...draft, swapIn: slugOf(entry) });
                }}
              />
            </>
          )}
        </div>
      )}
      {spells.cantripGroup === null && spells.cantripsReplaceable.length > 0 && (
        <div className={styles.group}>
          <h3 className={styles.subheading}>{t('levelUp.spells.replaceCantrip')}</h3>
          <CantripSwapFields classId={spells.classId} list={spells.list} held={spells.cantripsReplaceable} {...props} />
        </div>
      )}
    </>
  );
}
