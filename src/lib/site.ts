/**
 * Single source of truth for the site's public URL.
 * Update this the day a custom domain (e.g. https://epoxart.cz) is attached —
 * astro.config.mjs, the sitemap, canonical links and Open Graph tags all read from here.
 */
export const SITE_URL = "https://www.epoxart.cz";

export const SITE_NAME = "EpoxArt";

/** Widths the Vercel image optimizer may produce (astro.config.mjs) and that srcset uses (lib/img.ts). */
export const IMAGE_WIDTHS = [320, 480, 640, 960, 1280, 1920];

/** JSON for <script type="application/ld+json">; "<" is escaped so owner-written text cannot end the script. */
export function jsonLdString(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
