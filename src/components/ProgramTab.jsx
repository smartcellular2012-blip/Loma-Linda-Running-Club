import React, { useState } from 'react';
import Icon from './Icon';
import { AdsForPlacement } from './AdBanner';
import { raceDaysLeft } from '../lib/logic';

const PROGRAMS = [
  {
    id: 'regular',
    titleKey: 'program.regularTitle',
    tagKey: 'program.regularTag',
    overviewKey: 'program.regularOverview',
    effortKey: 'program.regularEffort',
    howKey: 'program.regularHow',
    tipKey: 'program.regularTip',
  },
  {
    id: 'lsd',
    titleKey: 'program.lsdTitle',
    tagKey: 'program.lsdTag',
    overviewKey: 'program.lsdOverview',
    effortKey: 'program.lsdEffort',
    howKey: 'program.lsdHow',
    tipKey: 'program.lsdTip',
  },
  {
    id: 'interval',
    titleKey: 'program.intervalTitle',
    tagKey: 'program.intervalTag',
    overviewKey: 'program.intervalOverview',
    effortKey: 'program.intervalEffort',
    howKey: 'program.intervalHow',
    tipKey: 'program.intervalTip',
  },
  {
    id: 'hill',
    titleKey: 'program.hillTitle',
    tagKey: 'program.hillTag',
    overviewKey: 'program.hillOverview',
    effortKey: 'program.hillEffort',
    howKey: 'program.hillHow',
    tipKey: 'program.hillTip',
  },
];

export default function ProgramTab({ t, now, ads }) {
  const [open, setOpen] = useState('regular');
  const days = raceDaysLeft(now);
  const progress = days <= 0 ? 100 : Math.max(4, Math.min(100, Math.round(((140 - days) / 140) * 100)));

  return (
    <div className="tab-content">
      <section className="card race-card">
        <div className="race-top">
          <span className="round-icon">
            <Icon name="flag" size={18} />
          </span>
          <div className="race-main">
            <div className="muted small">{t('program.raceLabel')}</div>
            <h2 className="race-name">{t('program.raceName')}</h2>
            <div className="race-date">{t('program.raceDate')}</div>
          </div>
          <div className="race-countdown">
            <div className="race-d">{days > 0 ? t('program.daysToGo', { n: days }) : days === 0 ? t('program.raceDay') : t('program.racePast')}</div>
            {days > 0 ? <div className="race-weeks">{t('program.weeksToGo', { n: Math.ceil(days / 7) })}</div> : null}
          </div>
        </div>
        <div className="progress-bar race-progress">
          <span style={{ width: `${progress}%` }} />
        </div>
        <p className="muted small race-note">{t('program.raceNote')}</p>
      </section>

      <h2 className="section-title">{t('program.programTitle')}</h2>
      <p className="muted small section-sub">{t('program.programSub')}</p>

      {PROGRAMS.map((p) => {
        const isOpen = open === p.id;
        return (
          <section key={p.id} className={`card program-card ${isOpen ? 'is-open' : ''}`}>
            <button
              type="button"
              className="program-head"
              onClick={() => setOpen(isOpen ? null : p.id)}
              aria-expanded={isOpen}
            >
              <span className="program-head-left">
                <span className="program-title">{t(p.titleKey)}</span>
                <span className="program-tag">{t(p.tagKey)}</span>
              </span>
              <Icon name={isOpen ? 'chevronUp' : 'chevronDown'} size={18} />
            </button>
            {isOpen ? (
              <div className="program-body">
                <p className="program-overview">{t(p.overviewKey)}</p>
                <div className="program-block">
                  <div className="program-block-label">{t('program.effortLabel')}</div>
                  <p>{t(p.effortKey)}</p>
                </div>
                <div className="program-block">
                  <div className="program-block-label">{t('program.howLabel')}</div>
                  <p>{t(p.howKey)}</p>
                </div>
                <div className="program-block program-tip">
                  <div className="program-block-label">{t('program.tipLabel')}</div>
                  <p>{t(p.tipKey)}</p>
                </div>
              </div>
            ) : null}
          </section>
        );
      })}

      <AdsForPlacement ads={ads} placement="program" t={t} />
    </div>
  );
}
