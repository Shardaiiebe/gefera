import { useId } from 'react';
import { iconLabelProps } from './GameIcon';
import { GAME_ICONS } from './gameIcons';
import styles from './icons.module.scss';
import { glyphBox, wedgePoints, type RadialPart } from './radial';

const GLYPH_VIEWBOX = 512;

function BadgeFrame() {
  return <rect className={styles.badgeFrame} x={1.5} y={1.5} width={97} height={97} rx={25} strokeWidth={2.5} />;
}

export function TextBadge({ text }: { text: string }) {
  return (
    <svg className={styles.textBadge} viewBox="0 0 100 100" focusable="false" aria-hidden="true">
      <BadgeFrame />
      <text className={styles.badgeText} x={50} y={50} fontSize={48} textAnchor="middle" dominantBaseline="central" fill="currentColor">
        {text}
      </text>
    </svg>
  );
}

export function RadialIcon({ parts, frame = false, label }: { parts: readonly RadialPart[]; frame?: boolean; label?: string }) {
  const id = useId();
  const count = parts.length;
  const clipId = (index: number) => `${id}-wedge-${String(index)}`;

  return (
    <svg className={frame ? styles.badge : styles.inline} viewBox="0 0 100 100" focusable="false" {...iconLabelProps(label)}>
      {count > 1 && (
        <defs>
          {parts.map((part, index) => (
            <clipPath key={`${part.icon}-${String(index)}`} id={clipId(index)}>
              <polygon points={wedgePoints(index, count)} />
            </clipPath>
          ))}
        </defs>
      )}
      {parts.map((part, index) => {
        const box = glyphBox(index, count, frame);
        return (
          <g
            key={`${part.icon}-${String(index)}`}
            clipPath={count > 1 ? `url(#${clipId(index)})` : undefined}
            style={{ color: part.colour }}
          >
            {frame && <BadgeFrame />}
            <path
              d={GAME_ICONS[part.icon]}
              fill="currentColor"
              transform={`translate(${String(box.x)} ${String(box.y)}) scale(${String(box.size / GLYPH_VIEWBOX)})`}
            />
          </g>
        );
      })}
    </svg>
  );
}
