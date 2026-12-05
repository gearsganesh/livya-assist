import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CASE_PRIORITIES, CASE_SOURCES, PIPELINE_STAGES, fmtMoney, type Case } from '@shared';
import { api } from '../api';
import { useAuth } from '../auth';
import { useT, label } from '../i18n';
import { Field, Modal, Select, StageBadge, StatusBadge, enumOptions, fmtDate, useAction } from '../components/ui';

export function Cases() {
  const { t } = useT();
  const { user } = useAuth();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const [cases, setCases] = useState<Case[]>([]);
  const [view, setView] = useState<'board' | 'list'>('board');
  const [q, setQ] = useState('');
  const [showNew, setShowNew] = useState(params.get('new') === '1');
  const stageFilter = params.get('stage') || '';

  const load = () => api(`/cases?q=${encodeURIComponent(q)}${stageFilter ? `&stage=${stageFilter}` : ''}`).then(setCases);
  useEffect(() => {
    load();
  }, [q, stageFilter]);

  return (
    <>
      <div className="topbar">
        <h1>{t('cases')}</h1>
        <div className="actions">
          <input className="input" style={{ width: 220 }} placeholder={t('search') + '…'} value={q} onChange={(e) => setQ(e.target.value)} />
          {stageFilter && (
            <button className="btn sm" onClick={() => setParams({})}>
              ✕ {label(stageFilter)}
            </button>
          )}
          <button className={`btn sm ${view === 'board' ? 'primary' : ''}`} onClick={() => setView('board')}>
            {t('board')}
          </button>
          <button className={`btn sm ${view === 'list' ? 'primary' : ''}`} onClick={() => setView('list')}>
            {t('list')}
          </button>
          {user?.role !== 'CONCIERGE_AGENT' && (
            <button className="btn primary" onClick={() => setShowNew(true)}>
              + {t('newCase')}
            </button>
          )}
        </div>
      </div>

      {view === 'board' ? (
        <div className="board">
          {PIPELINE_STAGES.filter((s) => !stageFilter || s === stageFilter).map((stage) => {
            const items = cases.filter((c) => c.stage === stage);
            return (
              <div className="col" key={stage}>
                <h3>
                  <span>{label(stage)}</span>
                  <span>{items.length}</span>
                </h3>
                {items.map((c) => (
                  <div className="kcard" key={c.id} onClick={() => nav(`/cases/${c.id}`)}>
                    <div className="no">
                      {c.caseNo} · {c.centerName?.replace('LIVYA ', '')}
                    </div>
                    <div className="name">{c.patientName}</div>
                    <div className="meta">
                      {c.specialty}
                      {c.procedure ? ` — ${c.procedure}` : ''}
                    </div>
                    <div className="row between" style={{ marginTop: 6 }}>
                      <span className="small muted">{c.hospitalName || 'No hospital yet'}</span>
                      {c.priority !== 'NORMAL' && <StatusBadge status={c.priority} />}
                    </div>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="card tbl-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>Case</th>
                <th>{t('patient')}</th>
                <th>{t('specialty')}</th>
                <th>{t('hospital')}</th>
                <th>{t('coordinator')}</th>
                <th>Referred by</th>
                <th>{t('stage')}</th>
                <th>{t('priority')}</th>
                <th className="num">Value</th>
                <th>Updated</th>
              </tr>
            </thead>
            <tbody>
              {cases.map((c) => (
                <tr key={c.id} className="click" onClick={() => nav(`/cases/${c.id}`)}>
                  <td>
                    <b>{c.caseNo}</b>
                    <div className="small muted">{c.centerName}</div>
                  </td>
                  <td>{c.patientName}</td>
                  <td>
                    {c.specialty}
                    <div className="small muted">{c.procedure}</div>
                  </td>
                  <td>{c.hospitalName || '—'}</td>
                  <td>{c.coordinatorName || '—'}</td>
                  <td className="small">{c.referrerName || '—'}</td>
                  <td>
                    <StageBadge stage={c.stage} />
                  </td>
                  <td>
                    <StatusBadge status={c.priority} />
                  </td>
                  <td className="num">{fmtMoney(c.estimatedValue, c.currency)}</td>
                  <td className="small muted">{fmtDate(c.updatedAt)}</td>
                </tr>
              ))}
              {cases.length === 0 && (
                <tr>
                  <td colSpan={10} className="empty">
                    No cases.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {showNew && (
        <NewCaseModal
          onClose={() => {
            setShowNew(false);
            setParams({});
          }}
          onCreated={(c) => nav(`/cases/${c.id}`)}
        />
      )}
    </>
  );
}

export function NewCaseModal({ onClose, onCreated, patientId }: { onClose: () => void; onCreated: (c: Case) => void; patientId?: number }) {
  const { t } = useT();
  const { user } = useAuth();
  const [patients, setPatients] = useState<any[]>([]);
  const [hospitals, setHospitals] = useState<any[]>([]);
  const [team, setTeam] = useState<any[]>([]);
  const [centers, setCenters] = useState<any[]>([]);
  const [referrers, setReferrers] = useState<any[]>([]);
  const [f, setF] = useState<any>({ patientId: patientId || '', specialty: '', procedure: '', priority: 'NORMAL', source: 'WALK_IN', hospitalId: '', coordinatorId: '', referrerId: '', estimatedValue: '', centerId: '', notes: '' });
  const { busy, error, run } = useAction();
  useEffect(() => {
    api('/patients').then(setPatients);
    api('/hospitals').then(setHospitals);
    api('/referrers').then(setReferrers).catch(() => {});
    if (user?.role !== 'CONCIERGE_AGENT') api('/users').then((u) => setTeam(u.filter((x: any) => x.role === 'COORDINATOR' || x.role === 'CENTER_MANAGER'))).catch(() => {});
    if (user?.role === 'SUPER_ADMIN') api('/centers').then(setCenters);
  }, []);
  const submit = () =>
    run(async () => {
      const body: any = { ...f, patientId: +f.patientId, hospitalId: f.hospitalId ? +f.hospitalId : null, coordinatorId: f.coordinatorId ? +f.coordinatorId : null, referrerId: f.referrerId ? +f.referrerId : null, estimatedValue: f.estimatedValue ? +f.estimatedValue : null, centerId: f.centerId ? +f.centerId : undefined };
      onCreated(await api('/cases', { body }));
    });
  const set = (k: string) => (v: any) => setF({ ...f, [k]: v });
  return (
    <Modal
      title={t('newCase')}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>{t('cancel')}</button>
          <button className="btn primary" disabled={busy || !f.patientId || !f.specialty} onClick={submit}>{t('save')}</button>
        </>
      }
    >
      <div className="form-grid">
        <Field label={t('patient')} full>
          <Select value={f.patientId} onChange={set('patientId')} placeholder="Select patient…" options={patients.map((p) => ({ value: p.id, label: `${p.name} · ${p.phone || p.email || ''}` }))} />
        </Field>
        {user?.role === 'SUPER_ADMIN' && (
          <Field label={t('center')}>
            <Select value={f.centerId} onChange={set('centerId')} placeholder="Patient's center" options={centers.map((c) => ({ value: c.id, label: c.name }))} />
          </Field>
        )}
        <Field label={t('specialty')}>
          <input value={f.specialty} onChange={(e) => set('specialty')(e.target.value)} placeholder="e.g. Ophthalmology" />
        </Field>
        <Field label={t('procedure')}>
          <input value={f.procedure} onChange={(e) => set('procedure')(e.target.value)} />
        </Field>
        <Field label={t('hospital')}>
          <Select value={f.hospitalId} onChange={set('hospitalId')} placeholder="Not yet referred" options={hospitals.map((h) => ({ value: h.id, label: `${h.name} (${h.city})` }))} />
        </Field>
        <Field label={t('coordinator')}>
          <Select value={f.coordinatorId} onChange={set('coordinatorId')} placeholder="Unassigned" options={team.map((u) => ({ value: u.id, label: u.name }))} />
        </Field>
        <Field label={t('priority')}>
          <Select value={f.priority} onChange={set('priority')} options={enumOptions(CASE_PRIORITIES)} />
        </Field>
        <Field label="Source">
          <Select value={f.source} onChange={set('source')} options={enumOptions(CASE_SOURCES)} />
        </Field>
        <Field label="Referred by (network member)">
          <Select value={f.referrerId} onChange={set('referrerId')} placeholder="No referrer" options={referrers.map((r) => ({ value: r.id, label: `${r.name}${r.organization ? ` · ${r.organization}` : ''}` }))} />
        </Field>
        <Field label="Estimated value (AED)">
          <input type="number" value={f.estimatedValue} onChange={(e) => set('estimatedValue')(e.target.value)} />
        </Field>
        <Field label="Notes" full>
          <textarea value={f.notes} onChange={(e) => set('notes')(e.target.value)} />
        </Field>
      </div>
      {error && <div className="error" style={{ marginTop: 8 }}>{error}</div>}
    </Modal>
  );
}
