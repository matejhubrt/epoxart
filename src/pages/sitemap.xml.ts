import type { APIRoute } from "astro";
import { getSiteData } from "../lib/data";
import { SITE_URL } from "../lib/site";

export const prerender = false;

// public pages; the cart, the order form and the admin stay out (they are noindex too)
const PAGES = [
  "/",
  "/produkty",
  "/vyroba-na-miru",
  "/galerie",
  "/o-nas",
  "/kontakt",
  "/caste-dotazy",
  "/doprava-a-platba",
  "/obchodni-podminky",
  "/ochrana-osobnich-udaju",
];

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

/** Sitemap with every public page and every visible product, always without a trailing slash. */
export const GET: APIRoute = async () => {
  const { products, content } = await getSiteData();
  const paths = [
    ...PAGES,
    ...(content.categories.hidden.includes("kuchyne") ? [] : ["/produkty/kuchyne"]),
    ...products.map((p) => `/produkty/${p.slug}`),
  ];
  const urls = [...new Set(paths)].map((p) => `  <url><loc>${esc(new URL(p, SITE_URL).toString())}</loc></url>`);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
  return new Response(xml, {
    headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, s-maxage=3600" },
  });
};
