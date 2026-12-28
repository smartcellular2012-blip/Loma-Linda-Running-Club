import React, { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { Segmented } from './ui';
import { asset } from '../lib/asset';
import { fmtDateDow } from '../lib/logic';
import { useLiveWeather } from '../lib/weather';

export default function Header({ t, lang, setLang, theme, setTheme, member, now, onRefresh, refreshing, isDemo }) {
  const hour = now.getHours();
  let greeting;
  if (member) {
    const key = hour < 12 ? 'header.greetingMorning' : hour < 18 ? 'header.greetingAfternoon' : 'header.greetingEvening';
    greeting = t(key, { name: member.name });
  } else {
    greeting = t('header.welcomeGuest');
  }

  // ---- live weather next to the header date ----
  const weather = useLiveWeather();
  const [weatherTipOpen, setWeatherTipOpen] = useState(false);
  const weatherTipTimer = useRef(null);
  const weatherDesc = weather
    ? ['Loma Linda', weather.tempF != null ? `${weather.tempF}°F` : null, lang === 'ko' ? weather.labelKo : weather.labelEn]
        .filter(Boolean)
        .join(' · ')
    : '';
  useEffect(
    () => () => {
      if (weatherTipTimer.current) clearTimeout(weatherTipTimer.current);
    },
    []
  );
  const toggleWeatherTip = () => {
    if (weatherTipTimer.current) clearTimeout(weatherTipTimer.current);
    if (weatherTipOpen) {
      setWeatherTipOpen(false);
      return;
    }
    setWeatherTipOpen(true);
    weatherTipTimer.current = setTimeout(() => setWeatherTipOpen(false), 3200);
  };

  return (
    <header className="app-header">
      <div className="header-top">
        <div className="brand">
          <img className="brand-logo" src={asset('icons/logo-mark.png?v=13')} alt="Loma Linda Running Club" />
          <div className="brand-text">
            <div className="brand-name">{t('common.appName')}</div>
            <div className="header-date">
              <span className="header-date-text">{fmtDateDow(now, lang)}</span>
              {weather && weatherDesc ? (
                <span className="header-weather-wrap">
                  <button
                    type="button"
                    className="header-weather"
                    onClick={toggleWeatherTip}
                    aria-label={weatherDesc}
                    aria-expanded={weatherTipOpen}
                    title={weatherDesc}
                  >
                    <span aria-hidden="true">{weather.emoji}</span>
                  </button>
                  <span className={`header-weather-pill ${weatherTipOpen ? 'is-open' : ''}`} role="status" aria-live="polite">
                    {weatherDesc}
                  </span>
                </span>
              ) : null}
            </div>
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
