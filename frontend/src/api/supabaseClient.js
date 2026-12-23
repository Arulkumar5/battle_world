/**
 * Optional browser-safe Supabase REST helper for React frontend.
 *
 * SECURITY:
 * - Only set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in frontend .env.
 * - NEVER put SUPABASE_SECRET_KEY or service_role keys in any VITE_* variable!
 */

const SUPABASE_URL = (import.meta.env?.VITE_SUPABASE_URL || "").replace(/\/+$/, "");
const SUPABASE_PUBLISHABLE_KEY = (import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY || "").trim();

export function isSupabaseConfigured() {
  return Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY);
}

function buildHeaders() {
  const headers = {
    apikey: SUPABASE_PUBLISHABLE_KEY,
    "Content-Type": "application/json",
  };
  // Only attach Authorization: Bearer for legacy JWT anon keys (eyJ...).
  if (SUPABASE_PUBLISHABLE_KEY.startsWith("eyJ")) {
    headers.Authorization = `Bearer ${SUPABASE_PUBLISHABLE_KEY}`;
  }
  return headers;
}

export async function fetchSupabaseStructures() {
  if (!isSupabaseConfigured()) {
    throw new Error("Supabase frontend keys are not configured (set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY).");
  }
  const res = await fetch(`${SUPABASE_URL}/rest/v1/anatomy_structures?select=*`, {
    headers: buildHeaders(),
  });
  if (!res.ok) {
    throw new Error(`Supabase fetch failed (HTTP ${res.status})`);
  }
  return res.json();
}
