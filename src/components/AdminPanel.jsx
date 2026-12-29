import React, { useEffect, useMemo, useState } from 'react';
import Avatar from './Avatar';
import Icon from './Icon';
import { ConfirmModal, Modal, Segmented } from './ui';
import { AdBanner, safeHttpUrl } from './AdBanner';
import { fmtDateFull, fmtDateTimeShort, fmtMiles, getLevel, totalMilesOf } from '../lib/logic';

const PLACEMENTS = ['home_top', 'home_feed', 'program'];
const PLACEMENT_KEYS = {
  home_top: 'admin.placeHomeTop',
  home_feed: 'admin.placeHomeFeed',
  program: 'admin.placeProgram',
};

function randomPassword() {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export default function AdminPanel({ data, me, t, lang, api, reload, showToast, adminTab, setAdminTab, onOpenMember }) {
  const tab = adminTab || 'members';
  const setTab = (v) => setAdminTab && setAdminTab(v);

  // ---------- Members tab state ----------
  const [resetTarget, setResetTarget] = useState(null);
  const [resetPw, setResetPw] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [roleBusyId, setRoleBusyId] = useState(null);
  const [groupRunBusyId, setGroupRunBusyId] = useState(null);
  // Member cards start collapsed (name only); tapping a row toggles its details & actions.
  const [expandedMembers, setExpandedMembers] = useState(() => new Set());
  const toggleMemberExpanded = (id) => {
    setExpandedMembers((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const runsByMember = useMemo(() => {
    const map = {};
    for (const m of data.members) map[m.id] = [];
    for (const r of data.runs) {
      if (!map[r.member_id]) map[r.member_id] = [];
      map[r.member_id].push(r);
    }
    return map;
  }, [data.members, data.runs]);

  // ---------- Announcements tab state ----------
  const [annEditor, setAnnEditor] = useState(null); // { id, text, pinned }
  const [annSaving, setAnnSaving] = useState(false);
  const [annDeleteTarget, setAnnDeleteTarget] = useState(null);

  const announcements = useMemo(
    () =>
      [...data.announcements].sort(
        (a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || String(b.created_at).localeCompare(String(a.created_at))
      ),
    [data.announcements]
  );

  const membersById = useMemo(() => {
    const map = {};
    for (const m of data.members) map[m.id] = m;
    return map;
  }, [data.members]);

  // ---------- Ads tab state ----------
  const EMPTY_AD = { title: '', description: '', cta_label: '', link_url: '', image_url: '', placement: 'home_top', is_active: true };
  const [adEditor, setAdEditor] = useState(null); // { id (null=new), ...fields }
  const [adError, setAdError] = useState('');
  const [adSaving, setAdSaving] = useState(false);
  const [adDeleteTarget, setAdDeleteTarget] = useState(null);
  const [adBusyId, setAdBusyId] = useState(null);

  const ads = data.ads || [];

  // Reset modals when switching tabs
  useEffect(() => {
    setAnnEditor(null);
    setAdEditor(null);
    setAdError('');
  }, [tab]);

  // ---------- Members actions ----------
  const toggleRole = async (m) => {
    if (m.id === me.id) {
      showToast(t('admin.cannotChangeSelf'));
      return;
    }
    setRoleBusyId(m.id);
    try {
      const nextRole = m.role === 'coach' ? 'member' : 'coach';
      const ok = await api.setMemberRole(me.id, m.id, nextRole);
      if (!ok) {
        showToast(t('common.error'));
      } else {
        await reload();
        showToast(t('admin.roleChanged', { name: m.name, role: nextRole === 'coach' ? t('admin.roleCoach') : t('admin.roleMember') }));
      }
    } catch (e) {
      console.error(e);
      showToast(t('common.error'));
    } finally {
      setRoleBusyId(null);
    }
  };

  const openReset = (m) => {
    setResetTarget(m);
    setResetPw(randomPassword());
  };

  // Delegate Group Runs upload/edit/delete to a member (v21).
  const toggleGroupRunAdmin = async (m) => {
    setGroupRunBusyId(m.id);
    try {
      const next = !m.is_group_run_admin;
      const saved = await api.setGroupRunAdmin(me.id, m.id, next);
      if (!saved) {
        showToast(t('common.error'));
      } else {
        await reload();
        showToast(next ? t('admin.groupRunAdminChanged', { name: m.name }) : t('admin.groupRunAdminRemoved', { name: m.name }));
      }
    } catch (e) {
      console.error(e);
      showToast(t('common.error'));
    } finally {
      setGroupRunBusyId(null);
    }
  };

  const submitReset = async () => {
    if (!resetTarget) return;
    const pw = resetPw.trim();
    if (pw.length < 4) {
      showToast(t('auth.errPasswordShort'));
      return;
    }
    setResetBusy(true);
    try {
      const ok = await api.resetPassword(me.id, resetTarget.id, pw);
      if (!ok) {
        showToast(t('common.error'));
      } else {
        showToast(t('admin.resetDone', { name: resetTarget.name, pw }));
        setResetTarget(null);
      }
    } catch (e) {
      console.error(e);
      showToast(t('common.error'));
    } finally {
      setResetBusy(false);
    }
  };

  const confirmDeleteMember = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    try {
      const ok = await api.deleteMember(me.id, deleteTarget.id);
      setDeleteTarget(null);
      if (!ok) {
        showToast(t('common.error'));
      } else {
        await reload();
        showToast(t('admin.memberDeleted'));
      }
    } catch (e) {
      console.error(e);
      showToast(t('common.error'));
    } finally {
      setDeleteBusy(false);
    }
  };

  // ---------- Announcement actions ----------
  const saveAnnouncement = async () => {
    if (!annEditor) return;
    const text = String(annEditor.text || '').trim();
    if (!text) return;
    setAnnSaving(true);
    try {
      if (annEditor.id) {
        await api.updateAnnouncement(annEditor.id, { text, pinned: Boolean(annEditor.pinned) });
      } else {
        await api.addAnnouncement({ author_id: me.id, text, pinned: Boolean(annEditor.pinned) });
      }
      await reload();
      setAnnEditor(null);
      showToast(t('admin.announcementSaved'));
    } catch (e) {
      console.error(e);
      showToast(t('common.error'));
    } finally {
      setAnnSaving(false);
    }
  };

  const togglePin = async (a) => {
    try {
      await api.updateAnnouncement(a.id, { pinned: !a.pinned });
      await reload();
    } catch (e) {
      console.error(e);
      showToast(t('common.error'));
    }
  };

  const confirmDeleteAnnouncement = async () => {
    if (!annDeleteTarget) return;
    try {
      await api.deleteAnnouncement(annDeleteTarget.id);
      setAnnDeleteTarget(null);
      await reload();
      showToast(t('home.annDeleted'));
    } catch (e) {
      console.error(e);
      showToast(t('common.error'));
    }
  };

  // ---------- Ad actions ----------
  const openNewAd = () => {
    setAdError('');
    setAdEditor({ id: null, ...EMPTY_AD });
  };

  const openEditAd = (ad) => {
    setAdError('');
    setAdEditor({
      id: ad.id,
      title: ad.title || '',
      description: ad.description || '',
      cta_label: ad.cta_label || '',
      link_url: ad.link_url || '',
      image_url: ad.image_url || '',
      placement: ad.placement || 'home_top',
      is_active: ad.is_active !== false,
    });
  };

  const saveAd = async () => {
    if (!adEditor) return;
    const title = String(adEditor.title || '').trim();
    if (!title) {
      setAdError(t('admin.errAdTitle'));
      return;
    }
    const link = String(adEditor.link_url || '').trim();
    if (link && !safeHttpUrl(link)) {
      setAdError(t('admin.errLink'));
      return;
    }
    const image = String(adEditor.image_url || '').trim();
    if (image && !safeHttpUrl(image)) {
      setAdError(t('admin.errLink'));
      return;
    }
    setAdError('');
    setAdSaving(true);
    try {
      const payload = {
        title,
        description: String(adEditor.description || '').trim(),
        cta_label: String(adEditor.cta_label || '').trim(),
        link_url: link,
        image_url: image,
        placement: adEditor.placement || 'home_top',
        is_active: Boolean(adEditor.is_active),
      };
      if (adEditor.id) {
        await api.updateAd(adEditor.id, payload);
      } else {
        await api.addAd({ ...payload, created_by: me.id });
      }
      await reload();
      setAdEditor(null);
      showToast(t('admin.adSaved'));
    } catch (e) {
      console.error(e);
      showToast(t('common.error'));
    } finally {
      setAdSaving(false);
    }
  };

  const toggleAdActive = async (ad) => {
    setAdBusyId(ad.id);
    try {
      await api.updateAd(ad.id, { is_active: !ad.is_active });
      await reload();
    } catch (e) {
      console.error(e);
      showToast(t('common.error'));
    } finally {
      setAdBusyId(null);
    }
  };

  const confirmDeleteAd = async () => {
    if (!adDeleteTarget) return;
    try {
      await api.deleteAd(adDeleteTarget.id);
      setAdDeleteTarget(null);
      await reload();
      showToast(t('admin.adDeleted'));
    } catch (e) {
      console.error(e);
      showToast(t('common.error'));
    }
  };

  return (
    <section className="admin-panel">
      <div className="admin-head">
        <span className="round-icon round-icon-accent">
          <Icon name="lock" size={18} />
        </span>
        <div>
          <h2 className="card-title">{t('admin.panel')}</h2>
          <p className="muted small">{t('admin.panelDesc')}</p>
        </div>
      </div>

      <Segmented
        options={[
          { value: 'members', label: t('admin.tabMembers') },
          { value: 'announcements', label: t('admin.tabAnnouncements') },
          { value: 'ads', label: t('admin.tabAds') },
        ]}
        value={tab}
        onChange={setTab}
        ariaLabel={t('admin.panel')}
      />

      {/* ================= MEMBERS ================= */}
      {tab === 'members' ? (
        <div className="admin-tab-body">
          {data.members.map((m) => {
            const mine = runsByMember[m.id] || [];
            const lvl = getLevel(totalMilesOf(mine));
            const isSelf = m.id === me.id;
            const isExpanded = expandedMembers.has(m.id);
            const bodyId = `admin-member-body-${m.id}`;
            return (
              <div
                key={m.id}
                className={`card admin-member-row admin-member-clickable ${isExpanded ? 'is-open' : ''}`}
              >
                <button
                  type="button"
                  className="admin-member-toggle"
                  onClick={() => toggleMemberExpanded(m.id)}
                  aria-expanded={isExpanded}
                  aria-controls={bodyId}
                >
                  <span className="admin-member-name">{m.name}</span>
                  {m.role === 'coach' ? (
                    <span className="badge badge-coach admin-member-badge">{t('admin.roleCoach')}</span>
                  ) : null}
                  {m.is_group_run_admin ? (
                    <span className="badge badge-group-admin admin-member-badge">{t('admin.groupRunAdmin')}</span>
                  ) : null}
                  <span className="admin-member-cue" aria-hidden="true">
                    <Icon name="chevronDown" size={16} strokeWidth={2.4} />
                  </span>
                </button>
                <div id={bodyId} className="feed-collapse admin-member-collapse">
                  <div className="feed-collapse-inner">
                    <div className="admin-member-body">
                      <div className="admin-member-detail">
                        <Avatar avatar={m} size="sm" alt={m.name} />
                        <div className="admin-member-main">
                          <div className="admin-member-name-row">
                            <span className={`badge ${m.role === 'coach' ? 'badge-coach' : 'badge-soft'}`}>
                              {m.role === 'coach' ? t('admin.roleCoach') : t('admin.roleMember')}
                            </span>
                            {m.is_group_run_admin ? (
                              <span className="badge badge-group-admin">{t('admin.groupRunAdmin')}</span>
                            ) : null}
                          </div>
                          <div className="muted small">
                            {t('common.lv', { n: lvl.level })} · {t('ranking.lifetime', { mi: fmtMiles(totalMilesOf(mine)) })} · {t('ranking.runsCount', { n: mine.length })} · {t('ranking.joined', { date: fmtDateFull(m.created_at, lang) })}
                          </div>
                        </div>
                      </div>
                      <div className="admin-member-actions">
                        <button type="button" className="btn btn-mini btn-ghost" onClick={() => openReset(m)}>
                          <Icon name="lock" size={13} /> {t('admin.resetPassword')}
                        </button>
                        <button
                          type="button"
                          className="btn btn-mini btn-ghost"
                          onClick={() => toggleRole(m)}
                          disabled={roleBusyId === m.id || isSelf}
                          title={isSelf ? t('admin.cannotChangeSelf') : undefined}
                        >
                          {m.role === 'coach' ? t('admin.makeMember') : t('admin.makeAdmin')}
                        </button>
                        <button
                          type="button"
                          className={`btn btn-mini ${m.is_group_run_admin ? 'btn-accent-soft' : 'btn-ghost'}`}
                          onClick={() => toggleGroupRunAdmin(m)}
                          disabled={groupRunBusyId === m.id}
                          aria-pressed={Boolean(m.is_group_run_admin)}
                        >
                          {m.is_group_run_admin ? t('admin.removeGroupRunAdmin') : t('admin.makeGroupRunAdmin')}
                        </button>
                        <button
                          type="button"
                          className="btn btn-mini btn-danger-soft"
                          onClick={() => setDeleteTarget(m)}
                          disabled={isSelf || m.role === 'coach'}
                        >
                          <Icon name="trash" size={13} /> {t('admin.deleteMember')}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {/* ================= ANNOUNCEMENTS ================= */}
      {tab === 'announcements' ? (
        <div className="admin-tab-body">
          {!announcements.length ? <div className="card empty-card">{t('admin.noAnnMgr')}</div> : null}
          {announcements.map((a) => {
            const author = membersById[a.author_id];
            return (
              <div key={a.id} className={`card admin-ann-row ${a.pinned ? 'is-pinned' : ''}`}>
                <div className="admin-ann-main">
                  <div className="ann-meta">
                    {a.pinned ? (
                      <span className="badge badge-pin">
                        <Icon name="pin" size={11} /> {t('admin.pinned')}
                      </span>
                    ) : null}
                    <strong>{author?.name || '—'}</strong>
                    <span className="muted small">{fmtDateTimeShort(a.created_at, lang)}</span>
                  </div>
                  <p className="ann-text">{a.text}</p>
                </div>
                <div className="admin-ann-actions">
                  <button type="button" className="btn btn-mini btn-ghost" onClick={() => setAnnEditor({ id: a.id, text: a.text, pinned: Boolean(a.pinned) })}>
                    <Icon name="edit" size={13} /> {t('common.edit')}
                  </button>
                  <button type="button" className="btn btn-mini btn-ghost" onClick={() => togglePin(a)}>
                    <Icon name="pin" size={13} /> {a.pinned ? t('admin.unpin') : t('admin.pin')}
                  </button>
                  <button type="button" className="btn btn-mini btn-danger-soft" onClick={() => setAnnDeleteTarget(a)}>
                    <Icon name="trash" size={13} /> {t('common.delete')}
                  </button>
                </div>
              </div>
            );
          })}
          <button type="button" className="btn btn-primary btn-block" onClick={() => setAnnEditor({ id: null, text: '', pinned: false })}>
            <Icon name="plus" size={15} /> {t('admin.newAnnouncement')}
          </button>
        </div>
      ) : null}

      {/* ================= ADS ================= */}
      {tab === 'ads' ? (
        <div className="admin-tab-body">
          {!ads.length ? <div className="card empty-card">{t('admin.noAds')}</div> : null}
          {ads.map((ad) => (
            <div key={ad.id} className={`card admin-ad-row ${ad.is_active ? 'is-active' : 'is-off'}`}>
              <div className="admin-ad-top">
                <div className="admin-ad-title-row">
                  <span className="ad-badge">{t('admin.adBadge')}</span>
                  <span className="admin-ad-title">{ad.title}</span>
                </div>
                <span className={`badge ${ad.is_active ? 'badge-done' : 'badge-soft'}`}>{ad.is_active ? t('admin.adOn') : t('admin.adOff')}</span>
              </div>
              {ad.description ? <p className="muted small admin-ad-desc">{ad.description}</p> : null}
              <div className="admin-ad-meta muted small">
                <span>
                  <Icon name="flag" size={12} /> {t(PLACEMENT_KEYS[ad.placement] || 'admin.placeHomeTop')}
                </span>
                {ad.link_url ? (
                  <span className="admin-ad-link">
                    <Icon name="share" size={12} /> {ad.link_url}
                  </span>
                ) : null}
              </div>
              {safeHttpUrl(ad.image_url) ? (
                <img className="admin-ad-thumb" src={safeHttpUrl(ad.image_url)} alt="" loading="lazy" />
              ) : null}
              <div className="admin-ad-preview-label muted small">{t('common.preview')}</div>
              <div className="admin-ad-preview">
                <AdBanner ad={ad} t={t} />
              </div>
              <div className="admin-ad-actions">
                <button type="button" className="btn btn-mini btn-ghost" onClick={() => openEditAd(ad)}>
                  <Icon name="edit" size={13} /> {t('common.edit')}
                </button>
                <button type="button" className="btn btn-mini btn-ghost" onClick={() => toggleAdActive(ad)} disabled={adBusyId === ad.id}>
                  <Icon name="power" size={13} /> {ad.is_active ? t('admin.turnOff') : t('admin.turnOn')}
                </button>
                <button type="button" className="btn btn-mini btn-danger-soft" onClick={() => setAdDeleteTarget(ad)}>
                  <Icon name="trash" size={13} /> {t('common.delete')}
                </button>
              </div>
            </div>
          ))}
          <button type="button" className="btn btn-primary btn-block" onClick={openNewAd}>
            <Icon name="plus" size={15} /> {t('admin.newAd')}
          </button>
        </div>
      ) : null}

      {/* ================= MODALS ================= */}
      <Modal
        open={Boolean(resetTarget)}
        title={resetTarget ? t('admin.resetTitle', { name: resetTarget.name }) : ''}
        onClose={() => setResetTarget(null)}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setResetTarget(null)} disabled={resetBusy}>
              {t('common.cancel')}
            </button>
            <button type="button" className="btn btn-primary" onClick={submitReset} disabled={resetBusy}>
              {resetBusy ? t('common.saving') : t('admin.resetPassword')}
            </button>
          </>
        }
      >
        <p className="modal-text">{resetTarget ? t('admin.resetDesc', { name: resetTarget.name }) : ''}</p>
        <label className="field">
          <span className="field-label">{t('admin.tempPassword')}</span>
          <div className="input-with-btn">
            <input className="input" value={resetPw} onChange={(e) => setResetPw(e.target.value)} maxLength={32} />
            <button type="button" className="btn btn-mini" onClick={() => setResetPw(randomPassword())}>
              {t('admin.generate')}
            </button>
          </div>
        </label>
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={deleteTarget ? t('admin.deleteMemberTitle', { name: deleteTarget.name }) : ''}
        description={deleteTarget ? t('admin.deleteMemberDesc', { name: deleteTarget.name }) : ''}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        onConfirm={confirmDeleteMember}
        onClose={() => setDeleteTarget(null)}
        busy={deleteBusy}
      />

      <Modal
        open={Boolean(annEditor)}
        title={annEditor && annEditor.id ? t('admin.editAnnouncement') : t('admin.newAnnouncement')}
        onClose={() => setAnnEditor(null)}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setAnnEditor(null)} disabled={annSaving}>
              {t('common.cancel')}
            </button>
            <button type="button" className="btn btn-primary" onClick={saveAnnouncement} disabled={annSaving || !annEditor || !String(annEditor.text || '').trim()}>
              {annSaving ? t('common.saving') : t('admin.saveAnnouncement')}
            </button>
          </>
        }
      >
        {annEditor ? (
          <>
            <label className="field">
              <span className="field-label">{t('home.announcements')}</span>
              <textarea
                className="input textarea"
                rows={4}
                value={annEditor.text}
                onChange={(e) => setAnnEditor({ ...annEditor, text: e.target.value })}
                placeholder={t('home.annPh')}
                maxLength={600}
              />
            </label>
            <label className="check-row">
              <input type="checkbox" checked={Boolean(annEditor.pinned)} onChange={(e) => setAnnEditor({ ...annEditor, pinned: e.target.checked })} />
              <span>{t('admin.pinToTop')}</span>
            </label>
          </>
        ) : null}
      </Modal>

      <ConfirmModal
        open={Boolean(annDeleteTarget)}
        title={t('home.deleteAnnTitle')}
        description={t('home.deleteAnnDesc')}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        onConfirm={confirmDeleteAnnouncement}
        onClose={() => setAnnDeleteTarget(null)}
      />

      <Modal
        open={Boolean(adEditor)}
        title={adEditor && adEditor.id ? t('admin.editAd') : t('admin.newAd')}
        onClose={() => setAdEditor(null)}
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setAdEditor(null)} disabled={adSaving}>
              {t('common.cancel')}
            </button>
            <button type="button" className="btn btn-primary" onClick={saveAd} disabled={adSaving}>
              {adSaving ? t('common.saving') : t('common.save')}
            </button>
          </>
        }
      >
        {adEditor ? (
          <>
            <label className="field">
              <span className="field-label">{t('admin.adTitle')}</span>
              <input className="input" value={adEditor.title} onChange={(e) => setAdEditor({ ...adEditor, title: e.target.value })} placeholder={t('admin.adTitlePh')} maxLength={80} />
            </label>
            <label className="field">
              <span className="field-label">{t('admin.adDesc')}</span>
              <textarea className="input textarea" rows={2} value={adEditor.description} onChange={(e) => setAdEditor({ ...adEditor, description: e.target.value })} placeholder={t('admin.adDescPh')} maxLength={240} />
            </label>
            <label className="field">
              <span className="field-label">{t('admin.adCta')}</span>
              <input className="input" value={adEditor.cta_label} onChange={(e) => setAdEditor({ ...adEditor, cta_label: e.target.value })} placeholder={t('admin.adCtaPh')} maxLength={40} />
            </label>
            <label className="field">
              <span className="field-label">{t('admin.adLink')}</span>
              <input className="input" type="url" value={adEditor.link_url} onChange={(e) => setAdEditor({ ...adEditor, link_url: e.target.value })} placeholder={t('admin.adLinkPh')} maxLength={500} />
            </label>
            <label className="field">
              <span className="field-label">{t('admin.adImage')}</span>
              <input className="input" type="url" value={adEditor.image_url} onChange={(e) => setAdEditor({ ...adEditor, image_url: e.target.value })} placeholder={t('admin.adLinkPh')} maxLength={500} />
            </label>
            <div className="field">
              <span className="field-label">{t('admin.adPlacement')}</span>
              <Segmented
                small
                options={PLACEMENTS.map((p) => ({ value: p, label: t(PLACEMENT_KEYS[p]) }))}
                value={adEditor.placement}
                onChange={(p) => setAdEditor({ ...adEditor, placement: p })}
                ariaLabel={t('admin.adPlacement')}
              />
            </div>
            <label className="check-row">
              <input type="checkbox" checked={Boolean(adEditor.is_active)} onChange={(e) => setAdEditor({ ...adEditor, is_active: e.target.checked })} />
              <span>{t('admin.adActive')}</span>
            </label>
            {adError ? (
              <div className="form-error" role="alert">
                {adError}
              </div>
            ) : null}
          </>
        ) : null}
      </Modal>

      <ConfirmModal
        open={Boolean(adDeleteTarget)}
        title={t('admin.adDeleteTitle')}
        description={t('admin.adDeleteDesc')}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        onConfirm={confirmDeleteAd}
        onClose={() => setAdDeleteTarget(null)}
      />
    </section>
  );
}
