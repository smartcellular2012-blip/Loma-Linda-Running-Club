import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Header from './components/Header';
import BottomNav from './components/BottomNav';
import AuthScreen from './components/AuthScreen';
import HomeTab from './components/HomeTab';
import ProgramTab from './components/ProgramTab';
import RankingTab from './components/RankingTab';
import ChallengeTab from './components/ChallengeTab';
import MyStatTab from './components/MyStatTab';
import MemberStatView from './components/MemberStatView';
import { Toast } from './components/ui';
import Icon from './components/Icon';
import { api, isSupabaseConfigured, isMissingSchemaError, sqlEditorUrl } from './lib/api';
import { makeT } from './lib/i18n';
import { asset } from './lib/asset';

const SESSION_KEY = 'llrc_member_id';
const LANG_KEY = 'llrc_lang';
const THEME_KEY = 'llrc_theme';

function readStorage(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v == null ? fallback : v;
  } catch (e) {
    return fallback;
  }
}

function writeStorage(key, value) {
  try {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch (e) {
    /* ignore */
  }
}

export default function App() {
  const [lang, setLang] = useState(() => (readStorage(LANG_KEY, 'en') === 'ko' ? 'ko' : 'en'));
  const [theme, setTheme] = useState(() => (readStorage(THEME_KEY, 'light') === 'dark' ? 'dark' : 'light'));
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [memberId, setMemberId] = useState(() => readStorage(SESSION_KEY, null));
  const [tab, setTab] = useState('home');
  const [welcome, setWelcome] = useState(null);
  const [statMemberId, setStatMemberId] = useState(null);
  const [toast, setToast] = useState(null);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [adminTab, setAdminTab] = useState('members');
  const [now, setNow] = useState(() => new Date());
  const toastTimer = useRef(null);
  const loadingRef = useRef(false);

  const t = useMemo(() => makeT(lang), [lang]);
  const member = useMemo(
    () => (data && memberId ? data.members.find((m) => m.id === memberId) || null : null),
    [data, memberId]
  );

  // Member whose Stat screen is open (null = closed)
  const statMember = useMemo(
    () => (data && statMemberId ? data.members.find((m) => m.id === statMemberId) || null : null),
    [data, statMemberId]
  );

  const openMemberStat = useCallback((m) => {
    const id = typeof m === 'string' ? m : m && m.id;
    if (id) setStatMemberId(id);
  }, []);

  const closeMemberStat = useCallback(() => setStatMemberId(null), []);

  const showToast = useCallback((message, tone = 'ok') => {
    if (!message) return;
    setToast({ message, tone, id: Date.now() });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2800);
  }, []);

  const loadData = useCallback(async () => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    try {
      const d = await api.fetchAll();
      setData(d);
      setLoadError(null);
      setNeedsSetup(false);
    } catch (err) {
      console.error('[llrc] load failed', err);
      if (isMissingSchemaError(err) || (err && (err.code === '42501' || /permission denied/i.test(String(err.message || ''))))) {
        setNeedsSetup(true);
        setLoadError({ code: err?.code || '', message: err?.message || 'setup_required' });
      } else {
        setLoadError({ code: err?.code || '', message: err?.message || 'load_failed' });
      }
    } finally {
      loadingRef.current = false;
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Initial load + 30-second auto refresh
  useEffect(() => {
    loadData();
    const id = setInterval(() => {
      loadData();
      setNow(new Date());
    }, 30000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') loadData();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [loadData]);

  // Theme & language side-effects
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    writeStorage(THEME_KEY, theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#12151a' : '#e9eef4');
  }, [theme]);

  useEffect(() => {
    document.documentElement.setAttribute('lang', lang === 'ko' ? 'ko' : 'en');
    writeStorage(LANG_KEY, lang);
  }, [lang]);

  // Clear a stale session (member removed / demo storage reset)
  useEffect(() => {
    if (data && memberId && !data.members.some((m) => m.id === memberId)) {
      writeStorage(SESSION_KEY, null);
      setMemberId(null);
    }
  }, [data, memberId]);

  // Close the member Stat screen if that member is gone
  useEffect(() => {
    if (data && statMemberId && !data.members.some((m) => m.id === statMemberId)) {
      setStatMemberId(null);
    }
  }, [data, statMemberId]);

  // PWA install prompt (Chrome / Android)
  useEffect(() => {
    const onPrompt = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  const handleInstall = async () => {
    if (!installPrompt) return;
    try {
      installPrompt.prompt();
      await installPrompt.userChoice;
    } catch (e) {
      /* ignore */
    }
    setInstallPrompt(null);
  };

  const handleJoin = async ({ name, password, avatar }) => {
    const m = await api.joinMember({ name, password, avatar });
    writeStorage(SESSION_KEY, m.id);
    setMemberId(m.id);
    setWelcome(t('auth.welcomeJoin', { name: m.name }));
    setTab('home');
    await loadData();
    return m;
  };

  const handleLogin = async ({ name, password }) => {
    const m = await api.loginMember({ name, password });
    writeStorage(SESSION_KEY, m.id);
    setMemberId(m.id);
    setWelcome(t('auth.welcomeBack', { name: m.name }));
    setTab('home');
    await loadData();
    return m;
  };

  const handleLogout = () => {
    writeStorage(SESSION_KEY, null);
    setMemberId(null);
    setStatMemberId(null);
    setWelcome(null);
    setTab('home');
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setNow(new Date());
  };

  const openAdmin = (adminSection) => {
    setAdminTab(adminSection || 'members');
    setTab('mystat');
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      /* ignore */
    }
  };

  // ---------- Render states ----------
  if (loading && !data) {
    return (
      <div className="splash">
        <img className="splash-logo" src={asset('icons/logo-full.png')} alt="Loma Linda Running Club" />
        <div className="splash-text">{t('common.loading')}</div>
      </div>
    );
  }

  if (needsSetup) {
    return (
      <div className="setup-wrap">
        <div className="card setup-card">
          <img className="setup-logo" src={asset('icons/logo-full.png')} alt="Loma Linda Running Club" />
          <h2 className="setup-title">{t('setup.title')}</h2>
          <p className="muted">{t('setup.desc')}</p>
          <ol className="setup-steps">
            <li>
              <code>supabase/schema.sql</code>
            </li>
            <li>
              <code>supabase/seed.sql</code>
            </li>
          </ol>
          {loadError ? <div className="form-error setup-error">{loadError.code ? `${loadError.code} · ` : ''}{loadError.message}</div> : null}
          <a className="btn btn-primary btn-block" href={sqlEditorUrl()} target="_blank" rel="noopener noreferrer">
            {t('setup.openSql')}
          </a>
          <button type="button" className="btn btn-ghost btn-block" onClick={handleRefresh} disabled={refreshing}>
            {refreshing ? t('common.refreshing') : t('setup.checkAgain')}
          </button>
        </div>
      </div>
    );
  }

  if (loadError && !data) {
    return (
      <div className="setup-wrap">
        <div className="card setup-card">
          <h2 className="setup-title">{t('setup.loadError')}</h2>
          <div className="form-error setup-error">{loadError.message}</div>
          <button type="button" className="btn btn-primary btn-block" onClick={handleRefresh} disabled={refreshing}>
            {t('common.retry')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <div className="app-column">
        <Header
          t={t}
          lang={lang}
          setLang={setLang}
          theme={theme}
          setTheme={setTheme}
          member={member}
          now={now}
          onRefresh={handleRefresh}
          refreshing={refreshing}
          isDemo={!isSupabaseConfigured}
        />

        {member ? (
          <>
            <main className="tab-main">
              {tab === 'home' ? (
                <HomeTab
                  data={data}
                  me={member}
                  t={t}
                  lang={lang}
                  now={now}
                  api={api}
                  reload={loadData}
                  showToast={showToast}
                  welcome={welcome}
                  onDismissWelcome={() => setWelcome(null)}
                  onOpenAdmin={openAdmin}
                  onOpenMember={openMemberStat}
                  installPrompt={installPrompt}
                  onInstall={handleInstall}
                />
              ) : null}

              {tab === 'program' ? (
                <ProgramTab
                  t={t}
                  lang={lang}
                  now={now}
                  ads={data.ads}
                  me={member}
                  api={api}
                  showToast={showToast}
                  members={data.members}
                />
              ) : null}

              {tab === 'ranking' ? <RankingTab data={data} me={member} t={t} lang={lang} now={now} api={api} showToast={showToast} onOpenMember={openMemberStat} /> : null}

              {tab === 'challenge' ? <ChallengeTab data={data} me={member} t={t} lang={lang} /> : null}

              {tab === 'mystat' ? (
                <MyStatTab
                  data={data}
                  me={member}
                  t={t}
                  lang={lang}
                  now={now}
                  api={api}
                  reload={loadData}
                  showToast={showToast}
                  onLogout={handleLogout}
                  adminTab={adminTab}
                  setAdminTab={setAdminTab}
                  onOpenMember={openMemberStat}
                />
              ) : null}
            </main>

            <BottomNav tab={tab} onChange={setTab} t={t} />

            {statMember ? (
              <MemberStatView
                member={statMember}
                me={member}
                runs={data.runs}
                t={t}
                lang={lang}
                now={now}
                onClose={closeMemberStat}
                onEditSelf={() => {
                  setStatMemberId(null);
                  setTab('mystat');
                  try {
                    window.scrollTo({ top: 0 });
                  } catch (e) {
                    /* ignore */
                  }
                }}
              />
            ) : null}
          </>
        ) : (
          <main className="auth-main">
            <AuthScreen t={t} lang={lang} isDemo={!isSupabaseConfigured} onJoin={handleJoin} onLogin={handleLogin} />
            <footer className="app-footer auth-footer">
              <Icon name="users" size={14} /> {t('mystat.together', { n: data ? data.members.length : 0 })}
            </footer>
          </main>
        )}
      </div>

      <Toast toast={toast} />
    </div>
  );
}
