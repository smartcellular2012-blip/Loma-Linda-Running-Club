import React from 'react';
import Icon from './Icon';
import { Segmented } from './ui';
import { asset } from '../lib/asset';
import { fmtDateDow } from '../lib/logic';

export default function Header({ t, lang, setLang, theme, setTheme, member, now, onRefresh, refreshing, isDemo }) {
  const hour = now.getHours();
  let greeting;
  if (member) {
    const key = hour < 12 ? 'header.greetingMorning' : hour < 18 ? 'header.greetingAfternoon' : 'header.greetingEvening';
    greeting = t(key, { name: member.name });
  } else {
    greeting = t('header.welcomeGuest');
  }

  return (
    <header className="app-header">
      <div className="header-top">
        <div className="brand">
          <img className="brand-logo" src={asset('icons/logo-mark.png')} alt="Loma Linda Running Club" />
          <div className="brand-text">
            <div className="brand-name">{t('common.appName')}</div>
            <div className="header-date">{fmtDateDow(now, lang)}</div>
          </div>
        </div>
        <div className="header-toggles">
          <Segmented
            small
            options={[
              { value: 'en', label: t('header.langEn') },
              { value: 'ko', label: t('header.langKo') },
            ]}
            value={lang}
            onChange={setLang}
            ariaLabel="Language"
          />
          <Segmented
            small
            options={[
              { value: 'light', label: t('header.themeWhite'), icon: 'sun' },
              { value: 'dark', label: t('header.themeBlack'), icon: 'moon' },
            ]}
            value={theme}
            onChange={setTheme}
            ariaLabel="Theme"
          />
        </div>
      </div>

      <div className="header-greeting">{greeting}</div>

      <div className="header-refresh">
        <span className="refresh-note">{t('header.autoRefresh')}</span>
        <button type="button" className="btn btn-mini" onClick={onRefresh} disabled={refreshing}>
          <Icon name="refresh" size={13} />
          <span>{refreshing ? t('common.refreshing') : t('common.refresh')}</span>
        </button>
      </div>

      {isDemo ? (
        <div className="demo-banner" role="note">
          {t('header.demoBanner')}
        </div>
      ) : null}
    </header>
  );
}
