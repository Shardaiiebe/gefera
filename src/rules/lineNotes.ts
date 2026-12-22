import { ACTION_TYPES, type ActionType } from '@/domain/effects';

// The notes each of one entry's shown lines carries, in the lines' order. A note goes with every line going by the name
// it names; one naming no line, or a name none of the entry's lines (`named`) goes by, with the first line in the sheet's
// order: its type's group on the Actions tab, then its place.
export function lineNotes<T>(
  lines: readonly { type: ActionType; name: string }[],
  notes: readonly { line: string | undefined; note: T }[],
  named: readonly string[],
): T[][] {
  const rank = (type: ActionType) => ACTION_TYPES.indexOf(type);
  const first = lines.reduce((best, line, index) => {
    const held = lines[best];
    return held === undefined || rank(line.type) < rank(held.type) ? index : best;
  }, -1);
  return lines.map((line, index) =>
    notes.flatMap(({ line: name, note }) => ((name !== undefined && named.includes(name) ? name === line.name : index === first) ? [note] : [])),
  );
}

export interface NotedEntry<T> {
  lines: readonly { type: ActionType; name: string; starts: string | null }[];
  // `state` is the key of the state the note holds in, null for a note that always holds.
  notes: readonly { line: string | undefined; state: string | null; note: T }[];
  named: readonly string[];
}

// The notes each shown line of each entry carries. A note held in a state and going with none of its entry's lines goes
// with every shown line starting that state, whichever entry has it; while no shown line starts it, as `lineNotes` says.
export function sheetLineNotes<T>(entries: readonly NotedEntry<T>[]): T[][][] {
  const starting = new Set(entries.flatMap(({ lines }) => lines.flatMap(({ starts }) => (starts === null ? [] : [starts]))));
  const byState = ({ line, state }: NotedEntry<T>['notes'][number], named: readonly string[]) =>
    state !== null && starting.has(state) && (line === undefined || !named.includes(line));
  const carried = entries.flatMap(({ notes, named }) => notes.filter((note) => byState(note, named)));
  return entries.map(({ lines, notes, named }) => {
    const own = lineNotes(
      lines,
      notes.filter((note) => !byState(note, named)),
      named,
    );
    return lines.map((line, index) => [...(own[index] ?? []), ...carried.flatMap(({ state, note }) => (state === line.starts ? [note] : []))]);
  });
}
