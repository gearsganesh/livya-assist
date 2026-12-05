// -----------------------------------------------------------------------------
// LIVYA data layer: the same REST-style routes the pages have always called
// (`api('/cases/12')`), served from Supabase. Reads go straight to tables (Row
// Level Security scopes them to the signed-in user); protected writes call the
// workflow functions in supabase/migrations.
// -----------------------------------------------------------------------------
import { CONVERTED_STAGES, PIPELINE_STAGES, nextStages, type CaseStage } from '../shared';
import { supabase, DOCUMENT_BUCKET } from '../lib/supabase';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}
const fail = (status: number, message: string): never => {
  throw new ApiError(status, message);
};

type Opts = { method?: string; body?: any; form?: FormData };
type Ctx = { params: Record<string, string>; query: URLSearchParams; body: any; form?: FormData; me: Me };
type Me = { id: number; role: string; centerId: number | null; hospitalId: number | null; patientId: number | null; name: string };

// --- row helpers -------------------------------------------------------------

const camelKey = (k: string) => k.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
const snakeKey = (k: string) => k.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase());

/** snake_case row → camelCase, booleans as 1/0 (the UI's convention). Nested objects are left alone. */
function camel<T = any>(row: any): T {
  if (!row || typeof row !== 'object') return row;
  const out: any = {};
  for (const [k, v] of Object.entries(row)) out[camelKey(k)] = typeof v === 'boolean' ? (v ? 1 : 0) : v;
  return out;
}
const camelAll = (rows: any[] | null) => (rows || []).map((r) => camel(r));

/** camelCase body → snake_case columns, keeping only the allowed keys; '' becomes null. */
function pick(body: any, allowed: string[]) {
  const out: any = {};
  for (const k of allowed) {
    if (body[k] === undefined) continue;
    let v = body[k];
    if (v === '') v = null;
    out[snakeKey(k)] = v;
  }
  return out;
}
const bool = (v: any) => (v === undefined ? undefined : v === true || v === 1 || v === '1' || v === 'true');

async function q<T = any>(p: PromiseLike<{ data: T | null; error: any }>): Promise<T> {
  const { data, error } = await p;
  if (error) fail(error.code === '42501' || /permission|policy/i.test(error.message) ? 403 : 400, error.message);
  return data as T;
}
const rpc = <T = any>(fn: string, args?: Record<string, any>) => q<T>(supabase.rpc(fn, args) as any);

const byDesc = (k: string) => (a: any, b: any) => (a[k] < b[k] ? 1 : a[k] > b[k] ? -1 : b.id - a.id);
const byAsc = (k: string) => (a: any, b: any) => (a[k] < b[k] ? -1 : a[k] > b[k] ? 1 : a.id - b.id);
const isStaffRole = (r: string) => ['SUPER_ADMIN', 'CENTER_MANAGER', 'COORDINATOR', 'CONCIERGE_AGENT'].includes(r);
const requireRole = (me: Me, roles: string[]) => roles.includes(me.role) || fail(403, 'Forbidden for role ' + me.role);
const STAFF = ['SUPER_ADMIN', 'CENTER_MANAGER', 'COORDINATOR', 'CONCIERGE_AGENT'];
const MANAGERS = ['SUPER_ADMIN', 'CENTER_MANAGER'];
const isoDay = (offsetDays = 0) => new Date(Date.now() + offsetDays * 864e5).toISOString().slice(0, 10);

/** id → { name, role } for any people the caller can see on a case (staff, hospital users, patients). */
async function people(ids: (number | null | undefined)[]) {
  const uniq = Array.from(new Set(ids.filter((x): x is number => x != null)));
  const map = new Map<number, { name: string; role: string }>();
  if (!uniq.length) return map;
  const rows = await rpc<any[]>('people', { p_ids: uniq });
  for (const r of rows || []) map.set(r.id, { name: r.name, role: r.role });
  return map;
}

// --- identity ----------------------------------------------------------------

let meCache: { uid: string; me: Me } | null = null;
export function clearIdentity() {
  meCache = null;
}
async function whoami(): Promise<any> {
  return rpc('whoami');
}
async function currentMe(): Promise<Me> {
  const { data } = await supabase.auth.getSession();
  const uid = data.session?.user.id;
  if (!uid) fail(401, 'Not signed in');
  if (meCache && meCache.uid === uid) return meCache.me;
  const w = await whoami();
  if (!w?.user) fail(401, 'This email does not have a LIVYA role yet. Ask your administrator to add you.');
  const u = camel<any>(w.user);
  const me: Me = { id: u.id, role: u.role, centerId: u.centerId, hospitalId: u.hospitalId, patientId: u.patientId, name: u.name };
  meCache = { uid: uid!, me };
  return me;
}

// --- shared loaders ----------------------------------------------------------

const CASE_SELECT =
  'id, case_no, patient_id, center_id, hospital_id, coordinator_id, referrer_id, specialty, procedure, stage, priority, source, estimated_value, currency, created_at, updated_at,' +
  ' patient:patients(name, nationality, phone, preferred_language), hospital:hospitals(name), referrer:referrers(name), center:centers(name)';

async function shapeCases(rows: any[]) {
  const names = await people(rows.map((r) => r.coordinator_id));
  return rows.map((r) => {
    const { patient, hospital, referrer, center, ...rest } = r;
    return {
      ...camel(rest),
      patientName: patient?.name,
      nationality: patient?.nationality,
      patientPhone: patient?.phone,
      preferredLanguage: patient?.preferred_language,
      hospitalName: hospital?.name ?? null,
      coordinatorName: names.get(r.coordinator_id)?.name ?? null,
      referrerName: referrer?.name ?? null,
      centerName: center?.name,
    };
  });
}

async function loadCase(id: number) {
  const rows = await q<any[]>(supabase.from('cases').select(CASE_SELECT).eq('id', id));
  if (!rows.length) fail(404, 'Case not found or you do not have access to it');
  return (await shapeCases(rows))[0];
}

/** Value of a case for referral reporting: newest accepted quotation, else the estimate. */
async function caseValues(caseIds: number[]) {
  const out = new Map<number, number>();
  if (!caseIds.length) return out;
  const quotes = await q<any[]>(
    supabase.from('quotations').select('case_id, amount, created_at').eq('status', 'ACCEPTED').in('case_id', caseIds).order('created_at', { ascending: false }),
  );
  for (const qt of quotes) if (!out.has(qt.case_id)) out.set(qt.case_id, Number(qt.amount));
  return out;
}

async function shapeConcierge(rows: any[], me: Me) {
  const ids = rows.map((r) => r.id);
  const names = await people(rows.map((r) => r.assigned_agent_id));
  const costs = new Map<number, number | null>();
  if (isStaffRole(me.role) && ids.length) {
    for (const c of await q<any[]>(supabase.from('concierge_private').select('request_id, cost').in('request_id', ids))) costs.set(c.request_id, c.cost);
  }
  return rows.map((r) => {
    const { case: cs, vendor, ...rest } = r;
    const out: any = {
      ...camel(rest),
      caseNo: cs?.case_no,
      centerId: cs?.center_id,
      hospitalId: cs?.hospital_id,
      patientId: cs?.patient_id,
      patientName: cs?.patient?.name,
      assignedAgentName: names.get(r.assigned_agent_id)?.name ?? null,
      vendorName: vendor?.name ?? null,
    };
    if (isStaffRole(me.role)) out.cost = costs.get(r.id) ?? null;
    return out;
  });
}
const CONCIERGE_SELECT = '*, case:cases(case_no, center_id, hospital_id, patient_id, patient:patients(name)), vendor:vendors(name)';

const INVOICE_SELECT = '*, case:cases(case_no, center_id), hospital:hospitals(name), patient:patients(name)';
const shapeInvoice = (r: any) => {
  const { case: cs, hospital, patient, ...rest } = r;
  return { ...camel(rest), caseNo: cs?.case_no, centerId: cs?.center_id, hospitalName: hospital?.name ?? null, patientName: patient?.name ?? null };
};

async function uploadToCase(caseId: number, file: File) {
  const safe = file.name.replace(/[^\w.\- ]+/g, '_').slice(-120);
  const path = `${caseId}/${crypto.randomUUID()}-${safe}`;
  const { error } = await supabase.storage.from(DOCUMENT_BUCKET).upload(path, file, { contentType: file.type || 'application/octet-stream' });
  if (error) fail(400, `Upload failed: ${error.message}`);
  return path;
}

// --- routes ------------------------------------------------------------------

type Handler = (ctx: Ctx) => Promise<any>;
const routes: { method: string; re: RegExp; keys: string[]; h: Handler }[] = [];
function route(method: string, path: string, h: Handler) {
  const keys: string[] = [];
  const re = new RegExp('^' + path.replace(/:(\w+)/g, (_, k) => (keys.push(k), '([^/]+)')) + '$');
  routes.push({ method, re, keys, h });
}

// Auth --------------------------------------------------------------------------
route('GET', '/auth/me', async () => {
  const w = await whoami();
  if (!w?.user) fail(401, 'No LIVYA role');
  return { user: camel(w.user), center: w.center ? camel(w.center) : undefined, hospital: w.hospital ? camel(w.hospital) : undefined, patient: w.patient ? camel(w.patient) : undefined };
});
route('PATCH', '/auth/me', async ({ body }) => {
  await rpc('update_me', { p: { name: body.name, phone: body.phone, locale: body.locale } });
  clearIdentity();
  return { ok: true };
});

// Masters -----------------------------------------------------------------------
const CENTER_FIELDS = ['code', 'name', 'city', 'country', 'currency', 'phone', 'address', 'stage'];
route('GET', '/centers', async () => camelAll(await q(supabase.from('centers').select('*').order('stage').order('name'))));
route('POST', '/centers', async ({ body }) => camel(await q(supabase.from('centers').insert({ ...pick(body, CENTER_FIELDS), active: bool(body.active) ?? true }).select().single())));
route('PATCH', '/centers/:id', async ({ params, body }) =>
  camel(await q(supabase.from('centers').update({ ...pick(body, CENTER_FIELDS), ...(body.active !== undefined ? { active: bool(body.active) } : {}) }).eq('id', +params.id).select().single())),
);

const HOSPITAL_FIELDS = ['name', 'city', 'country', 'specialties', 'contactName', 'contactEmail', 'contactPhone', 'exclusivityRegion', 'mouStatus', 'mouEffectiveDate'];
route('GET', '/hospitals', async ({ me }) => {
  let query = supabase.from('hospitals').select('*').order('name');
  if (me.role === 'HOSPITAL_USER') query = query.eq('id', me.hospitalId!);
  return camelAll(await q(query));
});
route('POST', '/hospitals', async ({ body }) => camel(await q(supabase.from('hospitals').insert({ ...pick(body, HOSPITAL_FIELDS), active: bool(body.active) ?? true }).select().single())));
route('PATCH', '/hospitals/:id', async ({ params, body }) =>
  camel(await q(supabase.from('hospitals').update({ ...pick(body, HOSPITAL_FIELDS), ...(body.active !== undefined ? { active: bool(body.active) } : {}) }).eq('id', +params.id).select().single())),
);

const VENDOR_FIELDS = ['name', 'category', 'city', 'country', 'contactPhone', 'contactEmail', 'rating'];
route('GET', '/vendors', async () => camelAll(await q(supabase.from('vendors').select('*').order('category').order('name'))));
route('POST', '/vendors', async ({ body }) => camel(await q(supabase.from('vendors').insert({ ...pick(body, VENDOR_FIELDS), active: bool(body.active) ?? true }).select().single())));
route('PATCH', '/vendors/:id', async ({ params, body }) =>
  camel(await q(supabase.from('vendors').update({ ...pick(body, VENDOR_FIELDS), ...(body.active !== undefined ? { active: bool(body.active) } : {}) }).eq('id', +params.id).select().single())),
);

// Users (application profiles) ---------------------------------------------------
route('GET', '/users', async ({ me }) => {
  requireRole(me, [...MANAGERS, 'COORDINATOR']);
  const [rows, logins] = await Promise.all([
    q<any[]>(supabase.from('profiles').select('id, name, email, role, center_id, hospital_id, patient_id, phone, locale, active, created_at, auth_user_id, center:centers(name), hospital:hospitals(name)')),
    me.role === 'SUPER_ADMIN' ? rpc<any[]>('admin_user_logins') : Promise.resolve([] as any[]),
  ]);
  const byProfile = new Map((logins || []).map((l: any) => [l.profile_id, l]));
  return rows
    .map(({ center, hospital, auth_user_id, ...r }) => ({
      ...camel(r),
      centerName: center?.name ?? null,
      hospitalName: hospital?.name ?? null,
      hasSignedIn: auth_user_id ? 1 : 0,
      lastSignInAt: byProfile.get(r.id)?.last_sign_in_at ?? null,
      sessions: byProfile.get(r.id)?.sessions ?? null,
    }))
    .sort((a, b) => a.role.localeCompare(b.role) || a.name.localeCompare(b.name));
});
const saveUser = async (body: any, id?: number) => {
  const p: any = { id, name: body.name, email: body.email, role: body.role, centerId: body.centerId || null, hospitalId: body.hospitalId || null, phone: body.phone, locale: body.locale };
  if (body.active !== undefined) p.active = bool(body.active);
  const newId = await rpc<number>('save_profile', { p });
  return camel(await q(supabase.from('profiles').select('id, name, email, role, center_id, hospital_id, patient_id, phone, locale, active, created_at').eq('id', newId).single()));
};
route('POST', '/users', async ({ body }) => saveUser(body));
route('PATCH', '/users/:id', async ({ params, body }) => saveUser(body, +params.id));
// Super Admin login controls
route('POST', '/users/:id/sign-out', async ({ params }) => ({ sessions: await rpc<number>('admin_sign_out_user', { p_profile: +params.id }) }));
route('POST', '/users/:id/active', async ({ params, body }) => {
  await rpc('admin_set_user_active', { p_profile: +params.id, p_active: !!bool(body.active) });
  return { ok: true };
});
route('DELETE', '/users/:id', async ({ params }) => {
  await rpc('admin_delete_user', { p_profile: +params.id });
  return { ok: true };
});

// Patients ------------------------------------------------------------------------
const PATIENT_FIELDS = ['name', 'nationality', 'residenceCountry', 'city', 'phone', 'email', 'dob', 'gender', 'preferredLanguage', 'emergencyContact'];
route('GET', '/patients', async ({ me, query }) => {
  requireRole(me, STAFF);
  const text = (query.get('q') || '').toLowerCase();
  const referrerId = query.get('referrerId');
  const [patients, cases, logins] = await Promise.all([
    q<any[]>(supabase.from('patients').select('*, center:centers(name)').order('created_at', { ascending: false })),
    q<any[]>(supabase.from('cases').select('patient_id, referrer_id, referrer:referrers(name)')),
    q<any[]>(supabase.from('profiles').select('patient_id').eq('role', 'PATIENT')),
  ]);
  const hasLogin = new Set(logins.map((l) => l.patient_id));
  return patients
    .map(({ center, ...p }) => {
      const mine = cases.filter((c) => c.patient_id === p.id);
      const refNames = Array.from(new Set(mine.filter((c) => c.referrer?.name).map((c) => c.referrer.name))).join(',');
      return { ...camel(p), centerName: center?.name, caseCount: mine.length, hasLogin: hasLogin.has(p.id) ? 1 : 0, referrerNames: refNames || null, _refIds: mine.map((c) => c.referrer_id) };
    })
    .filter((p) => (!referrerId || p._refIds.includes(+referrerId)) && (!text || [p.name, p.phone, p.email, p.referrerNames].some((v) => String(v || '').toLowerCase().includes(text))))
    .map(({ _refIds, ...p }) => p);
});
route('GET', '/patients/:id', async ({ params }) => {
  const rows = await q<any[]>(supabase.from('patients').select('*, center:centers(name)').eq('id', +params.id));
  if (!rows.length) fail(404, 'Not found');
  const { center, ...p } = rows[0];
  const cases = await q<any[]>(supabase.from('cases').select('id, case_no, specialty, procedure, stage, created_at').eq('patient_id', p.id).order('created_at', { ascending: false }));
  const login = await q<any[]>(supabase.from('profiles').select('id').eq('patient_id', p.id));
  return { ...camel(p), centerName: center?.name, hasLogin: login.length ? 1 : 0, cases: camelAll(cases) };
});
route('POST', '/patients', async ({ me, body }) => {
  requireRole(me, STAFF);
  const row: any = pick(body, PATIENT_FIELDS);
  if (me.role === 'SUPER_ADMIN' && body.centerId) row.center_id = +body.centerId;
  const p = await q<any>(supabase.from('patients').insert(row).select().single());
  if (bool(body.appAccess) && p.email) await rpc('grant_patient_access', { p_patient: p.id });
  return camel(p);
});
route('PATCH', '/patients/:id', async ({ params, body, me }) => {
  const row: any = pick(body, PATIENT_FIELDS);
  if (me.role === 'SUPER_ADMIN' && body.centerId) row.center_id = +body.centerId;
  const p = await q<any>(supabase.from('patients').update(row).eq('id', +params.id).select().single());
  if (bool(body.appAccess) && p.email) await rpc('grant_patient_access', { p_patient: p.id });
  return camel(p);
});

/** Remove files left behind by a Super Admin delete (rows are already gone). */
async function removeFiles(paths: string[] | null) {
  if (paths?.length) await supabase.storage.from(DOCUMENT_BUCKET).remove(paths);
}
route('DELETE', '/patients/:id', async ({ params }) => {
  await removeFiles(await rpc<string[]>('admin_delete_patient', { p_patient: +params.id }));
  return { ok: true };
});

// Cases -----------------------------------------------------------------------------
route('GET', '/cases', async ({ query }) => {
  const text = (query.get('q') || '').toLowerCase();
  let qb = supabase.from('cases').select(CASE_SELECT).order('updated_at', { ascending: false });
  if (query.get('stage')) qb = qb.eq('stage', query.get('stage')!);
  if (query.get('referrerId')) qb = qb.eq('referrer_id', +query.get('referrerId')!);
  if (!query.get('includeClosed')) qb = qb.not('stage', 'in', '(CLOSED,CANCELLED)');
  const rows = await shapeCases(await q<any[]>(qb));
  return rows.filter((c) => !text || [c.patientName, c.caseNo, c.specialty, c.procedure, c.referrerName].some((v) => String(v || '').toLowerCase().includes(text)));
});
route('POST', '/cases', async ({ body }) => loadCase(await rpc<number>('create_case', { p: body })));

route('GET', '/cases/:id', async ({ params, me }) => {
  const id = +params.id;
  const c = await loadCase(id);
  const patient = me.role === 'PATIENT';
  const hospital = me.role === 'HOSPITAL_USER';
  const staff = isStaffRole(me.role);
  const [priv, events, documents, quotations, appointments, itineraries, concierge, invoices, tasks] = await Promise.all([
    staff ? q<any[]>(supabase.from('case_private').select('notes').eq('case_id', id)) : Promise.resolve([]),
    q<any[]>(supabase.from('case_events').select('*').eq('case_id', id).order('created_at', { ascending: false }).order('id', { ascending: false })),
    q<any[]>(supabase.from('documents').select('*').eq('case_id', id).order('created_at', { ascending: false })),
    q<any[]>(supabase.from('quotations').select('*, hospital:hospitals(name), document:documents(file_name, mime_type, storage_path)').eq('case_id', id).order('created_at', { ascending: false })),
    q<any[]>(supabase.from('appointments').select('*').eq('case_id', id).order('starts_at')),
    q<any[]>(supabase.from('itineraries').select('*').eq('case_id', id)),
    hospital ? Promise.resolve([]) : q<any[]>(supabase.from('concierge_requests').select(CONCIERGE_SELECT).eq('case_id', id).order('created_at', { ascending: false })),
    q<any[]>(supabase.from('invoices').select('*').eq('case_id', id).order('created_at', { ascending: false })),
    staff ? q<any[]>(supabase.from('tasks').select('*').eq('case_id', id)) : Promise.resolve([]),
  ]);
  const names = await people([...events.map((e) => e.actor_id), ...documents.map((d) => d.uploaded_by), ...tasks.map((t) => t.assignee_id)]);
  return {
    ...c,
    notes: staff ? priv[0]?.notes ?? null : undefined,
    allowedNextStages: nextStages(c.stage as CaseStage),
    events: events.map((e) => ({ ...camel(e), actorName: names.get(e.actor_id)?.name ?? null })),
    documents: documents.map((d) => ({ ...camel(d), uploadedByName: names.get(d.uploaded_by)?.name })),
    quotations: quotations.map(({ hospital: h, document: d, ...qt }) => ({ ...camel(qt), hospitalName: h?.name, documentName: d?.file_name || null, documentType: d?.mime_type || null })),
    appointments: camelAll(appointments),
    itinerary: itineraries[0] ? camel(itineraries[0]) : undefined,
    concierge: await shapeConcierge(concierge, me),
    invoices: camelAll(invoices),
    tasks: tasks.map((t) => ({ ...camel(t), assigneeName: names.get(t.assignee_id)?.name ?? null })),
  };
});

const CASE_FIELDS = ['hospitalId', 'coordinatorId', 'referrerId', 'specialty', 'procedure', 'priority', 'source', 'estimatedValue', 'currency'];
route('PATCH', '/cases/:id', async ({ params, body, me }) => {
  requireRole(me, STAFF);
  const id = +params.id;
  const patch = pick(body, CASE_FIELDS);
  if (Object.keys(patch).length) await q(supabase.from('cases').update(patch).eq('id', id).select('id').single());
  if (body.notes !== undefined) await q(supabase.from('case_private').upsert({ case_id: id, notes: body.notes || null }).select('case_id'));
  return loadCase(id);
});
route('DELETE', '/cases/:id', async ({ params }) => {
  await removeFiles(await rpc<string[]>('admin_delete_case', { p_case: +params.id }));
  return { ok: true };
});
route('POST', '/cases/:id/move', async ({ params, body }) => {
  await rpc('admin_move_case', { p_case: +params.id, p_center: +body.centerId, p_move_patient: !!bool(body.movePatient) });
  return loadCase(+params.id);
});
route('POST', '/cases/:id/stage', async ({ params, body }) => {
  await rpc('transition_case', { p_case: +params.id, p_stage: body.stage, p_note: body.note || null });
  return loadCase(+params.id);
});
route('POST', '/cases/:id/notes', async ({ params, body }) => {
  if (!String(body.message || '').trim()) fail(400, 'Write a note first');
  await q(supabase.from('case_events').insert({ case_id: +params.id, type: 'NOTE', message: body.message }).select('id'));
  return { ok: true };
});
route('POST', '/cases/:id/documents', async ({ params, form }) => {
  const caseId = +params.id;
  const file = form?.get('file');
  if (!(file instanceof File)) fail(400, 'Choose a file to upload');
  const f = file as File;
  if (f.size > 25 * 1024 * 1024) fail(400, 'Files must be 25 MB or smaller');
  const path = await uploadToCase(caseId, f);
  return camel(
    await q(
      supabase
        .from('documents')
        .insert({
          case_id: caseId,
          category: (form!.get('category') as string) || 'OTHER',
          file_name: f.name,
          mime_type: f.type || null,
          size: f.size,
          storage_path: path,
          visible_to_patient: form!.get('visibleToPatient') !== 'false',
          visible_to_hospital: form!.get('visibleToHospital') !== 'false',
        })
        .select()
        .single(),
    ),
  );
});
route('DELETE', '/cases/:id/documents/:docId', async ({ params }) => {
  const doc = await q<any>(supabase.from('documents').select('id, storage_path').eq('id', +params.docId).eq('case_id', +params.id).single());
  await q(supabase.from('documents').delete().eq('id', doc.id).select('id'));
  await supabase.storage.from(DOCUMENT_BUCKET).remove([doc.storage_path]);
  return { ok: true };
});

route('POST', '/cases/:id/quotations', async ({ params, body, form }) => {
  const caseId = +params.id;
  const p: any = { ...(body || {}) };
  let file: File | null = null;
  if (form) {
    form.forEach((v, k) => {
      if (k === 'file' && v instanceof File) file = v;
      else p[k] = v;
    });
    if (typeof p.lineItems === 'string') p.lineItems = JSON.parse(p.lineItems || '[]');
  }
  if (file) {
    const f = file as File;
    if (!['application/pdf', 'image/jpeg', 'image/png'].includes(f.type)) fail(400, 'Quotation attachment must be a PDF or JPG/PNG image');
    const path = await uploadToCase(caseId, f);
    const doc = await q<any>(
      supabase
        .from('documents')
        .insert({ case_id: caseId, category: 'HOSPITAL_QUOTATION', file_name: f.name, mime_type: f.type, size: f.size, storage_path: path, visible_to_patient: true, visible_to_hospital: true })
        .select('id')
        .single(),
    );
    p.documentId = doc.id;
  }
  const id = await rpc<number>('add_quotation', { p_case: caseId, p });
  return camel(await q(supabase.from('quotations').select('*').eq('id', id).single()));
});
route('PATCH', '/cases/:id/quotations/:qid', async ({ params, body }) => {
  if (body.status) await rpc('set_quotation_status', { p_quote: +params.qid, p_status: body.status });
  return camel(await q(supabase.from('quotations').select('*').eq('id', +params.qid).single()));
});

const APPT_FIELDS = ['type', 'title', 'startsAt', 'endsAt', 'location', 'doctor', 'status', 'notes'];
route('POST', '/cases/:id/appointments', async ({ params, body }) =>
  camel(await q(supabase.from('appointments').insert({ status: 'SCHEDULED', ...pick(body, APPT_FIELDS), case_id: +params.id }).select().single())),
);
route('PATCH', '/cases/:id/appointments/:aid', async ({ params, body }) =>
  camel(await q(supabase.from('appointments').update(pick(body, APPT_FIELDS)).eq('id', +params.aid).eq('case_id', +params.id).select().single())),
);
route('PUT', '/cases/:id/itinerary', async ({ params, body }) => {
  await rpc('save_itinerary', { p_case: +params.id, p: body });
  return camel(await q(supabase.from('itineraries').select('*').eq('case_id', +params.id).single()));
});

route('GET', '/cases/:id/messages', async ({ params }) => {
  const rows = await q<any[]>(supabase.from('messages').select('*').eq('case_id', +params.id).order('created_at').order('id'));
  const names = await people(rows.map((m) => m.sender_id));
  return rows.map((m) => ({ ...camel(m), senderName: names.get(m.sender_id)?.name, senderRole: names.get(m.sender_id)?.role }));
});
route('POST', '/cases/:id/messages', async ({ params, body, me }) => {
  if (!String(body.body || '').trim()) fail(400, 'Write a message first');
  const m = await q<any>(supabase.from('messages').insert({ case_id: +params.id, body: body.body }).select().single());
  return { ...camel(m), senderName: me.name, senderRole: me.role };
});

route('POST', '/cases/:id/invoices/commission', async ({ params, body }) => {
  const id = await rpc<number>('create_commission_invoice', { p_case: +params.id, p_gross: +body.grossAmount, p_due: body.dueDate || null });
  return camel(await q(supabase.from('invoices').select('*').eq('id', id).single()));
});

// Concierge ---------------------------------------------------------------------------
route('GET', '/concierge', async ({ me, query }) => {
  if (me.role === 'HOSPITAL_USER') return [];
  let qb = supabase.from('concierge_requests').select(CONCIERGE_SELECT);
  if (query.get('status')) qb = qb.eq('status', query.get('status')!);
  if (query.get('mine') === '1') qb = qb.eq('assigned_agent_id', me.id);
  if (!query.get('includeDone')) qb = qb.not('status', 'in', '(DELIVERED,CANCELLED)');
  const rows = await shapeConcierge(await q<any[]>(qb), me);
  return rows.sort((a, b) => String(a.scheduledAt || a.createdAt).localeCompare(String(b.scheduledAt || b.createdAt)));
});
const loadConcierge = async (id: number, me: Me) => (await shapeConcierge(await q<any[]>(supabase.from('concierge_requests').select(CONCIERGE_SELECT).eq('id', id)), me))[0];
route('POST', '/concierge', async ({ body, me }) => loadConcierge(await rpc<number>('create_concierge', { p: body }), me));
route('PATCH', '/concierge/:id', async ({ params, body, me }) => {
  await rpc('update_concierge', { p_id: +params.id, p: body });
  return loadConcierge(+params.id, me);
});

// Billing -----------------------------------------------------------------------------
route('GET', '/billing/invoices', async ({ query }) => {
  let qb = supabase.from('invoices').select(INVOICE_SELECT).order('created_at', { ascending: false });
  if (query.get('status')) qb = qb.eq('status', query.get('status')!);
  if (query.get('type')) qb = qb.eq('type', query.get('type')!);
  return (await q<any[]>(qb)).map(shapeInvoice);
});
route('POST', '/billing/invoices/:id/payments', async ({ params, body }) => {
  await rpc('record_payment', { p_invoice: +params.id, p_amount: +body.amount });
  return shapeInvoice(await q(supabase.from('invoices').select(INVOICE_SELECT).eq('id', +params.id).single()));
});
route('GET', '/billing/commission-slabs', async () => rpc('commission_slabs'));
route('POST', '/billing/invoices/:id/void', async ({ params, body }) => {
  await rpc('admin_void_invoice', { p_invoice: +params.id, p_reason: body.reason || null });
  return shapeInvoice(await q(supabase.from('invoices').select(INVOICE_SELECT).eq('id', +params.id).single()));
});

// Super Admin: delete single records and read the audit log ----------------------------------
const ADMIN_ENTITIES = ['quotation', 'appointment', 'concierge', 'invoice', 'task', 'message', 'event', 'center', 'hospital', 'vendor', 'referrer'];
route('DELETE', '/admin/:entity/:id', async ({ params, me }) => {
  requireRole(me, ['SUPER_ADMIN']);
  if (!ADMIN_ENTITIES.includes(params.entity)) fail(400, 'Unknown record type');
  await rpc('admin_delete', { p_entity: params.entity, p_id: +params.id });
  return { ok: true };
});
route('GET', '/admin/audit', async ({ me }) => {
  requireRole(me, ['SUPER_ADMIN']);
  return camelAll(await q(supabase.from('admin_audit').select('*').order('created_at', { ascending: false }).limit(500)));
});

// Tasks -----------------------------------------------------------------------------------
const loadTasks = async (filter?: (qb: any) => any) => {
  let qb: any = supabase.from('tasks').select('*, case:cases(case_no, center_id)');
  if (filter) qb = filter(qb);
  const rows = await q<any[]>(qb);
  const names = await people(rows.map((t) => t.assignee_id));
  return rows.map(({ case: cs, ...t }) => ({ ...camel(t), assigneeName: names.get(t.assignee_id)?.name ?? null, caseNo: cs?.case_no ?? null, centerId: cs?.center_id ?? null }));
};
route('GET', '/tasks', async ({ me, query }) => {
  requireRole(me, STAFF);
  const rows = await loadTasks((qb) => {
    if (query.get('mine') === '1') qb = qb.eq('assignee_id', me.id);
    if (!query.get('includeDone')) qb = qb.in('status', ['OPEN', 'IN_PROGRESS']);
    return qb;
  });
  return rows.sort((a, b) => String(a.dueAt || '9999').localeCompare(String(b.dueAt || '9999')) || a.id - b.id);
});
const TASK_FIELDS = ['caseId', 'title', 'details', 'assigneeId', 'dueAt', 'status'];
route('POST', '/tasks', async ({ me, body }) => {
  requireRole(me, STAFF);
  const t = await q<any>(supabase.from('tasks').insert({ status: 'OPEN', ...pick(body, TASK_FIELDS) }).select('id').single());
  return (await loadTasks((qb) => qb.eq('id', t.id)))[0];
});
route('PATCH', '/tasks/:id', async ({ params, body }) => {
  await q(supabase.from('tasks').update(pick(body, TASK_FIELDS)).eq('id', +params.id).select('id').single());
  return (await loadTasks((qb) => qb.eq('id', +params.id)))[0];
});

// Referral network --------------------------------------------------------------------------
const REFERRER_FIELDS = ['name', 'type', 'organization', 'specialty', 'city', 'country', 'phone', 'email', 'notes'];
async function visibleCasesForReferrals() {
  const cases = await q<any[]>(supabase.from('cases').select('id, case_no, referrer_id, stage, specialty, procedure, created_at, currency, estimated_value, patient:patients(name), hospital:hospitals(name)'));
  const values = await caseValues(cases.filter((c) => CONVERTED_STAGES.includes(c.stage)).map((c) => c.id));
  return cases.map((c) => ({ ...c, value: values.get(c.id) ?? Number(c.estimated_value ?? 0), converted: CONVERTED_STAGES.includes(c.stage) }));
}
route('GET', '/referrers', async ({ me, query }) => {
  requireRole(me, STAFF);
  const text = (query.get('q') || '').toLowerCase();
  let qb = supabase.from('referrers').select('*, center:centers(name)');
  if (!query.get('includeInactive')) qb = qb.eq('active', true);
  if (query.get('type')) qb = qb.eq('type', query.get('type')!);
  const [refs, cases] = await Promise.all([q<any[]>(qb), visibleCasesForReferrals()]);
  return refs
    .filter((r) => !text || [r.name, r.organization, r.city, r.specialty].some((v) => String(v || '').toLowerCase().includes(text)))
    .map(({ center, ...r }) => {
      const mine = cases.filter((c) => c.referrer_id === r.id);
      const conv = mine.filter((c) => c.converted);
      return { ...camel(r), centerName: center?.name ?? null, totalPatients: mine.length, convertedPatients: conv.length, convertedValue: conv.reduce((s, c) => s + c.value, 0) };
    })
    .sort((a, b) => b.totalPatients - a.totalPatients || a.name.localeCompare(b.name));
});
route('POST', '/referrers', async ({ me, body }) => {
  requireRole(me, STAFF);
  const row: any = pick(body, REFERRER_FIELDS);
  if (me.role === 'SUPER_ADMIN' && body.centerId) row.center_id = +body.centerId;
  return camel(await q(supabase.from('referrers').insert(row).select().single()));
});
route('PATCH', '/referrers/:id', async ({ params, body }) => {
  const row: any = pick(body, REFERRER_FIELDS);
  if (body.active !== undefined) row.active = bool(body.active);
  return camel(await q(supabase.from('referrers').update(row).eq('id', +params.id).select().single()));
});
route('GET', '/referrers/report/summary', async ({ me, query }) => {
  requireRole(me, STAFF);
  const group = query.get('group') === 'year' ? 'year' : 'month';
  const year = query.get('year');
  const from = query.get('from');
  const to = query.get('to');
  const referrerId = query.get('referrerId');
  const type = query.get('type');
  const [refs, cases, invoices] = await Promise.all([
    q<any[]>(supabase.from('referrers').select('id, name, type, organization')),
    visibleCasesForReferrals(),
    q<any[]>(supabase.from('invoices').select('case_id, type, amount, status').neq('status', 'VOID')),
  ]);
  const refById = new Map(refs.map((r) => [r.id, r]));
  const period = (c: any) => (group === 'year' ? c.created_at.slice(0, 4) : c.created_at.slice(0, 7));
  const rows = new Map<string, any>();
  for (const c of cases) {
    const r = c.referrer_id && refById.get(c.referrer_id);
    if (!r) continue;
    if ((year && c.created_at.slice(0, 4) !== year) || (from && c.created_at < from) || (to && c.created_at.slice(0, 10) > to) || (referrerId && c.referrer_id !== +referrerId) || (type && r.type !== type)) continue;
    const key = `${r.id}|${period(c)}`;
    const row = rows.get(key) || { referrerId: r.id, referrerName: r.name, referrerType: r.type, organization: r.organization, period: period(c), patients: 0, converted: 0, convertedValue: 0, commission: 0, concierge: 0 };
    row.patients++;
    if (c.converted) {
      row.converted++;
      row.convertedValue += c.value;
    }
    for (const inv of invoices.filter((i) => i.case_id === c.id)) inv.type === 'HOSPITAL_COMMISSION' ? (row.commission += Number(inv.amount)) : (row.concierge += Number(inv.amount));
    rows.set(key, row);
  }
  return Array.from(rows.values())
    .map((r) => ({ ...r, conversionPct: r.patients ? Math.round((r.converted / r.patients) * 1000) / 10 : 0, totalBusiness: r.convertedValue + r.concierge }))
    .sort((a, b) => b.period.localeCompare(a.period) || b.convertedValue - a.convertedValue || a.referrerName.localeCompare(b.referrerName));
});
route('GET', '/referrers/:id', async ({ me, params }) => {
  requireRole(me, STAFF);
  const rows = await q<any[]>(supabase.from('referrers').select('*, center:centers(name)').eq('id', +params.id));
  if (!rows.length) fail(404, 'Not found');
  const { center, ...r } = rows[0];
  const cases = (await visibleCasesForReferrals()).filter((c) => c.referrer_id === r.id);
  return {
    ...camel(r),
    centerName: center?.name ?? null,
    cases: cases
      .map((c) => ({ id: c.id, caseNo: c.case_no, stage: c.stage, specialty: c.specialty, procedure: c.procedure, createdAt: c.created_at, currency: c.currency, patientName: c.patient?.name, hospitalName: c.hospital?.name ?? null, value: c.value }))
      .sort(byDesc('createdAt')),
  };
});

// Dashboard ------------------------------------------------------------------------------------
route('GET', '/dashboard', async ({ me }) => {
  requireRole(me, STAFF);
  const [cases, invoices, itineraries, concierge, centers, hospitals] = await Promise.all([
    q<any[]>(supabase.from('cases').select('id, center_id, hospital_id, stage, created_at')),
    q<any[]>(supabase.from('invoices').select('case_id, type, status, amount, paid_amount, gross_amount, hospital_id')),
    q<any[]>(supabase.from('itineraries').select('case_id, departure_date')),
    q<any[]>(supabase.from('concierge_requests').select('case_id, status')),
    q<any[]>(supabase.from('centers').select('id, name, active').eq('active', true)),
    q<any[]>(supabase.from('hospitals').select('id, name, active').eq('active', true)),
  ]);
  const open = (c: any) => !['CLOSED', 'CANCELLED'].includes(c.stage);
  const caseCenter = new Map(cases.map((c) => [c.id, c.center_id]));
  const commission = invoices.filter((i) => i.type === 'HOSPITAL_COMMISSION');
  const since30 = new Date(Date.now() - 30 * 864e5).toISOString();
  const today = isoDay(0);
  const in7 = isoDay(7);
  const myCenters = centers.filter((c) => me.role === 'SUPER_ADMIN' || c.id === me.centerId);
  return {
    activeCases: cases.filter(open).length,
    newEnquiries30d: cases.filter((c) => c.created_at >= since30).length,
    inTreatment: cases.filter((c) => c.stage === 'IN_TREATMENT').length,
    arrivalsNext7d: itineraries.filter((i) => i.departure_date && i.departure_date >= today && i.departure_date <= in7).length,
    conciergeOpen: concierge.filter((r) => !['DELIVERED', 'CANCELLED'].includes(r.status)).length,
    commissionDue: commission.filter((i) => ['DUE', 'PARTIAL'].includes(i.status)).reduce((s, i) => s + Number(i.amount) - Number(i.paid_amount), 0),
    commissionCollected: commission.reduce((s, i) => s + Number(i.paid_amount), 0),
    conciergeRevenue: invoices.filter((i) => i.type !== 'HOSPITAL_COMMISSION' && i.status !== 'VOID').reduce((s, i) => s + Number(i.amount), 0),
    pipeline: PIPELINE_STAGES.map((stage) => ({ stage, count: cases.filter((c) => c.stage === stage).length })),
    byCenter: myCenters
      .sort((a, b) => a.id - b.id)
      .map((ct) => ({
        centerId: ct.id,
        centerName: ct.name,
        cases: cases.filter((c) => c.center_id === ct.id && open(c)).length,
        revenue: invoices.filter((i) => caseCenter.get(i.case_id) === ct.id && i.status !== 'VOID').reduce((s, i) => s + Number(i.amount), 0),
      })),
    byHospital: hospitals
      .map((h) => ({
        hospitalId: h.id,
        hospitalName: h.name,
        cases: cases.filter((c) => c.hospital_id === h.id).length,
        gross: commission.filter((i) => i.hospital_id === h.id).reduce((s, i) => s + Number(i.gross_amount), 0),
      }))
      .sort((a, b) => b.cases - a.cases || a.hospitalName.localeCompare(b.hospitalName)),
  };
});
route('GET', '/dashboard/agenda', async () => {
  const yesterday = isoDay(-1);
  const cases = await q<any[]>(supabase.from('cases').select('id, case_no, patient:patients(name)').not('stage', 'in', '(CLOSED,CANCELLED)'));
  const ids = cases.map((c) => c.id);
  const byId = new Map(cases.map((c) => [c.id, c]));
  if (!ids.length) return { arrivals: [], appointments: [] };
  const [itins, appts] = await Promise.all([
    q<any[]>(supabase.from('itineraries').select('*').in('case_id', ids).gte('departure_date', yesterday).order('departure_date').limit(20)),
    q<any[]>(supabase.from('appointments').select('*').in('case_id', ids).gte('starts_at', yesterday).in('status', ['SCHEDULED', 'CONFIRMED']).order('starts_at').limit(20)),
  ]);
  return {
    arrivals: itins.map((i) => {
      const c = byId.get(i.case_id);
      return { caseId: i.case_id, caseNo: c?.case_no, patientName: c?.patient?.name, departureDate: i.departure_date, arrivalCity: i.arrival_city, outboundFlight: i.outbound_flight, hotelName: i.hotel_name };
    }),
    appointments: appts.map((a) => ({ ...camel(a), caseNo: byId.get(a.case_id)?.case_no, patientName: byId.get(a.case_id)?.patient?.name })).sort(byAsc('startsAt')),
  };
});

// --- dispatcher -----------------------------------------------------------------------------

export async function supabaseFetch(path: string, opts: Opts = {}): Promise<{ ok: boolean; status: number; data: any }> {
  const method = opts.method || (opts.body || opts.form ? 'POST' : 'GET');
  const [pathname, search] = path.split('?');
  for (const r of routes) {
    if (r.method !== method) continue;
    const m = pathname.match(r.re);
    if (!m) continue;
    try {
      const me = await currentMe();
      const params: Record<string, string> = {};
      r.keys.forEach((k, i) => (params[k] = decodeURIComponent(m[i + 1])));
      const data = await r.h({ params, query: new URLSearchParams(search || ''), body: opts.body || {}, form: opts.form, me });
      return { ok: true, status: 200, data: data ?? {} };
    } catch (e: any) {
      return { ok: false, status: e instanceof ApiError ? e.status : 500, data: { error: e?.message || 'Something went wrong' } };
    }
  }
  return { ok: false, status: 404, data: { error: `No route ${method} ${pathname}` } };
}

/** Open a stored case document in a new tab through a short-lived signed URL. */
export async function openStoredDocument(storagePath: string) {
  const win = window.open('', '_blank');
  const { data, error } = await supabase.storage.from(DOCUMENT_BUCKET).createSignedUrl(storagePath, 120);
  if (error || !data) {
    win?.close();
    throw new Error(error?.message || 'Could not open the document');
  }
  if (win) win.location.href = data.signedUrl;
  else window.location.href = data.signedUrl;
}
