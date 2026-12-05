import { useEffect, useState } from 'react';
import { ROLES } from '../shared';
import { api } from '../api';
import { useAuth } from '../auth';
import { useT, label } from '../i18n';
import { Field, Modal, Select, Tabs, enumOptions, useAction } from '../components/ui';

export function Team() {
  const { t } = useT();
  const { user } = useAuth();
  const [tab, setTab] = useState('users');
  const [users, setUsers] = useState<any[]>([]);
  const [centers, setCenters] = useState<any[]>([]);
  const [hospitals, setHospitals] = useState<any[]>([]);
  const [vendors, setVendors] = useState<any[]>([]);
  const [edit, setEdit] = useState<any>(null);
  const [editCenter, setEditCenter] = useState<any>(null);
  const { busy, error, run } = useAction();
  const load = () => {
    api('/users').then(setUsers);
    api('/centers').then(setCenters);
    api('/hospitals').then(setHospitals);
    api('/vendors').then(setVendors);
  };
  useEffect(load, []);
  const staffRoles = ROLES.filter((r) => r !== 'PATIENT');

  const saveUser = () =>
    run(async () => {
      const { id, centerName, hospitalName, createdAt, patientId, hasSignedIn, ...body } = edit;
      Object.keys(body).forEach((k) => (body[k] === '' || body[k] == null) && delete body[k]);
      if (body.centerId) body.centerId = +body.centerId;
      if (body.hospitalId) body.hospitalId = +body.hospitalId;
      if (id) await api(`/users/${id}`, { method: 'PATCH', body });
      else await api('/users', { body });
      setEdit(null);
      load();
    });
  const saveCenter = () =>
    run(async () => {
      const { id, ...body } = editCenter;
      body.stage = +body.stage;
      if (id) await api(`/centers/${id}`, { method: 'PATCH', body });
      else await api('/centers', { body });
      setEditCenter(null);
      load();
    });

  return (
    <>
      <div className="topbar">
        <h1>{t('team')}</h1>
        <div className="actions">
          {tab === 'users' && <button className="btn primary" onClick={() => setEdit({ name: '', email: '', role: 'COORDINATOR', centerId: user?.centerId || '', hospitalId: '', phone: '', locale: 'en', active: true })}>+ Add user</button>}
          {tab === 'centers' && user?.role === 'SUPER_ADMIN' && <button className="btn primary" onClick={() => setEditCenter({ code: '', name: '', city: '', country: '', currency: 'AED', stage: 1, phone: '', address: '', active: true })}>+ Add center</button>}
        </div>
      </div>
      <Tabs tabs={[{ id: 'users', label: 'Users', count: users.length }, { id: 'centers', label: 'Centers', count: centers.length }, { id: 'vendors', label: 'Concierge vendors', count: vendors.length }]} active={tab} onChange={setTab} />

      {tab === 'users' && (
        <div className="card tbl-wrap">
          <table className="tbl">
            <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Center / hospital</th><th>Locale</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td><b>{u.name}</b><div className="small muted">{u.phone}</div></td>
                  <td className="small">{u.email}</td>
                  <td><span className="badge brand">{label(u.role)}</span></td>
                  <td className="small">{u.centerName || u.hospitalName || (u.role === 'PATIENT' ? 'LIVYA app' : 'All centers')}</td>
                  <td>{u.locale.toUpperCase()}</td>
                  <td>{!u.active ? <span className="badge muted">Disabled</span> : u.hasSignedIn ? <span className="badge ok">Active</span> : <span className="badge info">Invited</span>}</td>
                  <td>{u.role !== 'PATIENT' && <button className="btn sm" onClick={() => setEdit({ ...u, active: !!u.active })}>Edit</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'centers' && (
        <div className="grid cols-3">
          {centers.map((c) => (
            <div className="card" key={c.id}>
              <h2><span>{c.name}</span>{user?.role === 'SUPER_ADMIN' && <button className="btn sm ghost" onClick={() => setEditCenter({ ...c, active: !!c.active })}>Edit</button>}</h2>
              <div className="small muted">{c.city}, {c.country} · {c.currency}</div>
              <div className="row" style={{ marginTop: 8 }}>
                <span className="badge">Stage {c.stage}</span>
                {c.active ? <span className="badge ok">Operating</span> : <span className="badge muted">Planned</span>}
              </div>
              {c.address && <div className="small muted" style={{ marginTop: 6 }}>{c.address}</div>}
              <div className="small" style={{ marginTop: 6 }}>{users.filter((u) => u.centerId === c.id).length} staff</div>
            </div>
          ))}
        </div>
      )}

      {tab === 'vendors' && (
        <div className="card tbl-wrap">
          <table className="tbl">
            <thead><tr><th>Vendor</th><th>Category</th><th>Location</th><th>Contact</th><th className="num">Rating</th></tr></thead>
            <tbody>
              {vendors.map((v) => (
                <tr key={v.id}><td><b>{v.name}</b></td><td><span className="badge">{label(v.category)}</span></td><td className="small">{v.city}, {v.country}</td><td className="small muted">{v.contactPhone} {v.contactEmail}</td><td className="num">{v.rating ?? '—'}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {edit && (
        <Modal title={edit.id ? 'Edit user' : 'Add user'} onClose={() => setEdit(null)} footer={<><button className="btn" onClick={() => setEdit(null)}>{t('cancel')}</button><button className="btn primary" disabled={busy || !edit.name || !edit.email} onClick={saveUser}>{t('save')}</button></>}>
          <div className="form-grid">
            <Field label="Name"><input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
            <Field label="Email"><input type="email" value={edit.email} onChange={(e) => setEdit({ ...edit, email: e.target.value })} /></Field>
            <Field label="Role"><Select value={edit.role} onChange={(v) => setEdit({ ...edit, role: v })} options={enumOptions(user?.role === 'SUPER_ADMIN' ? staffRoles : staffRoles.filter((r) => r !== 'SUPER_ADMIN'))} /></Field>
            {edit.role === 'HOSPITAL_USER' ? (
              <Field label="Hospital"><Select value={edit.hospitalId || ''} onChange={(v) => setEdit({ ...edit, hospitalId: v })} placeholder="Select…" options={hospitals.map((h) => ({ value: h.id, label: h.name }))} /></Field>
            ) : edit.role !== 'SUPER_ADMIN' ? (
              <Field label="Center"><Select value={edit.centerId || ''} onChange={(v) => setEdit({ ...edit, centerId: v })} placeholder="Select…" options={centers.map((c) => ({ value: c.id, label: c.name }))} /></Field>
            ) : <div />}
            <Field label="Phone"><input value={edit.phone || ''} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} /></Field>
            <Field label="Locale"><Select value={edit.locale} onChange={(v) => setEdit({ ...edit, locale: v })} options={[{ value: 'en', label: 'English' }, { value: 'ar', label: 'Arabic' }]} /></Field>
            {edit.id && <Field label="Active"><Select value={edit.active ? '1' : '0'} onChange={(v) => setEdit({ ...edit, active: v === '1' })} options={[{ value: '1', label: 'Active' }, { value: '0', label: 'Disabled' }]} /></Field>}
          </div>
          <div className="small muted" style={{ marginTop: 8 }}>No password to set: this person signs in at LIVYA with a one-time code sent to the email above.</div>
          {error && <div className="error">{error}</div>}
        </Modal>
      )}
      {editCenter && (
        <Modal title={editCenter.id ? 'Edit center' : 'Add center'} onClose={() => setEditCenter(null)} footer={<><button className="btn" onClick={() => setEditCenter(null)}>{t('cancel')}</button><button className="btn primary" disabled={busy || !editCenter.name || !editCenter.code} onClick={saveCenter}>{t('save')}</button></>}>
          <div className="form-grid">
            <Field label="Code (3 letters)"><input value={editCenter.code} onChange={(e) => setEditCenter({ ...editCenter, code: e.target.value.toUpperCase() })} /></Field>
            <Field label="Name"><input value={editCenter.name} onChange={(e) => setEditCenter({ ...editCenter, name: e.target.value })} /></Field>
            <Field label="City"><input value={editCenter.city} onChange={(e) => setEditCenter({ ...editCenter, city: e.target.value })} /></Field>
            <Field label="Country"><input value={editCenter.country} onChange={(e) => setEditCenter({ ...editCenter, country: e.target.value })} /></Field>
            <Field label="Currency"><input value={editCenter.currency} onChange={(e) => setEditCenter({ ...editCenter, currency: e.target.value })} /></Field>
            <Field label="Rollout stage"><Select value={editCenter.stage} onChange={(v) => setEditCenter({ ...editCenter, stage: v })} options={[{ value: 1, label: 'Stage 1 — UAE' }, { value: 2, label: 'Stage 2 — Oman & Bahrain' }, { value: 3, label: 'Stage 3 — Saudi Arabia' }]} /></Field>
            <Field label="Phone"><input value={editCenter.phone || ''} onChange={(e) => setEditCenter({ ...editCenter, phone: e.target.value })} /></Field>
            <Field label="Operating"><Select value={editCenter.active ? '1' : '0'} onChange={(v) => setEditCenter({ ...editCenter, active: v === '1' })} options={[{ value: '1', label: 'Operating' }, { value: '0', label: 'Planned' }]} /></Field>
            <Field label="Address" full><input value={editCenter.address || ''} onChange={(e) => setEditCenter({ ...editCenter, address: e.target.value })} /></Field>
          </div>
          {error && <div className="error">{error}</div>}
        </Modal>
      )}
    </>
  );
}
