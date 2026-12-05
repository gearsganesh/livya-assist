import { useEffect, useState } from 'react';
import { ROLES, CONCIERGE_TYPES } from '../shared';
import { api } from '../api';
import { useAuth, isSuper } from '../auth';
import { useT, label } from '../i18n';
import { Field, Modal, Select, Tabs, confirmDanger, deleteRecord, enumOptions, fmtDateTime, useAction } from '../components/ui';

const EMPTY_VENDOR = { name: '', category: 'HOTEL', city: '', country: '', contactPhone: '', contactEmail: '', rating: '', active: true };

export function Team() {
  const { t } = useT();
  const { user } = useAuth();
  const sa = isSuper(user);
  const [tab, setTab] = useState('users');
  const [users, setUsers] = useState<any[]>([]);
  const [centers, setCenters] = useState<any[]>([]);
  const [hospitals, setHospitals] = useState<any[]>([]);
  const [vendors, setVendors] = useState<any[]>([]);
  const [audit, setAudit] = useState<any[]>([]);
  const [userFilter, setUserFilter] = useState('');
  const [edit, setEdit] = useState<any>(null);
  const [editCenter, setEditCenter] = useState<any>(null);
  const [editVendor, setEditVendor] = useState<any>(null);
  const { busy, error, run } = useAction();
  const load = () => {
    api('/users').then(setUsers);
    api('/centers').then(setCenters);
    api('/hospitals').then(setHospitals);
    api('/vendors').then(setVendors);
    if (sa) api('/admin/audit').then(setAudit).catch(() => {});
  };
  useEffect(load, []);
  const staffRoles = ROLES.filter((r) => r !== 'PATIENT');
  const shownUsers = users.filter((u) => !userFilter || (userFilter === 'PATIENT' ? u.role === 'PATIENT' : userFilter === 'STAFF' ? u.role !== 'PATIENT' : userFilter === 'DISABLED' ? !u.active : u.role === userFilter));

  const saveUser = () =>
    run(async () => {
      const { id, centerName, hospitalName, createdAt, patientId, hasSignedIn, lastSignInAt, sessions, ...body } = edit;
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
  const saveVendor = () =>
    run(async () => {
      const { id, createdAt, ...body } = editVendor;
      body.rating = body.rating === '' || body.rating == null ? null : +body.rating;
      if (id) await api(`/vendors/${id}`, { method: 'PATCH', body });
      else await api('/vendors', { body });
      setEditVendor(null);
      load();
    });

  const userAction = async (fn: () => Promise<any>) => {
    try {
      await fn();
      load();
    } catch (e: any) {
      alert(e.message || String(e));
    }
  };
  const signOut = (u: any) => confirmDanger(`Sign ${u.name} out on every device?`) && userAction(() => api(`/users/${u.id}/sign-out`, { body: {} }));
  const setActive = (u: any, active: boolean) =>
    (active || confirmDanger(`Disable ${u.name}'s login? They lose access immediately and are signed out everywhere.`)) && userAction(() => api(`/users/${u.id}/active`, { body: { active } }));
  const removeUser = (u: any) =>
    deleteRecord(`/users/${u.id}`, `${u.name}'s LIVYA login (${u.email})${u.role === 'PATIENT' ? ' — the patient record and cases stay' : ''}`, load);

  const tabs = [
    { id: 'users', label: 'Users', count: users.length },
    { id: 'centers', label: 'Centers', count: centers.length },
    { id: 'vendors', label: 'Concierge vendors', count: vendors.length },
    ...(sa ? [{ id: 'audit', label: 'Audit log' }] : []),
  ];

  return (
    <>
      <div className="topbar">
        <h1>{t('team')}</h1>
        <div className="actions">
          {tab === 'users' && (
            <>
              <Select value={userFilter} onChange={setUserFilter} placeholder="Everyone" options={[{ value: 'STAFF', label: 'Staff & partners' }, { value: 'PATIENT', label: 'Patient logins' }, { value: 'DISABLED', label: 'Disabled' }, ...enumOptions(staffRoles)]} />
              <button className="btn primary" onClick={() => setEdit({ name: '', email: '', role: 'COORDINATOR', centerId: user?.centerId || '', hospitalId: '', phone: '', locale: 'en', active: true })}>+ Add user</button>
            </>
          )}
          {tab === 'centers' && sa && <button className="btn primary" onClick={() => setEditCenter({ code: '', name: '', city: '', country: '', currency: 'AED', stage: 1, phone: '', address: '', active: true })}>+ Add center</button>}
          {tab === 'vendors' && <button className="btn primary" onClick={() => setEditVendor({ ...EMPTY_VENDOR })}>+ Add vendor</button>}
          {tab === 'audit' && <button className="btn" onClick={load}>Refresh</button>}
        </div>
      </div>
      <Tabs tabs={tabs} active={tab} onChange={setTab} />

      {tab === 'users' && (
        <div className="card tbl-wrap">
          <table className="tbl">
            <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Center / hospital</th><th>Status</th>{sa && <th>Last sign-in</th>}<th></th></tr></thead>
            <tbody>
              {shownUsers.map((u) => {
                const self = u.id === user?.id;
                return (
                  <tr key={u.id}>
                    <td><b>{u.name}</b>{self && <span className="badge info" style={{ marginInlineStart: 6 }}>You</span>}<div className="small muted">{u.phone}</div></td>
                    <td className="small">{u.email}</td>
                    <td><span className="badge brand">{label(u.role)}</span></td>
                    <td className="small">{u.centerName || u.hospitalName || (u.role === 'PATIENT' ? 'LIVYA app' : 'All centers')}</td>
                    <td>{!u.active ? <span className="badge muted">Disabled</span> : u.hasSignedIn ? <span className="badge ok">Active</span> : <span className="badge info">Invited</span>}</td>
                    {sa && <td className="small">{u.lastSignInAt ? fmtDateTime(u.lastSignInAt) : <span className="muted">Never</span>}{u.sessions ? <div className="muted">{u.sessions} open session{u.sessions > 1 ? 's' : ''}</div> : null}</td>}
                    <td>
                      <div className="row" style={{ flexWrap: 'wrap', gap: 4 }}>
                        {u.role !== 'PATIENT' && <button className="btn sm" onClick={() => setEdit({ ...u, active: !!u.active })}>Edit</button>}
                        {sa && !self && (
                          <>
                            {u.sessions > 0 && <button className="btn sm" onClick={() => signOut(u)}>Sign out</button>}
                            {u.active ? <button className="btn sm" onClick={() => setActive(u, false)}>Disable</button> : <button className="btn sm" onClick={() => setActive(u, true)}>Enable</button>}
                            <button className="btn sm danger" onClick={() => removeUser(u)}>Delete</button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {shownUsers.length === 0 && <tr><td colSpan={7} className="empty">No users.</td></tr>}
            </tbody>
          </table>
          {sa && <div className="small muted" style={{ marginTop: 8 }}>Disable cuts access at once and ends every session; Enable restores it. Delete removes the login entirely (their past work stays on record). Changing a user's email signs them out and moves the login to the new address.</div>}
        </div>
      )}

      {tab === 'centers' && (
        <div className="grid cols-3">
          {centers.map((c) => (
            <div className="card" key={c.id}>
              <h2>
                <span>{c.name}</span>
                {sa && (
                  <span className="row">
                    <button className="btn sm ghost" onClick={() => setEditCenter({ ...c, active: !!c.active })}>Edit</button>
                    <button className="btn sm danger" onClick={() => deleteRecord(`/admin/center/${c.id}`, `center ${c.name}`, load)}>Delete</button>
                  </span>
                )}
              </h2>
              <div className="small muted">{c.code} · {c.city}, {c.country} · {c.currency}</div>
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
            <thead><tr><th>Vendor</th><th>Category</th><th>Location</th><th>Contact</th><th className="num">Rating</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {vendors.map((v) => (
                <tr key={v.id}>
                  <td><b>{v.name}</b></td>
                  <td><span className="badge">{label(v.category)}</span></td>
                  <td className="small">{v.city}{v.country ? `, ${v.country}` : ''}</td>
                  <td className="small muted">{v.contactPhone} {v.contactEmail}</td>
                  <td className="num">{v.rating ?? '—'}</td>
                  <td>{v.active ? <span className="badge ok">Active</span> : <span className="badge muted">Inactive</span>}</td>
                  <td>
                    <div className="row" style={{ gap: 4 }}>
                      <button className="btn sm" onClick={() => setEditVendor({ ...EMPTY_VENDOR, ...v, rating: v.rating ?? '', active: !!v.active })}>Edit</button>
                      {sa && <button className="btn sm danger" onClick={() => deleteRecord(`/admin/vendor/${v.id}`, `vendor ${v.name}`, load)}>Delete</button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'audit' && (
        <div className="card tbl-wrap">
          <table className="tbl">
            <thead><tr><th>When</th><th>By</th><th>Action</th><th>What</th></tr></thead>
            <tbody>
              {audit.map((a) => (
                <tr key={a.id}>
                  <td className="small">{fmtDateTime(a.createdAt)}</td>
                  <td className="small">{a.actorName || '—'}</td>
                  <td><span className={`badge ${a.action === 'DELETE' ? 'danger' : a.action === 'DISABLE' || a.action === 'VOID' ? 'warn' : 'muted'}`}>{label(a.action)}</span> <span className="small muted">{a.entity}</span></td>
                  <td className="small">{a.summary}</td>
                </tr>
              ))}
              {audit.length === 0 && <tr><td colSpan={4} className="empty">No admin actions yet.</td></tr>}
            </tbody>
          </table>
          <div className="small muted" style={{ marginTop: 8 }}>Records user changes, sign-outs, disables, deletes, voided invoices and case moves. Latest 500 shown.</div>
        </div>
      )}

      {edit && (
        <Modal title={edit.id ? 'Edit user' : 'Add user'} onClose={() => setEdit(null)} footer={<><button className="btn" onClick={() => setEdit(null)}>{t('cancel')}</button><button className="btn primary" disabled={busy || !edit.name || !edit.email} onClick={saveUser}>{t('save')}</button></>}>
          <div className="form-grid">
            <Field label="Name"><input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
            <Field label="Email (sign-in)"><input type="email" value={edit.email} disabled={!!edit.id && !sa} onChange={(e) => setEdit({ ...edit, email: e.target.value })} /></Field>
            <Field label="Role"><Select value={edit.role} onChange={(v) => setEdit({ ...edit, role: v })} options={enumOptions(sa ? staffRoles : staffRoles.filter((r) => r !== 'SUPER_ADMIN'))} /></Field>
            {edit.role === 'HOSPITAL_USER' ? (
              <Field label="Hospital"><Select value={edit.hospitalId || ''} onChange={(v) => setEdit({ ...edit, hospitalId: v })} placeholder="Select…" options={hospitals.map((h) => ({ value: h.id, label: h.name }))} /></Field>
            ) : edit.role !== 'SUPER_ADMIN' ? (
              <Field label="Center"><Select value={edit.centerId || ''} onChange={(v) => setEdit({ ...edit, centerId: v })} placeholder="Select…" options={centers.map((c) => ({ value: c.id, label: c.name }))} /></Field>
            ) : <div />}
            <Field label="Phone"><input value={edit.phone || ''} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} /></Field>
            <Field label="Locale"><Select value={edit.locale} onChange={(v) => setEdit({ ...edit, locale: v })} options={[{ value: 'en', label: 'English' }, { value: 'ar', label: 'Arabic' }]} /></Field>
            {edit.id && edit.id !== user?.id && <Field label="Active"><Select value={edit.active ? '1' : '0'} onChange={(v) => setEdit({ ...edit, active: v === '1' })} options={[{ value: '1', label: 'Active' }, { value: '0', label: 'Disabled' }]} /></Field>}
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
      {editVendor && (
        <Modal title={editVendor.id ? 'Edit vendor' : 'Add vendor'} onClose={() => setEditVendor(null)} footer={<><button className="btn" onClick={() => setEditVendor(null)}>{t('cancel')}</button><button className="btn primary" disabled={busy || !editVendor.name} onClick={saveVendor}>{t('save')}</button></>}>
          <div className="form-grid">
            <Field label="Name" full><input value={editVendor.name} onChange={(e) => setEditVendor({ ...editVendor, name: e.target.value })} /></Field>
            <Field label="Category"><Select value={editVendor.category} onChange={(v) => setEditVendor({ ...editVendor, category: v })} options={enumOptions(CONCIERGE_TYPES)} /></Field>
            <Field label="Rating (0–5)"><input type="number" step="0.1" min="0" max="5" value={editVendor.rating} onChange={(e) => setEditVendor({ ...editVendor, rating: e.target.value })} /></Field>
            <Field label="City"><input value={editVendor.city || ''} onChange={(e) => setEditVendor({ ...editVendor, city: e.target.value })} /></Field>
            <Field label="Country"><input value={editVendor.country || ''} onChange={(e) => setEditVendor({ ...editVendor, country: e.target.value })} /></Field>
            <Field label="Contact phone"><input value={editVendor.contactPhone || ''} onChange={(e) => setEditVendor({ ...editVendor, contactPhone: e.target.value })} /></Field>
            <Field label="Contact email"><input value={editVendor.contactEmail || ''} onChange={(e) => setEditVendor({ ...editVendor, contactEmail: e.target.value })} /></Field>
            {editVendor.id && <Field label="Status"><Select value={editVendor.active ? '1' : '0'} onChange={(v) => setEditVendor({ ...editVendor, active: v === '1' })} options={[{ value: '1', label: 'Active' }, { value: '0', label: 'Inactive' }]} /></Field>}
          </div>
          {error && <div className="error">{error}</div>}
        </Modal>
      )}
    </>
  );
}
