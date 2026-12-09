/* ui.js — views, sheets and forms */
window.VO = window.VO || {};
(function (VO) {
  'use strict';

  var sceneRef = null;
  var sceneHost = null;

  /* ---------- helpers ---------- */
  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function el(html) {
    var d = document.createElement('div');
    d.innerHTML = html.trim();
    return d.firstElementChild;
  }
  function toast(msg) {
    var t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.remove('show'); }, 2400);
  }
  function statusPill(statusId) {
    var st = VO.statusOf(statusId);
    return '<span class="pill ' + st.cls + '">' + esc(st.label) + '</span>';
  }
  function kindPill(p) {
    var k = VO.PERSON_KINDS[p.kind] || VO.PERSON_KINDS.demo;
    return '<span class="pill ' + k.cls + '">' + esc(k.label) + '</span>';
  }
  function avatarHTML(s, p, size) {
    var color = VO.personColor(s, p);
    var st = size || 34;
    return '<span class="av" style="width:' + st + 'px;height:' + st + 'px;background:' + esc(color) + '">' +
      esc(VO.initials(p.name)) + '</span>';
  }
  function dueLabel(t) {
    var d = VO.daysUntil(t.due);
    if (t.status === 'done') return { text: 'مكتملة', cls: '' };
    if (d === null) return { text: 'بدون موعد', cls: '' };
    if (d < 0) return { text: 'متأخر ' + Math.abs(d) + ' يوم', cls: 'due-bad' };
    if (d === 0) return { text: 'مستحق اليوم', cls: 'due-warn' };
    return { text: 'بعد ' + d + ' يوم', cls: '' };
  }

  /* ---------- sheet ---------- */
  function openSheet(cfg) {
    closeSheet();
    var backdrop = el('<div class="sheet-backdrop"></div>');
    var sheet = el(
      '<div class="sheet" role="dialog" aria-modal="true" aria-label="' + esc(cfg.title) + '">' +
      '<div class="sheet-head"><div><h2>' + esc(cfg.title) + '</h2>' +
      (cfg.sub ? '<p class="sub">' + esc(cfg.sub) + '</p>' : '') +
      '</div><button class="sheet-close" type="button" aria-label="إغلاق">×</button></div>' +
      '<div class="sheet-body"></div>' +
      '</div>'
    );
    var body = sheet.querySelector('.sheet-body');
    body.innerHTML = cfg.body || '';
    var actions = el('<div class="sheet-actions"></div>');
    (cfg.actions || []).forEach(function (a) {
      var b = el('<button type="button" class="btn ' + (a.cls || '') + '">' + esc(a.label) + '</button>');
      b.addEventListener('click', function () { a.onClick(sheet, closeSheet); });
      actions.appendChild(b);
    });
    if ((cfg.actions || []).length) body.appendChild(actions);

    backdrop.appendChild(sheet);
    document.getElementById('sheetRoot').appendChild(backdrop);
    backdrop.addEventListener('click', function (e) { if (e.target === backdrop) closeSheet(); });
    sheet.querySelector('.sheet-close').addEventListener('click', closeSheet);
    document.addEventListener('keydown', onKey);
    if (cfg.onMount) cfg.onMount(sheet);
    var first = sheet.querySelector('input,textarea,select,button.btn-primary');
    if (first && window.innerWidth > 720) first.focus();
    return sheet;
  }
  function onKey(e) { if (e.key === 'Escape') closeSheet(); }
  function closeSheet() {
    var root = document.getElementById('sheetRoot');
    if (root) root.innerHTML = '';
    document.removeEventListener('keydown', onKey);
  }
  function val(scope, name) {
    var f = scope.querySelector('[name="' + name + '"]') || scope.querySelector('#' + name);
    return f ? f.value : '';
  }
  function checkedDepts(scope) {
    return Array.prototype.slice.call(scope.querySelectorAll('input[name="dept"]:checked')).map(function (i) { return i.value; });
  }

  /* ---------- office ---------- */
  function officeHTML(s, mode) {
    var b = VO.todayBuckets(s);
    var stage = mode === '2d'
      ? '<div class="row-between" style="margin:2px 2px 8px">' +
        '<span class="tiny muted">عرض 2D — نفس الوظائف، أخف على الموبايل</span>' +
        '<button class="btn btn-sm" type="button" data-view="3d">العرض ثلاثي الأبعاد</button></div>' + floor2dHTML(s)
      : '<div class="office-wrap">' +
        '<canvas class="office-canvas" id="officeCanvas" aria-label="مقر ثلاثي الأبعاد"></canvas>' +
        '<div class="office-overlay">' +
        '<div class="view-toggle" role="group" aria-label="طريقة العرض">' +
        '<button type="button" data-view="3d">3D</button>' +
        '<button type="button" data-view="2d">2D</button>' +
        '</div>' +
        '<div class="office-hint" id="officeHint">اسحب للدوران · اضغط على شخص أو قسم</div>' +
        '</div>' +
        '</div>';
    return stage +
      '<div class="today-strip">' +
      '<button class="today-cell" type="button" data-go="today" data-tone="' + (b.overdue.length ? 'bad' : '') + '">' +
      '<strong>' + b.overdue.length + '</strong><span>متأخر</span></button>' +
      '<button class="today-cell" type="button" data-go="today" data-tone="' + (b.today.length ? 'warn' : '') + '">' +
      '<strong>' + b.today.length + '</strong><span>مستحق اليوم</span></button>' +
      '<button class="today-cell" type="button" data-go="today" data-tone="' + (b.decisions.length ? 'info' : '') + '">' +
      '<strong>' + b.decisions.length + '</strong><span>بانتظار قرارك</span></button>' +
      '</div>' +
      '<div class="section-head"><h2>تنقل سريع</h2><span class="hint">' + s.people.length + ' شخص · ' + s.departments.length + ' قسم</span></div>' +
      '<div class="legend">' +
      s.departments.map(function (d) {
        return '<button class="legend-item" type="button" data-dept="' + esc(d.id) + '">' +
          '<span class="legend-swatch" style="background:' + esc(d.color) + '"></span>' + esc(d.name) +
          ' <span style="opacity:.6">' + VO.peopleOf(s, d.id).length + '</span></button>';
      }).join('') +
      '</div>' +
      '<div class="section-head"><h2>الفريق</h2><span class="hint">اضغط على أي شخص</span></div>' +
      '<div class="list">' + s.people.map(function (p) { return personRow(s, p); }).join('') + '</div>';
  }

  function floor2dHTML(s) {
    return '<div class="floor2d">' + s.departments.map(function (d) {
      var people = VO.peopleOf(s, d.id);
      var tasks = s.tasks.filter(function (t) {
        var o = VO.person(s, t.ownerId);
        return o && (o.deptIds || []).indexOf(d.id) !== -1 && t.status !== 'done';
      });
      return '<div class="zone" style="--zc:' + esc(d.color) + '">' +
        '<div class="row-between"><h3>' + esc(d.name) + '</h3><span class="tiny muted">' + tasks.length + ' مهمة مفتوحة</span></div>' +
        '<p class="tiny muted" style="margin:2px 0 0">' + esc(d.desc || '') + '</p>' +
        '<div class="people">' + (people.length ? people.map(function (p) {
          return '<button class="avatar-chip" type="button" data-person="' + esc(p.id) + '">' +
            '<span class="av" style="width:22px;height:22px;border-radius:50%;display:grid;place-items:center;font-size:10px;font-weight:700;background:' + esc(d.color) + ';color:#0b0f14">' +
            esc(VO.initials(p.name)) + '</span>' + esc(p.name.replace(/\s*\(تجريبي\)\s*/, '')) + '</button>';
        }).join('') : '<span class="tiny muted">لا يوجد أعضاء</span>') + '</div>' +
        '</div>';
    }).join('') + '</div>';
  }

  function personRow(s, p) {
    var open = VO.tasksOf(s, p.id).filter(function (t) { return t.status !== 'done'; });
    var depts = (p.deptIds || []).map(function (d) { return VO.deptName(s, d); }).join(' · ');
    var av = p.availability === 'available' ? 'متاح' : p.availability === 'busy' ? 'مشغول' : 'بعيد';
    return '<button class="item" type="button" data-person="' + esc(p.id) + '">' +
      avatarHTML(s, p) +
      '<span class="body">' +
      '<p class="title">' + esc(p.name) + '</p>' +
      '<p class="sub">' + esc(p.title || 'بدون مسمى') + ' — ' + esc(depts || 'بدون قسم') + '</p>' +
      '<span class="meta">' + kindPill(p) + '<span class="pill">' + esc(av) + '</span>' +
      '<span class="pill">' + open.length + ' مهمة مفتوحة</span></span>' +
      '</span></button>';
  }

  /* ---------- team ---------- */
  function teamHTML(s) {
    var canEdit = VO.canEdit(s);
    return '<h1 class="page-title">الفريق</h1>' +
      '<p class="page-sub">' + (canEdit ? 'كل شخص هنا شخصية تجريبية لحد ما نربط حسابات حقيقية. تقدر تعدّل أو تحذف أي دور.' : 'أنت بتشوف الفريق في وضع القراءة فقط.') + '</p>' +
      (canEdit ? '<button class="btn btn-primary btn-block" type="button" id="addPerson">+ إضافة عضو</button>' : '') +
      '<div class="list" style="margin-top:12px">' + s.people.map(function (p) { return personRow(s, p); }).join('') + '</div>';
  }

  /* ---------- tasks ---------- */
  function tasksHTML(s) {
    var canEdit = VO.canEdit(s);
    var tasks = VO.visibleTasks(s);
    var cols = VO.STATUS.map(function (st) {
      var list = tasks.filter(function (t) { return t.status === st.id; });
      return '<div class="col"><div class="col-head"><span>' + esc(st.label) + '</span><span class="count">' + list.length + '</span></div>' +
        (list.length ? list.map(function (t) { return taskCard(s, t); }).join('') : '<p class="tiny muted" style="margin:6px 2px">لا يوجد</p>') +
        '</div>';
    }).join('');
    return '<h1 class="page-title">المهام</h1>' +
      '<p class="page-sub">لكل مهمة مسؤول واحد عن التسليم. نقل المهمة لقسم تاني بيسجّل مين سلّم وإيه اللي اتسلّم.</p>' +
      (canEdit ? '<button class="btn btn-primary btn-block" type="button" id="addTask">+ مهمة جديدة</button>' : '') +
      '<div class="kanban" style="margin-top:12px">' + cols + '</div>';
  }

  function taskCard(s, t) {
    var owner = VO.person(s, t.ownerId);
    var due = dueLabel(t);
    return '<div class="tcard" data-task="' + esc(t.id) + '" role="button" tabindex="0">' +
      '<h4>' + esc(t.title) + '</h4>' +
      '<div class="sub">' + esc(owner ? owner.name.replace(/\s*\(تجريبي\)\s*/, '') : 'بدون مسؤول') + ' · ' + esc(t.project || 'بدون مشروع') + '</div>' +
      '<div class="due ' + due.cls + '">' + esc(due.text) + '</div>' +
      '</div>';
  }

  /* ---------- today ---------- */
  function todayHTML(s) {
    var b = VO.todayBuckets(s);
    function block(title, list, tone, hint) {
      return '<div class="section-head"><h2>' + esc(title) + '</h2><span class="hint">' + esc(hint) + '</span></div>' +
        (list.length ? '<div class="list">' + list.map(function (t) {
          var owner = VO.person(s, t.ownerId);
          var due = dueLabel(t);
          return '<button class="item" type="button" data-task="' + esc(t.id) + '">' +
            '<span class="body"><p class="title">' + esc(t.title) + '</p>' +
            '<p class="sub">' + esc(owner ? owner.name.replace(/\s*\(تجريبي\)\s*/, '') : '') + ' · ' + esc(t.project || '') + '</p>' +
            '<span class="meta">' + statusPill(t.status) + '<span class="pill ' + (tone === 'bad' ? 'st-doing' : '') + '">' + esc(due.text) + '</span></span>' +
            '</span></button>';
        }).join('') + '</div>' : '<div class="empty">لا يوجد</div>');
    }
    return '<h1 class="page-title">لوحة اليوم</h1>' +
      '<p class="page-sub">المتأخر، المطلوب اليوم، وما ينتظر قرارك.</p>' +
      block('متأخر', b.overdue, 'bad', b.overdue.length + ' مهمة') +
      block('مستحق اليوم', b.today, 'warn', b.today.length + ' مهمة') +
      block('بانتظار قرارك', b.decisions, 'info', b.decisions.length + ' مهمة في المراجعة');
  }

  /* ---------- leads ---------- */
  function leadsHTML(s) {
    var canEdit = VO.canEdit(s);
    return '<h1 class="page-title">العملاء المحتملون</h1>' +
      '<p class="page-sub">سجل بسيط: المرحلة، آخر تواصل، الإجراء التالي وموعده.</p>' +
      (canEdit ? '<button class="btn btn-primary btn-block" type="button" id="addLead">+ عميل محتمل</button>' : '') +
      '<div class="list" style="margin-top:12px">' + (s.leads.length ? s.leads.map(function (l) {
        var overdue = l.nextActionAt && l.nextActionAt < VO.todayISO();
        return '<button class="item" type="button" data-lead="' + esc(l.id) + '">' +
          '<span class="body"><p class="title">' + esc(l.name) + '</p>' +
          '<p class="sub">آخر تواصل: ' + esc(l.lastContact ? VO.formatDate(l.lastContact) : 'لا يوجد') + '</p>' +
          '<span class="meta"><span class="pill">' + esc(l.stage) + '</span>' +
          '<span class="pill ' + (overdue ? 'st-doing' : '') + '">' + esc(l.nextAction || 'بدون إجراء') + ' — ' + esc(l.nextActionAt ? VO.formatDate(l.nextActionAt) : 'بدون موعد') + '</span>' +
          '</span></span></button>';
      }).join('') : '<div class="empty">لا يوجد عملاء محتملون</div>') + '</div>';
  }

  /* ---------- client ---------- */
  function clientHTML(s) {
    var projects = VO.projects(s);
    var current = s.settings.clientProject || projects[0] || '';
    var tasks = current ? s.tasks.filter(function (t) { return t.project === current; }) : [];
    return '<h1 class="page-title">بوابة العميل</h1>' +
      '<p class="page-sub">العميل بيشوف مشروعه ومخرجاته بس — من غير إعدادات ولا بيانات باقي الفريق.</p>' +
      '<label class="field"><span>المشروع</span><select id="clientProject">' +
      (projects.length ? projects.map(function (p) {
        return '<option value="' + esc(p) + '"' + (p === current ? ' selected' : '') + '>' + esc(p) + '</option>';
      }).join('') : '<option value="">لا يوجد مشاريع بعد</option>') +
      '</select></label>' +
      '<div class="list">' + (tasks.length ? tasks.map(function (t) {
        var owner = VO.person(s, t.ownerId);
        return '<div class="item" style="cursor:default"><span class="body">' +
          '<p class="title">' + esc(t.title) + '</p>' +
          '<p class="sub">' + esc(t.output || 'بدون مخرج محدد') + '</p>' +
          '<span class="meta">' + statusPill(t.status) +
          '<span class="pill">' + esc(owner ? owner.title || '' : '') + '</span>' +
          '<span class="pill">' + esc(t.due ? VO.formatDate(t.due) : 'بدون موعد') + '</span></span>' +
          '</span></div>';
      }).join('') : '<div class="empty">لا يوجد مهام لهذا المشروع</div>') + '</div>';
  }

  /* ---------- settings ---------- */
  function settingsHTML(s) {
    var sync = VO.store.syncInfo();
    return '<h1 class="page-title">الإعدادات</h1>' +
      '<p class="page-sub">المالك بس اللي بيعدّل من هنا.</p>' +

      '<div class="settings-group card"><h3>هوية المقر</h3>' +
      '<label class="field"><span>اسم الشركة أو المشروع</span><input type="text" id="coName" value="' + esc(s.company.name) + '"></label>' +
      '<label class="field"><span>المجال والخدمات</span><input type="text" id="coField" value="' + esc(s.company.field) + '"></label>' +
      '<div class="field-grid">' +
      '<label class="field"><span>حرف الشعار</span><input type="text" id="coLogo" maxlength="2" value="' + esc(s.company.logo) + '"></label>' +
      '<label class="field"><span>اللون الأساسي</span><input type="color" id="coAccent" value="' + esc(s.company.accent) + '"></label>' +
      '</div>' +
      '<div class="field-grid">' +
      '<label class="field"><span>المظهر</span><select id="coTheme">' +
      VO.THEMES.map(function (t) { return '<option value="' + t.id + '"' + (s.company.theme === t.id ? ' selected' : '') + '>' + t.label + '</option>'; }).join('') +
      '</select></label>' +
      '<label class="field"><span>ترتيب المقر</span><select id="coLayout">' +
      VO.LAYOUTS.map(function (t) { return '<option value="' + t.id + '"' + (s.company.layout === t.id ? ' selected' : '') + '>' + t.label + '</option>'; }).join('') +
      '</select></label>' +
      '</div>' +
      '<label class="check" style="margin-bottom:10px"><input type="checkbox" id="showLeads"' + (s.settings.showLeads ? ' checked' : '') + '> إظهار سجل العملاء المحتملين</label>' +
      '<button class="btn btn-primary btn-block" type="button" id="saveCompany">حفظ هوية المقر</button>' +
      '</div>' +

      '<div class="settings-group card"><h3>الأقسام</h3>' +
      s.departments.map(function (d) {
        return '<div class="kv"><span><span class="legend-swatch" style="display:inline-block;background:' + esc(d.color) + ';margin-inline-end:7px"></span>' + esc(d.name) +
          '</span><span class="v"><button class="btn btn-sm" type="button" data-editdept="' + esc(d.id) + '">تعديل</button></span></div>';
      }).join('') +
      '<button class="btn btn-block" type="button" id="addDept" style="margin-top:10px">+ قسم جديد</button>' +
      '</div>' +

      '<div class="settings-group card"><h3>الصلاحيات</h3>' +
      '<div class="kv"><span>المالك</span><span class="v">كل شيء: الإعدادات، الصلاحيات، كل المهام</span></div>' +
      '<div class="kv"><span>عضو فريق</span><span class="v">يشوف مهام أقسامه ويحدّث حالتها</span></div>' +
      '<div class="kv"><span>عميل</span><span class="v">مشروعه ومخرجاته فقط</span></div>' +
      '<div class="banner" style="margin-top:10px">معاينة صلاحيات بس: مفيش حسابات حقيقية ولا تسجيل دخول مربوط. التبديل بين الأدوار بيغيّر اللي بتشوفه، مش بيحمي البيانات.</div>' +
      '</div>' +

      '<div class="settings-group card"><h3>المساعد الذكي والحسابات</h3>' +
      '<div class="kv off"><span>مساعد ذكي داخل المقر</span><span class="v">غير مربوط</span></div>' +
      '<div class="kv off"><span>أعضاء بحسابات حقيقية</span><span class="v">' + s.people.filter(function (p) { return p.kind === 'real'; }).length + ' عضو</span></div>' +
      '<p class="tiny muted" style="margin:8px 0 0">مفيش مساعد بينفّذ أو يبعت حاجة. أي شغل بيظهر هنا اتعمل يدوي من الشاشة.</p>' +
      '</div>' +

      '<div class="settings-group card"><h3>التكاملات</h3>' +
      [['التقويم', 'مواعيد المهام والاجتماعات'], ['CRM', 'مزامنة العملاء المحتملين'], ['إدارة المهام', 'تصدير واستيراد المهام'], ['الملفات', 'ربط المخرجات بملفات']].map(function (row) {
        return '<div class="kv off"><span>' + row[0] + '<br><span class="tiny muted">' + row[1] + '</span></span>' +
          '<span class="v"><button class="btn btn-sm" type="button" disabled>غير متصل</button></span></div>';
      }).join('') +
      '<p class="tiny muted" style="margin:8px 0 0">مفيش تكامل بيشتغل، ومفيش رسالة بتتبعت ولا بيانات خارجية بتتغير من غير موافقة صريحة.</p>' +
      '</div>' +

      '<div class="settings-group card"><h3>البيانات</h3>' +
      '<div class="kv"><span>حالة الحفظ</span><span class="v" id="syncState">' + esc(sync.message) + '</span></div>' +
      '<div class="kv"><span>آخر حفظ</span><span class="v">' + (s.updatedAt ? esc(VO.formatWhen(s.updatedAt)) : '—') + '</span></div>' +
      '<div class="kv"><span>مزامنة بين الأجهزة</span><span class="v">' + (sync.configured ? 'مربوطة' : 'غير مربوطة — محتاجة ربط خارجي') + '</span></div>' +
      (sync.configured ? '<button class="btn btn-block" type="button" id="syncNow" style="margin-top:10px">مزامنة الآن</button>' : '') +
      '<button class="btn btn-block" type="button" id="exportData" style="margin-top:8px">تصدير نسخة (JSON)</button>' +
      '<button class="btn btn-block" type="button" id="importData" style="margin-top:8px">استيراد نسخة</button>' +
      '<button class="btn btn-block btn-danger" type="button" id="clearDemo" style="margin-top:8px">حذف البيانات التجريبية</button>' +
      '<button class="btn btn-block" type="button" id="restoreDemo" style="margin-top:8px">استعادة البيانات التجريبية</button>' +
      '<p class="tiny muted" style="margin:10px 0 0">البيانات بتتحفظ على الجهاز ده لوحده (localStorage)، وبتفضل موجودة لو قفلت الصفحة أو رجعت لها تاني. للأسف مفيش مزامنة بين جهازين لحد ما نربط تخزين خاص.</p>' +
      '</div>' +

      '<div class="settings-group card"><h3>عن النسخة</h3>' +
      '<div class="kv"><span>الإصدار</span><span class="v">' + VO.APP.version + '</span></div>' +
      '<div class="kv"><span>البناء</span><span class="v">بدون مكتبات خارجية · يعمل أوفلاين</span></div>' +
      '</div>';
  }

  /* ---------- sheets: person ---------- */
  function openPersonSheet(personId) {
    var s = VO.store.get();
    var p = personId ? VO.person(s, personId) : null;
    var isNew = !p;
    var canEdit = VO.canEdit(s);
    if (!canEdit) { toast('التعديل متاح للمالك بس'); return; }
    p = p || { id: '', name: '', title: '', deptIds: [], kind: 'demo', availability: 'available', responsibilities: [], delivers: [], note: '' };

    var body =
      '<label class="field"><span>الاسم</span><input type="text" name="name" value="' + esc(p.name) + '" placeholder="مثال: منى — مسؤول تشغيل"></label>' +
      '<label class="field"><span>المسمى</span><input type="text" name="title" value="' + esc(p.title) + '" placeholder="مثال: منسّق تشغيل"></label>' +
      '<div class="field"><span>الأقسام (تقدر تختار أكثر من قسم لنفس الشخص)</span><div class="check-grid">' +
      s.departments.map(function (d) {
        return '<label class="check"><input type="checkbox" name="dept" value="' + esc(d.id) + '"' +
          ((p.deptIds || []).indexOf(d.id) !== -1 ? ' checked' : '') + '>' + esc(d.name) + '</label>';
      }).join('') + '</div></div>' +
      '<label class="field"><span>المسؤوليات (سطر لكل واحدة)</span><textarea name="resp">' + esc((p.responsibilities || []).join('\n')) + '</textarea></label>' +
      '<label class="field"><span>ما يسلّمه — لمن (سطر لكل واحدة، مثال: تقرير أسبوعي → الإدارة)</span><textarea name="delivers">' +
      esc((p.delivers || []).map(function (d) { return d.what + ' → ' + d.to; }).join('\n')) + '</textarea></label>' +
      '<label class="field"><span>حالة التوفر (يدوي)</span><select name="availability">' +
      VO.AVAILABILITY.map(function (a) { return '<option value="' + a.id + '"' + (p.availability === a.id ? ' selected' : '') + '>' + a.label + '</option>'; }).join('') +
      '</select></label>' +
      '<p class="tiny muted">' + (isNew ? 'هيتضاف كشخصية تجريبية قابلة للحذف والتعديل.' : 'شخصية تجريبية — مفيش حساب حقيقي مربوط.') + '</p>';

    var actions = [
      { label: isNew ? 'إضافة' : 'حفظ', cls: 'btn-primary', onClick: function (sheet) { savePerson(sheet, p); } },
      { label: 'إلغاء', onClick: function () { closeSheet(); } }
    ];
    if (!isNew && p.kind !== 'owner') {
      actions.unshift({ label: 'حذف', cls: 'btn-danger', onClick: function () { deletePerson(p.id); } });
    }
    openSheet({ title: isNew ? 'عضو جديد' : p.name, sub: isNew ? 'أضف شخص للفريق' : 'تعديل بيانات العضو', body: body, actions: actions });
  }

  function savePerson(sheet, p) {
    var name = val(sheet, 'name').trim();
    if (!name) { toast('اكتب الاسم الأول'); return; }
    var deptIds = checkedDepts(sheet);
    if (!deptIds.length) { toast('اختار قسم واحد على الأقل'); return; }
    var responsibilities = val(sheet, 'resp').split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
    var delivers = val(sheet, 'delivers').split('\n').map(function (x) { return x.trim(); }).filter(Boolean).map(function (line) {
      var parts = line.split('→');
      return { what: (parts[0] || '').trim(), to: (parts[1] || '').trim() };
    });
    var availability = val(sheet, 'availability');
    var id = p.id;
    VO.store.update(function (draft) {
      if (id) {
        var target = draft.people.filter(function (x) { return x.id === id; })[0];
        if (!target) return false;
        target.name = name; target.title = val(sheet, 'title').trim();
        target.deptIds = deptIds; target.responsibilities = responsibilities;
        target.delivers = delivers; target.availability = availability;
        return true;
      }
      draft.people.push({
        id: VO.uid('p'), name: name, title: val(sheet, 'title').trim(), deptIds: deptIds,
        kind: 'demo', availability: availability, responsibilities: responsibilities,
        delivers: delivers, note: 'أضيف من الشاشة', seed: false
      });
      return true;
    }, id ? ('تم تعديل بيانات ' + name) : ('تمت إضافة ' + name + ' للفريق'));
    closeSheet();
    toast(id ? 'تم الحفظ' : 'تمت الإضافة');
  }

  function deletePerson(id) {
    var s = VO.store.get();
    var p = VO.person(s, id);
    if (!p) return;
    var owned = VO.tasksOf(s, id);
    openSheet({
      title: 'حذف ' + p.name,
      sub: owned.length ? ('فيه ' + owned.length + ' مهمة مسندة له. هتتنقل للمالك.') : 'مفيش مهام مسندة له.',
      body: '<p class="tiny muted">الحذف نهائي من المقر.</p>',
      actions: [
        { label: 'حذف', cls: 'btn-danger', onClick: function () {
          VO.store.update(function (draft) {
            draft.people = draft.people.filter(function (x) { return x.id !== id; });
            draft.tasks.forEach(function (t) { if (t.ownerId === id) t.ownerId = 'p-owner'; });
            return true;
          }, 'تم حذف ' + p.name);
          closeSheet(); toast('تم الحذف');
        } },
        { label: 'إلغاء', onClick: function () { closeSheet(); } }
      ]
    });
  }

  /* ---------- sheets: department ---------- */
  function openDeptSheet(deptId) {
    var s = VO.store.get();
    var d = VO.dept(s, deptId);
    if (!d) return;
    var people = VO.peopleOf(s, d.id);
    var tasks = s.tasks.filter(function (t) {
      var o = VO.person(s, t.ownerId);
      return o && (o.deptIds || []).indexOf(d.id) !== -1;
    });
    var body =
      '<p class="tiny muted">' + esc(d.desc || 'بدون وصف') + '</p>' +
      '<div class="section-head"><h2>الأعضاء</h2><span class="hint">' + people.length + '</span></div>' +
      (people.length ? '<div class="list">' + people.map(function (p) { return personRow(s, p); }).join('') + '</div>' : '<div class="empty">لا يوجد أعضاء</div>') +
      '<div class="section-head"><h2>المهام</h2><span class="hint">' + tasks.length + '</span></div>' +
      (tasks.length ? '<div class="list">' + tasks.map(function (t) { return taskCard(s, t); }).join('') + '</div>' : '<div class="empty">لا يوجد مهام</div>');
    openSheet({
      title: d.name, sub: 'قسم', body: body,
      actions: VO.canEdit(s) ? [
        { label: 'تعديل القسم', onClick: function () { closeSheet(); openDeptForm(d.id); } },
        { label: 'إغلاق', cls: 'btn-primary', onClick: function () { closeSheet(); } }
      ] : [{ label: 'إغلاق', cls: 'btn-primary', onClick: function () { closeSheet(); } }],
      onMount: function (sheet) {
        sheet.addEventListener('click', function (e) {
          var p = e.target.closest('[data-person]');
          if (p) { closeSheet(); openPersonSheet(p.getAttribute('data-person')); }
          var t = e.target.closest('[data-task]');
          if (t) { closeSheet(); openTaskSheet(t.getAttribute('data-task')); }
        });
      }
    });
  }

  function openDeptForm(deptId) {
    var s = VO.store.get();
    var d = deptId ? VO.dept(s, deptId) : null;
    var isNew = !d;
    d = d || { id: '', name: '', color: VO.DEPT_COLORS[s.departments.length % VO.DEPT_COLORS.length], desc: '' };
    var body =
      '<label class="field"><span>اسم القسم</span><input type="text" name="name" value="' + esc(d.name) + '"></label>' +
      '<label class="field"><span>وصف قصير</span><input type="text" name="desc" value="' + esc(d.desc) + '"></label>' +
      '<label class="field"><span>اللون</span><input type="color" name="color" value="' + esc(d.color) + '"></label>';
    var actions = [
      { label: isNew ? 'إضافة' : 'حفظ', cls: 'btn-primary', onClick: function (sheet) {
        var name = val(sheet, 'name').trim();
        if (!name) { toast('اكتب اسم القسم'); return; }
        VO.store.update(function (draft) {
          if (isNew) {
            draft.departments.push({ id: VO.uid('d'), name: name, desc: val(sheet, 'desc').trim(), color: val(sheet, 'color'), seed: false });
          } else {
            var t = draft.departments.filter(function (x) { return x.id === d.id; })[0];
            if (!t) return false;
            t.name = name; t.desc = val(sheet, 'desc').trim(); t.color = val(sheet, 'color');
          }
          return true;
        }, (isNew ? 'تمت إضافة قسم ' : 'تم تعديل قسم ') + name);
        closeSheet(); toast('تم الحفظ');
      } },
      { label: 'إلغاء', onClick: function () { closeSheet(); } }
    ];
    if (!isNew) {
      actions.unshift({ label: 'حذف', cls: 'btn-danger', onClick: function () {
        VO.store.update(function (draft) {
          draft.departments = draft.departments.filter(function (x) { return x.id !== d.id; });
          draft.people.forEach(function (p) { p.deptIds = (p.deptIds || []).filter(function (x) { return x !== d.id; }); });
          return true;
        }, 'تم حذف قسم ' + d.name);
        closeSheet(); toast('تم حذف القسم');
      } });
    }
    openSheet({ title: isNew ? 'قسم جديد' : 'تعديل ' + d.name, body: body, actions: actions });
  }

  /* ---------- sheets: task ---------- */
  function openTaskSheet(taskId) {
    var s = VO.store.get();
    var t = taskId ? s.tasks.filter(function (x) { return x.id === taskId; })[0] : null;
    var isNew = !t;
    var canEdit = VO.canEdit(s);
    t = t || { id: '', title: '', project: '', ownerId: 'p-owner', due: VO.todayISO(), status: 'new', output: '', notes: '', handoffs: [] };

    var statusBtns = VO.STATUS.map(function (st) {
      var active = t.status === st.id;
      return '<button class="btn btn-sm' + (active ? ' btn-primary' : '') + '" type="button" data-setstatus="' + st.id + '"' + (canEdit ? '' : ' disabled') + '>' + esc(st.label) + '</button>';
    }).join(' ');

    var timeline = (t.handoffs || []).slice().reverse().map(function (h) {
      var from = VO.person(s, h.from && h.from.personId);
      var to = VO.person(s, h.to && h.to.personId);
      return '<li><div class="t-when">' + esc(VO.formatWhen(h.at)) + '</div>' +
        '<div class="t-what"><strong>' + esc(from ? from.name : '—') + '</strong> سلّم إلى <strong>' + esc(to ? to.name : '—') + '</strong></div>' +
        '<div class="t-what muted">' + esc(h.delivered || '') + (h.note ? ' — ' + esc(h.note) : '') + '</div></li>';
    }).join('');

    var body =
      '<label class="field"><span>عنوان المهمة</span><input type="text" name="title" value="' + esc(t.title) + '"' + (canEdit ? '' : ' disabled') + '></label>' +
      '<div class="field-grid">' +
      '<label class="field"><span>المشروع</span><input type="text" name="project" value="' + esc(t.project) + '"' + (canEdit ? '' : ' disabled') + '></label>' +
      '<label class="field"><span>الموعد</span><input type="date" name="due" value="' + esc(t.due || '') + '"' + (canEdit ? '' : ' disabled') + '></label>' +
      '</div>' +
      '<label class="field"><span>المسؤول عن التسليم</span><select name="ownerId"' + (canEdit ? '' : ' disabled') + '>' +
      s.people.map(function (p) {
        return '<option value="' + esc(p.id) + '"' + (p.id === t.ownerId ? ' selected' : '') + '>' + esc(p.name) + ' — ' + esc(p.title || '') + '</option>';
      }).join('') + '</select></label>' +
      '<label class="field"><span>المخرج المطلوب</span><textarea name="output"' + (canEdit ? '' : ' disabled') + '>' + esc(t.output) + '</textarea></label>' +
      '<div class="field"><span>الحالة</span><div class="row">' + statusBtns + '</div></div>' +
      '<div class="field"><span>سجل التسليم بين الأقسام</span>' +
      (timeline ? '<ul class="timeline">' + timeline + '</ul>' : '<p class="tiny muted">مفيش تسليم مسجّل.</p>') +
      '</div>';

    var actions = [];
    if (canEdit) {
      actions.push({ label: isNew ? 'إنشاء المهمة' : 'حفظ', cls: 'btn-primary', onClick: function (sheet) { saveTask(sheet, t); } });
      if (!isNew) actions.push({ label: 'تسليم لقسم آخر', onClick: function () { openHandoffSheet(t.id); } });
      actions.push({ label: 'إلغاء', onClick: closeSheet });
      if (!isNew) actions.push({ label: 'حذف', cls: 'btn-danger', onClick: function () {
        VO.store.update(function (draft) {
          draft.tasks = draft.tasks.filter(function (x) { return x.id !== t.id; });
          return true;
        }, 'تم حذف مهمة ' + t.title);
        closeSheet(); toast('تم الحذف');
      } });
    } else {
      actions.push({ label: 'إغلاق', cls: 'btn-primary', onClick: closeSheet });
    }

    openSheet({
      title: isNew ? 'مهمة جديدة' : t.title,
      sub: isNew ? 'حدّد مسؤول واحد ومخرج واضح' : (t.project || 'بدون مشروع'),
      body: body, actions: actions,
      onMount: function (sheet) {
        sheet.addEventListener('click', function (e) {
          var b = e.target.closest('[data-setstatus]');
          if (!b || !canEdit) return;
          var next = b.getAttribute('data-setstatus');
          setTaskStatus(t.id, next);
          closeSheet();
          if (!isNew) openTaskSheet(t.id);
        });
      }
    });
  }

  function saveTask(sheet, t) {
    var title = val(sheet, 'title').trim();
    if (!title) { toast('اكتب عنوان المهمة'); return; }
    var data = {
      title: title,
      project: val(sheet, 'project').trim(),
      ownerId: val(sheet, 'ownerId'),
      due: val(sheet, 'due'),
      output: val(sheet, 'output').trim()
    };
    if (t.id) {
      VO.store.update(function (draft) {
        var target = draft.tasks.filter(function (x) { return x.id === t.id; })[0];
        if (!target) return false;
        Object.keys(data).forEach(function (k) { target[k] = data[k]; });
        target.updatedAt = Date.now();
        return true;
      }, 'تم تعديل مهمة ' + title);
    } else {
      VO.store.update(function (draft) {
        draft.tasks.push({
          id: VO.uid('t'), title: data.title, project: data.project, ownerId: data.ownerId,
          due: data.due, status: 'new', output: data.output, notes: '',
          handoffs: [], seed: false, createdAt: Date.now(), updatedAt: Date.now()
        });
        return true;
      }, 'تمت إضافة مهمة ' + title);
    }
    closeSheet();
    toast(t.id ? 'تم الحفظ' : 'تمت إضافة المهمة');
  }

  function setTaskStatus(taskId, status) {
    var s = VO.store.get();
    var t = s.tasks.filter(function (x) { return x.id === taskId; })[0];
    if (!t) return;
    VO.store.update(function (draft) {
      var target = draft.tasks.filter(function (x) { return x.id === taskId; })[0];
      if (!target) return false;
      target.status = status;
      target.updatedAt = Date.now();
      return true;
    }, 'حالة "' + t.title + '" بقت ' + VO.statusOf(status).label);
    toast('تم النقل إلى: ' + VO.statusOf(status).label);
  }

  function openHandoffSheet(taskId) {
    var s = VO.store.get();
    var t = s.tasks.filter(function (x) { return x.id === taskId; })[0];
    if (!t) return;
    var fromPerson = VO.person(s, t.ownerId);
    var body =
      '<p class="tiny muted">اللي بيسلّم دلوقتي: <strong>' + esc(fromPerson ? fromPerson.name : '—') + '</strong></p>' +
      '<label class="field"><span>القسم المستلم</span><select name="toDept" id="hoDept">' +
      s.departments.map(function (d) { return '<option value="' + esc(d.id) + '">' + esc(d.name) + '</option>'; }).join('') +
      '</select></label>' +
      '<label class="field"><span>المسؤول عن الخطوة الجاية</span><select name="toPerson" id="hoPerson"></select></label>' +
      '<label class="field"><span>إيه اللي اتسلّم؟</span><textarea name="delivered" placeholder="مثال: نسخة التصميم النهائية + الملفات المفتوحة"></textarea></label>' +
      '<label class="field"><span>ملاحظة (اختياري)</span><input type="text" name="note" placeholder="مثال: محتاج قرار بالاعتماد"></label>';

    openSheet({
      title: 'تسليم لقسم آخر', sub: t.title, body: body,
      actions: [
        { label: 'تسليم', cls: 'btn-primary', onClick: function (sheet) {
          var toDept = val(sheet, 'toDept');
          var toPerson = val(sheet, 'toPerson');
          var delivered = val(sheet, 'delivered').trim();
          if (!delivered) { toast('اكتب إيه اللي اتسلّم'); return; }
          if (!toPerson) { toast('اختار المسؤول الجديد'); return; }
          VO.store.update(function (draft) {
            var target = draft.tasks.filter(function (x) { return x.id === taskId; })[0];
            if (!target) return false;
            target.handoffs = target.handoffs || [];
            target.handoffs.push({
              at: Date.now(),
              from: { deptId: VO.primaryDept(fromPerson), personId: target.ownerId },
              to: { deptId: toDept, personId: toPerson },
              delivered: delivered,
              note: val(sheet, 'note').trim()
            });
            target.ownerId = toPerson;
            target.status = 'new';
            target.updatedAt = Date.now();
            return true;
          }, 'تم تسليم "' + t.title + '" إلى ' + VO.deptName(s, toDept));
          closeSheet(); toast('تم التسليم');
        } },
        { label: 'إلغاء', onClick: closeSheet }
      ],
      onMount: function (sheet) {
        var deptSel = sheet.querySelector('#hoDept');
        var personSel = sheet.querySelector('#hoPerson');
        function fill() {
          var d = deptSel.value;
          var people = VO.peopleOf(s, d);
          personSel.innerHTML = people.length
            ? people.map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.name) + ' — ' + esc(p.title || '') + '</option>'; }).join('')
            : '<option value="">لا يوجد أعضاء في القسم</option>';
        }
        deptSel.addEventListener('change', fill);
        fill();
      }
    });
  }

  /* ---------- sheets: lead ---------- */
  function openLeadSheet(leadId) {
    var s = VO.store.get();
    var l = leadId ? s.leads.filter(function (x) { return x.id === leadId; })[0] : null;
    var isNew = !l;
    l = l || { id: '', name: '', stage: VO.STAGES[0], lastContact: '', nextAction: '', nextActionAt: '' };
    var body =
      '<label class="field"><span>اسم العميل</span><input type="text" name="name" value="' + esc(l.name) + '"></label>' +
      '<label class="field"><span>المرحلة</span><select name="stage">' +
      VO.STAGES.map(function (st) { return '<option value="' + esc(st) + '"' + (l.stage === st ? ' selected' : '') + '>' + esc(st) + '</option>'; }).join('') +
      '</select></label>' +
      '<div class="field-grid">' +
      '<label class="field"><span>آخر تواصل</span><input type="date" name="lastContact" value="' + esc(l.lastContact || '') + '"></label>' +
      '<label class="field"><span>موعد الإجراء التالي</span><input type="date" name="nextActionAt" value="' + esc(l.nextActionAt || '') + '"></label>' +
      '</div>' +
      '<label class="field"><span>الإجراء التالي</span><input type="text" name="nextAction" value="' + esc(l.nextAction) + '"></label>';
    var actions = [
      { label: isNew ? 'إضافة' : 'حفظ', cls: 'btn-primary', onClick: function (sheet) {
        var name = val(sheet, 'name').trim();
        if (!name) { toast('اكتب اسم العميل'); return; }
        VO.store.update(function (draft) {
          var data = { name: name, stage: val(sheet, 'stage'), lastContact: val(sheet, 'lastContact'), nextAction: val(sheet, 'nextAction').trim(), nextActionAt: val(sheet, 'nextActionAt') };
          if (isNew) draft.leads.push(Object.assign({ id: VO.uid('l'), seed: false }, data));
          else {
            var target = draft.leads.filter(function (x) { return x.id === l.id; })[0];
            if (!target) return false;
            Object.assign(target, data);
          }
          return true;
        }, (isNew ? 'تمت إضافة عميل محتمل ' : 'تم تعديل ') + name);
        closeSheet(); toast('تم الحفظ');
      } },
      { label: 'إلغاء', onClick: closeSheet }
    ];
    if (!isNew) actions.unshift({ label: 'حذف', cls: 'btn-danger', onClick: function () {
      VO.store.update(function (draft) {
        draft.leads = draft.leads.filter(function (x) { return x.id !== l.id; });
        return true;
      }, 'تم حذف عميل محتمل');
      closeSheet(); toast('تم الحذف');
    } });
    openSheet({ title: isNew ? 'عميل محتمل جديد' : l.name, body: body, actions: actions });
  }

  /* ---------- sheets: data ---------- */
  function openExportSheet() {
    var json = VO.store.exportJSON();
    openSheet({
      title: 'تصدير نسخة',
      sub: 'انسخ النص واحفظه عندك',
      body: '<label class="field"><span>البيانات (JSON)</span><textarea name="dump" style="min-height:220px;direction:ltr;text-align:left;font-size:11px">' + esc(json) + '</textarea></label>',
      actions: [{ label: 'إغلاق', cls: 'btn-primary', onClick: closeSheet }]
    });
  }
  function openImportSheet() {
    openSheet({
      title: 'استيراد نسخة',
      sub: 'الصق نسخة JSON سابقة',
      body: '<label class="field"><span>البيانات</span><textarea name="dump" style="min-height:200px;direction:ltr;text-align:left;font-size:11px"></textarea></label>',
      actions: [
        { label: 'استيراد', cls: 'btn-primary', onClick: function (sheet) {
          try {
            VO.store.importJSON(val(sheet, 'dump'));
            closeSheet(); toast('تم الاستيراد');
          } catch (e) { toast('الملف غير صالح'); }
        } },
        { label: 'إلغاء', onClick: closeSheet }
      ]
    });
  }

  /* ---------- render dispatch ---------- */
  function destroyScene() {
    if (sceneRef) { sceneRef.destroy(); sceneRef = null; }
    sceneHost = null;
  }

  function render(view, container, s) {
    var prevCam = sceneRef ? sceneRef.getCamera() : null;
    if (view !== 'office') destroyScene();

    if (view === 'office') {
      if (sceneRef) { sceneRef.destroy(); sceneRef = null; }
      var prefs = VO.store.prefs();
      var mode = prefs.view || '3d';
      container.innerHTML = officeHTML(s, mode);
      Array.prototype.forEach.call(container.querySelectorAll('[data-view]'), function (b) {
        b.setAttribute('aria-pressed', b.getAttribute('data-view') === mode ? 'true' : 'false');
        b.addEventListener('click', function () {
          VO.store.setPrefs({ view: b.getAttribute('data-view') });
          render('office', container, VO.store.get());
        });
      });

      if (mode === '3d') {
        var canvas = container.querySelector('#officeCanvas');
        sceneRef = VO.createScene(canvas, {
          camera: prevCam,
          onPick: function (hit) {
            if (hit.type === 'person') openPersonSheet(hit.id);
            else if (hit.type === 'dept') openDeptSheet(hit.id);
            else if (hit.type === 'board') VO.go('tasks');
            else if (hit.type === 'reception') {
              openSheet({
                title: s.company.name, sub: 'الاستقبال',
                body: '<p class="tiny muted">' + esc(s.company.field) + '</p>' +
                  '<div class="kv"><span>الأقسام</span><span class="v">' + s.departments.length + '</span></div>' +
                  '<div class="kv"><span>الفريق</span><span class="v">' + s.people.length + '</span></div>' +
                  '<div class="kv"><span>المهام المفتوحة</span><span class="v">' + s.tasks.filter(function (t) { return t.status !== 'done'; }).length + '</span></div>',
                actions: [{ label: 'إغلاق', cls: 'btn-primary', onClick: closeSheet }]
              });
            } else if (hit.type === 'meeting') {
              openSheet({
                title: 'غرفة الاجتماعات', sub: 'مساحة للاجتماعات',
                body: '<p class="tiny muted">مساحة تجريبية في المقر. ربط التقويم مش متاح لسه، فمفيش اجتماعات بتظهر هنا.</p>',
                actions: [{ label: 'إغلاق', cls: 'btn-primary', onClick: closeSheet }]
              });
            }
          }
        });
        sceneRef.setState(s);
        sceneRef.setTheme(s.company.theme);
        sceneRef.setAccent(s.company.accent);
      }

      container.onclick = function (e) {
        var p = e.target.closest('[data-person]');
        if (p) { openPersonSheet(p.getAttribute('data-person')); return; }
        var d = e.target.closest('[data-dept]');
        if (d) { openDeptSheet(d.getAttribute('data-dept')); return; }
        var g = e.target.closest('[data-go]');
        if (g) { VO.go(g.getAttribute('data-go')); }
      };
      return;
    }

    if (view === 'team') {
      container.innerHTML = teamHTML(s);
      var addBtn = container.querySelector('#addPerson');
      if (addBtn) addBtn.addEventListener('click', function () { openPersonSheet(null); });
      container.onclick = function (e) {
        var p = e.target.closest('[data-person]');
        if (p) openPersonSheet(p.getAttribute('data-person'));
      };
      container.onkeydown = null;
      return;
    }

    if (view === 'tasks') {
      container.innerHTML = tasksHTML(s);
      var at = container.querySelector('#addTask');
      if (at) at.addEventListener('click', function () { openTaskSheet(null); });
      container.onclick = function (e) {
        var t = e.target.closest('[data-task]');
        if (t) openTaskSheet(t.getAttribute('data-task'));
      };
      container.onkeydown = function (e) {
        var t = e.target.closest('[data-task]');
        if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openTaskSheet(t.getAttribute('data-task')); }
      };
      return;
    }

    if (view === 'today') {
      container.innerHTML = todayHTML(s);
      container.onclick = function (e) {
        var t = e.target.closest('[data-task]');
        if (t) openTaskSheet(t.getAttribute('data-task'));
      };
      return;
    }

    if (view === 'leads') {
      container.innerHTML = leadsHTML(s);
      var al = container.querySelector('#addLead');
      if (al) al.addEventListener('click', function () { openLeadSheet(null); });
      container.onclick = function (e) {
        var l = e.target.closest('[data-lead]');
        if (l) openLeadSheet(l.getAttribute('data-lead'));
      };
      return;
    }

    if (view === 'client') {
      container.innerHTML = clientHTML(s);
      var sel = container.querySelector('#clientProject');
      if (sel) sel.addEventListener('change', function () {
        VO.store.update(function (draft) { draft.settings.clientProject = sel.value; return true; });
      });
      return;
    }

    if (view === 'settings') {
      container.innerHTML = settingsHTML(s);
      container.onclick = null;
      bindSettings(container);
      return;
    }
  }

  function bindSettings(c) {
    c.querySelector('#saveCompany').addEventListener('click', function () {
      VO.store.update(function (draft) {
        draft.company.name = val(c, 'coName') || 'مقر الشركة';
        draft.company.field = val(c, 'coField');
        draft.company.logo = (val(c, 'coLogo') || 'م').slice(0, 2);
        draft.company.accent = val(c, 'coAccent');
        draft.company.theme = val(c, 'coTheme');
        draft.company.layout = val(c, 'coLayout');
        draft.settings.showLeads = c.querySelector('#showLeads').checked;
        return true;
      }, 'تم تحديث هوية المقر');
      toast('تم الحفظ');
    });
    var addDept = c.querySelector('#addDept');
    if (addDept) addDept.addEventListener('click', function () { openDeptForm(null); });
    c.addEventListener('click', function (e) {
      var b = e.target.closest('[data-editdept]');
      if (b) openDeptForm(b.getAttribute('data-editdept'));
    });
    var syncBtn = c.querySelector('#syncNow');
    if (syncBtn) syncBtn.addEventListener('click', function () {
      toast('بيتزامن…');
      VO.store.syncNow().then(function () { toast('تمت المزامنة'); });
    });
    c.querySelector('#exportData').addEventListener('click', openExportSheet);
    c.querySelector('#importData').addEventListener('click', openImportSheet);
    c.querySelector('#clearDemo').addEventListener('click', function () {
      openSheet({
        title: 'حذف البيانات التجريبية',
        sub: 'الأشخاص والمهام والعملاء التجريبيين',
        body: '<p class="tiny muted">هيتحذف كل شخص أو مهمة أو عميل معلّم كتجريبي. الأقسام وهوية المقر هتفضل.</p>',
        actions: [
          { label: 'حذف', cls: 'btn-danger', onClick: function () {
            VO.store.update(function (draft) {
              draft.people = draft.people.filter(function (p) { return !p.seed; });
              draft.tasks = draft.tasks.filter(function (t) { return !t.seed; });
              draft.leads = draft.leads.filter(function (l) { return !l.seed; });
              return true;
            }, 'تم حذف البيانات التجريبية');
            closeSheet(); toast('تم حذف البيانات التجريبية');
          } },
          { label: 'إلغاء', onClick: closeSheet }
        ]
      });
    });
    c.querySelector('#restoreDemo').addEventListener('click', function () {
      VO.store.update(function (draft) {
        var havePeople = draft.people.map(function (p) { return p.id; });
        VO.seedPeople().forEach(function (p) { if (havePeople.indexOf(p.id) === -1) draft.people.push(p); });
        var haveTasks = draft.tasks.map(function (t) { return t.id; });
        VO.seedTasks().forEach(function (t) { if (haveTasks.indexOf(t.id) === -1) draft.tasks.push(t); });
        var haveLeads = draft.leads.map(function (l) { return l.id; });
        VO.seedLeads().forEach(function (l) { if (haveLeads.indexOf(l.id) === -1) draft.leads.push(l); });
        return true;
      }, 'تمت استعادة البيانات التجريبية');
      toast('تمت الاستعادة');
    });
  }

  VO.ui = {
    render: render,
    toast: toast,
    openPersonSheet: openPersonSheet,
    openTaskSheet: openTaskSheet,
    openDeptSheet: openDeptSheet,
    openLeadSheet: openLeadSheet,
    openDeptForm: openDeptForm,
    closeSheet: closeSheet,
    destroyScene: destroyScene,
    esc: esc
  };
})(window.VO);
