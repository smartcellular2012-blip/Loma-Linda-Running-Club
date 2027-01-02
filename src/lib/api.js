// Dual-mode data layer.
//  • Supabase mode  → when VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY are set
//    (both legacy `anon` JWT keys and modern `sb_publishable_...` keys work).
//  • Demo mode      → localStorage, pre-seeded with the 4 members + Dec 27 runs.
import { createClient } from '@supabase/supabase-js';
import { compressImage, blobToDataUrl } from './image';

const RAW_URL = String(import.meta.env.VITE_SUPABASE_URL || '').trim();
const RAW_KEY = String(import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

export const SUPABASE_URL = RAW_URL;
export const isSupabaseConfigured = Boolean(RAW_URL && RAW_KEY && /^https?:\/\//i.test(RAW_URL));
export const MODE = isSupabaseConfigured ? 'supabase' : 'demo';

// Direct link to the SQL Editor of whatever Supabase project is configured.
export function sqlEditorUrl() {
  const m = RAW_URL.match(/^https?:\/\/([a-z0-9-]+)\.supabase\.co/i);
  return m ? `https://supabase.com/dashboard/project/${m[1]}/sql/new` : 'https://supabase.com/dashboard';
}

let sbClient = null;
function sb() {
  if (!isSupabaseConfigured) return null;
  if (!sbClient) {
    sbClient = createClient(RAW_URL, RAW_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
  }
  return sbClient;
}

const MEMBER_COLS = 'id,name,role,gender,variant,hair,top_color,pants_color,bg_color,is_live,live_since,is_group_run_admin,created_at';
// Every group_runs column except the heavy `photos` blob array.
const GROUP_RUN_COLS =
  'id,run_date,run_type,title,distance_mi,duration_sec,location,notes,attendee_ids,guest_names,created_by,created_at,updated_at,reactions,comments';
const DEMO_KEY = 'llrc_demo_db_v1';

function uid() {
  try {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  } catch (e) {
    /* ignore */
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function fail(code, message) {
  const err = new Error(message || code);
  err.code = code;
  return err;
}

export function isMissingSchemaError(err) {
  const code = String(err?.code || '');
  const msg = String(err?.message || '');
  return (
    code === 'PGRST205' ||
    code === 'PGRST204' ||
    code === '42P01' ||
    /could not find the table|does not exist|schema cache/i.test(msg)
  );
}

function mapRpcError(err) {
  const msg = String(err?.message || err || 'unknown');
  if (/name_taken/i.test(msg)) return fail('name_taken');
  if (/password_too_short/i.test(msg)) return fail('password_too_short');
  if (/name_required/i.test(msg)) return fail('name_required');
  const e = new Error(msg);
  if (err?.code) e.code = err.code;
  return e;
}

// Normalizes a Group Run row before it is written (demo or Supabase).
function sanitizeGroupRun(run) {
  const src = run || {};
  const num = (v) => {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };
  return {
    run_date: String(src.run_date || ''),
    run_type: String(src.run_type || 'Regular Run'),
    title: src.title ? String(src.title).trim() : null,
    distance_mi: num(src.distance_mi),
    duration_sec: num(src.duration_sec) != null ? Math.round(num(src.duration_sec)) : null,
    location: src.location ? String(src.location).trim() : null,
    notes: src.notes ? String(src.notes).trim() : null,
    photos: Array.isArray(src.photos) ? src.photos.filter(Boolean).slice(0, 5).map(String) : [],
    attendee_ids: Array.isArray(src.attendee_ids) ? src.attendee_ids.filter(Boolean).map(String) : [],
    guest_names: Array.isArray(src.guest_names)
      ? src.guest_names.map((s) => String(s || '').trim()).filter(Boolean)
      : [],
  };
}

// Group Run reactions: { "👏": [member_id, ...] } (empty arrays are dropped).
export function normalizeGroupRunReactions(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  for (const [emoji, ids] of Object.entries(raw)) {
    if (!emoji || !Array.isArray(ids)) continue;
    const list = [];
    for (const id of ids) {
      const sid = String(id || '');
      if (sid && !list.includes(sid)) list.push(sid);
    }
    if (list.length) out[emoji] = list;
  }
  return out;
}

// Group Run comments: [{ id, member_id, author_name, text, created_at }]
export function normalizeGroupRunComments(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((c) => c && typeof c === 'object' && c.id !== undefined && c.id !== null)
    .map((c) => ({
      id: String(c.id),
      member_id: c.member_id ? String(c.member_id) : '',
      author_name: c.author_name ? String(c.author_name) : '',
      text: String(c.text || ''),
      created_at: c.created_at ? String(c.created_at) : '',
    }));
}

// Applies one reaction toggle to a reactions map and returns a fresh map.
export function applyReactionToggle(raw, memberId, emoji, active) {
  const reactions = normalizeGroupRunReactions(raw);
  const list = Array.isArray(reactions[emoji]) ? [...reactions[emoji]] : [];
  let next;
  if (active) next = list.filter((id) => id !== memberId);
  else next = list.includes(memberId) ? list : [...list, memberId];
  if (next.length) reactions[emoji] = next;
  else delete reactions[emoji];
  return reactions;
}

function newCommentRow(comment) {
  return {
    id: uid(),
    member_id: comment && comment.member_id ? String(comment.member_id) : '',
    author_name: comment && comment.author_name ? String(comment.author_name) : '',
    text: String((comment && comment.text) || '').trim().slice(0, 300),
    created_at: new Date().toISOString(),
  };
}

// ============================================================
// DEMO MODE (localStorage)
// ============================================================
function demoSeedData() {
  return {
    members: [
      {
        id: 'm-tom', name: 'Tom Hong', password: '1234', role: 'coach',
        gender: 'male', variant: 1, hair: 'side-pompadour',
        top_color: '#1c1c1e', pants_color: '#1c1c1e', bg_color: '#e5e7eb',
        is_live: false, live_since: null, is_group_run_admin: false, created_at: '2026-12-01T16:00:00.000Z',
      },
      {
        id: 'm-gina', name: 'Gina Kim', password: '1234', role: 'member',
        gender: 'female', variant: 3, hair: 'low-ponytail',
        top_color: '#ff9d85', pants_color: '#1c1c1e', bg_color: '#fde2e4',
        is_live: false, live_since: null, is_group_run_admin: false, created_at: '2026-12-01T16:05:00.000Z',
      },
      {
        id: 'm-ahram', name: 'Ahram Cho', password: '1234', role: 'member',
        gender: 'male', variant: 1, hair: 'side-pompadour',
        top_color: '#1e3a5f', pants_color: '#1c1c1e', bg_color: '#d6ecff',
        is_live: false, live_since: null, is_group_run_admin: false, created_at: '2026-12-01T16:10:00.000Z',
      },
      {
        id: 'm-deborah', name: 'Deborah Kim', password: '1234', role: 'member',
        gender: 'female', variant: 3, hair: 'low-ponytail',
        top_color: '#9dc9a1', pants_color: '#1c1c1e', bg_color: '#e4d6ff',
        is_live: false, live_since: null, is_group_run_admin: false, created_at: '2026-12-01T16:15:00.000Z',
      },
    ],
    runs: [
      {
        id: 'r-tom-1', member_id: 'm-tom', distance_mi: 8.0, duration_sec: 6987,
        run_date: '2026-12-27', note: 'Refreshed', tags: [],
        elevation_ft: 226, calories: 892, heart_rate: 133, photo_url: null,
        created_at: '2026-12-27T22:10:00.000Z',
      },
      {
        id: 'r-gina-1', member_id: 'm-gina', distance_mi: 8.0, duration_sec: 7071,
        run_date: '2026-12-27', note: 'That was tough', tags: [],
        elevation_ft: null, calories: null, heart_rate: null, photo_url: null,
        created_at: '2026-12-27T22:25:00.000Z',
      },
    ],
    announcements: [],
    reactions: [],
    comments: [],
    ads: [
      {
        id: 'ad-sample-1',
        title: 'Sample sponsor banner',
        description: 'Turn this on from My Stat → Admin panel → Ads & Banners, or edit it for a real sponsor.',
        cta_label: 'Learn more',
        link_url: '',
        image_url: '',
        placement: 'home_top',
        is_active: false,
        created_by: 'm-tom',
        created_at: '2026-12-27T20:00:00.000Z',
        updated_at: '2026-12-27T20:00:00.000Z',
      },
    ],
    program_notes: [],
    session_rsvps: [],
    session_status: [],
    group_runs: [],
  };
}

let demoCache = null;

function demoDb() {
  if (demoCache) return demoCache;
  try {
    const raw = localStorage.getItem(DEMO_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.members) && Array.isArray(parsed.runs)) {
        demoCache = { ...demoSeedData(), ...parsed };
        if (!Array.isArray(demoCache.ads)) demoCache.ads = [];
        if (!Array.isArray(demoCache.comments)) demoCache.comments = [];
        if (!Array.isArray(demoCache.reactions)) demoCache.reactions = [];
        if (!Array.isArray(demoCache.announcements)) demoCache.announcements = [];
        if (!Array.isArray(demoCache.program_notes)) demoCache.program_notes = [];
        if (!Array.isArray(demoCache.session_rsvps)) demoCache.session_rsvps = [];
        if (!Array.isArray(demoCache.session_status)) demoCache.session_status = [];
        if (!Array.isArray(demoCache.group_runs)) demoCache.group_runs = [];
        return demoCache;
      }
    }
  } catch (e) {
    /* corrupted or unavailable storage → reseed */
  }
  demoCache = demoSeedData();
  demoSave();
  return demoCache;
}

function demoSave() {
  try {
    localStorage.setItem(DEMO_KEY, JSON.stringify(demoCache));
  } catch (e) {
    /* storage full / private mode — keep in-memory copy */
  }
}

function publicMember(m) {
  if (!m) return null;
  const { password, password_hash, ...rest } = m;
  return rest;
}

function demoSortRuns(runs) {
  return [...runs].sort((a, b) => {
    if (a.run_date !== b.run_date) return a.run_date < b.run_date ? 1 : -1;
    return String(b.created_at).localeCompare(String(a.created_at));
  });
}

const demoApi = {
  async fetchAll() {
    const db = demoDb();
    return {
      members: db.members.map(publicMember),
      runs: demoSortRuns(db.runs),
      announcements: [...db.announcements].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))),
      reactions: db.reactions.map((r) => ({ run_id: r.run_id, member_id: r.member_id, emoji: r.emoji })),
      comments: [...db.comments].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at))),
      ads: [...db.ads].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))),
    };
  },

  async joinMember({ name, password, avatar }) {
    const db = demoDb();
    const clean = String(name || '').trim();
    if (!clean) throw fail('name_required');
    if (String(password || '').length < 4) throw fail('password_too_short');
    if (db.members.some((m) => m.name.toLowerCase() === clean.toLowerCase())) throw fail('name_taken');
    const member = {
      id: uid(),
      name: clean,
      password: String(password),
      role: 'member',
      gender: avatar?.gender === 'male' ? 'male' : 'female',
      variant: Math.min(3, Math.max(1, Number(avatar?.variant) || 1)),
      hair: avatar?.hair || 'long-wavy',
      top_color: avatar?.top_color || '#e53935',
      pants_color: avatar?.pants_color || '#1c1c1e',
      bg_color: avatar?.bg_color || '#ffffff',
      is_live: false,
      live_since: null,
      is_group_run_admin: false,
      created_at: new Date().toISOString(),
    };
    db.members.push(member);
    demoSave();
    return publicMember(member);
  },

  async loginMember({ name, password }) {
    const db = demoDb();
    const clean = String(name || '').trim().toLowerCase();
    const m = db.members.find((x) => x.name.toLowerCase() === clean);
    if (!m || m.password !== String(password || '')) throw fail('invalid_credentials');
    return publicMember(m);
  },

  async updateMember(id, patch) {
    const db = demoDb();
    const m = db.members.find((x) => x.id === id);
    if (!m) throw fail('not_found');
    const allowed = ['gender', 'variant', 'hair', 'top_color', 'pants_color', 'bg_color', 'is_live', 'live_since', 'name'];
    for (const k of allowed) if (k in patch) m[k] = patch[k];
    demoSave();
    return publicMember(m);
  },

  async setMemberRole(actorId, memberId, role) {
    const db = demoDb();
    const actor = db.members.find((x) => x.id === actorId);
    if (!actor || actor.role !== 'coach') return false;
    if (actorId === memberId) return false;
    const m = db.members.find((x) => x.id === memberId);
    if (!m) return false;
    m.role = role === 'coach' ? 'coach' : 'member';
    demoSave();
    return true;
  },

  async addRun(run) {
    const db = demoDb();
    const row = { id: uid(), created_at: new Date().toISOString(), tags: [], note: '', ...run };
    db.runs.push(row);
    demoSave();
    return row;
  },

  async deleteRun(id) {
    const db = demoDb();
    db.runs = db.runs.filter((r) => r.id !== id);
    db.reactions = db.reactions.filter((r) => r.run_id !== id);
    db.comments = db.comments.filter((c) => c.run_id !== id);
    demoSave();
    return true;
  },

  async addAnnouncement({ author_id, text, pinned }) {
    const db = demoDb();
    const row = {
      id: uid(),
      author_id,
      text: String(text || '').trim(),
      pinned: Boolean(pinned),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    db.announcements.push(row);
    demoSave();
    return row;
  },

  async updateAnnouncement(id, patch) {
    const db = demoDb();
    const a = db.announcements.find((x) => x.id === id);
    if (!a) throw fail('not_found');
    if ('text' in patch) a.text = String(patch.text || '').trim();
    if ('pinned' in patch) a.pinned = Boolean(patch.pinned);
    a.updated_at = new Date().toISOString();
    demoSave();
    return a;
  },

  async deleteAnnouncement(id) {
    const db = demoDb();
    db.announcements = db.announcements.filter((a) => a.id !== id);
    demoSave();
    return true;
  },

  async toggleReaction(runId, memberId, emoji, active) {
    const db = demoDb();
    const idx = db.reactions.findIndex(
      (r) => r.run_id === runId && r.member_id === memberId && r.emoji === emoji
    );
    if (active) {
      db.reactions = db.reactions.filter(
        (r) => !(r.run_id === runId && r.member_id === memberId && r.emoji === emoji)
      );
    } else if (idx < 0) {
      db.reactions.push({ run_id: runId, member_id: memberId, emoji, created_at: new Date().toISOString() });
    }
    demoSave();
    return true;
  },

  async addComment({ run_id, member_id, text }) {
    const db = demoDb();
    const row = { id: uid(), run_id, member_id, text: String(text || '').trim(), created_at: new Date().toISOString() };
    db.comments.push(row);
    demoSave();
    return row;
  },

  async addAd(ad) {
    const db = demoDb();
    const now = new Date().toISOString();
    const row = {
      id: uid(),
      title: ad.title || '',
      description: ad.description || '',
      cta_label: ad.cta_label || '',
      link_url: ad.link_url || '',
      image_url: ad.image_url || '',
      placement: ad.placement || 'home_top',
      is_active: ad.is_active !== false,
      created_by: ad.created_by || null,
      created_at: now,
      updated_at: now,
    };
    db.ads.push(row);
    demoSave();
    return row;
  },

  async updateAd(id, patch) {
    const db = demoDb();
    const a = db.ads.find((x) => x.id === id);
    if (!a) throw fail('not_found');
    const allowed = ['title', 'description', 'cta_label', 'link_url', 'image_url', 'placement', 'is_active'];
    for (const k of allowed) if (k in patch) a[k] = patch[k];
    a.updated_at = new Date().toISOString();
    demoSave();
    return a;
  },

  async deleteAd(id) {
    const db = demoDb();
    db.ads = db.ads.filter((a) => a.id !== id);
    demoSave();
    return true;
  },

  // Race-prep notes for the Program tab (keyed by milestone id)
  async getProgramNotes() {
    const db = demoDb();
    return [...(db.program_notes || [])];
  },

  async saveProgramNote(id, content, updatedBy) {
    const db = demoDb();
    if (!Array.isArray(db.program_notes)) db.program_notes = [];
    const row = {
      id: String(id),
      content: String(content || ''),
      updated_by: String(updatedBy || ''),
      updated_at: new Date().toISOString(),
    };
    const idx = db.program_notes.findIndex((n) => n.id === row.id);
    if (idx >= 0) db.program_notes[idx] = row;
    else db.program_notes.push(row);
    demoSave();
    return row;
  },

  // Weekly attendance RSVP (Program tab → Regular Run / LSD, session_key = 'regular:YYYY-MM-DD')
  async getSessionRsvps() {
    const db = demoDb();
    return [...(db.session_rsvps || [])];
  },

  async setRsvp(sessionKey, memberId, going) {
    const db = demoDb();
    if (!Array.isArray(db.session_rsvps)) db.session_rsvps = [];
    if (going) {
      const exists = db.session_rsvps.some((r) => r.session_key === sessionKey && r.member_id === memberId);
      if (!exists) {
        db.session_rsvps.push({ session_key: sessionKey, member_id: memberId, created_at: new Date().toISOString() });
      }
    } else {
      db.session_rsvps = db.session_rsvps.filter((r) => !(r.session_key === sessionKey && r.member_id === memberId));
    }
    demoSave();
    return true;
  },

  async getSessionStatus() {
    const db = demoDb();
    return [...(db.session_status || [])];
  },

  async setSessionStatus(sessionKey, { is_canceled, reason, updated_by }) {
    const db = demoDb();
    if (!Array.isArray(db.session_status)) db.session_status = [];
    const row = {
      session_key: String(sessionKey),
      is_canceled: Boolean(is_canceled),
      reason: String(reason || '').trim(),
      updated_by: String(updated_by || ''),
      updated_at: new Date().toISOString(),
    };
    const idx = db.session_status.findIndex((r) => r.session_key === row.session_key);
    if (idx >= 0) db.session_status[idx] = row;
    else db.session_status.push(row);
    demoSave();
    return row;
  },

  async clearSessionStatus(sessionKey) {
    const db = demoDb();
    if (!Array.isArray(db.session_status)) db.session_status = [];
    db.session_status = db.session_status.filter((r) => r.session_key !== sessionKey);
    demoSave();
    return true;
  },

  // Group Runs (Team Ranking → 그룹런 tab)
  // Summary rows only — photos are fetched lazily per run via getGroupRunPhotos().
  async getGroupRuns() {
    const db = demoDb();
    return [...(db.group_runs || [])]
      .sort((a, b) => {
        if (a.run_date !== b.run_date) return a.run_date < b.run_date ? 1 : -1;
        return String(b.created_at || '').localeCompare(String(a.created_at || ''));
      })
      .map(({ photos, ...rest }) => rest);
  },

  async getGroupRunPhotos(ids) {
    const db = demoDb();
    const wanted = new Set((ids || []).filter(Boolean).map(String));
    const map = {};
    for (const row of db.group_runs || []) {
      if (wanted.has(String(row.id))) map[row.id] = Array.isArray(row.photos) ? row.photos.filter(Boolean) : [];
    }
    return map;
  },

  async addGroupRun(run) {
    const db = demoDb();
    if (!Array.isArray(db.group_runs)) db.group_runs = [];
    const now = new Date().toISOString();
    const row = {
      id: uid(),
      created_at: now,
      updated_at: now,
      created_by: run.created_by || '',
      ...sanitizeGroupRun(run),
      reactions: {},
      comments: [],
    };
    db.group_runs.push(row);
    demoSave();
    return row;
  },

  async updateGroupRun(id, patch) {
    const db = demoDb();
    const row = (db.group_runs || []).find((r) => r.id === id);
    if (!row) throw fail('not_found');
    Object.assign(row, sanitizeGroupRun({ ...row, ...patch }), { updated_at: new Date().toISOString() });
    demoSave();
    return row;
  },

  async deleteGroupRun(id) {
    const db = demoDb();
    db.group_runs = (db.group_runs || []).filter((r) => r.id !== id);
    demoSave();
    return true;
  },

  // Group Run reactions & comments (stored on the group_runs row).
  async toggleGroupRunReaction(runId, memberId, emoji, active) {
    const db = demoDb();
    const row = (db.group_runs || []).find((r) => r.id === runId);
    if (!row) throw fail('not_found');
    row.reactions = applyReactionToggle(row.reactions, memberId, emoji, active);
    demoSave();
    return row.reactions;
  },

  async addGroupRunComment(runId, comment) {
    const db = demoDb();
    const row = (db.group_runs || []).find((r) => r.id === runId);
    if (!row) throw fail('not_found');
    const entry = newCommentRow(comment);
    if (!entry.text) throw fail('empty_comment');
    const list = normalizeGroupRunComments(row.comments);
    list.push(entry);
    row.comments = list;
    demoSave();
    return list;
  },

  async deleteGroupRunComment(runId, commentId) {
    const db = demoDb();
    const row = (db.group_runs || []).find((r) => r.id === runId);
    if (!row) throw fail('not_found');
    const list = normalizeGroupRunComments(row.comments).filter((c) => c.id !== commentId);
    row.comments = list;
    demoSave();
    return list;
  },

  // Coach-only delegation: let a member manage Group Runs too.
  async setGroupRunAdmin(actorId, memberId, flag) {
    const db = demoDb();
    const actor = db.members.find((x) => x.id === actorId);
    if (!actor || actor.role !== 'coach') return false;
    const m = db.members.find((x) => x.id === memberId);
    if (!m) return false;
    m.is_group_run_admin = Boolean(flag);
    demoSave();
    return publicMember(m);
  },

  async changePassword(memberId, current, next) {
    const db = demoDb();
    if (String(next || '').length < 4) throw fail('password_too_short');
    const m = db.members.find((x) => x.id === memberId);
    if (!m) return false;
    if (m.password !== String(current || '')) return false;
    m.password = String(next);
    demoSave();
    return true;
  },

  async resetPassword(actorId, memberId, next) {
    const db = demoDb();
    if (String(next || '').length < 4) throw fail('password_too_short');
    const actor = db.members.find((x) => x.id === actorId);
    if (!actor || actor.role !== 'coach') return false;
    const m = db.members.find((x) => x.id === memberId);
    if (!m) return false;
    m.password = String(next);
    demoSave();
    return true;
  },

  async deleteMember(actorId, memberId) {
    const db = demoDb();
    if (actorId === memberId) return false;
    const actor = db.members.find((x) => x.id === actorId);
    if (!actor || actor.role !== 'coach') return false;
    const target = db.members.find((x) => x.id === memberId);
    if (!target || target.role === 'coach') return false;
    db.members = db.members.filter((x) => x.id !== memberId);
    const removedRunIds = new Set(db.runs.filter((r) => r.member_id === memberId).map((r) => r.id));
    db.runs = db.runs.filter((r) => r.member_id !== memberId);
    db.reactions = db.reactions.filter((r) => r.member_id !== memberId && !removedRunIds.has(r.run_id));
    db.comments = db.comments.filter((c) => c.member_id !== memberId && !removedRunIds.has(c.run_id));
    db.announcements = db.announcements.filter((a) => a.author_id !== memberId);
    demoSave();
    return true;
  },

  async uploadRunPhoto(file, memberId) {
    const blob = await compressImage(file, 900, 0.72);
    const dataUrl = await blobToDataUrl(blob);
    return { url: dataUrl, path: null, memberId };
  },
};

// ============================================================
// SUPABASE MODE
// ============================================================
async function sbFetchAll() {
  const client = sb();
  const [members, runs, announcements, reactions, comments, ads] = await Promise.all([
    client.from('members').select(MEMBER_COLS).order('created_at', { ascending: true }),
    client.from('runs').select('*').order('run_date', { ascending: false }).order('created_at', { ascending: false }),
    client.from('announcements').select('*').order('created_at', { ascending: false }),
    client.from('reactions').select('run_id,member_id,emoji'),
    client.from('comments').select('*').order('created_at', { ascending: true }),
    client.from('ads').select('*').order('created_at', { ascending: false }),
  ]);
  const results = [members, runs, announcements, reactions, comments, ads];
  const failed = results.find((r) => r && r.error);
  if (failed) {
    const e = new Error(failed.error.message || 'load_failed');
    e.code = failed.error.code || '';
    e.details = failed.error.details || '';
    e.hint = failed.error.hint || '';
    throw e;
  }
  return {
    members: members.data || [],
    runs: runs.data || [],
    announcements: announcements.data || [],
    reactions: reactions.data || [],
    comments: comments.data || [],
    ads: ads.data || [],
  };
}

const supabaseApi = {
  fetchAll: sbFetchAll,

  async joinMember({ name, password, avatar }) {
    const { data, error } = await sb().rpc('join_member', {
      p_name: name,
      p_password: password,
      p_profile: {
        gender: avatar?.gender,
        variant: avatar?.variant,
        hair: avatar?.hair,
        top_color: avatar?.top_color,
        pants_color: avatar?.pants_color,
        bg_color: avatar?.bg_color,
      },
    });
    if (error) throw mapRpcError(error);
    if (!data) throw fail('join_failed');
    return data;
  },

  async loginMember({ name, password }) {
    const { data, error } = await sb().rpc('login_member', { p_name: name, p_password: password });
    if (error) throw mapRpcError(error);
    if (!data) throw fail('invalid_credentials');
    return data;
  },

  async updateMember(id, patch) {
    const allowed = ['gender', 'variant', 'hair', 'top_color', 'pants_color', 'bg_color', 'is_live', 'live_since', 'name'];
    const clean = {};
    for (const k of allowed) if (k in patch) clean[k] = patch[k];
    const { data, error } = await sb().from('members').update(clean).eq('id', id).select(MEMBER_COLS).single();
    if (error) throw error;
    return data;
  },

  async setMemberRole(actorId, memberId, role) {
    const { data, error } = await sb().rpc('set_member_role', {
      p_actor_id: actorId,
      p_member_id: memberId,
      p_role: role === 'coach' ? 'coach' : 'member',
    });
    if (error) throw mapRpcError(error);
    return Boolean(data);
  },

  async addRun(run) {
    const { data, error } = await sb().from('runs').insert(run).select().single();
    if (error) throw error;
    return data;
  },

  async deleteRun(id) {
    const { error } = await sb().from('runs').delete().eq('id', id);
    if (error) throw error;
    return true;
  },

  async addAnnouncement({ author_id, text, pinned }) {
    const { data, error } = await sb()
      .from('announcements')
      .insert({ author_id, text: String(text || '').trim(), pinned: Boolean(pinned) })
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async updateAnnouncement(id, patch) {
    const clean = {};
    if ('text' in patch) clean.text = String(patch.text || '').trim();
    if ('pinned' in patch) clean.pinned = Boolean(patch.pinned);
    const { data, error } = await sb().from('announcements').update(clean).eq('id', id).select().single();
    if (error) throw error;
    return data;
  },

  async deleteAnnouncement(id) {
    const { error } = await sb().from('announcements').delete().eq('id', id);
    if (error) throw error;
    return true;
  },

  async toggleReaction(runId, memberId, emoji, active) {
    if (active) {
      const { error } = await sb()
        .from('reactions')
        .delete()
        .match({ run_id: runId, member_id: memberId, emoji });
      if (error) throw error;
    } else {
      const { error } = await sb().from('reactions').insert({ run_id: runId, member_id: memberId, emoji });
      if (error && error.code !== '23505') throw error; // ignore duplicates
    }
    return true;
  },

  async addComment({ run_id, member_id, text }) {
    const { data, error } = await sb()
      .from('comments')
      .insert({ run_id, member_id, text: String(text || '').trim() })
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async addAd(ad) {
    const { data, error } = await sb()
      .from('ads')
      .insert({
        title: ad.title || '',
        description: ad.description || '',
        cta_label: ad.cta_label || '',
        link_url: ad.link_url || '',
        image_url: ad.image_url || '',
        placement: ad.placement || 'home_top',
        is_active: ad.is_active !== false,
        created_by: ad.created_by || null,
      })
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async updateAd(id, patch) {
    const allowed = ['title', 'description', 'cta_label', 'link_url', 'image_url', 'placement', 'is_active'];
    const clean = {};
    for (const k of allowed) if (k in patch) clean[k] = patch[k];
    clean.updated_at = new Date().toISOString();
    const { data, error } = await sb().from('ads').update(clean).eq('id', id).select().single();
    if (error) throw error;
    return data;
  },

  async deleteAd(id) {
    const { error } = await sb().from('ads').delete().eq('id', id);
    if (error) throw error;
    return true;
  },

  // Race-prep notes for the Program tab (table: public.program_notes)
  async getProgramNotes() {
    const { data, error } = await sb().from('program_notes').select('id,content,updated_by,updated_at');
    if (error) throw error;
    return data || [];
  },

  async saveProgramNote(id, content, updatedBy) {
    const row = {
      id: String(id),
      content: String(content || ''),
      updated_by: String(updatedBy || ''),
      updated_at: new Date().toISOString(),
    };
    const { data, error } = await sb().from('program_notes').upsert(row, { onConflict: 'id' }).select().single();
    if (error) throw error;
    return data;
  },

  // Weekly attendance RSVP (tables: public.session_rsvps / public.session_status)
  async getSessionRsvps() {
    const { data, error } = await sb().from('session_rsvps').select('session_key,member_id,created_at');
    if (error) throw error;
    return data || [];
  },

  async setRsvp(sessionKey, memberId, going) {
    if (going) {
      // session_rsvps is granted select/insert/delete only — insert and ignore
      // the duplicate-key error (23505) if the member is already Going.
      const { error } = await sb()
        .from('session_rsvps')
        .insert({ session_key: sessionKey, member_id: memberId });
      if (error && error.code !== '23505') throw error;
    } else {
      const { error } = await sb()
        .from('session_rsvps')
        .delete()
        .match({ session_key: sessionKey, member_id: memberId });
      if (error) throw error;
    }
    return true;
  },

  async getSessionStatus() {
    const { data, error } = await sb()
      .from('session_status')
      .select('session_key,is_canceled,reason,updated_by,updated_at');
    if (error) throw error;
    return data || [];
  },

  async setSessionStatus(sessionKey, { is_canceled, reason, updated_by }) {
    const row = {
      session_key: String(sessionKey),
      is_canceled: Boolean(is_canceled),
      reason: String(reason || '').trim(),
      updated_by: String(updated_by || ''),
      updated_at: new Date().toISOString(),
    };
    const { data, error } = await sb()
      .from('session_status')
      .upsert(row, { onConflict: 'session_key' })
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  async clearSessionStatus(sessionKey) {
    const { error } = await sb().from('session_status').delete().eq('session_key', sessionKey);
    if (error) throw error;
    return true;
  },

  // Group Runs (table: public.group_runs)
  // Calendar/summary columns only. The `photos` column holds base64 JPEG data URLs
  // (~17 MB across the table), so it is never requested with the list — photos are
  // loaded lazily for the selected day (or a single run before editing).
  async getGroupRuns() {
    const { data, error } = await sb()
      .from('group_runs')
      .select(GROUP_RUN_COLS)
      .order('run_date', { ascending: false })
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data || [];
  },

  async getGroupRunPhotos(ids) {
    const list = Array.from(new Set((ids || []).filter(Boolean).map(String)));
    if (!list.length) return {};
    const { data, error } = await sb().from('group_runs').select('id,photos').in('id', list);
    if (error) throw error;
    const map = {};
    for (const row of data || []) {
      map[row.id] = Array.isArray(row.photos) ? row.photos.filter(Boolean) : [];
    }
    return map;
  },

  async addGroupRun(run) {
    const row = {
      ...sanitizeGroupRun(run),
      created_by: run.created_by || '',
      updated_at: new Date().toISOString(),
    };
    const { data, error } = await sb().from('group_runs').insert(row).select().single();
    if (error) throw error;
    return data;
  },

  async updateGroupRun(id, patch) {
    const row = sanitizeGroupRun(patch);
    row.updated_at = new Date().toISOString();
    const { data, error } = await sb().from('group_runs').update(row).eq('id', id).select().single();
    if (error) throw error;
    return data;
  },

  async deleteGroupRun(id) {
    const { error } = await sb().from('group_runs').delete().eq('id', id);
    if (error) throw error;
    return true;
  },

  // Group Run reactions & comments (jsonb columns on public.group_runs).
  async toggleGroupRunReaction(runId, memberId, emoji, active) {
    const { data, error } = await sb().from('group_runs').select('reactions').eq('id', runId).single();
    if (error) throw error;
    const reactions = applyReactionToggle(data && data.reactions, memberId, emoji, active);
    const { data: updated, error: uerr } = await sb()
      .from('group_runs')
      .update({ reactions })
      .eq('id', runId)
      .select('reactions')
      .single();
    if (uerr) throw uerr;
    return normalizeGroupRunReactions(updated && updated.reactions);
  },

  async addGroupRunComment(runId, comment) {
    const entry = newCommentRow(comment);
    if (!entry.text) throw fail('empty_comment');
    const { data, error } = await sb().from('group_runs').select('comments').eq('id', runId).single();
    if (error) throw error;
    const list = normalizeGroupRunComments(data && data.comments);
    list.push(entry);
    const { data: updated, error: uerr } = await sb()
      .from('group_runs')
      .update({ comments: list })
      .eq('id', runId)
      .select('comments')
      .single();
    if (uerr) throw uerr;
    return normalizeGroupRunComments(updated && updated.comments);
  },

  async deleteGroupRunComment(runId, commentId) {
    const { data, error } = await sb().from('group_runs').select('comments').eq('id', runId).single();
    if (error) throw error;
    const list = normalizeGroupRunComments(data && data.comments).filter((c) => c.id !== commentId);
    const { data: updated, error: uerr } = await sb()
      .from('group_runs')
      .update({ comments: list })
      .eq('id', runId)
      .select('comments')
      .single();
    if (uerr) throw uerr;
    return normalizeGroupRunComments(updated && updated.comments);
  },

  // Coach-only delegation: allow a member to manage Group Runs too.
  async setGroupRunAdmin(actorId, memberId, flag) {
    const { data, error } = await sb()
      .from('members')
      .update({ is_group_run_admin: Boolean(flag) })
      .eq('id', memberId)
      .select(MEMBER_COLS)
      .single();
    if (error) throw error;
    return data;
  },

  async changePassword(memberId, current, next) {
    const { data, error } = await sb().rpc('change_password', {
      p_member_id: memberId,
      p_current: current,
      p_new: next,
    });
    if (error) throw mapRpcError(error);
    return Boolean(data);
  },

  async resetPassword(actorId, memberId, next) {
    const { data, error } = await sb().rpc('reset_password', {
      p_actor_id: actorId,
      p_member_id: memberId,
      p_new: next,
    });
    if (error) throw mapRpcError(error);
    return Boolean(data);
  },

  async deleteMember(actorId, memberId) {
    const { data, error } = await sb().rpc('delete_member', {
      p_actor_id: actorId,
      p_member_id: memberId,
    });
    if (error) throw mapRpcError(error);
    return Boolean(data);
  },

  async uploadRunPhoto(file, memberId) {
    const blob = await compressImage(file, 1280, 0.8);
    const path = `${memberId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
    const { error } = await sb().storage.from('run-photos').upload(path, blob, {
      contentType: 'image/jpeg',
      upsert: false,
    });
    if (error) throw error;
    const { data } = sb().storage.from('run-photos').getPublicUrl(path);
    return { url: data.publicUrl, path, memberId };
  },
};

export const api = isSupabaseConfigured ? supabaseApi : demoApi;
