import { GAME_ICONS, type GameIconKey } from './gameIcons';
import styles from './icons.module.scss';

export type IconLabelProps = { 'aria-hidden': true } | { role: 'img'; 'aria-label': string };

export function iconLabelProps(label: string | undefined): IconLabelProps {
  return label === undefined ? { 'aria-hidden': true } : { role: 'img', 'aria-label': label };
}

export function GameIcon({ icon, label, className }: { icon: GameIconKey; label?: string; className?: string }) {
  return (
    <svg className={className ?? styles.icon} viewBox="0 0 512 512" fill="currentColor" focusable="false" {...iconLabelProps(label)}>
      <path d={GAME_ICONS[icon]} />
    </svg>
  );
}
