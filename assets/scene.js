/* scene.js — a small hand-written 3D renderer (canvas 2D, painter's algorithm).
   No external libraries: the office must open on a phone with no network deps. */
window.VO = window.VO || {};
(function (VO) {
  'use strict';

  var ROOM = { hx: 6.6, hz: 4.8, wall: 2.75 };

  function vsub(a, b) { return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }; }
  function vdot(a, b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
  function vcross(a, b) {
    return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
  }
  function vnorm(a) {
    var l = Math.sqrt(vdot(a, a)) || 1;
    return { x: a.x / l, y: a.y / l, z: a.z / l };
  }
  function hexToRgb(hex) {
    var h = String(hex || '#888888').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16) };
  }
  function shade(hex, k) {
    var c = hexToRgb(hex);
    return 'rgb(' + Math.min(255, Math.round(c.r * k)) + ',' + Math.min(255, Math.round(c.g * k)) + ',' + Math.min(255, Math.round(c.b * k)) + ')';
  }
  function rgba(hex, a) {
    var c = hexToRgb(hex);
    return 'rgba(' + c.r + ',' + c.g + ',' + c.b + ',' + a + ')';
  }
  function rotate2(x, z, angle) {
    var c = Math.cos(angle), s = Math.sin(angle);
    return { x: x * c - z * s, z: x * s + z * c };
  }
  function roundRect(c, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    c.beginPath();
    c.moveTo(x + r, y);
    c.lineTo(x + w - r, y);
    c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r);
    c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r);
    c.quadraticCurveTo(x, y, x + r, y);
    c.closePath();
  }

  /* ---------- floor plan ---------- */
  function layoutZones(depts, mode) {
    var zones = [];
    var n = depts.length;
    if (!n) return zones;
    if (mode === 'hub') {
      var cx = -1.6, cz = 0, R = 2.9;
      for (var i = 0; i < n; i++) {
        var a = (i / n) * Math.PI * 2 - Math.PI / 2;
        zones.push({
          dept: depts[i], x: cx + Math.cos(a) * R, z: cz + Math.sin(a) * R,
          w: 2.4, d: 1.9, rot: -a + Math.PI / 2
        });
      }
      return zones;
    }
    var cols = n > 3 ? 2 : 1;
    var x0 = cols === 2 ? -4.7 : -1.8;
    var zTop = -3.05, zStep = 2.7;
    for (var j = 0; j < n; j++) {
      var col = j % cols, row = Math.floor(j / cols);
      zones.push({
        dept: depts[j],
        x: x0 + col * 3.4,
        z: zTop + row * zStep,
        w: 3.1, d: 2.15, rot: 0
      });
    }
    return zones;
  }

  VO.createScene = function (canvas, opts) {
    opts = opts || {};
    var ctx = canvas.getContext('2d');
    var W = 320, H = 260, DPR = 1;
    var camInit = opts.camera || {};
    var yaw = typeof camInit.yaw === 'number' ? camInit.yaw : 0.44;
    var pitch = typeof camInit.pitch === 'number' ? camInit.pitch : 0.66;
    var distBase = typeof camInit.dist === 'number' ? camInit.dist : 12.9;
    var dist = distBase;
    var target = { x: -0.1, y: 0.9, z: 0.0 };
    var state = null;
    var theme = 'dark';
    var accent = '#d4af37';
    var pickables = [];
    var dirty = true, rafId = null, destroyed = false;
    var hoverId = null;
    var cam = { x: 0, y: 9, z: 15 }, fwd = { x: 0, y: 0, z: -1 }, right = { x: 1, y: 0, z: 0 }, upv = { x: 0, y: 1, z: 0 };
    var focal = 1;
    var LIGHT = vnorm({ x: -0.4, y: 0.92, z: 0.4 });

    function computeCamera() {
      var aspect = W / Math.max(1, H);
      dist = distBase * Math.min(1.75, Math.max(1, 1.5 / aspect));
      var cp = Math.cos(pitch), sp = Math.sin(pitch);
      cam = {
        x: target.x + dist * cp * Math.sin(yaw),
        y: target.y + dist * sp,
        z: target.z + dist * cp * Math.cos(yaw)
      };
      fwd = vnorm(vsub(target, cam));
      right = vnorm(vcross(fwd, { x: 0, y: 1, z: 0 }));
      upv = vcross(right, fwd);
      focal = (H / 2) / Math.tan((46 * Math.PI / 180) / 2);
    }

    function project(p) {
      var d = { x: p.x - cam.x, y: p.y - cam.y, z: p.z - cam.z };
      var zv = vdot(d, fwd);
      if (zv <= 0.12) return null;
      var xv = vdot(d, right), yv = vdot(d, upv);
      var s = focal / zv;
      return { x: W / 2 + xv * s, y: H / 2 - yv * s, z: zv, s: s };
    }

    function poly(pts, fill, opt) {
      opt = opt || {};
      var proj = pts.map(project);
      for (var i = 0; i < proj.length; i++) if (!proj[i]) return;
      ctx.beginPath();
      ctx.moveTo(proj[0].x, proj[0].y);
      for (var k = 1; k < proj.length; k++) ctx.lineTo(proj[k].x, proj[k].y);
      ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (opt.stroke) { ctx.strokeStyle = opt.stroke; ctx.lineWidth = opt.lineWidth || 1; ctx.stroke(); }
    }

    function pushFace(items, pts, color, opt) {
      opt = opt || {};
      var c = { x: 0, y: 0, z: 0 };
      pts.forEach(function (p) { c.x += p.x; c.y += p.y; c.z += p.z; });
      c.x /= pts.length; c.y /= pts.length; c.z /= pts.length;
      items.push({ kind: 'face', pts: pts, fill: color, stroke: opt.stroke, depth: vdot(vsub(c, cam), fwd) });
    }

    function box(items, cx, cy, cz, sx, sy, sz, color, opt) {
      opt = opt || {};
      var hx = sx / 2, hy = sy / 2, hz = sz / 2;
      var k = [
        { x: cx - hx, y: cy - hy, z: cz - hz }, { x: cx + hx, y: cy - hy, z: cz - hz },
        { x: cx + hx, y: cy - hy, z: cz + hz }, { x: cx - hx, y: cy - hy, z: cz + hz },
        { x: cx - hx, y: cy + hy, z: cz - hz }, { x: cx + hx, y: cy + hy, z: cz - hz },
        { x: cx + hx, y: cy + hy, z: cz + hz }, { x: cx - hx, y: cy + hy, z: cz + hz }
      ];
      var faces = [
        { idx: [4, 5, 6, 7], n: { x: 0, y: 1, z: 0 }, k: 1.06 },
        { idx: [0, 1, 5, 4], n: { x: 0, y: 0, z: -1 }, k: 0.86 },
        { idx: [1, 2, 6, 5], n: { x: 1, y: 0, z: 0 }, k: 0.95 },
        { idx: [2, 3, 7, 6], n: { x: 0, y: 0, z: 1 }, k: 0.8 },
        { idx: [3, 0, 4, 7], n: { x: -1, y: 0, z: 0 }, k: 0.9 },
        { idx: [3, 2, 1, 0], n: { x: 0, y: -1, z: 0 }, k: 0.55 }
      ];
      var center = { x: cx, y: cy, z: cz };
      faces.forEach(function (f) {
        if (vdot(f.n, vsub(cam, center)) <= 0) return;
        var lit = 0.8 + 0.3 * Math.max(0, vdot(f.n, LIGHT));
        pushFace(items, f.idx.map(function (i) { return k[i]; }), shade(color, lit * f.k * 0.95), opt);
      });
    }

    function build() {
      var items = [];
      pickables = [];
      if (!state) return items;

      var zones = layoutZones(state.departments, state.company.layout || 'open');
      var dark = theme === 'dark';
      var floorColor = dark ? '#2a3850' : '#e8ecf3';
      var wallTop = dark ? '#405679' : '#eef2f8';
      var wallColor = dark ? '#2e3d59' : '#f6f9fc';
      var skirt = dark ? '#1d2739' : '#dbe2ec';
      var deskColor = dark ? '#3b4a63' : '#c9d3e1';
      var deskTop = dark ? '#526784' : '#eef2f8';
      var chairColor = dark ? '#2b3648' : '#b9c4d4';

      /* plinth: a slab edge so the office reads as a floor, not a floating plane */
      var plinth = dark ? '#141c29' : '#c7cfdb';
      [[{ x: -ROOM.hx, z: ROOM.hz }, { x: ROOM.hx, z: ROOM.hz }],
       [{ x: ROOM.hx, z: -ROOM.hz }, { x: ROOM.hx, z: ROOM.hz }],
       [{ x: -ROOM.hx, z: -ROOM.hz }, { x: -ROOM.hx, z: ROOM.hz }]].forEach(function (e) {
        poly([
          { x: e[0].x, y: 0, z: e[0].z }, { x: e[1].x, y: 0, z: e[1].z },
          { x: e[1].x, y: -0.28, z: e[1].z }, { x: e[0].x, y: -0.28, z: e[0].z }
        ], plinth);
      });

      /* floor */
      poly([
        { x: -ROOM.hx, y: 0, z: -ROOM.hz }, { x: ROOM.hx, y: 0, z: -ROOM.hz },
        { x: ROOM.hx, y: 0, z: ROOM.hz }, { x: -ROOM.hx, y: 0, z: ROOM.hz }
      ], floorColor);

      /* tiles */
      ctx.save();
      ctx.strokeStyle = dark ? 'rgba(255,255,255,.05)' : 'rgba(20,30,50,.08)';
      ctx.lineWidth = 1;
      for (var gx = -ROOM.hx + 1.2; gx < ROOM.hx; gx += 1.2) {
        var a1 = project({ x: gx, y: 0, z: -ROOM.hz }), a2 = project({ x: gx, y: 0, z: ROOM.hz });
        if (a1 && a2) { ctx.beginPath(); ctx.moveTo(a1.x, a1.y); ctx.lineTo(a2.x, a2.y); ctx.stroke(); }
      }
      for (var gz = -ROOM.hz + 1.2; gz < ROOM.hz; gz += 1.2) {
        var b1 = project({ x: -ROOM.hx, y: 0, z: gz }), b2 = project({ x: ROOM.hx, y: 0, z: gz });
        if (b1 && b2) { ctx.beginPath(); ctx.moveTo(b1.x, b1.y); ctx.lineTo(b2.x, b2.y); ctx.stroke(); }
      }
      ctx.restore();

      /* floor decal */
      var logo = (state.company.logo || 'م').slice(0, 2);
      if (logo) {
        var dpos = project({ x: 2.4, y: 0.01, z: 1.1 });
        if (dpos) {
          ctx.save();
          ctx.globalAlpha = dark ? 0.13 : 0.1;
          ctx.fillStyle = state.company.accent || accent;
          ctx.font = '800 ' + Math.round(dpos.s * 1.5) + 'px "Segoe UI",Tahoma,sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(logo, dpos.x, dpos.y);
          ctx.restore();
          ctx.textAlign = 'start';
          ctx.textBaseline = 'alphabetic';
        }
      }

      /* department rugs */
      zones.forEach(function (z) {
        var corners = [
          { x: -z.w / 2, z: -z.d / 2 }, { x: z.w / 2, z: -z.d / 2 },
          { x: z.w / 2, z: z.d / 2 }, { x: -z.w / 2, z: z.d / 2 }
        ].map(function (c) {
          var r = rotate2(c.x, c.z, z.rot);
          return { x: z.x + r.x, y: 0.012, z: z.z + r.z };
        });
        poly(corners, rgba(z.dept.color, dark ? 0.17 : 0.2));
        poly(corners, null, { stroke: rgba(z.dept.color, 0.55), lineWidth: 1.5 });
        pickables.push({ type: 'dept', id: z.dept.id, poly: corners.map(project).filter(Boolean) });
      });

      /* walls — only the ones whose inner face looks at the camera */
      var walls = [
        { c: { x: 0, y: ROOM.wall / 2, z: -ROOM.hz }, n: { x: 0, y: 0, z: 1 },
          pts: [{ x: -ROOM.hx, y: 0, z: -ROOM.hz }, { x: ROOM.hx, y: 0, z: -ROOM.hz }, { x: ROOM.hx, y: ROOM.wall, z: -ROOM.hz }, { x: -ROOM.hx, y: ROOM.wall, z: -ROOM.hz }],
          windows: true },
        { c: { x: -ROOM.hx, y: ROOM.wall / 2, z: 0 }, n: { x: 1, y: 0, z: 0 },
          pts: [{ x: -ROOM.hx, y: 0, z: ROOM.hz }, { x: -ROOM.hx, y: 0, z: -ROOM.hz }, { x: -ROOM.hx, y: ROOM.wall, z: -ROOM.hz }, { x: -ROOM.hx, y: ROOM.wall, z: ROOM.hz }] },
        { c: { x: ROOM.hx, y: ROOM.wall / 2, z: 0 }, n: { x: -1, y: 0, z: 0 },
          pts: [{ x: ROOM.hx, y: 0, z: -ROOM.hz }, { x: ROOM.hx, y: 0, z: ROOM.hz }, { x: ROOM.hx, y: ROOM.wall, z: ROOM.hz }, { x: ROOM.hx, y: ROOM.wall, z: -ROOM.hz }] },
        { c: { x: 0, y: ROOM.wall / 2, z: ROOM.hz }, n: { x: 0, y: 0, z: -1 },
          pts: [{ x: ROOM.hx, y: 0, z: ROOM.hz }, { x: -ROOM.hx, y: 0, z: ROOM.hz }, { x: -ROOM.hx, y: ROOM.wall, z: ROOM.hz }, { x: ROOM.hx, y: ROOM.wall, z: ROOM.hz }] }
      ];
      walls.forEach(function (w) {
        if (vdot(w.n, vsub(cam, w.c)) <= 0) return;
        var g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, wallTop);
        g.addColorStop(1, wallColor);
        poly(w.pts, g);
        poly([
          { x: w.pts[3].x, y: ROOM.wall, z: w.pts[3].z },
          { x: w.pts[2].x, y: ROOM.wall, z: w.pts[2].z },
          { x: w.pts[2].x, y: ROOM.wall - 0.05, z: w.pts[2].z },
          { x: w.pts[3].x, y: ROOM.wall - 0.05, z: w.pts[3].z }
        ], dark ? 'rgba(150,185,235,.35)' : 'rgba(255,255,255,.8)');
        // skirting board
        var sk = w.pts.map(function (p) { return { x: p.x, y: p.y === 0 ? 0 : 0.18, z: p.z }; });
        poly(sk, skirt);
        if (w.windows) {
          // two tall windows on the back wall
          [-4.6, 3.1].forEach(function (wx) {
            poly([
              { x: wx, y: 0.75, z: -ROOM.hz + 0.02 }, { x: wx + 2.4, y: 0.75, z: -ROOM.hz + 0.02 },
              { x: wx + 2.4, y: 2.35, z: -ROOM.hz + 0.02 }, { x: wx, y: 2.35, z: -ROOM.hz + 0.02 }
            ], dark ? 'rgba(120,170,235,.16)' : 'rgba(150,190,240,.4)', { stroke: dark ? 'rgba(140,180,240,.35)' : 'rgba(120,160,210,.6)', lineWidth: 1.5 });
          });
        }
      });

      /* task board on the back wall */
      var boardX = -1.15, boardZ = -ROOM.hz + 0.09, boardY = 1.72, boardW = 3.8, boardH = 1.42;
      box(items, boardX, boardY, boardZ, boardW, boardH, 0.12, dark ? '#101a28' : '#ffffff');
      items.push({
        kind: 'board',
        pts: [
          { x: boardX - boardW / 2, y: boardY - boardH / 2, z: boardZ + 0.07 },
          { x: boardX + boardW / 2, y: boardY - boardH / 2, z: boardZ + 0.07 },
          { x: boardX + boardW / 2, y: boardY + boardH / 2, z: boardZ + 0.07 },
          { x: boardX - boardW / 2, y: boardY + boardH / 2, z: boardZ + 0.07 }
        ],
        depth: vdot(vsub({ x: boardX, y: boardY, z: boardZ + 0.07 }, cam), fwd) - 0.01
      });

      /* meeting room (glass box) */
      var mX0 = 1.5, mX1 = 6.2, mZ0 = -4.5, mZ1 = -1.9;
      poly([
        { x: mX0, y: 0.015, z: mZ0 }, { x: mX1, y: 0.015, z: mZ0 },
        { x: mX1, y: 0.015, z: mZ1 }, { x: mX0, y: 0.015, z: mZ1 }
      ], rgba('#5aa2f5', dark ? 0.12 : 0.14), { stroke: rgba('#5aa2f5', 0.45), lineWidth: 1.4 });
      // glass partitions on the two sides facing the room
      poly([
        { x: mX0, y: 0, z: mZ1 }, { x: mX1, y: 0, z: mZ1 },
        { x: mX1, y: 1.9, z: mZ1 }, { x: mX0, y: 1.9, z: mZ1 }
      ], dark ? 'rgba(150,200,255,.09)' : 'rgba(160,200,245,.22)', { stroke: dark ? 'rgba(150,200,255,.3)' : 'rgba(120,160,210,.5)', lineWidth: 1.2 });
      poly([
        { x: mX0, y: 0, z: mZ0 }, { x: mX0, y: 0, z: mZ1 },
        { x: mX0, y: 1.9, z: mZ1 }, { x: mX0, y: 1.9, z: mZ0 }
      ], dark ? 'rgba(150,200,255,.07)' : 'rgba(160,200,245,.18)', { stroke: dark ? 'rgba(150,200,255,.25)' : 'rgba(120,160,210,.45)', lineWidth: 1.2 });

      var meetX = (mX0 + mX1) / 2, meetZ = (mZ0 + mZ1) / 2;
      box(items, meetX, 0.36, meetZ, 2.6, 0.13, 1.15, deskTop);
      box(items, meetX, 0.2, meetZ, 0.5, 0.4, 0.5, deskColor);
      for (var mi = 0; mi < 6; mi++) {
        var ang = (mi / 6) * Math.PI * 2;
        box(items, meetX + Math.cos(ang) * 1.6, 0.22, meetZ + Math.sin(ang) * 0.95, 0.44, 0.44, 0.44, chairColor);
      }
      items.push({ kind: 'zoneTag', x: meetX, y: 2.15, z: meetZ, text: 'غرفة الاجتماعات', color: '#5aa2f5', depth: vdot(vsub({ x: meetX, y: 2.15, z: meetZ }, cam), fwd) });
      pickables.push({ type: 'meeting', id: 'meeting', x: meetX, y: 0.4, z: meetZ, r: 1.8 });

      /* reception */
      var recX = 3.6, recZ = 3.0;
      box(items, recX, 0.5, recZ, 2.2, 1.0, 0.62, dark ? '#41526e' : '#d5dde8');
      box(items, recX, 1.03, recZ, 2.3, 0.07, 0.72, deskTop);
      box(items, recX, 0.62, recZ + 0.33, 2.2, 0.1, 0.03, accent);
      box(items, recX - 0.7, 1.22, recZ - 0.05, 0.46, 0.38, 0.05, dark ? '#1b2534' : '#33415a');
      // waiting sofa
      box(items, recX - 2.0, 0.28, recZ + 0.4, 1.3, 0.5, 0.6, dark ? '#2f3d52' : '#c3cddb');
      box(items, recX - 2.0, 0.62, recZ + 0.62, 1.3, 0.34, 0.16, dark ? '#3a4a63' : '#b3bfd0');
      items.push({ kind: 'zoneTag', x: recX, y: 1.6, z: recZ, text: 'الاستقبال', color: accent, depth: vdot(vsub({ x: recX, y: 1.6, z: recZ }, cam), fwd) });
      pickables.push({ type: 'reception', id: 'reception', x: recX, y: 0.5, z: recZ, r: 1.7 });

      /* department desks + people */
      zones.forEach(function (z) {
        var col = z.dept.color;
        var deskPos = rotate2(0, 0.1, z.rot);
        box(items, z.x + deskPos.x, 0.36, z.z + deskPos.z, 1.75, 0.72, 0.72, deskColor);
        box(items, z.x + deskPos.x, 0.75, z.z + deskPos.z, 1.85, 0.06, 0.8, deskTop);
        var monPos = rotate2(0, -0.12, z.rot);
        box(items, z.x + monPos.x, 1.0, z.z + monPos.z, 0.56, 0.38, 0.05, dark ? '#16202e' : '#2a3a4e');
        var chairPos = rotate2(0, -0.72, z.rot);
        box(items, z.x + chairPos.x, 0.22, z.z + chairPos.z, 0.42, 0.44, 0.42, chairColor);

        var people = state.people.filter(function (p) { return (p.deptIds || []).indexOf(z.dept.id) !== -1; });
        var count = Math.max(1, people.length);
        people.forEach(function (p, i) {
          var spread = count === 1 ? 0 : (i - (count - 1) / 2) * 0.66;
          var off = rotate2(spread, -0.98, z.rot);
          var px = z.x + off.x, pz = z.z + off.z;
          items.push({
            kind: 'avatar', x: px, y: 0, z: pz, person: p, color: VO.personColor(state, p),
            depth: vdot(vsub({ x: px, y: 0.9, z: pz }, cam), fwd)
          });
        });

        var tagOff = rotate2(0, 0.12, z.rot);
        items.push({
          kind: 'zoneTag', x: z.x + tagOff.x, y: 0.88, z: z.z + tagOff.z,
          text: z.dept.name, color: col,
          depth: vdot(vsub({ x: z.x + tagOff.x, y: 0.88, z: z.z + tagOff.z }, cam), fwd) - 0.01
        });
      });

      /* plants */
      [[-6.0, 4.2], [6.0, -0.4], [-6.0, -4.2]].forEach(function (pt) {
        items.push({ kind: 'plant', x: pt[0], y: 0, z: pt[1], depth: vdot(vsub({ x: pt[0], y: 0.6, z: pt[1] }, cam), fwd) });
      });

      items.sort(function (a, b) { return (b.depth || 0) - (a.depth || 0); });
      return items;
    }

    function drawAvatar(it) {
      var base = project({ x: it.x, y: 0, z: it.z });
      if (!base) return;
      var s = base.s;
      var h = 1.66 * s;
      var cx = base.x, cy = base.y;
      var hovered = hoverId === it.person.id;
      var bodyW = h * 0.235;

      // contact shadow
      ctx.save();
      ctx.globalAlpha = 0.34;
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.ellipse(cx, cy, bodyW * 0.85, bodyW * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      var headR = h * 0.105;
      var headY = cy - h + headR * 1.05;
      var shoulderY = headY + headR * 0.92;
      var hipY = cy - h * 0.02;

      // body
      ctx.fillStyle = it.color;
      roundRect(ctx, cx - bodyW / 2, shoulderY, bodyW, hipY - shoulderY, bodyW * 0.42);
      ctx.fill();
      // collar
      ctx.fillStyle = 'rgba(255,255,255,.22)';
      roundRect(ctx, cx - bodyW * 0.18, shoulderY + 1, bodyW * 0.36, Math.max(2, h * 0.05), 2);
      ctx.fill();
      // head
      ctx.fillStyle = theme === 'dark' ? '#f2dcc0' : '#eccfae';
      ctx.beginPath();
      ctx.arc(cx, headY, headR, 0, Math.PI * 2);
      ctx.fill();
      // hair
      ctx.fillStyle = theme === 'dark' ? '#2a2320' : '#3a3129';
      ctx.beginPath();
      ctx.arc(cx, headY - headR * 0.18, headR * 1.02, Math.PI * 1.05, Math.PI * 1.95);
      ctx.fill();
      if (hovered) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, headY, headR + 1.5, 0, Math.PI * 2);
        ctx.stroke();
      }

      // availability dot
      var av = it.person.availability || 'available';
      var dotColor = av === 'available' ? '#37c98b' : av === 'busy' ? '#f0a93b' : '#8b97a8';
      ctx.beginPath();
      ctx.arc(cx + bodyW * 0.42, shoulderY + bodyW * 0.16, Math.max(2.2, h * 0.032), 0, Math.PI * 2);
      ctx.fillStyle = dotColor;
      ctx.fill();

      var label = it.person.name.replace(/\s*\(تجريبي\)\s*/, '');
      if (h < 52) {
        // too small for a name tag: put initials on the body
        ctx.fillStyle = 'rgba(255,255,255,.92)';
        ctx.font = '700 ' + Math.max(7, Math.round(h * 0.12)) + 'px "Segoe UI",Tahoma,sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(VO.initials(label), cx, shoulderY + (hipY - shoulderY) * 0.42);
        ctx.textAlign = 'start';
        ctx.textBaseline = 'alphabetic';
        pickables.push({ type: 'person', id: it.person.id, x: cx, y: cy - h * 0.55, r: Math.max(24, h * 0.42) });
        return;
      }
      var fs = Math.max(8, Math.round(h * 0.085));
      ctx.font = '600 ' + fs + 'px "Segoe UI",Tahoma,sans-serif';
      var tw = ctx.measureText(label).width;
      var padX = 5, tagH = fs + 8;
      var tagW = tw + padX * 2;
      var tagY = headY - headR - tagH - 3;
      ctx.fillStyle = hovered ? 'rgba(255,255,255,.95)' : (theme === 'dark' ? 'rgba(10,16,24,.8)' : 'rgba(255,255,255,.92)');
      roundRect(ctx, cx - tagW / 2, tagY, tagW, tagH, tagH / 2);
      ctx.fill();
      ctx.strokeStyle = hovered ? it.color : 'rgba(255,255,255,.16)';
      ctx.lineWidth = hovered ? 2 : 1;
      ctx.stroke();
      ctx.fillStyle = theme === 'dark' ? '#e9eef6' : '#131a24';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, cx, tagY + tagH / 2 + 0.5);
      ctx.textAlign = 'start';
      ctx.textBaseline = 'alphabetic';

      pickables.push({ type: 'person', id: it.person.id, x: cx, y: cy - h * 0.55, r: Math.max(24, h * 0.4) });
    }

    function drawZoneTag(it) {
      var p = project({ x: it.x, y: it.y, z: it.z });
      if (!p) return;
      var fs = Math.max(9, Math.round(0.15 * p.s));
      ctx.font = '700 ' + fs + 'px "Segoe UI",Tahoma,sans-serif';
      var tw = ctx.measureText(it.text).width;
      var padX = fs * 0.55, hh = fs + fs * 0.55;
      var w = tw + padX * 2;
      ctx.fillStyle = theme === 'dark' ? 'rgba(9,14,22,.82)' : 'rgba(255,255,255,.92)';
      roundRect(ctx, p.x - w / 2, p.y - hh / 2, w, hh, hh / 2);
      ctx.fill();
      ctx.strokeStyle = rgba(it.color, 0.75);
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = it.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(it.text, p.x, p.y + 0.5);
      ctx.textAlign = 'start';
      ctx.textBaseline = 'alphabetic';
    }

    function drawPlant(it) {
      var base = project({ x: it.x, y: 0, z: it.z });
      if (!base) return;
      var s = base.s;
      var h = 1.0 * s;
      ctx.fillStyle = theme === 'dark' ? '#2b3a4e' : '#b7c2d1';
      ctx.beginPath();
      ctx.moveTo(base.x - h * 0.13, base.y - h * 0.34);
      ctx.lineTo(base.x + h * 0.13, base.y - h * 0.34);
      ctx.lineTo(base.x + h * 0.09, base.y);
      ctx.lineTo(base.x - h * 0.09, base.y);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = theme === 'dark' ? '#2f7a54' : '#3f9a68';
      for (var i = 0; i < 6; i++) {
        var a = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(base.x + Math.cos(a) * h * 0.14, base.y - h * 0.62 + Math.sin(a) * h * 0.13, h * 0.1, h * 0.24, a, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function drawBoard(it) {
      var proj = it.pts.map(project);
      if (proj.some(function (p) { return !p; })) return;
      var xs = proj.map(function (p) { return p.x; });
      var ys = proj.map(function (p) { return p.y; });
      var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs);
      var y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
      var w = x1 - x0, h = y1 - y0;
      if (w < 24 || h < 14) return;

      var counts = { new: 0, doing: 0, review: 0, done: 0 };
      state.tasks.forEach(function (t) { counts[t.status] = (counts[t.status] || 0) + 1; });
      var fs = Math.max(7, Math.round(h * 0.16));
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0, y0, w, h);
      ctx.clip();
      ctx.fillStyle = theme === 'dark' ? 'rgba(235,242,250,.94)' : 'rgba(16,24,36,.86)';
      ctx.font = '700 ' + Math.round(fs * 1.2) + 'px "Segoe UI",Tahoma,sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('لوحة المهام', x0 + w / 2, y0 + h * 0.26);
      var cells = [
        ['جديدة', counts.new, '#5aa2f5'],
        ['تنفيذ', counts.doing, '#f0a93b'],
        ['مراجعة', counts.review, '#c9a6ff'],
        ['مكتملة', counts.done, '#37c98b']
      ];
      var cw = w / cells.length;
      cells.forEach(function (c, i) {
        var ccx = x0 + cw * (i + 0.5);
        ctx.fillStyle = c[2];
        ctx.font = '800 ' + Math.round(fs * 1.5) + 'px "Segoe UI",Tahoma,sans-serif';
        ctx.fillText(String(c[1]), ccx, y0 + h * 0.57);
        ctx.fillStyle = theme === 'dark' ? 'rgba(255,255,255,.62)' : 'rgba(20,28,40,.6)';
        ctx.font = '500 ' + Math.round(fs * 0.82) + 'px "Segoe UI",Tahoma,sans-serif';
        ctx.fillText(c[0], ccx, y0 + h * 0.79);
      });
      ctx.restore();
      ctx.textAlign = 'start';
      ctx.textBaseline = 'alphabetic';
      pickables.push({ type: 'board', id: 'board', rect: { x0: x0, y0: y0, x1: x1, y1: y1 } });
    }

    function render() {
      dirty = false;
      rafId = null;
      if (destroyed) return;
      computeCamera();
      var dark = theme === 'dark';
      var bg = ctx.createLinearGradient(0, 0, 0, H);
      if (dark) {
        bg.addColorStop(0, '#0d141e');
        bg.addColorStop(0.6, '#0a1017');
        bg.addColorStop(1, '#06090e');
      } else {
        bg.addColorStop(0, '#f8fafd');
        bg.addColorStop(1, '#dee4ed');
      }
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      build().forEach(function (it) {
        if (it.kind === 'face') poly(it.pts, it.fill, it.stroke ? { stroke: it.stroke } : null);
        else if (it.kind === 'avatar') drawAvatar(it);
        else if (it.kind === 'zoneTag') drawZoneTag(it);
        else if (it.kind === 'plant') drawPlant(it);
        else if (it.kind === 'board') drawBoard(it);
      });

      var vg = ctx.createRadialGradient(W / 2, H * 0.42, Math.min(W, H) * 0.3, W / 2, H * 0.5, Math.max(W, H) * 0.8);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, dark ? 'rgba(0,0,0,.34)' : 'rgba(30,40,60,.1)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, W, H);
    }

    function requestRender() {
      if (rafId || destroyed) return;
      rafId = requestAnimationFrame(render);
    }

    function resize() {
      var rect = canvas.getBoundingClientRect();
      DPR = Math.min(2, window.devicePixelRatio || 1);
      W = Math.max(240, Math.round(rect.width));
      H = Math.max(180, Math.round(rect.height));
      canvas.width = Math.round(W * DPR);
      canvas.height = Math.round(H * DPR);
      requestRender();
    }

    /* ---------- pointer interaction ---------- */
    var pointers = new Map();
    var dragStart = null, moved = false, pinchStart = 0, distStart = 0;

    function localPoint(e) {
      var r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }
    function pointInPoly(pt, pl) {
      var inside = false;
      for (var i = 0, j = pl.length - 1; i < pl.length; j = i++) {
        var xi = pl[i].x, yi = pl[i].y, xj = pl[j].x, yj = pl[j].y;
        if (((yi > pt.y) !== (yj > pt.y)) && (pt.x < (xj - xi) * (pt.y - yi) / (yj - yi) + xi)) inside = !inside;
      }
      return inside;
    }
    function pickAt(pt) {
      for (var i = pickables.length - 1; i >= 0; i--) {
        var pk = pickables[i];
        if (pk.type === 'person' && Math.hypot(pt.x - pk.x, pt.y - pk.y) <= pk.r) return pk;
        if (pk.type === 'board' && pk.rect && pt.x >= pk.rect.x0 && pt.x <= pk.rect.x1 && pt.y >= pk.rect.y0 && pt.y <= pk.rect.y1) return pk;
        if ((pk.type === 'reception' || pk.type === 'meeting') && pk.x != null) {
          var p = project({ x: pk.x, y: pk.y, z: pk.z });
          if (p && Math.hypot(pt.x - p.x, pt.y - p.y) <= pk.r * p.s * 0.4) return pk;
        }
      }
      for (var j = 0; j < pickables.length; j++) {
        var z = pickables[j];
        if (z.type === 'dept' && z.poly && z.poly.length === 4 && pointInPoly(pt, z.poly)) return z;
      }
      return null;
    }

    canvas.addEventListener('pointerdown', function (e) {
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, localPoint(e));
      moved = false;
      dragStart = localPoint(e);
      if (pointers.size === 2) {
        var pts = Array.from(pointers.values());
        pinchStart = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        distStart = distBase;
      }
    });

    canvas.addEventListener('pointermove', function (e) {
      var pt = localPoint(e);
      if (!pointers.has(e.pointerId)) {
        var h = pickAt(pt);
        canvas.style.cursor = h ? 'pointer' : 'grab';
        var id = h && h.type === 'person' ? h.id : null;
        if (id !== hoverId) { hoverId = id; requestRender(); }
        return;
      }
      pointers.set(e.pointerId, pt);
      if (pointers.size === 2) {
        var arr = Array.from(pointers.values());
        var d = Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y);
        if (pinchStart > 0) {
          distBase = Math.max(8, Math.min(28, distStart * (pinchStart / Math.max(1, d))));
          requestRender();
        }
        moved = true;
        return;
      }
      var dx = pt.x - dragStart.x, dy = pt.y - dragStart.y;
      if (Math.abs(dx) + Math.abs(dy) > 5) moved = true;
      if (moved) {
        yaw -= dx * 0.006;
        pitch = Math.max(0.24, Math.min(1.3, pitch + dy * 0.004));
        dragStart = pt;
        requestRender();
      }
    });

    function endPointer(e) {
      var pt = pointers.get(e.pointerId) || localPoint(e);
      pointers.delete(e.pointerId);
      if (pointers.size === 0) {
        if (!moved && opts.onPick) {
          var hit = pickAt(pt);
          if (hit) opts.onPick(hit);
        }
        pinchStart = 0;
      }
    }
    canvas.addEventListener('pointerup', endPointer);
    canvas.addEventListener('pointercancel', function (e) { pointers.delete(e.pointerId); pinchStart = 0; });
    canvas.addEventListener('wheel', function (e) {
      e.preventDefault();
      distBase = Math.max(8, Math.min(28, distBase + e.deltaY * 0.012));
      requestRender();
    }, { passive: false });

    var ro = null;
    if (window.ResizeObserver) {
      ro = new ResizeObserver(function () { resize(); });
      ro.observe(canvas);
    }
    window.addEventListener('resize', resize);

    resize();

    return {
      setState: function (s) { state = s; requestRender(); },
      setTheme: function (t) { theme = t || 'dark'; requestRender(); },
      setAccent: function (a) { accent = a || '#d4af37'; requestRender(); },
      resetView: function () { yaw = 0.44; pitch = 0.66; distBase = 12.9; requestRender(); },
      getCamera: function () { return { yaw: yaw, pitch: pitch, dist: distBase }; },
      render: requestRender,
      destroy: function () {
        destroyed = true;
        if (ro) ro.disconnect();
        window.removeEventListener('resize', resize);
        if (rafId) cancelAnimationFrame(rafId);
      }
    };
  };
})(window.VO);
