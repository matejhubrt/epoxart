import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Server-only database client with the service role key: it bypasses row-level security, so it
 * is used only for orders (which visitors can neither read nor write directly).
 * The key lives only in the environment variable SUPABASE_SERVICE_ROLE_KEY (Vercel), never in
 * the browser bundle: import this file only from src/pages/api or page frontmatter.
 */
function env(name: string): string | undefined {
  const v = process.env[name] ?? (import.meta.env as Record<string, string | undefined>)[name];
  return v && v.trim() !== "" ? v.trim() : undefined;
}

let client: SupabaseClient | null = null;

export function getSupabaseAdmin(): SupabaseClient | null {
  const url = env("PUBLIC_SUPABASE_URL");
  const key = env("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return null;
  if (!client) client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return client;
}
