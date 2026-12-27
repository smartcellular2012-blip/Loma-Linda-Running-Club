import React, { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { Modal } from './ui';
import { asset } from '../lib/asset';
import { fmtDateFull, fmtDuration, fmtMiles, fmtPace, trimNum } from '../lib/logic';

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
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

const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", "Noto Sans KR", Arial, sans-serif';

async function drawCard(canvas, { run, runner, lang }) {
  const W = 1080;
  const H = 1350;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Background
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#f9fbfd');
  g.addColorStop(1, '#e7edf5');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Decorative shapes
  ctx.fillStyle = 'rgba(239, 91, 58, 0.14)';
  ctx.beginPath();
  ctx.arc(W - 20, 30, 380, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(31, 77, 59, 0.10)';
  ctx.beginPath();
  ctx.arc(-40, H - 30, 420, 0, Math.PI * 2);
  ctx.fill();

  // Main white card
  ctx.save();
  ctx.shadowColor = 'rgba(31, 41, 55, 0.16)';
  ctx.shadowBlur = 46;
  ctx.shadowOffsetY = 18;
  roundRectPath(ctx, 64, 64, W - 128, H - 128, 56);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();

  // Accent ribbon at the top of the card
  ctx.save();
  roundRectPath(ctx, 64, 64, W - 128, H - 128, 56);
  ctx.clip();
  const rg = ctx.createLinearGradient(64, 0, W - 64, 0);
  rg.addColorStop(0, '#ef5b3a');
  rg.addColorStop(0.55, '#f2895f');
  rg.addColorStop(1, '#1f4d3b');
  ctx.fillStyle = rg;
  ctx.fillRect(64, 64, W - 128, 18);
  ctx.restore();

  // Club logo
  const logo = await loadImage(asset('icons/logo-full.png'));
  if (logo) {
    const lw = 320;
    ctx.drawImage(logo, (W - lw) / 2, 112, lw, lw);
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  // Club name label
  ctx.fillStyle = '#7a8797';
  ctx.font = `700 30px ${FONT}`;
  ctx.fillText('LOMA LINDA RUNNING CLUB', W / 2, 494);

  // Runner name
  ctx.fillStyle = '#1f2a37';
  ctx.font = `800 68px ${FONT}`;
  ctx.fillText(String(runner.name || ''), W / 2, 580);

  // Distance
  const dStr = fmtMiles(run.distance_mi);
  ctx.font = `800 200px ${FONT}`;
  const dW = ctx.measureText(dStr).width;
  ctx.font = `800 64px ${FONT}`;
  const uW = ctx.measureText(' mi').width;
  const startX = (W - (dW + uW)) / 2;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ef5b3a';
  ctx.font = `800 200px ${FONT}`;
  ctx.fillText(dStr, startX, 800);
  ctx.font = `800 64px ${FONT}`;
  ctx.fillStyle = '#1f2a37';
  ctx.fillText(' mi', startX + dW, 800);
  ctx.textAlign = 'center';

  // Time & pace boxes
  const boxes = [
    { label: lang === 'ko' ? '시간' : 'TIME', value: fmtDuration(run.duration_sec), x: 148, color: '#1f2a37' },
    { label: lang === 'ko' ? '페이스' : 'PACE', value: `${fmtPace(run.distance_mi, run.duration_sec)} /mi`, x: 552, color: '#1f2a37' },
  ];
  for (const b of boxes) {
    roundRectPath(ctx, b.x, 880, 380, 176, 30);
    ctx.fillStyle = '#f2f5f9';
    ctx.fill();
    ctx.fillStyle = '#8792a2';
    ctx.font = `700 26px ${FONT}`;
    ctx.fillText(b.label, b.x + 190, 928);
    ctx.fillStyle = b.color;
    ctx.font = `800 ${b.value.length > 9 ? 56 : 68}px ${FONT}`;
    ctx.fillText(b.value, b.x + 190, 1012);
  }

  // Date
  ctx.fillStyle = '#556376';
  ctx.font = `700 40px ${FONT}`;
  ctx.fillText(fmtDateFull(run.run_date, lang), W / 2, 1140);

  // Note
  if (run.note) {
    ctx.fillStyle = '#8792a2';
    ctx.font = `500 32px ${FONT}`;
    const note = run.note.length > 40 ? `${run.note.slice(0, 40)}…` : run.note;
    ctx.fillText(`“${note}”`, W / 2, 1196);
  }

  // Bottom tagline
  ctx.fillStyle = '#a3adb9';
  ctx.font = `600 28px ${FONT}`;
  ctx.fillText(
    lang === 'ko' ? 'OC 하프 마라톤 · 2027년 5월 2일' : 'OC Half Marathon · May 2, 2027',
    W / 2,
    run.note ? 1250 : 1216
  );
}

export default function FinishCard({ open, run, runner, t, lang, onClose, showToast }) {
  const canvasRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [canShare, setCanShare] = useState(false);

  useEffect(() => {
    if (!open || !run || !canvasRef.current) return undefined;
    let cancelled = false;
    setReady(false);
    drawCard(canvasRef.current, { run, runner, lang })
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
  }, [open, run, runner, lang]);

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
    new Promise((resolve) => {
      if (!canvasRef.current) return resolve(null);
      canvasRef.current.toBlob((b) => resolve(b), 'image/png');
    });

  const fileName = run && runner ? `llrc-finish-${String(runner.name).replace(/\s+/g, '-')}-${run.run_date}.png` : 'llrc-finish.png';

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
      await navigator.share({
        files: [file],
        title: t('finish.title'),
        text: `${runner?.name || ''} · ${fmtMiles(run?.distance_mi)} mi · ${fmtDuration(run?.duration_sec)} · Loma Linda Running Club`,
      });
    } catch (e) {
      if (e && e.name !== 'AbortError') console.error(e);
    }
  };

  return (
    <Modal
      open={open}
      title={t('finish.title')}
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
        <canvas ref={canvasRef} className="finish-canvas" aria-label={t('finish.title')} />
        <p className="muted small finish-hint">{t('finish.hint')}</p>
      </div>
    </Modal>
  );
}
