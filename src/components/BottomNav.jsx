import React from 'react';
import Icon from './Icon';

const TABS = [
  { id: 'home', icon: 'home', key: 'nav.home' },
  { id: 'program', icon: 'program', key: 'nav.program' },
  { id: 'ranking', icon: 'trophy', key: 'nav.ranking' },
  { id: 'challenge', icon: 'award', key: 'nav.challenge' },
  { id: 'mystat', icon: 'user', key: 'nav.mystat' },
];

export default function BottomNav({ tab, onChange, t }) {
  return (
    <nav className="bottom-nav" aria-label="Main navigation">
      {TABS.map((x) => (
        <button
          key={x.id}
          type="button"
          className={`nav-item ${tab === x.id ? 'is-active' : ''}`}
          onClick={() => onChange(x.id)}
          aria-current={tab === x.id ? 'page' : undefined}
        >
          <span className="nav-icon">
            <Icon name={x.icon} size={21} />
          </span>
          <span className="nav-label">{t(x.key)}</span>
        </button>
      ))}
    </nav>
  );
}
