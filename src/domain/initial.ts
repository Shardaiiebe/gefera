const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

export function initialOf(name: string): string {
  const first = graphemes.segment(name.trim())[Symbol.iterator]().next();
  return first.done ? '' : first.value.segment.toUpperCase();
}
