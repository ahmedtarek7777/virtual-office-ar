/* main.js — routing, chrome, theme */
(function (VO) {
  'use strict';

  var viewEl = document.getElementById('view');
  var tabbar = document.getElementById('tabbar');
  var currentView = 'office';
  var ICONS = {
    office: '<path d="M3 10.5 12 4l9 6.5V20H3z"/><path d="M9.5 20v-5h5v5"/>',
    team: '<circle cx="9" cy="8" r="3"/><path d="M3.5 20a5.5 5.5 0 0 1 11 0"/><path d="M16 6.5a2.6 2.6 0 0 1 0 5"/><path d="M17.5 20a5.2 5.2 0 0 0-2-4.1"/>',
    tasks: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M8 3v3M16 3v3M3.5 9.5h17"/><path d="M8.5 13.5h4M8.5 16.5h7"/>',
    today: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    leads: '<path d="M4 19V9M10 19V5M16 19v-7M22 19H2"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1V21a2 2 0 1 1-4 0v-.1A1.6 1.6 0 0 0 7.5 19.4a1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0-1.1-2.7H1a2 2 0 1 1 0-4h.1A1.6 1.6 0 0 0 2.6 7.5a1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H7a1.6 1.6 0 0 0 1-1.5V1a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 2.7 1.1 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V7a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z"/>',
    client: '<path d="M4 7h16v12H4z"/><path d="M9 7V5h6v2"/><path d="M4 12h16"/>'
  };

  function tabsFor(s) {
    var role = s.settings.role;
    if (role === 'client') return [{ id: 'client', label: 'مشروعي' }, { id: 'office', label: 'المقر' }];
    var tabs = [
      { id: 'office', label: 'المكتب' },
      { id: 'team', label: 'الفريق' },
      { id: 'tasks', label: 'المهام' },
      { id: 'today', label: 'اليوم' }
    ];
    if (role === 'owner' && s.settings.showLeads) tabs.push({ id: 'leads', label: 'العملاء' });
    if (role === 'owner') tabs.push({ id: 'settings', label: 'الإعدادات' });
    return tabs;
  }

  function applyTheme(s) {
    document.documentElement.setAttribute('data-theme', s.company.theme === 'light' ? 'light' : 'dark');
    document.documentElement.style.setProperty('--accent', s.company.accent || '#d4af37');
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', s.company.theme === 'light' ? '#eef1f6' : '#0a0d12');
  }

  function renderChrome(s) {
    document.getElementById('brandMark').textContent = s.company.logo || 'م';
    document.getElementById('brandName').textContent = s.company.name || 'المقر';
    document.getElementById('brandField').textContent = s.company.field || 'مكتب افتراضي';
    document.getElementById('roleSelect').value = s.settings.role;

    var tabs = tabsFor(s);
    if (!tabs.some(function (t) { return t.id === currentView; })) currentView = tabs[0].id;
    var b = VO.todayBuckets(s);
    var badgeCount = b.overdue.length + b.decisions.length;
    tabbar.innerHTML = tabs.map(function (t) {
      return '<button class="tab" type="button" data-tab="' + t.id + '" aria-current="' + (t.id === currentView) + '">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[t.id] || '') + '</svg>' +
        '<span>' + t.label + (t.id === 'today' && badgeCount ? ' (' + badgeCount + ')' : '') + '</span></button>';
    }).join('');
    Array.prototype.forEach.call(tabbar.querySelectorAll('[data-tab]'), function (btn) {
      btn.addEventListener('click', function () { go(btn.getAttribute('data-tab')); });
    });
  }

  function updateSyncChip() {
    var info = VO.store.syncInfo();
    var chip = document.getElementById('syncChip');
    chip.setAttribute('data-state', info.state);
    var label = info.message;
    if (window.innerWidth < 480) {
      label = info.state === 'local' ? 'محفوظ' : info.state === 'synced' ? 'متزامن' : info.state === 'syncing' ? '…' : 'أوفلاين';
    }
    chip.innerHTML = '<span class="dot"></span>' + label;
    chip.title = info.message;
  }

  function render() {
    var s = VO.store.get();
    applyTheme(s);
    renderChrome(s);
    VO.ui.render(currentView, viewEl, s);
    updateSyncChip();
  }

  function go(view) {
    if (view !== currentView) {
      currentView = view;
      VO.ui.destroyScene();
      viewEl.innerHTML = '';
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    render();
  }

  VO.go = go;

  document.getElementById('roleSelect').addEventListener('change', function (e) {
    var role = e.target.value;
    VO.store.update(function (draft) { draft.settings.role = role; return true; });
    VO.ui.toast(role === 'owner' ? 'وضع المالك: كل شيء متاح' : role === 'team' ? 'وضع عضو فريق: مهام الأقسام بس' : 'وضع عميل: مشروعه ومخرجاته فقط');
  });

  document.getElementById('brandBtn').addEventListener('click', function () { go('office'); });
  document.getElementById('syncChip').addEventListener('click', function () {
    VO.ui.toast('بيتزامن…');
    VO.store.syncNow().then(function () { VO.ui.toast('تمت المزامنة'); });
  });
  document.addEventListener('vo:sync', updateSyncChip);

  VO.store.on(render);

  // start
  VO.store.init();
  render();
  window.addEventListener('load', function () {
    if (VO.store.get().settings.role === 'client') go('client');
  });
})(window.VO);
