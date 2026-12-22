import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

interface TauriConfig {
  app: { security: { csp: Record<string, string> | string | null } };
}

function csp(): Record<string, string> {
  const config = JSON.parse(readFileSync('src-tauri/tauri.conf.json', 'utf8')) as TauriConfig;
  const policy = config.app.security.csp;
  if (policy === null || typeof policy === 'string') {
    throw new Error('The CSP must be a directive map.');
  }
  return policy;
}

describe('the Tauri content security policy', () => {
  it('has its own script-src without eval or inline scripts', () => {
    // Tauri adds 'self' and the build's script hashes to script-src; wry on Android string-matches "script-src".
    const scriptSrc = csp()['script-src'];
    expect(scriptSrc).toBeDefined();
    expect(scriptSrc).not.toMatch(/unsafe-eval|unsafe-inline|\*/);
    expect(Object.keys(csp()).filter((directive) => directive.startsWith('script-src-'))).toEqual([]);
  });

  it('allows Tauri IPC on every platform', () => {
    expect(csp()['connect-src']?.split(' ')).toEqual(expect.arrayContaining(['ipc:', 'http://ipc.localhost']));
  });

  it('loads nothing from other origins by default', () => {
    expect(csp()['default-src']).toBe("'self'");
    expect(csp()['object-src']).toBe("'none'");
  });
});
