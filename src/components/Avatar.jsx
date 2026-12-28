import React from 'react';
import { normalizeAvatar, getVariant, variantAssets } from '../lib/avatar';

// Runner avatar: transparent PNG illustration + background color +
// two multiply-blended tint layers masked to the top and pants clothing.
export default function Avatar({ avatar, size = 'md', className = '', alt = '', bare = false }) {
  const norm = normalizeAvatar(avatar);
  const variant = getVariant(norm);
  const assets = variantAssets(variant);
  return (
    <div
      className={`avatar avatar-${size} ${bare ? 'avatar-bare' : ''} ${className}`}
      style={{ backgroundColor: bare ? 'transparent' : norm.bg_color || '#ffffff' }}
      role={alt ? 'img' : undefined}
      aria-label={alt || undefined}
    >
      <img className="avatar-img" src={assets.image} alt="" draggable="false" loading="lazy" />
      <div
        className="avatar-tint"
        style={{
          backgroundColor: norm.top_color || '#e53935',
          WebkitMaskImage: `url(${assets.topMask})`,
          maskImage: `url(${assets.topMask})`,
        }}
      />
      <div
        className="avatar-tint"
        style={{
          backgroundColor: norm.pants_color || '#1c1c1e',
          WebkitMaskImage: `url(${assets.pantsMask})`,
          maskImage: `url(${assets.pantsMask})`,
        }}
      />
    </div>
  );
}
