import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Supabase browser client. Only the public URL + anon key are ever used in
 * client code; all data access is protected by Row Level Security, and the
 * service role key must never appear here.
 */

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(url && anonKey);

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!client) {
    client = createClient(url as string, anonKey as string, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    });
  }
  return client;
}

export const IMAGE_BUCKET = "vehicle-images";
