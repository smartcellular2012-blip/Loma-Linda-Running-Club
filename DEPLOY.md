# Loma Linda Running Club — 배포 가이드 (DEPLOY)

$0/월 무료로 시작하는 3단계: **① Supabase SQL 실행 → ② GitHub에 push → ③ GitHub Pages 자동 배포**

## 이미 연결돼 있는 것

- **Supabase 프로젝트** `vqzjflidwgbmylcakhxp`
  - Project URL: `https://vqzjflidwgbmylcakhxp.supabase.co`
  - Publishable key: `.env.local` · `.env.production` · `.env.example`에 이미 들어 있음
    (`sb_publishable_...` — 브라우저에 노출돼도 되는 공개용 키입니다. `secret`/`service_role` 키는 절대 넣지 마세요.)
- **GitHub Pages 주소(배포 후)**: https://smartcellular2012-blip.github.io/loma-linda-running-club/
- **SQL Editor 바로가기**: 👉 https://supabase.com/dashboard/project/vqzjflidwgbmylcakhxp/sql/new

---

## ① Supabase 데이터베이스 만들기 (한 번만 · 약 2분)

1. 위 **SQL Editor** 링크를 엽니다.
2. `supabase/schema.sql` 내용을 **전부** 붙여넣고 **Run**.
   - 테이블(`members`, `runs`, `announcements`, `reactions`, `comments`, `ads`), 보안 정책(RLS),
     로그인/비밀번호/관리자 RPC 함수, 사진 저장 버킷(`run-photos`)이 만들어집니다. 여러 번 실행해도 안전합니다.
3. `supabase/seed.sql` 내용을 **전부** 붙여넣고 **Run**.
   - Tom Hong(코치·관리자), Gina Kim, Ahram Cho, Deborah Kim
   - 2026-12-27 러닝 2건 (Tom 8.0 mi 1:56:27 "Refreshed" / Gina 8.0 mi 1:57:51 "That was tough")
   - 꺼진 상태(`is_active = false`)의 샘플 스폰서 배너 1개
   - 시드 비밀번호는 모두 `1234` → 첫 로그인 후 **My Stat → 새 기기용 비밀번호**에서 바꾸세요.
4. 앱을 새로고침하면 바로 로그인 화면이 나옵니다.
   (SQL 실행 전에는 "Supabase is connected — one last step" 안내 화면과 SQL Editor 버튼이 표시됩니다.)

---

## ② GitHub에 올리기

`loma-linda-running-club-app/` 폴더를 `smartcellular2012-blip` 계정의 새 저장소
(예: `loma-linda-running-club`)에 push합니다.

```bash
git init
git add .
git commit -m "Loma Linda Running Club PWA"
git branch -M main
git remote add origin https://github.com/smartcellular2012-blip/loma-linda-running-club.git
git push -u origin main
```

> `.env.production`(공개 publishable 키)은 커밋되어 있어 Vercel/GitHub Pages에서 따로 환경변수를 넣지 않아도 동작합니다.
> `.env.local`과 `node_modules`, `dist`는 `.gitignore`로 제외됩니다.

## ③ GitHub Pages 켜기 (한 번만)

저장소 → **Settings → Pages → Build and deployment → Source: `GitHub Actions`** 를 선택하면 끝입니다.

- `.github/workflows/deploy.yml`이 push할 때마다 **Node 20**으로 `npm ci` → `npm run build` 후 `dist/`를 배포합니다.
- 배포 주소: **https://smartcellular2012-blip.github.io/loma-linda-running-club/**
- `vite.config.js`의 `base: './'` + 상대 경로(`./avatars/...`, `./manifest.json`, `sw.js`) 덕분에
  `/loma-linda-running-club/` 같은 하위 경로에서도 아이콘·아바타·PWA·OCR이 모두 정상 동작합니다.
- 환경변수를 바꾸고 싶으면 Settings → Secrets and variables → Actions → **Variables**에
  `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`를 추가하세요 (워크플로가 자동으로 사용).

### 보너스: Vercel로도 배포
`vercel.json`이 들어 있으므로 같은 저장소를 Vercel에 연결하면 루트 경로(`https://...vercel.app`)로도 배포됩니다.

---

## 로컬 미리보기

```bash
npm install
npm run dev            # 개발 서버
npm run build          # 프로덕션 빌드 (dist/)
npm run preview        # 빌드 결과 미리보기
```

- `.env.local`이 있으면 실제 Supabase에 연결됩니다.
- Supabase 환경변수를 **비우면** 로컬 데모 모드(localStorage, 데모 비밀번호 `1234`)로 모든 화면을 바로 눌러볼 수 있습니다.

---

## 배포 후 체크리스트

- [ ] Tom Hong / `1234` 로그인 → Home에서 공지·운동 기록·피드 확인
- [ ] My Stat → **Admin panel** (Members · Announcements · Ads & Banners) 동작 확인
- [ ] 멤버 전원 `1234` → 새 비밀번호로 변경
- [ ] iPhone Safari: 공유 → **홈 화면에 추가** → 앱처럼 전체 화면으로 사용
- [ ] "Log with a run photo"에서 워치/러닝 앱 스크린샷 업로드 → 자동 입력 확인
