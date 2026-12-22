import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { z } from './zodConfig';

function sourceFiles(folder: string): string[] {
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name) && !entry.name.includes('.test.'))
    .map((entry) => join(entry.parentPath, entry.name));
}

describe('zodConfig', () => {
  it('turns off the parser that needs eval', () => {
    expect(z.config().jitless).toBe(true);
  });

  it('is the only module that imports zod, so the setting always applies first', () => {
    const importers = [...sourceFiles('src'), ...sourceFiles('scripts')].filter((file) =>
      /from ['"]zod(\/[^'"]*)?['"]|import\(['"]zod/.test(readFileSync(file, 'utf8')),
    );
    expect(importers.map((file) => file.replace(/\\/g, '/'))).toEqual(['src/domain/zodConfig.ts']);
  });
});
