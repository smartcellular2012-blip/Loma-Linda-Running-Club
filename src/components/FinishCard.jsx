import React, { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { Modal, Segmented } from './ui';
import { fmtDuration, fmtMiles } from '../lib/logic';
import {
  drawPersonalFinishCard,
  readFinishStyle,
  writeFinishStyle,
} from '../lib/finishCardDraw';

// Personal Run Finish Card modal (v28): 3 selectable designs —
// Track Oval / Editorial (Sunrise) / Minimal Light. The chosen design is
// remembered in localStorage and becomes the default next time.
const STYLE_SLUG = { track: 'track', editorial: 'editorial', minimal: 'minimal' };

export default function FinishCard({ open, run, runner, t, lang, onClose, showToast }) {
  const canvasRef = useRef(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [canShare, setCanShare] = useState(false);
  const [style, setStyle] = useState(() => readFinishStyle());
  const [photoSource, setPhotoSource] = useState('sunrise');

  // Reset the banner source to Sunrise whenever a different run opens.
  useEffect(() => {
    if (open) setPhotoSource('sunrise');
  }, [open, run && run.id]);

  const changeStyle = (next) => {
    setStyle(next);
    writeFinishStyle(next);
  };

  useEffect(() => {
    if (!open || !run || !canvasRef.current) return undefined;
    let cancelled = false;
    setReady(false);
    drawPersonalFinishCard(canvasRef.current, { run, runner, lang, design: style, photoSource })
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
  }, [open, run, runner, lang, style, photoSource]);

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

  const styleSlug = STYLE_SLUG[style] || style;
  const fileName =
    run && runner
      ? `llrc-finish-${styleSlug}-${String(runner.name).replace(/\s+/g, '-')}-${run.run_date}.png`
      : `llrc-finish-${styleSlug}.png`;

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
        <Segmented
          className="finish-style-toggle finish-design-toggle"
          ariaLabel={t('finish.styleLabel')}
          value={style}
          onChange={changeStyle}
          options={[
            { value: 'track', label: t('finish.styleTrack') },
            { value: 'editorial', label: t('finish.styleEditorial') },
            { value: 'minimal', label: t('finish.styleMinimal') },
          ]}
        />
        {style === 'editorial' && run && run.photo_url ? (
          <Segmented
            className="finish-style-toggle finish-banner-toggle"
            small
            ariaLabel={t('finish.bannerLabel')}
            value={photoSource}
            onChange={setPhotoSource}
            options={[
              { value: 'sunrise', label: t('finish.bannerSunrise') },
              { value: 'run', label: t('finish.bannerRunPhoto') },
            ]}
          />
        ) : null}
        <canvas ref={canvasRef} className="finish-canvas" aria-label={t('finish.title')} />
        <p className="muted small finish-hint">{t('finish.hint')}</p>
      </div>
    </Modal>
  );
}
