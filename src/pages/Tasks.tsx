import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TASK_STATUSES } from '@shared';
import { api } from '../api';
import { useAuth, isSuper } from '../auth';
import { useT } from '../i18n';
import { Field, Modal, Select, deleteRecord, enumOptions, fmtDateTime, useAction } from '../components/ui';

export function Tasks() {
  const { t } = useT();
  const { user } = useAuth();
  const nav = useNavigate();
  const [rows, setRows] = useState<any[]>([]);
  const [mine, setMine] = useState(user?.role !== 'SUPER_ADMIN' && user?.role !== 'CENTER_MANAGER');
  const [includeDone, setIncludeDone] = useState(false);
  const [show, setShow] = useState(false);
  const [team, setTeam] = useState<any[]>([]);
  const [cases, setCases] = useState<any[]>([]);
  const [f, setF] = useState<any>({ title: '', details: '', assigneeId: user?.id || '', caseId: '', dueAt: '' });
  const { busy, error, run } = useAction();
  const load = () => api(`/tasks?${mine ? 'mine=1&' : ''}${includeDone ? 'includeDone=1' : ''}`).then(setRows);
  useEffect(() => {
    load();
  }, [mine, includeDone]);
  useEffect(() => {
    if (user?.role !== 'CONCIERGE_AGENT') api('/users').then((u) => setTeam(u.filter((x: any) => !['PATIENT', 'HOSPITAL_USER'].includes(x.role)))).catch(() => {});
    api('/cases').then(setCases);
  }, []);
  const overdue = (d?: string) => d && new Date(d.replace(' ', 'T')) < new Date();
  return (
    <>
      <div className="topbar">
        <h1>{t('tasks')}</h1>
        <div className="actions">
          <label className="small"><input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> Mine</label>
          <label className="small"><input type="checkbox" checked={includeDone} onChange={(e) => setIncludeDone(e.target.checked)} /> Show done</label>
          <button className="btn primary" onClick={() => setShow(true)}>+ Task</button>
        </div>
      </div>
      <div className="card">
        <table className="tbl">
          <thead><tr><th></th><th>Task</th><th>Case</th><th>Assignee</th><th>Due</th><th>Status</th>{isSuper(user) && <th></th>}</tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td><input type="checkbox" checked={r.status === 'DONE'} onChange={(e) => api(`/tasks/${r.id}`, { method: 'PATCH', body: { status: e.target.checked ? 'DONE' : 'OPEN' } }).then(load)} /></td>
                <td><b>{r.title}</b>{r.details && <div className="small muted">{r.details}</div>}</td>
                <td>{r.caseNo ? <a onClick={() => nav(`/cases/${r.caseId}`)}>{r.caseNo}</a> : '—'}</td>
                <td className="small">{r.assigneeName || '—'}</td>
                <td className={`small ${overdue(r.dueAt) && r.status !== 'DONE' ? 'error' : ''}`}>{fmtDateTime(r.dueAt)}</td>
                <td><Select value={r.status} onChange={(v) => api(`/tasks/${r.id}`, { method: 'PATCH', body: { status: v } }).then(load)} options={enumOptions(TASK_STATUSES)} /></td>
                {isSuper(user) && <td><button className="btn sm danger" onClick={() => deleteRecord(`/admin/task/${r.id}`, `task "${r.title}"`, load)}>Delete</button></td>}
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={7} className="empty">All clear.</td></tr>}
          </tbody>
        </table>
      </div>
      {show && (
        <Modal title="New task" onClose={() => setShow(false)} footer={<><button className="btn" onClick={() => setShow(false)}>{t('cancel')}</button><button className="btn primary" disabled={busy || !f.title} onClick={() => run(() => api('/tasks', { body: { title: f.title, details: f.details, assigneeId: f.assigneeId ? +f.assigneeId : null, caseId: f.caseId ? +f.caseId : null, dueAt: f.dueAt ? f.dueAt.replace('T', ' ') : null } })).then(() => { setShow(false); load(); })}>{t('save')}</button></>}>
          <div className="form-grid">
            <Field label="Title" full><input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
            <Field label="Details" full><textarea value={f.details} onChange={(e) => setF({ ...f, details: e.target.value })} /></Field>
            <Field label="Assignee"><Select value={f.assigneeId} onChange={(v) => setF({ ...f, assigneeId: v })} placeholder="Unassigned" options={team.map((u) => ({ value: u.id, label: u.name }))} /></Field>
            <Field label="Case"><Select value={f.caseId} onChange={(v) => setF({ ...f, caseId: v })} placeholder="No case" options={cases.map((c) => ({ value: c.id, label: `${c.caseNo} · ${c.patientName}` }))} /></Field>
            <Field label="Due"><input type="datetime-local" value={f.dueAt} onChange={(e) => setF({ ...f, dueAt: e.target.value })} /></Field>
          </div>
          {error && <div className="error">{error}</div>}
        </Modal>
      )}
    </>
  );
}
