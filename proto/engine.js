/* Pemutar prototipe ExamMate. Menjalankan layar SVG hasil ekspor Figma beserta alur interaksinya. */
(function () {
  'use strict';
  var BASE = 'proto/';
  var D = null;                 // proto.json
  var host = null, stageEl = null, onEvent = function () {};
  var vars = {}, hist = [], cur = null, ovs = [], navToken = 0, dragFlag = false;
  var svgText = {}, svgPromise = {}, imgPre = {}, preQueue = [], preBusy = 0;
  var scale = 1;

  function mk(tag, cls, parent) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (parent) parent.appendChild(e);
    return e;
  }
  function px(n) { return n + 'px'; }
  function fileOf(fid) { return BASE + 's/' + fid.replace(':', '-') + '.svg'; }
  function emit(type, data) { try { onEvent(type, data || {}); } catch (e) { if (window.console) console.error(e); } }

  // ---------- ekspresi dan aksi ----------
  function ev(x) {
    switch (x[0]) {
      case '$': return vars[x[1]];
      case 'k': return x[1];
      case 'f':
        var fn = x[1], a = x.slice(2).map(ev);
        if (fn === 'EQUALS') return a[0] === a[1];
        if (fn === 'NOT_EQUAL') return a[0] !== a[1];
        if (fn === 'AND') return !!(a[0] && a[1]);
        if (fn === 'OR') return !!(a[0] || a[1]);
        if (fn === 'ADDITION') return a.reduce(function (s, v) { return s + (+v || 0); }, 0);
        return undefined;
    }
  }
  function run(acts, ctx) {
    for (var i = 0; i < acts.length; i++) {
      var a = acts[i];
      switch (a[0]) {
        case 'V': vars[a[1]] = ev(a[2]); break;
        case 'C':
          for (var j = 0; j < a[1].length; j++) {
            var b = a[1][j];
            if (b[0] === null || ev(b[0])) { run(b[1], ctx); break; }
          }
          break;
        case 'N': ctx.nav = { fid: a[1], mode: a[2] }; break;
        case 'X': ctx.close = true; break;
        case 'B': ctx.back = true; break;
        case 'H': ctx.changes.push({ v: a[1], inst: a[2] || ctx.inst }); break;
      }
    }
  }
  function refreshVB(scr) {
    if (!scr || !scr.vb) return;
    scr.vb.forEach(function (o) {
      var on = !!vars[o.it.v];
      o.wrap.style.display = on ? 'block' : 'none';
      o.img.style.display = on ? 'block' : 'none';
    });
  }
  function refreshAllVB() { if (cur) refreshVB(cur); ovs.forEach(refreshVB); }
  function fire(acts, scr, instId) {
    var ctx = { nav: null, close: false, back: false, changes: [], inst: instId || null };
    run(acts, ctx);
    refreshAllVB();
    ctx.changes.forEach(function (c) { changeTo(scr, c.inst, c.v); });
    if (ctx.back) { goBack(); return; }
    if (ctx.close) closeTop();
    if (ctx.nav) {
      if (ctx.nav.mode === 'n') navigate(ctx.nav.fid);
      else if (ctx.nav.mode === 'o') openOverlay(ctx.nav.fid);
      else if (ctx.nav.mode === 's') { if (ovs.length) closeTop(true); openOverlay(ctx.nav.fid); }
    }
  }

  // ---------- memuat gambar ----------
  function loadText(fid) {
    if (svgPromise[fid]) return svgPromise[fid];
    return (svgPromise[fid] = fetch(fileOf(fid)).then(function (r) { return r.text(); }).then(function (t) { svgText[fid] = t; return t; }));
  }
  function loadImg(url) {
    if (imgPre[url]) return imgPre[url];
    return (imgPre[url] = new Promise(function (res) {
      var im = new Image();
      im.onload = function () { res(im); };
      im.onerror = function () { res(im); };
      im.src = url;
    }));
  }
  function ready(fid) {
    var rec = D.frames[fid];
    if (!rec || !rec.svg) return Promise.resolve();
    return rec.sc.length ? loadText(fid) : loadImg(fileOf(fid));
  }
  function preload(fid) {
    if (!D.frames[fid] || !D.frames[fid].svg) return;
    if (preQueue.indexOf(fid) >= 0) return;
    preQueue.push(fid); pump();
  }
  function pump() {
    while (preBusy < 3 && preQueue.length) {
      var fid = preQueue.shift();
      preBusy++;
      ready(fid).then(function () { preBusy--; pump(); }, function () { preBusy--; pump(); });
    }
  }
  function preloadFrom(rec) {
    var seen = {};
    function scan(acts) {
      acts.forEach(function (a) {
        if (a[0] === 'N' && !seen[a[1]]) { seen[a[1]] = 1; preload(a[1]); }
        if (a[0] === 'C') a[1].forEach(function (b) { scan(b[1]); });
      });
    }
    rec.h_.forEach(function (h) { scan(h.a); });
  }

  // ---------- membangun layar ----------
  function absOrigin(rec, s) {
    var x = 0, y = 0;
    while (s != null && s >= 0) { x += rec.sc[s].x; y += rec.sc[s].y; s = rec.sc[s].par; }
    return { x: x, y: y };
  }
  function makeHot(parent, h, scr, instId) {
    var e = mk('div', 'hot', parent);
    var b = h.b;
    e.style.left = px(b[0]); e.style.top = px(b[1]); e.style.width = px(b[2]); e.style.height = px(b[3]);
    e._y0 = b[1];
    e.addEventListener('click', function (ev_) {
      ev_.stopPropagation();
      if (dragFlag) return;
      if (scr !== topScreen()) return;
      emit('tap', { handled: true, id: scr.fid });
      fire(h.a, scr, instId);
    });
    return e;
  }
  function buildScreen(fid, isOverlay) {
    var rec = D.frames[fid];
    var scr = { fid: fid, rec: rec, timers: [], sc: [], insts: {}, alive: true, overlay: isOverlay };
    var root = mk('div', 'ps' + (isOverlay ? ' ov' : ''));
    root.style.width = px(rec.w); root.style.height = px(rec.h);
    scr.root = root;
    if (rec.w < 10 || rec.h < 10) root.style.display = 'none';
    var art = mk('div', 'art', root);
    scr.art = art;
    if (rec.svg) {
      if (rec.sc.length) { art.innerHTML = svgText[fid] || ''; scr.svg = art.querySelector('svg'); fixSvg(scr.svg, rec); if (rec['in']) scr.pristine = scr.svg.cloneNode(true); }
      else { var im = mk('img', '', art); im.src = fileOf(fid); im.width = rec.w; im.height = rec.h; im.draggable = false; }
    }
    // Elemen yang tampil/sembunyi menurut variabel prototipe (mis. badge "Diubah").
    scr.vb = [];
    (rec.vb || []).forEach(function (it) {
      var wrap = mk('div', 'vb', art);
      wrap.style.cssText = 'position:absolute;display:none;pointer-events:none;left:' + it.cover[0] + 'px;top:' + it.cover[1] + 'px;width:' + it.cover[2] + 'px;height:' + it.cover[3] + 'px;background:' + (it.cover[4] || '#fff') + ';';
      var im = mk('img', '', art);
      im.src = BASE + 'vb/' + it.file; im.draggable = false;
      im.style.cssText = 'position:absolute;display:none;pointer-events:none;left:' + it.at[0] + 'px;top:' + it.at[1] + 'px;width:' + it.at[2] + 'px;height:' + it.at[3] + 'px;';
      scr.vb.push({ it: it, wrap: wrap, img: im });
    });
    var hs = mk('div', 'hs', root);
    scr.hs = hs;
    refreshVB(scr);
    function scEl(i) {
      if (scr.sc[i]) return scr.sc[i];
      var s = rec.sc[i];
      var parent = s.par != null ? scEl(s.par).inn : hs;
      var e = mk('div', 'sc', parent);
      e.style.left = px(s.x); e.style.top = px(s.y); e.style.width = px(s.w); e.style.height = px(s.h);
      var inn = mk('div', 'in', e);
      inn.style.width = px(s.cw); inn.style.height = px(s.ch);
      var o = { i: i, el: e, inn: inn, rec: s, px: 0, py: 0, extra: 0 };
      e._sc = o;
      scr.sc[i] = o;
      return o;
    }
    var timers = [];
    rec.h_.forEach(function (h) {
      if (h.t[0] === 't') { timers.push(h); return; }
      var parent = h.s >= 0 ? scEl(h.s).inn : hs;
      var instId = h.i || null;
      var I = null;
      if (instId) {
        I = scr.insts[instId];
        if (!I) {
          var geo = rec['in'] && rec['in'][instId];
          if (geo) {
            var patch = mk('div', 'patch', parent);
            patch.style.display = 'none';
            I = scr.insts[instId] = { id: instId, geo: geo, patch: patch, parent: parent, orig: [], cur: null };
          }
        }
      }
      var e = makeHot(parent, h, scr, instId);
      e._s = h.s;
      if (I) { I.orig.push(e); if (I.tgt == null && h.a && h.a[0] && h.a[0][0] === 'H') I.tgt = h.a[0][1]; }
    });
    scr.timersSpec = timers;
    return scr;
  }
  function fixSvg(svg, rec) {
    if (!svg) return;
    svg.removeAttribute('width'); svg.removeAttribute('height');
    svg.style.width = px(rec.w); svg.style.height = px(rec.h); svg.style.display = 'block';
  }
  function startTimers(scr) {
    (scr.timersSpec || []).forEach(function (h) {
      var id = setTimeout(function () {
        if (!scr.alive) return;
        if (scr !== topScreen() && !scr.overlay) return;
        fire(h.a, scr, null);
      }, Math.max(0, h.t[1] * 1000));
      scr.timers.push(id);
    });
  }
  function destroy(scr) {
    scr.alive = false;
    scr.timers.forEach(clearTimeout);
    if (scr.root.parentNode) scr.root.parentNode.removeChild(scr.root);
  }
  function topScreen() { return ovs.length ? ovs[ovs.length - 1] : cur; }

  // ---------- perpindahan layar ----------
  function show(scr) {
    stageEl.appendChild(scr.root);
    startTimers(scr);
    preloadFrom(scr.rec);
  }
  function navigate(fid, noPush) {
    var token = ++navToken;
    var prev = cur;
    ready(fid).then(function () {
      if (token !== navToken) return;
      while (ovs.length) destroy(ovs.pop());
      var scr = buildScreen(fid, false);
      if (prev && !noPush) hist.push(prev.fid);
      cur = scr;
      stageEl.appendChild(scr.root);
      if (prev) destroy(prev);
      startTimers(scr);
      preloadFrom(scr.rec);
      emit('screen', { id: fid });
    });
  }
  function goBack() {
    if (ovs.length) { closeTop(); return; }
    var fid = hist.pop();
    if (fid) navigate(fid, true);
  }
  function openOverlay(fid) {
    var token = navToken;
    ready(fid).then(function () {
      if (token !== navToken) return;
      var scr = buildScreen(fid, true);
      ovs.push(scr);
      stageEl.appendChild(scr.root);
      startTimers(scr);
      preloadFrom(scr.rec);
      emit('screen', { id: fid });
    });
  }
  function closeTop(silent) {
    var s = ovs.pop();
    if (s) destroy(s);
  }

  var OVERLAY = { '705:13574': { x: 0, y: 6, w: 226, h: 32 }, '705:13726': { x: 48, y: 7, w: 262, h: 26 } };
  // ---------- varian komponen (CHANGE_TO) ----------
  function changeTo(scr, instId, variantId) {
    var I = scr.insts[instId], V = D.variants[variantId];
    if (!I || !V) return;
    I.cur = variantId;
    var patch = I.patch;
    var cf = D.frames[V.f];
    patch.innerHTML = '';
    patch.style.display = 'block';
    var rec = scr.rec;
    var o = I.geo.b;
    patch.style.left = px(o[0]);
    patch.style.width = px(V.b[2]); patch.style.height = px(V.b[3]);
    patch.style.background = (OVERLAY[V.f] || scr.overlay || /sheet|Atur sesi/i.test(rec.n || '')) ? '#fff' : (rec.bg || '#f8fafc');
    var im = mk('img', '', patch);
    im.src = fileOf(V.f); im.width = cf.w; im.height = cf.h; im.draggable = false;
    im.style.left = px(-V.b[0]); im.style.top = px(-V.b[1]);
    // Teks yang di-override pada instance (judul bab) dipertahankan saat varian berganti, seperti di Figma.
    var ov = OVERLAY[V.f];
    if (ov && scr.pristine) {
      var org = I.geo.s >= 0 ? absOrigin(rec, I.geo.s) : { x: 0, y: 0 };
      var fx = org.x + I.geo.b[0] + ov.x, fy = org.y + I.geo.b[1] + ov.y;
      var box = mk('div', 'ovl', patch);
      box.style.cssText = 'position:absolute;overflow:hidden;pointer-events:none;background:#fff;left:' + ov.x + 'px;top:' + ov.y + 'px;width:' + ov.w + 'px;height:' + ov.h + 'px;';
      var sv = scr.pristine.cloneNode(true);
      sv.setAttribute('viewBox', fx + ' ' + fy + ' ' + ov.w + ' ' + ov.h);
      sv.setAttribute('width', ov.w); sv.setAttribute('height', ov.h);
      sv.style.cssText = 'position:absolute;left:0;top:0;width:' + ov.w + 'px;height:' + ov.h + 'px;';
      Array.prototype.forEach.call(sv.querySelectorAll('g.sc'), function (g) {
        g.removeAttribute('transform');
        if (g.parentNode && g.parentNode.getAttribute && g.parentNode.getAttribute('clip-path')) g.parentNode.removeAttribute('clip-path');
      });
      if (V.f === '705:13726' && variantId === I.tgt) {
        sv.style.filter = variantId === '705:13733' ? 'opacity(.55)' : 'contrast(4)';
      }
      box.appendChild(sv);
    }
    I.orig.forEach(function (e) { e.style.display = 'none'; });
    V.h.forEach(function (h) {
      if (h.t[0] !== 'c') return;
      var e = mk('div', 'hot', patch);
      e.style.left = px(h.b[0]); e.style.top = px(h.b[1]); e.style.width = px(h.b[2]); e.style.height = px(h.b[3]);
      e.addEventListener('click', function (ev_) {
        ev_.stopPropagation();
        if (dragFlag) return;
        if (scr !== topScreen()) return;
        emit('tap', { handled: true, id: scr.fid });
        fire(h.a, scr, instId);
      });
    });
    I.vh = V.b[3];
    if (I.geo.s >= 0) reflow(scr, I.geo.s); else patch.style.top = px(o[1]);
  }

  // Menggeser isi di bawah baris yang berubah tinggi (mis. "Belum yakin" lebih tinggi).
  function reflow(scr, si) {
    var sc = scr.sc[si], rec = scr.rec;
    if (!sc) return;
    var regs = [];
    Object.keys(scr.insts).forEach(function (k) {
      var I = scr.insts[k];
      if (I.geo.s === si && I.cur) regs.push({ I: I, y0: I.geo.b[1], h0: I.geo.b[3], h1: I.vh });
    });
    regs.sort(function (a, b) { return a.y0 - b.y0; });
    var shift = 0;
    regs.forEach(function (r) { r.shiftBefore = shift; shift += (r.h1 - r.h0); r.shiftAfter = shift; });
    sc.extra = shift;
    sc.inn.style.height = px(sc.rec.ch + shift);
    regs.forEach(function (r) { r.I.patch.style.top = px(r.y0 + r.shiftBefore); });
    function shiftAt(y) { var s = 0; regs.forEach(function (r) { if (r.y0 + r.h0 <= y + 0.5) s = r.shiftAfter; }); return s; }
    // hotspot lain di scroller ini
    sc.inn.childNodes.forEach(function (e) {
      if (e._y0 == null || e.style.display === 'none') return;
      e.style.top = px(e._y0 + shiftAt(e._y0));
    });
    if (scr.svg) rebuildSlices(scr, sc, regs, rec);
    clampScroll(sc); applyScroll(scr, sc);
  }
  function rebuildSlices(scr, sc, regs, rec) {
    var NS = 'http://www.w3.org/2000/svg';
    var g = scr.svg.querySelector('g.sc[data-i="' + sc.i + '"]');
    if (!g) return;
    if (!sc.tpl) { sc.tpl = g.cloneNode(true); }
    var org = absOrigin(rec, sc.i);
    var defs = scr.svg.querySelector('defs');
    if (!defs) { defs = document.createElementNS(NS, 'defs'); scr.svg.insertBefore(defs, scr.svg.firstChild); }
    (sc.clipIds || []).forEach(function (id) { var c = scr.svg.getElementById ? scr.svg.getElementById(id) : null; if (c && c.parentNode) c.parentNode.removeChild(c); });
    sc.clipIds = [];
    while (g.firstChild) g.removeChild(g.firstChild);
    var cuts = [];
    var prevEnd = -1e5, shift = 0;
    regs.forEach(function (r) {
      cuts.push({ a: prevEnd, b: org.y + r.y0, s: shift });
      shift = r.shiftAfter; prevEnd = org.y + r.y0 + r.h0;
    });
    cuts.push({ a: prevEnd, b: 1e5, s: shift });
    cuts.forEach(function (c, k) {
      var id = 'rf_' + scr.fid.replace(':', '_') + '_' + sc.i + '_' + k;
      var cp = document.createElementNS(NS, 'clipPath'); cp.setAttribute('id', id);
      var rc = document.createElementNS(NS, 'rect');
      rc.setAttribute('x', -1e5); rc.setAttribute('width', 2e5); rc.setAttribute('y', c.a); rc.setAttribute('height', c.b - c.a);
      cp.appendChild(rc); defs.appendChild(cp); sc.clipIds.push(id);
      var sg = document.createElementNS(NS, 'g');
      sg.setAttribute('clip-path', 'url(#' + id + ')');
      sg.setAttribute('transform', 'translate(0 ' + c.s + ')');
      Array.prototype.forEach.call(sc.tpl.childNodes, function (n) { sg.appendChild(n.cloneNode(true)); });
      g.appendChild(sg);
    });
  }

  // ---------- scroll ----------
  function maxScroll(sc) {
    var s = sc.rec;
    return { x: Math.max(0, s.cw - s.w), y: Math.max(0, s.ch + sc.extra - s.h) };
  }
  function clampScroll(sc) {
    var m = maxScroll(sc);
    sc.px = Math.min(m.x, Math.max(0, sc.px)); sc.py = Math.min(m.y, Math.max(0, sc.py));
  }
  function applyScroll(scr, sc) {
    sc.inn.style.transform = 'translate(' + (-sc.px) + 'px,' + (-sc.py) + 'px)';
    if (scr.svg) {
      var g = scr.svg.querySelector('g.sc[data-i="' + sc.i + '"]');
      if (g) g.setAttribute('transform', 'translate(' + (-sc.px) + ' ' + (-sc.py) + ')');
    }
  }
  function scrOf(el) {
    var t = topScreen();
    return t;
  }
  function chainFrom(target) {
    var out = [], e = target;
    while (e && e !== stageEl) {
      if (e._sc) out.push(e._sc);
      e = e.parentNode;
    }
    return out;
  }
  function canScroll(sc, axis, dir) {
    var d = sc.rec.dir, m = maxScroll(sc);
    if (axis === 'y') return (d === 'v' || d === 'b') && m.y > 0 && (dir > 0 ? sc.py < m.y : sc.py > 0);
    return (d === 'h' || d === 'b') && m.x > 0 && (dir > 0 ? sc.px < m.x : sc.px > 0);
  }
  function wireInput() {
    var drag = null;
    stageEl.addEventListener('wheel', function (e) {
      var chain = chainFrom(e.target);
      var axis = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? 'x' : 'y';
      var delta = (axis === 'x' ? e.deltaX : e.deltaY) / scale;
      for (var i = 0; i < chain.length; i++) {
        if (canScroll(chain[i], axis, delta)) {
          var sc = chain[i];
          if (axis === 'y') sc.py += delta; else sc.px += delta;
          clampScroll(sc); applyScroll(topScreen(), sc);
          e.preventDefault();
          return;
        }
      }
    }, { passive: false });
    stageEl.addEventListener('pointerdown', function (e) {
      if (e.button != null && e.button !== 0) return;
      drag = { x: e.clientX, y: e.clientY, chain: chainFrom(e.target), sc: null, moved: false, lx: e.clientX, ly: e.clientY, lt: e.timeStamp, vx: 0, vy: 0 };
      dragFlag = false;
    });
    window.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.sc) {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        var axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
        var dir = (axis === 'x' ? -dx : -dy);
        for (var i = 0; i < drag.chain.length; i++) {
          if (canScroll(drag.chain[i], axis, dir) || canScroll(drag.chain[i], axis, -dir)) { drag.sc = drag.chain[i]; drag.axis = axis; break; }
        }
        if (!drag.sc) { drag.moved = true; return; }
        drag.moved = true; dragFlag = true;
        drag.lx = e.clientX; drag.ly = e.clientY;
        return;
      }
      var sc = drag.sc;
      var ddx = (e.clientX - drag.lx) / scale, ddy = (e.clientY - drag.ly) / scale;
      var dt = Math.max(1, e.timeStamp - drag.lt);
      if (drag.axis === 'y') { sc.py -= ddy; drag.vy = -ddy / dt; } else { sc.px -= ddx; drag.vx = -ddx / dt; }
      drag.lx = e.clientX; drag.ly = e.clientY; drag.lt = e.timeStamp;
      clampScroll(sc); applyScroll(topScreen(), sc);
      e.preventDefault();
    }, { passive: false });
    function end() {
      if (!drag) return;
      var d = drag; drag = null;
      if (d.sc) {
        var sc = d.sc, v = d.axis === 'y' ? d.vy : d.vx;
        var scr = topScreen();
        (function glide() {
          if (Math.abs(v) < 0.02 || !scr.alive) return;
          if (d.axis === 'y') sc.py += v * 16; else sc.px += v * 16;
          clampScroll(sc); applyScroll(scr, sc);
          v *= 0.94; requestAnimationFrame(glide);
        })();
      }
      setTimeout(function () { dragFlag = false; }, 0);
    }
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    // ketukan di luar hotspot dihitung meleset
    stageEl.addEventListener('click', function (e) {
      if (dragFlag) return;
      if (e.target.closest && e.target.closest('.hot')) return;
      var t = topScreen();
      // toleransi: ketukan sangat dekat dengan area yang bisa diketuk (kurang dari 14 px layar) tidak dihitung meleset
      var tol = 14, near = false;
      if (t && t.root && t.root.querySelectorAll) {
        var hs = t.root.querySelectorAll('.hot');
        for (var i = 0; i < hs.length && !near; i++) {
          var r = hs[i].getBoundingClientRect();
          if (r.width && e.clientX >= r.left - tol && e.clientX <= r.right + tol && e.clientY >= r.top - tol && e.clientY <= r.bottom + tol) near = true;
        }
      }
      if (near) return;
      emit('tap', { handled: false, id: t ? t.fid : '' });
    });
  }

  function fit() {
    if (!host) return;
    var w = host.clientWidth, h = host.clientHeight;
    scale = Math.min(w / 390, h / 844);
    if (!isFinite(scale) || scale <= 0) scale = 1;
    stageEl.style.transform = 'scale(' + scale + ')';
  }

  // ---------- API ----------
  var Proto = {
    init: function (el, cb) {
      host = el; onEvent = cb || onEvent;
      host.innerHTML = '';
      stageEl = mk('div', 'pstage', host);
      stageEl.style.width = '390px'; stageEl.style.height = '844px';
      wireInput();
      if (window.ResizeObserver) new ResizeObserver(fit).observe(host);
      window.addEventListener('resize', fit);
      fit();
      var self = this;
      this._p = fetch(BASE + 'proto.json').then(function (r) { return r.json(); }).then(function (d) { D = d; self.loaded = true; });
      return this._p;
    },
    load: function (fid) {
      var self = this;
      var go = function () {
        navToken++;
        while (ovs.length) destroy(ovs.pop());
        if (cur) { destroy(cur); cur = null; }
        hist = []; vars = JSON.parse(JSON.stringify(D.vars));
        var token = ++navToken;
        ready(fid).then(function () {
          if (token !== navToken) return;
          var scr = buildScreen(fid, false);
          cur = scr; stageEl.appendChild(scr.root); startTimers(scr); preloadFrom(scr.rec);
          fit();
          emit('screen', { id: fid, initial: true });
          emit('ready', {});
        });
      };
      (this._p || Promise.resolve()).then(go);
    },
    preloadAll: function () { Object.keys(D.frames).forEach(preload); },
    vars: function () { return vars; },
    setVar: function (k, v) { vars[k] = v; refreshAllVB(); },
    state: function () { return { cur: cur && cur.fid, ovs: ovs.map(function (o) { return o.fid; }), vars: vars }; },
    data: function () { return D; },
    fit: fit
  };
  window.Proto = Proto;
})();
