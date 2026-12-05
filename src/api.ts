import { supabaseFetch, openStoredDocument } from './data/server';
import { supabase } from './lib/supabase';

/**
 * All screens call `api('/cases/12')`-style routes. They are served by the Supabase data layer in
 * src/data/server.ts, which reads through Row Level Security and writes through the workflow functions.
 */
export async function api<T = any>(path: string, opts: { method?: string; body?: any; form?: FormData } = {}): Promise<T> {
  const r = await supabaseFetch(path, opts);
  if (r.status === 401 && !path.startsWith('/auth/')) {
    await supabase.auth.signOut();
    window.location.href = '/login';
  }
  if (!r.ok) throw new Error(r.data.error || `HTTP ${r.status}`);
  return r.data as T;
}

/** Open a case document (or a quotation's attachment) from private storage. */
export async function openDocument(_caseId: number, doc: { id: number; fileName: string; storagePath?: string; category?: string }, _context: string[] = []) {
  try {
    let path = doc.storagePath;
    if (!path) {
      const { data, error } = await supabase.from('documents').select('storage_path').eq('id', doc.id).single();
      if (error || !data) throw new Error('Document not found or not shared with you');
      path = data.storage_path;
    }
    await openStoredDocument(path!);
  } catch (e: any) {
    alert(e.message || 'Could not open the document');
  }
}
