import { z } from 'zod';

// Zod probes `new Function` for a faster parser; under the app's CSP that probe is reported as a violation.
z.config({ jitless: true });

export { z };
