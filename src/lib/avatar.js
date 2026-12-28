import { asset } from './asset';

// 11 outfit colors (used for both top and pants)
export const TOP_COLORS = [
  { key: 'red', hex: '#e53935', en: 'Red', ko: '빨강' },
  { key: 'yellow', hex: '#fbc02d', en: 'Yellow', ko: '노랑' },
  { key: 'white', hex: '#ffffff', en: 'White', ko: '흰색' },
  { key: 'black', hex: '#1c1c1e', en: 'Black', ko: '검정' },
  { key: 'neon-green', hex: '#8ef000', en: 'Neon green', ko: '네온 그린' },
  { key: 'pink', hex: '#ff8fc7', en: 'Pink', ko: '핑크' },
  { key: 'purple', hex: '#9b59d0', en: 'Purple', ko: '퍼플' },
  { key: 'blue', hex: '#3b82f6', en: 'Blue', ko: '파랑' },
  { key: 'navy', hex: '#1e3a5f', en: 'Navy', ko: '네이비' },
  { key: 'orange', hex: '#f57c00', en: 'Orange', ko: '주황' },
  { key: 'burgundy', hex: '#7f1d3a', en: 'Burgundy', ko: '자주색' },
];

export const PANTS_COLORS = TOP_COLORS;

// 30 pastel / neutral background colors
export const BG_COLORS = [
  { key: 'white', hex: '#ffffff', en: 'White', ko: '화이트' },
  { key: 'ivory', hex: '#fffbea', en: 'Ivory', ko: '아이보리' },
  { key: 'blush-pink', hex: '#fde2e4', en: 'Blush pink', ko: '블러시 핑크' },
  { key: 'baby-pink', hex: '#ffd6e8', en: 'Baby pink', ko: '베이비 핑크' },
  { key: 'rose-pink', hex: '#ffc2d1', en: 'Rose pink', ko: '로즈 핑크' },
  { key: 'soft-coral', hex: '#ffd5c8', en: 'Soft coral', ko: '소프트 코랄' },
  { key: 'peach', hex: '#ffe0c2', en: 'Peach', ko: '피치' },
  { key: 'apricot', hex: '#ffd8a8', en: 'Apricot', ko: '애프리콧' },
  { key: 'sunset-orange', hex: '#ffc078', en: 'Sunset orange', ko: '선셋 오렌지' },
  { key: 'cream', hex: '#fff4d6', en: 'Cream', ko: '크림' },
  { key: 'butter-yellow', hex: '#fff3b0', en: 'Butter yellow', ko: '버터 옐로우' },
  { key: 'lemon', hex: '#fff59d', en: 'Lemon', ko: '레몬' },
  { key: 'pastel-lime', hex: '#e6f9b8', en: 'Pastel lime', ko: '파스텔 라임' },
  { key: 'mint', hex: '#d6f5e3', en: 'Mint', ko: '민트' },
  { key: 'sage', hex: '#dbe8d4', en: 'Sage', ko: '세이지' },
  { key: 'soft-olive', hex: '#dfe3c4', en: 'Soft olive', ko: '소프트 올리브' },
  { key: 'soft-teal', hex: '#c9ecec', en: 'Soft teal', ko: '소프트 틸' },
  { key: 'aqua', hex: '#c8f1f5', en: 'Aqua', ko: '아쿠아' },
  { key: 'sky-blue', hex: '#d6ecff', en: 'Sky blue', ko: '스카이 블루' },
  { key: 'baby-blue', hex: '#cfe3ff', en: 'Baby blue', ko: '베이비 블루' },
  { key: 'periwinkle', hex: '#d6dcff', en: 'Periwinkle', ko: '페리윙클' },
  { key: 'lavender', hex: '#e4d6ff', en: 'Lavender', ko: '라벤더' },
  { key: 'lilac', hex: '#efd6ff', en: 'Lilac', ko: '라일락' },
  { key: 'soft-violet', hex: '#e6d0f5', en: 'Soft violet', ko: '소프트 바이올렛' },
  { key: 'mauve', hex: '#e8d0da', en: 'Mauve', ko: '모브' },
  { key: 'sand', hex: '#f3e3c3', en: 'Sand', ko: '샌드' },
  { key: 'beige', hex: '#f5e6d3', en: 'Beige', ko: '베이지' },
  { key: 'soft-taupe', hex: '#e3d8cc', en: 'Soft taupe', ko: '소프트 토프' },
  { key: 'soft-grey', hex: '#e5e7eb', en: 'Soft grey', ko: '소프트 그레이' },
  { key: 'blue-grey', hex: '#d6dee8', en: 'Blue grey', ko: '블루 그레이' },
];

// 18 generated runner illustrations: 3 characters x 3 hairstyles for female
// (and the same for male). The person/face (`variant` 1-3) and the hairstyle
// (`hair`) are independent — the image file is `<gender>-<variant>-<hair>.png`.
export const ASSET_VERSION = 8;

export const CHARACTER_COUNT = 3;

export const HAIRSTYLES = {
  female: [
    { id: 'long-wavy', en: 'Long wavy', ko: '긴 웨이브' },
    { id: 'bob-bangs', en: 'Bob with bangs', ko: '단발 + 앞머리' },
    { id: 'low-ponytail', en: 'Low ponytail', ko: '낮은 포니테일' },
  ],
  male: [
    { id: 'side-pompadour', en: 'Side-part pompadour', ko: '옆가르마 포마드' },
    { id: 'crew-cut', en: 'Short crew cut', ko: '짧은 크루컷' },
    { id: 'wavy-casual', en: 'Wavy casual', ko: '웨이브 캐주얼' },
  ],
};

export const DEFAULT_HAIR = { female: 'long-wavy', male: 'side-pompadour' };

export const DEFAULT_AVATAR = {
  gender: 'female',
  variant: 1,
  hair: 'long-wavy',
  top_color: '#e53935',
  pants_color: '#1c1c1e',
  bg_color: '#ffffff',
};

export function hairstylesFor(gender) {
  return HAIRSTYLES[gender === 'male' ? 'male' : 'female'];
}

// The image + tint-mask set for one character (variant 1-3) wearing one hair.
export function buildVariant(gender, variant, hairId) {
  const g = gender === 'male' ? 'male' : 'female';
  const list = hairstylesFor(g);
  const v = Math.min(CHARACTER_COUNT, Math.max(1, Math.round(Number(variant) || 1)));
  const h = list.find((x) => x.id === hairId) || list.find((x) => x.id === DEFAULT_HAIR[g]) || list[0];
  const base = `${g}-${v}-${h.id}`;
  return {
    id: h.id,
    key: base,
    gender: g,
    variant: v,
    image: `avatars/${base}.png`,
    topMask: `avatars/masks/${base}-top.png`,
    pantsMask: `avatars/masks/${base}-pants.png`,
    en: h.en,
    ko: h.ko,
  };
}

export function normalizeAvatar(a) {
  const src = a || {};
  const gender = src.gender === 'male' ? 'male' : 'female';
  const list = hairstylesFor(gender);
  const rawVariant = Number(src.variant);
  const variant = Math.min(CHARACTER_COUNT, Math.max(1, Number.isFinite(rawVariant) ? Math.round(rawVariant) : 1));
  // Keep `variant` (the person) and `hair` (the hairstyle) independent. A
  // missing or unknown hair falls back to that gender's default hairstyle —
  // never to the old "hair implies variant" mapping.
  const hair = list.some((h) => h.id === src.hair) ? src.hair : DEFAULT_HAIR[gender];
  return {
    gender,
    variant,
    hair,
    top_color: src.top_color || DEFAULT_AVATAR.top_color,
    pants_color: src.pants_color || DEFAULT_AVATAR.pants_color,
    bg_color: src.bg_color || DEFAULT_AVATAR.bg_color,
  };
}

export function getVariant(avatar) {
  const norm = normalizeAvatar(avatar);
  return buildVariant(norm.gender, norm.variant, norm.hair);
}

export function variantAssets(variant) {
  // Cache-busting version: bump together with the service worker CACHE name
  // whenever avatar art or tint masks are regenerated, so a device that still
  // holds the previous avatar/mask pair can never mix old and new assets.
  const v = ASSET_VERSION;
  return {
    image: asset(`${variant.image}?v=${v}`),
    topMask: asset(`${variant.topMask}?v=${v}`),
    pantsMask: asset(`${variant.pantsMask}?v=${v}`),
  };
}

export function variantName(variant, lang) {
  return lang === 'ko' ? variant.ko : variant.en;
}

// Hair label for a gender + hair id (used by the customizer chips).
export function hairName(gender, hairId, lang) {
  const list = hairstylesFor(gender);
  const h = list.find((x) => x.id === hairId);
  if (!h) return String(hairId || '');
  return lang === 'ko' ? h.ko : h.en;
}

const ALL_NAMED_COLORS = [...BG_COLORS, ...TOP_COLORS];

export function colorName(hex, lang) {
  const h = String(hex || '').toLowerCase();
  const found = ALL_NAMED_COLORS.find((c) => c.hex.toLowerCase() === h);
  if (found) return lang === 'ko' ? found.ko : found.en;
  return hex;
}

function hexToRgb(hex) {
  const h = String(hex || '').replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return [0, 0, 0];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// Closest palette entry to an arbitrary saved hex (used to highlight the swatch).
export function nearestColor(palette, hex) {
  const [r, g, b] = hexToRgb(hex);
  let best = palette[0];
  let bestD = Infinity;
  for (const c of palette) {
    const [cr, cg, cb] = hexToRgb(c.hex);
    const d = (r - cr) ** 2 + (g - cg) ** 2 + (b - cb) ** 2;
    if (d < bestD) {
      bestD = d;
      best = c;
    }
  }
  return best;
}
