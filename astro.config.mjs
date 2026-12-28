// @ts-check
import { defineConfig } from 'astro/config';

// Vercel sets this at build time, so a custom domain is picked up without a code change.
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL ?? 'refactored-disco-iota.vercel.app';

export default defineConfig({
  site: `https://${host}`,
  build: { inlineStylesheets: 'auto' },
});
