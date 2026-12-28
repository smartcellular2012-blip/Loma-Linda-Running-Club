// Weekly club sessions (Regular Run, LSD) generated in America/Los_Angeles.
// Pure helpers — no React or DOM — so they can be unit-tested in Node.

export const CLUB_TZ = 'America/Los_Angeles';

const DOW_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DOW_KO = ['일', '월', '화', '수', '목', '금', '토'];
const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Regular Run: every Tue (2) & Thu (4) at 8:00 PM PT. Today counts until 21:00 PT.
// LSD Long Distance Run: every Sun (0) at 8:00 AM PT. Today counts until 10:00 PT.
export const WEEKLY_SESSIONS = [
  { id: 'regular', days: [2, 4], hour: 20, minute: 0, includeTodayBeforeHour: 21 },
  { id: 'lsd', days: [0], hour: 8, minute: 0, includeTodayBeforeHour: 10 },
];

const PARTS_FMT = new Intl.DateTimeFormat('en-US', {
  timeZone: CLUB_TZ,
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  weekday: 'short',
  hourCycle: 'h23',
});

const pad2 = (n) => String(n).padStart(2, '0');

// Pacific wall-clock parts for a given instant.
export function pacificNow(now = new Date()) {
  const d = now instanceof Date ? now : new Date(now);
  const out = {};
  for (const p of PARTS_FMT.formatToParts(d)) out[p.type] = p.value;
  const hour = Number(out.hour) % 24;
  return {
    year: Number(out.year),
    month: Number(out.month),
    day: Number(out.day),
    hour,
    minute: Number(out.minute),
    weekday: DOW_EN.indexOf(out.weekday),
  };
}

function addDaysYmd(ymd, offset) {
  const dt = new Date(Date.UTC(ymd.year, ymd.month - 1, ymd.day + offset));
  return {
    year: dt.getUTCFullYear(),
    month: dt.getUTCMonth() + 1,
    day: dt.getUTCDate(),
    weekday: dt.getUTCDay(),
  };
}

function ymdStr(ymd) {
  return `${ymd.year}-${pad2(ymd.month)}-${pad2(ymd.day)}`;
}

// Next `count` upcoming occurrences of a weekly session, in Pacific time.
export function upcomingSessions(sessionId, now = new Date(), count = 2) {
  const def = WEEKLY_SESSIONS.find((s) => s.id === sessionId);
  if (!def) return [];
  const p = pacificNow(now);
  const nowMinutes = p.hour * 60 + p.minute;
  const cutoffMinutes = def.includeTodayBeforeHour * 60;
  const out = [];
  for (let off = 0; off < 21 && out.length < count; off += 1) {
    const day = addDaysYmd(p, off);
    if (!def.days.includes(day.weekday)) continue;
    if (off === 0 && nowMinutes >= cutoffMinutes) continue;
    const ds = ymdStr(day);
    out.push({
      id: def.id,
      sessionKey: `${def.id}:${ds}`,
      dateStr: ds,
      year: day.year,
      month: day.month,
      day: day.day,
      weekday: day.weekday,
      hour: def.hour,
      minute: def.minute,
    });
  }
  return out;
}

// "Tue, Dec 29 · 8:00 PM" / "12월 29일 (화) · 오후 8:00"
export function formatSessionLabel(session, lang = 'en') {
  if (!session) return '';
  const { year, month, day, weekday, hour, minute } = session;
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  if (lang === 'ko') {
    const ampm = hour < 12 ? '오전' : '오후';
    return `${month}월 ${day}일 (${DOW_KO[weekday]}) · ${ampm} ${h12}:${pad2(minute)}`;
  }
  const ampm = hour < 12 ? 'AM' : 'PM';
  return `${DOW_EN[weekday]}, ${MONTHS_EN[month - 1]} ${day} · ${h12}:${pad2(minute)} ${ampm}`;
}
