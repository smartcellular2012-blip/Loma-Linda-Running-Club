import React from 'react';
import Avatar from './Avatar';
import Icon from './Icon';
import { Segmented } from './ui';
import {
  TOP_COLORS,
  PANTS_COLORS,
  BG_COLORS,
  CHARACTER_COUNT,
  DEFAULT_HAIR,
  hairstylesFor,
  buildVariant,
  normalizeAvatar,
  variantName,
  colorName,
  nearestColor,
} from '../lib/avatar';

function isLightColor(hex) {
  const h = String(hex || '').replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return true;
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return r * 0.299 + g * 0.587 + b * 0.114 > 165;
}

function Swatches({ palette, valueHex, onPick, lang, labelKey, t }) {
  const nearest = nearestColor(palette, valueHex);
  return (
    <div className="swatch-block">
      <div className="swatch-head">
        <span className="field-label">{t(labelKey)}</span>
        <span className="swatch-current">{colorName(valueHex, lang)}</span>
      </div>
      <div
        className="swatches"
        role="group"
        aria-label={t(labelKey)}
        style={palette.length <= 12 ? { '--sw-cols': palette.length } : undefined}
      >
        {palette.map((c) => {
          const active = nearest.key === c.key;
          const label = lang === 'ko' ? c.ko : c.en;
          return (
            <button
              key={c.key}
              type="button"
              className={`swatch ${active ? 'is-active' : ''}`}
              style={{ '--sw-color': c.hex }}
              title={label}
              aria-label={label}
              aria-pressed={active}
              onClick={() => onPick(c.hex)}
            >
              {active ? (
                <Icon name="check" size={13} strokeWidth={2.6} className={isLightColor(c.hex) ? 'swatch-check-dark' : 'swatch-check-light'} />
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function CharacterCustomizer({ value, onChange, t, lang }) {
  const av = normalizeAvatar(value);
  const hairstyles = hairstylesFor(av.gender);
  const current = buildVariant(av.gender, av.variant, av.hair);

  const set = (patch) => onChange({ ...av, ...patch });

  // Switching gender keeps the character number (1-3, clamped) and resets the
  // hairstyle to the new gender's default.
  const setGender = (gender) => {
    const variant = Math.min(CHARACTER_COUNT, Math.max(1, av.variant));
    set({ gender, variant, hair: DEFAULT_HAIR[gender] });
  };

  // Character (person) and hairstyle are independent: changing one keeps the
  // other selected.
  const setVariant = (i) => set({ variant: i + 1 });
  const setHair = (hairId) => set({ hair: hairId });

  return (
    <div className="customizer">
      <div className="customizer-preview">
        <Avatar avatar={av} size="hero" alt={t('common.preview')} />
        <div className="customizer-preview-name">{variantName(current, lang)}</div>
      </div>

      <div className="customizer-controls">
        <div className="customizer-field">
          <span className="field-label">{t('avatar.gender')}</span>
          <Segmented
            options={[
              { value: 'female', label: t('avatar.female') },
              { value: 'male', label: t('avatar.male') },
            ]}
            value={av.gender}
            onChange={setGender}
            ariaLabel={t('avatar.gender')}
          />
        </div>

        <div className="customizer-field">
          <span className="field-label">{t('avatar.variant')}</span>
          <div className="variant-grid">
            {Array.from({ length: CHARACTER_COUNT }, (_, i) => {
              const selected = av.variant === i + 1;
              return (
                <button
                  key={`${av.gender}-${i + 1}`}
                  type="button"
                  className={`variant-card ${selected ? 'is-selected' : ''}`}
                  onClick={() => setVariant(i)}
                  aria-pressed={selected}
                  title={t('avatar.variantN', { n: i + 1 })}
                >
                  <Avatar avatar={{ ...av, variant: i + 1 }} size="variant" />
                  <span className="variant-card-label">
                    {selected ? `✓ ${t('common.selected')}` : t('avatar.variantN', { n: i + 1 })}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="customizer-field">
          <span className="field-label">{t('avatar.hair')}</span>
          <div className="chip-row">
            {hairstyles.map((h) => {
              const selected = av.hair === h.id;
              return (
                <button
                  key={h.id}
                  type="button"
                  className={`chip ${selected ? 'is-active' : ''}`}
                  onClick={() => setHair(h.id)}
                  aria-pressed={selected}
                >
                  {variantName(buildVariant(av.gender, av.variant, h.id), lang)}
                </button>
              );
            })}
          </div>
        </div>

        <Swatches palette={TOP_COLORS} valueHex={av.top_color} onPick={(hex) => set({ top_color: hex })} lang={lang} labelKey="avatar.topColor" t={t} />
        <Swatches palette={PANTS_COLORS} valueHex={av.pants_color} onPick={(hex) => set({ pants_color: hex })} lang={lang} labelKey="avatar.pantsColor" t={t} />
        <Swatches palette={BG_COLORS} valueHex={av.bg_color} onPick={(hex) => set({ bg_color: hex })} lang={lang} labelKey="avatar.bgColor" t={t} />
      </div>
    </div>
  );
}
