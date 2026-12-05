import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Case } from '@shared';
import { api } from '../api';
import { useAuth } from '../auth';
import { useT } from '../i18n';
import { StageBadge, fmtDate } from '../components/ui';

/** Patient web view: if there is one active case, show it directly; else pick. */
export function PatientHome() {
  const { t } = useT();
  const { user } = useAuth();
  const nav = useNavigate();
  const [cases, setCases] = useState<Case[] | null>(null);
  useEffect(() => {
    api('/cases?includeClosed=1').then(setCases);
  }, []);
  const active = (cases || []).filter((c) => !['CLOSED', 'CANCELLED'].includes(c.stage));
  useEffect(() => {
    if (active.length === 1) nav(`/cases/${active[0].id}`, { replace: true });
  }, [cases]);
  if (!cases) return <div className="empty">Loading…</div>;
  return (
    <>
      <div className="topbar">
        <div>
          <h1>{t('myJourney')}</h1>
          <div className="muted">{t('welcome')}, {user?.name}</div>
        </div>
      </div>
      <div className="grid cols-2">
        {cases.map((c) => (
          <div className="card" key={c.id} style={{ cursor: 'pointer' }} onClick={() => nav(`/cases/${c.id}`)}>
            <h2><span>{c.specialty}{c.procedure ? ` — ${c.procedure}` : ''}</span><StageBadge stage={c.stage} /></h2>
            <div className="small muted">{c.caseNo} · {c.hospitalName || 'Hospital to be confirmed'} · opened {fmtDate(c.createdAt)}</div>
          </div>
        ))}
        {cases.length === 0 && <div className="empty">No treatment journey yet. Your LIVYA coordinator will open one for you.</div>}
      </div>
    </>
  );
}
