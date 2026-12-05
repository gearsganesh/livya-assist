import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { fmtMoney, type DashboardStats } from '@shared';
import { api } from '../api';
import { useAuth } from '../auth';
import { useT, label } from '../i18n';
import { Stat, StatusBadge, fmtDate, fmtDateTime } from '../components/ui';

export function Dashboard() {
  const { t } = useT();
  const { user } = useAuth();
  const nav = useNavigate();
  const [s, setS] = useState<DashboardStats | null>(null);
  const [agenda, setAgenda] = useState<any>({ arrivals: [], appointments: [] });
  useEffect(() => {
    api('/dashboard').then(setS);
    api('/dashboard/agenda').then(setAgenda);
  }, []);
  if (!s) return <div className="empty">Loading…</div>;
  const maxPipe = Math.max(1, ...s.pipeline.map((p) => p.count));

  return (
    <>
      <div className="topbar">
        <div>
          <h1>{t('dashboard')}</h1>
          <div className="muted">
            {t('welcome')}, {user?.name}
          </div>
        </div>
        <div className="actions">
          <button className="btn primary" onClick={() => nav('/cases?new=1')}>
            + {t('newCase')}
          </button>
        </div>
      </div>

      <div className="grid cols-4">
        <Stat label={t('activeCases')} value={s.activeCases} sub={`${s.newEnquiries30d} ${t('newEnquiries').toLowerCase()}`} />
        <Stat label={t('inTreatment')} value={s.inTreatment} sub={`${s.arrivalsNext7d} ${t('arrivals7d').toLowerCase()}`} />
        {user?.role !== 'CONCIERGE_AGENT' && <Stat label={t('commissionDue')} value={fmtMoney(s.commissionDue)} sub={`${t('commissionCollected')}: ${fmtMoney(s.commissionCollected)}`} />}
        <Stat label={t('conciergeRevenue')} value={fmtMoney(s.conciergeRevenue)} sub={`${s.conciergeOpen} ${t('conciergeOpen').toLowerCase()}`} />
      </div>

      <div className="grid cols-2" style={{ marginTop: 14 }}>
        <div className="card">
          <h2>{t('pipeline')}</h2>
          <div className="stack">
            {s.pipeline.map((p) => (
              <div key={p.stage} className="row" style={{ cursor: 'pointer' }} onClick={() => nav(`/cases?stage=${p.stage}`)}>
                <div style={{ width: 120 }} className="small">
                  {label(p.stage)}
                </div>
                <div className="progress" style={{ flex: 1 }}>
                  <span style={{ width: `${(p.count / maxPipe) * 100}%` }} />
                </div>
                <b style={{ width: 24, textAlign: 'end' }}>{p.count}</b>
              </div>
            ))}
          </div>
        </div>
        <div className="card">
          <h2>{t('upcoming')}</h2>
          <h3 className="muted">Arrivals</h3>
          {agenda.arrivals.length === 0 && <div className="muted small">No upcoming travel.</div>}
          {agenda.arrivals.map((a: any) => (
            <div key={a.caseId} className="row between" style={{ padding: '6px 0', borderBottom: '1px solid var(--line)', cursor: 'pointer' }} onClick={() => nav(`/cases/${a.caseId}`)}>
              <div>
                <b>{a.patientName}</b> <span className="muted small">{a.caseNo}</span>
                <div className="small muted">
                  {a.outboundFlight || '—'} → {a.arrivalCity} · {a.hotelName || 'hotel TBD'}
                </div>
              </div>
              <span className="badge warn">{fmtDate(a.departureDate)}</span>
            </div>
          ))}
          <h3 className="muted" style={{ marginTop: 12 }}>
            {t('appointments')}
          </h3>
          {agenda.appointments.map((a: any) => (
            <div key={a.id} className="row between" style={{ padding: '6px 0', borderBottom: '1px solid var(--line)', cursor: 'pointer' }} onClick={() => nav(`/cases/${a.caseId}`)}>
              <div>
                <b>{a.patientName}</b> <span className="muted small">{a.title}</span>
                <div className="small muted">{a.doctor || label(a.type)}</div>
              </div>
              <div className="row">
                <StatusBadge status={a.status} />
                <span className="small">{fmtDateTime(a.startsAt)}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid cols-2" style={{ marginTop: 14 }}>
        <div className="card">
          <h2>{t('center')}s</h2>
          <table className="tbl">
            <thead>
              <tr>
                <th>{t('center')}</th>
                <th className="num">{t('activeCases')}</th>
                <th className="num">Revenue</th>
              </tr>
            </thead>
            <tbody>
              {s.byCenter.map((c) => (
                <tr key={c.centerId}>
                  <td>{c.centerName}</td>
                  <td className="num">{c.cases}</td>
                  <td className="num">{fmtMoney(c.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="card">
          <h2>{t('hospitals')}</h2>
          <table className="tbl">
            <thead>
              <tr>
                <th>{t('hospital')}</th>
                <th className="num">{t('cases')}</th>
                <th className="num">Gross billed</th>
              </tr>
            </thead>
            <tbody>
              {s.byHospital.slice(0, 8).map((h) => (
                <tr key={h.hospitalId}>
                  <td>{h.hospitalName}</td>
                  <td className="num">{h.cases}</td>
                  <td className="num">{fmtMoney(h.gross)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
