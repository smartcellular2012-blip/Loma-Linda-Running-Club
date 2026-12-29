import React, { useMemo, useState } from 'react';
import Icon from './Icon';
import { ConfirmModal, Modal } from './ui';
import AdminPanel from './AdminPanel';
import FinishCard from './FinishCard';
import CharacterCustomizer from './CharacterCustomizer';
import MemberStatView from './MemberStatView';
import { normalizeAvatar } from '../lib/avatar';
import {
  fmtDateFull,
  fmtDuration,
  fmtDurationWords,
  fmtMiles,
  fmtPace,
} from '../lib/logic';

export default function MyStatTab({
  data,
  me,
  t,
  lang,
  now,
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

  const totalSec = myRuns.reduce((s, r) => s + (Number(r.duration_sec) || 0), 0);

  const cheersReceived = useMemo(() => {
    const ids = new Set(myRuns.map((r) => r.id));
    return data.reactions.filter((r) => ids.has(r.run_id)).length;
  }, [data.reactions, myRuns]);

  // ---- edit avatar (opened from the top-right Edit button) ----
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [avatarDraft, setAvatarDraft] = useState(() => normalizeAvatar(me));
  const [avatarSaving, setAvatarSaving] = useState(false);

  const openAvatarEditor = () => {
    setAvatarDraft(normalizeAvatar(me));
    setAvatarOpen(true);
  };

  const saveAvatar = async () => {
    setAvatarSaving(true);
    try {
      const a = normalizeAvatar(avatarDraft);
      await api.updateMember(me.id, {
        gender: a.gender,
        variant: a.variant,
        hair: a.hair,
        top_color: a.top_color,
        pants_color: a.pants_color,
        bg_color: a.bg_color,
      });
      await reload();
      setAvatarOpen(false);
    } catch (e) {
      console.error(e);
      showToast(t('common.error'));
    } finally {
      setAvatarSaving(false);
    }
  };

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

  // ---- My workout records section (collapsed by default) ----
  const [recordsOpen, setRecordsOpen] = useState(false);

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
    <div className="tab-content mystat-tab">
      {/* ---------- Rich Member Stat design (same component as Member Stat) ---------- */}
      <MemberStatView
        member={me}
        me={me}
        runs={data.runs}
        t={t}
        lang={lang}
        now={now}
        embedded
        onEditSelf={openAvatarEditor}
      >
        {/* ---------- Extra summary (Total time / Cheers received) ---------- */}
        <section className="mystat-extra-grid">
          <div className="card mstat-kpi">
            <span className="mstat-kpi-icon mstat-tone-blue">
              <Icon name="clock" size={22} />
            </span>
            <div className="mstat-kpi-body">
              <span className="mstat-kpi-label">{t('mystat.totalTime')}</span>
              <span className="mstat-kpi-value mystat-extra-value">{fmtDurationWords(totalSec)}</span>
            </div>
          </div>
          <div className="card mstat-kpi">
            <span className="mstat-kpi-icon mstat-tone-coral">
              <Icon name="heart" size={22} />
            </span>
            <div className="mstat-kpi-body">
              <span className="mstat-kpi-label">{t('mystat.cheers')}</span>
              <span className="mstat-kpi-value">{cheersReceived}</span>
            </div>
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

        {/* ---------- My workout records (collapsible, collapsed by default) ---------- */}
        <section className={`card records-section records-card ${recordsOpen ? 'is-open' : ''}`}>
          <h2 className="records-heading">
            <button
              type="button"
              className="log-toggle records-toggle"
              onClick={() => setRecordsOpen((o) => !o)}
              aria-expanded={recordsOpen}
              aria-controls="mystat-records-body"
            >
              <span className="card-title log-toggle-title records-toggle-title">
                {t('mystat.myRecords')}
                {myRuns.length ? (
                  <span className="records-count-pill">{t('mystat.recordsCount', { n: myRuns.length })}</span>
                ) : null}
              </span>
              <span className="log-toggle-cue" aria-hidden="true">
                <Icon name={recordsOpen ? 'chevronUp' : 'chevronDown'} size={18} strokeWidth={2.4} />
              </span>
            </button>
          </h2>
          <div id="mystat-records-body" className="log-collapse">
            <div className="log-collapse-inner">
              <div className="records-list">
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
              </div>
            </div>
          </div>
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
      </MemberStatView>

      <Modal
        open={avatarOpen}
        title={t('avatar.editAvatar')}
        onClose={() => setAvatarOpen(false)}
        wide
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setAvatarOpen(false)} disabled={avatarSaving}>
              {t('common.cancel')}
            </button>
            <button type="button" className="btn btn-primary" onClick={saveAvatar} disabled={avatarSaving}>
              {avatarSaving ? t('common.saving') : t('avatar.saveAvatar')}
            </button>
          </>
        }
      >
        <CharacterCustomizer value={avatarDraft} onChange={setAvatarDraft} t={t} lang={lang} />
      </Modal>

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
