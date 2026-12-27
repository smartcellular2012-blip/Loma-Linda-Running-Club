import React from 'react';

export function safeHttpUrl(url) {
  const s = String(url || '').trim();
  if (!s) return '';
  return /^https?:\/\//i.test(s) ? s : '';
}

export function AdBanner({ ad, t }) {
  const link = safeHttpUrl(ad.link_url);
  const img = safeHttpUrl(ad.image_url);
  const cta = String(ad.cta_label || '').trim() || t('admin.ctaDefault');

  const inner = (
    <>
      {img ? <img className="ad-img" src={img} alt="" loading="lazy" /> : null}
      <div className="ad-body">
        <div className="ad-title-row">
          <span className="ad-badge">{t('admin.adBadge')}</span>
          <span className="ad-title">{ad.title}</span>
        </div>
        {ad.description ? <p className="ad-desc">{ad.description}</p> : null}
        {link ? <span className="ad-cta">{cta} →</span> : null}
      </div>
    </>
  );

  return (
    <div className="ad-card">
      {link ? (
        <a className="ad-link" href={link} target="_blank" rel="noopener noreferrer">
          {inner}
        </a>
      ) : (
        <div className="ad-link">{inner}</div>
      )}
    </div>
  );
}

export function AdsForPlacement({ ads, placement, t }) {
  const list = (ads || []).filter(
    (a) => a && a.is_active && a.placement === placement && String(a.title || '').trim()
  );
  if (!list.length) return null;
  return (
    <div className="ads-stack">
      {list.map((ad) => (
        <AdBanner key={ad.id} ad={ad} t={t} />
      ))}
    </div>
  );
}
