import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CONCIERGE_STATUSES, conciergeMargin, fmtMoney, type ConciergeRequest } from '@shared';
import { api } from '../api';
import { useAuth, isStaff } from '../auth';
import { useT, label } from '../i18n';
import { Select, StatusBadge, enumOptions, fmtDateTime } from '../components/ui';
import { ConciergeForm } from './CaseDetail';

const COLS = CONCIERGE_STATUSES.filter((s) => s !== 'CANCELLED');

export function Concierge() {
  const { t } = useT();
  const { user } = useAuth();
  const nav = useNavigate();
  const [rows, setRows] = useState<ConciergeRequest[]>([]);
  const [mine, setMine] = useState(user?.role === 'CONCIERGE_AGENT');
  const [includeDone, setIncludeDone] = useState(false);
  const [agents, setAgents] = useState<any[]>([]);
  const [newFor, setNewFor] = useState<number | null>(null);
  const [myCases, setMyCases] = useState<any[]>([]);
  const staff = isStaff(user);
  const load = () => api(`/concierge?${mine ? 'mine=1&' : ''}${includeDone ? 'includeDone=1' : ''}`).then(setRows);
  useEffect(() => {
    load();
  }, [mine, includeDone]);
  useEffect(() => {
    if (staff && user?.role !== 'CONCIERGE_AGENT') api('/users').then((u) => setAgents(u.filter((x: any) => ['CONCIERGE_AGENT', 'COORDINATOR'].includes(x.role)))).catch(() => {});
    if (!staff) api('/cases').then(setMyCases);
  }, []);
  const patch = (id: number, body: any) => api(`/concierge/${id}`, { method: 'PATCH', body }).then(load);
  const totals = rows.reduce((a, r) => ({ price: a.price + (r.price || 0), cost: a.cost + (r.cost || 0) }), { price: 0, cost: 0 });

  return (
    <>
      <div className="topbar">
        <div>
          <h1>{t('concierge')}</h1>
          {staff && <div className="muted small">{rows.length} requests · billed {fmtMoney(totals.price)} · net margin {fmtMoney(totals.price - totals.cost)} ({conciergeMargin(totals.price, totals.cost).marginPct}%)</div>}
        </div>
        <div className="actions">
          {staff && <label className="small"><input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> Assigned to me</label>}
          <label className="small"><input type="checkbox" checked={includeDone} onChange={(e) => setIncludeDone(e.target.checked)} /> Show delivered</label>
          {!staff && myCases[0] && <button className="btn primary" onClick={() => setNewFor(myCases[0].id)}>+ {t('newRequest')}</button>}
        </div>
      </div>

      {staff ? (
        <div className="board">
          {COLS.map((status) => {
            const items = rows.filter((r) => r.status === status);
            return (
              <div className="col" key={status}>
                <h3><span>{label(status)}</span><span>{items.length}</span></h3>
                {items.map((r) => (
                  <div className="kcard" key={r.id}>
                    <div className="row between">
                      <StatusBadge status={r.type} />
                      <span className="small muted">{fmtDateTime(r.scheduledAt)}</span>
                    </div>
                    <div className="name" style={{ marginTop: 4 }}>{r.title}</div>
                    <div className="meta" onClick={() => nav(`/cases/${r.caseId}`)} style={{ color: 'var(--brand)' }}>{r.patientName} · {r.caseNo}</div>
                    <div className="meta">{r.vendorName || 'No vendor'} · {fmtMoney(r.price, r.currency)}</div>
                    <div className="row" style={{ marginTop: 8, gap: 6 }}>
                      {agents.length > 0 ? (
                        <Select value={r.assignedAgentId || ''} onChange={(v) => patch(r.id, { assignedAgentId: v ? +v : null })} placeholder="Assign…" options={agents.map((a) => ({ value: a.id, label: a.name }))} />
                      ) : (
                        <span className="small muted">{r.assignedAgentName || 'Unassigned'}</span>
                      )}
                      <Select value={r.status} onChange={(v) => patch(r.id, { status: v })} options={enumOptions(CONCIERGE_STATUSES)} />
                    </div>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="card">
          <table className="tbl">
            <thead><tr><th>Service</th><th>Request</th><th>When</th><th className="num">Price</th><th>Status</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td><StatusBadge status={r.type} /></td>
                  <td>{r.title}{r.details && <div className="small muted">{r.details}</div>}{r.vendorName && <div className="small muted">{r.vendorName}</div>}</td>
                  <td className="small">{fmtDateTime(r.scheduledAt)}</td>
                  <td className="num">{fmtMoney(r.price, r.currency)}</td>
                  <td><StatusBadge status={r.status} /></td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={5} className="empty">No concierge requests yet. Ask us for flights, hotels, transfers, translators, visa help and more.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      {newFor && <ConciergeForm caseId={newFor} onDone={load} onClose={() => setNewFor(null)} />}
    </>
  );
}
