import React, { useMemo, useState } from 'react';
import Avatar from './Avatar';
import GroupRunsTab from './GroupRunsTab';
import { Segmented } from './ui';
import { fmtDateFull, fmtMiles, getLevel, memberPeriodStats, totalMilesOf } from '../lib/logic';

const PERIOD_KEYS = [
  { value: 'today', key: 'ranking.periodToday' },
  { value: 'week', key: 'ranking.periodWeek' },
  { value: 'month', key: 'ranking.periodMonth' },
  { value: 'lastMonth', key: 'ranking.periodLastMonth' },
  { value: 'year', key: 'ranking.periodYear' },
];

export default function RankingTab({ data, me, t, lang, now, api, showToast, onOpenMember }) {
  const [view, setView] = useState('ranking');
  const [period, setPeriod] = useState('week');

  const runsByMember = useMemo(() => {
    const map = {};
    for (const m of data.members) map[m.id] = [];
    for (const r of data.runs) {
      if (!map[r.member_id]) map[r.member_id] = [];
      map[r.member_id].push(r);
    }
    return map;
  }, [data.members, data.runs]);

  const rows = useMemo(() => {
    const list = data.members.map((m) => {
      const mine = runsByMember[m.id] || [];
      const st = memberPeriodStats(mine, period, now);
      return {
        member: m,
        level: getLevel(totalMilesOf(mine)),
        miles: st.miles,
        runCount: st.runCount,
        minutes: st.minutes,
        runDays: st.runDays,
        lifetimeMi: totalMilesOf(mine),
      };
    });
    const ranked = list
      .filter((x) => x.member.role !== 'coach')
      .sort((a, b) => b.miles - a.miles || b.runCount - a.runCount || a.member.name.localeCompare(b.member.name));
    const coach = list.find((x) => x.member.role === 'coach') || null;
    return { ranked, coach };
  }, [data.members, runsByMember, period, now]);

  const podium = rows.ranked.slice(0, 3);
  const hasMiles = rows.ranked.some((r) => r.miles > 0);
  const podiumOrder = [podium[1], podium[0], podium[2]];

  return (
    <div className="tab-content">
      <Segmented
        options={[
          { value: 'ranking', label: t('ranking.teamRanking') },
          { value: 'members', label: t('ranking.members') },
          { value: 'groupRuns', label: t('groupRuns.tab') },
        ]}
        value={view}
        onChange={setView}
        ariaLabel={t('nav.ranking')}
      />

      {view === 'ranking' ? (
        <>
          <div className="period-tabs" role="tablist">
            {PERIOD_KEYS.map((p) => (
              <button
                key={p.value}
                type="button"
                role="tab"
                aria-selected={period === p.value}
                className={`period-tab ${period === p.value ? 'is-active' : ''}`}
                onClick={() => setPeriod(p.value)}
              >
                {t(p.key)}
              </button>
            ))}
          </div>
          {period === 'week' ? <div className="period-note muted small">{t('ranking.weekRange')}</div> : null}

          <section className="card podium-card">
            <div className="card-title small-title">{t('ranking.topThree')}</div>
            {hasMiles ? (
              <div className="podium">
                {podiumOrder.map((item, i) => {
                  if (!item) return <div key={`empty-${i}`} className="podium-slot is-empty" />;
                  const place = i === 1 ? 1 : i === 0 ? 2 : 3;
                  return (
                    <button
                      key={item.member.id}
                      type="button"
                      className={`podium-slot podium-${place}`}
                      onClick={() => onOpenMember?.(item.member)}
                    >
                      <div className="podium-rank">{place}</div>
                      <Avatar avatar={item.member} size={place === 1 ? 'lg' : 'md'} alt={item.member.name} />
                      <div className="podium-name">{item.member.name}</div>
                      <div className="podium-level">
                        {t('common.lv', { n: item.level.level })} · {lang === 'ko' ? item.level.nameKo : item.level.nameEn}
                      </div>
                      <div className="podium-miles">{fmtMiles(item.miles)} mi</div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="muted small empty-text">{t('ranking.noPodium')}</p>
            )}
          </section>

          <section className="rank-list">
            {rows.ranked.map((r, i) => (
              <button
                key={r.member.id}
                type="button"
                className="card rank-row"
                onClick={() => onOpenMember?.(r.member)}
              >
                <div className="rank-num">{i + 1}</div>
                <Avatar avatar={r.member} size="sm" alt={r.member.name} />
                <div className="rank-main">
                  <div className="rank-name-row">
                    <span className="rank-name">{r.member.name}</span>
                    <span className="badge badge-level">{t('common.lv', { n: r.level.level })}</span>
                  </div>
                  <div className="rank-stats muted small">
                    {t('ranking.runsCount', { n: r.runCount })} · {t('ranking.minutes', { n: r.minutes })} · {t('ranking.runDays', { n: r.runDays })}
                  </div>
                  <div className="rank-lifetime muted small">{t('ranking.lifetime', { mi: fmtMiles(r.lifetimeMi) })}</div>
                </div>
                <div className="rank-miles">
                  <strong>{fmtMiles(r.miles)}</strong>
                  <span>mi</span>
                </div>
              </button>
            ))}

            {rows.coach ? (
              <button
                type="button"
                className="card rank-row rank-coach"
                onClick={() => onOpenMember?.(rows.coach.member)}
              >
                <div className="rank-num">{t('ranking.coachNoRank')}</div>
                <Avatar avatar={rows.coach.member} size="sm" alt={rows.coach.member.name} />
                <div className="rank-main">
                  <div className="rank-name-row">
                    <span className="rank-name">{rows.coach.member.name}</span>
                    <span className="badge badge-coach">{t('common.coach')}</span>
                  </div>
                  <div className="rank-stats muted small">
                    {t('ranking.runsCount', { n: rows.coach.runCount })} · {t('ranking.minutes', { n: rows.coach.minutes })} · {t('ranking.runDays', { n: rows.coach.runDays })}
                  </div>
                  <div className="rank-lifetime muted small">{t('ranking.lifetime', { mi: fmtMiles(rows.coach.lifetimeMi) })}</div>
                </div>
                <div className="rank-miles">
                  <strong>{fmtMiles(rows.coach.miles)}</strong>
                  <span>mi</span>
                </div>
              </button>
            ) : null}
          </section>
        </>
      ) : view === 'members' ? (
        <>
          <div className="muted small members-count">{t('ranking.membersCount', { n: data.members.length })}</div>
          <div className="members-grid">
            {data.members.map((m) => {
              const mine = runsByMember[m.id] || [];
              const lvl = getLevel(totalMilesOf(mine));
              return (
                <button
                  key={m.id}
                  type="button"
                  className="card member-card"
                  onClick={() => onOpenMember?.(m)}
                >
                  <Avatar avatar={m} size="lg" alt={m.name} />
                  <div className="member-name-row">
                    <span className="member-name">{m.name}</span>
                    {m.role === 'coach' ? <span className="badge badge-coach">{t('common.coach')}</span> : null}
                  </div>
                  <div className="member-level">
                    {t('common.lv', { n: lvl.level })} · {lang === 'ko' ? lvl.nameKo : lvl.nameEn}
                  </div>
                  <div className="member-total">{t('ranking.lifetime', { mi: fmtMiles(totalMilesOf(mine)) })}</div>
                  <div className="member-joined muted small">{t('ranking.joined', { date: fmtDateFull(m.created_at, lang) })}</div>
                </button>
              );
            })}
          </div>
        </>
      ) : (
        <GroupRunsTab
          me={me}
          members={data.members}
          t={t}
          lang={lang}
          now={now}
          api={api}
          showToast={showToast}
        />
      )}
    </div>
  );
}
