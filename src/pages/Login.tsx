import { useState } from 'react';
import { useAuth } from '../auth';
import { useT } from '../i18n';

export function Login() {
  const { sendCode, verifyCode, noRoleEmail, logout } = useAuth();
  const { t, locale, setLocale } = useT();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const act = (fn: () => Promise<void>) => async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (err: any) {
      setError(err.message || String(err));
    } finally {
      setBusy(false);
    }
  };

  const brand = (
    <div className="brand" style={{ color: 'var(--text)' }}>
      <img src="/icons/livya-icon.svg" alt="" className="livya-brand-logo" />
      <div>
        <b style={{ color: 'var(--brand)' }}>LIVYA</b>
        <small className="muted">{t('tagline')}</small>
      </div>
    </div>
  );

  if (noRoleEmail)
    return (
      <div className="login">
        <div className="card">
          {brand}
          <div className="stack">
            <div className="error">
              <b>{noRoleEmail}</b> is signed in but has no LIVYA access yet. Ask your LIVYA administrator to add this email under Team (staff and hospital partners) or Patients (patient app access).
            </div>
            <button className="btn" onClick={logout}>{t('logout')}</button>
          </div>
        </div>
      </div>
    );

  return (
    <div className="login">
      {!sentTo ? (
        <form className="card" onSubmit={act(async () => { await sendCode(email); setSentTo(email.trim().toLowerCase()); })}>
          {brand}
          <div className="stack">
            <div className="field">
              <label>{t('email')}</label>
              <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" autoComplete="email" placeholder="name@company.com" required autoFocus />
            </div>
            {error && <div className="error">{error}</div>}
            <button className="btn primary" disabled={busy || !email} type="submit">
              Send sign-in code
            </button>
            <button type="button" className="btn ghost sm" onClick={() => setLocale(locale === 'en' ? 'ar' : 'en')}>
              {t('language')}
            </button>
          </div>
          <div className="demo">We email you a one-time code. No password needed.</div>
        </form>
      ) : (
        <form className="card" onSubmit={act(() => verifyCode(sentTo, code))}>
          {brand}
          <div className="stack">
            <div className="small muted">
              We sent a code to <b>{sentTo}</b>. Enter it below, or open the sign-in link in that email on this device.
            </div>
            <div className="field">
              <label>Sign-in code</label>
              <input value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 10))} inputMode="numeric" autoComplete="one-time-code" placeholder="123456" required autoFocus />
            </div>
            {error && <div className="error">{error}</div>}
            <button className="btn primary" disabled={busy || code.length < 6} type="submit">
              {t('login')}
            </button>
            <button type="button" className="btn ghost sm" onClick={() => { setSentTo(null); setCode(''); setError(''); }}>
              Use a different email
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
