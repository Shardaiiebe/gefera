import type { ReactNode } from 'react';
import styles from './icons.module.scss';

function Svg({ className, viewBox, children }: { className: string | undefined; viewBox: string; children: ReactNode }) {
  return (
    <svg
      className={className}
      viewBox={viewBox}
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

function LineIcon({ children }: { children: ReactNode }) {
  return (
    <Svg className={styles.icon} viewBox="0 0 24 24">
      <g strokeWidth={2}>{children}</g>
    </Svg>
  );
}

export function BookIcon() {
  return (
    <LineIcon>
      <path d="M4 5.5C4 4.7 4.7 4 5.5 4H12v16H5.5C4.7 20 4 19.3 4 18.5z" />
      <path d="M12 4h6.5c.8 0 1.5.7 1.5 1.5v13c0 .8-.7 1.5-1.5 1.5H12" />
      <path d="M7 8h2M15 8h2" />
    </LineIcon>
  );
}

export function PersonIcon() {
  return (
    <LineIcon>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5" />
    </LineIcon>
  );
}

export function GearIcon() {
  return (
    <LineIcon>
      <path d="M10.43 5.18L10.84 2.57 13.16 2.57 13.57 5.18A7 7 0 0 1 15.71 6.06L17.85 4.51 19.49 6.15 17.94 8.29A7 7 0 0 1 18.82 10.43L21.43 10.84 21.43 13.16 18.82 13.57A7 7 0 0 1 17.94 15.71L19.49 17.85 17.85 19.49 15.71 17.94A7 7 0 0 1 13.57 18.82L13.16 21.43 10.84 21.43 10.43 18.82A7 7 0 0 1 8.29 17.94L6.15 19.49 4.51 17.85 6.06 15.71A7 7 0 0 1 5.18 13.57L2.57 13.16 2.57 10.84 5.18 10.43A7 7 0 0 1 6.06 8.29L4.51 6.15 6.15 4.51 8.29 6.06A7 7 0 0 1 10.43 5.18Z" />
      <circle cx="12" cy="12" r="3" />
    </LineIcon>
  );
}

export function UpArrowIcon() {
  return (
    <LineIcon>
      <path d="M19 12H5M11 6l-6 6 6 6" />
    </LineIcon>
  );
}

export function DownArrowIcon() {
  return (
    <LineIcon>
      <path d="M6 9l6 6 6-6" />
    </LineIcon>
  );
}

export function PencilIcon() {
  return (
    <LineIcon>
      <path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 013 3L8 19z" />
      <path d="M14.5 6.5l3 3" />
    </LineIcon>
  );
}

export function TrashIcon() {
  return (
    <LineIcon>
      <path d="M4 7h16M9 7V4.5h6V7" />
      <path d="M6 7l1 12.5c0 .3.2.5.5.5h9c.3 0 .5-.2.5-.5L18 7" />
      <path d="M10 11v5M14 11v5" />
    </LineIcon>
  );
}

export function CheckIcon() {
  return (
    <LineIcon>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </LineIcon>
  );
}

export function DiceIcon() {
  return (
    <LineIcon>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <g fill="currentColor">
        <circle cx="8.5" cy="8.5" r="0.5" />
        <circle cx="15.5" cy="8.5" r="0.5" />
        <circle cx="12" cy="12" r="0.5" />
        <circle cx="8.5" cy="15.5" r="0.5" />
        <circle cx="15.5" cy="15.5" r="0.5" />
      </g>
    </LineIcon>
  );
}

export function PlusIcon() {
  return (
    <LineIcon>
      <path d="M12 5v14M5 12h14" />
    </LineIcon>
  );
}

export function MinusIcon() {
  return (
    <LineIcon>
      <path d="M5 12h14" />
    </LineIcon>
  );
}

export function FilterIcon() {
  return (
    <LineIcon>
      <path d="M4 5h16l-6.2 7.4V19l-3.6-1.8v-4.8z" />
    </LineIcon>
  );
}

export function SearchIcon() {
  return (
    <LineIcon>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l4.5 4.5" />
    </LineIcon>
  );
}

export function RangeIcon() {
  return (
    <LineIcon>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="3.5" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
    </LineIcon>
  );
}

export function DurationIcon() {
  return (
    <LineIcon>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </LineIcon>
  );
}

export function ActionIcon() {
  return (
    <LineIcon>
      <circle cx="12" cy="12" r="7" fill="currentColor" />
    </LineIcon>
  );
}

export function BonusActionIcon() {
  return (
    <LineIcon>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 8.2v7.6M8.2 12h7.6" />
    </LineIcon>
  );
}

export function ReactionIcon() {
  return (
    <LineIcon>
      <path d="M9.5 6.5L5 11l4.5 4.5" />
      <path d="M5 11h9.5a4.5 4.5 0 0 1 0 9H12" />
    </LineIcon>
  );
}

export function LongerCastIcon() {
  return (
    <LineIcon>
      <path d="M7 3.5h10M7 20.5h10M8 3.5c0 5 4 5 4 8.5s-4 3.5-4 8.5M16 3.5c0 5-4 5-4 8.5s4 3.5 4 8.5" />
    </LineIcon>
  );
}

export function LanternIcon() {
  return (
    <Svg className={styles.lantern} viewBox="23.5 18 61 61">
      <circle cx="54" cy="26" r="5" strokeWidth={4} />
      <path d="M42 38H66L61 31H47Z" fill="currentColor" stroke="none" />
      <rect x="41.5" y="38" width="25" height="33" rx="3" strokeWidth={5} />
      <path d="M54 45C60 52 61 58 54 65C47 58 48 52 54 45Z" fill="currentColor" stroke="none" />
      <rect x="38" y="71" width="32" height="7" rx="2" fill="currentColor" stroke="none" />
    </Svg>
  );
}

function Glyph({ children }: { children: ReactNode }) {
  return (
    <Svg className={styles.glyph} viewBox="0 0 10 10">
      <g strokeWidth={1} strokeLinecap="butt" strokeLinejoin="miter">
        {children}
      </g>
    </Svg>
  );
}

export function MinimizeGlyph() {
  return (
    <Glyph>
      <path d="M0 5.5h10" />
    </Glyph>
  );
}

export function MaximizeGlyph() {
  return (
    <Glyph>
      <rect x="0.5" y="0.5" width="9" height="9" />
    </Glyph>
  );
}

export function RestoreGlyph() {
  return (
    <Glyph>
      <rect x="0.5" y="2.5" width="7" height="7" />
      <path d="M2.5 2.5v-2h7v7h-2" />
    </Glyph>
  );
}

export function CloseGlyph() {
  return (
    <Glyph>
      <path d="M0.5 0.5l9 9M9.5 0.5l-9 9" />
    </Glyph>
  );
}
