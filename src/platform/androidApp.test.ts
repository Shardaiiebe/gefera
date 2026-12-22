import { describe, expect, it } from 'vitest';
import { isAndroidAppFor } from './androidApp';

const WINDOWS =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36 Edg/142.0.0.0';
const ANDROID =
  'Mozilla/5.0 (Linux; Android 15; Pixel 8 Build/AP3A.241105.008; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/142.0.0.0 Mobile Safari/537.36';

describe('isAndroidAppFor', () => {
  it.each([
    ['the Android app', true, ANDROID, true],
    ['the Windows app', true, WINDOWS, false],
    ['a browser on Android', false, ANDROID, false],
    ['a browser on Windows', false, WINDOWS, false],
  ])('is right for %s', (_label, tauri, userAgent, expected) => {
    expect(isAndroidAppFor(tauri, userAgent)).toBe(expected);
  });
});
