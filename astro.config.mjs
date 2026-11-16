// @ts-check
import { defineConfig } from 'astro/config';
import { loadEnv } from 'vite';

import tailwindcss from '@tailwindcss/vite';
import react from '@astrojs/react';

import vercel from '@astrojs/vercel';

import { IMAGE_WIDTHS, SITE_URL } from './src/lib/site.ts';

// photos are stored in Supabase; only that host may be resized by Vercel's image optimizer
const env = loadEnv(process.env.NODE_ENV ?? 'production', process.cwd(), '');
const supabaseHost = env.PUBLIC_SUPABASE_URL ? new URL(env.PUBLIC_SUPABASE_URL).hostname : undefined;

// https://astro.build/config
export default defineConfig({
  site: SITE_URL,

  // Pages read products/photos/texts from Supabase on every request,
  // so the owner's edits show up without a redeploy.
  output: 'server',

  // one address per page: /produkty, never /produkty/ (Vercel redirects the slash version, see vercel.json)
  trailingSlash: 'never',

  vite: {
    plugins: [tailwindcss()]
  },

  integrations: [
    // the sitemap is src/pages/sitemap.xml.ts (it also lists every product)
    react(),
  ],
  adapter: vercel({
    imagesConfig: {
      sizes: IMAGE_WIDTHS,
      domains: [],
      remotePatterns: supabaseHost ? [{ protocol: 'https', hostname: supabaseHost }] : [],
      // WebP only (AVIF would double the work counted against the free allowance)
      formats: ['image/webp'],
      // uploaded photos never change (every upload gets a new name), so keep resized copies a month
      minimumCacheTTL: 2678400,
    },
  })
});
