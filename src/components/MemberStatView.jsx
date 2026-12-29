import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import Avatar from './Avatar';
import Icon from './Icon';
import { Modal } from './ui';
import {
  addDays,
  fmtDateDow,
  fmtDateFull,
  fmtDateShort,
  fmtDuration,
  fmtMiles,
  fmtMonthYear,
  levelName,
  memberStatSummary,
  paceSec,
  weekStart,
} from '../lib/logic';

const BADGE_STYLES = [
  { test: (c) => c.id.startsWith('single-'), tone: 'mint', icon: 'shoe' },
  { test: (c) => c.id.startsWith('total-'), tone: 'coral', icon: 'medal' },
  { test: (c) => ['week-3', 'weeks-2-6', 'weeks-3-9', 'month-12'].includes(c.id), tone: 'blue', icon: 'flame' },
  { test: (c) => c.id === 'trail-5', tone: 'green', icon: 'mountain' },
  { test: (c) => c.id === 'six-plus-5', tone: 'amber', icon: 'bolt' },
];

function badgeStyle(c) {
  return BADGE_STYLES.find((b) => b.test(c)) || { tone: 'purple', icon: 'award' };
}

function runTile(run) {
  const tags = (run.tags || []).map((x) => String(x).toLowerCase());
  if (tags.includes('trail')) return { tone: 'mint', icon: 'mountain' };
  if (tags.includes('road')) return { tone: 'blue', icon: 'wave' };
  if (tags.includes('group')) return { tone: 'sunset', icon: 'sunrise' };
  return { tone: 'pink', icon: 'sunrise' };
}

// Full-screen member profile ("Member Stat"), modeled on Tom's reference screen.
// When `embedded` is true it renders inline (used at the top of the My Stat
// tab) without the fixed overlay, scroll lock, Escape-to-close or back arrow.
export default function MemberStatView({ member, me, runs, t, lang, now, onClose, onEditSelf, embedded = false, onMakeFinishCard, onDeleteRun, children }) {
  const [photoRun, setPhotoRun] = useState(null);
  const [showAllRuns, setShowAllRuns] = useState(false);
  // Each individual run row can be tapped to reveal all of its recorded info.
  const [expandedRunId, setExpandedRunId] = useState(null);
  // Recent Runs is collapsible: starts collapsed inside My Stat (embedded) and
  // open in the full-screen member view.
  const [runsOpen, setRunsOpen] = useState(!embedded);
  const runsBodyId = useId();
  const scrollRef = useRef(null);

  const memberId = member ? member.id : null;
  const isSelf = Boolean(me && member && me.id === member.id);

  const mine = useMemo(
    () => (runs || []).filter((r) => r.member_id === memberId),
    [runs, memberId]
  );
  const s = useMemo(() => memberStatSummary(mine, now, lang), [mine, now, lang]);

  // Lock page scroll while the full-screen view is open.
  useEffect(() => {
    if (embedded) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [embedded]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
    setShowAllRuns(false);
    setRunsOpen(!embedded);
    setPhotoRun(null);
    setExpandedRunId(null);
  }, [memberId, embedded]);

  // Escape closes the view (unless the photo preview modal is open on top).
  useEffect(() => {
    if (embedded) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !photoRun) onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [embedded, onClose, photoRun]);

  if (!member) return null;

  const lvl = s.level;
  const pct = Math.round(lvl.progress * 100);
  const firstName = String(member.name || '').trim().split(/\s+/)[0] || member.name;
  const ws = weekStart(now);
  const weekEnd = addDays(ws, 6);
  const weekLabel = `${fmtDateShort(ws, lang)} – ${fmtDateShort(weekEnd, lang)}`;
  const maxWeekMi = s.weeks.reduce((m, w) => Math.max(m, w.miles), 0);
  const recentRuns = showAllRuns ? s.runs : s.runs.slice(0, 5);
  const earned = s.challenges.filter((c) => c.done);
  const upcoming = s.challenges.filter((c) => !c.done);
  const orderedBadges = [...earned, ...upcoming];
  const canManageRuns = Boolean(onMakeFinishCard || onDeleteRun);

  const shell = (
    <div className="mstat-shell">
        {/* ---------- Top bar ---------- */}
        <div className="mstat-topbar">
          {embedded ? null : (
            <button type="button" className="mstat-back-btn" onClick={onClose} aria-label={t('memberstat.back')}>
              <Icon name="arrowLeft" size={20} />
            </button>
          )}
          <span className="mstat-topbar-label">{t('common.appName')}</span>
          {isSelf && onEditSelf ? (
            <button type="button" className="btn btn-mini btn-ghost mstat-edit-btn" onClick={onEditSelf}>
              <Icon name="edit" size={14} /> {t('memberstat.editSelf')}
            </button>
          ) : null}
        </div>

        {/* ---------- Name header ---------- */}
        <header className="mstat-head">
          <h1 className="mstat-name">{member.name}</h1>
          <div className="mstat-meta-row">
            <span className="mstat-level-pill">
              <Icon name="trophy" size={13} /> {t('common.lv', { n: lvl.level })}
            </span>
            {member.role === 'coach' ? <span className="badge badge-coach">{t('common.coach')}</span> : null}
            <span className="mstat-meta-text">
              {t('memberstat.memberSince', { date: fmtMonthYear(member.created_at, lang) })}
            </span>
          </div>
        </header>

        {/* ---------- Hero banner ---------- */}
        <section className="mstat-hero">
          <span className="mstat-hero-dots" aria-hidden="true" />
          <svg className="mstat-hero-track" viewBox="0 0 420 240" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
            <path d="M-30 196 C 90 128, 250 120, 450 178" />
            <path d="M-30 214 C 100 148, 270 140, 460 196" />
            <path d="M-30 232 C 112 168, 288 160, 470 214" />
            <path d="M-30 250 C 122 188, 306 180, 480 232" />
          </svg>
          <div className="mstat-hero-body">
            <div className="mstat-goal-pill">
              <span className="mstat-goal-icon">
                <Icon name="heartFilled" size={14} />
              </span>
              <span className="mstat-goal-copy">
                <small>{t('memberstat.thisWeekGoal')}</small>
                <strong>
                  {s.weekRuns === 1
                    ? t('memberstat.runsThisWeekOne', { n: s.weekRuns })
                    : t('memberstat.runsThisWeekMany', { n: s.weekRuns })}
                </strong>
              </span>
            </div>
            <div className="mstat-hero-copy">
              <span className="mstat-kicker">{t('memberstat.keepGoing')}</span>
              <h2 className="mstat-hero-title">{t('memberstat.youRan', { mi: fmtMiles(s.weekMi) })}</h2>
              <p className="mstat-hero-sub">{t('memberstat.keepItUp', { name: firstName })}</p>
            </div>
            <div className={`mstat-streak-pill ${s.streak > 0 ? '' : 'is-empty'}`}>
              <span aria-hidden="true">🔥</span>
              <span>{s.streak > 0 ? t('memberstat.streakDays', { n: s.streak }) : t('memberstat.startStreak')}</span>
            </div>
          </div>
          <div className="mstat-hero-avatar">
            <Avatar avatar={member} size="hero" bare alt="" className="mstat-hero-avatar-img" />
          </div>
        </section>

        {/* ---------- KPI grid ---------- */}
        <section className="mstat-kpi-grid">
          <div className="card mstat-kpi">
            <span className="mstat-kpi-icon mstat-tone-coral">
              <Icon name="route" size={22} />
            </span>
            <div className="mstat-kpi-body">
              <span className="mstat-kpi-label">{t('memberstat.total')}</span>
              <span className="mstat-kpi-value">
                {fmtMiles(s.totalMi)}<small>mi</small>
              </span>
            </div>
          </div>

          <div className="card mstat-kpi">
            <span className="mstat-kpi-icon mstat-tone-blue">
              <Icon name="bolt" size={22} />
            </span>
            <div className="mstat-kpi-body">
              <span className="mstat-kpi-label">{t('memberstat.thisWeek')}</span>
              <span className="mstat-kpi-value">
                {fmtMiles(s.weekMi)}<small>mi</small>
              </span>
              {Math.abs(s.weekDelta) >= 0.05 ? (
                <span className={`mstat-kpi-delta ${s.weekDelta > 0 ? 'is-up' : 'is-down'}`}>
                  {s.weekDelta > 0 ? '↑ +' : '↓ −'}
                  {Math.abs(s.weekDelta).toFixed(1)} mi
                </span>
              ) : null}
            </div>
          </div>

          <div className="card mstat-kpi">
            <span className="mstat-kpi-icon mstat-tone-mint">
              <Icon name="shoe" size={22} />
            </span>
            <div className="mstat-kpi-body">
              <span className="mstat-kpi-label">{t('memberstat.runs')}</span>
              <span className="mstat-kpi-value">
                {s.runCount}
                <small>{s.runCount === 1 ? t('memberstat.runsUnitOne') : t('memberstat.runsUnitMany')}</small>
              </span>
            </div>
          </div>

          <div className="card mstat-kpi">
            <span className="mstat-kpi-icon mstat-tone-purple">
              <Icon name="stopwatch" size={22} />
            </span>
            <div className="mstat-kpi-body">
              <span className="mstat-kpi-label">{t('memberstat.bestPace')}</span>
              <span className="mstat-kpi-value">
                {s.bestPace || '—'}
                {s.bestPace ? <small className="mstat-unit-pace">{t('memberstat.perMi')}</small> : null}
              </span>
            </div>
          </div>
        </section>

        {/* ---------- Level progress ---------- */}
        <section className="card mstat-level-card">
          <div className="mstat-level-medal" aria-hidden="true">
            <Icon name="trophy" size={21} />
            <span>{t('common.lv', { n: lvl.level })}</span>
          </div>
          <div className="mstat-level-main">
            <div className="mstat-level-head">
              <span className="mstat-level-title">
                {t('memberstat.levelProgress')} <Icon name="info" size={13.5} />
              </span>
              <span className="mstat-level-to">
                {lvl.next ? t('memberstat.toNextLevel', { mi: fmtMiles(lvl.milesToNext), n: lvl.next }) : t('home.maxLevel')}
              </span>
            </div>
            <div
              className="mstat-progress"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={pct}
            >
              <span className="mstat-progress-fill" style={{ width: `${pct}%` }} />
              <span className="mstat-progress-thumb" style={{ left: `clamp(10px, ${pct}%, calc(100% - 10px))` }} />
            </div>
            <div className="mstat-level-foot">
              <span>
                {t('common.lv', { n: lvl.level })} · {levelName(lvl.level, lang)}
              </span>
              <span>
                {lvl.next
                  ? `${t('memberstat.levelMiles', { cur: fmtMiles(s.totalMi), next: lvl.nextMin })} · ${pct}%`
                  : `${fmtMiles(s.totalMi)} mi · 100%`}
              </span>
            </div>
          </div>
        </section>

        {/* ---------- This Week (SUN–SAT) ---------- */}
        <section className="card mstat-week-card">
          <div className="mstat-card-head">
            <h3>{t('memberstat.thisWeek')}</h3>
            <span className="mstat-card-sub">{weekLabel}</span>
          </div>
          <div className="mstat-week-grid">
            {s.days.map((d) => (
              <div
                key={d.dateStr}
                className={`mstat-day ${d.ran ? 'is-run' : 'is-rest'} ${d.isToday ? 'is-today' : ''} ${d.isFuture ? 'is-future' : ''}`}
              >
                <span className="mstat-day-circle">
                  <span className="mstat-day-num">{d.dayNum}</span>
                  {d.ran ? <Icon name="check" size={10} strokeWidth={3.2} className="mstat-day-check" /> : null}
                </span>
                <span className="mstat-day-label">{t(`memberstat.day${d.dow}`)}</span>
                <span className="mstat-day-miles">
                  {d.ran ? `${fmtMiles(d.miles)} mi` : d.isFuture ? '—' : t('memberstat.rest')}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* ---------- Last 8 Weeks ---------- */}
        <section className="card mstat-bars-card">
          <div className="mstat-card-head">
            <h3>{t('memberstat.last8Weeks')}</h3>
            <span className="mstat-chip">{t('memberstat.weeklyMiles')}</span>
          </div>
          <div className="mstat-bars">
            {s.weeks.map((w) => {
              const h = maxWeekMi > 0 && w.miles > 0 ? Math.max(8, Math.round((w.miles / maxWeekMi) * 100)) : 0;
              return (
                <div key={w.key} className="mstat-bar-col">
                  <span className={`mstat-bar-value ${w.miles > 0 ? '' : 'is-zero'}`}>
                    {w.miles > 0 ? w.miles.toFixed(1) : '0'}
                  </span>
                  <div className="mstat-bar-track">
                    {w.miles > 0 ? (
                      <span className={`mstat-bar ${w.highlight ? 'is-hot' : ''}`} style={{ height: `${h}%` }} />
                    ) : (
                      <span className="mstat-bar is-zero" />
                    )}
                  </div>
                  <span className="mstat-bar-label">{w.label}</span>
                </div>
              );
            })}
          </div>
        </section>

        {/* ---------- Recent Runs (collapsible) ---------- */}
        <section className={`card mstat-runs-card ${runsOpen ? 'is-open' : ''}`}>
          <div className="mstat-card-head mstat-runs-head">
            <button
              type="button"
              className="log-toggle mstat-runs-toggle"
              onClick={() => setRunsOpen((v) => !v)}
              aria-expanded={runsOpen}
              aria-controls={runsBodyId}
            >
              <span className="mstat-runs-title-wrap">
                <span className="mstat-runs-title">{t('memberstat.recentRuns')}</span>
                {s.runs.length ? (
                  <span className="mstat-runs-count-pill">{t('mystat.recordsCount', { n: s.runs.length })}</span>
                ) : null}
              </span>
              <span className="log-toggle-cue" aria-hidden="true">
                <Icon name={runsOpen ? 'chevronUp' : 'chevronDown'} size={18} strokeWidth={2.4} />
              </span>
            </button>
          </div>
          <div id={runsBodyId} className="log-collapse">
            <div className="log-collapse-inner">
              <div className="mstat-runs-body">
                {s.runs.length > 5 ? (
                  <div className="mstat-runs-more">
                    <button type="button" className="mstat-link-btn" onClick={() => setShowAllRuns((v) => !v)}>
                      {showAllRuns ? t('memberstat.showLess') : t('memberstat.seeAll')}
                      <Icon name={showAllRuns ? 'chevronUp' : 'chevronRight'} size={14} />
                    </button>
                  </div>
                ) : null}
                {!recentRuns.length ? (
                  <p className="mstat-empty muted small">{t('memberstat.noRuns')}</p>
                ) : (
                  <div className="mstat-run-list">
                    {recentRuns.map((r) => {
                      const tile = runTile(r);
                      const pace = paceSec(r.distance_mi, r.duration_sec);
                      const hasDur = Number(r.duration_sec) > 0;
                      const metaParts = [];
                      if (pace != null) metaParts.push(`${fmtDuration(pace)} /mi`);
                      if (hasDur) metaParts.push(fmtDuration(r.duration_sec));
                      const runOpen = expandedRunId === r.id;
                      const runBodyId = `mstat-run-body-${r.id}`;
                      const hasElev = r.elevation_ft != null && r.elevation_ft !== '';
                      const hasCal = r.calories != null && r.calories !== '';
                      const hasHr = r.heart_rate != null && r.heart_rate !== '';
                      const tagList = (r.tags || []).filter(Boolean);
                      return (
                        <div
                          key={r.id}
                          className={`mstat-run-item ${runOpen ? 'is-open' : ''} ${canManageRuns ? 'has-actions' : ''}`}
                        >
                          <button
                            type="button"
                            className="mstat-run-row is-clickable"
                            onClick={() => setExpandedRunId((v) => (v === r.id ? null : r.id))}
                            aria-expanded={runOpen}
                            aria-controls={runBodyId}
                          >
                            <span className={`mstat-run-tile mstat-tone-${tile.tone}`}>
                              <Icon name={tile.icon} size={20} />
                            </span>
                            <span className="mstat-run-main">
                              <span className="mstat-run-title">{r.note ? r.note : t('memberstat.runFallback')}</span>
                              <span className="mstat-run-date">{fmtDateDow(r.run_date, lang)}</span>
                            </span>
                            <span className="mstat-run-right">
                              <span className="mstat-run-mi">{fmtMiles(r.distance_mi)} mi</span>
                              <span className="mstat-run-meta">{metaParts.length ? metaParts.join(' · ') : '—'}</span>
                            </span>
                            <span className="mstat-run-cue" aria-hidden="true">
                              <Icon name="chevronDown" size={15} strokeWidth={2.4} />
                            </span>
                          </button>
                          <div id={runBodyId} className="mstat-run-collapse">
                            <div className="mstat-run-collapse-inner">
                              <div className="mstat-run-detail">
                                {r.note ? <p className="mstat-run-note">{r.note}</p> : null}
                                {tagList.length ? (
                                  <div className="tag-row">
                                    {tagList.map((tag) => (
                                      <span key={tag} className="tag-pill">
                                        #{tag}
                                      </span>
                                    ))}
                                  </div>
                                ) : null}
                                <div className="pill-row">
                                  <span className="metric-pill">
                                    {t('memberstat.distancePill')} <strong>{fmtMiles(r.distance_mi)} mi</strong>
                                  </span>
                                  {hasDur ? (
                                    <span className="metric-pill">
                                      {t('memberstat.timePill')} <strong>{fmtDuration(r.duration_sec)}</strong>
                                    </span>
                                  ) : null}
                                  {pace != null ? (
                                    <span className="metric-pill">
                                      {t('home.pace')} <strong>{fmtDuration(pace)} /mi</strong>
                                    </span>
                                  ) : null}
                                  {hasElev ? (
                                    <span className="metric-pill">
                                      {t('home.elevationPill')} <strong>{r.elevation_ft} ft</strong>
                                    </span>
                                  ) : null}
                                  {hasCal ? (
                                    <span className="metric-pill">
                                      {t('home.caloriesPill')} <strong>{r.calories} Cal</strong>
                                    </span>
                                  ) : null}
                                  {hasHr ? (
                                    <span className="metric-pill">
                                      {t('home.heartRatePill')} <strong>{r.heart_rate} bpm</strong>
                                    </span>
                                  ) : null}
                                </div>
                                {r.photo_url ? (
                                  <button
                                    type="button"
                                    className="mstat-run-photo-btn"
                                    onClick={() => setPhotoRun(r)}
                                    aria-label={t('memberstat.photoTitle', {
                                      name: member.name,
                                      date: fmtDateFull(r.run_date, lang),
                                    })}
                                  >
                                    <img className="mstat-run-photo" src={r.photo_url} alt="" loading="lazy" />
                                  </button>
                                ) : null}
                                {canManageRuns ? (
                                  <div className="record-actions mstat-run-actions">
                                    {onMakeFinishCard ? (
                                      <button
                                        type="button"
                                        className="btn btn-mini btn-accent-soft"
                                        onClick={() => onMakeFinishCard(r)}
                                      >
                                        <Icon name="image" size={14} /> {t('mystat.makeFinishCard')}
                                      </button>
                                    ) : null}
                                    {onDeleteRun ? (
                                      <button
                                        type="button"
                                        className="btn btn-mini btn-danger-soft"
                                        onClick={() => onDeleteRun(r)}
                                      >
                                        <Icon name="trash" size={14} /> {t('mystat.deleteRecord')}
                                      </button>
                                    ) : null}
                                  </div>
                                ) : null}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* ---------- Badges ---------- */}
        <section className="card mstat-badges-card">
          <div className="mstat-card-head">
            <h3>{t('memberstat.badges')}</h3>
            <span className="mstat-card-sub">
              {t('memberstat.badgesTotal', { earned: earned.length, total: s.challenges.length })}
            </span>
          </div>
          <div className="mstat-badges-strip">
            {orderedBadges.map((c) => {
              const style = badgeStyle(c);
              return (
                <div
                  key={c.id}
                  className={`mstat-badge ${c.done ? 'is-earned' : 'is-locked'}`}
                  title={`${c.title} — ${c.desc}`}
                >
                  <span className={`mstat-badge-circle ${c.done ? `mstat-tone-${style.tone}` : ''}`}>
                    <Icon name={style.icon} size={24} />
                  </span>
                  <span className="mstat-badge-title">{c.title}</span>
                  {!c.done ? <span className="mstat-badge-progress">{c.label}</span> : null}
                </div>
              );
            })}
          </div>
        </section>

        {children}
      </div>
  );

  const photoModal = (
    <Modal
      open={Boolean(photoRun)}
      title={
        photoRun
          ? t('memberstat.photoTitle', { name: member.name, date: fmtDateFull(photoRun.run_date, lang) })
          : ''
      }
      onClose={() => setPhotoRun(null)}
      wide
    >
      {photoRun ? (
        <div className="mstat-photo-wrap">
          <img className="mstat-photo" src={photoRun.photo_url} alt={photoRun.note || ''} />
          <div className="mstat-photo-meta">
            <strong>{fmtMiles(photoRun.distance_mi)} mi</strong>
            {paceSec(photoRun.distance_mi, photoRun.duration_sec) != null ? (
              <> · {fmtDuration(paceSec(photoRun.distance_mi, photoRun.duration_sec))} /mi</>
            ) : null}
            {Number(photoRun.duration_sec) > 0 ? <> · {fmtDuration(photoRun.duration_sec)}</> : null}
            {photoRun.note ? <> · “{photoRun.note}”</> : null}
          </div>
        </div>
      ) : null}
    </Modal>
  );

  if (embedded) {
    return (
      <div className="mstat-embedded" aria-label={member.name}>
        {shell}
        {photoModal}
      </div>
    );
  }

  return (
    <div className="mstat-overlay" ref={scrollRef} role="dialog" aria-modal="true" aria-label={member.name}>
      {shell}
      {photoModal}
    </div>
  );
}
