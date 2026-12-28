// Pure helpers: dates, formatting, levels, ranking periods and the 24 challenges.

export const pad2 = (n) => String(n).padStart(2, '0');

export function toDateStr(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function parseDateStr(s) {
  const [y, m, d] = String(s || '').slice(0, 10).split('-').map(Number);
  return new Date(y || 1970, (m || 1) - 1, d || 1);
}

export function startOfDay(d = new Date()) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function addDays(d, n) {
  const x = startOfDay(d);
  x.setDate(x.getDate() + n);
  return x;
}

// Weeks run Sunday → Saturday.
export function weekStart(d = new Date()) {
  const x = startOfDay(d);
  x.setDate(x.getDate() - x.getDay());
  return x;
}

const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DOW_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DOW_KO = ['일', '월', '화', '수', '목', '금', '토'];

// Club timezone (Loma Linda, CA). ISO timestamps (created_at, live_since, …)
// are shown as Pacific wall-clock dates so a 6:32 PM PT signup saved as
// 2026-12-28T02:32Z reads "Dec 27, 2026" — not the next UTC day.
export const CLUB_TIMEZONE = 'America/Los_Angeles';

const CLUB_PARTS_FMT = new Intl.DateTimeFormat('en-US', {
  timeZone: CLUB_TIMEZONE,
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  weekday: 'short',
  hourCycle: 'h23',
});

function clubParts(value) {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  const out = {};
  for (const p of CLUB_PARTS_FMT.formatToParts(d)) out[p.type] = p.value;
  return {
    year: Number(out.year),
    month: Number(out.month),
    day: Number(out.day),
    hour: Number(out.hour),
    minute: Number(out.minute),
    dow: DOW_EN.indexOf(out.weekday),
  };
}

function isPlainDateStr(v) {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.trim());
}

export function fmtDateShort(dateStr, lang = 'en') {
  const d = dateStr instanceof Date ? dateStr : parseDateStr(dateStr);
  if (lang === 'ko') return `${d.getMonth() + 1}월 ${d.getDate()}일`;
  return `${MONTHS_EN[d.getMonth()]} ${d.getDate()}`;
}

// Plain calendar dates ("2026-12-27") stay calendar dates; ISO timestamps
// ("2026-12-28T02:32:18Z") are converted to the club's Pacific date first.
export function fmtDateFull(dateStr, lang = 'en') {
  if (isPlainDateStr(dateStr)) {
    const d = parseDateStr(dateStr);
    if (lang === 'ko') return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;
    return `${MONTHS_EN[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
  }
  const p = clubParts(dateStr);
  if (!p) return '';
  if (lang === 'ko') return `${p.year}년 ${p.month}월 ${p.day}일`;
  return `${MONTHS_EN[p.month - 1]} ${p.day}, ${p.year}`;
}

export function fmtDateDow(date, lang = 'en') {
  const d = date instanceof Date ? date : parseDateStr(date);
  if (lang === 'ko') return `${d.getMonth() + 1}월 ${d.getDate()}일 (${DOW_KO[d.getDay()]})`;
  return `${MONTHS_EN[d.getMonth()]} ${d.getDate()} (${DOW_EN[d.getDay()]})`;
}

// "2026-12-01T16:00:00Z" → "Dec 2026" / "2026년 12월" (in club/Pacific time)
export function fmtMonthYear(value, lang = 'en') {
  const p = clubParts(value);
  if (!p) return '';
  if (lang === 'ko') return `${p.year}년 ${p.month}월`;
  return `${MONTHS_EN[p.month - 1]} ${p.year}`;
}

export function fmtDateTimeShort(iso, lang = 'en') {
  const p = clubParts(iso);
  if (!p) return '';
  if (lang === 'ko') return `${p.month}월 ${p.day}일 ${pad2(p.hour)}:${pad2(p.minute)}`;
  return `${MONTHS_EN[p.month - 1]} ${p.day}, ${pad2(p.hour)}:${pad2(p.minute)}`;
}

export function fmtDuration(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h > 0 ? `${h}:${pad2(m)}:${pad2(r)}` : `${m}:${pad2(r)}`;
}

export function fmtDurationWords(sec) {
  const totalMin = Math.round((Number(sec) || 0) / 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h && m) return `${h}h ${m}m`;
  if (h) return `${h}h`;
  return `${m}m`;
}

export function paceSec(distanceMi, durationSec) {
  const d = Number(distanceMi);
  const t = Number(durationSec);
  if (!(d > 0) || !(t > 0)) return null;
  return Math.round(t / d);
}

export function fmtPace(distanceMi, durationSec) {
  const p = paceSec(distanceMi, durationSec);
  return p == null ? '—' : fmtDuration(p);
}

export function fmtMiles(n) {
  const v = Number(n) || 0;
  return (Math.round(v * 10) / 10).toFixed(1);
}

export function trimNum(n) {
  const v = Math.round((Number(n) || 0) * 10) / 10;
  return Number.isInteger(v) ? String(v) : String(v);
}

// "1:56:27" → 6987, "56:27" → 3387, "1h 56m 27s" → 6987, "45" → 2700 (minutes)
export function parseDurationInput(str) {
  const s = String(str || '').trim().toLowerCase();
  if (!s) return null;
  const colon = s.match(/^(\d{1,3}):(\d{1,2})(?::(\d{1,2}))?$/);
  if (colon) {
    if (colon[3] != null) return Number(colon[1]) * 3600 + Number(colon[2]) * 60 + Number(colon[3]);
    return Number(colon[1]) * 60 + Number(colon[2]);
  }
  let total = 0;
  let matched = false;
  const h = s.match(/(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h|시간)(?![a-z])/);
  if (h) {
    total += parseFloat(h[1]) * 3600;
    matched = true;
  }
  const m = s.match(/(\d+(?:\.\d+)?)\s*(?:minutes?|mins?|m|분)(?![a-z])/);
  if (m) {
    total += parseFloat(m[1]) * 60;
    matched = true;
  }
  const sec = s.match(/(\d+(?:\.\d+)?)\s*(?:seconds?|secs?|s|초)(?![a-z])/);
  if (sec) {
    total += parseFloat(sec[1]);
    matched = true;
  }
  if (matched && total > 0) return Math.round(total);
  if (/^\d+(?:\.\d+)?$/.test(s)) return Math.round(parseFloat(s) * 60);
  return null;
}

// ------------------------------------------------------------
// Levels
// ------------------------------------------------------------
export const LEVELS = [
  { level: 1, min: 0, en: 'Sprout Runner', ko: '새싹 러너' },
  { level: 2, min: 10, en: 'Road Runner', ko: '로드 러너' },
  { level: 3, min: 25, en: 'Trail Trotter', ko: '트레일 러너' },
  { level: 4, min: 50, en: 'Pace Setter', ko: '페이스 메이커' },
  { level: 5, min: 100, en: 'Hill Climber', ko: '힐 클라이머' },
  { level: 6, min: 150, en: 'Distance Runner', ko: '디스턴스 러너' },
  { level: 7, min: 200, en: 'Half Marathoner', ko: '하프 마라토너' },
  { level: 8, min: 300, en: 'Marathoner', ko: '마라토너' },
  { level: 10, min: 500, en: 'Club Legend', ko: '클럽 레전드' },
  { level: 12, min: 1000, en: 'Running Icon', ko: '러닝 아이콘' },
];

export function getLevel(totalMi) {
  const total = Math.max(0, Number(totalMi) || 0);
  let idx = 0;
  for (let i = 0; i < LEVELS.length; i += 1) {
    if (total >= LEVELS[i].min) idx = i;
  }
  const cur = LEVELS[idx];
  const next = LEVELS[idx + 1] || null;
  const progress = next ? Math.min(1, Math.max(0, (total - cur.min) / (next.min - cur.min))) : 1;
  const milesToNext = next ? Math.max(0, Math.round((next.min - total) * 10) / 10) : null;
  return {
    level: cur.level,
    nameEn: cur.en,
    nameKo: cur.ko,
    name: cur.en,
    min: cur.min,
    next: next ? next.level : null,
    nextMin: next ? next.min : null,
    progress,
    milesToNext,
  };
}

export function levelName(level, lang) {
  const found = LEVELS.find((l) => l.level === level) || LEVELS[0];
  return lang === 'ko' ? found.ko : found.en;
}

export function totalMilesOf(runs) {
  return (runs || []).reduce((s, r) => s + (Number(r.distance_mi) || 0), 0);
}

// ------------------------------------------------------------
// Periods & ranking stats
// ------------------------------------------------------------
export const PERIODS = ['today', 'week', 'month', 'lastMonth', 'year'];

export function inPeriod(dateStr, period, now = new Date()) {
  const d = parseDateStr(dateStr);
  switch (period) {
    case 'today':
      return String(dateStr).slice(0, 10) === toDateStr(now);
    case 'week': {
      const ws = weekStart(now);
      const we = addDays(ws, 7);
      return d >= ws && d < we;
    }
    case 'month':
      return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    case 'lastMonth': {
      const lm = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      return d.getFullYear() === lm.getFullYear() && d.getMonth() === lm.getMonth();
    }
    case 'year':
      return d.getFullYear() === now.getFullYear();
    default:
      return true;
  }
}

export function memberPeriodStats(memberRuns, period, now = new Date()) {
  const all = memberRuns || [];
  const inP = all.filter((r) => inPeriod(r.run_date, period, now));
  const seconds = inP.reduce((s, r) => s + (Number(r.duration_sec) || 0), 0);
  const miles = inP.reduce((s, r) => s + (Number(r.distance_mi) || 0), 0);
  const runDays = new Set(inP.map((r) => r.run_date)).size;
  return {
    miles,
    runCount: inP.length,
    seconds,
    minutes: Math.round(seconds / 60),
    runDays,
    lifetimeMi: totalMilesOf(all),
  };
}

export function weekDayFlags(memberRuns, now = new Date()) {
  const ws = weekStart(now);
  const dates = new Set((memberRuns || []).map((r) => String(r.run_date).slice(0, 10)));
  return Array.from({ length: 7 }, (_, i) => dates.has(toDateStr(addDays(ws, i))));
}

// ------------------------------------------------------------
// Challenges — exactly 24
// ------------------------------------------------------------
const SINGLE_TARGETS = [1, 5, 10, 13];
const TOTAL_TARGETS = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 200, 300, 400, 500];

export function computeChallenges(runs, lang = 'en') {
  const all = runs || [];
  const total = totalMilesOf(all);
  const maxSingle = all.reduce((m, r) => Math.max(m, Number(r.distance_mi) || 0), 0);

  // Runs per Sunday–Saturday week
  const weekCounts = new Map();
  for (const r of all) {
    const key = toDateStr(weekStart(parseDateStr(r.run_date)));
    weekCounts.set(key, (weekCounts.get(key) || 0) + 1);
  }
  const maxWeek = weekCounts.size ? Math.max(...weekCounts.values()) : 0;

  // Sliding 2-week / 3-week windows aligned to Sunday week starts
  let max2w = 0;
  let max3w = 0;
  if (weekCounts.size) {
    const dates = all.map((r) => parseDateStr(r.run_date));
    for (const key of weekCounts.keys()) {
      const ws = parseDateStr(key);
      const e2 = addDays(ws, 14);
      const e3 = addDays(ws, 21);
      let c2 = 0;
      let c3 = 0;
      for (const d of dates) {
        if (d >= ws && d < e2) c2 += 1;
        if (d >= ws && d < e3) c3 += 1;
      }
      if (c2 > max2w) max2w = c2;
      if (c3 > max3w) max3w = c3;
    }
  }

  // Runs per calendar month
  const monthCounts = new Map();
  for (const r of all) {
    const key = String(r.run_date).slice(0, 7);
    monthCounts.set(key, (monthCounts.get(key) || 0) + 1);
  }
  const maxMonth = monthCounts.size ? Math.max(...monthCounts.values()) : 0;

  const trailRuns = all.filter((r) => (r.tags || []).some((t) => String(t).toLowerCase() === 'trail')).length;
  const sixPlusRuns = all.filter((r) => (Number(r.distance_mi) || 0) >= 6).length;

  const ko = lang === 'ko';
  const list = [];

  for (const n of SINGLE_TARGETS) {
    list.push({
      id: `single-${n}`,
      group: 'single',
      title: ko ? `첫 ${n}마일` : `First ${n} mile${n > 1 ? 's' : ''}`,
      desc: ko ? `${n}마일 이상을 한 번에 달리기` : `Complete one run of ${n} mi or more`,
      value: Math.min(maxSingle, n),
      target: n,
      label: `${fmtMiles(Math.min(maxSingle, n))} / ${n} mi`,
      done: maxSingle >= n,
    });
  }

  for (const n of TOTAL_TARGETS) {
    list.push({
      id: `total-${n}`,
      group: 'total',
      title: ko ? `누적 ${n}마일` : `${n} miles total`,
      desc: ko ? `모든 러닝을 합쳐 ${n}마일 달리기` : `Run ${n} miles in total`,
      value: Math.min(total, n),
      target: n,
      label: `${fmtMiles(Math.min(total, n))} / ${n} mi`,
      done: total >= n,
    });
  }

  const freq = [
    {
      id: 'week-3',
      value: maxWeek,
      target: 3,
      title: ko ? '일주일에 3회 러닝' : '3 runs in a week',
      desc: ko ? '일요일–토요일 한 주에 3회 기록하기' : 'Log 3 runs in one Sun–Sat week',
    },
    {
      id: 'weeks-2-6',
      value: max2w,
      target: 6,
      title: ko ? '2주에 6회 러닝' : '6 runs in 2 weeks',
      desc: ko ? '연속된 2주(일요일 시작) 안에 6회 기록하기' : 'Log 6 runs within 2 weeks (Sunday start)',
    },
    {
      id: 'weeks-3-9',
      value: max3w,
      target: 9,
      title: ko ? '3주에 9회 러닝' : '9 runs in 3 weeks',
      desc: ko ? '연속된 3주(일요일 시작) 안에 9회 기록하기' : 'Log 9 runs within 3 weeks (Sunday start)',
    },
    {
      id: 'month-12',
      value: maxMonth,
      target: 12,
      title: ko ? '한 달에 12회 러닝' : '12 runs in a month',
      desc: ko ? '한 달(1일–말일) 안에 12회 기록하기' : 'Log 12 runs in one calendar month',
    },
  ];
  for (const f of freq) {
    list.push({
      ...f,
      group: 'freq',
      value: Math.min(f.value, f.target),
      label: `${Math.min(f.value, f.target)} / ${f.target}`,
      done: f.value >= f.target,
    });
  }

  list.push({
    id: 'trail-5',
    group: 'special',
    title: ko ? '트레일런 5회' : '5 Trail Runs',
    desc: ko ? '트레일 태그를 붙여 5회 기록하기' : 'Tag 5 runs as Trail',
    value: Math.min(trailRuns, 5),
    target: 5,
    label: `${Math.min(trailRuns, 5)} / 5`,
    done: trailRuns >= 5,
  });
  list.push({
    id: 'six-plus-5',
    group: 'special',
    title: ko ? '6마일 이상 5회' : '5 × 6+ mile runs',
    desc: ko ? '6마일 이상 러닝을 5회 기록하기' : 'Complete 5 runs of 6 miles or more',
    value: Math.min(sixPlusRuns, 5),
    target: 5,
    label: `${Math.min(sixPlusRuns, 5)} / 5`,
    done: sixPlusRuns >= 5,
  });

  return list;
}

export const CHALLENGE_GROUPS = ['single', 'total', 'freq', 'special'];

// ------------------------------------------------------------
// Race countdown (OC Half Marathon — May 2, 2027 (Sun) 06:30)
// ------------------------------------------------------------
export const RACE_TARGET = new Date(2027, 4, 2, 6, 30, 0);

export function raceDaysLeft(now = new Date()) {
  const ms = RACE_TARGET.getTime() - now.getTime();
  return Math.ceil(ms / 86400000);
}

// ------------------------------------------------------------
// Member Stat helpers
// ------------------------------------------------------------
export function bestPaceSec(runs) {
  let best = null;
  for (const r of runs || []) {
    const p = paceSec(r.distance_mi, r.duration_sec);
    if (p != null && (best == null || p < best)) best = p;
  }
  return best;
}

// Consecutive days with at least one run. Today counts if run today;
// otherwise a streak is kept alive through yesterday until the day ends.
export function runStreak(runs, now = new Date()) {
  const dates = new Set((runs || []).map((r) => String(r.run_date).slice(0, 10)));
  if (!dates.size) return 0;
  let d = startOfDay(now);
  if (!dates.has(toDateStr(d))) d = addDays(d, -1);
  let streak = 0;
  while (dates.has(toDateStr(d))) {
    streak += 1;
    d = addDays(d, -1);
  }
  return streak;
}

// This Sunday–Saturday week vs the one before it.
export function memberWeekDelta(runs, now = new Date()) {
  const ws = weekStart(now);
  const nextStart = addDays(ws, 7);
  const prevStart = addDays(ws, -7);
  let thisWeek = 0;
  let lastWeek = 0;
  for (const r of runs || []) {
    const d = parseDateStr(r.run_date);
    const mi = Number(r.distance_mi) || 0;
    if (d >= ws && d < nextStart) thisWeek += mi;
    else if (d >= prevStart && d < ws) lastWeek += mi;
  }
  return { thisWeek, lastWeek, delta: thisWeek - lastWeek };
}

// The seven days (SUN→SAT) of the current week with the member's daily miles.
export function thisWeekDays(runs, now = new Date()) {
  const ws = weekStart(now);
  const todayStr = toDateStr(now);
  const totals = new Map();
  for (const r of runs || []) {
    const key = String(r.run_date).slice(0, 10);
    totals.set(key, (totals.get(key) || 0) + (Number(r.distance_mi) || 0));
  }
  return Array.from({ length: 7 }, (_, i) => {
    const d = addDays(ws, i);
    const dateStr = toDateStr(d);
    const miles = totals.get(dateStr) || 0;
    return {
      dow: i,
      dateStr,
      dayNum: d.getDate(),
      isToday: dateStr === todayStr,
      isFuture: dateStr > todayStr,
      miles,
      ran: miles > 0,
    };
  });
}

// Oldest → newest 8 Sunday–Saturday weeks ending with the current week.
// Highlights the most recent two active weeks and the peak week.
export function last8Weeks(runs, now = new Date()) {
  const curStart = weekStart(now);
  const buckets = [];
  for (let i = 7; i >= 0; i -= 1) {
    const ws = addDays(curStart, -7 * i);
    buckets.push({
      key: toDateStr(ws),
      start: ws,
      end: addDays(ws, 6),
      label: `${ws.getMonth() + 1}/${ws.getDate()}`,
      miles: 0,
      runCount: 0,
    });
  }
  const byKey = new Map(buckets.map((b) => [b.key, b]));
  for (const r of runs || []) {
    const key = toDateStr(weekStart(parseDateStr(r.run_date)));
    const b = byKey.get(key);
    if (b) {
      b.miles += Number(r.distance_mi) || 0;
      b.runCount += 1;
    }
  }
  const max = buckets.reduce((m, b) => Math.max(m, b.miles), 0);
  const activeIdx = buckets.map((b, i) => (b.miles > 0 ? i : -1)).filter((i) => i >= 0);
  const recentIdx = new Set(activeIdx.slice(-2));
  return buckets.map((b, i) => ({
    ...b,
    highlight: b.miles > 0 && (recentIdx.has(i) || b.miles === max),
  }));
}

// Everything the Member Stat screen needs, computed from a member's runs.
export function memberStatSummary(runs, now = new Date(), lang = 'en') {
  const all = [...(runs || [])].sort((a, b) => {
    if (a.run_date !== b.run_date) return a.run_date < b.run_date ? 1 : -1;
    return String(b.created_at || '').localeCompare(String(a.created_at || ''));
  });
  const totalMi = totalMilesOf(all);
  const week = memberPeriodStats(all, 'week', now);
  const weekDelta = memberWeekDelta(all, now).delta;
  const bestSec = bestPaceSec(all);
  const challenges = computeChallenges(all, lang);
  return {
    runs: all,
    totalMi,
    level: getLevel(totalMi),
    weekMi: week.miles,
    weekRuns: week.runCount,
    weekDelta,
    runCount: all.length,
    bestPaceSec: bestSec,
    bestPace: bestSec == null ? null : fmtDuration(bestSec),
    streak: runStreak(all, now),
    days: thisWeekDays(all, now),
    weeks: last8Weeks(all, now),
    challenges,
    badgesEarned: challenges.filter((c) => c.done).length,
  };
}

// ------------------------------------------------------------
// Live status helper (auto-expires after 3 hours)
// ------------------------------------------------------------
export function isLiveNow(member, now = new Date()) {
  if (!member || !member.is_live) return false;
  if (!member.live_since) return true;
  const t = new Date(member.live_since).getTime();
  if (Number.isNaN(t)) return true;
  return now.getTime() - t < 3 * 60 * 60 * 1000;
}
