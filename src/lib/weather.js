// Live Loma Linda weather for the Home screen day strip.
// Source: Open-Meteo — free, no API key, CORS enabled for browsers/PWAs.
import { useEffect, useState } from 'react';

export const WEATHER_LAT = 34.0483;
export const WEATHER_LON = -117.2612;
export const WEATHER_ENDPOINT =
  'https://api.open-meteo.com/v1/forecast?latitude=34.0483&longitude=-117.2612&current=weather_code,temperature_2m,is_day&temperature_unit=fahrenheit&timezone=America%2FLos_Angeles';

export const WEATHER_CACHE_KEY = 'llrc_weather_v1';
export const WEATHER_TTL_MS = 20 * 60 * 1000; // 20 minutes

const RAIN_CODES = new Set([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82]);
const SNOW_CODES = new Set([71, 73, 75, 77, 85, 86]);
const THUNDER_CODES = new Set([95, 96, 99]);

// WMO weather_code → emoji + short label (EN / KO).
export function describeWeather(code, isDay) {
  const c = Number(code);
  const day = Boolean(isDay);

  if (c === 0) {
    return day
      ? { emoji: '☀️', labelEn: 'Clear', labelKo: '맑음' }
      : { emoji: '🌙', labelEn: 'Clear night', labelKo: '맑은 밤' };
  }
  if (c === 1) return { emoji: '⛅️', labelEn: 'Mainly clear', labelKo: '대체로 맑음' };
  if (c === 2) return { emoji: '⛅️', labelEn: 'Partly cloudy', labelKo: '구름 조금' };
  if (c === 3) return { emoji: '☁️', labelEn: 'Cloudy', labelKo: '흐림' };
  if (c === 45 || c === 48) return { emoji: '🌫️', labelEn: 'Fog', labelKo: '안개' };
  if (c === 51 || c === 53 || c === 55) return { emoji: '🌧️', labelEn: 'Drizzle', labelKo: '이슬비' };
  if (c === 56 || c === 57) return { emoji: '🌧️', labelEn: 'Freezing drizzle', labelKo: '어는 이슬비' };
  if (c === 61 || c === 63 || c === 65) return { emoji: '🌧️', labelEn: 'Rain', labelKo: '비' };
  if (c === 66 || c === 67) return { emoji: '🌧️', labelEn: 'Freezing rain', labelKo: '어는 비' };
  if (c === 80 || c === 81 || c === 82) return { emoji: '🌧️', labelEn: 'Rain showers', labelKo: '소나기' };
  if (c === 71 || c === 73 || c === 75) return { emoji: '❄️', labelEn: 'Snow', labelKo: '눈' };
  if (c === 77) return { emoji: '❄️', labelEn: 'Snow grains', labelKo: '싸락눈' };
  if (c === 85 || c === 86) return { emoji: '❄️', labelEn: 'Snow showers', labelKo: '눈 소나기' };
  if (c === 95) return { emoji: '⛈️', labelEn: 'Thunderstorm', labelKo: '천둥번개' };
  if (c === 96 || c === 99) return { emoji: '⛈️', labelEn: 'Thunderstorm with hail', labelKo: '우박 동반 천둥번개' };

  // Unknown code: stay neutral instead of inventing weather.
  return { emoji: '☁️', labelEn: 'Cloudy', labelKo: '흐림' };
}

// Kept as a tiny helper for callers that only need the glyph.
export function weatherEmoji(code, isDay) {
  return describeWeather(code, isDay).emoji;
}

export function readWeatherCache() {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(WEATHER_CACHE_KEY);
    if (!raw) return null;
    const w = JSON.parse(raw);
    if (!w || typeof w.emoji !== 'string' || typeof w.updatedAt !== 'number') return null;
    return w;
  } catch {
    return null;
  }
}

function writeWeatherCache(w) {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(w));
  } catch {
    /* storage full / private mode — weather still works in memory */
  }
}

export function isWeatherFresh(w, nowMs = Date.now()) {
  if (!w || typeof w.updatedAt !== 'number') return false;
  const age = nowMs - w.updatedAt;
  return age >= -60000 && age < WEATHER_TTL_MS;
}

let inflight = null;

// Returns { emoji, tempF, code, isDay, labelEn, labelKo, updatedAt } or null.
// Fresh cache (under 20 min) is returned without hitting the network.
export async function fetchLiveWeather({ timeoutMs = 8000 } = {}) {
  const cached = readWeatherCache();
  if (isWeatherFresh(cached)) return cached;
  if (inflight) return inflight;

  inflight = (async () => {
    let timer = null;
    let ctrl = null;
    try {
      if (typeof AbortController !== 'undefined') {
        ctrl = new AbortController();
        timer = setTimeout(() => ctrl.abort(), timeoutMs);
      }
      const res = await fetch(WEATHER_ENDPOINT, {
        signal: ctrl ? ctrl.signal : undefined,
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) throw new Error(`weather http ${res.status}`);
      const json = await res.json();
      const cur = json && json.current;
      if (!cur || typeof cur.weather_code !== 'number') throw new Error('weather: bad payload');

      const isDay = Number(cur.is_day) === 1;
      const info = describeWeather(cur.weather_code, isDay);
      const temp = Number(cur.temperature_2m);
      const weather = {
        emoji: info.emoji,
        tempF: Number.isFinite(temp) ? Math.round(temp) : null,
        code: cur.weather_code,
        isDay,
        labelEn: info.labelEn,
        labelKo: info.labelKo,
        updatedAt: Date.now(),
      };
      writeWeatherCache(weather);
      return weather;
    } catch {
      // Graceful silent fallback: keep showing stale cached weather if we have it.
      return cached || null;
    } finally {
      if (timer) clearTimeout(timer);
      inflight = null;
    }
  })();

  return inflight;
}

// React hook: cached value immediately, then one shared refresh when stale,
// checked on an interval and whenever the app comes back to the foreground.
export function useLiveWeather({ checkMs = 60000 } = {}) {
  const [weather, setWeather] = useState(() => readWeatherCache());

  useEffect(() => {
    let alive = true;
    const tick = async () => {
      const w = await fetchLiveWeather();
      if (!alive) return;
      if (w) setWeather((prev) => (prev && prev.updatedAt === w.updatedAt ? prev : w));
    };
    tick();
    const id = setInterval(tick, checkMs);
    const onVisible = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') tick();
    };
    const onOnline = () => tick();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);
    return () => {
      alive = false;
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
    };
  }, [checkMs]);

  return weather;
}
