import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../auth';
import { useT, label } from '../i18n';
import { api } from '../api';

export function Layout() {
  const { user, extra, logout } = useAuth();
  const { t, locale, setLocale } = useT();
  if (!user) return null;

  const items: { to: string; label: string; icon: string }[] = [];
  const staff = ['SUPER_ADMIN', 'CENTER_MANAGER', 'COORDINATOR', 'CONCIERGE_AGENT'].includes(user.role);
  if (staff) {
    items.push({ to: '/', label: t('dashboard'), icon: '▦' });
    items.push({ to: '/cases', label: t('cases'), icon: '☰' });
    items.push({ to: '/patients', label: t('patients'), icon: '♥' });
    items.push({ to: '/concierge', label: t('concierge'), icon: '✈' });
    items.push({ to: '/tasks', label: t('tasks'), icon: '✓' });
    if (user.role !== 'CONCIERGE_AGENT') items.push({ to: '/billing', label: t('billing'), icon: '¤' });
    items.push({ to: '/hospitals', label: t('hospitals'), icon: '+' });
    items.push({ to: '/referrals', label: t('referralNetwork'), icon: '⇄' });
    if (['SUPER_ADMIN', 'CENTER_MANAGER'].includes(user.role)) items.push({ to: '/team', label: t('team'), icon: '⚙' });
  } else if (user.role === 'HOSPITAL_USER') {
    items.push({ to: '/', label: t('referrals'), icon: '☰' });
    items.push({ to: '/settlements', label: t('settlements'), icon: '¤' });
  } else {
    items.push({ to: '/', label: t('myJourney'), icon: '♥' });
    items.push({ to: '/concierge', label: t('concierge'), icon: '✈' });
    items.push({ to: '/billing', label: t('billing'), icon: '¤' });
  }

  const context = extra.center?.name || extra.hospital?.name || (extra.patient ? 'LIVYA ASSIST' : 'All centers');

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <img src="/icons/livya-icon.svg" alt="" className="livya-brand-logo" />
          <div>
            <b>LIVYA</b>
            <small>{t('tagline')}</small>
          </div>
        </div>
        <nav className="nav">
          {items.map((i) => (
            <NavLink key={i.to} to={i.to} end={i.to === '/'}>
              <span className="icon">{i.icon}</span>
              {i.label}
            </NavLink>
          ))}
        </nav>
        <div className="foot">
          <b>{user.name}</b>
          <span className="role">{label(user.role)} · {context}</span>
          <div className="row" style={{ marginTop: 8 }}>
            <button
              className="btn sm"
              onClick={async () => {
                const next = locale === 'en' ? 'ar' : 'en';
                setLocale(next);
                api('/auth/me', { method: 'PATCH', body: { locale: next } }).catch(() => {});
              }}
            >
              {t('language')}
            </button>
            <button className="btn sm ghost" style={{ color: '#fff' }} onClick={logout}>
              {t('logout')}
            </button>
          </div>
        </div>
      </aside>
      <main className="main">
        <Outlet />
      </main>
    </div>
  );
}
