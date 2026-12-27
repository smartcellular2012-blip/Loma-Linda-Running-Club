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

  // ---- duration: "1:56:27" or "56:27" (skipping pace-like hits) ----
  const timeRe = /(\d{1,2}):(\d{2})(?::(\d{2}))?/g;
  let tm;
  const candidates = [];
  while ((tm = timeRe.exec(lower))) {
    const after = lower.slice(tm.index + tm[0].length, tm.index + tm[0].length + 14);
    const before = lower.slice(Math.max(0, tm.index - 16), tm.index);
    const looksLikePace = /^\s*\/?\s*(?:min\s*\/\s*)?(?:mi|mile|km)/.test(after) || /pace|페이스/.test(before);
    if (looksLikePace) continue;
    if (tm[3] != null) {
      const sec = Number(tm[1]) * 3600 + Number(tm[2]) * 60 + Number(tm[3]);
      if (sec >= 60 && sec < 24 * 3600) candidates.push(sec);
    } else {
      const sec = Number(tm[1]) * 60 + Number(tm[2]);
      if (sec >= 60 && sec <= 6 * 3600) candidates.push(sec);
    }
  }
  if (candidates.length) out.durationSec = Math.max(...candidates);

  if (out.durationSec == null) {
    // "1h 56m 27s" / "1시간 56분 27초" / "56m 27s"
    let total = 0;
    let any = false;
    const h = lower.match(/(\d+(?:[.,]\d+)?)\s*(?:h|hr|hrs|hours?|시간)(?![a-z])/);
    if (h) {
      total += toNumber(h[1]) * 3600;
      any = true;
    }
    const m = lower.match(/(\d+(?:[.,]\d+)?)\s*(?:minutes?|mins?|m|분)(?![a-z])/);
    if (m) {
      total += toNumber(m[1]) * 60;
      any = true;
    }
    const s = lower.match(/(\d+(?:[.,]\d+)?)\s*(?:seconds?|secs?|s|초)(?![a-z])/);
    if (s) {
      total += toNumber(s[1]);
      any = true;
    }
    if (any && total >= 30) out.durationSec = Math.round(total);
  }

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

  // If we have distance + duration, compute pace when missing
  if (out.durationSec && out.distanceMi && !out.paceSec) {
    out.paceSec = Math.round(out.durationSec / out.distanceMi);
  }
  return out;
}
