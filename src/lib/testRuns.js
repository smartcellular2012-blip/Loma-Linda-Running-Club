// TEMP — visual verification dataset for GroupFinishCard edge cases.
// Only returned when the app is opened with ?testruns=1. Removed before release.

const svgPhoto = (a, b, c, accent) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 1200 900">
<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="0.55" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient></defs>
<rect width="1200" height="900" fill="url(#s)"/>
<circle cx="820" cy="470" r="70" fill="#ffe0a0" opacity="0.9"/>
<path d="M0 620 Q300 520 600 600 T1200 560 V900 H0 Z" fill="#1c2a24"/>
<rect y="700" width="1200" height="200" fill="#10171a"/>
<circle cx="520" cy="660" r="42" fill="${accent}"/>
<circle cx="600" cy="666" r="42" fill="#1f4d3b"/>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
};

const PHOTO_A = svgPhoto('#1d3b63', '#f2895f', '#f7c98b', '#ef5b3a');
const PHOTO_B = svgPhoto('#2b5b4a', '#8fc7a8', '#e8f2ea', '#f2895f');

const M = {
  tom: 'a0000000-0000-4000-8000-000000000001',
  gina: 'a0000000-0000-4000-8000-000000000002',
  ahram: 'a0000000-0000-4000-8000-000000000003',
  deb: 'a0000000-0000-4000-8000-000000000004',
  jieun: '93da1bfd-36fb-4184-b88b-54904635d72c',
  hyunmi: 'de85a62f-c41d-407f-b564-89dbbae567d6',
  haenah: 'd6082657-1d41-4579-ad6b-ae10ba928ae7',
  miyeon: '63ab682a-3678-4377-8eac-3d908b706aae',
  yerin: 'c68b518b-009e-472a-82f4-f8621baa41bc',
  kang: '58083266-758d-4f0e-92bb-0be198ee353c',
};

const mk = (o) => ({
  id: `test-${o.run_date}`,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  run_type: 'Regular Run',
  title: null,
  distance_mi: null,
  duration_sec: null,
  location: null,
  notes: null,
  photos: [],
  attendee_ids: [],
  guest_names: [],
  reactions: {},
  comments: [],
  created_by: 'Tom Hong',
  ...o,
});

export const TEST_GROUP_RUNS = [
  // 12/01 — no photo, no title, simple LSD
  mk({
    run_date: '2026-12-01',
    run_type: 'LSD',
    distance_mi: 6,
    duration_sec: 3600,
    location: 'Orange Blossom Trail',
    attendee_ids: [M.tom, M.gina, M.ahram],
  }),
  // 12/02 — photo, no time, no location, one attendee
  mk({
    run_date: '2026-12-02',
    run_type: 'Regular Run',
    distance_mi: 4,
    photos: [PHOTO_A],
    attendee_ids: [M.gina],
  }),
  // 12/03 — photo, no distance (single TIME box), long title + long notes + many people
  mk({
    run_date: '2026-12-03',
    run_type: 'Trail Run',
    duration_sec: 2700,
    photos: [PHOTO_B],
    title: 'Sunday Long Run — Citrus Trails to Hulda Crooks and back',
    notes: 'Beautiful morning on the trail — everyone finished strong and we stopped for coffee after. Same time next week!',
    location: 'Hulda Crooks Regional Park, Loma Linda, California',
    attendee_ids: [M.tom, M.gina, M.ahram, M.deb, M.jieun, M.hyunmi, M.haenah, M.miyeon],
    guest_names: ['Jin Lim', '승연', 'Katy'],
  }),
  // 12/04 — photo + title + notes + 13.1 mi (dense full card)
  mk({
    run_date: '2026-12-04',
    run_type: 'Interval',
    distance_mi: 13.1,
    duration_sec: 7200,
    photos: [PHOTO_A],
    title: 'OC Half Marathon Training — Week 5',
    notes: 'Great weather, everyone finished strong!',
    location: 'Leonard Bailey Park',
    attendee_ids: [M.tom, M.gina, M.ahram, M.deb, M.jieun, M.hyunmi, M.haenah],
    guest_names: ['Jin Lim'],
  }),
  // 12/05 — bare minimum (no photo, no stats, no people)
  mk({ run_date: '2026-12-05', run_type: 'Hill' }),
  // 12/06 — no photo, Korean title/notes, guests
  mk({
    run_date: '2026-12-06',
    run_type: 'Special',
    distance_mi: 3.1,
    duration_sec: 1900,
    title: '화요일 저녁 정기런',
    notes: '비 온 뒤라 공기가 맑았어요',
    location: 'Citrus Trails Community Park',
    attendee_ids: [M.tom, M.gina, M.ahram],
    guest_names: ['승연', 'Katy'],
  }),
];
