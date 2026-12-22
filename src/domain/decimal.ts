export type HundredthsResult = { ok: true; value: number } | { ok: false };

const DECIMAL = /^(\d*)(?:\.(\d{1,2}))?$/;

export function parseHundredths(text: string, min: number, max: number): HundredthsResult {
  const match = DECIMAL.exec(text.trim());
  const whole = match?.[1] ?? '';
  const fraction = match?.[2] ?? '';
  if (match === null || (whole === '' && fraction === '')) {
    return { ok: false };
  }
  const value = Number.parseInt(whole === '' ? '0' : whole, 10) * 100 + Number.parseInt(fraction.padEnd(2, '0'), 10);
  return Number.isSafeInteger(value) && value >= min && value <= max ? { ok: true, value } : { ok: false };
}
