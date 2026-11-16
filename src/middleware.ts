import { defineMiddleware } from "astro:middleware";

// pages that differ per visitor or must always be fresh
const NO_SHARED_CACHE = ["/admin", "/kosik", "/objednavka", "/api"];

/**
 * Public pages look the same for every visitor (the owner's editor is switched on later,
 * in the browser), so Vercel may keep a copy for a minute and serve it to everyone, refreshing
 * it in the background. An edit in the admin therefore shows on the site within about a minute.
 */
export const onRequest = defineMiddleware(async (context, next) => {
  const response = await next();
  const path = context.url.pathname;
  if (
    context.request.method === "GET" &&
    response.status === 200 &&
    (response.headers.get("content-type") ?? "").includes("text/html") &&
    !response.headers.has("cache-control") &&
    !NO_SHARED_CACHE.some((p) => path === p || path.startsWith(`${p}/`))
  ) {
    response.headers.set("Cache-Control", "public, max-age=0, s-maxage=60, stale-while-revalidate=300");
  }
  return response;
});
