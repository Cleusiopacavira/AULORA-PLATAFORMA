import { createBrowserClient } from "@supabase/ssr";
import { getSupabaseEnv } from "./env";
import { SUPABASE_COOKIE_OPTIONS } from "./cookies";

export function createClient() {
  const { url, key } = getSupabaseEnv();
  return createBrowserClient(url, key, { cookieOptions: SUPABASE_COOKIE_OPTIONS });
}