import React, { useMemo, useState } from 'react';
import Avatar from './Avatar';
import Icon from './Icon';
import { ConfirmModal } from './ui';
import AdminPanel from './AdminPanel';
import FinishCard from './FinishCard';
import {
  fmtDateFull,
  fmtDuration,
  fmtDurationWords,
  fmtMiles,
  fmtPace,
  getLevel,
  totalMilesOf,
  trimNum,
} from '../lib/logic';

export default function MyStatTab({
  data,
  me,
  t,
  lang,
  api,
  reload,
  showToast,
  onLogout,
  adminTab,
  setAdminTab,
  onOpenMember,
}) {
  const isCoach = me.role === 'coach';

  const myRuns = useMemo(() => {
    return data.runs
      .filter((r) => r.member_id === me.id)
      .sort((a, b) =>
        a.run_date !== b.run_date ? (a.run_date < b.run_date ? 1 : -1) : String(b.created_at || '').localeCompare(String(a.created_at || ''))
      );
  }, [data.runs, me.id]);

  const totalMi = totalMilesOf(myRuns);
  const totalSec = myRuns.reduce((s, r) => s + (Number(r.duration_sec) || 0), 0);
  const lvl = getLevel(totalMi);

  const cheersReceived = useMemo(() => {
    const ids = new Set(myRuns.map((r) => r.id));
    return data.reactions.filter((r) => ids.has(r.run_id)).length;
  }, [data.reactions, myRuns]);

  // ---- delete workout ----
  const [runToDelete, setRunToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const confirmDeleteRun = async () => {
    if (!runToDelete) return;
    setDeleting(true);
    try {
      await api.deleteRun(runToDelete.id);
      setRunToDelete(null);
      await reload();
      showToast(t('mystat.recordDeleted'));
    } catch (e) {
      console.error(e);
      showToast(t('common.error'));
    } finally {
      setDeleting(false);
    }
  };

  // ---- finish card ----
  const [finishRun, setFinishRun] = useState(null);

  // ---- change password ----
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [pwError, setPwError] = useState('');
  const [pwBusy, setPwBusy] = useState(false);

  const savePassword = async (e) => {
    e.preventDefault();
    setPwError('');
    if (!curPw) {
      setPwError(t('mystat.wrongPassword'));
      return;
    }
    if (newPw.length < 4) {
      setPwError(t('auth.errPasswordShort'));
      return;
    }
    if (newPw !== confirmPw) {
      setPwError(t('auth.errPasswordMismatch'));
      return;
    }
    setPwBusy(true);
    try {
      const ok = await api.changePassword(me.id, curPw, newPw);
      if (!ok) {
        setPwError(t('mystat.wrongPassword'));
      } else {
        setCurPw('');
        setNewPw('');
        setConfirmPw('');
        showToast(t('mystat.passwordSaved'));
      }
    } catch (err) {
      console.error(err);
      setPwError(err && err.code === 'password_too_short' ? t('auth.errPasswordShort') : t('common.error'));
    } finally {
      setPwBusy(false);
    }
  };

  return (
    <div className="tab-content">
      {/* ---------- Hero ---------- */}
      <section className="card mystat-hero">
        <Avatar avatar={me} size="hero" alt={me.name} />
        <div className="mystat-hero-info">
          <div className="profile-name-row">
            <h2 className="profile-name">{me.name}</h2>
            {isCoach ? <span className="badge badge-coach">{t('common.coach')}</span> : null}
          </div>
          <div className="level-row">
            <span className="badge badge-level">{t('common.lv', { n: lvl.level })}</span>
            <span className="level-name">{lang === 'ko' ? lvl.nameKo : lvl.nameEn}</span>
          </div>
          <div className="level-progress">
            <div className="progress-bar">
              <span style={{ width: `${Math.round(lvl.progress * 100)}%` }} />
            </div>
            <div className="level-progress-text">
              {lvl.next ? t('home.toNextLevel', { mi: trimNum(lvl.milesToNext), n: lvl.next }) : t('home.maxLevel')}
            </div>
          </div>
        </div>
      </section>

      {/* ---------- Stats grid ---------- */}
      <section className="stats-grid">
        <div className="card stat-card">
          <div className="stat-label">{t('mystat.totalDistance')}</div>
          <div className="stat-value">
            {fmtMiles(totalMi)} <span className="stat-unit">mi</span>
          </div>
        </div>
        <div className="card stat-card">
          <div className="stat-label">{t('mystat.workouts')}</div>
          <div className="stat-value">{myRuns.length}</div>
        </div>
        <div className="card stat-card">
          <div className="stat-label">{t('mystat.totalTime')}</div>
          <div className="stat-value">{fmtDurationWords(totalSec)}</div>
        </div>
        <div className="card stat-card">
          <div className="stat-label">{t('mystat.cheers')}</div>
          <div className="stat-value">{cheersReceived}</div>
        </div>
      </section>

      {/* ---------- Coach admin panel ---------- */}
      {isCoach ? (
        <AdminPanel
          data={data}
          me={me}
          t={t}
          lang={lang}
          api={api}
          reload={reload}
          showToast={showToast}
          adminTab={adminTab}
          setAdminTab={setAdminTab}
          onOpenMember={onOpenMember}
        />
      ) : null}

      {/* ---------- My workout records ---------- */}
      <section className="records-section">
        <h2 className="section-title">{t('mystat.myRecords')}</h2>
        {!myRuns.length ? (
          <div className="card empty-card">{t('mystat.noRecords')}</div>
        ) : (
          myRuns.map((r) => (
            <div key={r.id} className="card record-card">
              <div className="record-head">
                <span className="record-date">{fmtDateFull(r.run_date, lang)}</span>
                <span className="record-main">
                  <strong>{fmtMiles(r.distance_mi)} mi</strong> · {fmtDuration(r.duration_sec)}
                </span>
              </div>
              {r.note ? <p className="record-note">“{r.note}”</p> : null}
              <div className="pill-row">
                {Number(r.duration_sec) > 0 ? (
                  <span className="metric-pill">
                    {t('home.pace')} <strong>{fmtPace(r.distance_mi, r.duration_sec)} /mi</strong>
                  </span>
                ) : null}
                {r.elevation_ft != null ? (
                  <span className="metric-pill">
                    {t('home.elevationPill')} <strong>{r.elevation_ft} ft</strong>
                  </span>
                ) : null}
                {r.calories != null ? (
                  <span className="metric-pill">
                    {t('home.caloriesPill')} <strong>{r.calories} Cal</strong>
                  </span>
                ) : null}
                {r.heart_rate != null ? (
                  <span className="metric-pill">
                    {t('home.heartRatePill')} <strong>{r.heart_rate} bpm</strong>
                  </span>
                ) : null}
              </div>
              {r.photo_url ? <img className="record-photo" src={r.photo_url} alt="" loading="lazy" /> : null}
              <div className="record-actions">
                <button type="button" className="btn btn-mini btn-accent-soft" onClick={() => setFinishRun(r)}>
                  <Icon name="image" size={14} /> {t('mystat.makeFinishCard')}
                </button>
                <button type="button" className="btn btn-mini btn-danger-soft" onClick={() => setRunToDelete(r)}>
                  <Icon name="trash" size={14} /> {t('mystat.deleteRecord')}
                </button>
              </div>
            </div>
          ))
        )}
      </section>

      {/* ---------- Password for a new device ---------- */}
      <section className="card password-card">
        <h2 className="card-title">
          <Icon name="lock" size={17} /> {t('mystat.passwordSection')}
        </h2>
        <form className="form-grid" onSubmit={savePassword}>
          <label className="field field-full">
            <span className="field-label">{t('mystat.currentPassword')}</span>
            <input className="input" type="password" value={curPw} onChange={(e) => setCurPw(e.target.value)} autoComplete="current-password" maxLength={64} />
          </label>
          <label className="field">
            <span className="field-label">{t('mystat.newPassword')}</span>
            <input className="input" type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)} autoComplete="new-password" maxLength={64} />
          </label>
          <label className="field">
            <span className="field-label">{t('mystat.confirmNewPassword')}</span>
            <input className="input" type="password" value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} autoComplete="new-password" maxLength={64} />
          </label>
          {pwError ? (
            <div className="form-error field-full" role="alert">
              {pwError}
            </div>
          ) : null}
          <button type="submit" className="btn btn-primary btn-block field-full" disabled={pwBusy}>
            {pwBusy ? t('common.saving') : t('mystat.savePassword')}
          </button>
        </form>
      </section>

      <button type="button" className="btn btn-ghost btn-block logout-btn" onClick={onLogout}>
        <Icon name="logout" size={16} /> {t('mystat.logOut')}
      </button>

      <footer className="app-footer">{t('mystat.together', { n: data.members.length })}</footer>

      <ConfirmModal
        open={Boolean(runToDelete)}
        title={t('mystat.deleteRecordTitle')}
        description={t('mystat.deleteRecordDesc')}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        onConfirm={confirmDeleteRun}
        onClose={() => setRunToDelete(null)}
        busy={deleting}
      />

      <FinishCard
        open={Boolean(finishRun)}
        run={finishRun}
        runner={me}
        t={t}
        lang={lang}
        onClose={() => setFinishRun(null)}
        showToast={showToast}
      />
    </div>
  );
}
