// Shared pure helpers for Group Runs (used by GroupRunsTab and GroupFinishCard).

export const DOW_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const DOW_KO = ['일', '월', '화', '수', '목', '금', '토'];
export const MON_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const RUN_TYPES = [
  { value: 'Regular Run', key: 'groupRuns.typeRegular', slug: 'regular' },
  { value: 'LSD', key: 'groupRuns.typeLsd', slug: 'lsd' },
  { value: 'Trail Run', key: 'groupRuns.typeTrail', slug: 'trail' },
  { value: 'Interval', key: 'groupRuns.typeInterval', slug: 'interval' },
  { value: 'Hill', key: 'groupRuns.typeHill', slug: 'hill' },
  { value: 'Special', key: 'groupRuns.typeSpecial', slug: 'special' },
];

export function parseYmd(str) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(str || ''));
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function ymdWeekday(year, month, day) {
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function formatRunDate(str, lang = 'en') {
  const p = parseYmd(str);
  if (!p) return String(str || '');
  const dow = ymdWeekday(p.year, p.month, p.day);
  if (lang === 'ko') return `${p.year}년 ${p.month}월 ${p.day}일 (${DOW_KO[dow]})`;
  return `${DOW_EN[dow]}, ${MON_EN[p.month - 1]} ${p.day}, ${p.year}`;
}

export function typeSlug(value) {
  const def = RUN_TYPES.find((x) => x.value === value);
  return def ? def.slug : 'regular';
}

export function typeLabel(value, t) {
  const def = RUN_TYPES.find((x) => x.value === value);
  return def ? t(def.key) : value || 'Regular Run';
}
