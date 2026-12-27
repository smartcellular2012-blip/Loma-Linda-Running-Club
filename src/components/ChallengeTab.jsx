import React, { useMemo } from 'react';
import Icon from './Icon';
import { CHALLENGE_GROUPS, computeChallenges } from '../lib/logic';

const GROUP_LABEL_KEYS = {
  single: 'challenge.groupSingle',
  total: 'challenge.groupTotal',
  freq: 'challenge.groupFreq',
  special: 'challenge.groupSpecial',
};

export default function ChallengeTab({ data, me, t, lang }) {
  const myRuns = useMemo(() => data.runs.filter((r) => r.member_id === me.id), [data.runs, me.id]);
  const challenges = useMemo(() => computeChallenges(myRuns, lang), [myRuns, lang]);
  const doneCount = challenges.filter((c) => c.done).length;

  return (
    <div className="tab-content">
      <section className="card challenge-head-card">
        <div className="challenge-head-row">
          <span className="round-icon round-icon-accent">
            <Icon name="award" size={20} />
          </span>
          <div>
            <h2 className="challenge-count">{t('challenge.headerCount', { done: doneCount, total: challenges.length })}</h2>
            <p className="muted small challenge-sub">{t('challenge.subtitle')}</p>
          </div>
        </div>
        <div className="progress-bar challenge-total-bar">
          <span style={{ width: `${Math.round((doneCount / challenges.length) * 100)}%` }} />
        </div>
      </section>

      {CHALLENGE_GROUPS.map((group) => {
        const items = challenges.filter((c) => c.group === group);
        return (
          <section key={group} className="challenge-group">
            <h3 className="section-title small-title">{t(GROUP_LABEL_KEYS[group])}</h3>
            <div className="challenge-list">
              {items.map((c) => {
                const pct = Math.round(Math.min(1, c.value / c.target) * 100);
                return (
                  <div key={c.id} className={`card challenge-item ${c.done ? 'is-done' : ''}`}>
                    <div className={`challenge-check ${c.done ? 'is-done' : ''}`}>
                      {c.done ? <Icon name="check" size={15} strokeWidth={2.6} /> : null}
                    </div>
                    <div className="challenge-main">
                      <div className="challenge-title-row">
                        <span className="challenge-title">{c.title}</span>
                        {c.done ? <span className="badge badge-done">{t('challenge.done')}</span> : null}
                        <span className="challenge-progress-label muted small">{c.label}</span>
                      </div>
                      <div className="challenge-desc muted small">{c.desc}</div>
                      <div className="progress-bar progress-sm">
                        <span style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
