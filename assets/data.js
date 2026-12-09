/* data.js — model constants, helpers, and the demo seed */
window.VO = window.VO || {};
(function (VO) {
  'use strict';

  VO.APP = {
    name: 'المقر',
    version: '1.0.0',
    // Cross-device sync is NOT wired yet: data is saved on this device only.
    // To wire it, point `base` + `docId` at a small private endpoint that accepts
    // GET and PUT of a JSON document (a Cloudflare Worker + KV, for example) and
    // set enabled: true. See README.md.
    sync: {
      enabled: false,
      base: '',
      docId: '',
      name: 'virtual-office-ar'
    }
  };

  VO.STATUS = [
    { id: 'new', label: 'جديدة', cls: 'st-new' },
    { id: 'doing', label: 'قيد التنفيذ', cls: 'st-doing' },
    { id: 'review', label: 'بانتظار المراجعة', cls: 'st-review' },
    { id: 'done', label: 'مكتملة', cls: 'st-done' }
  ];

  VO.STAGES = ['جديد', 'تم التواصل', 'عرض سعر', 'تفاوض', 'مكتمل', 'متوقف'];

  VO.AVAILABILITY = [
    { id: 'available', label: 'متاح' },
    { id: 'busy', label: 'مشغول' },
    { id: 'away', label: 'بعيد' }
  ];

  VO.PERSON_KINDS = {
    owner: { label: 'المالك', cls: 'pill-owner' },
    demo: { label: 'شخصية تجريبية', cls: 'pill-demo' },
    real: { label: 'عضو بحساب', cls: 'pill-real' },
    ai: { label: 'مساعد ذكي', cls: 'pill-ai' }
  };

  VO.THEMES = [
    { id: 'dark', label: 'داكن' },
    { id: 'light', label: 'فاتح' }
  ];

  VO.LAYOUTS = [
    { id: 'open', label: 'مساحات مفتوحة' },
    { id: 'hub', label: 'حول المركز' }
  ];

  VO.DEPT_COLORS = ['#d4af37', '#4f9cf9', '#e2703a', '#9b6cf2', '#34c88a', '#ef6a8b', '#3fc4c9'];

  /* ---------- ids & dates ---------- */
  var seq = 0;
  VO.uid = function (prefix) {
    seq += 1;
    return (prefix || 'id') + '-' + Date.now().toString(36).slice(-5) + seq.toString(36);
  };

  VO.todayISO = function () {
    var d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  };
  VO.dayOffsetISO = function (n) {
    var d = new Date();
    d.setDate(d.getDate() + n);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  };
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  VO.formatDate = function (iso) {
    if (!iso) return 'بدون موعد';
    var parts = String(iso).slice(0, 10).split('-');
    if (parts.length !== 3) return iso;
    var months = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
    return Number(parts[2]) + ' ' + months[Number(parts[1]) - 1];
  };

  VO.formatWhen = function (ts) {
    if (!ts) return '';
    var d = new Date(ts);
    var diff = Date.now() - d.getTime();
    if (diff < 60000) return 'الآن';
    if (diff < 3600000) return 'قبل ' + Math.round(diff / 60000) + ' دقيقة';
    if (diff < 86400000) return 'قبل ' + Math.round(diff / 3600000) + ' ساعة';
    if (diff < 604800000) return 'قبل ' + Math.round(diff / 86400000) + ' يوم';
    return VO.formatDate(d.toISOString().slice(0, 10));
  };

  VO.daysUntil = function (iso) {
    if (!iso) return null;
    var t = new Date(iso + 'T00:00:00');
    var now = new Date(VO.todayISO() + 'T00:00:00');
    return Math.round((t - now) / 86400000);
  };

  /* ---------- seed ---------- */
  VO.seedDepartments = function () {
    return [
      { id: 'd-admin', name: 'الإدارة', color: '#d4af37', desc: 'اعتماد الأولويات ومراجعة المخرجات', seed: true },
      { id: 'd-ops', name: 'التشغيل', color: '#4f9cf9', desc: 'توزيع المهام ومتابعة المواعيد', seed: true },
      { id: 'd-prod', name: 'الإنتاج', color: '#e2703a', desc: 'تنفيذ المهام وتسليم المخرج', seed: true },
      { id: 'd-mkt', name: 'التسويق والمبيعات', color: '#9b6cf2', desc: 'العملاء المحتملون وعروض السعر', seed: true },
      { id: 'd-sup', name: 'خدمة العملاء', color: '#34c88a', desc: 'الاستفسارات والمشاكل المتكررة', seed: true }
    ];
  };

  VO.seedPeople = function () {
    return [
      {
        id: 'p-admin', name: 'عضو إدارة (تجريبي)', title: 'مدير المقر', deptIds: ['d-admin'],
        kind: 'demo', availability: 'available', seed: true,
        responsibilities: ['متابعة التسليم الأسبوعي', 'اعتماد المخرجات قبل التسليم'],
        delivers: [{ what: 'قرار الأولويات الأسبوعي', to: 'التشغيل' }],
        note: 'دور تجريبي — عدّل الاسم والمسمى أو احذفه.'
      },
      {
        id: 'p-ops', name: 'عضو تشغيل (تجريبي)', title: 'منسّق تشغيل', deptIds: ['d-ops'],
        kind: 'demo', availability: 'busy', seed: true,
        responsibilities: ['توزيع المهام على الأقسام', 'متابعة المتأخرات'],
        delivers: [{ what: 'جدول التسليم اليومي', to: 'الإدارة' }],
        note: 'دور تجريبي.'
      },
      {
        id: 'p-prod', name: 'عضو إنتاج (تجريبي)', title: 'منفّذ', deptIds: ['d-prod'],
        kind: 'demo', availability: 'available', seed: true,
        responsibilities: ['تنفيذ المهام المعتمدة', 'تسليم المخرج للمراجعة'],
        delivers: [{ what: 'ملف المخرج النهائي', to: 'الإدارة' }],
        note: 'دور تجريبي.'
      },
      {
        id: 'p-mkt', name: 'عضو تسويق (تجريبي)', title: 'مسؤول تسويق ومبيعات', deptIds: ['d-mkt'],
        kind: 'demo', availability: 'away', seed: true,
        responsibilities: ['متابعة العملاء المحتملين', 'تجهيز عروض السعر'],
        delivers: [{ what: 'قائمة العملاء المحدّثة', to: 'الإدارة' }],
        note: 'دور تجريبي.'
      },
      {
        id: 'p-sup', name: 'عضو خدمة عملاء (تجريبي)', title: 'مسؤول دعم', deptIds: ['d-sup'],
        kind: 'demo', availability: 'available', seed: true,
        responsibilities: ['الرد على الاستفسارات', 'تصعيد المشاكل المتكررة'],
        delivers: [{ what: 'تقرير المشاكل المتكررة', to: 'الإنتاج' }],
        note: 'دور تجريبي.'
      }
    ];
  };

  VO.seedTasks = function () {
    var now = Date.now();
    return [
      {
        id: 't-demo-1', title: 'تجهيز عرض السعر للعميل الأول', project: 'مشروع تجريبي',
        ownerId: 'p-mkt', due: VO.dayOffsetISO(-1), status: 'doing',
        output: 'ملف عرض سعر PDF جاهز للإرسال',
        notes: '', handoffs: [], seed: true, createdAt: now - 86400000 * 3, updatedAt: now - 86400000
      },
      {
        id: 't-demo-2', title: 'مراجعة مخرج التصميم قبل التسليم', project: 'مشروع تجريبي',
        ownerId: 'p-admin', due: VO.dayOffsetISO(0), status: 'review',
        output: 'موافقة مكتوبة على المخرج',
        notes: '', handoffs: [{
          at: now - 3600000 * 5, from: { deptId: 'd-prod', personId: 'p-prod' },
          to: { deptId: 'd-admin', personId: 'p-admin' },
          delivered: 'نسخة التصميم النهائية بعد التعديلات', note: 'محتاج قرار بالاعتماد'
        }], seed: true, createdAt: now - 86400000 * 4, updatedAt: now - 3600000 * 5
      },
      {
        id: 't-demo-3', title: 'تحديث جدول التسليم اليومي', project: 'مشروع تجريبي',
        ownerId: 'p-ops', due: VO.dayOffsetISO(2), status: 'new',
        output: 'جدول محدّث مشارك مع الأقسام',
        notes: '', handoffs: [], seed: true, createdAt: now - 86400000, updatedAt: now - 86400000
      },
      {
        id: 't-demo-4', title: 'الرد على استفسارات العملاء المتراكمة', project: 'مشروع تجريبي',
        ownerId: 'p-sup', due: VO.dayOffsetISO(0), status: 'doing',
        output: 'قائمة الاستفسارات مغلقة أو مصعّدة',
        notes: '', handoffs: [], seed: true, createdAt: now - 86400000 * 2, updatedAt: now - 86400000
      },
      {
        id: 't-demo-5', title: 'أرشفة مخرجات الأسبوع الماضي', project: 'مشروع تجريبي',
        ownerId: 'p-prod', due: VO.dayOffsetISO(-3), status: 'done',
        output: 'مجلد أرشيف مرتب',
        notes: '', handoffs: [], seed: true, createdAt: now - 86400000 * 9, updatedAt: now - 86400000 * 2
      }
    ];
  };

  VO.seedLeads = function () {
    return [
      {
        id: 'l-demo-1', name: 'عميل محتمل (تجريبي)', stage: 'تم التواصل',
        lastContact: VO.dayOffsetISO(-2), nextAction: 'متابعة بالسعر المقترح',
        nextActionAt: VO.dayOffsetISO(1), seed: true
      },
      {
        id: 'l-demo-2', name: 'شركة تجريبية ب', stage: 'عرض سعر',
        lastContact: VO.dayOffsetISO(-5), nextAction: 'مكالمة لمناقشة العرض',
        nextActionAt: VO.dayOffsetISO(-1), seed: true
      },
      {
        id: 'l-demo-3', name: 'عميل محتمل ج', stage: 'جديد',
        lastContact: '', nextAction: 'أول تواصل', nextActionAt: VO.dayOffsetISO(3), seed: true
      }
    ];
  };

  VO.initialState = function () {
    return {
      v: 1,
      updatedAt: 0,
      company: {
        name: 'مقر الشركة',
        field: 'غير محدد بعد — عدّله من الإعدادات',
        logo: 'م',
        accent: '#d4af37',
        theme: 'dark',
        layout: 'open'
      },
      settings: {
        showLeads: true,
        role: 'owner',
        clientProject: '',
        motion: true
      },
      departments: VO.seedDepartments(),
      people: [{
        id: 'p-owner', name: 'أنت (المالك)', title: 'مالك المقر', deptIds: ['d-admin'],
        kind: 'owner', availability: 'available', seed: false,
        responsibilities: ['إدارة الإعدادات والصلاحيات', 'متابعة قرارات المراجعة'],
        delivers: [], note: 'تقدر تسند لنفسك أكثر من دور من الإعدادات.'
      }].concat(VO.seedPeople()),
      tasks: VO.seedTasks(),
      leads: VO.seedLeads(),
      activity: [{ at: Date.now(), text: 'تم إنشاء المقر ببيانات تجريبية قابلة للحذف.' }]
    };
  };

  /* ---------- selectors ---------- */
  VO.statusOf = function (id) {
    for (var i = 0; i < VO.STATUS.length; i++) if (VO.STATUS[i].id === id) return VO.STATUS[i];
    return VO.STATUS[0];
  };
  VO.person = function (s, id) {
    for (var i = 0; i < s.people.length; i++) if (s.people[i].id === id) return s.people[i];
    return null;
  };
  VO.dept = function (s, id) {
    for (var i = 0; i < s.departments.length; i++) if (s.departments[i].id === id) return s.departments[i];
    return null;
  };
  VO.deptName = function (s, id) { var d = VO.dept(s, id); return d ? d.name : 'بدون قسم'; };
  VO.deptColor = function (s, id) { var d = VO.dept(s, id); return d ? d.color : '#8899aa'; };
  VO.primaryDept = function (p) { return (p && p.deptIds && p.deptIds[0]) || ''; };
  VO.personColor = function (s, p) { return VO.deptColor(s, VO.primaryDept(p)); };
  VO.initials = function (name) {
    var parts = String(name || '').replace(/[()]/g, ' ').trim().split(/\s+/);
    if (!parts.length) return '؟';
    if (parts.length === 1) return parts[0].slice(0, 2);
    return (parts[0].slice(0, 1) + parts[1].slice(0, 1));
  };
  VO.tasksOf = function (s, personId) {
    return s.tasks.filter(function (t) { return t.ownerId === personId; });
  };
  VO.peopleOf = function (s, deptId) {
    return s.people.filter(function (p) { return (p.deptIds || []).indexOf(deptId) !== -1; });
  };
  VO.projects = function (s) {
    var out = [];
    s.tasks.forEach(function (t) {
      var p = (t.project || '').trim();
      if (p && out.indexOf(p) === -1) out.push(p);
    });
    return out;
  };

  VO.todayBuckets = function (s) {
    var today = VO.todayISO();
    var open = s.tasks.filter(function (t) { return t.status !== 'done'; });
    return {
      overdue: open.filter(function (t) { return t.due && t.due < today; }),
      today: open.filter(function (t) { return t.due === today; }),
      decisions: s.tasks.filter(function (t) { return t.status === 'review'; })
    };
  };

  /* ---------- visibility per role (preview only, no real auth) ---------- */
  VO.canEdit = function (s) { return s.settings.role === 'owner'; };

  VO.visibleTasks = function (s) {
    var role = s.settings.role;
    if (role === 'client') {
      var proj = s.settings.clientProject;
      if (!proj) return [];
      return s.tasks.filter(function (t) { return t.project === proj; });
    }
    if (role === 'team') {
      // team members see the work of their own departments only
      var me = s.people.filter(function (p) { return p.kind !== 'owner'; });
      var myDepts = {};
      me.forEach(function (p) { (p.deptIds || []).forEach(function (d) { myDepts[d] = true; }); });
      return s.tasks.filter(function (t) {
        var owner = VO.person(s, t.ownerId);
        if (!owner) return false;
        return (owner.deptIds || []).some(function (d) { return myDepts[d]; });
      });
    }
    return s.tasks.slice();
  };
})(window.VO);
