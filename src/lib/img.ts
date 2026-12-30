import { IMAGE_WIDTHS, SITE_URL } from "./site";

/**
 * Photos live in Supabase storage in one size. On the live site Vercel's image optimizer
 * serves them resized (and as WebP) for the width actually needed; locally, and for photos
 * from anywhere else, the original address is used unchanged.
 *
 * Every <img> that uses these also gets a fallback: if the optimizer ever refuses (for example
 * when the free monthly allowance runs out it answers 402), the browser switches to the original.
 */
const STORAGE = `${(import.meta.env.PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "")}/storage/v1/object/public/`;

/**
 * Photos added with the code live in public/foto and are stored in the database by their full
 * address. Pages ask for them by path, so they also work locally before a deploy.
 */
const OWN_PHOTOS = `${SITE_URL}/foto/`;
const pathOf = (src: string) => (src.startsWith(OWN_PHOTOS) ? src.slice(SITE_URL.length) : src);

export function canOptimize(src: string | null | undefined): src is string {
  if (!import.meta.env.PROD || !src) return false;
  return src.startsWith(OWN_PHOTOS) || Boolean(import.meta.env.PUBLIC_SUPABASE_URL && src.startsWith(STORAGE));
}

export function imgUrl(src: string, width: number): string {
  if (!canOptimize(src)) return pathOf(src);
  const w = IMAGE_WIDTHS.find((x) => x >= width) ?? IMAGE_WIDTHS[IMAGE_WIDTHS.length - 1];
  return `/_vercel/image?url=${encodeURIComponent(pathOf(src))}&w=${w}&q=75`;
}

/** srcset with every allowed width up to `max` (no srcset when the photo cannot be optimized). */
export function imgSrcset(src: string, max = 1920): string | undefined {
  if (!canOptimize(src)) return undefined;
  return IMAGE_WIDTHS.filter((w) => w <= max)
    .map((w) => `${imgUrl(src, w)} ${w}w`)
    .join(", ");
}

/** Inline handler for Astro markup: on error drop the optimized versions and load the original. */
export const IMG_FALLBACK =
  "if(this.dataset.src&&this.src!==this.dataset.src){this.removeAttribute('srcset');this.src=this.dataset.src}";

/** Same fallback for React components. */
export function onImgError(e: { currentTarget: HTMLImageElement }) {
  const img = e.currentTarget;
  const original = img.dataset.src;
  if (original && img.src !== original) {
    img.removeAttribute("srcset");
    img.src = original;
  }
}

/**
 * Everything an <img> needs: src (a sensible default width), srcset, sizes and the original
 * address for the fallback. `width` is the width the photo is shown at on the widest screen.
 */
export function imgProps(src: string, sizes: string, width = 960) {
  const srcset = imgSrcset(src);
  return {
    src: imgUrl(src, width),
    srcset,
    sizes: srcset ? sizes : undefined,
    "data-src": src,
  };
}

/** imgProps for React (which spells the attribute srcSet). */
export function imgPropsReact(src: string, sizes: string, width = 960) {
  const { srcset, ...rest } = imgProps(src, sizes, width);
  return { ...rest, srcSet: srcset };
}
