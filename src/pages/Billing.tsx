import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { INVOICE_STATUSES, INVOICE_TYPES, fmtMoney, type Invoice } from '@shared';
import { api } from '../api';
import { useAuth, isStaff, isManager, isSuper } from '../auth';
import { useT } from '../i18n';
import { Field, Modal, Select, Stat, StatusBadge, deleteRecord, enumOptions, fmtDate, useAction } from '../components/ui';

export function Billing() {
  const { t } = useT();
  const { user } = useAuth();
  const nav = useNavigate();
  const [rows, setRows] = useState<Invoice[]>([]);
  const [slabs, setSlabs] = useState<any[]>([]);
  const [status, setStatus] = useState('');
  const [type, setType] = useState('');
  const [pay, setPay] = useState<{ inv: Invoice; amount: string } | null>(null);
  const { error, run } = useAction();
  const staff = isStaff(user);
  const canPay = isManager(user) || user?.role === 'COORDINATOR';
  const load = () => api(`/billing/invoices?status=${status}&type=${type}`).then(setRows);
  useEffect(() => {
    load();
  }, [status, type]);
  useEffect(() => {
    if (user?.role !== 'PATIENT' && user?.role !== 'CONCIERGE_AGENT') api('/billing/commission-slabs').then(setSlabs).catch(() => {});
  }, []);
  const sum = (f: (i: Invoice) => number) => rows.reduce((s, i) => s + f(i), 0);

  return (
    <>
      <div className="topbar">
        <h1>{user?.role === 'HOSPITAL_USER' ? t('settlements') : t('billing')}</h1>
        <div className="actions">
          <Select value={type} onChange={setType} placeholder="All types" options={enumOptions(INVOICE_TYPES)} />
          <Select value={status} onChange={setStatus} placeholder="All statuses" options={enumOptions(INVOICE_STATUSES)} />
        </div>
      </div>
      <div className="grid cols-3">
        <Stat label="Invoiced" value={fmtMoney(sum((i) => i.amount))} />
        <Stat label={t('paid')} value={fmtMoney(sum((i) => i.paidAmount))} />
        <Stat label="Outstanding" value={fmtMoney(sum((i) => (['DUE', 'PARTIAL'].includes(i.status) ? i.amount - i.paidAmount : 0)))} />
      </div>

      {slabs.length > 0 && (
        <div className="card" style={{ marginTop: 14 }}>
          <h2>Hospital commission slabs — current quarter</h2>
          <div className="small muted" style={{ marginBottom: 8 }}>Volume-tiered coordination fee: 1–5 patients 25% · 6–10 30% · 11+ 35%. 25% of each commission is payable within 7 working days of the hospital receiving payment; the balance is settled quarterly.</div>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>{t('hospital')}</th><th>MOU</th><th className="num">Patients this quarter</th><th className="num">Current rate</th><th className="num">To next tier</th><th className="num">Gross billed</th><th className="num">Commission</th><th className="num">Collected</th></tr></thead>
              <tbody>
                {slabs.map((s) => (
                  <tr key={s.hospitalId}>
                    <td><b>{s.hospitalName}</b></td>
                    <td><StatusBadge status={s.mouStatus} /></td>
                    <td className="num">{s.volume}</td>
                    <td className="num"><b>{s.ratePct}%</b></td>
                    <td className="num small muted">{s.patientsToNextTier ? `${s.patientsToNextTier} more` : '—'}</td>
                    <td className="num">{fmtMoney(s.gross)}</td>
                    <td className="num">{fmtMoney(s.commission)}</td>
                    <td className="num">{fmtMoney(s.paid)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="card tbl-wrap" style={{ marginTop: 14 }}>
        {error && <div className="error">{error}</div>}
        <table className="tbl">
          <thead><tr><th>Invoice</th><th>Type</th><th>Case</th><th>Party</th><th className="num">Gross</th><th className="num">Rate</th><th className="num">Amount</th><th className="num">Paid</th><th>Due</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {rows.map((i) => (
              <tr key={i.id}>
                <td><b>{i.invoiceNo}</b><div className="small muted">{fmtDate(i.createdAt)}</div></td>
                <td><StatusBadge status={i.type} /></td>
                <td><a onClick={() => nav(`/cases/${i.caseId}`)}>{i.caseNo}</a></td>
                <td className="small">{i.hospitalName || i.patientName}</td>
                <td className="num">{fmtMoney(i.grossAmount, i.currency)}</td>
                <td className="num">{i.ratePct ? `${i.ratePct}%` : '—'}</td>
                <td className="num"><b>{fmtMoney(i.amount, i.currency)}</b></td>
                <td className="num">{fmtMoney(i.paidAmount, i.currency)}</td>
                <td className="small">{fmtDate(i.dueDate)}</td>
                <td><StatusBadge status={i.status} /></td>
                <td>
                  <div className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
                    {staff && canPay && ['DUE', 'PARTIAL'].includes(i.status) && <button className="btn sm" onClick={() => setPay({ inv: i, amount: String(i.amount - i.paidAmount) })}>Record payment</button>}
                    {isSuper(user) && <InvoiceAdmin inv={i} onDone={load} />}
                  </div>
                </td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={11} className="empty">No invoices.</td></tr>}
          </tbody>
        </table>
      </div>
      {pay && (
        <Modal title={`Record payment — ${pay.inv.invoiceNo}`} onClose={() => setPay(null)} footer={<><button className="btn" onClick={() => setPay(null)}>{t('cancel')}</button><button className="btn primary" onClick={() => run(() => api(`/billing/invoices/${pay.inv.id}/payments`, { body: { amount: +pay.amount } })).then(() => { setPay(null); load(); })}>{t('save')}</button></>}>
          <Field label="Amount received"><input type="number" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} /></Field>
        </Modal>
      )}
    </>
  );
}

/** Super Admin: void (keeps the record, stops it counting) or delete an invoice. */
export function InvoiceAdmin({ inv, onDone }: { inv: { id: number; invoiceNo: string; status: string }; onDone: () => void }) {
  const voidIt = async () => {
    const reason = window.prompt(`Void ${inv.invoiceNo}? It stays on record but no longer counts as billed. Reason (optional):`);
    if (reason === null) return;
    try {
      await api(`/billing/invoices/${inv.id}/void`, { body: { reason } });
      onDone();
    } catch (e: any) {
      alert(e.message || String(e));
    }
  };
  return (
    <>
      {inv.status !== 'VOID' && <button className="btn sm" onClick={voidIt}>Void</button>}
      <button className="btn sm danger" onClick={() => deleteRecord(`/admin/invoice/${inv.id}`, `invoice ${inv.invoiceNo}`, onDone)}>Delete</button>
    </>
  );
}
