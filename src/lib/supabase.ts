import { createClient } from '@supabase/supabase-js';

// The publishable key is safe in the browser: Row Level Security decides what each signed-in user can read or write.
const url = import.meta.env.VITE_SUPABASE_URL || 'https://jvuwgfqywrildzkxgpfp.supabase.co';
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_9itH2NCXKnhaWuJmFgOmcw_vXUOUsrt';

export const supabase = createClient(url, key, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

export const DOCUMENT_BUCKET = 'case-documents';
