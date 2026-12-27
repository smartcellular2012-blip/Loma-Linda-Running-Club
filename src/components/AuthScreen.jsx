import React, { useState } from 'react';
import CharacterCustomizer from './CharacterCustomizer';
import { Segmented } from './ui';
import { DEFAULT_AVATAR } from '../lib/avatar';

export default function AuthScreen({ t, lang, isDemo, onJoin, onLogin }) {
  const [mode, setMode] = useState('new');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [avatar, setAvatar] = useState(DEFAULT_AVATAR);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const switchMode = (m) => {
    setMode(m);
    setError('');
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    const clean = name.trim();
    if (!clean) {
      setError(t('auth.errNameRequired'));
      return;
    }
    if (password.length < 4) {
      setError(t('auth.errPasswordShort'));
      return;
    }
    if (mode === 'new' && password !== confirm) {
      setError(t('auth.errPasswordMismatch'));
      return;
    }
    setBusy(true);
    try {
      if (mode === 'new') await onJoin({ name: clean, password, avatar });
      else await onLogin({ name: clean, password });
    } catch (err) {
      const code = err && err.code;
      if (code === 'name_taken') setError(t('auth.errNameTaken'));
      else if (code === 'invalid_credentials') setError(t('auth.errInvalidCredentials'));
      else if (code === 'password_too_short') setError(t('auth.errPasswordShort'));
      else if (code === 'name_required') setError(t('auth.errNameRequired'));
      else setError(t('common.error'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-wrap">
      <div className="card auth-card">
        <h2 className="auth-title">{t('auth.title')}</h2>
        <p className="auth-desc">{t('auth.desc')}</p>

        <Segmented
          options={[
            { value: 'new', label: t('auth.tabNew') },
            { value: 'joined', label: t('auth.tabJoined') },
          ]}
          value={mode}
          onChange={switchMode}
          ariaLabel={t('auth.title')}
        />

        <form className="auth-form" onSubmit={submit}>
          <label className="field">
            <span className="field-label">{t('auth.name')}</span>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('auth.namePh')}
              autoComplete="name"
              maxLength={40}
            />
          </label>

          <label className="field">
            <span className="field-label">{t('auth.password')}</span>
            <input
              className="input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t('auth.passwordPh')}
              autoComplete={mode === 'new' ? 'new-password' : 'current-password'}
              maxLength={64}
            />
          </label>

          {mode === 'new' ? (
            <>
              <p className="hint">{t('auth.passwordHint')}</p>
              <label className="field">
                <span className="field-label">{t('auth.confirmPassword')}</span>
                <input
                  className="input"
                  type="password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder={t('auth.confirmPh')}
                  autoComplete="new-password"
                  maxLength={64}
                />
              </label>
            </>
          ) : (
            <p className="hint forgot-hint">
              <strong>{t('auth.forgot')}</strong> {t('auth.forgotHint')}
            </p>
          )}

          {mode === 'new' ? (
            <div className="choose-character">
              <h3 className="section-title">{t('auth.chooseCharacter')}</h3>
              <CharacterCustomizer value={avatar} onChange={setAvatar} t={t} lang={lang} />
            </div>
          ) : null}

          {error ? (
            <div className="form-error" role="alert">
              {error}
            </div>
          ) : null}

          <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
            {busy
              ? mode === 'new'
                ? t('auth.joining')
                : t('auth.signingIn')
              : mode === 'new'
                ? t('auth.joinBtn')
                : t('auth.loginBtn')}
          </button>

          {isDemo ? <p className="hint demo-hint">{t('auth.demoHint')}</p> : null}
        </form>
      </div>
    </div>
  );
}
