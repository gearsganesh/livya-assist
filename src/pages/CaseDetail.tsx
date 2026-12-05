import { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  APPOINTMENT_STATUSES,
  APPOINTMENT_TYPES,
  CASE_PRIORITIES,
  CONCIERGE_STATUSES,
  CONCIERGE_TYPES,
  DOCUMENT_CATEGORIES,
  PIPELINE_STAGES,
  fmtMoney,
} from '@shared';
import { api, openDocument } from '../api';
import { useAuth, isStaff, isManager, isSuper } from '../auth';
import { InvoiceAdmin } from './Billing';
import { useT, label } from '../i18n';
import { Field, Modal, Select, StageBadge, StatusBadge, Tabs, deleteRecord, enumOptions, fmtDate, fmtDateTime, useAction } from '../components/ui';

export function CaseDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { t } = useT();
  const { user } = useAuth();
  const [c, setC] = useState<any>(null);
  const [tab, setTab] = useState('overview');
  const [err, setErr] = useState('');
  const staff = isStaff(user);
  const patient = user?.role === 'PATIENT';
  const hospital = user?.role === 'HOSPITAL_USER';

  const load = () => api(`/cases/${id}`).then(setC).catch((e) => setErr(e.message));
  useEffect(() => {
    load();
  }, [id]);
  if (err) return <div className="empty error">{err}</div>;
  if (!c) return <div className="empty">Loading…</div>;

  const tabs = [
    { id: 'overview', label: t('overview') },
    { id: 'timeline', label: t('timeline'), count: c.events.length },
    { id: 'documents', label: t('documents'), count: c.documents.length },
    { id: 'quotations', label: t('quotations'), count: c.quotations.length },
    { id: 'appointments', label: t('appointments'), count: c.appointments.length },
    { id: 'travel', label: t('itinerary') },
    ...(!hospital ? [{ id: 'concierge', label: t('concierge'), count: c.concierge.length }] : []),
    { id: 'billing', label: t('billing'), count: c.invoices.length },
    { id: 'messages', label: t('messages') },
  ];

  return (
    <>
      <div className="topbar">
        <div>
          <div className="row">
            <button className="btn ghost sm" onClick={() => nav(-1)}>
              ← Back
            </button>
            <span className="muted small">{c.caseNo}</span>
            <StageBadge stage={c.stage} />
            <StatusBadge status={c.priority} />
          </div>
          <h1 style={{ marginTop: 4 }}>
            {c.patientName} — {c.specialty}
            {c.procedure ? ` · ${c.procedure}` : ''}
          </h1>
          <div className="muted">
            {c.centerName} · {c.hospitalName || 'No hospital yet'} · {t('coordinator')}: {c.coordinatorName || '—'}{staff && c.referrerName ? ` · Referred by ${c.referrerName}` : ''}
          </div>
        </div>
        <div className="stack" style={{ alignItems: 'flex-end' }}>
          {(staff || hospital) && <StageActions c={c} onChange={load} />}
          {isSuper(user) && <CaseAdmin c={c} onChange={load} onDeleted={() => nav('/cases')} />}
        </div>
      </div>

      {patient && <Journey stage={c.stage} />}

      <Tabs tabs={tabs} active={tab} onChange={setTab} />
      {tab === 'overview' && <Overview c={c} reload={load} />}
      {tab === 'timeline' && <Timeline c={c} reload={load} />}
      {tab === 'documents' && <Documents c={c} reload={load} />}
      {tab === 'quotations' && <Quotations c={c} reload={load} />}
      {tab === 'appointments' && <Appointments c={c} reload={load} />}
      {tab === 'travel' && <Travel c={c} reload={load} />}
      {tab === 'concierge' && <ConciergeTab c={c} reload={load} />}
      {tab === 'billing' && <BillingTab c={c} reload={load} />}
      {tab === 'messages' && <Messages caseId={c.id} />}
    </>
  );
}

// --- Super Admin: move or delete the whole case ---------------------------------
function CaseAdmin({ c, onChange, onDeleted }: { c: any; onChange: () => void; onDeleted: () => void }) {
  const { t } = useT();
  const [move, setMove] = useState<{ centerId: string; movePatient: boolean } | null>(null);
  const [centers, setCenters] = useState<any[]>([]);
  const { busy, error, run } = useAction();
  useEffect(() => {
    if (move) api('/centers').then(setCenters);
  }, [!!move]);
  return (
    <div className="actions">
      <button className="btn sm" onClick={() => setMove({ centerId: '', movePatient: true })}>Move center</button>
      <button className="btn sm danger" onClick={() => deleteRecord(`/cases/${c.id}`, `case ${c.caseNo} with all its documents, quotations, appointments, concierge requests, invoices and messages`, onDeleted, 'DELETE')}>Delete case</button>
      {move && (
        <Modal title={`Move ${c.caseNo}`} onClose={() => setMove(null)} footer={<><button className="btn" onClick={() => setMove(null)}>{t('cancel')}</button><button className="btn primary" disabled={busy || !move.centerId} onClick={() => run(() => api(`/cases/${c.id}/move`, { body: { centerId: +move.centerId, movePatient: move.movePatient } })).then(() => { setMove(null); onChange(); })}>{t('save')}</button></>}>
          <div className="form-grid">
            <Field label="New center" full><Select value={move.centerId} onChange={(v) => setMove({ ...move, centerId: v })} placeholder="Select…" options={centers.filter((x) => x.id !== c.centerId).map((x) => ({ value: x.id, label: x.name }))} /></Field>
            <Field label="Patient" full><label className="small"><input type="checkbox" checked={move.movePatient} onChange={(e) => setMove({ ...move, movePatient: e.target.checked })} /> Move the patient to the same center</label></Field>
          </div>
          <div className="small muted">The case number keeps its original center code.</div>
          {error && <div className="error">{error}</div>}
        </Modal>
      )}
    </div>
  );
}

// --- Journey stepper (patient view) ----------------------------------------
function Journey({ stage }: { stage: string }) {
  const idx = PIPELINE_STAGES.indexOf(stage as any);
  return (
    <div className="card" style={{ marginBottom: 14 }}>
      <div className="stepper">
        {PIPELINE_STAGES.map((s, i) => (
          <div key={s} className={`step ${i < idx ? 'done' : i === idx ? 'now' : ''}`}>
            {label(s)}
          </div>
        ))}
      </div>
    </div>
  );
}

// --- Stage actions -------------------------------------------------------------
function StageActions({ c, onChange }: { c: any; onChange: () => void }) {
  const { t } = useT();
  const [note, setNote] = useState('');
  const [target, setTarget] = useState<string | null>(null);
  const { busy, error, run } = useAction();
  const { user } = useAuth();
  const [other, setOther] = useState('');
  const options: string[] = c.allowedNextStages;
  const anyStage = isSuper(user) ? [...PIPELINE_STAGES, 'CANCELLED'].filter((s) => s !== c.stage && !options.includes(s)) : [];
  if (!options.length && !anyStage.length) return null;
  return (
    <div className="actions">
      {options.map((s) => (
        <button key={s} className={`btn sm ${s === 'CANCELLED' ? 'danger' : 'primary'}`} onClick={() => setTarget(s)}>
          {t('moveTo')} {label(s)}
        </button>
      ))}
      {anyStage.length > 0 && (
        <Select value={other} onChange={(v) => { setOther(''); if (v) setTarget(v); }} placeholder="Override stage…" options={anyStage.map((s) => ({ value: s, label: label(s) }))} />
      )}
      {target && (
        <Modal
          title={`${t('moveTo')} ${label(target)}`}
          onClose={() => setTarget(null)}
          footer={
            <>
              <button className="btn" onClick={() => setTarget(null)}>{t('cancel')}</button>
              <button className="btn primary" disabled={busy} onClick={() => run(() => api(`/cases/${c.id}/stage`, { body: { stage: target, note } })).then(() => { setTarget(null); onChange(); })}>
                {t('save')}
              </button>
            </>
          }
        >
          <Field label="Note (optional)">
            <textarea value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          {error && <div className="error">{error}</div>}
        </Modal>
      )}
    </div>
  );
}

// --- Overview ----------------------------------------------------------------
function Overview({ c, reload }: { c: any; reload: () => void }) {
  const { t } = useT();
  const { user } = useAuth();
  const [edit, setEdit] = useState(false);
  const [hospitals, setHospitals] = useState<any[]>([]);
  const [team, setTeam] = useState<any[]>([]);
  const [referrers, setReferrers] = useState<any[]>([]);
  const [f, setF] = useState<any>({});
  const { busy, error, run } = useAction();
  const staff = isStaff(user);
  useEffect(() => {
    if (edit) {
      api('/hospitals').then(setHospitals);
      api('/referrers').then(setReferrers).catch(() => {});
      if (user?.role !== 'CONCIERGE_AGENT') api('/users').then((u) => setTeam(u.filter((x: any) => ['COORDINATOR', 'CENTER_MANAGER'].includes(x.role)))).catch(() => {});
      setF({ specialty: c.specialty, procedure: c.procedure || '', hospitalId: c.hospitalId || '', coordinatorId: c.coordinatorId || '', referrerId: c.referrerId || '', priority: c.priority, estimatedValue: c.estimatedValue || '', notes: c.notes || '' });
    }
  }, [edit]);
  const next = c.appointments.find((a: any) => ['SCHEDULED', 'CONFIRMED'].includes(a.status));
  const openConcierge = c.concierge.filter((r: any) => !['DELIVERED', 'CANCELLED'].includes(r.status));
  const due = c.invoices.filter((i: any) => ['DUE', 'PARTIAL'].includes(i.status)).reduce((s: number, i: any) => s + i.amount - i.paidAmount, 0);
  return (
    <div className="grid cols-3">
      <div className="card">
        <h2>
          {t('patient')}
          {staff && (
            <button className="btn sm ghost" onClick={() => setEdit(true)}>
              Edit case
            </button>
          )}
        </h2>
        <div className="stack small">
          <div><b>{c.patientName}</b> · {c.nationality || ''}</div>
          <div className="muted">{c.patientPhone}</div>
          <div>Preferred language: <b>{c.preferredLanguage === 'ar' ? 'Arabic' : 'English'}</b></div>
          <div>Source: {label(c.source)}{staff && c.referrerName ? <> · Referred by <b>{c.referrerName}</b></> : null}</div>
          <div>Estimated value: <b>{fmtMoney(c.estimatedValue, c.currency)}</b></div>
          {staff && c.notes && <div className="muted" style={{ whiteSpace: 'pre-wrap' }}>{c.notes}</div>}
        </div>
      </div>
      <div className="card">
        <h2>Next up</h2>
        <div className="stack small">
          {next ? (
            <div>
              <b>{next.title}</b>
              <div className="muted">{fmtDateTime(next.startsAt)} · {next.doctor || next.location || ''}</div>
            </div>
          ) : (
            <div className="muted">No upcoming appointment.</div>
          )}
          {c.itinerary?.departureDate && (
            <div>
              ✈ Departs <b>{fmtDate(c.itinerary.departureDate)}</b> {c.itinerary.outboundFlight ? `(${c.itinerary.outboundFlight})` : ''} · Visa: <StatusBadge status={c.itinerary.visaStatus} />
            </div>
          )}
          {c.itinerary?.hotelName && <div>🏨 {c.itinerary.hotelName}</div>}
          {openConcierge.length > 0 && <div>{openConcierge.length} open concierge request(s)</div>}
          {c.tasks?.length > 0 && <div>{c.tasks.filter((x: any) => x.status !== 'DONE').length} open task(s)</div>}
        </div>
      </div>
      <div className="card">
        <h2>{t('billing')}</h2>
        <div className="stack small">
          <div>Outstanding: <b>{fmtMoney(due, c.currency)}</b></div>
          {c.quotations.find((q: any) => q.status === 'ACCEPTED') && (
            <div>Accepted quotation: <b>{fmtMoney(c.quotations.find((q: any) => q.status === 'ACCEPTED').amount, c.currency)}</b></div>
          )}
          {c.invoices.slice(0, 3).map((i: any) => (
            <div key={i.id} className="row between">
              <span>{i.invoiceNo} · {label(i.type)}</span>
              <span className="row">
                {fmtMoney(i.amount, i.currency)} <StatusBadge status={i.status} />
              </span>
            </div>
          ))}
        </div>
      </div>

      {edit && (
        <Modal
          title="Edit case"
          onClose={() => setEdit(false)}
          footer={
            <>
              <button className="btn" onClick={() => setEdit(false)}>{t('cancel')}</button>
              <button
                className="btn primary"
                disabled={busy}
                onClick={() =>
                  run(() =>
                    api(`/cases/${c.id}`, {
                      method: 'PATCH',
                      body: { ...f, hospitalId: f.hospitalId ? +f.hospitalId : null, coordinatorId: f.coordinatorId ? +f.coordinatorId : null, referrerId: f.referrerId ? +f.referrerId : null, estimatedValue: f.estimatedValue ? +f.estimatedValue : null },
                    }),
                  ).then(() => { setEdit(false); reload(); })
                }
              >
                {t('save')}
              </button>
            </>
          }
        >
          <div className="form-grid">
            <Field label={t('specialty')}><input value={f.specialty} onChange={(e) => setF({ ...f, specialty: e.target.value })} /></Field>
            <Field label={t('procedure')}><input value={f.procedure} onChange={(e) => setF({ ...f, procedure: e.target.value })} /></Field>
            <Field label={t('hospital')}><Select value={f.hospitalId} onChange={(v) => setF({ ...f, hospitalId: v })} placeholder="Not referred" options={hospitals.map((h) => ({ value: h.id, label: h.name }))} /></Field>
            <Field label={t('coordinator')}><Select value={f.coordinatorId} onChange={(v) => setF({ ...f, coordinatorId: v })} placeholder="Unassigned" options={team.map((u) => ({ value: u.id, label: u.name }))} /></Field>
            <Field label="Referred by"><Select value={f.referrerId} onChange={(v) => setF({ ...f, referrerId: v })} placeholder="No referrer" options={referrers.map((r) => ({ value: r.id, label: r.name }))} /></Field>
            <Field label={t('priority')}><Select value={f.priority} onChange={(v) => setF({ ...f, priority: v })} options={enumOptions(CASE_PRIORITIES)} /></Field>
            <Field label="Estimated value"><input type="number" value={f.estimatedValue} onChange={(e) => setF({ ...f, estimatedValue: e.target.value })} /></Field>
            <Field label="Notes" full><textarea value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
          </div>
          {error && <div className="error">{error}</div>}
        </Modal>
      )}
    </div>
  );
}

// --- Timeline ----------------------------------------------------------------
function Timeline({ c, reload }: { c: any; reload: () => void }) {
  const { t } = useT();
  const { user } = useAuth();
  const superUser = isSuper(user);
  const [note, setNote] = useState('');
  return (
    <div className="card">
      <div className="row" style={{ marginBottom: 12 }}>
        <input className="input" style={{ flex: 1 }} placeholder={t('addNote') + '…'} value={note} onChange={(e) => setNote(e.target.value)} />
        <button className="btn primary sm" disabled={!note} onClick={() => api(`/cases/${c.id}/notes`, { body: { message: note } }).then(() => { setNote(''); reload(); })}>
          {t('addNote')}
        </button>
      </div>
      <ul className="timeline">
        {c.events.map((e: any) => (
          <li key={e.id}>
            <span className="dot" />
            <div>
              <span className="badge muted" style={{ marginInlineEnd: 6 }}>{label(e.type)}</span>
              {e.message}
              <div className="when">
                {fmtDateTime(e.createdAt)} · {e.actorName || 'system'}
                {superUser && <a href="#" className="muted" style={{ marginInlineStart: 8 }} onClick={(ev) => { ev.preventDefault(); deleteRecord(`/admin/event/${e.id}`, 'this timeline entry', reload); }}>delete</a>}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

// --- Documents ---------------------------------------------------------------
function Documents({ c, reload }: { c: any; reload: () => void }) {
  const { t } = useT();
  const { user } = useAuth();
  const fileRef = useRef<HTMLInputElement>(null);
  const hospital = user?.role === 'HOSPITAL_USER';
  const patientUser = user?.role === 'PATIENT';
  const [category, setCategory] = useState(hospital ? 'HOSPITAL_QUOTATION' : 'MEDICAL_REPORT');
  const [visP, setVisP] = useState(true);
  const [visH, setVisH] = useState(true);
  const { busy, error, run } = useAction();
  const upload = () =>
    run(async () => {
      const file = fileRef.current?.files?.[0];
      if (!file) return;
      const form = new FormData();
      form.append('file', file);
      form.append('category', category);
      form.append('visibleToPatient', String(visP));
      form.append('visibleToHospital', String(visH));
      await api(`/cases/${c.id}/documents`, { form });
      if (fileRef.current) fileRef.current.value = '';
      reload();
    });
  return (
    <div className="card">
      {hospital && (
        <div className="small muted" style={{ marginBottom: 8 }}>
          Share your formal quotation PDF, patient-education material, pre-op instructions and post-op care sheets here — the patient and the LIVYA coordinator will see them immediately.
        </div>
      )}
      {patientUser && <div className="small muted" style={{ marginBottom: 8 }}>Upload your reports, passport copy or insurance for your coordinator. Documents from your hospital appear here too.</div>}
      <div className="row" style={{ marginBottom: 12 }}>
        <input type="file" ref={fileRef} />
        <Select
          value={category}
          onChange={setCategory}
          options={enumOptions(
            hospital
              ? ['HOSPITAL_QUOTATION', 'PATIENT_EDUCATION', 'PRE_OP_INSTRUCTIONS', 'POST_OP_CARE', 'MEDICAL_REPORT', 'DISCHARGE_SUMMARY', 'INVOICE', 'OTHER']
              : patientUser
                ? ['MEDICAL_REPORT', 'IMAGING', 'PRESCRIPTION', 'PASSPORT', 'INSURANCE', 'OTHER']
                : DOCUMENT_CATEGORIES,
          )}
        />
        {isStaff(user) && (
          <>
            <label className="small"><input type="checkbox" checked={visP} onChange={(e) => setVisP(e.target.checked)} /> Patient can see</label>
            <label className="small"><input type="checkbox" checked={visH} onChange={(e) => setVisH(e.target.checked)} /> Hospital can see</label>
          </>
        )}
        {hospital && <label className="small"><input type="checkbox" checked={visP} onChange={(e) => setVisP(e.target.checked)} /> Patient can see</label>}
        <button className="btn primary sm" disabled={busy} onClick={upload}>{t('upload')}</button>
      </div>
      {error && <div className="error">{error}</div>}
      <table className="tbl">
        <thead><tr><th>File</th><th>Category</th><th>Uploaded by</th><th>Date</th><th></th></tr></thead>
        <tbody>
          {c.documents.map((d: any) => (
            <tr key={d.id}>
              <td><a href="#" onClick={(e) => { e.preventDefault(); openDocument(c.id, d, [`Patient: ${c.patientName}`, `Uploaded by ${d.uploadedByName || ''}`]); }}>{d.fileName}</a><div className="small muted">{d.size ? `${Math.round(d.size / 1024)} KB` : ''}</div></td>
              <td><StatusBadge status={d.category} /></td>
              <td>{d.uploadedByName}</td>
              <td className="small muted">{fmtDateTime(d.createdAt)}</td>
              <td>
                {user?.role === 'SUPER_ADMIN' && (
                  <button className="btn sm danger" onClick={() => confirm('Delete document?') && api(`/cases/${c.id}/documents/${d.id}`, { method: 'DELETE' }).then(reload)}>Delete</button>
                )}
              </td>
            </tr>
          ))}
          {c.documents.length === 0 && <tr><td colSpan={5} className="empty">No documents yet.</td></tr>}
        </tbody>
      </table>
      {user?.role !== 'SUPER_ADMIN' && <div className="small muted" style={{ marginTop: 8 }}>Deleting documents requires Super Admin approval (LIVYA SOP).</div>}
    </div>
  );
}

// --- Quotations --------------------------------------------------------------
function Quotations({ c, reload }: { c: any; reload: () => void }) {
  const { t } = useT();
  const { user } = useAuth();
  const [show, setShow] = useState(false);
  const [f, setF] = useState<any>({ reference: '', amount: '', validUntil: '', notes: '', lines: [{ description: '', amount: '' }] });
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState('');
  const { busy, error, run, setError } = useAction();
  const canAdd = isStaff(user) || user?.role === 'HOSPITAL_USER';
  const canDecide = isStaff(user);
  const submit = () =>
    run(async () => {
      const lineItems = f.lines.filter((l: any) => l.description).map((l: any) => ({ description: l.description, amount: +l.amount || 0 }));
      const amount = f.amount ? +f.amount : lineItems.reduce((s: number, l: any) => s + l.amount, 0);
      if (!(amount > 0)) throw new Error('Enter the quotation total (or line items that add up to it).');
      const file = fileRef.current?.files?.[0];
      if (file && !['application/pdf', 'image/jpeg', 'image/png'].includes(file.type)) throw new Error('The attachment must be a PDF or JPG/PNG image.');
      // Multipart so the hospital's PDF/JPG quotation travels with the figures.
      const form = new FormData();
      form.append('reference', f.reference);
      form.append('amount', String(amount));
      form.append('lineItems', JSON.stringify(lineItems));
      if (f.validUntil) form.append('validUntil', f.validUntil);
      form.append('notes', f.notes);
      form.append('status', 'SENT');
      if (file) form.append('file', file);
      await api(`/cases/${c.id}/quotations`, { form });
      setShow(false);
      setFileName('');
      reload();
    });
  return (
    <div className="card">
      <h2>
        {t('quotations')}
        {canAdd && <button className="btn primary sm" onClick={() => setShow(true)}>+ Add quotation</button>}
      </h2>
      {user?.role === 'HOSPITAL_USER' && (
        <div className="small muted" style={{ marginBottom: 8 }}>
          Upload your quotation as a PDF or JPG and enter the total; line items are optional. It reaches the LIVYA coordinator and the patient straight away.
        </div>
      )}
      {c.quotations.map((q: any) => (
        <div key={q.id} className="card" style={{ marginTop: 10 }}>
          <div className="row between">
            <div>
              <b>{q.hospitalName}</b> <span className="muted small">{q.reference}</span>
              <div className="small muted">{fmtDate(q.createdAt)}{q.validUntil ? ` · valid until ${fmtDate(q.validUntil)}` : ''}</div>
            </div>
            <div className="row">
              <b style={{ fontSize: 18 }}>{fmtMoney(q.amount, q.currency)}</b>
              <StatusBadge status={q.status} />
              {isSuper(user) && <button className="btn sm danger" onClick={() => deleteRecord(`/admin/quotation/${q.id}`, `quotation ${q.reference || ''} from ${q.hospitalName}`, reload)}>Delete</button>}
              {canDecide && q.status === 'SENT' && (
                <>
                  <button className="btn sm primary" onClick={() => api(`/cases/${c.id}/quotations/${q.id}`, { method: 'PATCH', body: { status: 'ACCEPTED' } }).then(reload)}>Accept</button>
                  <button className="btn sm danger" onClick={() => api(`/cases/${c.id}/quotations/${q.id}`, { method: 'PATCH', body: { status: 'REJECTED' } }).then(reload)}>Reject</button>
                </>
              )}
            </div>
          </div>
          {q.lineItems?.length > 0 && (
            <table className="tbl small" style={{ marginTop: 8 }}>
              <tbody>
                {q.lineItems.map((l: any, i: number) => (
                  <tr key={i}><td>{l.description}</td><td className="num">{fmtMoney(l.amount, q.currency)}</td></tr>
                ))}
              </tbody>
            </table>
          )}
          {q.documentId && (
            <div className="small" style={{ marginTop: 8 }}>
              <a href="#" onClick={(e) => { e.preventDefault(); openDocument(c.id, { id: q.documentId, fileName: q.documentName || 'quotation.pdf', category: 'HOSPITAL_QUOTATION' }, [`${q.hospitalName} - ${q.reference || ''}`, `Total ${fmtMoney(q.amount, q.currency)}`]); }}>
                {q.documentType === 'application/pdf' ? '📄' : '🖼'} {q.documentName || 'Quotation attachment'}
              </a>
              <span className="muted"> · {q.documentType === 'application/pdf' ? 'PDF' : 'Image'} — also listed under Documents</span>
            </div>
          )}
          {q.notes && <div className="small muted" style={{ marginTop: 6 }}>{q.notes}</div>}
        </div>
      ))}
      {c.quotations.length === 0 && <div className="empty">No quotations yet.</div>}
      {show && (
        <Modal title="Add quotation" onClose={() => { setShow(false); setError(null); }} footer={<><button className="btn" onClick={() => setShow(false)}>{t('cancel')}</button><button className="btn primary" disabled={busy} onClick={submit}>{t('save')}</button></>}>
          <div className="form-grid">
            <Field label="Quotation document (PDF or JPG/PNG)" full>
              <div className="row">
                <input type="file" ref={fileRef} accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png" onChange={(e) => setFileName(e.target.files?.[0]?.name || '')} />
                {fileName && <span className="small muted">{fileName}</span>}
              </div>
            </Field>
            <Field label="Reference"><input value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} /></Field>
            <Field label="Valid until"><input type="date" value={f.validUntil} onChange={(e) => setF({ ...f, validUntil: e.target.value })} /></Field>
            <Field label="Line items (optional)" full>
              {f.lines.map((l: any, i: number) => (
                <div className="row" key={i} style={{ marginBottom: 6 }}>
                  <input className="input" style={{ flex: 2 }} placeholder="Description" value={l.description} onChange={(e) => { const lines = [...f.lines]; lines[i] = { ...l, description: e.target.value }; setF({ ...f, lines }); }} />
                  <input className="input" style={{ flex: 1 }} type="number" placeholder="Amount" value={l.amount} onChange={(e) => { const lines = [...f.lines]; lines[i] = { ...l, amount: e.target.value }; setF({ ...f, lines }); }} />
                </div>
              ))}
              <button className="btn sm" onClick={() => setF({ ...f, lines: [...f.lines, { description: '', amount: '' }] })}>+ line</button>
            </Field>
            <Field label="Total (AED) — blank = sum of lines"><input type="number" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
            <Field label="Notes" full><textarea value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
          </div>
          {error && <div className="error">{error}</div>}
        </Modal>
      )}
    </div>
  );
}

// --- Appointments ------------------------------------------------------------
function Appointments({ c, reload }: { c: any; reload: () => void }) {
  const { t } = useT();
  const { user } = useAuth();
  const [show, setShow] = useState(false);
  const [f, setF] = useState<any>({ type: 'CONSULTATION', title: '', startsAt: '', location: '', doctor: '', notes: '' });
  const { busy, error, run } = useAction();
  const canEdit = isStaff(user) || user?.role === 'HOSPITAL_USER';
  return (
    <div className="card">
      <h2>
        {t('appointments')}
        {canEdit && <button className="btn primary sm" onClick={() => setShow(true)}>+ Schedule</button>}
      </h2>
      <table className="tbl">
        <thead><tr><th>When</th><th>Type</th><th>Title</th><th>Doctor / location</th><th>Status</th><th></th></tr></thead>
        <tbody>
          {c.appointments.map((a: any) => (
            <tr key={a.id}>
              <td>{fmtDateTime(a.startsAt)}</td>
              <td><StatusBadge status={a.type} /></td>
              <td>{a.title}{a.notes && <div className="small muted">{a.notes}</div>}</td>
              <td>{a.doctor}{a.location ? <div className="small muted">{a.location}</div> : null}</td>
              <td><StatusBadge status={a.status} /></td>
              <td>
                <div className="row" style={{ gap: 4 }}>
                  {canEdit && (
                    <Select value={a.status} onChange={(v) => api(`/cases/${c.id}/appointments/${a.id}`, { method: 'PATCH', body: { status: v } }).then(reload)} options={enumOptions(APPOINTMENT_STATUSES)} />
                  )}
                  {isSuper(user) && <button className="btn sm danger" onClick={() => deleteRecord(`/admin/appointment/${a.id}`, `appointment "${a.title}"`, reload)}>Delete</button>}
                </div>
              </td>
            </tr>
          ))}
          {c.appointments.length === 0 && <tr><td colSpan={6} className="empty">No appointments.</td></tr>}
        </tbody>
      </table>
      {show && (
        <Modal title="Schedule appointment" onClose={() => setShow(false)} footer={<><button className="btn" onClick={() => setShow(false)}>{t('cancel')}</button><button className="btn primary" disabled={busy || !f.title || !f.startsAt} onClick={() => run(() => api(`/cases/${c.id}/appointments`, { body: { ...f, startsAt: f.startsAt.replace('T', ' ') } })).then(() => { setShow(false); reload(); })}>{t('save')}</button></>}>
          <div className="form-grid">
            <Field label="Type"><Select value={f.type} onChange={(v) => setF({ ...f, type: v })} options={enumOptions(APPOINTMENT_TYPES)} /></Field>
            <Field label="Date & time"><input type="datetime-local" value={f.startsAt} onChange={(e) => setF({ ...f, startsAt: e.target.value })} /></Field>
            <Field label="Title" full><input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
            <Field label="Doctor"><input value={f.doctor} onChange={(e) => setF({ ...f, doctor: e.target.value })} /></Field>
            <Field label="Location"><input value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} /></Field>
            <Field label="Notes" full><textarea value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
          </div>
          {error && <div className="error">{error}</div>}
        </Modal>
      )}
    </div>
  );
}

// --- Travel / itinerary ------------------------------------------------------
function Travel({ c, reload }: { c: any; reload: () => void }) {
  const { t } = useT();
  const { user } = useAuth();
  const it = c.itinerary || {};
  const [f, setF] = useState<any>({ ...it });
  const { busy, error, run } = useAction();
  const canEdit = isStaff(user);
  const fields: [string, string, string?][] = [
    ['departureCity', 'From'], ['arrivalCity', 'To'], ['departureDate', 'Departure date', 'date'], ['returnDate', 'Return date', 'date'],
    ['outboundFlight', 'Outbound flight'], ['returnFlight', 'Return flight'], ['hotelName', 'Hotel'], ['hotelCheckIn', 'Check-in', 'date'], ['hotelCheckOut', 'Check-out', 'date'], ['attendants', 'Attendants', 'number'],
  ];
  if (!canEdit)
    return (
      <>
        <div className="grid cols-3">
          <div className="card">
            <h2>✈ Flights</h2>
            <div className="stack small">
              <div>{it.departureCity && it.arrivalCity ? `${it.departureCity} → ${it.arrivalCity}` : 'Route to be confirmed'}</div>
              <div>Departure: <b>{fmtDate(it.departureDate)}</b>{it.outboundFlight ? ` · ${it.outboundFlight}` : ''}</div>
              <div>Return: <b>{fmtDate(it.returnDate)}</b>{it.returnFlight ? ` · ${it.returnFlight}` : ''}</div>
              <div>Attendants: {it.attendants ?? 0}</div>
            </div>
            <TravelDocs c={c} categories={['FLIGHT_TICKET']} empty="Tickets will appear here once booked." />
          </div>
          <div className="card">
            <h2>🏨 Hotel</h2>
            <div className="stack small">
              <div><b>{it.hotelName || 'To be confirmed'}</b></div>
              <div>Check-in: {fmtDate(it.hotelCheckIn)} · Check-out: {fmtDate(it.hotelCheckOut)}</div>
            </div>
            <TravelDocs c={c} categories={['HOTEL_BOOKING']} empty="Hotel voucher will appear here once confirmed." />
          </div>
          <div className="card">
            <h2>🛂 Visa</h2>
            <div className="stack small">
              <div><StatusBadge status={it.visaStatus || 'PENDING'} /></div>
              {it.notes && <div className="muted">{it.notes}</div>}
            </div>
            <TravelDocs c={c} categories={['VISA', 'PASSPORT', 'INSURANCE']} empty="Visa and travel insurance documents will appear here." />
          </div>
        </div>
        <div className="small muted" style={{ marginTop: 10 }}>Tap a document to download it. All travel documents are also listed under Documents.</div>
      </>
    );
  return (
    <div className="card">
      <div className="grid cols-3" style={{ marginBottom: 14 }}>
        <div><h3>✈ Tickets</h3><TravelDocs c={c} categories={['FLIGHT_TICKET']} empty="No tickets uploaded — add them under Documents → Flight ticket." /></div>
        <div><h3>🏨 Hotel vouchers</h3><TravelDocs c={c} categories={['HOTEL_BOOKING']} empty="No hotel booking uploaded." /></div>
        <div><h3>🛂 Visa & insurance</h3><TravelDocs c={c} categories={['VISA', 'PASSPORT', 'INSURANCE']} empty="No visa / insurance documents uploaded." /></div>
      </div>
      <div className="form-grid">
        {fields.map(([k, l, type]) => (
          <Field key={k} label={l}><input type={type || 'text'} value={f[k] ?? ''} onChange={(e) => setF({ ...f, [k]: type === 'number' ? +e.target.value : e.target.value })} /></Field>
        ))}
        <Field label="Visa status"><Select value={f.visaStatus || 'PENDING'} onChange={(v) => setF({ ...f, visaStatus: v })} options={enumOptions(['NOT_REQUIRED', 'PENDING', 'APPLIED', 'APPROVED', 'REJECTED'])} /></Field>
        <Field label="Notes" full><textarea value={f.notes || ''} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
      </div>
      {error && <div className="error">{error}</div>}
      <div className="row" style={{ marginTop: 12 }}>
        <button className="btn primary" disabled={busy} onClick={() => run(() => { const { id, caseId, updatedAt, ...body } = f; Object.keys(body).forEach((k) => body[k] == null && delete body[k]); return api(`/cases/${c.id}/itinerary`, { method: 'PUT', body }); }).then(reload)}>{t('save')}</button>
      </div>
    </div>
  );
}

/** Documents of the given categories, as download links (patient-visible ones only reach the patient — the API filters). */
function TravelDocs({ c, categories, empty }: { c: any; categories: string[]; empty: string }) {
  const docs = c.documents.filter((d: any) => categories.includes(d.category));
  if (docs.length === 0) return <div className="small muted" style={{ marginTop: 8 }}>{empty}</div>;
  return (
    <div className="stack" style={{ marginTop: 10 }}>
      {docs.map((d: any) => (
        <a key={d.id} href="#" className="row between" style={{ padding: '8px 10px', border: '1px solid var(--line)', borderRadius: 8, background: '#fff' }} onClick={(e) => { e.preventDefault(); openDocument(c.id, d, [`Patient: ${c.patientName}`, `Issued ${fmtDate(d.createdAt)}`]); }}>
          <span>{d.mimeType?.startsWith('image/') ? '🖼' : '📄'} <b>{d.fileName}</b></span>
          <span className="small muted">{label(d.category)} · Download ⬇</span>
        </a>
      ))}
    </div>
  );
}

// --- Concierge tab -------------------------------------------------------------
export function ConciergeForm({ caseId, onDone, onClose }: { caseId: number; onDone: () => void; onClose: () => void }) {
  const { t } = useT();
  const { user } = useAuth();
  const [vendors, setVendors] = useState<any[]>([]);
  const [agents, setAgents] = useState<any[]>([]);
  const [f, setF] = useState<any>({ type: 'HOTEL', title: '', details: '', vendorId: '', assignedAgentId: '', price: '', cost: '', scheduledAt: '' });
  const { busy, error, run } = useAction();
  const staff = isStaff(user);
  useEffect(() => {
    if (staff) {
      api('/vendors').then(setVendors);
      if (user?.role !== 'CONCIERGE_AGENT') api('/users').then((u) => setAgents(u.filter((x: any) => ['CONCIERGE_AGENT', 'COORDINATOR'].includes(x.role)))).catch(() => {});
    }
  }, []);
  return (
    <Modal title={t('newRequest')} onClose={onClose} footer={<><button className="btn" onClick={onClose}>{t('cancel')}</button><button className="btn primary" disabled={busy || !f.title} onClick={() => run(() => api('/concierge', { body: { caseId, type: f.type, title: f.title, details: f.details, vendorId: f.vendorId ? +f.vendorId : null, assignedAgentId: f.assignedAgentId ? +f.assignedAgentId : null, price: f.price ? +f.price : null, cost: f.cost ? +f.cost : null, scheduledAt: f.scheduledAt ? f.scheduledAt.replace('T', ' ') : null } })).then(() => { onDone(); onClose(); })}>{t('save')}</button></>}>
      <div className="form-grid">
        <Field label="Service"><Select value={f.type} onChange={(v) => setF({ ...f, type: v })} options={enumOptions(CONCIERGE_TYPES)} /></Field>
        <Field label="When"><input type="datetime-local" value={f.scheduledAt} onChange={(e) => setF({ ...f, scheduledAt: e.target.value })} /></Field>
        <Field label="Title" full><input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="e.g. Hotel — 5 nights near hospital" /></Field>
        <Field label="Details" full><textarea value={f.details} onChange={(e) => setF({ ...f, details: e.target.value })} /></Field>
        {staff && (
          <>
            <Field label="Vendor"><Select value={f.vendorId} onChange={(v) => setF({ ...f, vendorId: v })} placeholder="Choose later" options={vendors.filter((v) => v.category === f.type || f.type === 'OTHER').map((v) => ({ value: v.id, label: `${v.name} (${v.city})` }))} /></Field>
            <Field label="Assign to"><Select value={f.assignedAgentId} onChange={(v) => setF({ ...f, assignedAgentId: v })} placeholder="Unassigned" options={agents.map((a) => ({ value: a.id, label: a.name }))} /></Field>
            <Field label="Price to patient (AED)"><input type="number" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></Field>
            <Field label="Vendor cost (blank = 70% of price)"><input type="number" value={f.cost} onChange={(e) => setF({ ...f, cost: e.target.value })} /></Field>
          </>
        )}
      </div>
      {error && <div className="error">{error}</div>}
    </Modal>
  );
}

function ConciergeTab({ c, reload }: { c: any; reload: () => void }) {
  const { t } = useT();
  const { user } = useAuth();
  const [show, setShow] = useState(false);
  const staff = isStaff(user);
  return (
    <div className="card">
      <h2>
        {t('concierge')}
        <button className="btn primary sm" onClick={() => setShow(true)}>+ {t('newRequest')}</button>
      </h2>
      <table className="tbl">
        <thead><tr><th>Service</th><th>Request</th><th>When</th><th>Vendor</th>{staff && <th>Agent</th>}<th className="num">Price</th>{staff && <th className="num">Margin</th>}<th>Status</th></tr></thead>
        <tbody>
          {c.concierge.map((r: any) => (
            <tr key={r.id}>
              <td><StatusBadge status={r.type} /></td>
              <td>{r.title}{r.details && <div className="small muted">{r.details}</div>}</td>
              <td className="small">{fmtDateTime(r.scheduledAt)}</td>
              <td className="small">{r.vendorName || '—'}</td>
              {staff && <td className="small">{r.assignedAgentName || '—'}</td>}
              <td className="num">{fmtMoney(r.price, r.currency)}</td>
              {staff && <td className="num small muted">{r.price && r.cost != null ? fmtMoney(r.price - r.cost, r.currency) : '—'}</td>}
              <td>
                <div className="row" style={{ gap: 4 }}>
                  {staff ? (
                    <Select value={r.status} onChange={(v) => api(`/concierge/${r.id}`, { method: 'PATCH', body: { status: v } }).then(reload)} options={enumOptions(CONCIERGE_STATUSES)} />
                  ) : (
                    <StatusBadge status={r.status} />
                  )}
                  {isSuper(user) && <button className="btn sm danger" onClick={() => deleteRecord(`/admin/concierge/${r.id}`, `concierge request "${r.title}"`, reload)}>Delete</button>}
                </div>
              </td>
            </tr>
          ))}
          {c.concierge.length === 0 && <tr><td colSpan={8} className="empty">No concierge requests.</td></tr>}
        </tbody>
      </table>
      {show && <ConciergeForm caseId={c.id} onDone={reload} onClose={() => setShow(false)} />}
    </div>
  );
}

// --- Billing tab ---------------------------------------------------------------
function BillingTab({ c, reload }: { c: any; reload: () => void }) {
  const { t } = useT();
  const { user } = useAuth();
  const [gross, setGross] = useState<string>(String(c.quotations.find((q: any) => q.status === 'ACCEPTED')?.amount || c.estimatedValue || ''));
  const [pay, setPay] = useState<{ id: number; amount: string } | null>(null);
  const { error, run } = useAction();
  const canBill = isManager(user) || user?.role === 'COORDINATOR';
  const hasCommission = c.invoices.some((i: any) => i.type === 'HOSPITAL_COMMISSION');
  return (
    <div className="card">
      <h2>{t('billing')}</h2>
      {canBill && !hasCommission && c.hospitalId && ['ACCEPTED', 'TRAVEL_PLANNED', 'IN_TREATMENT', 'DISCHARGED', 'FOLLOW_UP', 'CLOSED'].includes(c.stage) && (
        <div className="row" style={{ marginBottom: 12, padding: 10, background: 'var(--brand-soft)', borderRadius: 8 }}>
          <span>Raise hospital commission invoice on gross bill of</span>
          <input className="input" style={{ width: 140 }} type="number" value={gross} onChange={(e) => setGross(e.target.value)} />
          <button className="btn primary sm" disabled={!gross} onClick={() => run(() => api(`/cases/${c.id}/invoices/commission`, { body: { grossAmount: +gross } })).then(reload)}>Generate (slab auto-applied)</button>
        </div>
      )}
      {error && <div className="error">{error}</div>}
      <table className="tbl">
        <thead><tr><th>Invoice</th><th>Type</th><th>Party</th><th className="num">Gross</th><th className="num">Rate</th><th className="num">Amount</th><th className="num">Paid</th><th>Status</th><th></th></tr></thead>
        <tbody>
          {c.invoices.map((i: any) => (
            <tr key={i.id}>
              <td><b>{i.invoiceNo}</b><div className="small muted">{fmtDate(i.createdAt)}{i.dueDate ? ` · due ${fmtDate(i.dueDate)}` : ''}</div></td>
              <td><StatusBadge status={i.type} /></td>
              <td className="small">{i.type === 'HOSPITAL_COMMISSION' ? c.hospitalName : c.patientName}</td>
              <td className="num">{fmtMoney(i.grossAmount, i.currency)}</td>
              <td className="num">{i.ratePct ? `${i.ratePct}%` : '—'}</td>
              <td className="num"><b>{fmtMoney(i.amount, i.currency)}</b></td>
              <td className="num">{fmtMoney(i.paidAmount, i.currency)}</td>
              <td><StatusBadge status={i.status} /></td>
              <td>
                <div className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
                  {canBill && ['DUE', 'PARTIAL'].includes(i.status) && <button className="btn sm" onClick={() => setPay({ id: i.id, amount: String(i.amount - i.paidAmount) })}>Record payment</button>}
                  {isSuper(user) && <InvoiceAdmin inv={i} onDone={reload} />}
                </div>
              </td>
            </tr>
          ))}
          {c.invoices.length === 0 && <tr><td colSpan={9} className="empty">No invoices.</td></tr>}
        </tbody>
      </table>
      {c.invoices.filter((i: any) => i.notes).map((i: any) => <div key={i.id} className="small muted" style={{ marginTop: 6 }}>{i.invoiceNo}: {i.notes}</div>)}
      {pay && (
        <Modal title="Record payment" onClose={() => setPay(null)} footer={<><button className="btn" onClick={() => setPay(null)}>{t('cancel')}</button><button className="btn primary" onClick={() => run(() => api(`/billing/invoices/${pay.id}/payments`, { body: { amount: +pay.amount } })).then(() => { setPay(null); reload(); })}>{t('save')}</button></>}>
          <Field label="Amount received"><input type="number" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} /></Field>
        </Modal>
      )}
    </div>
  );
}

// --- Messages ----------------------------------------------------------------
export function Messages({ caseId }: { caseId: number }) {
  const { t } = useT();
  const { user } = useAuth();
  const [msgs, setMsgs] = useState<any[]>([]);
  const [body, setBody] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const load = () => api(`/cases/${caseId}/messages`).then((m) => { setMsgs(m); setTimeout(() => box.current?.scrollTo({ top: 1e6 }), 50); });
  useEffect(() => {
    load();
    const iv = setInterval(load, 8000);
    return () => clearInterval(iv);
  }, [caseId]);
  const send = () => body && api(`/cases/${caseId}/messages`, { body: { body } }).then(() => { setBody(''); load(); });
  return (
    <div className="card">
      <div className="chat" ref={box}>
        {msgs.map((m) => (
          <div key={m.id} className={`msg ${m.senderId === user?.id ? 'me' : ''}`}>
            <div className="who">
              {m.senderName} · {label(m.senderRole)} · {fmtDateTime(m.createdAt)}
              {isSuper(user) && <a href="#" style={{ marginInlineStart: 8 }} onClick={(e) => { e.preventDefault(); deleteRecord(`/admin/message/${m.id}`, 'this message', load); }}>delete</a>}
            </div>
            <div style={{ whiteSpace: 'pre-wrap' }}>{m.body}</div>
          </div>
        ))}
        {msgs.length === 0 && <div className="empty">No messages yet — say hello to your coordinator.</div>}
      </div>
      <div className="row" style={{ marginTop: 10 }}>
        <input className="input" style={{ flex: 1 }} value={body} onChange={(e) => setBody(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} placeholder="Type a message…" />
        <button className="btn primary" onClick={send}>{t('send')}</button>
      </div>
    </div>
  );
}
