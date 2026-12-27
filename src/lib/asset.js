// Resolve a public-folder path against Vite's BASE_URL so the app works at
// the domain root (Vercel / localhost) and under a sub-path (GitHub Pages).
const BASE = (import.meta.env.BASE_URL || './').replace(/\/?$/, '/');

export function asset(path) {
  return `${BASE}${String(path).replace(/^\/+/, '')}`;
}

export function appBase() {
  return BASE;
}
