export type WholeNumberResult = { ok: true; value: number } | { ok: false };

export function parseWholeNumber(text: string, min: number, max: number): WholeNumberResult {
  const trimmed = text.trim();
  if (!/^-?\d+$/.test(trimmed)) {
    return { ok: false };
  }
  // + 0 turns -0 into 0
  const value = Number.parseInt(trimmed, 10) + 0;
  return Number.isSafeInteger(value) && value >= min && value <= max ? { ok: true, value } : { ok: false };
}
