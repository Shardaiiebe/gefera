import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

// Vitest resolves `@/` and extensionless imports; `node scripts/srd/convert.ts` doesn't (docs/build.md).
describe('the SRD generator', () => {
  it('loads in plain Node', () => {
    expect(() =>
      execFileSync(process.execPath, ['--input-type=module', '-e', "await import('./scripts/srd/build.ts')"], { stdio: 'pipe' }),
    ).not.toThrow();
  });
});
