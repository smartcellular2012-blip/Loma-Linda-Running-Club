import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Avatar from './Avatar';
import Icon from './Icon';
import { ConfirmModal, Modal } from './ui';
import GroupFinishCard from './GroupFinishCard';
import { blobToDataUrl, ocrImage, parseRunText } from '../lib/image';
import { fmtDateTimeShort, fmtDuration, fmtMiles, paceSec } from '../lib/logic';
import {
  DOW_EN,
  DOW_KO,
  MON_EN,
  RUN_TYPES,
  formatRunDate,
  parseYmd,
  typeLabel,
  typeSlug,
} from '../lib/groupRuns';

export { formatRunDate, parseYmd }; 
import {
  applyReactionToggle,
  normalizeGroupRunComments,
  normalizeGroupRunReactions,
} from '../lib/api';

// Group Runs (Team Ranking → 그룹런 / Group Runs) — monthly calendar + photo-on-top
// run cards. Coach and delegated Group Run Admins can add / edit / delete runs.

const CLUB_TZ = 'America/Los_Angeles';

// Quick-select club locations (exact spelling used on run cards).
export const GROUP_RUN_LOCATIONS = [
  'Leonard Bailey Park',
  'Citrus Trails Community Park',
  'Orange Blossom Trail',
];

// Reaction emojis for Group Run cards: the Club Feed set (👏 🔥 ❤️ 💪) plus
// running & celebration additions (🏃 🎉 🙌).
export const GROUP_RUN_EMOJIS = ['👏', '🔥', '❤️', '💪', '🏃', '🎉', '🙌'];

// Returns the canonical preset for a value (case-insensitive exact match) or ''.
export function matchPresetLocation(value) {
  const v = String(value || '').trim().toLowerCase();
  if (!v) return '';
  return GROUP_RUN_LOCATIONS.find((loc) => loc.toLowerCase() === v) || '';
}

// v28: the run list is cached WITHOUT photos (tiny summary rows). The heavy
// base64 `photos` column is fetched lazily for the selected day and kept in a
// session memory cache. The old v1 key stored whole rows (≈17 MB) and silently
// failed localStorage's quota, so it is cleared on load.
const LEGACY_RUNS_LS_KEY = 'llrc_group_runs_v1';
const RUNS_SUMMARY_LS_KEY = 'llrc_group_runs_summary_v2';
const RSVP_LS_KEY = 'llrc_session_rsvps_v1';
const groupPhotoMem = new Map(); // runId -> { key, photos }

const photoKeyOf = (run) => `${run.id}|${run.updated_at || ''}`;
function readMemPhotos(run) {
  const hit = groupPhotoMem.get(run.id);
  return hit && hit.key === photoKeyOf(run) ? hit.photos : undefined;
}
function writeMemPhotos(run, photos) {
  groupPhotoMem.set(run.id, { key: photoKeyOf(run), photos: Array.isArray(photos) ? photos : [] });
}
function readCachedSummary() {
  return readLocal(RUNS_SUMMARY_LS_KEY, []).filter((r) => r && r.run_date && !Array.isArray(r.photos));
}

const pad2 = (n) => String(n).padStart(2, '0');

const YMD_FMT = new Intl.DateTimeFormat('en-US', {
  timeZone: CLUB_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

// Pacific calendar date as YYYY-MM-DD.
export function pacificDateStr(now = new Date()) {
  const d = now instanceof Date ? now : new Date(now);
  const out = {};
  for (const p of YMD_FMT.formatToParts(d)) out[p.type] = p.value;
  return `${out.year}-${out.month}-${out.day}`;
}

function formatMonthTitle(year, month, lang = 'en') {
  return lang === 'ko' ? `${year}년 ${month}월` : `${MON_EN[month - 1]} ${year}`;
}

// "48:30" → 2910 · "1:02:15" → 3735. Returns null when the text is not a time.
export function parseTimeInput(text) {
  const s = String(text || '').trim();
  if (!s) return null;
  let m = /^(\d{1,2}):(\d{1,2})$/.exec(s);
  if (m) {
    const min = Number(m[1]);
    const sec = Number(m[2]);
    if (sec >= 60) return null;
    return min * 60 + sec;
  }
  m = /^(\d{1,3}):(\d{1,2}):(\d{1,2})$/.exec(s);
  if (m) {
    const h = Number(m[1]);
    const min = Number(m[2]);
    const sec = Number(m[3]);
    if (min >= 60 || sec >= 60) return null;
    return h * 3600 + min * 60 + sec;
  }
  return null;
}

function readLocal(key, fallback) {
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : null;
    if (Array.isArray(parsed)) return parsed;
    return fallback;
  } catch (e) {
    return fallback;
  }
}

function writeLocal(key, value) {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    /* storage unavailable — keep in React state */
  }
}

function sortRuns(list) {
  return [...list].sort((a, b) => {
    if (a.run_date !== b.run_date) return String(b.run_date).localeCompare(String(a.run_date));
    return String(b.created_at || '').localeCompare(String(a.created_at || ''));
  });
}

// Client-side canvas resize → JPEG. Width capped at 1280px, quality 0.78.
async function compressGroupPhoto(file, maxWidth = 1280, quality = 0.78) {
  let src = null;
  if (typeof createImageBitmap === 'function') {
    try {
      src = await createImageBitmap(file);
    } catch (e) {
      src = null;
    }
  }
  let objectUrl = null;
  if (!src) {
    objectUrl = URL.createObjectURL(file);
    try {
      src = await new Promise((resolve, reject) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = () => reject(new Error('image_load_failed'));
        im.src = objectUrl;
      });
    } catch (e) {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      throw e;
    }
  }
  try {
    const w0 = src.width || src.naturalWidth || 1;
    const h0 = src.height || src.naturalHeight || 1;
    const scale = Math.min(1, maxWidth / w0);
    const w = Math.max(1, Math.round(w0 * scale));
    const h = Math.max(1, Math.round(h0 * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(src, 0, 0, w, h);
    return await new Promise((resolve, reject) => {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('compress_failed'))), 'image/jpeg', quality);
    });
  } finally {
    if (src && typeof src.close === 'function') src.close();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

function GroupRunCard({
  run,
  photos: photosProp,
  members,
  me,
  t,
  lang,
  isManager,
  onEdit,
  onDelete,
  onOpenPhoto,
  onFinishCard,
  onReact,
  onAddComment,
  onDeleteComment,
}) {
  const photos = Array.isArray(photosProp)
    ? photosProp.filter(Boolean)
    : !photosProp && Array.isArray(run.photos)
      ? run.photos.filter(Boolean)
      : [];
  const photosPending = photosProp === undefined || photosProp === 'pending';
  const [idx, setIdx] = useState(0);
  const touchX = useRef(null);
  const safeIdx = photos.length ? Math.min(idx, photos.length - 1) : 0;

  const reactions = useMemo(() => normalizeGroupRunReactions(run.reactions), [run.reactions]);
  const comments = useMemo(() => normalizeGroupRunComments(run.comments), [run.comments]);
  const membersById = useMemo(() => {
    const map = {};
    for (const m of members || []) map[m.id] = m;
    return map;
  }, [members]);
  const [commentText, setCommentText] = useState('');
  const [posting, setPosting] = useState(false);
  const [busyEmoji, setBusyEmoji] = useState('');
  const [busyDeleteId, setBusyDeleteId] = useState('');
  const myId = me && me.id ? me.id : '';

  const tapReaction = async (emoji) => {
    if (!myId || busyEmoji) return;
    const mine = (reactions[emoji] || []).includes(myId);
    setBusyEmoji(emoji);
    try {
      await onReact?.(run.id, emoji, mine);
    } finally {
      setBusyEmoji('');
    }
  };

  const submitComment = async () => {
    const text = commentText.trim();
    if (!text || posting || !myId) return;
    setPosting(true);
    try {
      const ok = await onAddComment?.(run.id, text);
      if (ok) setCommentText('');
    } finally {
      setPosting(false);
    }
  };

  const removeComment = async (commentId) => {
    if (busyDeleteId) return;
    setBusyDeleteId(commentId);
    try {
      await onDeleteComment?.(run.id, commentId);
    } finally {
      setBusyDeleteId('');
    }
  };

  useEffect(() => {
    if (idx >= photos.length) setIdx(0);
  }, [photos.length, idx]);

  const step = (dir) => {
    if (photos.length < 2) return;
    setIdx((i) => (i + dir + photos.length) % photos.length);
  };

  const onTouchStart = (e) => {
    touchX.current = e.touches && e.touches[0] ? e.touches[0].clientX : null;
  };
  const onTouchEnd = (e) => {
    if (touchX.current == null || photos.length < 2) return;
    const endX = e.changedTouches && e.changedTouches[0] ? e.changedTouches[0].clientX : touchX.current;
    const dx = endX - touchX.current;
    touchX.current = null;
    if (Math.abs(dx) < 40) return;
    step(dx < 0 ? 1 : -1);
  };

  const memberNames = (Array.isArray(run.attendee_ids) ? run.attendee_ids : [])
    .map((id) => {
      const m = members.find((x) => x.id === id);
      return m ? m.name : '';
    })
    .filter(Boolean);
  const guestNames = (Array.isArray(run.guest_names) ? run.guest_names : []).filter(Boolean);
  const attendeeCount = memberNames.length + guestNames.length;

  const dist = Number(run.distance_mi);
  const hasDist = run.distance_mi != null && Number.isFinite(dist) && dist > 0;
  const dur = Number(run.duration_sec);
  const hasDur = run.duration_sec != null && Number.isFinite(dur) && dur > 0;
  const pace = hasDist && hasDur ? paceSec(dist, dur) : null;

  return (
    <article className="card gr-card">
      {photos.length ? (
        <div className="gr-hero" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
          <button
            type="button"
            className="gr-hero-tap"
            onClick={() => onOpenPhoto && onOpenPhoto(photos, safeIdx)}
            aria-label={t('groupRuns.viewPhoto')}
          >
            <img className="gr-hero-img" src={photos[safeIdx]} alt="" draggable={false} />
          </button>
          {photos.length > 1 ? (
            <>
              <span className="gr-hero-count">
                {safeIdx + 1}/{photos.length}
              </span>
              <div className="gr-hero-dots" role="tablist" aria-label={t('groupRuns.photos')}>
                {photos.map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    className={`gr-dot ${i === safeIdx ? 'is-active' : ''}`}
                    onClick={() => setIdx(i)}
                    aria-label={`${t('groupRuns.photos')} ${i + 1}`}
                    aria-selected={i === safeIdx}
                  />
                ))}
              </div>
            </>
          ) : null}
        </div>
      ) : (
        <div className={`gr-hero gr-hero-empty ${photosPending ? 'gr-hero-loading' : ''}`} aria-hidden="true">
          {photosPending ? (
            <span className="spinner" />
          ) : (
            <span className="gr-hero-empty-icon">
              <Icon name="image" size={26} />
            </span>
          )}
        </div>
      )}

      <div className="gr-body">
        <div className="gr-topline">
          <span className="gr-date">{formatRunDate(run.run_date, lang)}</span>
          <span className={`gr-type gr-type-${typeSlug(run.run_type)}`}>{typeLabel(run.run_type, t)}</span>
        </div>
        {run.title ? <h3 className="gr-title">{run.title}</h3> : null}

        {hasDist || hasDur ? (
          <div className="gr-stats">
            {hasDist ? (
              <div className="gr-stat">
                <span className="gr-stat-label">{t('groupRuns.distanceShort')}</span>
                <strong className="gr-stat-value">
                  {fmtMiles(dist)} <em>mi</em>
                </strong>
              </div>
            ) : null}
            {hasDur ? (
              <div className="gr-stat">
                <span className="gr-stat-label">{t('groupRuns.time')}</span>
                <strong className="gr-stat-value">{fmtDuration(dur)}</strong>
              </div>
            ) : null}
            {pace != null ? (
              <div className="gr-stat">
                <span className="gr-stat-label">{t('groupRuns.pace')}</span>
                <strong className="gr-stat-value">
                  {fmtDuration(pace)} <em>{t('groupRuns.paceUnit')}</em>
                </strong>
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="gr-finish-row">
          <button
            type="button"
            className="btn btn-mini btn-accent-soft gr-finish-btn"
            onClick={() => onFinishCard && onFinishCard(run)}
          >
            <Icon name="image" size={14} /> {t('groupRuns.finishCard')}
          </button>
        </div>

        {run.location ? (
          <div className="gr-location">
            <Icon name="pin" size={14} />
            <span>{run.location}</span>
          </div>
        ) : null}

        {run.notes ? <p className="gr-notes">{run.notes}</p> : null}

        {attendeeCount ? (
          <div className="gr-attendees">
            <div className="gr-attendees-label">
              <Icon name="users" size={13} /> {t('groupRuns.attendees')} · {attendeeCount}
            </div>
            <div className="gr-chips">
              {memberNames.map((name, i) => (
                <span key={`${name}-${i}`} className="gr-chip gr-chip-member">
                  {name}
                </span>
              ))}
              {guestNames.map((name, i) => (
                <span key={`${name}-${i}`} className="gr-chip gr-chip-guest">
                  {name}
                </span>
              ))}
            </div>
          </div>
        ) : null}

        {/* Reactions + comments (v24) — underneath the details / attendees */}
        <div className="gr-social">
          <div className="gr-reactions" role="group" aria-label={t('groupRuns.reactionsAria')}>
            {GROUP_RUN_EMOJIS.map((emoji) => {
              const ids = reactions[emoji] || [];
              const count = ids.length;
              const mine = Boolean(myId) && ids.includes(myId);
              return (
                <button
                  key={emoji}
                  type="button"
                  className={`react-btn gr-react-btn ${mine ? 'is-active' : ''}`}
                  onClick={() => tapReaction(emoji)}
                  aria-pressed={mine}
                  aria-label={t('groupRuns.reactAria', { emoji })}
                  disabled={!myId || Boolean(busyEmoji)}
                >
                  <span className="react-emoji">{emoji}</span>
                  <span className="react-count">{count}</span>
                </button>
              );
            })}
          </div>

          <div className="comments-box gr-comments-box">
            <div className="gr-comments-head">
              <Icon name="message" size={13} />
              <span>{t('groupRuns.commentsCount', { n: comments.length })}</span>
            </div>
            {comments.length ? (
              <ul className="comment-list gr-comment-list">
                {comments.map((c) => {
                  const author = membersById[c.member_id];
                  const authorName = (author && author.name) || c.author_name || '—';
                  const canDelete = Boolean(
                    me && (isManager || (c.member_id && c.member_id === me.id))
                  );
                  return (
                    <li key={c.id} className="comment-item gr-comment-item">
                      <Avatar avatar={author || {}} size="xs" alt={authorName} />
                      <div className="comment-main">
                        <div className="comment-meta gr-comment-meta">
                          <strong>{authorName}</strong>
                          <span>{fmtDateTimeShort(c.created_at, lang)}</span>
                          {canDelete ? (
                            <button
                              type="button"
                              className="comment-del"
                              onClick={() => removeComment(c.id)}
                              aria-label={t('groupRuns.commentDeleteAria')}
                              disabled={busyDeleteId === c.id}
                            >
                              <Icon name="trash" size={12} />
                            </button>
                          ) : null}
                        </div>
                        <div className="comment-text">{c.text}</div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="muted small gr-no-comments">{t('groupRuns.noComments')}</p>
            )}
            <div className="comment-form gr-comment-form">
              <input
                className="input input-sm"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder={t('groupRuns.commentPh')}
                maxLength={300}
                aria-label={t('groupRuns.commentPh')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    submitComment();
                  }
                }}
              />
              <button
                type="button"
                className="btn btn-primary btn-mini gr-comment-post"
                onClick={submitComment}
                disabled={posting || !commentText.trim() || !myId}
              >
                {posting ? t('groupRuns.commentPosting') : t('common.post')}
              </button>
            </div>
          </div>
        </div>

        {isManager ? (
          <div className="gr-card-actions">
            <button type="button" className="btn btn-mini btn-ghost" onClick={() => onEdit(run)}>
              <Icon name="edit" size={13} /> {t('common.edit')}
            </button>
            <button type="button" className="btn btn-mini btn-danger-soft" onClick={() => onDelete(run)}>
              <Icon name="trash" size={13} /> {t('common.delete')}
            </button>
          </div>
        ) : null}
      </div>
    </article>
  );
}

export default function GroupRunsTab({ me, members = [], t, lang = 'en', now, api, showToast }) {
  const isManager = Boolean(me && (me.role === 'coach' || me.is_group_run_admin === true));
  const todayStr = useMemo(() => pacificDateStr(now), [now]);
  const todayParts = useMemo(() => parseYmd(todayStr) || { year: 2026, month: 1, day: 1 }, [todayStr]);

  const [runs, setRuns] = useState(() => sortRuns(readCachedSummary()));
  const [rsvps, setRsvps] = useState([]);
  const [loaded, setLoaded] = useState(() => readCachedSummary().length > 0);
  const [photosById, setPhotosById] = useState({}); // runId -> photos[] | 'pending'
  const photosRef = useRef({});
  photosRef.current = photosById;
  const pendingPhotoIds = useRef(new Set());
  const [viewYear, setViewYear] = useState(todayParts.year);
  const [viewMonth, setViewMonth] = useState(todayParts.month);
  const [selectedDate, setSelectedDate] = useState(null);
  const didInit = useRef(false);
  const runsRef = useRef([]);
  runsRef.current = runs;

  // ---- Load group runs + Going RSVPs (stale-while-revalidate, parallel) ----
  // Cached summary rows (no photos) render the calendar on the very first paint;
  // the fresh summary (~14 KB instead of ~17 MB) replaces them in the background.
  useEffect(() => {
    let alive = true;
    try {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(LEGACY_RUNS_LS_KEY);
    } catch (e) {
      /* ignore */
    }
    (async () => {
      let freshRuns = null;
      let nextRsvps = readLocal(RSVP_LS_KEY, []);
      const pRuns =
        api && typeof api.getGroupRuns === 'function'
          ? api.getGroupRuns().catch((e) => {
              console.warn('[llrc] group runs refresh failed (using cache)', e);
              return null;
            })
          : Promise.resolve(null);
      const pRsvps =
        api && typeof api.getSessionRsvps === 'function'
          ? api.getSessionRsvps().catch(() => null)
          : Promise.resolve(null);
      const [rows, rsvpRows] = await Promise.all([pRuns, pRsvps]);
      if (Array.isArray(rows)) freshRuns = rows;
      if (Array.isArray(rsvpRows)) {
        nextRsvps = rsvpRows;
        writeLocal(RSVP_LS_KEY, rsvpRows);
      }
      if (!alive) return;
      if (freshRuns) {
        const summary = freshRuns.map(({ photos, ...rest }) => rest);
        const sorted = sortRuns(summary);
        setRuns(sorted);
        writeLocal(RUNS_SUMMARY_LS_KEY, sorted);
      }
      setRsvps(nextRsvps);
      setLoaded(true);
    })();
    return () => {
      alive = false;
    };
  }, [api]);

  // First load: jump to the latest group run's month/date (or today).
  useEffect(() => {
    if (!loaded || didInit.current) return;
    didInit.current = true;
    const latest = runs.length ? runs[0] : null;
    const anchorStr = latest ? latest.run_date : todayStr;
    const anchor = parseYmd(anchorStr) || todayParts;
    setViewYear(anchor.year);
    setViewMonth(anchor.month);
    setSelectedDate(anchorStr);
  }, [loaded, runs, todayStr, todayParts]);

  const runsByDate = useMemo(() => {
    const map = {};
    for (const r of runs) {
      if (!r || !r.run_date) continue;
      if (!map[r.run_date]) map[r.run_date] = [];
      map[r.run_date].push(r);
    }
    return map;
  }, [runs]);

  const calCells = useMemo(() => {
    const firstDow = new Date(Date.UTC(viewYear, viewMonth - 1, 1)).getUTCDay();
    const total = new Date(Date.UTC(viewYear, viewMonth, 0)).getUTCDate();
    const cells = [];
    for (let i = 0; i < firstDow; i += 1) cells.push(null);
    for (let d = 1; d <= total; d += 1) cells.push(d);
    return cells;
  }, [viewYear, viewMonth]);

  const shiftMonth = (delta) => {
    let y = viewYear;
    let m = viewMonth + delta;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    setViewYear(y);
    setViewMonth(m);
  };

  const dayRuns = useMemo(() => (selectedDate ? runsByDate[selectedDate] || [] : []), [selectedDate, runsByDate]);
  const dowLabels = lang === 'ko' ? DOW_KO : DOW_EN;
  const runCountLabel = (n) => (n === 1 ? t('groupRuns.countOne') : t('groupRuns.countRuns', { n }));

  // ---- Lazy photos for the selected day (never blocks the calendar) ----
  const photoFor = useCallback(
    (run) => {
      if (!run) return undefined;
      const cur = photosById[run.id];
      if (Array.isArray(cur)) return cur;
      return readMemPhotos(run);
    },
    [photosById]
  );

  const ensurePhotos = useCallback(
    async (run) => {
      if (!run) return [];
      const known = photoFor(run);
      if (Array.isArray(known)) return known;
      if (Array.isArray(run.photos)) {
        writeMemPhotos(run, run.photos);
        setPhotosById((prev) => ({ ...prev, [run.id]: run.photos }));
        return run.photos;
      }
      let map = {};
      if (api && typeof api.getGroupRunPhotos === 'function') {
        map = await api.getGroupRunPhotos([run.id]);
      }
      const ph = Array.isArray(map[run.id]) ? map[run.id] : [];
      writeMemPhotos(run, ph);
      pendingPhotoIds.current.add(run.id);
      setPhotosById((prev) => ({ ...prev, [run.id]: ph }));
      return ph;
    },
    [api, photoFor]
  );

  useEffect(() => {
    if (!loaded || !selectedDate) return;
    const ids = dayRuns
      .filter((r) => !pendingPhotoIds.current.has(r.id) && photosRef.current[r.id] === undefined && readMemPhotos(r) === undefined)
      .map((r) => r.id);
    if (!ids.length) return;
    ids.forEach((id) => pendingPhotoIds.current.add(id));
    setPhotosById((prev) => {
      const next = { ...prev };
      for (const id of ids) if (next[id] === undefined) next[id] = 'pending';
      return next;
    });
    (async () => {
      let map = {};
      try {
        if (api && typeof api.getGroupRunPhotos === 'function') {
          map = await api.getGroupRunPhotos(ids);
        } else {
          for (const r of dayRuns) if (Array.isArray(r.photos)) map[r.id] = r.photos;
        }
      } catch (e) {
        console.error('[llrc] group run photos failed', e);
      }
      setPhotosById((prev) => {
        const next = { ...prev };
        for (const r of dayRuns) {
          if (!ids.includes(r.id)) continue;
          const ph = Array.isArray(map[r.id]) ? map[r.id] : Array.isArray(r.photos) ? r.photos : [];
          next[r.id] = ph;
          writeMemPhotos(r, ph);
        }
        return next;
      });
    })();
  }, [loaded, selectedDate, dayRuns, api]);

  // ---- Going RSVP auto-link (regular:YYYY-MM-DD / lsd:YYYY-MM-DD) ----
  const autoGoingIds = useCallback(
    (dateStr) => {
      if (!dateStr) return [];
      const keys = [`regular:${dateStr}`, `lsd:${dateStr}`];
      const ids = [];
      for (const r of rsvps) {
        if (!r || !r.member_id) continue;
        if (!keys.includes(r.session_key)) continue;
        if (!members.some((m) => m.id === r.member_id)) continue;
        if (!ids.includes(r.member_id)) ids.push(r.member_id);
      }
      return ids;
    },
    [rsvps, members]
  );

  // ---- Lightbox ----
  const [lightbox, setLightbox] = useState(null); // { photos, index }
  const lightTouchX = useRef(null);
  const openPhoto = (photos, index) => setLightbox({ photos, index });
  const stepLightbox = (dir) => {
    setLightbox((prev) => {
      if (!prev || prev.photos.length < 2) return prev;
      return { ...prev, index: (prev.index + dir + prev.photos.length) % prev.photos.length };
    });
  };
  const lightStart = (e) => {
    lightTouchX.current = e.touches && e.touches[0] ? e.touches[0].clientX : null;
  };
  const lightEnd = (e) => {
    if (lightTouchX.current == null || !lightbox || lightbox.photos.length < 2) return;
    const endX = e.changedTouches && e.changedTouches[0] ? e.changedTouches[0].clientX : lightTouchX.current;
    const dx = endX - lightTouchX.current;
    lightTouchX.current = null;
    if (Math.abs(dx) < 40) return;
    stepLightbox(dx < 0 ? 1 : -1);
  };

  // ---- Form modal ----
  const [form, setForm] = useState(null);
  const [formError, setFormError] = useState('');
  const [photoBusy, setPhotoBusy] = useState(false);
  const [ocrBusy, setOcrBusy] = useState(false);
  const [ocrPercent, setOcrPercent] = useState(0);
  const [ocrMessage, setOcrMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [locMenuOpen, setLocMenuOpen] = useState(false);
  const [locCustomMode, setLocCustomMode] = useState(false);
  const locInputRef = useRef(null);
  const formRef = useRef(null);
  useEffect(() => {
    formRef.current = form;
  }, [form]);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [finishRun, setFinishRun] = useState(null);

  const formAutoIds = form ? autoGoingIds(form.run_date) : [];
  const formAutoSet = useMemo(() => new Set(formAutoIds), [formAutoIds]);

  const openNew = () => {
    const date = selectedDate || todayStr;
    setFormError('');
    setOcrMessage('');
    setOcrPercent(0);
    setLocMenuOpen(false);
    setLocCustomMode(false);
    setForm({
      id: null,
      run_date: date,
      run_type: 'Regular Run',
      title: '',
      distance: '',
      time: '',
      location: '',
      notes: '',
      photos: [],
      attendeeIds: autoGoingIds(date),
      guestNames: [],
      guestInput: '',
    });
  };

  const openEdit = async (run) => {
    let photos;
    try {
      photos = await ensurePhotos(run);
    } catch (e) {
      console.error('[llrc] group run photos (edit) failed', e);
      showToast?.(t('common.error'), 'error');
      return;
    }
    setFormError('');
    setOcrMessage('');
    setOcrPercent(0);
    setLocMenuOpen(false);
    setLocCustomMode(Boolean(String(run.location || '').trim() && !matchPresetLocation(run.location)));
    setForm({
      id: run.id,
      run_date: run.run_date,
      run_type: run.run_type || 'Regular Run',
      title: run.title || '',
      distance: run.distance_mi != null ? String(run.distance_mi) : '',
      time: run.duration_sec ? fmtDuration(run.duration_sec) : '',
      location: run.location || '',
      notes: run.notes || '',
      photos: Array.isArray(photos) ? [...photos] : [],
      attendeeIds: Array.isArray(run.attendee_ids) ? [...run.attendee_ids] : [],
      guestNames: Array.isArray(run.guest_names) ? [...run.guest_names] : [],
      guestInput: '',
    });
  };

  // Open the personal/group finish card for a day run — make sure its photos are loaded first.
  const openFinishCard = async (run) => {
    let photos;
    try {
      photos = await ensurePhotos(run);
    } catch (e) {
      photos = photoFor(run);
    }
    setFinishRun({ ...run, photos: Array.isArray(photos) ? photos : [] });
  };

  const closeForm = () => {
    if (saving || photoBusy || ocrBusy) return;
    setForm(null);
    setFormError('');
    setOcrMessage('');
    setOcrPercent(0);
    setLocMenuOpen(false);
    setLocCustomMode(false);
  };

  // ---- Location quick-select (3 presets + custom "Other") ----
  const selectPresetLocation = (loc) => {
    setForm((p) => (p ? { ...p, location: loc } : p));
    setLocCustomMode(false);
    setLocMenuOpen(false);
  };

  const selectCustomLocation = () => {
    setForm((p) => {
      if (!p) return p;
      // Switching from a preset to "Other" starts with an empty custom box.
      return { ...p, location: matchPresetLocation(p.location) ? '' : p.location };
    });
    setLocCustomMode(true);
    setLocMenuOpen(false);
    window.setTimeout(() => {
      if (locInputRef.current) locInputRef.current.focus();
    }, 40);
  };

  const onFormDateChange = (value) => {
    setForm((prev) => {
      if (!prev) return prev;
      const add = autoGoingIds(value);
      const merged = [...prev.attendeeIds];
      for (const id of add) if (!merged.includes(id)) merged.push(id);
      return { ...prev, run_date: value, attendeeIds: merged };
    });
  };

  const toggleAttendee = (id) => {
    setForm((prev) => {
      if (!prev) return prev;
      const has = prev.attendeeIds.includes(id);
      return { ...prev, attendeeIds: has ? prev.attendeeIds.filter((x) => x !== id) : [...prev.attendeeIds, id] };
    });
  };

  const addAllGoing = () => {
    setForm((prev) => {
      if (!prev) return prev;
      const add = autoGoingIds(prev.run_date);
      const merged = [...prev.attendeeIds];
      for (const id of add) if (!merged.includes(id)) merged.push(id);
      return { ...prev, attendeeIds: merged };
    });
  };

  const addGuest = () => {
    setForm((prev) => {
      if (!prev) return prev;
      const name = prev.guestInput.trim();
      if (!name) return prev;
      if (prev.guestNames.some((g) => g.toLowerCase() === name.toLowerCase())) {
        return { ...prev, guestInput: '' };
      }
      return { ...prev, guestNames: [...prev.guestNames, name].slice(0, 30), guestInput: '' };
    });
  };

  const removeGuest = (index) => {
    setForm((prev) => (prev ? { ...prev, guestNames: prev.guestNames.filter((_, i) => i !== index) } : prev));
  };

  const onPickPhotos = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length || !form) return;
    const room = 5 - form.photos.length;
    if (room <= 0) return;
    setPhotoBusy(true);
    const added = [];
    for (const f of files.slice(0, room)) {
      try {
        const blob = await compressGroupPhoto(f, 1280, 0.78);
        const dataUrl = await blobToDataUrl(blob);
        added.push(dataUrl);
      } catch (err) {
        /* skip unreadable file */
      }
    }
    setPhotoBusy(false);
    if (added.length) {
      setForm((prev) => (prev ? { ...prev, photos: [...prev.photos, ...added].slice(0, 5) } : prev));
    }
  };

  const removePhoto = (index) => {
    setForm((prev) => (prev ? { ...prev, photos: prev.photos.filter((_, i) => i !== index) } : prev));
  };

  // ---- Auto-fill from a run screenshot (Strava / watch) ----
  // On-device Tesseract.js OCR (lazy chunk, $0, no API key). The screenshot is
  // only read — it is never added to the public group photos list.
  const onPickScreenshot = async (e) => {
    const file = (e.target.files || [])[0];
    e.target.value = '';
    if (!file || !form || ocrBusy) return;
    setOcrBusy(true);
    setOcrPercent(0);
    setOcrMessage('');
    try {
      const { text, confidence } = await ocrImage(file, (p) => {
        setOcrPercent(Math.max(0, Math.min(100, Math.round((p && p.percent) || 0))));
      });
      const parsed = parseRunText(text);
      const hasDist = parsed.distanceMi != null && parsed.distanceMi > 0;
      const hasTime = parsed.durationSec != null && parsed.durationSec > 0;
      if (!hasDist && !hasTime) {
        setOcrMessage(t('groupRuns.ocrNothing'));
        return;
      }
      const cur = formRef.current || form;
      const locEmpty = !String(cur.location || '').trim();
      const titleEmpty = !String(cur.title || '').trim();
      const takeLoc = Boolean(parsed.location) && locEmpty;
      const takeTitle = Boolean(parsed.title) && titleEmpty;
      setForm((prev) => {
        if (!prev) return prev;
        const next = { ...prev };
        if (hasDist) next.distance = String(parsed.distanceMi);
        if (hasTime) next.time = fmtDuration(parsed.durationSec);
        if (takeLoc) next.location = parsed.location;
        if (takeTitle) next.title = parsed.title;
        return next;
      });
      const parts = [];
      if (hasDist) parts.push(`${Number(parsed.distanceMi).toFixed(2)} mi`);
      if (hasTime) parts.push(fmtDuration(parsed.durationSec));
      if (hasDist && hasTime) parts.push(`${fmtDuration(Math.round(parsed.durationSec / parsed.distanceMi))} /mi`);
      if (parsed.distanceUnit === 'km' && parsed.distanceRaw != null && hasDist) {
        parts.push(t('groupRuns.ocrKmNote', { raw: parsed.distanceRaw, mi: Number(parsed.distanceMi).toFixed(2) }));
      }
      if (takeLoc) parts.push(parsed.location);
      if (takeTitle) parts.push(parsed.title);
      let msg = t('groupRuns.ocrDone', { summary: parts.join(' · ') });
      if (confidence > 0 && confidence < 45) msg += ` · ${t('groupRuns.ocrLowConfidence')}`;
      setOcrMessage(msg);
    } catch (err) {
      console.error('[llrc] screenshot OCR failed', err);
      setOcrMessage(t('groupRuns.ocrFailed'));
    } finally {
      setOcrBusy(false);
      setOcrPercent(0);
    }
  };

  // Location picker state: a preset match highlights that preset; any other
  // non-empty value (OCR, edit, custom entry) uses "+ Other location".
  const locValue = form ? String(form.location || '') : '';
  const locPreset = matchPresetLocation(locValue);
  const locIsCustom = locPreset ? false : locCustomMode || Boolean(locValue.trim());

  const previewDist = form ? Number(String(form.distance).replace(',', '.')) : NaN;
  const previewSec = form ? parseTimeInput(form.time) : null;
  const previewPace = previewDist > 0 && previewSec ? Math.round(previewSec / previewDist) : null;

  const saveForm = async () => {
    if (!form || saving) return;
    const date = String(form.run_date || '').trim();
    if (!parseYmd(date)) {
      setFormError(t('groupRuns.errDate'));
      return;
    }
    let dist = null;
    if (String(form.distance).trim() !== '') {
      const raw = Number(String(form.distance).replace(',', '.'));
      if (!Number.isFinite(raw) || raw <= 0 || raw > 200) {
        setFormError(t('groupRuns.errDistance'));
        return;
      }
      dist = Math.round(raw * 100) / 100;
    }
    let dur = null;
    if (String(form.time).trim() !== '') {
      dur = parseTimeInput(form.time);
      if (!dur) {
        setFormError(t('groupRuns.errTime'));
        return;
      }
    }
    const payload = {
      run_date: date,
      run_type: form.run_type,
      title: form.title.trim() || null,
      distance_mi: dist,
      duration_sec: dur,
      location: form.location.trim() || null,
      notes: form.notes.trim() || null,
      photos: form.photos.slice(0, 5),
      attendee_ids: form.attendeeIds,
      guest_names: form.guestNames,
      created_by: me && me.name ? me.name : '',
    };
    const editingId = form.id;
    setSaving(true);
    setFormError('');
    const stamp = new Date().toISOString();
    let savedRow = null;
    let localOnly = false;
    try {
      if (!api || typeof api.addGroupRun !== 'function') throw new Error('no_api');
      savedRow = editingId ? await api.updateGroupRun(editingId, payload) : await api.addGroupRun(payload);
      if (!savedRow || !savedRow.id) throw new Error('no_row');
    } catch (e) {
      console.error('[llrc] group run save failed', e);
      localOnly = true;
      savedRow = {
        id: editingId || `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        created_at: stamp,
        updated_at: stamp,
        ...payload,
      };
    }
    const savedPhotos = Array.isArray(savedRow.photos) ? savedRow.photos : Array.isArray(payload.photos) ? payload.photos : [];
    const summary = { ...savedRow };
    delete summary.photos;
    writeMemPhotos(summary, savedPhotos);
    pendingPhotoIds.current.add(summary.id);
    setPhotosById((prev) => ({ ...prev, [summary.id]: savedPhotos }));
    setRuns((prev) => {
      const next = editingId ? prev.map((r) => (r.id === editingId ? { ...r, ...summary } : r)) : [summary, ...prev];
      const sorted = sortRuns(next);
      writeLocal(RUNS_SUMMARY_LS_KEY, sorted);
      return sorted;
    });
    setSaving(false);
    setForm(null);
    const picked = parseYmd(date);
    if (picked) {
      setViewYear(picked.year);
      setViewMonth(picked.month);
    }
    setSelectedDate(date);
    showToast?.(
      localOnly
        ? t('groupRuns.savedLocal')
        : editingId
          ? t('groupRuns.updated')
          : t('groupRuns.saved')
    );
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleteBusy) return;
    const id = deleteTarget.id;
    setDeleteBusy(true);
    let ok = true;
    try {
      if (api && typeof api.deleteGroupRun === 'function') await api.deleteGroupRun(id);
    } catch (e) {
      ok = false;
      console.error('[llrc] group run delete failed', e);
    }
    setDeleteBusy(false);
    setDeleteTarget(null);
    if (!ok) {
      showToast?.(t('common.error'));
      return;
    }
    setPhotosById((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    groupPhotoMem.delete(id);
    setRuns((prev) => {
      const next = prev.filter((r) => r.id !== id);
      writeLocal(RUNS_SUMMARY_LS_KEY, next);
      return next;
    });
    showToast?.(t('groupRuns.deleted'));
  };

  // ---- Group Run reactions & comments (optimistic, then reconcile) ----
  const patchRunLocal = useCallback((runId, patch) => {
    setRuns((prev) => {
      const next = prev.map((r) => (r.id === runId ? { ...r, ...patch } : r));
      writeLocal(RUNS_SUMMARY_LS_KEY, next);
      return next;
    });
  }, []);

  const reactToRun = useCallback(
    async (runId, emoji, active) => {
      if (!me || !me.id) return;
      const target = runsRef.current.find((r) => r.id === runId);
      const prevReactions = normalizeGroupRunReactions(target ? target.reactions : null);
      patchRunLocal(runId, {
        reactions: applyReactionToggle(prevReactions, me.id, emoji, active),
      });
      try {
        if (!api || typeof api.toggleGroupRunReaction !== 'function') throw new Error('no_api');
        const saved = await api.toggleGroupRunReaction(runId, me.id, emoji, active);
        patchRunLocal(runId, { reactions: normalizeGroupRunReactions(saved) });
      } catch (e) {
        console.error('[llrc] group run reaction failed', e);
        patchRunLocal(runId, { reactions: prevReactions });
        showToast?.(t('groupRuns.reactFailed'), 'error');
      }
    },
    [me, api, patchRunLocal, showToast, t]
  );

  const addCommentToRun = useCallback(
    async (runId, text) => {
      if (!me || !me.id) return false;
      const clean = String(text || '').trim().slice(0, 300);
      if (!clean) return false;
      const target = runsRef.current.find((r) => r.id === runId);
      const prevComments = normalizeGroupRunComments(target ? target.comments : null);
      const temp = {
        id: `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        member_id: me.id,
        author_name: me.name || '',
        text: clean,
        created_at: new Date().toISOString(),
      };
      patchRunLocal(runId, { comments: [...prevComments, temp] });
      try {
        if (!api || typeof api.addGroupRunComment !== 'function') throw new Error('no_api');
        const saved = await api.addGroupRunComment(runId, {
          member_id: me.id,
          author_name: me.name || '',
          text: clean,
        });
        patchRunLocal(runId, { comments: normalizeGroupRunComments(saved) });
        return true;
      } catch (e) {
        console.error('[llrc] group run comment failed', e);
        patchRunLocal(runId, { comments: prevComments });
        showToast?.(t('groupRuns.commentFailed'), 'error');
        return false;
      }
    },
    [me, api, patchRunLocal, showToast, t]
  );

  const deleteCommentFromRun = useCallback(
    async (runId, commentId) => {
      const target = runsRef.current.find((r) => r.id === runId);
      const prevComments = normalizeGroupRunComments(target ? target.comments : null);
      patchRunLocal(runId, { comments: prevComments.filter((c) => c.id !== commentId) });
      try {
        if (!api || typeof api.deleteGroupRunComment !== 'function') throw new Error('no_api');
        const saved = await api.deleteGroupRunComment(runId, commentId);
        patchRunLocal(runId, { comments: normalizeGroupRunComments(saved) });
        showToast?.(t('groupRuns.commentDeleted'));
        return true;
      } catch (e) {
        console.error('[llrc] group run comment delete failed', e);
        patchRunLocal(runId, { comments: prevComments });
        showToast?.(t('common.error'), 'error');
        return false;
      }
    },
    [api, patchRunLocal, showToast, t]
  );

  return (
    <>
      <section className="card gr-cal-card">
        <div className="gr-cal-head">
          <button
            type="button"
            className="gr-cal-arrow"
            onClick={() => shiftMonth(-1)}
            aria-label={t('groupRuns.prevMonth')}
          >
            <Icon name="chevronLeft" size={18} strokeWidth={2.2} />
          </button>
          <div className="gr-cal-title">{formatMonthTitle(viewYear, viewMonth, lang)}</div>
          <button
            type="button"
            className="gr-cal-arrow"
            onClick={() => shiftMonth(1)}
            aria-label={t('groupRuns.nextMonth')}
          >
            <Icon name="chevronRight" size={18} strokeWidth={2.2} />
          </button>
        </div>
        <div className="gr-cal-dow-row" aria-hidden="true">
          {dowLabels.map((d) => (
            <span key={d} className="gr-cal-dow">
              {d}
            </span>
          ))}
        </div>
        <div className="gr-cal-grid" role="grid" aria-label={t('groupRuns.title')}>
          {calCells.map((d, i) => {
            if (d === null) return <span key={`pad-${i}`} className="gr-cal-pad" aria-hidden="true" />;
            const dateStr = `${viewYear}-${pad2(viewMonth)}-${pad2(d)}`;
            const hasRun = Boolean(runsByDate[dateStr] && runsByDate[dateStr].length);
            const isSel = selectedDate === dateStr;
            const isToday = todayStr === dateStr;
            return (
              <button
                key={dateStr}
                type="button"
                className={`gr-cal-day ${hasRun ? 'has-run' : ''} ${isSel ? 'is-selected' : ''} ${isToday ? 'is-today' : ''}`}
                onClick={() => setSelectedDate(dateStr)}
                aria-label={`${formatRunDate(dateStr, lang)}${hasRun ? ` · ${runCountLabel(runsByDate[dateStr].length)}` : ''}`}
                aria-pressed={isSel}
              >
                <span className="gr-cal-num">{d}</span>
                {hasRun ? <span className="gr-cal-dot" aria-hidden="true" /> : null}
              </button>
            );
          })}
        </div>
        {isManager ? (
          <button type="button" className="btn btn-primary btn-block gr-add-btn" onClick={openNew}>
            <Icon name="plus" size={15} /> {t('groupRuns.add')}
          </button>
        ) : null}
      </section>

      {selectedDate ? (
        <div className="gr-day-head">
          <span className="gr-day-date">{formatRunDate(selectedDate, lang)}</span>
          <span className="muted small">{runCountLabel(dayRuns.length)}</span>
        </div>
      ) : null}

      {!loaded ? (
        <div className="card empty-card">{t('groupRuns.loading')}</div>
      ) : dayRuns.length ? (
        <div className="gr-card-list">
          {dayRuns.map((run) => (
            <GroupRunCard
              key={run.id}
              run={run}
              photos={photoFor(run)}
              members={members}
              me={me}
              t={t}
              lang={lang}
              isManager={isManager}
              onEdit={openEdit}
              onDelete={setDeleteTarget}
              onOpenPhoto={openPhoto}
              onFinishCard={openFinishCard}
              onReact={reactToRun}
              onAddComment={addCommentToRun}
              onDeleteComment={deleteCommentFromRun}
            />
          ))}
        </div>
      ) : (
        <div className="card empty-card">
          {runs.length ? t('groupRuns.emptyDate') : isManager ? t('groupRuns.emptyAllCoach') : t('groupRuns.emptyAll')}
        </div>
      )}

      {/* ================= Add / Edit modal ================= */}
      <Modal
        open={Boolean(form)}
        title={form && form.id ? t('groupRuns.editTitle') : t('groupRuns.addTitle')}
        onClose={closeForm}
        footer={
          form ? (
            <>
              <button type="button" className="btn btn-ghost" onClick={closeForm} disabled={saving || photoBusy || ocrBusy}>
                {t('common.cancel')}
              </button>
              <button type="button" className="btn btn-primary" onClick={saveForm} disabled={saving || photoBusy || ocrBusy}>
                {saving ? t('common.saving') : t('common.save')}
              </button>
            </>
          ) : null
        }
      >
        {form ? (
          <>
            <label className="field">
              <span className="field-label">{t('groupRuns.date')}</span>
              <input
                className="input gr-date-input"
                type="date"
                value={form.run_date}
                onChange={(e) => onFormDateChange(e.target.value)}
              />
            </label>

            <div className="field">
              <span className="field-label">{t('groupRuns.type')}</span>
              <div className="chip-row gr-type-chips">
                {RUN_TYPES.map((rt) => (
                  <button
                    key={rt.value}
                    type="button"
                    className={`chip gr-type-chip ${form.run_type === rt.value ? 'is-active' : ''}`}
                    onClick={() => setForm((p) => (p ? { ...p, run_type: rt.value } : p))}
                    aria-pressed={form.run_type === rt.value}
                  >
                    {t(rt.key)}
                  </button>
                ))}
              </div>
            </div>

            <label className="field">
              <span className="field-label">{t('groupRuns.titleField')}</span>
              <input
                className="input"
                value={form.title}
                onChange={(e) => setForm((p) => (p ? { ...p, title: e.target.value } : p))}
                placeholder={t('groupRuns.titlePh')}
                maxLength={80}
              />
            </label>

            <div className="gr-form-row">
              <label className="field">
                <span className="field-label">{t('groupRuns.distance')}</span>
                <input
                  className="input"
                  inputMode="decimal"
                  value={form.distance}
                  onChange={(e) => setForm((p) => (p ? { ...p, distance: e.target.value } : p))}
                  placeholder={t('groupRuns.distancePh')}
                  maxLength={6}
                />
              </label>
              <label className="field">
                <span className="field-label">{t('groupRuns.time')}</span>
                <input
                  className="input"
                  inputMode="numeric"
                  value={form.time}
                  onChange={(e) => setForm((p) => (p ? { ...p, time: e.target.value } : p))}
                  placeholder={t('groupRuns.timePh')}
                  maxLength={10}
                />
              </label>
            </div>
            {previewPace != null ? (
              <div className="gr-pace-preview">
                <Icon name="stopwatch" size={13} /> {t('groupRuns.paceAuto')}:{' '}
                <strong>
                  {fmtDuration(previewPace)} {t('groupRuns.paceUnit')}
                </strong>
              </div>
            ) : null}

            {/* Auto-fill from a Strava / watch run screenshot (OCR on this device; not added to photos) */}
            <div className="gr-ocr-box">
              <label className={`gr-ocr-btn ${ocrBusy ? 'is-busy' : ''}`}>
                <input
                  type="file"
                  accept="image/*"
                  className="gr-ocr-input"
                  onChange={onPickScreenshot}
                  disabled={ocrBusy}
                />
                <Icon name="sparkles" size={15} /> {ocrBusy ? t('groupRuns.ocrReading') : t('groupRuns.ocrBtn')}
              </label>
              {ocrBusy ? (
                <div className="ocr-progress">
                  <div className="ocr-status">
                    <span className="spinner" />{' '}
                    <span>{t('groupRuns.ocrReadingPct', { pct: ocrPercent })}</span>
                  </div>
                  <div className="progress-bar progress-sm">
                    <span style={{ width: `${Math.max(4, ocrPercent)}%` }} />
                  </div>
                </div>
              ) : null}
              {ocrMessage && !ocrBusy ? (
                <div className="ocr-message gr-ocr-message" role="status">
                  {ocrMessage}
                </div>
              ) : null}
              {!ocrBusy && !ocrMessage ? <span className="gr-hint muted small">{t('groupRuns.ocrHint')}</span> : null}
            </div>

            <div className="field gr-loc-field">
              <span className="field-label">{t('groupRuns.location')}</span>
              <div className={`gr-loc-picker ${locMenuOpen ? 'is-open' : ''}`}>
                <button
                  type="button"
                  className="gr-loc-trigger"
                  onClick={() => setLocMenuOpen((o) => !o)}
                  aria-haspopup="listbox"
                  aria-expanded={locMenuOpen}
                >
                  <span className="gr-loc-pin">
                    <Icon name="pin" size={16} />
                  </span>
                  <span className={`gr-loc-value ${locValue.trim() ? '' : 'is-placeholder'}`}>
                    {locValue.trim() ? locValue : t('groupRuns.locSelectPh')}
                  </span>
                  {locIsCustom && locValue.trim() ? (
                    <span className="gr-loc-badge">{t('groupRuns.locCustomBadge')}</span>
                  ) : null}
                  <span className={`gr-loc-chevron ${locMenuOpen ? 'is-open' : ''}`}>
                    <Icon name="chevronDown" size={16} />
                  </span>
                </button>
                {locMenuOpen ? (
                  <div className="gr-loc-menu" role="listbox" aria-label={t('groupRuns.location')}>
                    {GROUP_RUN_LOCATIONS.map((loc) => {
                      const active = locPreset === loc && !locIsCustom;
                      return (
                        <button
                          key={loc}
                          type="button"
                          role="option"
                          aria-selected={active}
                          className={`gr-loc-option ${active ? 'is-active' : ''}`}
                          onClick={() => selectPresetLocation(loc)}
                        >
                          <span className="gr-loc-option-mark">
                            {active ? <Icon name="check" size={14} strokeWidth={2.6} /> : null}
                          </span>
                          <span className="gr-loc-option-text">{loc}</span>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      role="option"
                      aria-selected={locIsCustom}
                      className={`gr-loc-option gr-loc-option-other ${locIsCustom ? 'is-active' : ''}`}
                      onClick={selectCustomLocation}
                    >
                      <span className="gr-loc-option-mark">
                        {locIsCustom ? <Icon name="check" size={14} strokeWidth={2.6} /> : null}
                      </span>
                      <span className="gr-loc-option-text">{t('groupRuns.locOther')}</span>
                    </button>
                  </div>
                ) : null}
              </div>
              {locIsCustom ? (
                <input
                  ref={locInputRef}
                  className="input gr-loc-custom-input"
                  value={form.location}
                  onChange={(e) => setForm((p) => (p ? { ...p, location: e.target.value } : p))}
                  placeholder={t('groupRuns.locCustomPh')}
                  maxLength={100}
                  aria-label={t('groupRuns.locCustomAria')}
                />
              ) : null}
            </div>

            <label className="field">
              <span className="field-label">{t('groupRuns.notes')}</span>
              <textarea
                className="input textarea"
                rows={3}
                value={form.notes}
                onChange={(e) => setForm((p) => (p ? { ...p, notes: e.target.value } : p))}
                placeholder={t('groupRuns.notesPh')}
                maxLength={800}
              />
            </label>

            <div className="field">
              <span className="field-label">
                {t('groupRuns.photos')} · {t('groupRuns.photosCount', { n: form.photos.length })}
              </span>
              {form.photos.length ? (
                <div className="gr-photo-grid">
                  {form.photos.map((src, i) => (
                    <div key={i} className="gr-photo-thumb">
                      <img src={src} alt="" />
                      <button
                        type="button"
                        className="gr-photo-remove"
                        onClick={() => removePhoto(i)}
                        aria-label={t('groupRuns.removePhoto')}
                      >
                        <Icon name="x" size={12} strokeWidth={2.4} />
                      </button>
                    </div>
                  ))}
                </div>
              ) : null}
              {form.photos.length < 5 ? (
                <label className={`gr-photo-add ${photoBusy ? 'is-busy' : ''}`}>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="gr-photo-input"
                    onChange={onPickPhotos}
                    disabled={photoBusy}
                  />
                  <Icon name="camera" size={16} /> {photoBusy ? t('groupRuns.compressing') : t('groupRuns.addPhotos')}
                </label>
              ) : null}
              <span className="gr-hint muted small">{t('groupRuns.photoHint')}</span>
            </div>

            <div className="field">
              <span className="field-label">{t('groupRuns.attendees')}</span>
              {formAutoIds.length ? (
                <div className="gr-going-hint">
                  <span className="gr-going-pill">
                    <Icon name="check" size={12} strokeWidth={2.4} /> {t('groupRuns.goingAuto', { n: formAutoIds.length })}
                  </span>
                  {formAutoIds.some((id) => !form.attendeeIds.includes(id)) ? (
                    <button type="button" className="gr-link-btn" onClick={addAllGoing}>
                      {t('groupRuns.goingAddAll')}
                    </button>
                  ) : null}
                </div>
              ) : null}
              <div className="gr-member-chips">
                {members.map((m) => {
                  const on = form.attendeeIds.includes(m.id);
                  const going = formAutoSet.has(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      className={`gr-member-chip ${on ? 'is-on' : ''} ${going ? 'is-going' : ''}`}
                      onClick={() => toggleAttendee(m.id)}
                      aria-pressed={on}
                    >
                      {on ? <Icon name="check" size={12} strokeWidth={2.4} /> : null}
                      <span>{m.name}</span>
                      {going ? <em className="gr-going-tag">Going</em> : null}
                    </button>
                  );
                })}
              </div>
              <span className="gr-hint muted small">{t('groupRuns.pickMembers')}</span>

              <div className="input-with-btn gr-guest-row">
                <input
                  className="input"
                  value={form.guestInput}
                  onChange={(e) => setForm((p) => (p ? { ...p, guestInput: e.target.value } : p))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addGuest();
                    }
                  }}
                  placeholder={t('groupRuns.guestPh')}
                  maxLength={40}
                />
                <button
                  type="button"
                  className="btn btn-mini btn-ghost"
                  onClick={addGuest}
                  disabled={!form.guestInput.trim()}
                >
                  <Icon name="plus" size={13} /> {t('groupRuns.addName')}
                </button>
              </div>
              {form.guestNames.length ? (
                <div className="gr-guest-chips">
                  {form.guestNames.map((g, i) => (
                    <span key={`${g}-${i}`} className="gr-guest-chip">
                      {g}
                      <button type="button" onClick={() => removeGuest(i)} aria-label={t('common.delete')}>
                        <Icon name="x" size={11} strokeWidth={2.4} />
                      </button>
                    </span>
                  ))}
                </div>
              ) : null}
            </div>

            {formError ? (
              <div className="form-error" role="alert">
                {formError}
              </div>
            ) : null}
          </>
        ) : null}
      </Modal>

      {/* ================= Delete confirmation ================= */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={t('groupRuns.deleteTitle')}
        description={t('groupRuns.deleteDesc')}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        onConfirm={confirmDelete}
        onClose={() => {
          if (!deleteBusy) setDeleteTarget(null);
        }}
        busy={deleteBusy}
      />

      {/* ================= Group finish card ================= */}
      <GroupFinishCard
        open={Boolean(finishRun)}
        run={finishRun}
        members={members}
        t={t}
        lang={lang}
        onClose={() => setFinishRun(null)}
        showToast={showToast}
      />

      {/* ================= Full-screen photo lightbox ================= */}
      {lightbox ? (
        <div
          className="gr-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={t('groupRuns.viewPhoto')}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setLightbox(null);
          }}
        >
          <button
            type="button"
            className="gr-lightbox-close"
            onClick={() => setLightbox(null)}
            aria-label={t('groupRuns.closePhoto')}
          >
            <Icon name="x" size={22} strokeWidth={2.2} />
          </button>
          {lightbox.photos.length > 1 ? (
            <>
              <button
                type="button"
                className="gr-lightbox-nav gr-lightbox-prev"
                onClick={() => stepLightbox(-1)}
                aria-label={t('groupRuns.prevPhoto')}
              >
                <Icon name="chevronLeft" size={24} strokeWidth={2.2} />
              </button>
              <button
                type="button"
                className="gr-lightbox-nav gr-lightbox-next"
                onClick={() => stepLightbox(1)}
                aria-label={t('groupRuns.nextPhoto')}
              >
                <Icon name="chevronRight" size={24} strokeWidth={2.2} />
              </button>
            </>
          ) : null}
          <img
            className="gr-lightbox-img"
            src={lightbox.photos[lightbox.index]}
            alt=""
            onTouchStart={lightStart}
            onTouchEnd={lightEnd}
          />
          {lightbox.photos.length > 1 ? (
            <div className="gr-lightbox-count">
              {lightbox.index + 1} / {lightbox.photos.length}
            </div>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
