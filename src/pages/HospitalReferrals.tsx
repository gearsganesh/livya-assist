import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { fmtMoney, type Case } from '@shared';
import { api } from '../api';
import { useAuth } from '../auth';
import { useT } from '../i18n';
import { Stat, StageBadge, StatusBadge, fmtDate } from '../components/ui';

/** Hospital partner portal: referrals pipeline + quick actions. */
export function HospitalReferrals() {
  const { t } = useT();
  const { extra } = useAuth();
  const nav = useNavigate();
  const [rows, setRows] = useState<Case[]>([]);
  const [slab, setSlab] = useState<any>(null);
  useEffect(() => {
    api('/cases?includeClosed=1').then(setRows);
    api('/billing/commission-slabs').then((s) => setSlab(s[0]));
  }, []);
  const active = rows.filter((c) => !['CLOSED', 'CANCELLED'].includes(c.stage));
  const awaitingQuote = rows.filter((c) => ['ASSESSMENT', 'QUOTATION'].includes(c.stage));
  return (
    <>
      <div className="topbar">
        <div>
          <h1>{t('referrals')} — {extra.hospital?.name}</h1>
          <div className="muted small">LIVYA partner portal · open a referral to send a quotation, upload patient-education or pre/post-op documents, schedule appointments and mark admission or discharge</div>
        </div>
      </div>
      <div className="grid cols-4">
        <Stat label="Active referrals" value={active.length} />
        <Stat label="Awaiting your quotation" value={awaitingQuote.length} />
        <Stat label="Patients this quarter" value={slab?.volume ?? '—'} sub={slab ? `Current fee slab ${slab.ratePct}%${slab.patientsToNextTier ? ` · ${slab.patientsToNextTier} more to next tier` : ''}` : ''} />
        <Stat label="Commission outstanding" value={slab ? fmtMoney(slab.commission - slab.paid) : '—'} sub={slab ? `Collected ${fmtMoney(slab.paid)}` : ''} />
      </div>
      <div className="card tbl-wrap" style={{ marginTop: 14 }}>
        <table className="tbl">
          <thead><tr><th>Case</th><th>{t('patient')}</th><th>{t('specialty')} / {t('procedure')}</th><th>Referring center</th><th>{t('stage')}</th><th>{t('priority')}</th><th className="num">Value</th><th>Updated</th></tr></thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id} className="click" onClick={() => nav(`/cases/${c.id}`)}>
                <td><b>{c.caseNo}</b></td>
                <td>{c.patientName}<div className="small muted">{(c as any).nationality} · {(c as any).preferredLanguage === 'ar' ? 'Arabic' : 'English'}</div></td>
                <td>{c.specialty}<div className="small muted">{c.procedure}</div></td>
                <td className="small">{c.centerName}</td>
                <td><StageBadge stage={c.stage} /></td>
                <td><StatusBadge status={c.priority} /></td>
                <td className="num">{fmtMoney(c.estimatedValue, c.currency)}</td>
                <td className="small muted">{fmtDate(c.updatedAt)}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={8} className="empty">No referrals yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
