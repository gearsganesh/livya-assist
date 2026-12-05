import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { REFERRER_TYPES, fmtMoney, type ReferralReportRow, type Referrer } from '@shared';
import { api } from '../api';
import { useAuth, isManager, isSuper } from '../auth';
import { useT, label } from '../i18n';
import { Field, Modal, Select, StageBadge, Stat, Tabs, deleteRecord, enumOptions, fmtDate, useAction } from '../components/ui';

const EMPTY = { name: '', type: 'DOCTOR', organization: '', specialty: '', city: '', country: '', phone: '', email: '', notes: '', centerId: '' };

/** Referral network: members (doctors, coaches, clinics, coordinators, corporates) and the conversion report. */
export function Referrals() {
  const { t } = useT();
  const { user } = useAuth();
  const nav = useNavigate();
  const [tab, setTab] = useState<'members' | 'report'>('members');
  const [rows, setRows] = useState<Referrer[]>([]);
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [edit, setEdit] = useState<any>(null);
  const [open, setOpen] = useState<any>(null);
  const [centers, setCenters] = useState<any[]>([]);
  const { busy, error, run } = useAction();
  const load = () => api(`/referrers?q=${encodeURIComponent(q)}&type=${type}`).then(setRows);
  useEffect(() => {
    load();
  }, [q, type]);
  useEffect(() => {
    if (user?.role === 'SUPER_ADMIN') api('/centers').then(setCenters);
  }, []);
  const save = () =>
    run(async () => {
      const { id, centerName, totalPatients, convertedPatients, convertedValue, createdAt, active, ...body } = edit;
      Object.keys(body).forEach((k) => body[k] === '' && delete body[k]);
      if (body.centerId) body.centerId = +body.centerId;
      if (id) await api(`/referrers/${id}`, { method: 'PATCH', body: { ...body, active: edit.active !== 0 } });
      else await api('/referrers', { body });
      setEdit(null);
      load();
    });
  const totals = rows.reduce((a, r) => ({ p: a.p + (r.totalPatients || 0), c: a.c + (r.convertedPatients || 0), v: a.v + (r.convertedValue || 0) }), { p: 0, c: 0, v: 0 });

  return (
    <>
      <div className="topbar">
        <div>
          <h1>{t('referralNetwork')}</h1>
          <div className="muted small">Doctors, health coaches, clinics, medical-tourism coordinators and corporates who send patients to LIVYA</div>
        </div>
        <div className="actions">
          {tab === 'members' && (
            <>
              <input className="input" style={{ width: 220 }} placeholder={t('search') + '…'} value={q} onChange={(e) => setQ(e.target.value)} />
              <Select value={type} onChange={setType} placeholder="All types" options={enumOptions(REFERRER_TYPES)} />
              <button className="btn primary" onClick={() => setEdit({ ...EMPTY })}>+ Add member</button>
            </>
          )}
        </div>
      </div>
      <div className="grid cols-3">
        <Stat label="Network members" value={rows.length} />
        <Stat label="Patients referred (lifetime)" value={totals.p} sub={`${totals.c} converted · ${totals.p ? Math.round((totals.c / totals.p) * 100) : 0}%`} />
        <Stat label="Converted business" value={fmtMoney(totals.v)} sub="Accepted hospital quotations on converted cases" />
      </div>
      <div style={{ marginTop: 14 }}>
        <Tabs tabs={[{ id: 'members', label: 'Members', count: rows.length }, { id: 'report', label: 'Referral report' }]} active={tab} onChange={(id) => setTab(id as any)} />
      </div>

      {tab === 'members' && (
        <div className="card tbl-wrap">
          <table className="tbl">
            <thead><tr><th>Member</th><th>Type</th><th>Location</th><th>Contact</th><th>{t('center')}</th><th className="num">Patients</th><th className="num">Converted</th><th className="num">Converted business</th><th></th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="click" onClick={() => api(`/referrers/${r.id}`).then(setOpen)}>
                  <td><b>{r.name}</b>{r.organization && <div className="small muted">{r.organization}{r.specialty ? ` · ${r.specialty}` : ''}</div>}</td>
                  <td><span className="badge brand">{label(r.type)}</span></td>
                  <td className="small">{[r.city, r.country].filter(Boolean).join(', ') || '—'}</td>
                  <td className="small">{r.phone}<div className="muted">{r.email}</div></td>
                  <td className="small">{r.centerName || 'All'}</td>
                  <td className="num"><b>{r.totalPatients}</b></td>
                  <td className="num">{r.convertedPatients}{r.totalPatients ? <span className="small muted"> ({Math.round(((r.convertedPatients || 0) / r.totalPatients) * 100)}%)</span> : null}</td>
                  <td className="num">{fmtMoney(r.convertedValue)}</td>
                  <td>
                    <div className="row">
                      <button className="btn sm" onClick={(e) => { e.stopPropagation(); nav(`/patients?referrerId=${r.id}`); }}>Patients</button>
                      {(isManager(user) || user?.role === 'COORDINATOR') && <button className="btn sm ghost" onClick={(e) => { e.stopPropagation(); setEdit({ ...EMPTY, ...r, centerId: r.centerId || '' }); }}>Edit</button>}
                    </div>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={9} className="empty">No referral members yet. Add your doctors, coaches and coordinators to start tracking where patients come from.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'report' && <ReferralReport members={rows} />}

      {edit && (
        <Modal title={edit.id ? 'Edit member' : 'Add referral network member'} onClose={() => setEdit(null)} footer={<>{edit.id && isSuper(user) && <button className="btn danger" onClick={() => deleteRecord(`/admin/referrer/${edit.id}`, `referral member ${edit.name}`, () => { setEdit(null); load(); })}>Delete</button>}<button className="btn" onClick={() => setEdit(null)}>{t('cancel')}</button><button className="btn primary" disabled={busy || !edit.name} onClick={save}>{t('save')}</button></>}>
          <div className="form-grid">
            <Field label="Name" full><input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="Dr. / organisation / coordinator name" /></Field>
            <Field label="Type"><Select value={edit.type} onChange={(v) => setEdit({ ...edit, type: v })} options={enumOptions(REFERRER_TYPES)} /></Field>
            <Field label="Organisation"><input value={edit.organization || ''} onChange={(e) => setEdit({ ...edit, organization: e.target.value })} /></Field>
            <Field label="Specialty"><input value={edit.specialty || ''} onChange={(e) => setEdit({ ...edit, specialty: e.target.value })} /></Field>
            {user?.role === 'SUPER_ADMIN' && <Field label="Linked center"><Select value={edit.centerId} onChange={(v) => setEdit({ ...edit, centerId: v })} placeholder="All centers" options={centers.map((c) => ({ value: c.id, label: c.name }))} /></Field>}
            <Field label="City"><input value={edit.city || ''} onChange={(e) => setEdit({ ...edit, city: e.target.value })} /></Field>
            <Field label="Country"><input value={edit.country || ''} onChange={(e) => setEdit({ ...edit, country: e.target.value })} /></Field>
            <Field label="Phone"><input value={edit.phone || ''} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} /></Field>
            <Field label="Email"><input value={edit.email || ''} onChange={(e) => setEdit({ ...edit, email: e.target.value })} /></Field>
            {edit.id && <Field label="Status"><Select value={edit.active === 0 ? '0' : '1'} onChange={(v) => setEdit({ ...edit, active: +v })} options={[{ value: '1', label: 'Active' }, { value: '0', label: 'Inactive' }]} /></Field>}
            <Field label="Notes (agreement, referral fee terms, preferred specialties…)" full><textarea value={edit.notes || ''} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} /></Field>
          </div>
          {error && <div className="error">{error}</div>}
        </Modal>
      )}

      {open && (
        <Modal title={open.name} onClose={() => setOpen(null)} footer={<><button className="btn" onClick={() => nav(`/patients?referrerId=${open.id}`)}>View patients</button><button className="btn" onClick={() => setOpen(null)}>Close</button></>}>
          <div className="small muted" style={{ marginBottom: 10 }}>
            {label(open.type)}{open.organization ? ` · ${open.organization}` : ''}{open.city ? ` · ${open.city}` : ''}{open.phone ? ` · ${open.phone}` : ''}{open.email ? ` · ${open.email}` : ''}
            {open.notes && <div style={{ marginTop: 6 }}>{open.notes}</div>}
          </div>
          <table className="tbl">
            <thead><tr><th>Case</th><th>Patient</th><th>Treatment</th><th>Stage</th><th className="num">Value</th><th>Opened</th></tr></thead>
            <tbody>
              {open.cases.map((c: any) => (
                <tr key={c.id} className="click" onClick={() => nav(`/cases/${c.id}`)}>
                  <td>{c.caseNo}</td>
                  <td><b>{c.patientName}</b></td>
                  <td className="small">{c.specialty}{c.procedure ? ` — ${c.procedure}` : ''}<div className="muted">{c.hospitalName || ''}</div></td>
                  <td><StageBadge stage={c.stage} /></td>
                  <td className="num">{fmtMoney(c.value, c.currency)}</td>
                  <td className="small muted">{fmtDate(c.createdAt)}</td>
                </tr>
              ))}
              {open.cases.length === 0 && <tr><td colSpan={6} className="empty">No patients referred yet.</td></tr>}
            </tbody>
          </table>
        </Modal>
      )}
    </>
  );
}

function ReferralReport({ members }: { members: Referrer[] }) {
  const thisYear = String(new Date().getFullYear());
  const [group, setGroup] = useState<'month' | 'year'>('month');
  const [year, setYear] = useState(thisYear);
  const [referrerId, setReferrerId] = useState('');
  const [type, setType] = useState('');
  const [rows, setRows] = useState<ReferralReportRow[]>([]);
  useEffect(() => {
    api(`/referrers/report/summary?group=${group}&year=${group === 'month' ? year : ''}&referrerId=${referrerId}&type=${type}`).then(setRows);
  }, [group, year, referrerId, type]);

  const periods = useMemo(() => Array.from(new Set(rows.map((r) => r.period))).sort().reverse(), [rows]);
  const sum = (list: ReferralReportRow[], k: keyof ReferralReportRow) => list.reduce((s, r) => s + (Number(r[k]) || 0), 0);
  const grand = { patients: sum(rows, 'patients'), converted: sum(rows, 'converted'), convertedValue: sum(rows, 'convertedValue'), commission: sum(rows, 'commission'), concierge: sum(rows, 'concierge'), totalBusiness: sum(rows, 'totalBusiness') };
  const periodLabel = (p: string) => (p.length === 7 ? new Date(p + '-01T00:00:00').toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : p);

  const exportCsv = () => {
    const head = ['Period', 'Referrer', 'Type', 'Organisation', 'Patients', 'Converted', 'Conversion %', 'Converted business (AED)', 'LIVYA commission (AED)', 'Concierge & ancillary (AED)', 'Total business (AED)'];
    const lines = rows.map((r) => [r.period, r.referrerName, label(r.referrerType), r.organization || '', r.patients, r.converted, r.conversionPct, r.convertedValue, r.commission, r.concierge, r.totalBusiness]);
    const csv = [head, ...lines].map((l) => l.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const filename = `livya-referral-report-${group}-${group === 'month' ? year : 'all-years'}.csv`;
    // In the hosted prototype the viewer grants downloads through the platform; elsewhere a plain download works.
    const claude = (window as any).claude;
    if (claude?.use) {
      claude.use('downloads').then((d: any) => {
        if (d) d.save({ filename, data: csv }).catch(() => {});
        else plainDownload(csv, filename);
      });
      return;
    }
    plainDownload(csv, filename);
  };
  const plainDownload = (csv: string, filename: string) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = filename;
    a.click();
  };

  const years = Array.from({ length: 4 }, (_, i) => String(+thisYear - i));
  return (
    <>
      <div className="row between" style={{ marginBottom: 12 }}>
        <div className="row">
          <button className={`btn sm ${group === 'month' ? 'primary' : ''}`} onClick={() => setGroup('month')}>Monthly</button>
          <button className={`btn sm ${group === 'year' ? 'primary' : ''}`} onClick={() => setGroup('year')}>Yearly</button>
          {group === 'month' && <Select value={year} onChange={setYear} options={years.map((y) => ({ value: y, label: y }))} />}
          <Select value={referrerId} onChange={setReferrerId} placeholder="All members" options={members.map((m) => ({ value: m.id, label: m.name }))} />
          <Select value={type} onChange={setType} placeholder="All types" options={enumOptions(REFERRER_TYPES)} />
        </div>
        <button className="btn sm" onClick={exportCsv} disabled={!rows.length}>Export CSV</button>
      </div>
      <div className="grid cols-4">
        <Stat label="Patients referred" value={grand.patients} sub={group === 'month' ? year : 'All years'} />
        <Stat label="Converted" value={grand.converted} sub={`${grand.patients ? Math.round((grand.converted / grand.patients) * 100) : 0}% conversion`} />
        <Stat label="Converted business" value={fmtMoney(grand.convertedValue)} sub={`LIVYA commission ${fmtMoney(grand.commission)}`} />
        <Stat label="Total business incl. concierge" value={fmtMoney(grand.totalBusiness)} sub={`Concierge & ancillary ${fmtMoney(grand.concierge)}`} />
      </div>
      <div className="small muted" style={{ margin: '10px 0' }}>Patients are counted by the month the case was opened. A patient counts as converted once the hospital quotation is accepted (stage Accepted or later). Converted business = accepted quotation value; total business adds concierge and ancillary services billed on those cases.</div>
      {periods.map((p) => {
        const list = rows.filter((r) => r.period === p);
        return (
          <div className="card tbl-wrap" key={p} style={{ marginTop: 12 }}>
            <h2>
              <span>{periodLabel(p)}</span>
              <span className="small muted">{sum(list, 'patients')} patients · {sum(list, 'converted')} converted · {fmtMoney(sum(list, 'totalBusiness'))}</span>
            </h2>
            <table className="tbl">
              <thead><tr><th>Referrer</th><th>Type</th><th className="num">Patients</th><th className="num">Converted</th><th className="num">Conv. %</th><th className="num">Converted business</th><th className="num">LIVYA commission</th><th className="num">Concierge & ancillary</th><th className="num">Total business</th></tr></thead>
              <tbody>
                {list.map((r) => (
                  <tr key={r.referrerId + r.period}>
                    <td><b>{r.referrerName}</b>{r.organization && <div className="small muted">{r.organization}</div>}</td>
                    <td><span className="badge">{label(r.referrerType)}</span></td>
                    <td className="num">{r.patients}</td>
                    <td className="num">{r.converted}</td>
                    <td className="num">{r.conversionPct}%</td>
                    <td className="num">{fmtMoney(r.convertedValue)}</td>
                    <td className="num">{fmtMoney(r.commission)}</td>
                    <td className="num">{fmtMoney(r.concierge)}</td>
                    <td className="num"><b>{fmtMoney(r.totalBusiness)}</b></td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={2}><b>Total</b></td>
                  <td className="num"><b>{sum(list, 'patients')}</b></td>
                  <td className="num"><b>{sum(list, 'converted')}</b></td>
                  <td className="num">{sum(list, 'patients') ? Math.round((sum(list, 'converted') / sum(list, 'patients')) * 100) : 0}%</td>
                  <td className="num"><b>{fmtMoney(sum(list, 'convertedValue'))}</b></td>
                  <td className="num">{fmtMoney(sum(list, 'commission'))}</td>
                  <td className="num">{fmtMoney(sum(list, 'concierge'))}</td>
                  <td className="num"><b>{fmtMoney(sum(list, 'totalBusiness'))}</b></td>
                </tr>
              </tfoot>
            </table>
          </div>
        );
      })}
      {rows.length === 0 && <div className="card empty">No referred patients in this period.</div>}
    </>
  );
}
