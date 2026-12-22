import type { Measure } from './drawing';
import type { FontRole } from './fontFaces';

export interface Run {
  text: string;
  font: FontRole;
}

export interface Span {
  x: number;
  text: string;
  font: FontRole;
}

// A string measured whole can be a fraction wider than its words measured one by one.
const SLACK = 0.5;

const BREAKING_SPACE = /[^\S   ]+/;

export const ELLIPSIS = '…';

function cutWord(word: string, font: FontRole, size: number, width: number, measure: Measure): string[] {
  const parts: string[] = [];
  let part = '';
  for (const character of word) {
    if (part !== '' && measure.width(part + character, font, size) > width + SLACK) {
      parts.push(part);
      part = '';
    }
    part += character;
  }
  return part === '' ? parts : [...parts, part];
}

export function wrapRuns(runs: readonly Run[], size: number, width: number, measure: Measure): Span[][] {
  const lines: Span[][] = [];
  let line: Span[] = [];
  let x = 0;
  const breakLine = () => {
    lines.push(line);
    line = [];
    x = 0;
  };
  const place = (word: string, font: FontRole, wordWidth: number) => {
    const space = line.length === 0 ? 0 : measure.width(' ', font, size);
    if (line.length > 0 && x + space + wordWidth > width + SLACK) {
      breakLine();
      place(word, font, wordWidth);
      return;
    }
    const last = line.at(-1);
    if (last !== undefined && last.font === font) {
      last.text += ` ${word}`;
    } else {
      line.push({ x: x + space, text: word, font });
    }
    x += space + wordWidth;
  };
  for (const run of runs) {
    run.text.split('\n').forEach((paragraph, index) => {
      if (index > 0) {
        breakLine();
      }
      for (const word of paragraph.split(BREAKING_SPACE).filter((candidate) => candidate !== '')) {
        const wordWidth = measure.width(word, run.font, size);
        if (wordWidth <= width + SLACK) {
          place(word, run.font, wordWidth);
          continue;
        }
        for (const part of cutWord(word, run.font, size, width, measure)) {
          place(part, run.font, measure.width(part, run.font, size));
        }
      }
    });
  }
  return line.length === 0 ? lines : [...lines, line];
}

export function wrapText(text: string, font: FontRole, size: number, width: number, measure: Measure): string[] {
  return wrapRuns([{ text, font }], size, width, measure).map((spans) => spans.map((span) => span.text).join(' '));
}

export function wrapClipped(text: string, font: FontRole, size: number, width: number, measure: Measure, maxLines: number): string[] {
  const wrapped = wrapText(text, font, size, width, measure);
  if (wrapped.length <= maxLines) {
    return wrapped;
  }
  let last = Array.from(wrapped[maxLines - 1] ?? '');
  while (last.length > 0 && measure.width(`${last.join('')}${ELLIPSIS}`, font, size) > width + SLACK) {
    last = last.slice(0, -1);
  }
  return [...wrapped.slice(0, maxLines - 1), `${last.join('').trimEnd()}${ELLIPSIS}`];
}
