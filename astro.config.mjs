// @ts-check
import { defineConfig } from 'astro/config';

// Served under the hub through a service binding (hub #20, P1 #20): the hub hands
// /dashboards/ecommerce-insight-hub/live/* to this Worker with the prefix stripped. BASE_PATH=/ builds standalone.
export default defineConfig({
  site: process.env.SITE_URL || 'https://example.com',
  base: process.env.BASE_PATH || '/dashboards/ecommerce-insight-hub/live/',
  output: 'static',
  trailingSlash: 'ignore',
  build: { format: 'directory' },
});
