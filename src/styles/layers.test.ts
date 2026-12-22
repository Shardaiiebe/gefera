import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

function styleFiles(folder: string): string[] {
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.scss'))
    .map((entry) => join(entry.parentPath, entry.name));
}

const layers = new Set(
  [...readFileSync('src/styles/tokens.scss', 'utf8').matchAll(/(--layer-[\w-]+)\s*:/g)].flatMap((match) => match[1] ?? []),
);

function allowed(value: string): boolean {
  const token = /^var\((--layer-[\w-]+)\)$/.exec(value)?.[1];
  return token === undefined ? /^\d$/.test(value) : layers.has(token);
}

describe('z-index values', () => {
  it('are a layer token or a local number from 0 to 9', () => {
    const wrong = styleFiles('src').flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(/z-index\s*:\s*([^;}]+)/g)]
        .flatMap((match) => match[1]?.trim() ?? [])
        .filter((value) => !allowed(value))
        .map((value) => `${file.replace(/\\/g, '/')}: ${value}`),
    );
    expect(layers.size).toBeGreaterThan(0);
    expect(wrong).toEqual([]);
  });
});
