import { useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { PlayButton } from "@/characters/PlayButton";
import { Section } from "@/characters/Section";
import type { SaveChange } from "@/characters/sheetTypes";
import { ValidatedField } from "@/characters/ValidatedField";
import type { Character } from "@/domain/character";
import { parseNumberField } from "@/domain/characterInput";
import { PLAY_LIMITS, playStateOf, slotAt, SPELL_LEVELS } from "@/domain/play";
import { expendSlot, regainSlot, type SlotRef } from "@/rules/spellcasting";
import { slotLineOf, slotLines, slotLineText, type SlotLine } from "./spellView";
import styles from "./SlotsSection.module.scss";

interface SlotsSectionProps {
  character: Character;
  editing: boolean;
  playValues: boolean;
  headingRef: RefObject<HTMLHeadingElement | null>;
  save: SaveChange;
}

const LEVELS = Array.from({ length: SPELL_LEVELS }, (_, index) => index + 1);

export function SlotsSection({
  character,
  editing,
  playValues,
  headingRef,
  save,
}: SlotsSectionProps) {
  const { t } = useTranslation();
  const [announced, setAnnounced] = useState("");
  const lines = slotLines(character);

  function announce(updated: Character, ref: SlotRef) {
    setAnnounced(slotLineText(slotLineOf(updated, ref), t));
  }

  function use(line: SlotLine) {
    const result = expendSlot(character, line.ref);
    if (result.ok) {
      save(
        { field: "play", value: playStateOf(result.character) },
        { kind: "slot", slot: line.ref },
      );
      announce(result.character, line.ref);
      // The last extra slot of a level without a maximum takes its line, and the focused Use, with it.
      if (!slotLines(result.character).some((each) => each.ref === line.ref)) {
        headingRef.current?.focus();
      }
    }
  }

  function regain(line: SlotLine) {
    const updated = regainSlot(character, line.ref);
    save(
      { field: "play", value: playStateOf(updated) },
      { kind: "slot", slot: line.ref },
    );
    announce(updated, line.ref);
  }

  return (
    <Section title={t("spells.slots")} headingRef={headingRef}>
      <div className={styles.card}>
        {lines.length === 0 ? (
          <p className={styles.status}>{t("spells.noSlots")}</p>
        ) : (
          <ul className={styles.lines}>
            {lines.map((line) => (
              <li key={line.ref} className={styles.line}>
                <SlotDots line={line} />
                {playValues && (
                  <span className={styles.actions}>
                    <PlayButton
                      className={styles.button}
                      label={
                        line.ref === "pact"
                          ? t("spells.usePact")
                          : t("spells.useSlot", { level: line.level })
                      }
                      off={line.left === 0 && line.extra === 0}
                      onPress={() => {
                        use(line);
                      }}
                    >
                      {t("spells.use")}
                    </PlayButton>
                    <PlayButton
                      className={styles.button}
                      label={
                        line.ref === "pact"
                          ? t("spells.regainPact")
                          : t("spells.regainSlot", { level: line.level })
                      }
                      off={line.left === line.max}
                      onPress={() => {
                        regain(line);
                      }}
                    >
                      {t("spells.regain")}
                    </PlayButton>
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
        <p role="status" className={styles.announce}>
          {announced}
        </p>
        {editing && <SlotMaximums character={character} save={save} />}
      </div>
    </Section>
  );
}

function SlotDots({ line }: { line: SlotLine }) {
  const { t } = useTranslation();
  const { ref, level, left, max, extra } = line;
  const dots = (count: number, className: string | undefined) =>
    Array.from({ length: count }, (_, index) => <span key={index} className={className} />);

  return (
    <span className={styles.text}>
      <span aria-hidden="true" className={styles.label}>
        {ref === "pact" ? t("spells.pactLabel", { level }) : t("spells.level", { level })}
      </span>
      <span aria-hidden="true" className={styles.dots}>
        {dots(left, styles.dot)}
        {dots(max - left, styles.spent)}
        {extra > 0 && <span className={styles.extra}>{dots(extra, styles.dot)}</span>}
      </span>
      <span className={styles.hidden}>{slotLineText(line, t)}</span>
    </span>
  );
}

function SlotMaximums({
  character,
  save,
}: {
  character: Character;
  save: SaveChange;
}) {
  const { t } = useTranslation();
  const { pactSlots } = character;

  return (
    <div className={styles.maximums}>
      {LEVELS.map((level) => (
        <ValidatedField
          key={level}
          numeric
          label={t("spells.slotMax", { level })}
          savedText={String(slotAt(character.spellSlots, level).max)}
          parse={(text) => parseNumberField(text, PLAY_LIMITS.slotMax)}
          onValid={(value) => {
            save({ field: "spellSlotMax", level, value });
          }}
        />
      ))}
      <ValidatedField
        numeric
        label={t("spells.pactCount")}
        savedText={String(pactSlots.count)}
        parse={(text) => parseNumberField(text, PLAY_LIMITS.pactCount)}
        onValid={(count) => {
          save({ field: "pactSlots", count, level: pactSlots.level });
        }}
      />
      <ValidatedField
        numeric
        label={t("spells.pactLevel")}
        savedText={String(pactSlots.level)}
        parse={(text) => parseNumberField(text, PLAY_LIMITS.pactLevel)}
        onValid={(level) => {
          save({ field: "pactSlots", count: pactSlots.count, level });
        }}
      />
    </div>
  );
}
