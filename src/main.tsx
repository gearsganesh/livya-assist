import React, { useEffect, useState } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import type { Locale } from '@shared';
import { App } from './App';
import { AuthProvider } from './auth';
import { I18nContext } from './i18n';
import './styles.css';

function Root() {
  const [locale, setLocaleState] = useState<Locale>((localStorage.getItem('livya.locale') as Locale) || 'en');
  const setLocale = (l: Locale) => {
    localStorage.setItem('livya.locale', l);
    setLocaleState(l);
  };
  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
  }, [locale]);
  return (
    <I18nContext.Provider value={{ locale, setLocale }}>
      <AuthProvider>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </AuthProvider>
    </I18nContext.Provider>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>,
);
