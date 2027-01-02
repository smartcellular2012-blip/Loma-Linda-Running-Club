// Personal Run Finish Card — 3 selectable 1080×1080 designs (v28):
//   • track     — Track Oval (deep forest green, concentric track lanes, orange progress arc)
//   • editorial — Editorial Dark / Sunrise (charcoal, sunrise banner, serif, orange italic)
//   • minimal   — Minimal Light (warm off-white, green logo, thin geometric numerals, orange dot)
// Pure canvas drawing with locally bundled fonts (public/fonts) and local images only,
// so the canvas is never tainted and toBlob() / Web Share always work offline.
import { asset } from './asset';
import { fmtDateFull, fmtDuration, fmtMiles, paceSec } from './logic';
import { loadImage } from './image-load';

export const FINISH_STYLES = ['track', 'editorial', 'minimal'];
export const FINISH_STYLE_LS_KEY = 'llrc_finish_style_v28';

const SANS = '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Apple SD Gothic Neo", "Noto Sans KR", Arial, sans-serif';
const SERIF = '"Playfair Display", "Iowan Old Style", Georgia, "Times New Roman", serif';

const ORANGE = '#ee6e27';
const ORANGE_SOFT = '#ffa775';
const GREEN_DARK = '#0f3c28';
const GREEN_LABEL = '#456357';
const GREEN_MUTED = '#3d5449';

let fontsPromise = null;

// Register the bundled webfonts once (FontFace API avoids any relative-URL CSS base issue).
export function ensureFinishFonts() {
  if (fontsPromise) return fontsPromise;
  fontsPromise = (async () => {
    try {
      if (typeof FontFace !== 'undefined' && typeof document !== 'undefined' && document.fonts) {
        const defs = [
          ['Inter', asset('fonts/inter.woff2'), { weight: '100 900', style: 'normal' }],
          ['Playfair Display', asset('fonts/playfair-regular.woff2'), { weight: '400 900', style: 'normal' }],
          ['Playfair Display', asset('fonts/playfair-italic.woff2'), { weight: '400 900', style: 'italic' }],
        ];
        await Promise.all(
          defs.map(async ([family, url, desc]) => {
            try {
              const ff = new FontFace(family, `url(${url})`, desc);
              await ff.load();
              document.fonts.add(ff);
            } catch (e) {
              /* keep system fallback */
            }
          })
        );
      }
    } catch (e) {
      /* FontFace unsupported */
    }
    try {
      if (typeof document !== 'undefined' && document.fonts && document.fonts.ready) await document.fonts.ready;
    } catch (e) {
      /* ignore */
    }
  })();
  return fontsPromise;
}

export function readFinishStyle() {
  try {
    const v = typeof localStorage !== 'undefined' ? localStorage.getItem(FINISH_STYLE_LS_KEY) : null;
    return FINISH_STYLES.includes(v) ? v : 'track';
  } catch (e) {
    return 'track';
  }
}

export function writeFinishStyle(style) {
  try {
    if (typeof localStorage !== 'undefined' && FINISH_STYLES.includes(style)) {
      localStorage.setItem(FINISH_STYLE_LS_KEY, style);
    }
  } catch (e) {
    /* ignore */
  }
}

// ---------------------------------------------------------------- geometry

// Points along a rounded rectangle, clockwise, starting at the top-centre.
function roundedRectPoints(x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  const pts = [];
  const cx = x + w / 2;
  const arc = (ax, ay, a0, a1, steps = 28) => {
    for (let i = 0; i <= steps; i += 1) {
      const a = a0 + ((a1 - a0) * i) / steps;
      pts.push([ax + Math.cos(a) * rr, ay + Math.sin(a) * rr]);
    }
  };
  pts.push([cx, y]);
  pts.push([x + w - rr, y]);
  arc(x + w - rr, y + rr, -Math.PI / 2, 0);
  pts.push([x + w, y + h - rr]);
  arc(x + w - rr, y + h - rr, 0, Math.PI / 2);
  pts.push([x + rr, y + h]);
  arc(x + rr, y + h - rr, Math.PI / 2, Math.PI);
  pts.push([x, y + rr]);
  arc(x + rr, y + rr, Math.PI, Math.PI * 1.5);
  pts.push([cx, y]);
  return pts;
}

function pathLengths(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i += 1) {
    const dx = pts[i][0] - pts[i - 1][0];
    const dy = pts[i][1] - pts[i - 1][1];
    cum.push(cum[i - 1] + Math.hypot(dx, dy));
  }
  return cum;
}

function strokePartial(ctx, pts, cum, length) {
  if (!(length > 0)) return;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  let left = length;
  for (let i = 1; i < pts.length; i += 1) {
    const seg = cum[i] - cum[i - 1];
    if (seg <= left) {
      ctx.lineTo(pts[i][0], pts[i][1]);
      left -= seg;
    } else {
      const t = seg > 0 ? left / seg : 0;
      ctx.lineTo(pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t);
      break;
    }
  }
  ctx.stroke();
}

// Length along the path where the left straight reaches `targetY` (going up).
function lengthAtLeftY(pts, cum, leftX, targetY) {
  for (let i = 1; i < pts.length; i += 1) {
    const a = pts[i - 1];
    const b = pts[i];
    if (Math.abs(a[0] - leftX) < 0.6 && Math.abs(b[0] - leftX) < 0.6 && a[1] > targetY && b[1] <= targetY) {
      const t = (a[1] - targetY) / (a[1] - b[1]);
      return cum[i - 1] + (cum[i] - cum[i - 1]) * t;
    }
  }
  return cum[cum.length - 1] * 0.8;
}

function drawCover(ctx, img, x, y, w, h) {
  const iw = img.naturalWidth || img.width || 1;
  const ih = img.naturalHeight || img.height || 1;
  const scale = Math.max(w / iw, h / ih);
  const sw = w / scale;
  const sh = h / scale;
  const sx = (iw - sw) / 2;
  const sy = (ih - sh) / 2;
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function drawLogo(ctx, img, x, y, width) {
  if (!img) return 0;
  const iw = img.naturalWidth || img.width || 1;
  const ih = img.naturalHeight || img.height || 1;
  const h = (width * ih) / iw;
  ctx.drawImage(img, x, y, width, h);
  return h;
}

// Shrinks a font size until `text` fits `maxWidth`.
function fitFont(ctx, weight, size, maxWidth, family, style = '') {
  let s = size;
  const build = () => `${style ? `${style} ` : ''}${weight} ${Math.round(s)}px ${family}`;
  ctx.font = build();
  const w = ctx.measureText('4.0').width;
  if (maxWidth && w > maxWidth) {
    s = Math.max(12, Math.floor((size * maxWidth) / w));
    ctx.font = build();
  }
  return s;
}

// ---------------------------------------------------------------- design 1: Track Oval

function drawTrack(ctx, W, H, data, assets) {
  const { distText, timeText, paceText, dateText, youDid, keep, labelTime, labelPace } = data;
  const { logo } = assets;

  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#0e3525');
  g.addColorStop(0.55, '#123c2b');
  g.addColorStop(1, '#0d3123');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // 4 concentric rounded-rect track lanes; orange progress arc on the innermost lane.
  const insets = [44, 72, 100, 128];
  const lanePts = [];
  for (const inset of insets) {
    const w = W - inset * 2;
    const r = w * 0.335;
    const pts = roundedRectPoints(inset, inset, w, w, r);
    const cum = pathLengths(pts);
    lanePts.push({ inset, w, pts, cum });
    ctx.save();
    ctx.strokeStyle = 'rgba(125, 166, 146, 0.78)';
    ctx.lineWidth = inset === 128 ? 2.5 : 2.2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
    ctx.stroke();
    ctx.restore();
  }

  const lane = lanePts[lanePts.length - 1];
  const progressEnd = lengthAtLeftY(lane.pts, lane.cum, lane.inset, H * 0.335);
  ctx.save();
  ctx.strokeStyle = ORANGE;
  ctx.lineWidth = 20;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'butt';
  strokePartial(ctx, lane.pts, lane.cum, progressEnd);
  ctx.restore();

  // White finish line at top-centre crossing the lanes.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(W / 2 - 5, 40, 10, 100);

  // Logo (white emblem/wordmark with orange arc)
  drawLogo(ctx, logo, (W - 182) / 2, 150, 182);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = '#f2f7f4';
  ctx.font = `450 50px ${SANS}`;
  ctx.fillText(youDid, W / 2, 392);

  // Huge distance + small unit
  let dSize = 340;
  ctx.font = `800 ${dSize}px ${SANS}`;
  let dW = ctx.measureText(distText).width;
  const miSize = 62;
  ctx.font = `400 ${miSize}px ${SANS}`;
  const miW = ctx.measureText('mi').width;
  const maxBlock = 640;
  if (dW + 16 + miW > maxBlock) {
    dSize = Math.max(120, Math.floor((dSize * (maxBlock - 16 - miW)) / dW));
    ctx.font = `800 ${dSize}px ${SANS}`;
    dW = ctx.measureText(distText).width;
  }
  const startX = (W - (dW + 16 + miW)) / 2;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${dSize}px ${SANS}`;
  ctx.fillText(distText, startX, 682);
  ctx.fillStyle = '#e9f2ed';
  ctx.font = `400 ${miSize}px ${SANS}`;
  ctx.fillText('mi', startX + dW + 16, 682);

  // Time / Pace columns
  const colTimeX = 356;
  const colPaceX = 540;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9fb9ab';
  ctx.font = `500 27px ${SANS}`;
  ctx.fillText(labelTime, colTimeX, 740);
  ctx.fillText(labelPace, colPaceX + 4, 740);

  ctx.fillStyle = '#ffffff';
  let tSize = 60;
  ctx.font = `700 ${tSize}px ${SANS}`;
  const tW = ctx.measureText(timeText).width;
  if (tW > 168) {
    tSize = Math.max(30, Math.floor((tSize * 168) / tW));
  }
  ctx.font = `700 ${tSize}px ${SANS}`;
  ctx.fillText(timeText, colTimeX, 804);

  let pSize = 60;
  ctx.font = `700 ${pSize}px ${SANS}`;
  const pW = ctx.measureText(paceText).width;
  if (pW > 180) {
    pSize = Math.max(30, Math.floor((pSize * 180) / pW));
  }
  ctx.font = `700 ${pSize}px ${SANS}`;
  ctx.fillText(paceText, colPaceX + 4, 804);
  const realPW = ctx.measureText(paceText).width;
  ctx.fillStyle = '#9fb9ab';
  ctx.font = `400 28px ${SANS}`;
  ctx.fillText('/mi', colPaceX + 4 + realPW + 8, 804);

  // Date + tagline
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = `500 31px ${SANS}`;
  ctx.fillText(dateText, W / 2, 877);

  ctx.fillStyle = ORANGE_SOFT;
  ctx.font = `700 41px ${SANS}`;
  ctx.fillText(keep, W / 2, 924);
}

// ---------------------------------------------------------------- design 2: Editorial Dark / Sunrise

function drawEditorial(ctx, W, H, data, assets) {
  const { distText, timeText, paceText, dateText, youDid, keep, labelTime, labelPace } = data;
  const { logo, banner } = assets;

  ctx.fillStyle = '#0d1613';
  ctx.fillRect(0, 0, W, H);

  // Sunrise banner across the top
  const bx = 72;
  const by = 72;
  const bw = 936;
  const bh = 261;
  if (banner) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(bx, by, bw, bh);
    ctx.clip();
    drawCover(ctx, banner, bx, by, bw, bh);
    ctx.restore();
  }

  // "You Did It!" — italic orange serif
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffa772';
  ctx.font = `italic 600 74px ${SERIF}`;
  ctx.fillText(youDid, 76, 452);

  // Huge thin editorial serif distance
  let dSize = 396;
  ctx.font = `400 ${dSize}px ${SERIF}`;
  let dW = ctx.measureText(distText).width;
  const maxDigitW = 468;
  let sx = 1;
  if (dW > maxDigitW) sx = maxDigitW / dW;
  ctx.save();
  ctx.translate(76, 0);
  ctx.scale(sx, 1);
  ctx.fillStyle = '#ffffff';
  ctx.font = `400 ${dSize}px ${SERIF}`;
  ctx.fillText(distText, 0, 773);
  ctx.restore();

  const afterDigits = 76 + dW * sx;
  ctx.fillStyle = '#ffffff';
  ctx.font = `italic 400 68px ${SERIF}`;
  ctx.fillText('mi', afterDigits + 24, 771);

  // Right column (Time / Pace / Date) with hairlines
  const rx = 783;
  const rx2 = 1008;
  ctx.textAlign = 'left';

  ctx.fillStyle = '#bfccc5';
  ctx.font = `italic 500 30px ${SERIF}`;
  ctx.fillText(labelTime, rx, 463);

  ctx.fillStyle = '#ffffff';
  let tSize = 58;
  ctx.font = `400 ${tSize}px ${SERIF}`;
  const tW = ctx.measureText(timeText).width;
  if (tW > rx2 - rx) tSize = Math.max(28, Math.floor((tSize * (rx2 - rx)) / tW));
  ctx.font = `400 ${tSize}px ${SERIF}`;
  ctx.fillText(timeText, rx, 524);

  ctx.strokeStyle = 'rgba(190, 204, 197, 0.32)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(rx, 560);
  ctx.lineTo(rx2, 560);
  ctx.stroke();

  ctx.fillStyle = '#bfccc5';
  ctx.font = `italic 500 30px ${SERIF}`;
  ctx.fillText(labelPace, rx, 609);

  ctx.fillStyle = '#ffffff';
  let pSize = 58;
  ctx.font = `400 ${pSize}px ${SERIF}`;
  const pW = ctx.measureText(paceText).width;
  if (pW > rx2 - rx - 70) pSize = Math.max(28, Math.floor((pSize * (rx2 - rx - 70)) / pW));
  ctx.font = `400 ${pSize}px ${SERIF}`;
  ctx.fillText(paceText, rx, 671);
  const realPW = ctx.measureText(paceText).width;
  ctx.fillStyle = '#bfccc5';
  ctx.font = `400 30px ${SERIF}`;
  ctx.fillText('/mi', rx + realPW + 8, 671);

  ctx.strokeStyle = 'rgba(190, 204, 197, 0.32)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(rx, 716);
  ctx.lineTo(rx2, 716);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = `italic 400 32px ${SERIF}`;
  ctx.fillText(dateText, rx, 772);

  // Bottom-left logo, bottom-right italic tagline
  drawLogo(ctx, logo, 76, 852, 166);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = `italic 400 48px ${SERIF}`;
  ctx.fillText(keep, 1008, 997);
}

// ---------------------------------------------------------------- design 3: Minimal Light

function drawMinimal(ctx, W, H, data, assets) {
  const { distText, timeText, paceText, dateText, youDid, keep, labelTime, labelPace } = data;
  const { logo } = assets;

  ctx.fillStyle = '#f6f7f2';
  ctx.fillRect(0, 0, W, H);

  drawLogo(ctx, logo, 82, 76, 190);

  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'right';
  ctx.fillStyle = GREEN_DARK;
  ctx.font = `600 32px ${SANS}`;
  ctx.fillText(dateText, 996, 108);

  ctx.textAlign = 'left';
  ctx.fillStyle = GREEN_DARK;
  ctx.font = `500 54px ${SANS}`;
  ctx.fillText(youDid, 85, 348);

  // Huge thin geometric distance with a solid orange decimal dot
  const dot = distText.includes('.');
  const [intPart, fracPart = ''] = dot ? distText.split('.') : [distText, ''];
  let dSize = 498;
  const dWeight = 200;
  const dotR = 44;
  const gap1 = 36;
  const gap2 = 30;
  const gap3 = 40;
  const miSize = 58;
  const measure = () => {
    ctx.font = `${dWeight} ${dSize}px ${SANS}`;
    const wi = ctx.measureText(intPart).width;
    const wf = dot ? ctx.measureText(fracPart).width : 0;
    ctx.font = `300 ${miSize}px ${SANS}`;
    const wm = ctx.measureText('mi').width;
    return { wi, wf, wm, total: wi + (dot ? gap1 + dotR * 2 + gap2 + wf : 0) + gap3 + wm };
  };
  let m = measure();
  const maxW = 996 - 85;
  if (m.total > maxW) {
    dSize = Math.max(120, Math.floor((dSize * (maxW - gap3 - m.wm - (dot ? gap1 + dotR * 2 + gap2 : 0))) / (m.wi + m.wf)));
    m = measure();
  }
  const baseY = 772;
  let cur = 85;
  ctx.fillStyle = GREEN_DARK;
  ctx.font = `${dWeight} ${dSize}px ${SANS}`;
  ctx.fillText(intPart, cur, baseY);
  cur += m.wi;
  if (dot) {
    cur += gap1;
    ctx.fillStyle = ORANGE;
    ctx.beginPath();
    ctx.arc(cur + dotR, baseY - 38, dotR, 0, Math.PI * 2);
    ctx.fill();
    cur += dotR * 2 + gap2;
    ctx.fillStyle = GREEN_DARK;
    ctx.font = `${dWeight} ${dSize}px ${SANS}`;
    ctx.fillText(fracPart, cur, baseY);
    cur += m.wf;
  }
  cur += gap3;
  ctx.fillStyle = GREEN_MUTED;
  ctx.font = `300 ${miSize}px ${SANS}`;
  ctx.fillText('mi', cur, baseY);

  // Divider
  ctx.strokeStyle = GREEN_DARK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(84, 847);
  ctx.lineTo(996, 847);
  ctx.stroke();

  // Time / Pace labels and values
  ctx.textAlign = 'left';
  ctx.fillStyle = GREEN_LABEL;
  ctx.font = `500 27px ${SANS}`;
  ctx.fillText(labelTime, 85, 904);
  ctx.fillText(labelPace, 300, 904);

  ctx.fillStyle = GREEN_DARK;
  let tSize = 66;
  ctx.font = `500 ${tSize}px ${SANS}`;
  const tW = ctx.measureText(timeText).width;
  if (tW > 196) tSize = Math.max(30, Math.floor((tSize * 196) / tW));
  ctx.font = `500 ${tSize}px ${SANS}`;
  ctx.fillText(timeText, 85, 976);

  let pSize = 66;
  ctx.font = `500 ${pSize}px ${SANS}`;
  const pW = ctx.measureText(paceText).width;
  if (pW > 190) pSize = Math.max(30, Math.floor((pSize * 190) / pW));
  ctx.font = `500 ${pSize}px ${SANS}`;
  ctx.fillText(paceText, 300, 976);
  const realPW = ctx.measureText(paceText).width;
  ctx.fillStyle = GREEN_LABEL;
  ctx.font = `400 28px ${SANS}`;
  ctx.fillText('/mi', 300 + realPW + 8, 976);

  // Bottom-right orange tagline
  ctx.textAlign = 'right';
  ctx.fillStyle = ORANGE;
  ctx.font = `700 37px ${SANS}`;
  ctx.fillText(keep, 996, 992);
}

// ---------------------------------------------------------------- entry

/**
 * Draws the personal finish card on a 1080×1080 canvas.
 * @param canvas   target HTMLCanvasElement
 * @param opts     { run, runner, lang, design: 'track'|'editorial'|'minimal', photoSource: 'sunrise'|'run' }
 */
export async function drawPersonalFinishCard(canvas, opts) {
  const { run, lang = 'en', design = 'track', photoSource = 'sunrise' } = opts || {};
  const W = 1080;
  const H = 1080;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  await ensureFinishFonts();

  const r = run || {};
  const ko = lang === 'ko';
  const distNum = Number(r.distance_mi);
  const distText = Number.isFinite(distNum) && distNum > 0 ? fmtMiles(distNum) : '—';
  const hasDur = Number(r.duration_sec) > 0;
  const timeText = hasDur ? fmtDuration(r.duration_sec) : '—';
  const pace = paceSec(r.distance_mi, r.duration_sec);
  const paceText = pace != null ? fmtDuration(pace) : '—';

  const data = {
    distText,
    timeText,
    paceText,
    dateText: fmtDateFull(r.run_date || '', lang),
    youDid: ko ? '완주했어요!' : 'You Did It!',
    keep: ko ? '계속 달려요!' : 'Keep Running!',
    labelTime: ko ? '시간' : 'Time',
    labelPace: ko ? '페이스' : 'Pace',
  };

  let logoPath = 'icons/logo-full-green.png';
  if (design === 'track' || design === 'editorial') logoPath = 'icons/logo-full-white-orange.png';

  const logoP = loadImage(asset(logoPath));

  let bannerP = Promise.resolve(null);
  if (design === 'editorial') {
    const sunriseP = loadImage(asset('finish-sunrise.jpg'));
    if (photoSource === 'run' && r.photo_url) {
      bannerP = loadImage(r.photo_url, { crossOrigin: 'anonymous' }).then((img) => img || sunriseP);
    } else {
      bannerP = sunriseP;
    }
  }

  const [logo, banner] = await Promise.all([logoP, bannerP]);

  if (design === 'editorial') drawEditorial(ctx, W, H, data, { logo, banner });
  else if (design === 'minimal') drawMinimal(ctx, W, H, data, { logo });
  else drawTrack(ctx, W, H, data, { logo });
}
