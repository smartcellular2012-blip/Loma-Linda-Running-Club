import React, { useMemo, useRef, useState } from 'react';
import Avatar from './Avatar';
import Icon from './Icon';
import { ConfirmModal, Modal, Segmented } from './ui';
import CharacterCustomizer from './CharacterCustomizer';
import FinishCard from './FinishCard';
import { AdsForPlacement } from './AdBanner';
import {
  fmtDateDow,
  fmtDateShort,
  fmtDateTimeShort,
  fmtDuration,
  fmtMiles,
  fmtPace,
  getLevel,
  inPeriod,
  isLiveNow,
  memberPeriodStats,
  paceSec,
  parseDurationInput,
  toDateStr,
  totalMilesOf,
  trimNum,
  weekDayFlags,
} from '../lib/logic';
import { normalizeAvatar } from '../lib/avatar';
import { ocrImage, parseRunText } from '../lib/image';

const DOW_LABELS = {
  en: ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'],
  ko: ['일', '월', '화', '수', '목', '금', '토'],
};

const EMOJIS = ['👏', '🔥', '❤️', '💪'];
const TAG_OPTIONS = [
  { id: 'Trail', key: 'home.tagTrail' },
  { id: 'Road', key: 'home.tagRoad' },
  { id: 'Group', key: 'home.tagGroup' },
];

const A2HS_KEY = 'llrc_a2hs_dismissed';

// Run tile style for the expandable "This week" run list (same as Recent Runs).
function runTile(run) {
  const tags = (run.tags || []).map((x) => String(x).toLowerCase());
  if (tags.includes('trail')) return { tone: 'mint', icon: 'mountain' };
  if (tags.includes('road')) return { tone: 'blue', icon: 'wave' };
  if (tags.includes('group')) return { tone: 'sunset', icon: 'sunrise' };
  return { tone: 'pink', icon: 'sunrise' };
}

function sortRuns(runs) {
  return [...(runs || [])].sort((a, b) => {
    if (a.run_date !== b.run_date) return a.run_date < b.run_date ? 1 : -1;
    return String(b.created_at || '').localeCompare(String(a.created_at || ''));
  });
}

function FeedItem({ run, runner, me, t, lang, reactions, comments, membersById, onReact, onComment }) {
  const [expanded, setExpanded] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [posting, setPosting] = useState(false);

  const runReactions = reactions.filter((r) => r.run_id === run.id);
  const runComments = comments.filter((c) => c.run_id === run.id);
  const isCoach = runner?.role === 'coach';
  const isMe = runner?.id === me.id;
  const lvl = getLevel(runner ? totalMilesOf(runner._runs || []) : 0);
  const bodyId = `feed-body-${run.id}`;

  const submitComment = async () => {
    const text = commentText.trim();
    if (!text || posting) return;
    setPosting(true);
    try {
      await onComment(run.id, text);
      setCommentText('');
    } finally {
      setPosting(false);
    }
  };

  return (
    <article className={`card feed-item ${expanded ? 'is-open' : ''}`}>
      <button
        type="button"
        className="feed-row"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        aria-controls={bodyId}
      >
        <span className="feed-row-avatar" aria-hidden="true">
          <Avatar avatar={runner || {}} size="sm" alt={runner?.name || ''} />
        </span>
        <span className="feed-row-main">
          <span className="feed-row-name">{runner?.name || '—'}</span>
          <span className="feed-row-sub">
            <span className="feed-row-date">{fmtDateShort(run.run_date, lang)}</span>
            {runReactions.length || runComments.length ? (
              <span className="feed-count-pill">
                {runReactions.length ? <span>👏 {runReactions.length}</span> : null}
                {runComments.length ? <span>💬 {runComments.length}</span> : null}
              </span>
            ) : null}
          </span>
        </span>
        <span className="feed-row-stats">
          <strong>{fmtMiles(run.distance_mi)} mi</strong>
          <span className="feed-row-sep">·</span>
          <span>{fmtPace(run.distance_mi, run.duration_sec)}/mi</span>
        </span>
        <span className="feed-row-cue" aria-hidden="true">
          <Icon name="chevronDown" size={16} strokeWidth={2.4} />
        </span>
      </button>

      <div id={bodyId} className="feed-collapse">
        <div className="feed-collapse-inner">
          <div className="feed-body">
            <div className="feed-badges">
              {isMe ? <span className="badge badge-me">{t('common.me')}</span> : null}
              {isCoach ? <span className="badge badge-coach">{t('common.coach')}</span> : null}
              <span className="badge badge-level">{t('common.lv', { n: lvl.level })}</span>
            </div>

            <div className="feed-main">
              <span className="feed-distance">{fmtMiles(run.distance_mi)} mi</span>
              <span className="feed-dot">·</span>
              <span className="feed-duration">{fmtDuration(run.duration_sec)}</span>
              {run.note ? <span className="feed-note"> — {run.note}</span> : null}
            </div>

            {(run.tags || []).length ? (
              <div className="tag-row">
                {run.tags.map((tag) => (
                  <span key={tag} className="tag-pill">
                    #{tag}
                  </span>
                ))}
              </div>
            ) : null}

            <div className="pill-row">
              {Number(run.duration_sec) > 0 ? (
                <span className="metric-pill">
                  {t('home.pace')} <strong>{fmtPace(run.distance_mi, run.duration_sec)} /mi</strong>
                </span>
              ) : null}
              {run.elevation_ft != null ? (
                <span className="metric-pill">
                  {t('home.elevationPill')} <strong>{run.elevation_ft} ft</strong>
                </span>
              ) : null}
              {run.calories != null ? (
                <span className="metric-pill">
                  {t('home.caloriesPill')} <strong>{run.calories} Cal</strong>
                </span>
              ) : null}
              {run.heart_rate != null ? (
                <span className="metric-pill">
                  {t('home.heartRatePill')} <strong>{run.heart_rate} bpm</strong>
                </span>
              ) : null}
            </div>

            <div className="feed-actions">
              {EMOJIS.map((emoji) => {
                const count = runReactions.filter((r) => r.emoji === emoji).length;
                const mine = runReactions.some((r) => r.emoji === emoji && r.member_id === me.id);
                return (
                  <button
                    key={emoji}
                    type="button"
                    className={`react-btn ${mine ? 'is-active' : ''}`}
                    onClick={() => onReact(run.id, emoji, mine)}
                    aria-pressed={mine}
                  >
                    <span className="react-emoji">{emoji}</span>
                    <span className="react-count">{count}</span>
                  </button>
                );
              })}
              <span className="feed-comments-label">
                <Icon name="message" size={14} />
                <span>{t('home.commentsCount', { n: runComments.length })}</span>
              </span>
            </div>

            <div className="comments-box">
              {runComments.length ? (
                <ul className="comment-list">
                  {runComments.map((c) => {
                    const author = membersById[c.member_id];
                    return (
                      <li key={c.id} className="comment-item">
                        <Avatar avatar={author || {}} size="xs" />
                        <div className="comment-main">
                          <div className="comment-meta">
                            <strong>{author?.name || '—'}</strong>
                            <span>{fmtDateTimeShort(c.created_at, lang)}</span>
                          </div>
                          <div className="comment-text">{c.text}</div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="muted small">{t('home.noComments')}</p>
              )}
              <div className="comment-form">
                <input
                  className="input input-sm"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder={t('home.commentPh')}
                  maxLength={300}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      submitComment();
                    }
                  }}
                />
                <button type="button" className="btn btn-primary btn-mini" onClick={submitComment} disabled={posting || !commentText.trim()}>
                  {t('common.post')}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

export default function HomeTab({
  data,
  me,
  t,
  lang,
  now,
  api,
  reload,
  showToast,
  welcome,
  onDismissWelcome,
  onOpenAdmin,
  onOpenMember,
  installPrompt,
  onInstall,
}) {
  const isCoach = me.role === 'coach';
  const membersById = useMemo(() => {
    const map = {};
    for (const m of data.members) map[m.id] = m;
    return map;
  }, [data.members]);

  const myRuns = useMemo(() => data.runs.filter((r) => r.member_id === me.id), [data.runs, me.id]);
  const totalMi = totalMilesOf(myRuns);
  const lvl = getLevel(totalMi);
  const weekStats = memberPeriodStats(myRuns, 'week', now);
  const weekRuns = useMemo(
    () => sortRuns(myRuns.filter((r) => inPeriod(r.run_date, 'week', now))),
    [myRuns, now]
  );
  const flags = weekDayFlags(myRuns, now);
  const [weekOpen, setWeekOpen] = useState(false);
  const [expandedWeekRunId, setExpandedWeekRunId] = useState(null);
  const [finishRun, setFinishRun] = useState(null);
  const todayIdx = now.getDay();
  const liveOn = isLiveNow(me, now);
  const liveOthers = data.members.filter((m) => m.id !== me.id && isLiveNow(m, now));

  // ---- announcements ----
  const announcements = useMemo(
    () =>
      [...data.announcements].sort(
        (a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || String(b.created_at).localeCompare(String(a.created_at))
      ),
    [data.announcements]
  );
  const [annComposerOpen, setAnnComposerOpen] = useState(false);
  const [annText, setAnnText] = useState('');
  const [annPinned, setAnnPinned] = useState(false);
  const [annBusy, setAnnBusy] = useState(false);
  const [annToDelete, setAnnToDelete] = useState(null);

  const postAnnouncement = async () => {
    const text = annText.trim();
    if (!text || annBusy) return;
    setAnnBusy(true);
    try {
      await api.addAnnouncement({ author_id: me.id, text, pinned: annPinned });
      await reload();
      setAnnText('');
      setAnnPinned(false);
      setAnnComposerOpen(false);
      showToast(t('home.annPosted'));
    } catch (e) {
      console.error(e);
      showToast(t('common.error'));
    } finally {
      setAnnBusy(false);
    }
  };

  const toggleAnnPin = async (a) => {
    try {
      await api.updateAnnouncement(a.id, { pinned: !a.pinned });
      await reload();
    } catch (e) {
      console.error(e);
      showToast(t('common.error'));
    }
  };

  const deleteAnnouncement = async () => {
    if (!annToDelete) return;
    try {
      await api.deleteAnnouncement(annToDelete.id);
      setAnnToDelete(null);
      await reload();
      showToast(t('home.annDeleted'));
    } catch (e) {
      console.error(e);
      showToast(t('common.error'));
    }
  };

  // ---- avatar edit ----
  const [editAvatarOpen, setEditAvatarOpen] = useState(false);
  const [avatarDraft, setAvatarDraft] = useState(() => normalizeAvatar(me));
  const [avatarSaving, setAvatarSaving] = useState(false);

  const openAvatarEditor = () => {
    setAvatarDraft(normalizeAvatar(me));
    setEditAvatarOpen(true);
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
      setEditAvatarOpen(false);
    } catch (e) {
      console.error(e);
      showToast(t('common.error'));
    } finally {
      setAvatarSaving(false);
    }
  };

  const toggleLive = async () => {
    try {
      if (liveOn) {
        await api.updateMember(me.id, { is_live: false, live_since: null });
        showToast(t('home.liveOff'));
      } else {
        await api.updateMember(me.id, { is_live: true, live_since: new Date().toISOString() });
        showToast(t('home.liveOn'));
      }
      await reload();
    } catch (e) {
      console.error(e);
      showToast(t('common.error'));
    }
  };

  // ---- log a run ----
  const [logOpen, setLogOpen] = useState(false);
  const [logMode, setLogMode] = useState('manual');
  const [distance, setDistance] = useState('');
  const [duration, setDuration] = useState('');
  const [runDate, setRunDate] = useState(() => toDateStr(now));
  const [note, setNote] = useState('');
  const [tags, setTags] = useState([]);
  const [elevation, setElevation] = useState('');
  const [calories, setCalories] = useState('');
  const [heartRate, setHeartRate] = useState('');
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [ocrBusy, setOcrBusy] = useState(false);
  const [ocrPercent, setOcrPercent] = useState(0);
  const [ocrMessage, setOcrMessage] = useState('');
  const [formError, setFormError] = useState('');
  const [savingRun, setSavingRun] = useState(false);
  const fileInputRef = useRef(null);
  const photoInputRef = useRef(null);

  const distNum = parseFloat(String(distance).replace(',', '.'));
  const durSec = parseDurationInput(duration);
  const paceText = distNum > 0 && durSec > 0 ? fmtPace(distNum, durSec) : null;

  const toggleTag = (tag) => setTags((prev) => (prev.includes(tag) ? prev.filter((x) => x !== tag) : [...prev, tag]));

  const clearPhoto = () => {
    setPhotoFile(null);
    setPhotoPreview('');
    setOcrMessage('');
    if (photoInputRef.current) photoInputRef.current.value = '';
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handlePhotoPicked = async (file, runOcr) => {
    if (!file) return;
    setPhotoFile(file);
    try {
      setPhotoPreview(URL.createObjectURL(file));
    } catch (e) {
      setPhotoPreview('');
    }
    if (!runOcr) return;
    setOcrBusy(true);
    setOcrMessage('');
    setOcrPercent(0);
    try {
      const { text, confidence } = await ocrImage(file, (p) => {
        setOcrPercent(Math.max(0, Math.min(100, Math.round(p.percent || 0))));
      });
      const parsed = parseRunText(text);
      const found = parsed.distanceMi != null || parsed.durationSec != null;
      if (parsed.distanceMi != null) setDistance(String(parsed.distanceMi));
      if (parsed.durationSec != null) setDuration(formatDurationForInput(parsed.durationSec));
      if (parsed.elevationFt != null) setElevation(String(parsed.elevationFt));
      if (parsed.calories != null) setCalories(String(parsed.calories));
      if (parsed.heartRate != null) setHeartRate(String(parsed.heartRate));
      const parts = [];
      if (!found) parts.push(t('home.readNothing'));
      else if (confidence > 0 && confidence < 45) parts.push(t('home.readLowConfidence'));
      else parts.push(t('home.readResult'));
      if (parsed.distanceUnit === 'km' && parsed.distanceRaw != null && parsed.distanceMi != null) {
        parts.push(t('home.readKmNote', { raw: parsed.distanceRaw, mi: fmtMiles(parsed.distanceMi) }));
      }
      if (parsed.distanceMi != null && parsed.durationSec != null) {
        parts.push(t('home.pacePreview', { pace: fmtPace(parsed.distanceMi, parsed.durationSec) }));
      }
      setOcrMessage(parts.join(' · '));
    } catch (err) {
      console.error(err);
      setOcrMessage(t('home.readFailed'));
    } finally {
      setOcrBusy(false);
      setOcrPercent(0);
    }
  };

  const submitRun = async () => {
    setFormError('');
    const dist = parseFloat(String(distance).replace(',', '.'));
    if (!(dist > 0)) {
      setFormError(t('home.errDistance'));
      return;
    }
    const sec = parseDurationInput(duration);
    if (!sec || sec <= 0) {
      setFormError(t('home.errDuration'));
      return;
    }
    if (!runDate) {
      setFormError(t('common.error'));
      return;
    }
    setSavingRun(true);
    try {
      let photoUrl = null;
      if (photoFile) {
        try {
          const up = await api.uploadRunPhoto(photoFile, me.id);
          photoUrl = up?.url || null;
        } catch (err) {
          console.error(err);
          showToast(t('home.photoUploadFailed'));
        }
      }
      await api.addRun({
        member_id: me.id,
        distance_mi: Math.round(dist * 100) / 100,
        duration_sec: sec,
        run_date: runDate,
        note: note.trim(),
        tags,
        elevation_ft: elevation !== '' ? Math.round(Number(elevation)) : null,
        calories: calories !== '' ? Math.round(Number(calories)) : null,
        heart_rate: heartRate !== '' ? Math.round(Number(heartRate)) : null,
        photo_url: photoUrl,
      });
      await reload();
      setDistance('');
      setDuration('');
      setNote('');
      setTags([]);
      setElevation('');
      setCalories('');
      setHeartRate('');
      clearPhoto();
      setLogMode('manual');
      setFormError('');
      setLogOpen(false);
      showToast(t('home.runLogged'));
    } catch (err) {
      console.error(err);
      showToast(t('common.error'));
    } finally {
      setSavingRun(false);
    }
  };

  // ---- add-to-home-screen card ----
  const [a2hsDismissed, setA2hsDismissed] = useState(() => {
    try {
      return localStorage.getItem(A2HS_KEY) === '1';
    } catch (e) {
      return false;
    }
  });
  const dismissA2hs = () => {
    setA2hsDismissed(true);
    try {
      localStorage.setItem(A2HS_KEY, '1');
    } catch (e) {
      /* ignore */
    }
  };

  // ---- feed ----
  const [visibleCount, setVisibleCount] = useState(10);
  const feedRuns = useMemo(() => sortRuns(data.runs), [data.runs]);
  const runnersWithRuns = useMemo(() => {
    const counts = {};
    for (const r of data.runs) counts[r.member_id] = (counts[r.member_id] || 0) + 1;
    const map = {};
    for (const m of data.members) map[m.id] = { ...m, _runs: data.runs.filter((r) => r.member_id === m.id) };
    return map;
  }, [data.members, data.runs]);

  const onReact = async (runId, emoji, mine) => {
    try {
      await api.toggleReaction(runId, me.id, emoji, mine);
      await reload();
    } catch (e) {
      console.error(e);
      showToast(t('common.error'));
    }
  };

  const onComment = async (runId, text) => {
    try {
      await api.addComment({ run_id: runId, member_id: me.id, text });
      await reload();
    } catch (e) {
      console.error(e);
      showToast(t('common.error'));
      throw e;
    }
  };

  const feedItems = [];
  const visibleRuns = feedRuns.slice(0, visibleCount);
  const remainingRuns = Math.max(0, feedRuns.length - visibleCount);
  visibleRuns.forEach((run, idx) => {
    const runner = runnersWithRuns[run.member_id] || membersById[run.member_id] || {};
    feedItems.push(
      <FeedItem
        key={run.id}
        run={run}
        runner={runner}
        me={me}
        t={t}
        lang={lang}
        reactions={data.reactions}
        comments={data.comments}
        membersById={membersById}
        onReact={onReact}
        onComment={onComment}
      />
    );
    if (idx === 1) {
      feedItems.push(
        <AdsForPlacement key="feed-ad" ads={data.ads} placement="home_feed" t={t} />
      );
    }
  });

  return (
    <div className="tab-content">
      {liveOthers.length ? (
        <div className="live-banner" role="status">
          <span className="live-pulse" />
          <span className="live-banner-text">
            {liveOthers.length === 1
              ? t('header.liveNowOne', { name: liveOthers[0].name })
              : t('header.liveNowMany', { names: liveOthers.map((m) => m.name).join(', ') })}
          </span>
          <span className="live-banner-avatars">
            {liveOthers.slice(0, 3).map((m) => (
              <button
                key={m.id}
                type="button"
                className="avatar-link live-avatar-btn"
                onClick={() => onOpenMember?.(m)}
                aria-label={m.name}
              >
                <Avatar avatar={m} size="xs" alt={m.name} />
              </button>
            ))}
          </span>
        </div>
      ) : null}

      {welcome ? (
        <div className="welcome-banner" role="status">
          <span>{welcome}</span>
          <button type="button" className="welcome-close" onClick={onDismissWelcome} aria-label={t('common.close')}>
            <Icon name="x" size={16} />
          </button>
        </div>
      ) : null}

      <AdsForPlacement ads={data.ads} placement="home_top" t={t} />

      {/* ---------- Club announcements ---------- */}
      <section className="card ann-card">
        <div className="card-head-row">
          <div className="card-head-left">
            <span className="round-icon">
              <Icon name="megaphone" size={18} />
            </span>
            <div>
              <h2 className="card-title">{t('home.announcements')}</h2>
              {!announcements.length && !annComposerOpen ? <p className="muted small">{t('home.noAnnouncements')}</p> : null}
            </div>
          </div>
          {isCoach ? (
            <div className="ann-head-actions">
              <button type="button" className="btn btn-ghost btn-mini" onClick={() => onOpenAdmin('announcements')}>
                {t('common.manage')}
              </button>
            </div>
          ) : null}
        </div>

        {announcements.length ? (
          <ul className="ann-list">
            {announcements.map((a) => {
              const author = membersById[a.author_id];
              return (
                <li key={a.id} className={`ann-item ${a.pinned ? 'is-pinned' : ''}`}>
                  <div className="ann-main">
                    <div className="ann-meta">
                      {a.pinned ? (
                        <span className="badge badge-pin">
                          <Icon name="pin" size={11} /> {t('home.pinned')}
                        </span>
                      ) : null}
                      <strong>{author?.name || '—'}</strong>
                      <span className="muted small">{fmtDateTimeShort(a.created_at, lang)}</span>
                    </div>
                    <p className="ann-text">{a.text}</p>
                  </div>
                  {isCoach ? (
                    <div className="ann-item-actions">
                      <button type="button" className="icon-btn" onClick={() => toggleAnnPin(a)} title={a.pinned ? t('admin.unpin') : t('admin.pin')} aria-label={a.pinned ? t('admin.unpin') : t('admin.pin')}>
                        <Icon name="pin" size={15} />
                      </button>
                      <button type="button" className="icon-btn icon-btn-danger" onClick={() => setAnnToDelete(a)} title={t('home.deleteAnnouncement')} aria-label={t('home.deleteAnnouncement')}>
                        <Icon name="trash" size={15} />
                      </button>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : null}

        {isCoach ? (
          annComposerOpen ? (
            <div className="ann-composer">
              <textarea
                className="input textarea"
                rows={3}
                value={annText}
                onChange={(e) => setAnnText(e.target.value)}
                placeholder={t('home.annPh')}
                maxLength={600}
              />
              <label className="check-row">
                <input type="checkbox" checked={annPinned} onChange={(e) => setAnnPinned(e.target.checked)} />
                <span>{t('home.pinToTop')}</span>
              </label>
              <div className="row-actions">
                <button
                  type="button"
                  className="btn btn-ghost btn-mini"
                  onClick={() => {
                    setAnnComposerOpen(false);
                    setAnnText('');
                    setAnnPinned(false);
                  }}
                >
                  {t('common.cancel')}
                </button>
                <button type="button" className="btn btn-primary btn-mini" onClick={postAnnouncement} disabled={annBusy || !annText.trim()}>
                  {t('home.postAnnouncement')}
                </button>
              </div>
            </div>
          ) : (
            <button type="button" className="btn btn-accent-soft" onClick={() => setAnnComposerOpen(true)}>
              {t('home.writeAnnouncement')}
            </button>
          )
        ) : null}
      </section>

      {/* ---------- Profile card ---------- */}
      <section className="card profile-card">
        <div className="profile-top">
          <div className="profile-avatar-col">
            <button
              type="button"
              className="avatar-link"
              onClick={() => onOpenMember?.(me)}
              aria-label={me.name}
            >
              <Avatar avatar={me} size="xl" alt={me.name} />
            </button>
            <button type="button" className="btn btn-mini edit-avatar-btn" onClick={openAvatarEditor}>
              {t('avatar.editAvatar')}
            </button>
          </div>

          <div className="profile-info">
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
            <div className="week-block">
              <div className="muted small">{t('home.thisWeek')}</div>
              {(() => {
                const summary =
                  weekStats.runCount === 1
                    ? t('home.weekSummaryOne', { runs: weekStats.runCount, mi: fmtMiles(weekStats.miles) })
                    : t('home.weekSummaryMany', { runs: weekStats.runCount, mi: fmtMiles(weekStats.miles) });
                return (
                  <button
                    type="button"
                    className={`week-summary-btn ${weekOpen ? 'is-open' : ''}`}
                    onClick={() => setWeekOpen((v) => !v)}
                    aria-expanded={weekOpen}
                    aria-controls="home-week-runs"
                    aria-label={`${summary} — ${t('home.weekRunsToggleAria')}`}
                  >
                    <span className="week-summary">{summary}</span>
                    <span className="week-summary-cue" aria-hidden="true">
                      <Icon name={weekOpen ? 'chevronUp' : 'chevronDown'} size={13} strokeWidth={2.6} />
                    </span>
                  </button>
                );
              })()}
              <div className="muted small">{t('home.totalMiles', { mi: fmtMiles(totalMi) })}</div>
            </div>
          </div>
        </div>

        {/* ---------- This week runs accordion (expands from the summary row) ---------- */}
        <div id="home-week-runs" className={`week-accordion ${weekOpen ? 'is-open' : ''}`}>
          <div className="week-accordion-inner">
            <div className="week-accordion-body">
              {weekRuns.length ? (
                <div className="mstat-run-list">
                  {weekRuns.map((r) => {
                    const tile = runTile(r);
                    const pace = paceSec(r.distance_mi, r.duration_sec);
                    const hasDur = Number(r.duration_sec) > 0;
                    const metaParts = [];
                    if (pace != null) metaParts.push(`${fmtDuration(pace)} /mi`);
                    if (hasDur) metaParts.push(fmtDuration(r.duration_sec));
                    const runOpen = expandedWeekRunId === r.id;
                    const runBodyId = `home-week-run-${r.id}`;
                    const hasElev = r.elevation_ft != null && r.elevation_ft !== '';
                    const hasCal = r.calories != null && r.calories !== '';
                    const hasHr = r.heart_rate != null && r.heart_rate !== '';
                    const tagList = (r.tags || []).filter(Boolean);
                    return (
                      <div key={r.id} className={`mstat-run-item ${runOpen ? 'is-open' : ''} has-actions`}>
                        <button
                          type="button"
                          className="mstat-run-row is-clickable"
                          onClick={() => setExpandedWeekRunId((v) => (v === r.id ? null : r.id))}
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
                                <img className="mstat-run-photo home-week-run-photo" src={r.photo_url} alt="" loading="lazy" />
                              ) : null}
                              <div className="record-actions mstat-run-actions">
                                <button
                                  type="button"
                                  className="btn btn-mini btn-accent-soft"
                                  onClick={() => setFinishRun(r)}
                                >
                                  <Icon name="image" size={14} /> {t('mystat.makeFinishCard')}
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="muted small week-accordion-empty">{t('home.weekRunsNoRuns')}</p>
              )}
            </div>
          </div>
        </div>

        <div className="week-days">
          {(DOW_LABELS[lang] || DOW_LABELS.en).map((label, i) => {
            const isToday = i === todayIdx;
            return (
              <div key={label} className={`day-col ${isToday ? 'is-today' : ''}`}>
                <span className={`day-label ${isToday ? 'is-today' : ''}`}>{label}</span>
                <span className={`day-dot ${flags[i] ? 'is-run' : ''}`} aria-label={flags[i] ? 'run' : 'rest'}>
                  {flags[i] ? <Icon name="check" size={15} strokeWidth={2.4} /> : <span className="day-dash">—</span>}
                </span>
              </div>
            );
          })}
        </div>

        <button type="button" className={`live-btn ${liveOn ? 'is-live' : ''}`} onClick={toggleLive}>
          <span className="live-btn-dot" />
          <span>{liveOn ? t('home.liveActive') : t('home.goLive')}</span>
        </button>
      </section>

      {/* ---------- Log a Run (collapses on tap) ---------- */}
      <section className={`card log-card ${logOpen ? 'is-open' : ''}`}>
        <h2 className="log-heading">
          <button
            type="button"
            className="log-toggle"
            onClick={() => setLogOpen((o) => !o)}
            aria-expanded={logOpen}
            aria-controls="log-workout-body"
          >
            <span className="card-title log-toggle-title">{t('home.logWorkout')}</span>
            <span className="log-toggle-cue" aria-hidden="true">
              <Icon name={logOpen ? 'chevronUp' : 'chevronDown'} size={18} strokeWidth={2.4} />
            </span>
          </button>
        </h2>
        <div id="log-workout-body" className="log-collapse">
          <div className="log-collapse-inner">
            <div className="log-body">
        <Segmented
          className="log-mode-toggle"
          options={[
            { value: 'manual', label: t('home.logManual') },
            { value: 'photo', label: t('home.logPhoto') },
          ]}
          value={logMode}
          onChange={(m) => {
            setLogMode(m);
            setFormError('');
          }}
          ariaLabel={t('home.logWorkout')}
        />

        {logMode === 'photo' ? (
          <div className="photo-log-box">
            <p className="muted small">{t('home.photoDesc')}</p>
            {!photoPreview ? (
              <>
                <input
                  ref={photoInputRef}
                  id="run-photo-input"
                  type="file"
                  accept="image/*"
                  className="visually-hidden"
                  onChange={(e) => handlePhotoPicked(e.target.files && e.target.files[0], true)}
                />
                <label htmlFor="run-photo-input" className="photo-drop">
                  <Icon name="camera" size={22} />
                  <span>{t('home.choosePhoto')}</span>
                </label>
              </>
            ) : (
              <div className="photo-preview-wrap">
                <img className="log-photo-preview" src={photoPreview} alt={t('home.photoTitle')} />
                <div className="row-actions">
                  <label htmlFor="run-photo-input" className="btn btn-ghost btn-mini">
                    {t('home.changePhoto')}
                    <input
                      ref={photoInputRef}
                      id="run-photo-input"
                      type="file"
                      accept="image/*"
                      className="visually-hidden"
                      onChange={(e) => handlePhotoPicked(e.target.files && e.target.files[0], true)}
                    />
                  </label>
                  <button type="button" className="btn btn-ghost btn-mini" onClick={clearPhoto}>
                    {t('home.removePhoto')}
                  </button>
                </div>
              </div>
            )}
            {ocrBusy ? (
              <div className="ocr-progress">
                <div className="ocr-status">
                  <span className="spinner" /> <span>{t('home.readingPhotoPct', { pct: ocrPercent })}</span>
                </div>
                <div className="progress-bar progress-sm">
                  <span style={{ width: `${Math.max(4, ocrPercent)}%` }} />
                </div>
              </div>
            ) : null}
            {ocrMessage && !ocrBusy ? <div className="ocr-message">{ocrMessage}</div> : null}
          </div>
        ) : null}

        <div className="form-grid">
          <label className="field">
            <span className="field-label">{t('home.distance')}</span>
            <input
              className="input"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              value={distance}
              onChange={(e) => setDistance(e.target.value)}
              placeholder="8.0"
            />
          </label>
          <label className="field">
            <span className="field-label">{t('home.duration')}</span>
            <input
              className="input"
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
              placeholder="1:56:27"
              inputMode="numeric"
            />
          </label>
          <label className="field">
            <span className="field-label">{t('home.date')}</span>
            <input className="input" type="date" value={runDate} onChange={(e) => setRunDate(e.target.value)} />
          </label>

          {paceText ? <div className="pace-preview">{t('home.pacePreview', { pace: paceText })}</div> : null}

          <label className="field field-full">
            <span className="field-label">{t('home.note')}</span>
            <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('home.notePh')} maxLength={140} />
          </label>

          <div className="field field-full">
            <span className="field-label">{t('home.tags')}</span>
            <div className="chip-row">
              {TAG_OPTIONS.map((opt) => {
                const active = tags.includes(opt.id);
                return (
                  <button key={opt.id} type="button" className={`chip ${active ? 'is-active' : ''}`} onClick={() => toggleTag(opt.id)} aria-pressed={active}>
                    {t(opt.key)}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="field">
            <span className="field-label">{t('home.elevation')}</span>
            <input className="input" type="number" inputMode="numeric" value={elevation} onChange={(e) => setElevation(e.target.value)} placeholder="226" />
          </label>
          <label className="field">
            <span className="field-label">{t('home.calories')}</span>
            <input className="input" type="number" inputMode="numeric" value={calories} onChange={(e) => setCalories(e.target.value)} placeholder="892" />
          </label>
          <label className="field">
            <span className="field-label">{t('home.heartRate')}</span>
            <input className="input" type="number" inputMode="numeric" value={heartRate} onChange={(e) => setHeartRate(e.target.value)} placeholder="133" />
          </label>

          {logMode === 'manual' ? (
            <div className="field field-full">
              <span className="field-label">{t('home.photo')}</span>
              {!photoPreview ? (
                <>
                  <input
                    ref={fileInputRef}
                    id="manual-photo-input"
                    type="file"
                    accept="image/*"
                    className="visually-hidden"
                    onChange={(e) => handlePhotoPicked(e.target.files && e.target.files[0], false)}
                  />
                  <label htmlFor="manual-photo-input" className="btn btn-ghost btn-mini attach-btn">
                    <Icon name="camera" size={15} /> {t('home.addPhoto')}
                  </label>
                </>
              ) : (
                <div className="photo-preview-wrap">
                  <img className="log-photo-preview" src={photoPreview} alt="" />
                  <div className="row-actions">
                    <label htmlFor="manual-photo-input" className="btn btn-ghost btn-mini">
                      {t('home.changePhoto')}
                      <input
                        ref={fileInputRef}
                        id="manual-photo-input"
                        type="file"
                        accept="image/*"
                        className="visually-hidden"
                        onChange={(e) => handlePhotoPicked(e.target.files && e.target.files[0], false)}
                      />
                    </label>
                    <button type="button" className="btn btn-ghost btn-mini" onClick={clearPhoto}>
                      {t('home.removePhoto')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>

        {formError ? (
          <div className="form-error" role="alert">
            {formError}
          </div>
        ) : null}

        <button type="button" className="btn btn-primary btn-block" onClick={submitRun} disabled={savingRun}>
          {savingRun ? t('common.saving') : t('home.saveRun')}
        </button>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- Add to Home Screen ---------- */}
      {!a2hsDismissed ? (
        <section className="card a2hs-card">
          <div className="a2hs-icon">
            <Icon name="sparkles" size={20} />
          </div>
          <div className="a2hs-main">
            <h3 className="a2hs-title">{t('home.a2hsTitle')}</h3>
            <p className="muted small">{t('home.a2hsDesc')}</p>
            <div className="row-actions">
              {installPrompt ? (
                <button type="button" className="btn btn-primary btn-mini" onClick={onInstall}>
                  {t('home.install')}
                </button>
              ) : null}
              <button type="button" className="btn btn-ghost btn-mini" onClick={dismissA2hs}>
                {t('home.gotIt')}
              </button>
            </div>
          </div>
        </section>
      ) : null}

      {/* ---------- Club feed ---------- */}
      <section className="feed-section">
        <h2 className="section-title feed-title">{t('home.clubFeed')}</h2>
        {feedItems.length ? feedItems : <div className="card empty-card">{t('home.noRuns')}</div>}
        {remainingRuns > 0 ? (
          <button
            type="button"
            className="btn btn-ghost btn-block feed-more-btn"
            onClick={() => setVisibleCount((v) => v + 10)}
          >
            {t('home.showMore', { remaining: remainingRuns })}
          </button>
        ) : null}
      </section>

      {/* ---------- Modals ---------- */}
      <Modal
        open={editAvatarOpen}
        title={t('avatar.editAvatar')}
        onClose={() => setEditAvatarOpen(false)}
        wide
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setEditAvatarOpen(false)} disabled={avatarSaving}>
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
        open={Boolean(annToDelete)}
        title={t('home.deleteAnnTitle')}
        description={t('home.deleteAnnDesc')}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        onConfirm={deleteAnnouncement}
        onClose={() => setAnnToDelete(null)}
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

function formatDurationForInput(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const p2 = (n) => String(n).padStart(2, '0');
  return `${h}:${p2(m)}:${p2(r)}`;
}
