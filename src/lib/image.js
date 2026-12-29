// Client-side photo helpers: resize/compress, plus real on-device OCR
// (tesseract.js, lazy-loaded on demand — no API key, $0 cost) that reads a
// Strava / Apple Fitness / Garmin Connect / Nike Run Club screenshot and
// extracts distance, time, pace, elevation, calories and heart rate.

async function loadBitmap(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file);
    } catch (e) {
      /* fall through to <img> loader */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => reject(new Error('image_load_failed'));
      im.src = url;
    });
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
}

export async function compressImage(file, maxDim = 1000, quality = 0.8) {
  const bmp = await loadBitmap(file);
  const w0 = bmp.width || bmp.naturalWidth;
  const h0 = bmp.height || bmp.naturalHeight;
  const scale = Math.min(1, maxDim / Math.max(w0, h0));
  const w = Math.max(1, Math.round(w0 * scale));
  const h = Math.max(1, Math.round(h0 * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bmp, 0, 0, w, h);
  if (bmp.close) bmp.close();
  return await new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('compress_failed'))), 'image/jpeg', quality);
  });
}

export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('read_failed'));
    reader.readAsDataURL(blob);
  });
}

// ------------------------------------------------------------
// On-device OCR (tesseract.js — dynamic import keeps the first load fast)
// ------------------------------------------------------------
let ocrWorkerPromise = null;
let ocrProgressCb = null;

function mapOcrProgress(m) {
  const status = String((m && m.status) || '');
  const p = Number(m && m.progress) || 0;
  if (status.includes('recognizing')) return Math.round(30 + p * 70);
  if (status.includes('initializing api') || status.includes('language') || status.includes('core')) {
    return Math.round(5 + p * 25);
  }
  return Math.max(2, Math.min(30, Math.round(p * 30)));
}

async function getOcrWorker() {
  if (!ocrWorkerPromise) {
    ocrWorkerPromise = (async () => {
      const Tesseract = await import('tesseract.js');
      return await Tesseract.createWorker('eng', 1, {
        logger: (m) => {
          if (ocrProgressCb) {
            try {
              ocrProgressCb({
                status: String((m && m.status) || ''),
                percent: mapOcrProgress(m),
              });
            } catch (e) {
              /* ignore */
            }
          }
        },
      });
    })();
    ocrWorkerPromise.catch(() => {
      ocrWorkerPromise = null;
    });
  }
  return ocrWorkerPromise;
}

// Returns { text, confidence }
export async function ocrImage(file, onProgress) {
  ocrProgressCb = onProgress || null;
  try {
    if (onProgress) onProgress({ status: 'starting', percent: 3 });
    const worker = await getOcrWorker();
    const { data } = await worker.recognize(file);
    if (onProgress) onProgress({ status: 'done', percent: 100 });
    return { text: (data && data.text) || '', confidence: Number(data && data.confidence) || 0 };
  } finally {
    ocrProgressCb = null;
  }
}

// ------------------------------------------------------------
// Text → run fields parser
// Handles Strava · Apple Fitness / Apple Watch · Garmin Connect · Nike Run Club
// ------------------------------------------------------------
function toNumber(s) {
  return parseFloat(String(s).replace(',', '.'));
}

function normalizeOcrText(raw) {
  return String(raw || '')
    .replace(/\u00a0/g, ' ')
    .replace(/[\u2032\u2019\u2018`´]/g, "'") // prime marks → '
    .replace(/[\u2033\u201d\u201c]/g, '"') // double prime → "
    .replace(/[|]/g, ' ')
    .replace(/\r/g, '\n');
}

export function parseRunText(raw) {
  const text = normalizeOcrText(raw);
  const flat = text.replace(/\n+/g, ' ');
  const lower = flat.toLowerCase();
  const out = { raw: text };

  // ---- distance ----
  // "8.01 mi", "8 mi", "8.01마일" / "12.3 km", "12,3 KM", "12.3킬로"
  const miMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*(?:(?:mi|mile|miles)(?![a-z])|마일)/);
  const kmMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*(?:(?:km|kilometers?|kilometres?)(?![a-z])|킬로)/);
  let distPick = null;
  if (miMatch) {
    distPick = { v: toNumber(miMatch[1]), unit: 'mi', raw: miMatch[1] };
  } else if (kmMatch) {
    distPick = { v: toNumber(kmMatch[1]), unit: 'km', raw: kmMatch[1] };
  }
  if (distPick) {
    const vMi = distPick.unit === 'km' ? distPick.v * 0.621371 : distPick.v;
    if (vMi > 0 && vMi < 200) {
      out.distanceMi = Math.round(vMi * 100) / 100;
      out.distanceUnit = distPick.unit;
      out.distanceRaw = distPick.v;
    }
  } else {
    // Nike Run Club sometimes prints the big number then "MI"/"KM" on the next line
    const nl = lower.match(/(?:^|\n)\s*(\d{1,2}[.,]\d{1,2})\s*(?:\n|$)\s*(mi|km)\b/);
    if (nl) {
      const v = toNumber(nl[1]);
      const vMi = nl[2] === 'km' ? v * 0.621371 : v;
      if (vMi > 0 && vMi < 200) {
        out.distanceMi = Math.round(vMi * 100) / 100;
        out.distanceUnit = nl[2];
        out.distanceRaw = v;
      }
    }
  }

  // ---- pace: "14:33 /mi" · "14'33\"/mi" · "14:33 /km" · "14:33 per mile" ----
  const paceRe = /(\d{1,2})\s*[:']\s*(\d{2})(?:\s*"?)?\s*(?:\/?\s*(?:min)?\s*\/\s*(mi|mile|miles|km)|per\s+(mi|mile|km)|(?=\s*(?:mi|km)\b))/g;
  let pm;
  while ((pm = paceRe.exec(lower))) {
    const sec = Number(pm[1]) * 60 + Number(pm[2]);
    const unit = pm[3] || pm[4] || 'mi';
    if (sec > 90 && sec < 1800) {
      out.paceSec = String(unit).startsWith('km') ? Math.round(sec * 1.60934) : sec;
      break;
    }
  }

  // ---- duration ----
  // Two families of candidates are collected TOGETHER (an "1h 35m" must not be
  // skipped just because some MM:SS pattern also matched somewhere):
  //   a) colon times: "1:56:27" / "56:27"  (pace values and clock times filtered out)
  //   b) unit durations: "1h 35m" / "1h 56m 27s" / "1시간 35분" / "56m 27s" / "35분 20초"
  // Then they are cross-checked against pace × distance so clock noise such as
  // "Today at 8:14 AM" or the iOS status-bar "8:03" can never become the run time.
  const lc = text.toLowerCase();
  const firstNl = lc.indexOf('\n');
  const onFirstLine = (idx) => firstNl === -1 || idx < firstNl;
  const hasDurationLabel = (idx) => {
    const before = lc.slice(Math.max(0, idx - 48), idx);
    return /(?:\btime\b|\bduration\b|\belapsed\b|\bmoving\b|시간|소요)\s*[:=\-]?\s*$/.test(before);
  };

  const candidates = [];
  const line1Bare = [];

  // a) colon durations — skip pace values ("15:22 /mi") and clock times
  const timeRe = /(\d{1,2}):(\d{2})(?::(\d{2}))?/g;
  let tm;
  while ((tm = timeRe.exec(lc))) {
    const end = tm.index + tm[0].length;
    const after = lc.slice(end, end + 16);
    const before = lc.slice(Math.max(0, tm.index - 20), tm.index);
    const hasSeconds = tm[3] != null;
    const looksLikePace =
      /^\s*(?:\/?\s*(?:min\s*)?\/?\s*(?:mi|mile|miles|km)\b|per\s+(?:mi|mile|km)\b)/.test(after) ||
      /(?:pace|페이스)\s*[:=\-]?\s*$/.test(before);
    if (looksLikePace) continue;
    // clock time: "8:14 AM" · "8:14 a.m." · "8:14 pm"
    if (/^\s*(?:a\.?m\.?|p\.?m\.?)(?![a-z])/.test(after)) continue;
    // clock time: "at 8:14" / "Today at 8:14" / "Yesterday at 8:14" / "오전 8:14" / "오후 8:14"
    if (/(?:\bat|오전|오후)\s*$/.test(before)) continue;
    const sec = hasSeconds
      ? Number(tm[1]) * 3600 + Number(tm[2]) * 60 + Number(tm[3])
      : Number(tm[1]) * 60 + Number(tm[2]);
    const ok = hasSeconds ? sec >= 60 && sec < 24 * 3600 : sec >= 60 && sec <= 6 * 3600;
    if (!ok) continue;
    const cand = { sec, kind: 'colon', labeled: hasDurationLabel(tm.index), idx: tm.index };
    // a bare MM:SS on the very first line is usually the phone's status-bar clock;
    // keep it only as a last resort when nothing else matched.
    if (!hasSeconds && onFirstLine(tm.index)) line1Bare.push(cand);
    else candidates.push(cand);
  }

  // b) explicit unit durations — number + unit, where the unit is not glued to a
  // word (so "15:22 /mi"'s m, "8:14 am"'s m, "10k" and "8 mi" never match)
  const unitRe = /(\d+(?:[.,]\d+)?)\s*(hours?|hrs?|h|시간|minutes?|mins?|m|분|seconds?|secs?|s|초)(?![a-z])/g;
  const H_UNITS = new Set(['h', 'hr', 'hrs', 'hour', 'hours', '시간']);
  const M_UNITS = new Set(['m', 'min', 'mins', 'minute', 'minutes', '분']);
  const UNIT_MULT = { h: 3600, m: 60, s: 1 };
  const UNIT_ORDER = { h: 0, m: 1, s: 2 };
  const tokens = [];
  let um;
  while ((um = unitRe.exec(lc))) {
    const prevCh = um.index > 0 ? lc[um.index - 1] : '';
    if (prevCh && /[\d:.'"\/]/.test(prevCh)) continue; // tail of a colon-time / pace / decimal
    const val = toNumber(um[1]);
    if (!Number.isFinite(val) || val <= 0 || val >= 1000) continue;
    const unit = um[2];
    const kind = H_UNITS.has(unit) ? 'h' : M_UNITS.has(unit) ? 'm' : 's';
    tokens.push({ kind, val, idx: um.index, end: um.index + um[0].length });
  }
  // group adjacent tokens in descending order: h → m → s  ("1h 56m 27s")
  const groups = [];
  let grp = null;
  for (const tok of tokens) {
    const adjacent = grp && tok.idx - grp.end <= 4 && !lc.slice(grp.end, tok.idx).includes('\n');
    const lastOrder = grp ? UNIT_ORDER[grp.kinds[grp.kinds.length - 1]] : 99;
    if (grp && adjacent && UNIT_ORDER[tok.kind] > lastOrder && !grp.kinds.includes(tok.kind)) {
      grp.sec += tok.val * UNIT_MULT[tok.kind];
      grp.end = tok.end;
      grp.kinds.push(tok.kind);
    } else {
      grp = {
        sec: tok.val * UNIT_MULT[tok.kind],
        start: tok.idx,
        end: tok.end,
        kinds: [tok.kind],
      };
      groups.push(grp);
    }
  }
  for (const g of groups) {
    if (g.sec < 30 || g.sec >= 24 * 3600) continue;
    candidates.push({ sec: Math.round(g.sec), kind: 'explicit', labeled: hasDurationLabel(g.start), idx: g.start });
  }

  // promote deferred line-1 bare clock only when nothing better exists
  if (!candidates.length && line1Bare.length) candidates.push(...line1Bare);

  // Cross-check against expected duration from pace × distance
  const expectedSec =
    out.paceSec != null && out.distanceMi != null ? out.paceSec * out.distanceMi : null;
  const expectedOk = expectedSec != null && expectedSec >= 60 && expectedSec < 24 * 3600;
  const within = (c, frac) => expectedOk && Math.abs(c.sec - expectedSec) <= expectedSec * frac;
  const pick = (list) =>
    [...list].sort((a, b) => {
      if (a.labeled !== b.labeled) return a.labeled ? -1 : 1;
      if (expectedOk) {
        const da = Math.abs(a.sec - expectedSec);
        const db = Math.abs(b.sec - expectedSec);
        if (da !== db) return da - db;
      }
      if (a.kind !== b.kind) return a.kind === 'explicit' ? -1 : 1;
      return b.sec - a.sec;
    })[0];

  let picked = null;
  if (expectedOk) {
    const close = candidates.filter((c) => within(c, 0.15));
    if (close.length) picked = pick(close);
    if (!picked) {
      const loose = candidates.filter((c) => within(c, 0.35));
      if (loose.length) picked = pick(loose);
    }
    if (!picked) picked = { sec: expectedSec, kind: 'derived' };
  } else if (candidates.length) {
    picked = pick(candidates);
  }
  if (picked && picked.sec >= 30) out.durationSec = Math.round(picked.sec);

  // ---- calories: "892 Cal" · "892 kcal" · "Active Calories 892" ----
  const cal = lower.match(/(\d{2,5})\s*(?:cal|kcal|calories?|칼로리)/) || lower.match(/(?:active\s+)?calories[^0-9]{0,12}(\d{2,5})/);
  if (cal) {
    const v = Number(cal[1]);
    if (v > 0 && v < 20000) out.calories = v;
  }

  // ---- elevation: "226 ft" · "Elev Gain 226 ft" · "Elevation Gain 226" ----
  const elev = lower.match(/(\d{1,5})\s*(?:ft|feet|피트)/) || lower.match(/(?:elev(?:ation)?\s*(?:gain)?|total\s+ascent|고도\s*상승)[^0-9]{0,12}(\d{1,5})/);
  if (elev) {
    const v = Number(elev[1]);
    if (v > 0 && v < 50000) out.elevationFt = v;
  }

  // ---- heart rate: "133 bpm" · "Avg HR 133" · "Avg Heart Rate 133" ----
  const hr =
    lower.match(/(\d{2,3})\s*(?:bpm|심박)/) ||
    lower.match(/(?:avg\.?\s*hr|average\s+heart\s+rate|avg\.?\s*heart\s+rate|heart\s+rate|평균\s*심박)[^0-9]{0,12}(\d{2,3})/);
  if (hr) {
    const v = Number(hr[1]);
    if (v >= 40 && v <= 230) out.heartRate = v;
  }

  // ---- location: Strava header line "Today at 8:10 AM · Redlands, California" ----
  // (OCR often reads the middle dot as "-", "|" or "•"). Take the trailing
  // "City, State"-looking part of a line that has a separator.
  const locLines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  for (const line of locLines) {
    const parts = line
      .split(/\s+[–—-]\s+|\s*[·•・|｜]\s*/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length < 2) continue;
    const cand = parts[parts.length - 1].replace(/[.,;:]+$/, '').trim();
    if (
      cand.length >= 3 &&
      cand.length <= 60 &&
      !/\d/.test(cand) &&
      /^[A-Za-z\u00C0-\u024F][A-Za-z\u00C0-\u024F .'\-]+,\s*[A-Za-z\u00C0-\u024F][A-Za-z\u00C0-\u024F .'\-]+$/.test(cand)
    ) {
      out.location = cand;
      break;
    }
  }

  // ---- title: the headline line Strava prints right under the header line
  // (e.g. "Morning Run" or a custom name). Skip generic Strava defaults and
  // label lines so we never put "Morning Run" or "Distance Avg Pace" in a title.
  const GENERIC_TITLE = /^(?:(?:morning|afternoon|evening|night|lunch|midday|weekend|sunset|sunrise)\s+)?(?:run|walk|ride|jog|hike|workout)$/i;
  const LABEL_LINE = /^(?:distance|avg\.?\s*pace|average\s+pace|moving\s+time|elapsed\s+time|elevation(?:\s+gain)?|calories|avg\.?\s*heart\s*rate|heart\s*rate|pace|time|splits?|notes?|location)\b/i;
  const headerIdx = locLines.findIndex(
    (l) => /(?:today|yesterday)\s+at\s+\d{1,2}:\d{2}/i.test(l) || (out.location && l.includes(out.location))
  );
  const titleCand = headerIdx >= 0 ? locLines[headerIdx + 1] || '' : '';
  if (
    titleCand &&
    titleCand.length >= 2 &&
    titleCand.length <= 60 &&
    /[A-Za-z]/.test(titleCand) &&
    !/\d/.test(titleCand) &&
    !/[·•・|｜]/.test(titleCand) &&
    !LABEL_LINE.test(titleCand) &&
    !GENERIC_TITLE.test(titleCand.trim())
  ) {
    out.title = titleCand.trim();
  }

  // If we have distance + duration, compute pace when missing
  if (out.durationSec && out.distanceMi && !out.paceSec) {
    out.paceSec = Math.round(out.durationSec / out.distanceMi);
  }
  return out;
}
