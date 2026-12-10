(function () {
  'use strict';
  var C = window.CONFIG, TASKS = window.TASKS, NAMES = window.NODE_NAMES || {};
  var STORE = 'exammate-uji-session-v1';
  var $ = function (id) { return document.getElementById(id); };

  var S = null;      // sesi
  var idx = 0;       // indeks tugas aktif
  var run = null;    // percobaan yang sedang berjalan
  var timer = null;
  var seqValue = 0;
  var demo = false;  // mode coba alur (tanpa pencatatan)

  // ---------- util ----------
  function nowIso() { return new Date().toISOString(); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmt(ms) { var s = Math.round(ms / 1000); return pad(Math.floor(s / 60)) + ':' + pad(s % 60); }
  function fmtSec(ms) { return (ms / 1000).toFixed(1); }
  function screenName(id) { return NAMES[id] || id || ''; }
  function save() { try { localStorage.setItem(STORE, JSON.stringify(S)); } catch (e) {} }
  function load() { try { return JSON.parse(localStorage.getItem(STORE)); } catch (e) { return null; } }
  function show(id) {
    ['screenIntro', 'screenTask', 'screenSummary'].forEach(function (s) { $(s).hidden = (s !== id); });
    window.scrollTo(0, 0);
  }
  function newSession(meta) {
    return { id: 's' + Date.now().toString(36), meta: meta, mulai: nowIso(), tasks: {}, events: [], selesai: null };
  }
  function ev(type, extra) {
    var t = TASKS[idx];
    var e = { ts: nowIso(), task: t ? t.code : '', attempt: run ? run.attempt : '', type: type,
              tMs: run && run.t0 ? Date.now() - run.t0 : '' };
    for (var k in extra) e[k] = extra[k];
    S.events.push(e);
    return e;
  }

  // ---------- prototipe lokal (layar SVG hasil ekspor Figma) ----------
  // Alur interaksi (tombol, kondisi, toast, scroll) dijalankan oleh proto/engine.js.
  var protoInit = Proto.init($('protoHost'), onProto);
  function loadFrame(nodeId) { Proto.load(nodeId); }

  // Catat riwayat nilai variabel prototipe, lalu cek apakah tujuan tugas sudah tercapai.
  function sample() {
    if (!run || !run.t0 || demo) return;
    var v = Proto.vars(), cur = Proto.state().cur;
    for (var k in v) {
      var h = run.hist[k] || (run.hist[k] = []);
      if (!h.length || h[h.length - 1] !== v[k]) h.push(v[k]);
    }
    checkDone(v, cur);
  }
  function checkDone(v, cur) {
    var t = TASKS[idx];
    if (!t || !t.done || run.finishing) return;
    var ctx = { cur: cur, vars: v, ovs: Proto.state().ovs.slice(), visited: run.visited.concat([cur]),
                saw: function (id) { return this.visited.indexOf(id) >= 0; },
                hist: function (k) { return run.hist[k] || []; } };
    var ok = false;
    try { ok = t.done(ctx); } catch (e) {}
    if (ok) {
      run.finishing = true;
      run.doneAt = Date.now();          // waktu berhenti dicatat saat tujuan tercapai, bukan setelah jeda 0,7 detik
      ev('tujuan_tercapai', {});
      updateStats();
      setTimeout(function () { if (run && run.finishing && run.t0) finishTask('selesai'); }, 700);
    }
  }

  function onProto(type, d) {
    if (!run || !run.t0 || run.finishing) return;   // setelah tujuan tercapai, ketukan tidak dihitung lagi
    var rel = Date.now() - run.t0;
    setTimeout(sample, 60); setTimeout(sample, 400);
    if (type === 'tap') {
      run.klik++;
      if (d.handled === false) run.meleset++;
      ev('klik', { screenId: d.id || '', screen: screenName(d.id), handled: d.handled, targetNodeId: '' });
      updateStats();
    } else if (type === 'screen') {
      if (d.initial) return;
      var id = d.id;
      run.layar++;
      if (!(id in run.firstSeen)) run.firstSeen[id] = rel;
      run.visited.push(id);
      var t = TASKS[idx];
      if (t.reach && t.reach.indexOf(id) >= 0 && run.reachMs == null) run.reachMs = rel;
      ev('layar', { screenId: id, screen: screenName(id) });
    } else if (type === 'ready') {
      ev('embed_siap', {});
    }
    save();
  }

  // ---------- alur ----------
  function renderProgress() {
    $('progressText').textContent = (S && idx < TASKS.length) ? 'Tugas ' + (idx + 1) + ' dari ' + TASKS.length : '';
  }

  function enterTask(i) {
    demo = false;
    $('actionsDemo').hidden = true;
    idx = i;
    var t = TASKS[i];
    run = null;
    $('statusCard').className = 'status-card';
    $('statusCard').hidden = false;
    $('ratingCard').hidden = true;
    $('statusLabel').textContent = 'Tugas ' + (i + 1) + ' dari ' + TASKS.length + (t.optional ? ' (opsional)' : '');
    $('taskTitle').textContent = t.title;
    $('taskText').textContent = t.text;
    $('answerHint').hidden = !t.answer;
    $('liveStats').hidden = true;
    $('actionsBrief').hidden = false;
    $('actionsRun').hidden = true;
    $('btnSkip').hidden = !t.optional;
    $('cover').hidden = false;
    $('coverTitle').textContent = 'Baca instruksi dulu';
    $('coverSub').innerHTML = 'Tekan <b>Mulai tugas</b> bila sudah siap. Waktu baru dihitung setelah itu.';
    loadFrame(t.start);
    renderProgress();
    refreshList();
    show('screenTask');
  }

  function newRun(attempt) {
    return { attempt: attempt, t0: 0, klik: 0, meleset: 0, layar: 0, visited: [], firstSeen: {},
             reachMs: null, pending: false, pendingAt: 0, hist: {}, finishing: false };
  }

  function startTask() {
    var t = TASKS[idx];
    var rec = S.tasks[t.code] || (S.tasks[t.code] = { code: t.code, title: t.title, attempts: 0, msTotal: 0 });
    rec.attempts++;
    run = newRun(rec.attempts);
    // Prototipe sudah dimuat saat instruksi dibaca (tertutup layar penutup), jadi masih bersih.
    // Muat ulang hanya saat mengulang tugas.
    if (rec.attempts > 1) loadFrame(t.start);
    run.t0 = Date.now();
    ev('mulai', {});
    $('cover').hidden = true;
    $('statusCard').className = 'status-card running';
    $('statusLabel').textContent = 'Sedang berjalan';
    $('liveStats').hidden = false;
    $('actionsBrief').hidden = true;
    $('actionsRun').hidden = false;
    updateStats();
    clearInterval(timer);
    timer = setInterval(function () { updateStats(); sample(); }, 250);
    $('autoHint').hidden = false;
    $('autoHint').textContent = t.done
      ? 'Tugas berhenti otomatis begitu tujuannya tercapai. Tombol ini hanya cadangan.'
      : 'Tugas ini dijawab lisan. Tekan tombol di atas setelah peserta selesai menjawab.';
    refreshList();
    save();
  }

  function updateStats() {
    if (!run) return;
    $('sTime').textContent = fmt((run.doneAt || Date.now()) - run.t0);
    $('sClick').textContent = run.klik;
    $('sMiss').textContent = run.meleset;
  }

  function finishTask(status) {
    clearInterval(timer);
    var t = TASKS[idx], rec = S.tasks[t.code];
    var ms = (run.doneAt || Date.now()) - run.t0;
    ev(status === 'selesai' ? 'selesai' : 'menyerah', {});
    rec.status = status;
    rec.ms = ms;
    rec.msTotal += ms;
    rec.klik = run.klik;
    rec.meleset = run.meleset;
    rec.layar = run.layar;
    rec.reachMs = run.reachMs;
    rec.reached = t.reach ? (run.reachMs != null) : null;
    rec.firstSeen = run.firstSeen;
    rec.selesaiPada = nowIso();
    $('cover').hidden = false;
    $('coverTitle').textContent = 'Tugas selesai';
    $('coverSub').textContent = 'Beri nilai di samping, lalu simpan.';
    $('statusCard').hidden = true;
    showRating(t, rec);
    refreshList();
    save();
  }

  function pill(text, ok) {
    var s = document.createElement('span');
    s.className = 'tag-pill' + (ok ? ' ok' : '');
    s.textContent = text;
    return s;
  }
  function showRating(t, rec) {
    $('rateCode').textContent = t.code;
    $('rateTitle').textContent = t.title;
    var box = $('rateTags'); box.innerHTML = '';
    box.appendChild(pill(rec.status === 'selesai' ? 'Selesai' : 'Menyerah', rec.status === 'selesai'));
    box.appendChild(pill('Waktu ' + fmt(rec.ms), true));
    box.appendChild(pill(rec.klik + ' ketukan', true));
    box.appendChild(pill(rec.meleset + ' meleset', rec.meleset === 0));
    seqValue = 0;
    $('rateNote').value = '';
    $('rateNote').placeholder = t.answer ? 'Tulis jawabanmu di sini, atau ucapkan ke penguji' : 'Apa yang membingungkan?';
    $('btnSave').disabled = true;
    var seq = $('seq'); seq.innerHTML = '';
    for (var i = 1; i <= 5; i++) {
      (function (v) {
        var b = document.createElement('button');
        b.type = 'button'; b.textContent = v; b.setAttribute('role', 'radio');
        b.addEventListener('click', function () {
          seqValue = v;
          Array.prototype.forEach.call(seq.children, function (c, j) { c.classList.toggle('on', j + 1 === v); });
          $('btnSave').disabled = false;
        });
        seq.appendChild(b);
      })(i);
    }
    $('ratingCard').hidden = false;
  }

  function saveRating() {
    var t = TASKS[idx], rec = S.tasks[t.code];
    rec.seq = seqValue;
    rec.catatan = $('rateNote').value.trim();
    rec.nilaiPada = nowIso();
    ev('seq', { seq: seqValue });
    next();
  }

  function next() {
    run = null;
    var j = -1, k;
    for (k = idx + 1; k < TASKS.length && j < 0; k++) if (!isDone(TASKS[k])) j = k;
    for (k = 0; k < idx && j < 0; k++) if (!isDone(TASKS[k])) j = k;
    if (j >= 0) enterTask(j);
    else { S.selesai = nowIso(); save(); showSummary(); }
  }

  function skipTask() {
    var t = TASKS[idx];
    S.tasks[t.code] = { code: t.code, title: t.title, attempts: 0, msTotal: 0, status: 'dilewati' };
    ev('dilewati', {});
    next();
  }

  function restartTask() {
    clearInterval(timer);
    var t = TASKS[idx], rec = S.tasks[t.code];
    rec.msTotal += Date.now() - run.t0;
    ev('ulang', {});
    startTask();
  }

  // ---------- ringkasan dan ekspor ----------
  function done() { return TASKS.filter(function (t) { var r = S.tasks[t.code]; return r && r.status && r.status !== 'dilewati'; }); }
  function sum(codes, key) { return codes.reduce(function (a, c) { var r = S.tasks[c]; return a + ((r && r[key]) || 0); }, 0); }
  function timeA() {
    var t4 = S.tasks.T4; if (!t4 || !t4.firstSeen || t4.firstSeen['705:10404'] == null) return null;
    return sum(['T2', 'T3'], 'ms') + t4.firstSeen['705:10404'];
  }
  function timeB() {
    var t4 = S.tasks.T4; if (!t4 || t4.reachMs == null) return null;
    return sum(['T2', 'T3'], 'ms') + t4.reachMs;
  }
  function showSummary() {
    var d = done(), ok = d.filter(function (t) { return S.tasks[t.code].status === 'selesai'; });
    var seqs = d.map(function (t) { return S.tasks[t.code].seq; }).filter(Boolean);
    $('sumDone').textContent = d.length;
    $('sumOk').textContent = d.length ? Math.round(ok.length / d.length * 100) + '%' : '0%';
    $('sumSeq').textContent = seqs.length ? (seqs.reduce(function (a, b) { return a + b; }, 0) / seqs.length).toFixed(1).replace('.', ',') : '-';
    var a = timeA(), b = timeB();
    $('sumA').textContent = a == null ? '-' : fmt(a);
    $('sumB').textContent = b == null ? '-' : fmt(b);
    var tb = $('sumTable').querySelector('tbody'); tb.innerHTML = '';
    TASKS.forEach(function (t) {
      var r = S.tasks[t.code] || {};
      var tr = document.createElement('tr');
      [t.code, r.status || '-', r.ms != null ? fmt(r.ms) : '-', r.klik != null ? r.klik : '-',
       r.meleset != null ? r.meleset : '-', r.attempts || '-', r.seq || '-'].forEach(function (v) {
        var td = document.createElement('td'); td.textContent = v; tr.appendChild(td);
      });
      tb.appendChild(tr);
    });
    $('btnSend').hidden = !C.resultsEndpoint;
    renderProgress();
    show('screenSummary');
  }

  function csvCell(v) {
    v = (v == null) ? '' : String(v);
    return /[",\n;]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }
  function toCsv(rows) { return '﻿' + rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n'); }
  function download(name, text, type) {
    var blob = new Blob([text], { type: type || 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function who() { return (S.meta.nama || 'peserta').replace(/[^A-Za-z0-9_-]+/g, '_'); }

  function resultRows() {
    var m = S.meta;
    var rows = [['sesi', 'wave', 'peserta', 'penguji', 'izin_rekam', 'izin_nama', 'tugas', 'judul', 'status',
                 'waktu_detik', 'waktu_total_semua_percobaan_detik', 'ketukan', 'meleset', 'layar_dilewati',
                 'percobaan', 'layar_tujuan_tercapai', 'waktu_ke_layar_tujuan_detik', 'seq_1_5', 'catatan']];
    TASKS.forEach(function (t) {
      var r = S.tasks[t.code]; if (!r) return;
      rows.push([S.id, m.wave, m.nama, m.pic, m.izinRekam ? 'ya' : 'tidak', m.izinNama ? 'ya' : 'tidak', t.code, t.title,
        r.status, r.ms != null ? fmtSec(r.ms) : '', fmtSec(r.msTotal || 0), r.klik, r.meleset, r.layar, r.attempts,
        r.reached == null ? '' : (r.reached ? 'ya' : 'tidak'), r.reachMs != null ? fmtSec(r.reachMs) : '', r.seq, r.catatan]);
    });
    var a = timeA(), b = timeB();
    rows.push([]);
    rows.push(['waktu_a_sampai_tinjau_input_detik', a == null ? '' : fmtSec(a)]);
    rows.push(['waktu_b_sampai_rencana_siap_detik', b == null ? '' : fmtSec(b)]);
    return rows;
  }
  function logRows() {
    var rows = [['sesi', 'peserta', 'timestamp_iso', 'tugas', 'percobaan', 'ms_sejak_mulai', 'kejadian', 'layar', 'id_layar', 'handled', 'seq']];
    S.events.forEach(function (e) {
      rows.push([S.id, S.meta.nama, e.ts, e.task, e.attempt, e.tMs, e.type, e.screen || '', e.screenId || '',
                 e.handled == null ? '' : e.handled, e.seq || '']);
    });
    return rows;
  }
  function payload() { return { session: S, ringkasan: { a_detik: timeA() == null ? null : timeA() / 1000, b_detik: timeB() == null ? null : timeB() / 1000 } }; }

  function send() {
    var msg = $('sendMsg');
    msg.textContent = 'Mengirim...';
    fetch(C.resultsEndpoint, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload()) })
      .then(function () { msg.textContent = 'Terkirim. Tetap unduh CSV sebagai cadangan.'; })
      .catch(function () { msg.textContent = 'Gagal mengirim. Silakan unduh hasilnya dan kirim manual.'; });
  }


  // ---------- daftar tugas (kolom kanan) dan mode coba alur ----------
  function isDone(t) { var r = S && S.tasks[t.code]; return !!(r && (r.nilaiPada || r.status === 'dilewati')); }
  function isRated(t) { var r = S && S.tasks[t.code]; return !!(r && r.nilaiPada); }
  function ratingOpen() { return !$('ratingCard').hidden; }

  function refreshList() {
    var box = $('taskList'); if (!box) return;
    box.innerHTML = '';
    var nDone = 0;
    TASKS.forEach(function (t, i) {
      var running = !demo && run && run.t0 && i === idx && !ratingOpen();
      var rated = !demo && isRated(t);
      if (rated) nDone++;
      var b = document.createElement('div');
      b.className = 'demo-item tl-item' + (i === idx ? ' on' : '') + (rated ? ' done' : '');
      b.setAttribute('role', 'button'); b.tabIndex = 0;
      var n = document.createElement('span'); n.className = 'demo-n'; n.textContent = rated ? '\u2713' : t.code;
      var tx = document.createElement('span'); tx.className = 'demo-t';
      var s1 = document.createElement('b'); s1.textContent = t.title;
      var s2 = document.createElement('small'); s2.textContent = (t.optional ? 'Opsional \u00b7 ' : '') + 'Mulai dari: ' + screenName(t.start);
      tx.appendChild(s1); tx.appendChild(s2);
      var go = document.createElement('span'); go.className = 'demo-go';
      go.textContent = demo ? (i === idx ? 'sedang' : 'coba') : (running ? 'ke awal' : (rated ? 'ulang' : 'mulai'));
      b.appendChild(n); b.appendChild(tx); b.appendChild(go);
      var act = function () { pickTask(i); };
      b.addEventListener('click', act);
      b.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(); } });
      box.appendChild(b);
    });
    $('tlLabel').textContent = demo ? 'Coba alur ini' : 'Daftar tugas';
    $('tlHint').textContent = demo
      ? 'Pilih alur. Prototipe langsung pindah ke layar awal alur itu. Tidak ada yang dicatat.'
      : 'Ketuk tugas untuk pindah ke layar awalnya. Ketuk lagi bila terlanjur salah masuk layar. ' + nDone + ' dari ' + TASKS.length + ' sudah dinilai.';
  }

  function pickTask(i) {
    if (demo) { enterDemo(i); return; }
    if (ratingOpen()) { alert('Beri nilai tugas ini dulu, lalu simpan.'); return; }
    var running = run && run.t0;
    if (running && i === idx) {            // terlanjur salah layar: kembali ke layar awal tugas ini
      backToStart(); return;
    }
    if (running) {
      if (!confirm('Tugas yang sedang berjalan akan dihentikan tanpa dinilai. Pindah tugas?')) return;
      abandonRun();
    }
    enterTask(i);
    startTask();
  }
  function backToStart() {
    var t = TASKS[idx];
    ev('kembali_layar_awal', {});
    loadFrame(t.start);
    save();
  }
  function abandonRun() {
    clearInterval(timer);
    var t = TASKS[idx], rec = S.tasks[t.code];
    if (rec && run && run.t0) { rec.msTotal += Date.now() - run.t0; if (!rec.status) rec.status = 'berhenti'; }
    ev('pindah_tugas', {});
    run = null; save();
  }

  function enterDemo(i) {
    demo = true; idx = i; run = null; clearInterval(timer);
    var t = TASKS[i];
    $('statusCard').className = 'status-card';
    $('statusCard').hidden = false;
    $('ratingCard').hidden = true;
    $('statusLabel').textContent = 'Mode coba, ' + t.code;
    $('taskTitle').textContent = t.title;
    $('taskText').textContent = t.text;
    $('answerHint').hidden = true;
    $('liveStats').hidden = true;
    $('actionsBrief').hidden = true;
    $('actionsRun').hidden = true;
    $('actionsDemo').hidden = false;
    $('cover').hidden = true;
    $('progressText').textContent = 'Mode coba';
    loadFrame(t.start);
    refreshList();
    show('screenTask');
  }
  function exitDemo() {
    demo = false; run = null;
    $('actionsDemo').hidden = true;
    $('progressText').textContent = '';
    show('screenIntro');
  }
  function listDemoIntro() {
    var box = $('demoList'); box.innerHTML = '';
    TASKS.forEach(function (t, i) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'demo-item';
      var n = document.createElement('span'); n.className = 'demo-n'; n.textContent = t.code;
      var tx = document.createElement('span'); tx.className = 'demo-t';
      var s1 = document.createElement('b'); s1.textContent = t.title;
      var s2 = document.createElement('small'); s2.textContent = 'Mulai dari: ' + screenName(t.start);
      tx.appendChild(s1); tx.appendChild(s2);
      var go = document.createElement('span'); go.className = 'demo-go'; go.textContent = 'coba';
      b.appendChild(n); b.appendChild(tx); b.appendChild(go);
      b.addEventListener('click', function () { enterDemo(i); });
      box.appendChild(b);
    });
  }
  listDemoIntro();
  $('btnDemoReset').addEventListener('click', function () { loadFrame(TASKS[idx].start); });
  $('btnDemoNext').addEventListener('click', function () { enterDemo((idx + 1) % TASKS.length); });
  $('btnDemoExit').addEventListener('click', exitDemo);
  $('btnBack').addEventListener('click', backToStart);

  // ---------- pasang ----------
  $('scenarioText').textContent = window.SCENARIO;
  $('scenarioMini').textContent = window.SCENARIO;

  $('metaForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target;
    S = newSession({ nama: f.nama.value.trim(), pic: f.pic.value.trim(), wave: f.wave.value,
                     izinRekam: f.izinRekam.checked, izinNama: f.izinNama.checked });
    save(); enterTask(0);
  });
  $('btnStart').addEventListener('click', startTask);
  $('btnSkip').addEventListener('click', skipTask);
  $('btnDone').addEventListener('click', function () { finishTask('selesai'); });
  $('btnGiveUp').addEventListener('click', function () {
    if (confirm('Yakin mau menyerah di tugas ini?')) finishTask('menyerah');
  });
  $('btnRestart').addEventListener('click', function () {
    if (confirm('Ulangi tugas ini dari awal? Waktu dan ketukan dihitung ulang.')) restartTask();
  });
  $('btnSave').addEventListener('click', saveRating);
  $('btnCsv').addEventListener('click', function () { download('hasil_' + who() + '_' + S.id + '.csv', toCsv(resultRows())); });
  $('btnLog').addEventListener('click', function () { download('log_timestamp_' + who() + '_' + S.id + '.csv', toCsv(logRows())); });
  $('btnJson').addEventListener('click', function () { download('sesi_' + who() + '_' + S.id + '.json', JSON.stringify(payload(), null, 2), 'application/json'); });
  $('btnSend').addEventListener('click', send);
  $('btnNew').addEventListener('click', function () {
    if (confirm('Mulai sesi baru? Pastikan hasil sesi ini sudah diunduh.')) {
      try { localStorage.removeItem(STORE); } catch (e) {}
      location.reload();
    }
  });

  // pulihkan sesi bila halaman termuat ulang di tengah jalan
  var old = load();
  if (old && !old.selesai) {
    if (confirm('Ada sesi yang belum selesai (' + old.meta.nama + '). Lanjutkan?')) {
      S = old;
      var i = 0;
      var isDone = function (t) { var r = S.tasks[t.code]; return r && (r.nilaiPada || r.status === 'dilewati'); };
      while (i < TASKS.length && isDone(TASKS[i])) i++;
      if (i >= TASKS.length) showSummary(); else enterTask(i);
    } else { try { localStorage.removeItem(STORE); } catch (e) {} }
  }
})();
