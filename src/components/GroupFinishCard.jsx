import React, { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { Modal, Segmented } from './ui';
import { asset } from '../lib/asset';
import { fmtDuration, fmtMiles, paceSec } from '../lib/logic';
import { formatRunDate, typeLabel } from '../lib/groupRuns';

// Group Run finish card — a 1080×1350 shareable image for a Group Run.
// Same visual family as the individual FinishCard (white card, orange→green
// ribbon, club emblem, date, tagline) with a photo hero and group details.

const W = 1080;
const H = 1350;
const FONT =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", "Noto Sans KR", Arial, sans-serif';

const INK = '#1f2a37';
const INK_SOFT = '#4b586a';
const MUTED = '#7a8797';
const MUTED_SOFT = '#8792a2';
const FAINT = '#a3adb9';
const ORANGE = '#ef5b3a';
const GREEN = '#1f4d3b';

const CARD = { x: 64, y: 64, w: W - 128, h: H - 128, r: 56 };
const HERO = { x: 104, y: 100, w: 872, h: 380, r: 40 };
const BADGE_R = 56;
const CONTENT_BOTTOM = 1176;
const ORNAMENT_Y = 1194;
const TAGLINE_Y = 1244;

const TYPE_META = {
  'Regular Run': { bg: '#fdeee9', fg: '#c64121' },
  LSD: { bg: '#e3f0e8', fg: '#1f4d3b' },
  'Trail Run': { bg: '#f7ead4', fg: '#a8651a' },
  Interval: { bg: '#e2edfd', fg: '#2563eb' },
  Hill: { bg: '#ece5fb', fg: '#7c3aed' },
  Special: { bg: '#fce4ef', fg: '#db2777' },
};

function loadImage(src, crossOrigin) {
  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;
    const finish = (val) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };
    // Never let a stalled photo/logo block the card render.
    const timer = setTimeout(() => {
        finish(null);
    }, 8000);
    if (crossOrigin) img.crossOrigin = 'anonymous';
    img.onload = () => { clearTimeout(timer); finish(img); };
    img.onerror = () => { clearTimeout(timer); finish(null); };
    img.src = src;
  });
}

async function loadBestPhoto(photos) {
  for (const src of (photos || []).slice(0, 3)) {
    if (!src) continue;
    const img = await loadImage(src, true);
    if (img && (img.naturalWidth || img.width)) return img;
  }
  return null;
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

// Cover-fit an image into a rect (slight upward bias so faces stay in frame).
function drawCover(ctx, img, x, y, w, h, bias = 0.42) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;
  const scale = Math.max(w / iw, h / ih);
  const sw = w / scale;
  const sh = h / scale;
  const sx = (iw - sw) / 2;
  const sy = (ih - sh) * bias;
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

// The full club logo (512×512) holds the runner emblem in rows 104–328 and the
// wordmark below; draw just the emblem so it reads cleanly inside a badge.
function drawEmblem(ctx, logo, cx, cy, maxW, maxH) {
  if (!logo) return;
  const iw = logo.naturalWidth || logo.width;
  const ih = logo.naturalHeight || logo.height;
  if (!iw || !ih) return;
  const sx = iw * (108 / 512);
  const sy = ih * (104 / 512);
  const sw = iw * (298 / 512);
  const sh = ih * (230 / 512);
  const scale = Math.min(maxW / sw, maxH / sh);
  const w = sw * scale;
  const h = sh * scale;
  ctx.drawImage(logo, sx, sy, sw, sh, cx - w / 2, cy - h / 2, w, h);
}

function drawSpacedText(ctx, text, cx, y, spacing) {
  const chars = Array.from(String(text || ''));
  if (!chars.length) return;
  let total = 0;
  for (const ch of chars) total += ctx.measureText(ch).width + spacing;
  total -= spacing;
  ctx.save();
  ctx.textAlign = 'left';
  let x = cx - total / 2;
  for (const ch of chars) {
    ctx.fillText(ch, x, y);
    x += ctx.measureText(ch).width + spacing;
  }
  ctx.restore();
}

function ellipsize(ctx, text, maxW) {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  if (ctx.measureText(s).width <= maxW) return s;
  let lo = 0;
  let hi = s.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ctx.measureText(`${s.slice(0, mid).trimEnd()}…`).width <= maxW) lo = mid;
    else hi = mid - 1;
  }
  return `${s.slice(0, lo).trimEnd()}…`;
}

function wrapLines(ctx, text, maxW, maxLines) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const word of words) {
    const next = cur ? `${cur} ${word}` : word;
    if (cur && ctx.measureText(next).width > maxW) {
      lines.push(cur);
      cur = word;
    } else {
      cur = next;
    }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = ellipsize(ctx, `${kept[maxLines - 1]} …`, maxW);
    return kept;
  }
  return lines.map((ln) => ellipsize(ctx, ln, maxW));
}

function drawPin(ctx, cx, cy, size, color) {
  const s = size / 24;
  ctx.save();
  ctx.translate(cx - 12 * s, cy - 12 * s);
  ctx.scale(s, s);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(12, 2.2);
  ctx.bezierCurveTo(7.4, 2.2, 3.8, 5.9, 3.8, 10.4);
  ctx.bezierCurveTo(3.8, 15.6, 12, 21.8, 12, 21.8);
  ctx.bezierCurveTo(12, 21.8, 20.2, 15.6, 20.2, 10.4);
  ctx.bezierCurveTo(20.2, 5.9, 16.6, 2.2, 12, 2.2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(12, 10.4, 3.0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function attendeeNames(run, members) {
  const names = [];
  for (const id of Array.isArray(run.attendee_ids) ? run.attendee_ids : []) {
    const m = (members || []).find((x) => x.id === id);
    if (m && m.name && !names.includes(m.name)) names.push(m.name);
  }
  for (const g of Array.isArray(run.guest_names) ? run.guest_names : []) {
    const n = String(g || '').trim();
    if (n && !names.some((x) => x.toLowerCase() === n.toLowerCase())) names.push(n);
  }
  return names;
}

// "With Gina Kim, Ahram Cho +2" · KO "함께 달린 사람 · Gina Kim, Ahram Cho 외 2명"
function buildAttendeeText(names, lang) {
  if (!names.length) return '';
  const build = (list) => {
    const rest = names.length - list.length;
    const base = list.join(', ');
    if (lang === 'ko') return rest > 0 ? `함께 달린 사람 · ${base} 외 ${rest}명` : `함께 달린 사람 · ${base}`;
    return rest > 0 ? `With ${base} +${rest}` : `With ${base}`;
  };
  let kept = names.slice();
  let text = build(kept);
  while (kept.length > 1 && text.length > 46) {
    kept = kept.slice(0, -1);
    text = build(kept);
  }
  return text;
}

function drawPhotoHero(ctx, photo, logo) {
  // Soft shadow + placeholder fill, then the photo clipped to the rounded frame.
  ctx.save();
  ctx.shadowColor = 'rgba(31, 41, 55, 0.22)';
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 12;
  roundRectPath(ctx, HERO.x, HERO.y, HERO.w, HERO.h, HERO.r);
  ctx.fillStyle = '#dbe4ee';
  ctx.fill();
  ctx.restore();

  ctx.save();
  roundRectPath(ctx, HERO.x, HERO.y, HERO.w, HERO.h, HERO.r);
  ctx.clip();
  drawCover(ctx, photo, HERO.x, HERO.y, HERO.w, HERO.h);
  const vg = ctx.createLinearGradient(0, HERO.y + HERO.h - 130, 0, HERO.y + HERO.h);
  vg.addColorStop(0, 'rgba(16, 22, 30, 0)');
  vg.addColorStop(1, 'rgba(16, 22, 30, 0.24)');
  ctx.fillStyle = vg;
  ctx.fillRect(HERO.x, HERO.y + HERO.h - 130, HERO.w, 130);
  ctx.restore();

  // Crisp inner highlight
  ctx.save();
  roundRectPath(ctx, HERO.x + 3, HERO.y + 3, HERO.w - 6, HERO.h - 6, HERO.r - 3);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.restore();

  // Club emblem badge overlapping the photo's bottom edge
  const bx = W / 2;
  const by = HERO.y + HERO.h;
  ctx.save();
  ctx.shadowColor = 'rgba(31, 41, 55, 0.2)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  ctx.beginPath();
  ctx.arc(bx, by, BADGE_R, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(bx, by, BADGE_R, 0, Math.PI * 2);
  ctx.clip();
  drawEmblem(ctx, logo, bx, by - 2, BADGE_R * 1.78, BADGE_R * 1.3);
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(bx, by, BADGE_R - 2, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(239, 91, 58, 0.26)';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();
}

function drawBrandHero(ctx, logo) {
  // No photo: a warm orange→green panel with the club emblem in a white disc.
  ctx.save();
  ctx.shadowColor = 'rgba(31, 41, 55, 0.2)';
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 12;
  roundRectPath(ctx, HERO.x, HERO.y, HERO.w, HERO.h, HERO.r);
  ctx.fillStyle = ORANGE;
  ctx.fill();
  ctx.restore();

  ctx.save();
  roundRectPath(ctx, HERO.x, HERO.y, HERO.w, HERO.h, HERO.r);
  ctx.clip();
  const g = ctx.createLinearGradient(HERO.x, HERO.y, HERO.x + HERO.w, HERO.y + HERO.h);
  g.addColorStop(0, '#ef5b3a');
  g.addColorStop(0.52, '#f2895f');
  g.addColorStop(1, '#1f4d3b');
  ctx.fillStyle = g;
  ctx.fillRect(HERO.x, HERO.y, HERO.w, HERO.h);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i += 1) {
    ctx.beginPath();
    ctx.arc(HERO.x + HERO.w - 80, HERO.y + 30, 74 + i * 56, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.beginPath();
  ctx.arc(HERO.x + 70, HERO.y + HERO.h, 200, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  roundRectPath(ctx, HERO.x + 3, HERO.y + 3, HERO.w - 6, HERO.h - 6, HERO.r - 3);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.restore();

  const cx = W / 2;
  const cy = HERO.y + HERO.h / 2;
  ctx.save();
  ctx.shadowColor = 'rgba(31, 41, 55, 0.2)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 10;
  ctx.beginPath();
  ctx.arc(cx, cy, 104, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 104, 0, Math.PI * 2);
  ctx.clip();
  drawEmblem(ctx, logo, cx, cy - 3, 168, 128);
  ctx.restore();
}

function layoutBlocks(ctx, blocks, top, bottom) {
  const gaps = Math.max(0, blocks.length - 1);
  const totalH = blocks.reduce((s, b) => s + b.h, 0);
  const available = bottom - top;
  let gap = gaps ? (available - totalH) / gaps : 0;
  if (gap > 32) gap = 32;
  if (gap < 4) gap = 4;
  const used = totalH + gap * gaps;
  let y = top + Math.max(0, (available - used) / 2);
  for (const b of blocks) {
    ctx.save();
    b.draw(y);
    ctx.restore();
    y += b.h + gap;
  }
}

// ====================================================================
// v26 — "Finish Gate" card style: race-day LED gantry over the group photo
// ====================================================================

const GATE = {
  INK: '#172235',
  INK_SOFT: '#41506a',
  MUTED: '#8792a2',
  FAINT: '#9aa3ae',
  ORANGE: '#ef5b3a',
  GREEN: '#1f4d3b',
  GOLD: '#f0b03f',
};

const GATE_FONT =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", Roboto, "Helvetica Neue", "Liberation Sans", "Noto Sans CJK KR", "Noto Sans KR", Arial, sans-serif';

const ARCH = {
  outer: { halfW: 486, top: 302, r: 270, bottom: 1064 },
  inner: { halfW: 392, top: 392, r: 176, bottom: 1064 },
};
const ARCH_K = 0.5523;
const GATE_CLOCK = { top: 250, w: 640, h: 204 };
const GATE_STRIP = { x: 64, y: 1080, w: W - 128, h: 152, r: 36 };
const GATE_BADGE = { cx: W / 2, cy: 1066, r: 56 };
const GATE_ATTENDEES_Y = 1268;
const GATE_TAGLINE_Y = 1306;

function seededRand(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function addArchSub(ctx, cx, a, bottomR = 0) {
  const { halfW, top, r, bottom } = a;
  const L = cx - halfW;
  const R = cx + halfW;
  const br = Math.max(0, Math.min(bottomR, halfW, (bottom - top) / 2));
  const k = 1 - ARCH_K;
  ctx.moveTo(L, bottom - br);
  ctx.lineTo(L, top + r);
  ctx.bezierCurveTo(L, top + r * k, L + r * k, top, L + r, top);
  ctx.lineTo(R - r, top);
  ctx.bezierCurveTo(R - r * k, top, R, top + r * k, R, top + r);
  ctx.lineTo(R, bottom - br);
  if (br > 0) {
    ctx.quadraticCurveTo(R, bottom, R - br, bottom);
    ctx.lineTo(L + br, bottom);
    ctx.quadraticCurveTo(L, bottom, L, bottom - br);
  } else {
    ctx.lineTo(L, bottom);
  }
}

function traceArch(ctx, cx, a, bottomR = 0) {
  ctx.beginPath();
  addArchSub(ctx, cx, a, bottomR);
  ctx.closePath();
}

function archBandPath(ctx, cx, outer, inner) {
  ctx.beginPath();
  addArchSub(ctx, cx, outer);
  ctx.closePath();
  addArchSub(ctx, cx, inner);
  ctx.closePath();
}

function insideArchOuter(px, py, cx) {
  const o = ARCH.outer;
  const dx = Math.abs(px - cx);
  if (dx > o.halfW || py < o.top || py > o.bottom) return false;
  if (py >= o.top + o.r) return true;
  const cdx = dx - (o.halfW - o.r);
  if (cdx <= 0) return true;
  const cdy = py - (o.top + o.r);
  return cdx * cdx + cdy * cdy <= o.r * o.r;
}

function gateHeadline(run, hasDist, dist) {
  if (hasDist) {
    const d = fmtMiles(dist);
    return { pre: 'Finished ', rest: `${d} mi!`, all: `Finished ${d} mi!` };
  }
  const title = run.title && String(run.title).trim() ? String(run.title).trim() : 'Group Run Finished!';
  return { pre: '', rest: title, all: title };
}

function measureGateHeadline(ctx, head) {
  let fs = 124;
  ctx.font = `900 ${fs}px ${GATE_FONT}`;
  while (ctx.measureText(head.all).width > 930 && fs > 56) {
    fs -= 4;
    ctx.font = `900 ${fs}px ${GATE_FONT}`;
  }
  const w = ctx.measureText(head.all).width;
  return { fs, w };
}

function drawGateHeadline(ctx, cx, head) {
  let fs = 124;
  ctx.font = `900 ${fs}px ${GATE_FONT}`;
  while (ctx.measureText(head.all).width > 930 && fs > 56) {
    fs -= 4;
    ctx.font = `900 ${fs}px ${GATE_FONT}`;
  }
  const wPre = head.pre ? ctx.measureText(head.pre).width : 0;
  const wRest = ctx.measureText(head.rest).width;
  const total = wPre + wRest;
  const x0 = cx - total / 2;
  const base = 188;
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.shadowColor = 'rgba(23, 34, 53, 0.16)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 8;
  if (head.pre) {
    ctx.fillStyle = GATE.INK;
    ctx.fillText(head.pre, x0, base);
  }
  ctx.fillStyle = head.pre ? GATE.ORANGE : GATE.INK;
  ctx.fillText(head.rest, x0 + wPre, base);
  ctx.restore();
  return { total, fs };
}

function buildGateConfetti(cx, headW) {
  const rand = seededRand(261229);
  const colors = ['#ef5b3a', '#ef5b3a', '#f2895f', '#f0b03f', '#e8a13a', '#1f4d3b', '#172235'];
  const zones = [
    { x0: 26, x1: 300, y0: 30, y1: 540 },
    { x0: 780, x1: 1054, y0: 30, y1: 540 },
  ];
  const pieces = [];
  let guard = 0;
  const clearance = headW / 2 + 18;
  while (pieces.length < 34 && guard < 6000) {
    guard += 1;
    const z = zones[pieces.length % 2];
    const x = z.x0 + rand() * (z.x1 - z.x0);
    const y = z.y0 + rand() * (z.y1 - z.y0);
    if (insideArchOuter(x, y, cx)) continue;
    if (y < 226 && Math.abs(x - cx) < clearance) continue;
    if (x > 200 && x < W - 200 && y > 212) continue;
    if (x < 22 || x > W - 22) continue;
    if (pieces.some((p) => (p.x - x) ** 2 + (p.y - y) ** 2 < 40 * 40)) continue;
    const kind = rand();
    const shape = kind < 0.6 ? 'rect' : kind < 0.86 ? 'ribbon' : 'dot';
    pieces.push({
      x,
      y,
      shape,
      w: shape === 'rect' ? 18 + rand() * 14 : shape === 'ribbon' ? 24 + rand() * 14 : 15 + rand() * 8,
      h: shape === 'rect' ? 9 + rand() * 6 : shape === 'ribbon' ? 7.5 : 0,
      rot: (rand() - 0.5) * 2.4,
      a0: rand() * Math.PI * 2,
      color: colors[Math.floor(rand() * colors.length)],
      alpha: 0.8 + rand() * 0.18,
    });
  }
  return pieces;
}

function drawConfetti(ctx, pieces) {
  for (const p of pieces) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.globalAlpha = p.alpha;
    ctx.fillStyle = p.color;
    if (p.shape === 'ribbon') {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = p.h;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, p.w * 0.62, p.a0, p.a0 + 1.7);
      ctx.stroke();
    } else if (p.shape === 'dot') {
      ctx.beginPath();
      ctx.arc(0, 0, p.w * 0.34, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(-p.w / 2 + 3, -p.h / 2);
      ctx.lineTo(p.w / 2 + 3, -p.h / 2 - 2);
      ctx.lineTo(p.w / 2 - 3, p.h / 2);
      ctx.lineTo(-p.w / 2 - 3, p.h / 2 + 2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawGatePhoto(ctx, cx, photo) {
  const i = ARCH.inner;
  ctx.save();
  traceArch(ctx, cx, i);
  ctx.clip();
  ctx.fillStyle = '#101722';
  ctx.fillRect(0, 0, W, H);
  drawCover(ctx, photo, cx - i.halfW, i.top, i.halfW * 2, i.bottom - i.top, 0.34);

  // depth shadow cast from under the gantry beam
  const sh = ctx.createLinearGradient(0, i.top, 0, i.top + 132);
  sh.addColorStop(0, 'rgba(10, 16, 26, 0.44)');
  sh.addColorStop(0.55, 'rgba(10, 16, 26, 0.14)');
  sh.addColorStop(1, 'rgba(10, 16, 26, 0)');
  ctx.fillStyle = sh;
  ctx.fillRect(0, i.top, W, 132);

  // bottom vignette to seat the badge
  const bv = ctx.createLinearGradient(0, i.bottom - 120, 0, i.bottom);
  bv.addColorStop(0, 'rgba(10, 16, 26, 0)');
  bv.addColorStop(1, 'rgba(10, 16, 26, 0.36)');
  ctx.fillStyle = bv;
  ctx.fillRect(0, i.bottom - 120, W, 120);
  ctx.restore();

  ctx.save();
  traceArch(ctx, cx, i);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();
}

function drawGateFallback(ctx, cx, logo) {
  const i = ARCH.inner;
  ctx.save();
  traceArch(ctx, cx, i);
  ctx.clip();
  const g = ctx.createLinearGradient(0, i.top, 0, i.bottom);
  g.addColorStop(0, '#ffd9ad');
  g.addColorStop(0.28, '#f9a273');
  g.addColorStop(0.55, '#ef5b3a');
  g.addColorStop(0.82, '#2f7259');
  g.addColorStop(1, '#1f4d3b');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  const sx = cx;
  const sy = i.top + (i.bottom - i.top) * 0.42;

  // sunrise rays
  ctx.save();
  ctx.translate(sx, sy);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
  ctx.lineCap = 'round';
  for (let k = 0; k < 18; k += 1) {
    const a = (Math.PI * 2 * k) / 18;
    ctx.lineWidth = k % 2 ? 6 : 11;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 148, Math.sin(a) * 148);
    ctx.lineTo(Math.cos(a) * 520, Math.sin(a) * 520);
    ctx.stroke();
  }
  ctx.restore();

  // sun disc
  ctx.save();
  ctx.shadowColor = 'rgba(255, 236, 190, 0.95)';
  ctx.shadowBlur = 60;
  ctx.beginPath();
  ctx.arc(sx, sy, 120, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 244, 214, 0.97)';
  ctx.fill();
  ctx.restore();

  // sunset track in perspective
  ctx.save();
  const vpY = sy + 84;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.30)';
  ctx.lineWidth = 6;
  for (const f of [-1.7, -1.15, -0.6, 0, 0.6, 1.15, 1.7]) {
    ctx.beginPath();
    ctx.moveTo(sx + f * 24, vpY);
    ctx.lineTo(sx + f * 210, i.bottom + 24);
    ctx.stroke();
  }
  ctx.restore();

  // emblem disc
  ctx.save();
  ctx.shadowColor = 'rgba(31, 41, 55, 0.25)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 10;
  ctx.beginPath();
  ctx.arc(sx, sy, 106, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.arc(sx, sy, 106, 0, Math.PI * 2);
  ctx.clip();
  drawEmblem(ctx, logo, sx, sy - 3, 172, 130);
  ctx.restore();
  ctx.restore();
}

function drawGateArch(ctx, cx) {
  const o = ARCH.outer;
  const i = ARCH.inner;

  // 1. Soft drop shadow of the whole gantry
  ctx.save();
  ctx.shadowColor = 'rgba(23, 34, 53, 0.32)';
  ctx.shadowBlur = 36;
  ctx.shadowOffsetY = 18;
  archBandPath(ctx, cx, o, i);
  ctx.fillStyle = '#cf4726';
  ctx.fill('evenodd');
  ctx.restore();

  // 2. Inflatable orange arch with seam shading
  ctx.save();
  archBandPath(ctx, cx, o, i);
  ctx.clip('evenodd');

  const vg = ctx.createLinearGradient(0, o.top, 0, o.bottom);
  vg.addColorStop(0, '#ffa478');
  vg.addColorStop(0.14, '#f9845b');
  vg.addColorStop(0.46, '#ef5b3a');
  vg.addColorStop(1, '#c9431f');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);

  const side = ctx.createLinearGradient(0, 0, W, 0);
  side.addColorStop(0, 'rgba(104, 26, 6, 0.30)');
  side.addColorStop(0.07, 'rgba(104, 26, 6, 0.05)');
  side.addColorStop(0.16, 'rgba(255, 255, 255, 0.14)');
  side.addColorStop(0.34, 'rgba(255, 255, 255, 0)');
  side.addColorStop(0.66, 'rgba(255, 255, 255, 0)');
  side.addColorStop(0.84, 'rgba(255, 255, 255, 0.10)');
  side.addColorStop(0.93, 'rgba(104, 26, 6, 0.06)');
  side.addColorStop(1, 'rgba(104, 26, 6, 0.30)');
  ctx.fillStyle = side;
  ctx.fillRect(0, 0, W, H);

  // pillar seams (inflatable tube joints)
  for (const sy of [662, 808, 954]) {
    ctx.fillStyle = 'rgba(122, 32, 8, 0.32)';
    ctx.fillRect(0, sy, cx - i.halfW, 5);
    ctx.fillRect(cx + i.halfW, sy, cx - i.halfW, 5);
    ctx.fillStyle = 'rgba(255, 232, 210, 0.24)';
    ctx.fillRect(0, sy + 5, cx - i.halfW, 3);
    ctx.fillRect(cx + i.halfW, sy + 5, cx - i.halfW, 3);
  }

  // glossy sheen blobs
  const sheen = ctx.createRadialGradient(236, 372, 10, 236, 372, 250);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.30)');
  sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, W, H);
  const sheen2 = ctx.createRadialGradient(874, 392, 10, 874, 392, 210);
  sheen2.addColorStop(0, 'rgba(255, 255, 255, 0.18)');
  sheen2.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = sheen2;
  ctx.fillRect(0, 0, W, H);

  // rim light along the top beam
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, o.top - 10, W, 250);
  ctx.clip();
  const rim = { halfW: o.halfW - 22, top: o.top + 17, r: o.r - 17, bottom: o.bottom };
  traceArch(ctx, cx, rim);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.40)';
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();
  ctx.restore();

  // crisp silhouette line
  ctx.save();
  traceArch(ctx, cx, o);
  ctx.strokeStyle = 'rgba(140, 40, 12, 0.32)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  // 3. Forest-green inner trim
  const trimOuter = { halfW: i.halfW + 20, top: i.top - 20, r: i.r + 20, bottom: i.bottom };
  ctx.save();
  archBandPath(ctx, cx, trimOuter, i);
  const tg = ctx.createLinearGradient(0, i.top - 20, 0, i.bottom);
  tg.addColorStop(0, '#2f7259');
  tg.addColorStop(0.35, '#1f4d3b');
  tg.addColorStop(1, '#163a2c');
  ctx.fillStyle = tg;
  ctx.fill('evenodd');
  ctx.restore();

  ctx.save();
  traceArch(ctx, cx, trimOuter);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  // 4. Deep-green pillar base caps with a gold lip
  const pillarCx = (o.halfW + i.halfW) / 2;
  for (const s of [-1, 1]) {
    const bx = cx + s * pillarCx;
    const bw = 132;
    const bh = 48;
    const by = o.bottom - bh + 2;
    ctx.save();
    ctx.shadowColor = 'rgba(23, 34, 53, 0.30)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 8;
    roundRectPath(ctx, bx - bw / 2, by, bw, bh, 13);
    const cg = ctx.createLinearGradient(0, by, 0, by + bh);
    cg.addColorStop(0, '#2f7259');
    cg.addColorStop(0.38, '#1f4d3b');
    cg.addColorStop(1, '#143528');
    ctx.fillStyle = cg;
    ctx.fill();
    ctx.restore();

    roundRectPath(ctx, bx - bw / 2 + 16, by + 11, bw - 32, 5, 2.5);
    ctx.fillStyle = 'rgba(240, 176, 63, 0.9)';
    ctx.fill();
  }
}

// ---- 7-segment LED digits ----

const SEG_ON = {
  0: 'abcdef',
  1: 'bc',
  2: 'abged',
  3: 'abgcd',
  4: 'fgbc',
  5: 'afgcd',
  6: 'afgecd',
  7: 'abc',
  8: 'abcdefg',
  9: 'abcdfg',
};

function segBars(x, y, w, h, t) {
  const hx = x + t * 1.0;
  const hl = w - t * 2.0;
  const vh = (h - t * 2.15) / 2 - t * 0.2;
  const vTop = y + t * 0.75;
  const vBot = y + h - t * 0.75 - vh;
  return {
    a: [hx, y, hl, t],
    b: [x + w - t, vTop, t, vh],
    c: [x + w - t, vBot, t, vh],
    d: [hx, y + h - t, hl, t],
    e: [x, vBot, t, vh],
    f: [x, vTop, t, vh],
    g: [hx, y + (h - t) / 2, hl, t],
  };
}

function drawSegGlyph(ctx, ch, x, y, lay, lit) {
  const { dw, dh, t, cw, dotW } = lay;
  if (ch === ':') {
    const s = t * 1.02;
    const cxx = x + cw / 2 - s / 2;
    for (const cyc of [y + dh * 0.3, y + dh * 0.7]) {
      roundRectPath(ctx, cxx, cyc - s / 2, s, s, s * 0.26);
      ctx.fill();
    }
    return;
  }
  if (ch === '.') {
    const s = t * 1.02;
    roundRectPath(ctx, x + (dotW - s) / 2, y + dh - s, s, s, s * 0.26);
    ctx.fill();
    return;
  }
  const on = SEG_ON[ch];
  if (!on) return;
  const bars = segBars(x, y, dw, dh, t);
  for (const key of 'abcdefg') {
    if (lit && !on.includes(key)) continue;
    const [bx, by, bw2, bh2] = bars[key];
    roundRectPath(ctx, bx, by, bw2, bh2, t * 0.34);
    ctx.fill();
  }
}

function ledLayout(str) {
  let digits = 0;
  for (const ch of str) if (ch >= '0' && ch <= '9') digits += 1;
  const dense = digits > 4;
  const dw = dense ? 64 : 104;
  const dh = 142;
  const t = dense ? 13 : 17;
  const cw = dense ? 28 : 44;
  const dotW = dense ? 16 : 22;
  const gap = dense ? 13 : 16;
  const tokenW = (ch) => (ch >= '0' && ch <= '9' ? dw : ch === ':' ? cw : ch === '.' ? dotW : gap);
  const chars = Array.from(str);
  const total = chars.reduce((s, ch) => s + tokenW(ch), 0) + gap * Math.max(0, chars.length - 1);
  return { dw, dh, t, cw, dotW, gap, tokenW, chars, total };
}

function drawLedClock(ctx, cx, top, w, h, timeStr, fallbackText) {
  const x = cx - w / 2;
  const bottom = top + h;

  // Mounting brackets behind the bezel
  for (const bx of [cx - 186, cx + 186]) {
    ctx.save();
    roundRectPath(ctx, bx - 18, top - 28, 36, 44, 9);
    ctx.fillStyle = '#1b2533';
    ctx.fill();
    const hg = ctx.createLinearGradient(bx - 18, 0, bx + 18, 0);
    hg.addColorStop(0, 'rgba(255, 255, 255, 0.18)');
    hg.addColorStop(0.5, 'rgba(255, 255, 255, 0)');
    hg.addColorStop(1, 'rgba(0, 0, 0, 0.28)');
    roundRectPath(ctx, bx - 18, top - 28, 36, 44, 9);
    ctx.fillStyle = hg;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(bx, top - 13, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = '#55667e';
    ctx.fill();
    ctx.restore();
  }

  // Soft cast shadow + dark bezel
  ctx.save();
  ctx.shadowColor = 'rgba(8, 12, 20, 0.48)';
  ctx.shadowBlur = 38;
  ctx.shadowOffsetY = 14;
  roundRectPath(ctx, x, top, w, h, 30);
  ctx.fillStyle = '#161d29';
  ctx.fill();
  ctx.restore();

  ctx.save();
  roundRectPath(ctx, x, top, w, h, 30);
  const bz = ctx.createLinearGradient(0, top, 0, bottom);
  bz.addColorStop(0, '#3d4a5e');
  bz.addColorStop(0.1, '#28323f');
  bz.addColorStop(0.55, '#1b2431');
  bz.addColorStop(1, '#10161f');
  ctx.fillStyle = bz;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 3;
  roundRectPath(ctx, x + 2, top + 2, w - 4, h - 4, 28);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(5, 8, 13, 0.85)';
  ctx.lineWidth = 2.5;
  roundRectPath(ctx, x - 1, top - 1, w + 2, h + 2, 31);
  ctx.stroke();
  ctx.restore();

  // Recessed LED screen
  const sx = x + 16;
  const sy = top + 16;
  const sw = w - 32;
  const sh = h - 32;
  ctx.save();
  roundRectPath(ctx, sx, sy, sw, sh, 18);
  ctx.clip();
  const scg = ctx.createLinearGradient(0, sy, 0, sy + sh);
  scg.addColorStop(0, '#05080d');
  scg.addColorStop(1, '#0b1018');
  ctx.fillStyle = scg;
  ctx.fillRect(sx, sy, sw, sh);

  // warm emission pooling behind the digits
  const pool = ctx.createRadialGradient(cx, sy + sh * 0.58, 10, cx, sy + sh * 0.58, sw * 0.56);
  pool.addColorStop(0, 'rgba(255, 96, 32, 0.14)');
  pool.addColorStop(1, 'rgba(255, 96, 32, 0)');
  ctx.fillStyle = pool;
  ctx.fillRect(sx, sy, sw, sh);

  // faint scanlines
  ctx.fillStyle = 'rgba(255, 255, 255, 0.022)';
  for (let ly = sy; ly < sy + sh; ly += 5) ctx.fillRect(sx, ly, sw, 1);

  // inner bevel shadow
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)';
  ctx.lineWidth = 16;
  roundRectPath(ctx, sx - 8, sy - 8, sw + 16, sh + 16, 20);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.4)';
  ctx.lineWidth = 28;
  roundRectPath(ctx, sx, sy - 14, sw, sh + 14, 20);
  ctx.stroke();

  if (timeStr) {
    const lay = ledLayout(timeStr);
    const dx0 = cx - lay.total / 2;
    const dy = sy + (sh - lay.dh) / 2;

    // ghost 88:88
    ctx.fillStyle = 'rgba(255, 112, 58, 0.065)';
    let gx = dx0;
    const ghost = timeStr.replace(/\d/g, '8');
    for (const ch of ghost) {
      drawSegGlyph(ctx, ch, gx, dy, lay, false);
      gx += lay.tokenW(ch) + lay.gap;
    }

    // bloom pass
    ctx.save();
    ctx.shadowColor = 'rgba(255, 84, 22, 0.95)';
    ctx.shadowBlur = 36;
    ctx.fillStyle = '#ff5c20';
    let lx = dx0;
    for (const ch of timeStr) {
      drawSegGlyph(ctx, ch, lx, dy, lay, true);
      lx += lay.tokenW(ch) + lay.gap;
    }
    ctx.restore();

    // bright glass pass
    ctx.save();
    ctx.shadowColor = 'rgba(255, 150, 70, 0.85)';
    ctx.shadowBlur = 10;
    const lit = ctx.createLinearGradient(0, dy, 0, dy + lay.dh);
    lit.addColorStop(0, '#ffbe7c');
    lit.addColorStop(0.45, '#ff9043');
    lit.addColorStop(1, '#ff6f2b');
    ctx.fillStyle = lit;
    lx = dx0;
    for (const ch of timeStr) {
      drawSegGlyph(ctx, ch, lx, dy, lay, true);
      lx += lay.tokenW(ch) + lay.gap;
    }
    ctx.restore();
  } else {
    // No duration: glowing LED-style label (distance or FINISH)
    const ghostLay = ledLayout('88:88');
    ctx.fillStyle = 'rgba(255, 112, 58, 0.07)';
    let gx = cx - ghostLay.total / 2;
    for (const ch of ghostLay.chars) {
      drawSegGlyph(ctx, ch, gx, sy + (sh - ghostLay.dh) / 2, ghostLay, false);
      gx += ghostLay.tokenW(ch) + ghostLay.gap;
    }
    const label = String(fallbackText || 'FINISH');
    let fs = 100;
    const spacing = () => Math.round(fs * 0.07);
    ctx.font = `900 ${fs}px ${GATE_FONT}`;
    while (ctx.measureText(label).width + label.length * spacing() > sw - 96 && fs > 40) {
      fs -= 4;
      ctx.font = `900 ${fs}px ${GATE_FONT}`;
    }
    const baseY = sy + sh / 2 + fs * 0.35;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.shadowColor = 'rgba(255, 84, 22, 0.95)';
    ctx.shadowBlur = 34;
    ctx.fillStyle = '#ff6826';
    drawSpacedText(ctx, label, cx, baseY, spacing());
    ctx.shadowBlur = 10;
    const litText = ctx.createLinearGradient(0, baseY - fs, 0, baseY);
    litText.addColorStop(0, '#ffbe7c');
    litText.addColorStop(1, '#ff7430');
    ctx.fillStyle = litText;
    drawSpacedText(ctx, label, cx, baseY, spacing());
    ctx.restore();
  }
  ctx.restore(); // screen clip

  // small tabs under the bezel
  for (const bx of [cx - 120, cx + 120]) {
    roundRectPath(ctx, bx - 15, bottom - 6, 30, 12, 4);
    ctx.fillStyle = '#111823';
    ctx.fill();
  }
}

function drawGateResultStrip(ctx, cx, { pace, hasDist, dist, dateText, typeText, lang }) {
  const { x: sx, y: sy, w: sw, h: sh, r: sr } = GATE_STRIP;
  ctx.save();
  ctx.shadowColor = 'rgba(31, 41, 55, 0.20)';
  ctx.shadowBlur = 30;
  ctx.shadowOffsetY = 12;
  roundRectPath(ctx, sx, sy, sw, sh, sr);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();

  ctx.save();
  roundRectPath(ctx, sx, sy, sw, sh, sr);
  ctx.clip();
  const ag = ctx.createLinearGradient(sx, 0, sx + sw, 0);
  ag.addColorStop(0, '#ef5b3a');
  ag.addColorStop(0.55, '#f2895f');
  ag.addColorStop(1, '#1f4d3b');
  ctx.fillStyle = ag;
  ctx.fillRect(sx, sy, sw, 7);
  ctx.restore();

  ctx.save();
  roundRectPath(ctx, sx + 1, sy + 1, sw - 2, sh - 2, sr - 1);
  ctx.strokeStyle = 'rgba(239, 91, 58, 0.14)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  const bcx = GATE_BADGE.cx;
  const br = GATE_BADGE.r;
  const leftCx = (sx + (bcx - br)) / 2;
  const rightCx = (bcx + br + (sx + sw)) / 2;

  let leftLabel;
  let leftValue;
  if (pace != null) {
    leftLabel = lang === 'ko' ? '페이스' : 'PACE';
    leftValue = `${fmtDuration(pace)} /mi`;
  } else if (hasDist) {
    leftLabel = lang === 'ko' ? '달린 거리' : 'DISTANCE';
    leftValue = `${fmtMiles(dist)} mi`;
  } else {
    leftLabel = lang === 'ko' ? '런' : 'RUN';
    leftValue = ellipsize(ctx, typeText, 360) || 'LLRC';
  }
  const rightLabel = lang === 'ko' ? '날짜' : 'DATE';

  const drawStat = (ccx, label, value, baseFs) => {
    ctx.save();
    ctx.fillStyle = GATE.MUTED;
    ctx.font = `800 21px ${GATE_FONT}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    drawSpacedText(ctx, label, ccx, sy + 44, 2.4);
    ctx.restore();

    let vfs = baseFs;
    ctx.font = `800 ${vfs}px ${GATE_FONT}`;
    while (ctx.measureText(value).width > 356 && vfs > 22) {
      vfs -= 2;
      ctx.font = `800 ${vfs}px ${GATE_FONT}`;
    }
    ctx.save();
    ctx.fillStyle = GATE.INK;
    ctx.font = `800 ${vfs}px ${GATE_FONT}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillText(value, ccx, sy + 100);
    ctx.restore();
  };

  drawStat(leftCx, leftLabel, leftValue, 56);
  drawStat(rightCx, rightLabel, dateText, 38);
}

function drawGateBadge(ctx, logo) {
  const { cx: bx, cy: by, r } = GATE_BADGE;
  ctx.save();
  ctx.shadowColor = 'rgba(23, 34, 53, 0.28)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  ctx.beginPath();
  ctx.arc(bx, by, r, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(bx, by, r, 0, Math.PI * 2);
  ctx.clip();
  drawEmblem(ctx, logo, bx, by - 2, r * 1.78, r * 1.3);
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(bx, by, r - 2, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(239, 91, 58, 0.34)';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();
}

function gateAttendeeText(typeText, names, lang) {
  const type = String(typeText || '').trim();
  if (!names.length) return type;
  const build = (list) => {
    const rest = names.length - list.length;
    const base = list.join(', ');
    if (lang === 'ko') return rest > 0 ? `${base} 외 ${rest}명` : base;
    return rest > 0 ? `${base} +${rest}` : base;
  };
  let kept = names.slice(0, 3);
  let part = build(kept);
  while (kept.length > 1 && (type ? `${type} · ${part}` : part).length > 42) {
    kept = kept.slice(0, -1);
    part = build(kept);
  }
  return type ? `${type} · ${part}` : part;
}

function drawGateFrame(ctx) {
  const t = 16;
  ctx.save();
  const fg = ctx.createLinearGradient(0, 0, W, H);
  fg.addColorStop(0, '#f2895f');
  fg.addColorStop(0.5, '#ef5b3a');
  fg.addColorStop(1, '#d94a2b');
  ctx.strokeStyle = fg;
  ctx.lineWidth = t;
  ctx.strokeRect(t / 2, t / 2, W - t, H - t);
  ctx.strokeStyle = 'rgba(239, 91, 58, 0.2)';
  ctx.lineWidth = 2;
  ctx.strokeRect(t + 7, t + 7, W - 2 * t - 14, H - 2 * t - 14);
  ctx.restore();
}

async function drawGateCard(canvas, { run, members, lang, t }) {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!run) return;
  const cx = W / 2;

  const dist = Number(run.distance_mi);
  const hasDist = run.distance_mi != null && Number.isFinite(dist) && dist > 0;
  const dur = Number(run.duration_sec);
  const hasDur = run.duration_sec != null && Number.isFinite(dur) && dur > 0;
  const pace = hasDist && hasDur ? paceSec(dist, dur) : null;
  const typeText = typeLabel(run.run_type, t) || '';
  const dateText = formatRunDate(run.run_date, lang);
  const names = attendeeNames(run, members);
  const head = gateHeadline(run, hasDist, dist);

  ctx.save();
  const headM = measureGateHeadline(ctx, head);
  ctx.restore();

  const photos = Array.isArray(run.photos) ? run.photos.filter(Boolean) : [];
  const [logo, photo] = await Promise.all([
    loadImage(asset('icons/logo-full.png')),
    loadBestPhoto(photos),
  ]);

  // ---- Backdrop: warm cream with soft club washes ----
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#fcf9f3');
  bg.addColorStop(0.55, '#f9f7f2');
  bg.addColorStop(1, '#f1ece1');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const wash = (wx, wy, r, rgb, a) => {
    const rg = ctx.createRadialGradient(wx, wy, 0, wx, wy, r);
    rg.addColorStop(0, `rgba(${rgb}, ${a})`);
    rg.addColorStop(0.6, `rgba(${rgb}, ${a * 0.35})`);
    rg.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, W, H);
  };
  wash(1010, 80, 520, '239, 91, 58', 0.2);
  wash(60, 1320, 520, '31, 77, 59', 0.13);
  wash(W / 2, H / 2, 760, '255, 255, 255', 0.5);

  // ---- Photo (or sunrise emblem) inside the arch opening ----
  if (photo) drawGatePhoto(ctx, cx, photo);
  else drawGateFallback(ctx, cx, logo);

  // ---- Arch gantry ----
  drawGateArch(ctx, cx);

  // ---- Confetti floating in the open corners ----
  drawConfetti(ctx, buildGateConfetti(cx, headM.w));

  // ---- LED race clock ----
  const fallbackClock = hasDist ? `${fmtMiles(dist)} MI` : 'FINISH';
  drawLedClock(ctx, cx, GATE_CLOCK.top, GATE_CLOCK.w, GATE_CLOCK.h, hasDur ? fmtDuration(dur) : null, fallbackClock);

  // ---- Headline ----
  drawGateHeadline(ctx, cx, head);

  // ---- Race-result strip ----
  drawGateResultStrip(ctx, cx, { pace, hasDist, dist, dateText, typeText, lang });

  // ---- Emblem badge on the seam ----
  drawGateBadge(ctx, logo);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  // ---- Run type / attendees line ----
  const att = gateAttendeeText(typeText, names, lang);
  if (att) {
    ctx.save();
    ctx.fillStyle = GATE.INK_SOFT;
    ctx.font = `650 28px ${GATE_FONT}`;
    ctx.fillText(ellipsize(ctx, att, 900), cx, GATE_ATTENDEES_Y);
    ctx.restore();
  }

  // ---- Tagline ----
  ctx.save();
  ctx.fillStyle = GATE.FAINT;
  ctx.font = `600 24px ${GATE_FONT}`;
  ctx.fillText(lang === 'ko' ? 'OC 하프 마라톤 · 2027년 5월 2일' : 'OC Half Marathon · May 2, 2027', cx, GATE_TAGLINE_Y);
  ctx.restore();

  // ---- Poster frame ----
  drawGateFrame(ctx);
}

async function drawCard(canvas, opts) {
  if (opts && opts.style === 'clean') return drawCleanCard(canvas, opts);
  return drawGateCard(canvas, opts);
}

async function drawCleanCard(canvas, { run, members, lang, t }) {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!run) return;

  // ---- Backdrop: soft colour washes over an ice-white gradient ----
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#f9fbfd');
  g.addColorStop(1, '#e7edf5');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  const wash = (cx, cy, r, rgb) => {
    const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    rg.addColorStop(0, `rgba(${rgb}, 0.34)`);
    rg.addColorStop(0.55, `rgba(${rgb}, 0.12)`);
    rg.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, W, H);
  };
  wash(W - 40, 20, 560, '239, 91, 58');
  wash(-20, H, 620, '31, 77, 59');
  wash(W * 0.5, H * 0.5, 700, '255, 255, 255');

  // ---- White card ----
  ctx.save();
  ctx.shadowColor = 'rgba(31, 41, 55, 0.16)';
  ctx.shadowBlur = 46;
  ctx.shadowOffsetY = 18;
  roundRectPath(ctx, CARD.x, CARD.y, CARD.w, CARD.h, CARD.r);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();

  // ---- Accent ribbon ----
  ctx.save();
  roundRectPath(ctx, CARD.x, CARD.y, CARD.w, CARD.h, CARD.r);
  ctx.clip();
  const rg = ctx.createLinearGradient(CARD.x, 0, CARD.x + CARD.w, 0);
  rg.addColorStop(0, '#ef5b3a');
  rg.addColorStop(0.55, '#f2895f');
  rg.addColorStop(1, '#1f4d3b');
  ctx.fillStyle = rg;
  ctx.fillRect(CARD.x, CARD.y, CARD.w, 18);
  ctx.restore();

  // ---- Images (best-effort; a failed photo falls back to the brand hero) ----
  const photos = Array.isArray(run.photos) ? run.photos.filter(Boolean) : [];
  const [logo, photo] = await Promise.all([
    loadImage(asset('icons/logo-full.png')),
    loadBestPhoto(photos),
  ]);

  if (photo) drawPhotoHero(ctx, photo, logo);
  else drawBrandHero(ctx, logo);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  // ---- Data ----
  const dist = Number(run.distance_mi);
  const hasDist = run.distance_mi != null && Number.isFinite(dist) && dist > 0;
  const dur = Number(run.duration_sec);
  const hasDur = run.duration_sec != null && Number.isFinite(dur) && dur > 0;
  const pace = hasDist && hasDur ? paceSec(dist, dur) : null;

  const meta = TYPE_META[run.run_type] || TYPE_META['Regular Run'];
  const typeText = String(typeLabel(run.run_type, t) || '').toUpperCase();
  const dateText = formatRunDate(run.run_date, lang);

  const names = attendeeNames(run, members);
  const attendeeText = buildAttendeeText(names, lang);

  const blocks = [];

  // Club name — spaced caps
  blocks.push({
    h: 34,
    draw: (y) => {
      ctx.fillStyle = MUTED;
      ctx.font = `700 26px ${FONT}`;
      drawSpacedText(ctx, 'LOMA LINDA RUNNING CLUB', W / 2, y + 26, 4.5);
    },
  });

  // Run type pill + date
  blocks.push({
    h: 48,
    draw: (y) => {
      ctx.font = `800 24px ${FONT}`;
      const pillH = 46;
      const padX = 24;
      const pillW = ctx.measureText(typeText).width + padX * 2;
      ctx.font = `800 35px ${FONT}`;
      const dateW = ctx.measureText(dateText).width;
      const gap = 18;
      const total = pillW + gap + dateW;
      const x0 = (W - total) / 2;
      const pillY = y + (48 - pillH) / 2;

      roundRectPath(ctx, x0, pillY, pillW, pillH, pillH / 2);
      ctx.fillStyle = meta.bg;
      ctx.fill();

      ctx.save();
      ctx.fillStyle = meta.fg;
      ctx.font = `800 24px ${FONT}`;
      ctx.textBaseline = 'middle';
      drawSpacedText(ctx, typeText, x0 + pillW / 2, pillY + pillH / 2 + 1, 1.2);
      ctx.restore();

      ctx.save();
      ctx.fillStyle = INK;
      ctx.font = `800 35px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText(dateText, x0 + pillW + gap, y + 36);
      ctx.restore();
    },
  });

  // Title (optional)
  if (run.title && String(run.title).trim()) {
    blocks.push({
      h: 56,
      draw: (y) => {
        ctx.fillStyle = INK;
        ctx.font = `800 46px ${FONT}`;
        ctx.fillText(ellipsize(ctx, run.title, 840), W / 2, y + 42);
      },
    });
  }

  // Huge distance
  if (hasDist) {
    const dStr = fmtMiles(dist);
    blocks.push({
      h: 136,
      draw: (y) => {
        let fs = 162;
        ctx.font = `800 ${fs}px ${FONT}`;
        while (ctx.measureText(dStr).width > 540 && fs > 88) {
          fs -= 6;
          ctx.font = `800 ${fs}px ${FONT}`;
        }
        const dW = ctx.measureText(dStr).width;
        const us = Math.round(fs * 0.36);
        ctx.font = `800 ${us}px ${FONT}`;
        const unit = ' mi';
        const uW = ctx.measureText(unit).width;
        const startX = (W - (dW + uW)) / 2;
        const baseline = y + 136 - 14;

        ctx.save();
        ctx.textAlign = 'left';
        ctx.fillStyle = ORANGE;
        ctx.font = `800 ${fs}px ${FONT}`;
        ctx.fillText(dStr, startX, baseline);
        ctx.fillStyle = INK;
        ctx.font = `800 ${us}px ${FONT}`;
        ctx.fillText(unit, startX + dW, baseline);
        ctx.restore();
      },
    });
  }

  // TIME / PACE boxes (only for values that exist; single box centers)
  if (hasDur) {
    const items = [];
    items.push({ label: lang === 'ko' ? '시간' : 'TIME', value: fmtDuration(dur) });
    if (pace != null) items.push({ label: lang === 'ko' ? '페이스' : 'PACE', value: `${fmtDuration(pace)} /mi` });
    const boxW = 380;
    const boxH = 126;
    const gapX = 24;
    const totalW = items.length * boxW + (items.length - 1) * gapX;
    const startX = (W - totalW) / 2;

    blocks.push({
      h: boxH,
      draw: (y) => {
        items.forEach((item, i) => {
          const bx = startX + i * (boxW + gapX);
          roundRectPath(ctx, bx, y, boxW, boxH, 28);
          const bg = ctx.createLinearGradient(0, y, 0, y + boxH);
          bg.addColorStop(0, '#f5f8fb');
          bg.addColorStop(1, '#eaeff5');
          ctx.fillStyle = bg;
          ctx.fill();
          ctx.save();
          roundRectPath(ctx, bx + 1, y + 1, boxW - 2, boxH - 2, 27);
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.restore();

          ctx.save();
          ctx.fillStyle = MUTED_SOFT;
          ctx.font = `800 21px ${FONT}`;
          ctx.textBaseline = 'middle';
          drawSpacedText(ctx, item.label, bx + boxW / 2, y + 34, 2.2);
          ctx.restore();

          ctx.save();
          ctx.fillStyle = INK;
          const vLen = item.value.length;
          ctx.font = `800 ${vLen > 9 ? 48 : 58}px ${FONT}`;
          ctx.textBaseline = 'middle';
          ctx.fillText(ellipsize(ctx, item.value, boxW - 36), bx + boxW / 2, y + 84);
          ctx.restore();
        });
      },
    });
  }

  // Location
  if (run.location && String(run.location).trim()) {
    blocks.push({
      h: 36,
      draw: (y) => {
        ctx.font = `600 30px ${FONT}`;
        const text = ellipsize(ctx, run.location, 740);
        const tw = ctx.measureText(text).width;
        const iconW = 22;
        const gap = 10;
        const x0 = (W - (iconW + gap + tw)) / 2;
        drawPin(ctx, x0 + iconW / 2, y + 17, 22, ORANGE);
        ctx.save();
        ctx.fillStyle = INK_SOFT;
        ctx.textAlign = 'left';
        ctx.fillText(text, x0 + iconW + gap, y + 28);
        ctx.restore();
      },
    });
  }

  // Attendees (wrapped, max 2 lines)
  if (attendeeText) {
    ctx.font = `600 30px ${FONT}`;
    const lines = wrapLines(ctx, attendeeText, 800, 2);
    blocks.push({
      h: 28 + (lines.length - 1) * 38 + 8,
      draw: (y) => {
        ctx.fillStyle = INK_SOFT;
        ctx.font = `600 30px ${FONT}`;
        lines.forEach((ln, i) => ctx.fillText(ln, W / 2, y + 28 + i * 38));
      },
    });
  }

  // Short notes quote (optional)
  if (run.notes && String(run.notes).trim()) {
    const raw = String(run.notes).replace(/\s+/g, ' ').trim();
    blocks.push({
      h: 38,
      draw: (y) => {
        ctx.fillStyle = MUTED_SOFT;
        ctx.font = `500 28px ${FONT}`;
        ctx.fillText(ellipsize(ctx, `“${raw}”`, 800), W / 2, y + 28);
      },
    });
  }

  const flowTop = photo ? HERO.y + HERO.h + BADGE_R + 18 : HERO.y + HERO.h + 36;
  layoutBlocks(ctx, blocks, flowTop, CONTENT_BOTTOM);

  // ---- Bottom ornament + tagline ----
  const og = ctx.createLinearGradient(W / 2 - 48, 0, W / 2 + 48, 0);
  og.addColorStop(0, '#ef5b3a');
  og.addColorStop(1, '#1f4d3b');
  roundRectPath(ctx, W / 2 - 48, ORNAMENT_Y, 96, 5, 2.5);
  ctx.fillStyle = og;
  ctx.fill();

  ctx.fillStyle = FAINT;
  ctx.font = `600 26px ${FONT}`;
  ctx.fillText(
    lang === 'ko' ? 'OC 하프 마라톤 · 2027년 5월 2일' : 'OC Half Marathon · May 2, 2027',
    W / 2,
    TAGLINE_Y
  );
}

export default function GroupFinishCard({ open, run, members = [], t, lang, onClose, showToast }) {
  const canvasRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [canShare, setCanShare] = useState(false);
  const [style, setStyle] = useState('gate');

  useEffect(() => {
    if (!open || !run || !canvasRef.current) return undefined;
    let cancelled = false;
    setReady(false);
    drawCard(canvasRef.current, { run, members, lang, t, style })
      .then(() => {
        if (!cancelled) setReady(true);
      })
      .catch((e) => {
        console.error(e);
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [open, run, members, lang, t, style]);

  useEffect(() => {
    let shareOk = false;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof navigator.canShare === 'function') {
        const f = new File([new Blob(['x'], { type: 'image/png' })], 'card.png', { type: 'image/png' });
        shareOk = navigator.canShare({ files: [f] });
      }
    } catch (e) {
      shareOk = false;
    }
    setCanShare(shareOk);
  }, []);

  const getBlob = () =>
    new Promise((resolve, reject) => {
      if (!canvasRef.current) return resolve(null);
      try {
        canvasRef.current.toBlob((b) => resolve(b), 'image/png');
      } catch (e) {
        reject(e);
      }
      return undefined;
    });

  const styleSlug = style === 'clean' ? 'finish' : 'gate';
  const fileName = run && run.run_date ? `llrc-group-${styleSlug}-${run.run_date}.png` : `llrc-group-${styleSlug}.png`;

  const download = async () => {
    setBusy(true);
    try {
      const blob = await getBlob();
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
      showToast && showToast(t('finish.done'));
    } catch (e) {
      console.error(e);
      showToast && showToast(t('common.error'));
    } finally {
      setBusy(false);
    }
  };

  const share = async () => {
    try {
      const blob = await getBlob();
      if (!blob) return;
      const file = new File([blob], fileName, { type: 'image/png' });
      const bits = [formatRunDate(run?.run_date, lang)];
      const dist = Number(run?.distance_mi);
      if (run?.distance_mi != null && Number.isFinite(dist) && dist > 0) bits.push(`${fmtMiles(dist)} mi`);
      bits.push('Loma Linda Running Club');
      await navigator.share({
        files: [file],
        title: t('finish.groupTitle'),
        text: bits.join(' · '),
      });
    } catch (e) {
      if (e && e.name !== 'AbortError') console.error(e);
    }
  };

  return (
    <Modal
      open={open}
      title={t('finish.groupTitle')}
      onClose={onClose}
      wide
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            {t('common.close')}
          </button>
          {canShare ? (
            <button type="button" className="btn btn-ghost" onClick={share} disabled={!ready}>
              <Icon name="share" size={15} /> {t('finish.share')}
            </button>
          ) : null}
          <button type="button" className="btn btn-primary" onClick={download} disabled={!ready || busy}>
            <Icon name="download" size={15} /> {t('finish.download')}
          </button>
        </>
      }
    >
      <div className="finish-wrap">
        <Segmented
          className="finish-style-toggle"
          ariaLabel={t('finish.styleLabel')}
          value={style}
          onChange={setStyle}
          options={[
            { value: 'gate', label: `🏁 ${t('finish.styleGate')}` },
            { value: 'clean', label: t('finish.styleClean') },
          ]}
        />
        <canvas ref={canvasRef} className="finish-canvas" aria-label={t('finish.groupTitle')} />
        <p className="muted small finish-hint">{t('finish.groupHint')}</p>
      </div>
    </Modal>
  );
}
