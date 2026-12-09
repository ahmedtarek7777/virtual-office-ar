/* store.js — local-first state, plus a small remote mirror so a second device
   opens the same office. Local storage is the source of truth on each device. */
window.VO = window.VO || {};
(function (VO) {
  'use strict';

  var LS_STATE = 'vo.state.v1';
  var LS_PREFS = 'vo.prefs.v1';
  var listeners = [];
  var sync = { state: 'local', message: 'محفوظ على الجهاز', lastPush: 0, lastPull: 0, configured: false };
  var pushTimer = null;
  var state = null;

  function emit() {
    listeners.forEach(function (fn) { try { fn(state); } catch (e) { console.error(e); } });
  }

  function readLS(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }
  function writeLS(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch (e) { return false; }
  }

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function normalise(s) {
    if (!s || typeof s !== 'object') return VO.initialState();
    if (!s.company) s.company = VO.initialState().company;
    if (!s.settings) s.settings = VO.initialState().settings;
    if (!Array.isArray(s.departments)) s.departments = [];
    if (!Array.isArray(s.people)) s.people = [];
    if (!Array.isArray(s.tasks)) s.tasks = [];
    if (!Array.isArray(s.leads)) s.leads = [];
    if (!Array.isArray(s.activity)) s.activity = [];
    if (typeof s.updatedAt !== 'number') s.updatedAt = 0;
    if (s.settings.role !== 'owner' && s.settings.role !== 'team' && s.settings.role !== 'client') s.settings.role = 'owner';
    s.people.forEach(function (p) {
      if (!Array.isArray(p.deptIds)) p.deptIds = p.deptId ? [p.deptId] : [];
      if (!Array.isArray(p.responsibilities)) p.responsibilities = [];
      if (!Array.isArray(p.delivers)) p.delivers = [];
      if (!p.kind) p.kind = 'demo';
    });
    s.tasks.forEach(function (t) {
      if (!Array.isArray(t.handoffs)) t.handoffs = [];
      if (!t.status) t.status = 'new';
    });
    return s;
  }

  /* ---------- remote mirror ---------- */
  function remoteURL() { return VO.APP.sync.base + VO.APP.sync.docId; }

  sync.configured = !!(VO.APP.sync && VO.APP.sync.enabled);

  function setSync(stateName, message) {
    sync.state = stateName;
    sync.message = message;
    document.dispatchEvent(new CustomEvent('vo:sync', { detail: sync }));
  }

  function pull() {
    if (!VO.APP.sync.enabled) return Promise.resolve(false);
    setSync('syncing', 'بيتزامن…');
    return fetch(remoteURL(), { cache: 'no-store' })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (json) {
        var remote = json && json.data && json.data.state ? json.data.state : null;
        sync.lastPull = Date.now();
        if (!remote || !remote.updatedAt) {
          // nothing stored yet — publish what this device has
          schedulePush(0);
          setSync('local', 'محفوظ على الجهاز');
          return false;
        }
        if (remote.updatedAt > (state.updatedAt || 0)) {
          state = normalise(remote);
          writeLS(LS_STATE, state);
          setSync('synced', 'متزامن مع الأجهزة');
          emit();
          return true;
        }
        setSync('synced', 'متزامن مع الأجهزة');
        return false;
      })
      .catch(function (err) {
        console.warn('pull failed', err);
        setSync('error', 'المزامنة متوقفة — الحفظ على الجهاز شغال');
        return false;
      });
  }

  function push() {
    if (!VO.APP.sync.enabled) return Promise.resolve(false);
    var payload = { name: VO.APP.sync.name, data: { state: state, pushedAt: Date.now() } };
    setSync('syncing', 'بيتحفظ…');
    return fetch(remoteURL(), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        sync.lastPush = Date.now();
        setSync('synced', 'متزامن مع الأجهزة');
        return true;
      })
      .catch(function (err) {
        console.warn('push failed', err);
        setSync('error', 'الحفظ على الجهاز بس — المزامنة فشلت');
        return false;
      });
  }

  function schedulePush(delay) {
    clearTimeout(pushTimer);
    pushTimer = setTimeout(function () { push(); }, typeof delay === 'number' ? delay : 800);
  }

  /* ---------- public ---------- */
  var Store = {
    init: function () {
      var local = readLS(LS_STATE, null);
      state = normalise(local || VO.initialState());
      writeLS(LS_STATE, state);
      setSync('local', 'محفوظ على الجهاز');
      pull();
      window.addEventListener('focus', function () {
        if (Date.now() - sync.lastPull > 20000 && !pushTimer) pull();
      });
      document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'hidden') push();
        else if (Date.now() - sync.lastPull > 20000) pull();
      });
      window.addEventListener('pagehide', function () { push(); });
      return state;
    },
    get: function () { return state; },
    on: function (fn) { listeners.push(fn); return function () { listeners = listeners.filter(function (f) { return f !== fn; }); }; },
    update: function (mutator, activityText) {
      var draft = clone(state);
      var result = mutator(draft);
      if (result === false) return false;
      draft.updatedAt = Date.now();
      if (activityText) {
        draft.activity.unshift({ at: draft.updatedAt, text: activityText });
        draft.activity = draft.activity.slice(0, 60);
      }
      state = normalise(draft);
      writeLS(LS_STATE, state);
      emit();
      schedulePush();
      return true;
    },
    replace: function (next, activityText) {
      state = normalise(clone(next));
      state.updatedAt = Date.now();
      if (activityText) state.activity.unshift({ at: state.updatedAt, text: activityText });
      writeLS(LS_STATE, state);
      emit();
      schedulePush(0);
    },
    syncNow: function () { return pull().then(function () { return push(); }); },
    syncInfo: function () { return sync; },
    prefs: function () { return readLS(LS_PREFS, { view: '3d' }); },
    setPrefs: function (patch) {
      var p = readLS(LS_PREFS, { view: '3d' });
      Object.keys(patch).forEach(function (k) { p[k] = patch[k]; });
      writeLS(LS_PREFS, p);
      return p;
    },
    exportJSON: function () { return JSON.stringify(state, null, 2); },
    importJSON: function (text) {
      var parsed = JSON.parse(text);
      if (!parsed || !parsed.people || !parsed.tasks) throw new Error('ملف غير صالح');
      Store.replace(parsed, 'تم استيراد نسخة من البيانات.');
      return true;
    }
  };

  VO.store = Store;
})(window.VO);
