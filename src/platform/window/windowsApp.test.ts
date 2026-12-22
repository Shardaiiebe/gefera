import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { isWindowsAppFor, TITLE_BAR_SCRIPT } from './windowsApp';

const WINDOWS =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36 Edg/142.0.0.0';
const ANDROID =
  'Mozilla/5.0 (Linux; Android 15; Pixel 8 Build/AP3A.241105.008; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/142.0.0.0 Mobile Safari/537.36';
const MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';

const CASES: [string, boolean, string, boolean][] = [
  ['the Windows app', true, WINDOWS, true],
  ['the Android app', true, ANDROID, false],
  ['a Tauri app on macOS', true, MAC, false],
  ['a browser on Windows', false, WINDOWS, false],
  ['a browser on Android', false, ANDROID, false],
  ['a browser on macOS', false, MAC, false],
];

function runScript(tauri: boolean, userAgent: string): Map<string, string> {
  const attributes = new Map<string, string>();
  runInNewContext(TITLE_BAR_SCRIPT, {
    window: tauri ? { isTauri: true } : {},
    navigator: { userAgent },
    document: {
      documentElement: {
        setAttribute: (name: string, value: string) => {
          attributes.set(name, value);
        },
      },
    },
  });
  return attributes;
}

describe('isWindowsAppFor', () => {
  it.each(CASES)('is right for %s', (_label, tauri, userAgent, expected) => {
    expect(isWindowsAppFor(tauri, userAgent)).toBe(expected);
  });
});

describe('TITLE_BAR_SCRIPT', () => {
  it.each(CASES)('marks the root only in the Windows app: %s', (_label, tauri, userAgent, expected) => {
    const attributes = runScript(tauri, userAgent);
    expect(attributes.has('data-title-bar')).toBe(expected);
    expect(attributes.size).toBe(expected ? 1 : 0);
  });

  it('swallows errors', () => {
    expect(() => {
      runInNewContext(TITLE_BAR_SCRIPT, { window: { isTauri: true } });
    }).not.toThrow();
  });
});
