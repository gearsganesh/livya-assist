import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { useAuth, isSuper } from '../auth';
import { useT } from '../i18n';
import { Field, Modal, Select, StageBadge, deleteRecord, fmtDate, useAction } from '../components/ui';
import { NewCaseModal } from './Cases';

export function Patients() {
  const { t } = useT();
  const { user } = useAuth();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const referrerId = params.get('referrerId') || '';
  const [rows, setRows] = useState<any[]>([]);
  const [referrers, setReferrers] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [open, setOpen] = useState<any>(null);
  const [newCaseFor, setNewCaseFor] = useState<number | null>(null);
  const [editing, setEditing] = useState<any>(null);
  const load = () => api(`/patients?q=${encodeURIComponent(q)}&referrerId=${referrerId}`).then(setRows);
  useEffect(() => {
    load();
  }, [q, referrerId]);
  useEffect(() => {
    api('/referrers').then(setReferrers).catch(() => {});
  }, []);
  return (
    <>
      <div className="topbar">
        <h1>{t('patients')}</h1>
        <div className="actions">
          <input className="input" style={{ width: 240 }} placeholder={t('search') + ' (name, phone, referrer)…'} value={q} onChange={(e) => setQ(e.target.value)} />
          <Select value={referrerId} onChange={(v) => setParams(v ? { referrerId: v } : {})} placeholder="All referrers" options={referrers.map((r) => ({ value: r.id, label: r.name }))} />
          <button className="btn primary" onClick={() => setShowNew(true)}>+ {t('newPatient')}</button>
        </div>
      </div>
      <div className="card tbl-wrap">
        <table className="tbl">
          <thead><tr><th>Name</th><th>Contact</th><th>Nationality</th><th>{t('center')}</th><th>Referred by</th><th>Lang</th><th className="num">Cases</th><th>App login</th><th>Since</th><th></th></tr></thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id} className="click" onClick={() => api(`/patients/${p.id}`).then(setOpen)}>
                <td><b>{p.name}</b>{p.gender || p.dob ? <div className="small muted">{p.gender || ''} {p.dob ? `· ${fmtDate(p.dob)}` : ''}</div> : null}</td>
                <td className="small">{p.phone}<div className="muted">{p.email}</div></td>
                <td>{p.nationality || '—'}<div className="small muted">{p.city}</div></td>
                <td className="small">{p.centerName}</td>
                <td className="small">{p.referrerNames || '—'}</td>
                <td>{p.preferredLanguage === 'ar' ? 'AR' : 'EN'}</td>
                <td className="num">{p.caseCount}</td>
                <td>{p.hasLogin ? <span className="badge ok">Yes</span> : <span className="badge muted">No</span>}</td>
                <td className="small muted">{fmtDate(p.createdAt)}</td>
                <td>{user?.role !== 'CONCIERGE_AGENT' && <button className="btn sm" onClick={(e) => { e.stopPropagation(); setNewCaseFor(p.id); }}>+ Case</button>}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={10} className="empty">No patients found.</td></tr>}
          </tbody>
        </table>
      </div>
      {showNew && <PatientModal onClose={() => setShowNew(false)} onSaved={() => { setShowNew(false); load(); }} />}
      {editing && <PatientModal initial={editing} onClose={() => setEditing(null)} onSaved={() => { const id = editing.id; setEditing(null); load(); api(`/patients/${id}`).then(setOpen); }} />}
      {open && (
        <Modal title={open.name} onClose={() => setOpen(null)} footer={<>
          {!open.hasLogin && open.email && (
            <button className="btn" onClick={() => api(`/patients/${open.id}`, { method: 'PATCH', body: { appAccess: true } }).then(() => api(`/patients/${open.id}`)).then((p) => { setOpen(p); load(); }).catch((e) => alert(e.message))}>Give app access</button>
          )}
          {isSuper(user) && <button className="btn danger" onClick={() => deleteRecord(`/patients/${open.id}`, `patient ${open.name}, all ${open.cases.length} of their case(s), documents, invoices and app login`, () => { setOpen(null); load(); }, 'DELETE')}>Delete patient</button>}
          <button className="btn" onClick={() => { setEditing(open); setOpen(null); }}>Edit</button>
          <button className="btn" onClick={() => { setNewCaseFor(open.id); setOpen(null); }}>+ {t('newCase')}</button><button className="btn" onClick={() => setOpen(null)}>Close</button></>}>
          <div className="form-grid small">
            <div><b>{t('center')}</b><div>{open.centerName}</div></div>
            <div><b>App login</b><div>{open.hasLogin ? 'Yes' : 'No'}</div></div>
            <div><b>Phone</b><div>{open.phone || '—'}</div></div>
            <div><b>Email</b><div>{open.email || '—'}</div></div>
            <div><b>Nationality / residence</b><div>{open.nationality || '—'} · {open.residenceCountry || '—'} {open.city ? `(${open.city})` : ''}</div></div>
            <div><b>Emergency contact</b><div>{open.emergencyContact || '—'}</div></div>
            <div className="full"><b>Cases</b>
              {open.cases.map((c: any) => (
                <div key={c.id} className="row between" style={{ padding: '6px 0', borderBottom: '1px solid var(--line)', cursor: 'pointer' }} onClick={() => nav(`/cases/${c.id}`)}>
                  <span>{c.caseNo} · {c.specialty}{c.procedure ? ` — ${c.procedure}` : ''}</span>
                  <StageBadge stage={c.stage} />
                </div>
              ))}
              {open.cases.length === 0 && <div className="muted">No cases yet.</div>}
            </div>
          </div>
        </Modal>
      )}
      {newCaseFor && <NewCaseModal patientId={newCaseFor} onClose={() => setNewCaseFor(null)} onCreated={(c) => nav(`/cases/${c.id}`)} />}
    </>
  );
}

const PATIENT_KEYS = ['name', 'phone', 'email', 'nationality', 'residenceCountry', 'city', 'dob', 'gender', 'preferredLanguage', 'emergencyContact'];

export function PatientModal({ onClose, onSaved, initial }: { onClose: () => void; onSaved: () => void; initial?: any }) {
  const { t } = useT();
  const { user } = useAuth();
  const [centers, setCenters] = useState<any[]>([]);
  const blank: any = { name: '', phone: '', email: '', nationality: '', residenceCountry: '', city: '', dob: '', gender: '', preferredLanguage: 'en', emergencyContact: '', appAccess: false, centerId: '' };
  if (initial) for (const k of PATIENT_KEYS) blank[k] = initial[k] ?? '';
  if (initial) blank.centerId = initial.centerId ?? '';
  const [f, setF] = useState<any>(blank);
  const save = () =>
    run(() => {
      const body: any = { ...f };
      if (initial) {
        // Blank fields clear the value when editing.
        if (!body.appAccess) delete body.appAccess;
        if (user?.role !== 'SUPER_ADMIN' || !body.centerId || +body.centerId === initial.centerId) delete body.centerId;
        else body.centerId = +body.centerId;
        return api(`/patients/${initial.id}`, { method: 'PATCH', body });
      }
      Object.keys(body).forEach((k) => body[k] === '' && delete body[k]);
      if (body.centerId) body.centerId = +body.centerId;
      return api('/patients', { body });
    }).then(onSaved);
  const { busy, error, run } = useAction();
  useEffect(() => {
    if (user?.role === 'SUPER_ADMIN') api('/centers').then(setCenters);
  }, []);
  const set = (k: string) => (v: any) => setF({ ...f, [k]: v });
  return (
    <Modal title={initial ? `Edit ${initial.name}` : t('newPatient')} onClose={onClose} footer={<><button className="btn" onClick={onClose}>{t('cancel')}</button><button className="btn primary" disabled={busy || !f.name} onClick={save}>{t('save')}</button></>}>
      <div className="form-grid">
        <Field label="Full name" full><input value={f.name} onChange={(e) => set('name')(e.target.value)} /></Field>
        <Field label="Phone"><input value={f.phone} onChange={(e) => set('phone')(e.target.value)} /></Field>
        <Field label="Email"><input type="email" value={f.email} onChange={(e) => set('email')(e.target.value)} /></Field>
        <Field label="Nationality"><input value={f.nationality} onChange={(e) => set('nationality')(e.target.value)} /></Field>
        <Field label="Country of residence"><input value={f.residenceCountry} onChange={(e) => set('residenceCountry')(e.target.value)} /></Field>
        <Field label="City"><input value={f.city} onChange={(e) => set('city')(e.target.value)} /></Field>
        <Field label="Date of birth"><input type="date" value={f.dob} onChange={(e) => set('dob')(e.target.value)} /></Field>
        <Field label="Gender"><Select value={f.gender} onChange={set('gender')} placeholder="—" options={[{ value: 'F', label: 'Female' }, { value: 'M', label: 'Male' }]} /></Field>
        <Field label="Preferred language"><Select value={f.preferredLanguage} onChange={set('preferredLanguage')} options={[{ value: 'en', label: 'English' }, { value: 'ar', label: 'Arabic' }]} /></Field>
        {user?.role === 'SUPER_ADMIN' && <Field label={t('center')}><Select value={f.centerId} onChange={set('centerId')} placeholder={initial ? undefined : 'Dubai (default)'} options={centers.map((c) => ({ value: c.id, label: c.name }))} /></Field>}
        <Field label="Emergency contact" full><input value={f.emergencyContact} onChange={(e) => set('emergencyContact')(e.target.value)} /></Field>
        {!initial?.hasLogin && <Field label="LIVYA patient app" full>
          <label className="small"><input type="checkbox" checked={f.appAccess} disabled={!f.email} onChange={(e) => set('appAccess')(e.target.checked)} /> Give this patient app access (they sign in with a one-time code sent to their email)</label>
        </Field>}
      </div>
      {error && <div className="error">{error}</div>}
    </Modal>
  );
}
