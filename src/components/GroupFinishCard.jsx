import React, { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { Modal } from './ui';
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
    if (crossOrigin) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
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
function drawCover(ctx, img, x, y, w, h) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;
  const scale = Math.max(w / iw, h / ih);
  const sw = w / scale;
  const sh = h / scale;
  const sx = (iw - sw) / 2;
  const sy = (ih - sh) * 0.42;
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

async function drawCard(canvas, { run, members, lang, t }) {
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

  useEffect(() => {
    if (!open || !run || !canvasRef.current) return undefined;
    let cancelled = false;
    setReady(false);
    drawCard(canvasRef.current, { run, members, lang, t })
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
  }, [open, run, members, lang, t]);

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

  const fileName = run && run.run_date ? `llrc-group-finish-${run.run_date}.png` : 'llrc-group-finish.png';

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
        <canvas ref={canvasRef} className="finish-canvas" aria-label={t('finish.groupTitle')} />
        <p className="muted small finish-hint">{t('finish.groupHint')}</p>
      </div>
    </Modal>
  );
}
