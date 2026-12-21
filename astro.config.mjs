// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// https://astro.build/config
export default defineConfig({
  site: 'https://amplytx.com',
  // Pages are served at /path/ (Cloudflare Pages answers /path with a 308). 'always' makes the dev
  // server, Astro.url and the sitemap agree with that; scripts/normalize-links.mjs keeps every
  // internal link in that form and tests/links.test.mjs checks it.
  trailingSlash: 'always',
  // W10: the one stylesheet (about 4 KB compressed) goes inline in each page, so first paint waits
  // for no CSS request (Lighthouse: render-blocking resources). The CSP allows inline styles.
  build: { inlineStylesheets: 'always' },
  integrations: [sitemap({ filter: (page) => !page.includes('/buy/') && !page.includes('/download') })],
});
