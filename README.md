# Loma Linda Running Club — Standalone PWA

A complete, production-ready standalone clone of Tom's "Loma Linda Running Club" club app:
React 18 + Vite, installable PWA (offline service worker), soft neumorphic UI with
**EN / 한국어** + **White / Black** toggles, and a dual-mode data layer
(**Supabase** for real multi-device sync, or **local demo mode** via localStorage).

- **Live app (after GitHub Pages setup):** https://smartcellular2012-blip.github.io/loma-linda-running-club/
- **Deploy guide (한국어):** [`DEPLOY.md`](./DEPLOY.md)

## Features

| Tab | What's inside |
| --- | --- |
| **Home** | Club announcements (coach can write/pin/delete), profile card (runner avatar + Edit Avatar, Lv badge, progress to next level, weekly summary, SUN–SAT run dots, **I'm running now — go LIVE** toggle + club live banner), **Log a workout** (manual or **Log with a run photo** with real on-device OCR auto-fill), Add-to-Home-Screen card, club feed with reactions (👏🔥❤️💪) and comments, sponsor banners |
| **Program** | OC Half Marathon · May 2, 2027 (Sun) 06:30 live `D-XXX` countdown + expandable Regular / LSD / Interval / Hill training guides |
| **Team Ranking** | Team Ranking / Members, Today · This Week (Sun–Sat) · This Month · Last Month · This Year, Top 3 podium (coach excluded, shown with `—` + Coach badge), ranked list with runs / minutes / run days / lifetime miles |
| **Challenge** | All 24 challenges auto-calculated from your runs (4 single run · 14 total distance · 4 run frequency · 2 special), progress bars, `Done!` badges |
| **My Stat** | Big avatar + level progress, stats grid (total distance, workouts, total time, cheers received), **Admin panel** (coach only), My workout records with **Make a finish card** (canvas PNG for Instagram) + delete, Password for a new device, Log out |

### Admin panel (Coach Tom Hong → My Stat)

Three tabs:

1. **Members** — avatars, role badges (`Coach · Admin` / `Member`), total distance, run count, join date.
   Actions: `Reset password` (temp-password modal with generator), `Toggle Admin/Coach role`, `Delete member` (in-page confirm modal).
2. **Announcements** — create, edit, pin/unpin, delete the announcements shown at the top of Home.
3. **Ads & Banners** — create/edit/delete/toggle `Active` club ads or sponsor banners with
   `title`, `description`, `cta_label`, `link_url` (opened with `rel="noopener noreferrer"`), optional `image_url`,
   and `placement` (`home_top` · `home_feed` · `program`). Active ads render with a subtle `AD` / `스폰서` badge.

### Runner character customizer

6 generated full-body runner illustrations (`public/avatars/`): 3 female (Long wavy · Bob with bangs · Low ponytail)
and 3 male (Side-part pompadour · Short crew cut · Wavy casual), each on a transparent background with
pre-computed clothing tint masks (`public/avatars/masks/`). Controls: Gender · Character variant (3) · Hair style (3) ·
Top color (10) · Pants color (10) · Background color (30 pastel/neutral).

### Log with a run photo — real on-device OCR ($0, no API key)

`tesseract.js` is lazy-loaded (`import('tesseract.js')`) only when a photo is picked, so the initial page load stays fast.
OCR runs in the browser with live progress (`Reading workout screenshot… 65%`), then a smart parser extracts:

- distance (`mi` or `km` → auto-converted to `mi`), time (`1:56:27`, `56:27`, `1h 56m 27s`), pace (`14:33 /mi`, `14'33"/mi`)
- elevation (`226 ft`), calories (`892 Cal` / `kcal`), heart rate (`133 bpm`, `Avg HR 133`)

Tuned for **Strava · Apple Fitness / Apple Watch · Garmin Connect · Nike Run Club** screenshots. The form fields are
filled immediately for review; if OCR fails or the image is low-confidence the user can still type the numbers manually
and attach the photo. Pace is calculated automatically from distance + time when missing.

## Tech

- React 18, Vite 5, `@supabase/supabase-js` v2 (accepts legacy `anon` JWT keys and modern `sb_publishable_...` keys)
- `tesseract.js` v5 (dynamic chunk, on-device OCR)
- PWA: `public/manifest.json`, `public/sw.js` (relative-path offline cache), icons from `downloads/loma-linda-running-club-minimal-duo.png`
- No CSS framework — hand-written neumorphic design system (`src/styles.css`)

## Project structure

```
loma-linda-running-club-app/
├── index.html                 # ./manifest, ./icons, relative asset links
├── vite.config.js             # base: process.env.VITE_BASE_PATH || './'
├── vercel.json                # optional Vercel SPA fallback
├── .env.example / .env.local / .env.production   # Supabase URL + publishable key
├── .github/workflows/deploy.yml                  # GitHub Pages (Node 20 → dist/)
├── supabase/
│   ├── schema.sql             # tables, RLS, RPCs, storage bucket
│   └── seed.sql               # 4 members + Dec 27 runs + sample (inactive) ad
├── public/
│   ├── manifest.json · sw.js · .nojekyll
│   ├── icons/                 # PWA icons, apple-touch-icon, logo-mark, logo-full
│   └── avatars/               # 6 runner PNGs (transparent) + masks/*.png
└── src/
    ├── App.jsx · main.jsx · styles.css
    ├── lib/   api.js · i18n.js · logic.js · avatar.js · image.js · asset.js
    └── components/  Header · BottomNav · AuthScreen · CharacterCustomizer · Avatar
                     HomeTab · ProgramTab · RankingTab · ChallengeTab · MyStatTab
                     AdminPanel · FinishCard · AdBanner · ui · Icon
```

## Data layer — dual mode

- **Supabase mode** (when `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY` are set): all reads/writes go to Postgres via
  `@supabase/supabase-js`; passwords are bcrypt-hashed with pgcrypto and checked inside `SECURITY DEFINER` RPCs
  (`join_member`, `login_member`, `change_password`, `reset_password`, `set_member_role`, `delete_member`);
  `members.password_hash` is never readable by the browser role; workout photos upload to the public `run-photos` bucket.
- **Demo mode** (env vars explicitly absent): localStorage database pre-seeded with Tom Hong (coach), Gina Kim,
  Ahram Cho, Deborah Kim and the 2026-12-27 runs. Login password for every seed member: **`1234`** (local preview only).
  A subtle "Demo mode · Connect Supabase to sync across devices" banner is shown.

The app auto-refreshes every 30 seconds and has a manual **Refresh** button.

## Local development

```bash
npm install
npm run dev        # Vite dev server
npm run build      # production build → dist/
npm run preview    # preview the build
```

Seed members (both Supabase `seed.sql` and demo mode): **Tom Hong** (Coach), **Gina Kim**, **Ahram Cho**, **Deborah Kim** — password `1234`.
