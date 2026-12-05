import { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth, isManager, isSuper } from '../auth';
import { useT } from '../i18n';
import { Field, Modal, Select, StatusBadge, deleteRecord, enumOptions, fmtDate, useAction } from '../components/ui';

const EMPTY = { name: '', city: '', country: 'India', specialties: '', contactName: '', contactEmail: '', contactPhone: '', exclusivityRegion: '', mouStatus: 'NONE', mouEffectiveDate: '', active: true };

export function Hospitals() {
  const { t } = useT();
  const { user } = useAuth();
  const [rows, setRows] = useState<any[]>([]);
  const [edit, setEdit] = useState<any>(null);
  const { busy, error, run } = useAction();
  const load = () => api('/hospitals').then(setRows);
  useEffect(() => {
    load();
  }, []);
  const save = () =>
    run(async () => {
      const { id, createdAt, ...body } = edit;
      Object.keys(body).forEach((k) => body[k] === '' && delete body[k]);
      body.active = !!edit.active;
      if (id) await api(`/hospitals/${id}`, { method: 'PATCH', body });
      else await api('/hospitals', { body });
      setEdit(null);
      load();
    });
  return (
    <>
      <div className="topbar">
        <h1>{t('hospitals')}</h1>
        {isManager(user) && <button className="btn primary" onClick={() => setEdit({ ...EMPTY })}>+ Add hospital</button>}
      </div>
      <div className="grid cols-2">
        {rows.map((h) => (
          <div className="card" key={h.id}>
            <h2>
              <span>{h.name}</span>
              <span className="row">
                {!h.active && <span className="badge muted">Inactive</span>}
                <StatusBadge status={h.mouStatus} />
                {isManager(user) && <button className="btn sm ghost" onClick={() => setEdit({ ...EMPTY, ...h, active: !!h.active, mouEffectiveDate: h.mouEffectiveDate || '' })}>Edit</button>}
                {isSuper(user) && <button className="btn sm danger" onClick={() => deleteRecord(`/admin/hospital/${h.id}`, `hospital ${h.name}`, load)}>Delete</button>}
              </span>
            </h2>
            <div className="small muted">{h.city}, {h.country}</div>
            <div style={{ marginTop: 8 }}>{h.specialties.split(',').filter(Boolean).map((s: string) => <span key={s} className="badge" style={{ marginInlineEnd: 4, marginBottom: 4 }}>{s.trim()}</span>)}</div>
            <div className="small" style={{ marginTop: 8 }}>
              {h.exclusivityRegion ? <div>Exclusivity: <b>{h.exclusivityRegion}</b>{h.mouEffectiveDate ? ` · MOU effective ${fmtDate(h.mouEffectiveDate)}` : ''}</div> : <div className="muted">No exclusivity — flat 25% fee</div>}
              {h.contactName && <div className="muted">{h.contactName} · {h.contactEmail} {h.contactPhone}</div>}
            </div>
          </div>
        ))}
      </div>
      {edit && (
        <Modal title={edit.id ? 'Edit hospital' : 'Add hospital'} onClose={() => setEdit(null)} footer={<><button className="btn" onClick={() => setEdit(null)}>{t('cancel')}</button><button className="btn primary" disabled={busy || !edit.name} onClick={save}>{t('save')}</button></>}>
          <div className="form-grid">
            <Field label="Name" full><input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
            <Field label="City"><input value={edit.city} onChange={(e) => setEdit({ ...edit, city: e.target.value })} /></Field>
            <Field label="Country"><input value={edit.country} onChange={(e) => setEdit({ ...edit, country: e.target.value })} /></Field>
            <Field label="Specialties (comma separated)" full><input value={edit.specialties} onChange={(e) => setEdit({ ...edit, specialties: e.target.value })} /></Field>
            <Field label="MOU status"><Select value={edit.mouStatus} onChange={(v) => setEdit({ ...edit, mouStatus: v })} options={enumOptions(['NONE', 'PRELIMINARY', 'DEFINITIVE'])} /></Field>
            <Field label="MOU effective date"><input type="date" value={edit.mouEffectiveDate} onChange={(e) => setEdit({ ...edit, mouEffectiveDate: e.target.value })} /></Field>
            <Field label="Exclusivity region (blank = none, flat 25%)" full><input value={edit.exclusivityRegion || ''} onChange={(e) => setEdit({ ...edit, exclusivityRegion: e.target.value })} placeholder="e.g. GCC" /></Field>
            <Field label="Contact name"><input value={edit.contactName || ''} onChange={(e) => setEdit({ ...edit, contactName: e.target.value })} /></Field>
            <Field label="Contact email"><input value={edit.contactEmail || ''} onChange={(e) => setEdit({ ...edit, contactEmail: e.target.value })} /></Field>
            <Field label="Contact phone"><input value={edit.contactPhone || ''} onChange={(e) => setEdit({ ...edit, contactPhone: e.target.value })} /></Field>
            {edit.id && <Field label="Status"><Select value={edit.active ? '1' : '0'} onChange={(v) => setEdit({ ...edit, active: v === '1' })} options={[{ value: '1', label: 'Active partner' }, { value: '0', label: 'Inactive' }]} /></Field>}
          </div>
          {error && <div className="error">{error}</div>}
        </Modal>
      )}
    </>
  );
}
