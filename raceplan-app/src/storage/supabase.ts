import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

/**
 * Null when the two env vars are missing, so the app still runs offline and in tests.
 * Both values ship in the browser bundle. Never put a secret or service_role key here.
 */
export const supabase = url && key ? createClient(url, key) : null;
