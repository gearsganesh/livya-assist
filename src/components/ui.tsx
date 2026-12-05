import { type ReactNode, useState } from 'react';
import type { CaseStage } from '@shared';
import { label } from '../i18n';
import { api } from '../api';

export function Badge({ children, tone = '' }: { children: ReactNode; tone?: '' | 'brand' | 'ok' | 'warn' | 'info' | 'danger' | 'muted' }) {
  return <span className={`badge ${tone}`}>{children}</span>;
}

const STAGE_TONE: Record<CaseStage, any> = {
  ENQUIRY: 'muted',
  ASSESSMENT: 'info',
  QUOTATION: 'info',
  ACCEPTED: 'brand',
  TRAVEL_PLANNED: 'warn',
  IN_TREATMENT: 'brand',
  DISCHARGED: 'ok',
  FOLLOW_UP: 'ok',
  CLOSED: 'muted',
  CANCELLED: 'danger',
};
export const StageBadge = ({ stage }: { stage: string }) => <Badge tone={STAGE_TONE[stage as CaseStage] || ''}>{label(stage)}</Badge>;

const STATUS_TONE: Record<string, any> = {
  REQUESTED: 'muted', QUOTED: 'info', CONFIRMED: 'brand', IN_DELIVERY: 'warn', DELIVERED: 'ok', CANCELLED: 'danger',
  DRAFT: 'muted', SENT: 'info', ACCEPTED: 'ok', REJECTED: 'danger', EXPIRED: 'muted',
  DUE: 'warn', PARTIAL: 'info', PAID: 'ok', VOID: 'muted',
  SCHEDULED: 'info', COMPLETED: 'ok', MISSED: 'danger',
  OPEN: 'muted', IN_PROGRESS: 'warn', DONE: 'ok',
  LOW: 'muted', NORMAL: '', HIGH: 'warn', CRITICAL: 'danger',
  APPROVED: 'ok', APPLIED: 'info', PENDING: 'warn', NOT_REQUIRED: 'muted',
};
export const StatusBadge = ({ status }: { status: string }) => <Badge tone={STATUS_TONE[status] ?? ''}>{label(status)}</Badge>;

export function Modal({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-label={title}>
        <h2>{title}</h2>
        {children}
        {footer && <div className="foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Field({ label: l, children, full }: { label: string; children: ReactNode; full?: boolean }) {
  return (
    <div className={`field ${full ? 'full' : ''}`}>
      <label>{l}</label>
      {children}
    </div>
  );
}

export function Select({ value, onChange, options, placeholder }: { value: any; onChange: (v: string) => void; options: { value: any; label: string }[]; placeholder?: string }) {
  return (
    <select value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export const enumOptions = (values: readonly string[]) => values.map((v) => ({ value: v, label: label(v) }));

export function Tabs({ tabs, active, onChange }: { tabs: { id: string; label: string; count?: number }[]; active: string; onChange: (id: string) => void }) {
  return (
    <div className="tabs">
      {tabs.map((t) => (
        <button key={t.id} className={active === t.id ? 'active' : ''} onClick={() => onChange(t.id)}>
          {t.label}
          {t.count != null && t.count > 0 ? ` (${t.count})` : ''}
        </button>
      ))}
    </div>
  );
}

export function Stat({ label: l, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="card stat">
      <div className="label">{l}</div>
      <div className="value">{value}</div>
      {sub && <div className="sub">{sub}</div>}
    </div>
  );
}

export const fmtDate = (s?: string | null) => (s ? new Date(s.replace(' ', 'T') + (s.length <= 10 ? 'T00:00:00' : '')).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
export const fmtDateTime = (s?: string | null) => (s ? new Date(s.replace(' ', 'T')).toLocaleString(undefined, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');

/** Tiny helper hook for async actions with error display. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<any>) => {
    setBusy(true);
    setError(null);
    try {
      return await fn();
    } catch (e: any) {
      setError(e.message || String(e));
      throw e;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run, setError };
}

/** Confirm a destructive action. With `typed`, the person must type that word (for whole-case / patient purges). */
export function confirmDanger(message: string, typed?: string) {
  if (!typed) return window.confirm(message);
  const v = window.prompt(`${message}\n\nType ${typed} to confirm.`);
  return (v || '').trim().toUpperCase() === typed.toUpperCase();
}

/** Super Admin delete of one record: confirm, call the API, then refresh (errors are shown in an alert). */
export async function deleteRecord(path: string, what: string, after: () => void, typed?: string) {
  if (!confirmDanger(`Delete ${what}? This cannot be undone.`, typed)) return;
  try {
    await api(path, { method: 'DELETE' });
    after();
  } catch (e: any) {
    alert(e.message || String(e));
  }
}
