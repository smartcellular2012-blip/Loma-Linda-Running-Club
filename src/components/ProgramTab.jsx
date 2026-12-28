import React, { useEffect, useState } from 'react';
import Icon from './Icon';
import { Modal } from './ui';
import { AdsForPlacement } from './AdBanner';
import { raceDaysLeft } from '../lib/logic';

const MAP_LINKS = {
  citrusTrails:
    'https://www.google.com/maps/search/?api=1&query=Citrus+Trails+Community+Park%2C+26351+W+Park+Ave%2C+Loma+Linda%2C+CA+92354',
  orangeBlossom: 'https://www.google.com/maps/search/?api=1&query=Orange+Blossom+Trail%2C+Redlands%2C+CA',
};

const PROGRAMS = [
  {
    id: 'regular',
    titleKey: 'program.regularTitle',
    tagKey: 'program.regularTag',
    overviewKey: 'program.regularOverview',
    effortKey: 'program.regularEffort',
    howKey: 'program.regularHow',
    tipKey: 'program.regularTip',
    meet: {
      whenKey: 'program.regularWhen',
      distanceKey: 'program.regularDistance',
      place: 'Citrus Trails Community Park',
      mapUrl: MAP_LINKS.citrusTrails,
    },
  },
  {
    id: 'lsd',
    titleKey: 'program.lsdTitle',
    tagKey: 'program.lsdTag',
    overviewKey: 'program.lsdOverview',
    effortKey: 'program.lsdEffort',
    howKey: 'program.lsdHow',
    tipKey: 'program.lsdTip',
    meet: {
      whenKey: 'program.lsdWhen',
      distanceKey: 'program.lsdDistance',
      place: 'Orange Blossom Trail',
      mapUrl: MAP_LINKS.orangeBlossom,
    },
  },
  {
    id: 'trail',
    titleKey: 'program.trailTitle',
    tagKey: 'program.trailTag',
    overviewKey: 'program.trailOverview',
    effortKey: 'program.trailEffort',
    howKey: 'program.trailHow',
    tipKey: 'program.trailTip',
    meet: {
      whenKey: 'program.trailWhen',
      distanceKey: 'program.trailDistance',
      placeKey: 'program.trailPlace',
    },
  },
  {
    id: 'interval',
    titleKey: 'program.intervalTitle',
    tagKey: 'program.intervalTag',
    overviewKey: 'program.intervalOverview',
    effortKey: 'program.intervalEffort',
    howKey: 'program.intervalHow',
    tipKey: 'program.intervalTip',
  },
  {
    id: 'hill',
    titleKey: 'program.hillTitle',
    tagKey: 'program.hillTag',
    overviewKey: 'program.hillOverview',
    effortKey: 'program.hillEffort',
    howKey: 'program.hillHow',
    tipKey: 'program.hillTip',
  },
];

// OC Half Marathon race-prep milestones. `id` is the program_notes key.
const RACE_SCHEDULE = [
  { id: 'build_7_9', date: '2/7 – 3/7', titleKey: 'program.msBuild79' },
  { id: 'build_10_plus', date: '3/14 – 4/18', titleKey: 'program.msBuild10Plus' },
  { id: 'taper_no_carb', date: '4/25 – 4/29', titleKey: 'program.msTaperNoCarb' },
  { id: 'carb_load', date: '4/30 – 5/1', titleKey: 'program.msCarbLoad' },
  { id: 'bib_pickup', date: '5/1', titleKey: 'program.msBibPickup' },
  { id: 'race_day', date: '5/2', titleKey: 'program.msRaceDay' },
];

// Local mirror of the coach notes — keeps notes visible offline and acts as a
// graceful fallback if the program_notes table has not been created yet.
const NOTES_LS_KEY = 'llrc_program_notes_v1';

function readLocalNotes() {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(NOTES_LS_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (e) {
    return {};
  }
}

function writeLocalNotes(map) {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(NOTES_LS_KEY, JSON.stringify(map));
  } catch (e) {
    /* storage unavailable — notes still live in React state */
  }
}

export default function ProgramTab({ t, now, ads, me, api, showToast }) {
  const [open, setOpen] = useState('regular');
  const isCoach = Boolean(me && me.role === 'coach');
  const days = raceDaysLeft(now);
  const progress = days <= 0 ? 100 : Math.max(4, Math.min(100, Math.round(((140 - days) / 140) * 100)));

  // ---- OC Half Marathon race-prep schedule + coach notes ----
  const [raceOpen, setRaceOpen] = useState(false);
  const [notes, setNotes] = useState(() => readLocalNotes());
  const [notesLoaded, setNotesLoaded] = useState(false);
  const [activeId, setActiveId] = useState(null);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        if (!api || typeof api.getProgramNotes !== 'function') throw new Error('no api');
        const rows = await api.getProgramNotes();
        if (!alive) return;
        const map = { ...readLocalNotes() };
        for (const r of rows || []) {
          if (r && r.id) map[r.id] = r;
        }
        setNotes(map);
        writeLocalNotes(map);
      } catch (e) {
        // Table not ready / offline: keep the local mirror so the UI still works.
        if (alive) setNotes(readLocalNotes());
      } finally {
        if (alive) setNotesLoaded(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, [api]);

  const activeMilestone = activeId ? RACE_SCHEDULE.find((m) => m.id === activeId) || null : null;
  const activeNote = activeId ? notes[activeId] : null;
  const activeHasNote = Boolean(activeNote && String(activeNote.content || '').trim());

  const openMilestone = (id) => {
    setDraft(String(notes[id]?.content || ''));
    setActiveId(id);
  };

  const closeMilestone = () => {
    if (saving) return;
    setActiveId(null);
  };

  const saveActiveNote = async () => {
    if (!activeId || saving) return;
    const id = activeId;
    const content = draft.trim();
    const author = me && me.name ? me.name : '';
    setSaving(true);
    const localRow = { id, content, updated_by: author, updated_at: new Date().toISOString() };
    try {
      if (!api || typeof api.saveProgramNote !== 'function') throw new Error('no api');
      const saved = await api.saveProgramNote(id, content, author);
      const row = saved && saved.id ? saved : localRow;
      setNotes((prev) => {
        const next = { ...prev, [id]: row };
        writeLocalNotes(next);
        return next;
      });
      showToast?.(t('program.noteSaved'));
      setActiveId(null);
    } catch (e) {
      // Graceful fallback: save on this device so writing never dead-ends.
      setNotes((prev) => {
        const next = { ...prev, [id]: localRow };
        writeLocalNotes(next);
        return next;
      });
      showToast?.(t('program.noteSavedLocal'));
      setActiveId(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="tab-content">
      <section className={`card race-card ${raceOpen ? 'is-open' : ''}`}>
        <button
          type="button"
          className="race-toggle"
          onClick={() => setRaceOpen((o) => !o)}
          aria-expanded={raceOpen}
          aria-controls="race-schedule"
        >
          <span className="race-top">
            <span className="round-icon">
              <Icon name="flag" size={18} />
            </span>
            <span className="race-main">
              <span className="muted small race-label">{t('program.raceLabel')}</span>
              <span className="race-name" role="heading" aria-level={2}>
                {t('program.raceName')}
              </span>
              <span className="race-date">{t('program.raceDate')}</span>
            </span>
            <span className="race-countdown">
              <span className="race-d">
                {days > 0 ? t('program.daysToGo', { n: days }) : days === 0 ? t('program.raceDay') : t('program.racePast')}
              </span>
              {days > 0 ? (
                <span className="race-weeks">{t('program.weeksToGo', { n: Math.ceil(days / 7) })}</span>
              ) : null}
            </span>
          </span>
          <span className="progress-bar race-progress">
            <span style={{ width: `${progress}%` }} />
          </span>
          <span className="muted small race-note">{t('program.raceNote')}</span>
          <span className="race-cue">
            <span>{raceOpen ? t('program.hideSchedule') : t('program.showSchedule')}</span>
            <Icon name={raceOpen ? 'chevronUp' : 'chevronDown'} size={17} strokeWidth={2.2} />
          </span>
        </button>

        {raceOpen ? (
          <ul id="race-schedule" className="race-schedule" aria-label={t('program.scheduleTitle')}>
            {RACE_SCHEDULE.map((m) => {
              const note = notes[m.id];
              const written = Boolean(note && String(note.content || '').trim());
              return (
                <li key={m.id}>
                  <button
                    type="button"
                    className={`race-row ${written ? 'has-note' : ''}`}
                    onClick={() => openMilestone(m.id)}
                    aria-label={`${m.date} · ${t(m.titleKey)}`}
                    aria-haspopup="dialog"
                  >
                    <span className="race-row-main">
                      <span className="race-row-date">{m.date}</span>
                      <span className="race-row-title">{t(m.titleKey)}</span>
                    </span>
                    {written || isCoach ? (
                      <span className={`race-row-pencil ${written ? 'is-set' : ''}`} aria-hidden="true">
                        <Icon name="edit" size={13} strokeWidth={2.1} />
                      </span>
                    ) : null}
                    <Icon name="chevronRight" size={16} strokeWidth={2.2} />
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}
      </section>

      <h2 className="section-title">{t('program.programTitle')}</h2>
      <p className="muted small section-sub">{t('program.programSub')}</p>

      {PROGRAMS.map((p) => {
        const isOpen = open === p.id;
        return (
          <section key={p.id} className={`card program-card ${isOpen ? 'is-open' : ''}`}>
            <button
              type="button"
              className="program-head"
              onClick={() => setOpen(isOpen ? null : p.id)}
              aria-expanded={isOpen}
            >
              <span className="program-head-left">
                <span className="program-title">{t(p.titleKey)}</span>
                <span className="program-tag">{t(p.tagKey)}</span>
              </span>
              <Icon name={isOpen ? 'chevronUp' : 'chevronDown'} size={18} />
            </button>
            {isOpen ? (
              <div className="program-body">
                {p.meet ? (
                  <div className="program-block program-meet">
                    <div className="program-block-label">{t('program.meetLabel')}</div>
                    <div className="meet-list">
                      <div className="meet-row">
                        <span className="meet-icon">
                          <Icon name="clock" size={15} strokeWidth={2.1} />
                        </span>
                        <span className="meet-text meet-when">{t(p.meet.whenKey)}</span>
                      </div>
                      <div className="meet-row">
                        <span className="meet-icon">
                          <Icon name="route" size={15} strokeWidth={2.1} />
                        </span>
                        <span className="meet-text meet-distance">{t(p.meet.distanceKey)}</span>
                      </div>
                      <div className="meet-row">
                        <span className="meet-icon">
                          <Icon name="pin" size={15} strokeWidth={2.1} />
                        </span>
                        <span className="meet-text">
                          <span className="meet-place">{p.meet.placeKey ? t(p.meet.placeKey) : p.meet.place}</span>
                          {p.meet.mapUrl ? (
                            <a
                              className="meet-map"
                              href={p.meet.mapUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              {t('program.openMap')}
                            </a>
                          ) : null}
                        </span>
                      </div>
                    </div>
                  </div>
                ) : null}
                <p className="program-overview">{t(p.overviewKey)}</p>
                <div className="program-block">
                  <div className="program-block-label">{t('program.effortLabel')}</div>
                  <p>{t(p.effortKey)}</p>
                </div>
                <div className="program-block">
                  <div className="program-block-label">{t('program.howLabel')}</div>
                  <p>{t(p.howKey)}</p>
                </div>
                <div className="program-block program-tip">
                  <div className="program-block-label">{t('program.tipLabel')}</div>
                  <p>{t(p.tipKey)}</p>
                </div>
              </div>
            ) : null}
          </section>
        );
      })}

      <Modal
        open={Boolean(activeMilestone)}
        title={t('program.noteModalTitle')}
        onClose={closeMilestone}
        footer={
          activeMilestone ? (
            isCoach ? (
              <>
                <button type="button" className="btn btn-ghost" onClick={closeMilestone} disabled={saving}>
                  {t('common.cancel')}
                </button>
                <button type="button" className="btn btn-primary" onClick={saveActiveNote} disabled={saving}>
                  {saving ? t('common.saving') : t('common.save')}
                </button>
              </>
            ) : (
              <button type="button" className="btn btn-ghost" onClick={closeMilestone}>
                {t('common.close')}
              </button>
            )
          ) : null
        }
      >
        {activeMilestone ? (
          <>
            <div className="race-modal-head">
              <span className="race-modal-date">{activeMilestone.date}</span>
              <span className="race-modal-title">{t(activeMilestone.titleKey)}</span>
            </div>
            <div className="note-block">
              <div className="note-block-label">{t('program.noteTitle')}</div>
              {isCoach ? (
                <>
                  <textarea
                    className="input textarea note-textarea"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={t('program.notePlaceholder')}
                    rows={5}
                    maxLength={2000}
                    aria-label={t('program.noteTitle')}
                  />
                  <div className="note-meta">
                    {activeHasNote && activeNote.updated_by
                      ? t('program.noteSavedBy', { name: activeNote.updated_by })
                      : t('program.noteEmpty')}
                  </div>
                </>
              ) : !notesLoaded ? (
                <p className="note-empty">{t('common.loading')}</p>
              ) : activeHasNote ? (
                <>
                  <p className="note-content">{activeNote.content}</p>
                  {activeNote.updated_by ? (
                    <div className="note-meta">{t('program.noteSavedBy', { name: activeNote.updated_by })}</div>
                  ) : null}
                </>
              ) : (
                <p className="note-empty">{t('program.noteEmpty')}</p>
              )}
            </div>
          </>
        ) : null}
      </Modal>

      <AdsForPlacement ads={ads} placement="program" t={t} />
    </div>
  );
}
