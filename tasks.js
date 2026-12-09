// Skenario dan tugas, disalin dari tab "Lembar Jawaban Iterasi 2" (Google Doc).
// start  : ID layar Figma tempat tugas dimulai (tiap tugas dimulai dari data awal yang bersih).
// reach  : layar tujuan (opsional). Bila peserta melewatinya, dicatat "layar tujuan tercapai".
// done   : fungsi (opsional) yang mengembalikan true bila tujuan tugas tercapai; tugas lalu berhenti otomatis.
//          Tugas bertanda answer tidak punya done karena jawabannya diucapkan, jadi pakai tombol selesai.
// answer : true bila tugas meminta peserta menjawab (diucapkan ke penguji atau ditulis di catatan).
window.SCENARIO =
  'Bayangkan hari ini Senin, 30 November. Minggu ini kamu punya tiga ujian dalam dua hari: ' +
  'Basis Data Kamis, 3 Des pukul 08.00–10.00; Sistem Interaksi Kamis, 3 Des pukul 13.00–15.00; ' +
  'dan Kecerdasan Artifisial & Sains Data Dasar (KASDAT) Jumat, 4 Des pukul 09.00–11.00. ' +
  'Jadwalnya sudah ada di aplikasi, jadi tidak perlu dihafal. Kamu belum mulai belajar. ' +
  'Gunakan aplikasi ini untuk menyusun rencana belajarmu.';

window.TASKS = [
  { code: 'T1', title: 'Lihat layar Welcome', answer: true,
    text: 'Lihat layar ini sebentar. Menurutmu aplikasi ini untuk apa?',
    start: '371:4343' },

  { code: 'T2', title: 'Ubah, tambah, dan hapus ujian',
    text: 'Layar ini sudah berisi jadwal ujianmu. Coba ubah salah satu ujianmu, lalu simpan. Setelah itu, tambahkan satu ujian baru. Terakhir, anggap ujian baru itu dibatalkan, lalu hapus dari daftar.',
    start: '371:4423',
    done: function (c) { var h = c.hist('st/ujian'), e = -1, a = -1, i; for (i = 0; i < h.length; i++) { if (e < 0 && /^edit/.test(h[i])) e = i; else if (e >= 0 && a < 0 && h[i] === 'tambahJK') a = i; } return e >= 0 && a > e && h.length > a + 1; } },

  { code: 'T2b', title: 'Hapus ujian dan tambah topik', optional: true,
    text: 'Ujian Sistem Interaksi dibatalkan. Hapus ujian itu dari daftar. Setelah itu, di langkah materi, tambahkan satu topik baru untuk Basis Data.',
    start: '371:4423',
    done: function (c) { return c.hist('st/ujian').indexOf('hapusSI') >= 0 && c.hist('st/topikBD').some(function (v) { return v > 0; }); } },

  { code: 'T3', title: 'Pilih bab dan isi tingkat pemahaman',
    text: 'Lanjut ke langkah berikutnya. Pertama, pilih bab Basis Data yang keluar di ujian, lalu tambahkan satu topik baru untuk Basis Data. Kedua, isi seberapa paham kamu di tiap bab. Untuk satu bab, anggap kamu belum yakin seberapa paham.',
    start: '371:4517',
    done: function (c) { return c.saw('371:4582') && c.hist('st/topikBD').some(function (v) { return v > 0; }); } },

  { code: 'T4', title: 'Isi waktu luang dan susun rencana',
    text: 'Sekarang isi waktu luangmu. Tambahkan satu waktu luang baru, lalu ubah satu waktu luang yang sudah ada. Kalau sudah, lanjutkan sampai rencananya tersusun.',
    start: '371:4582', reach: ['371:4655', '371:5288'],
    done: function (c) { var h = c.hist('st/waktu'); return c.saw('371:5288') && h.indexOf('tambah') >= 0 && h.indexOf('editSel') >= 0; } },

  { code: 'T4b', title: 'Waktu luang tampilan Minggu', optional: true,
    text: 'Coba lihat waktu luangmu untuk satu minggu sekaligus. Dari tampilan itu, ubah jam luang Selasa malam supaya selesai pukul 21.00, bukan 21.45.',
    start: '371:4582',
    done: function (c) { var h = c.hist('st/waktu'); return c.hist('ui/tampilMinggu').indexOf(true) >= 0 && h.indexOf('editSel') >= 0; } },

  { code: 'T5', title: 'Mata kuliah pertama dan alasannya', answer: true,
    text: 'Rencananya sudah jadi. Mata kuliah mana yang harus kamu pelajari pertama, dan kenapa?',
    start: '371:5288', reach: ['371:5333', '371:5591', '371:5642'] },

  { code: 'T6', title: 'Cari versi rencana lain',
    text: 'Misalnya kamu merasa waktu untuk Basis Data terlalu banyak dan ingin pembagian yang lebih rata. Cari apakah ada pilihan rencana lain. Bandingkan, lalu pilih satu yang mau kamu pakai.',
    start: '371:5288', reach: ['416:8574'],
    done: function (c) { var h = c.hist('rencana/versi'); return c.saw('416:8574') && (h.indexOf('Seimbang') >= 0 || h.indexOf('Sesi pendek') >= 0); } },

  { code: 'T7', title: 'Buka jadwal', answer: true,
    text: 'Buka jadwalnya. Kapan sesi belajar pertamamu? Menurutmu, jadwal belajarnya muat di waktu luangmu atau tidak?',
    start: '371:5288', reach: ['371:5730', '371:5839'] },

  { code: 'T8', title: 'Isi sesi pertama', optional: true, answer: true,
    text: 'Cari tahu apa yang akan kamu pelajari di sesi pertama.',
    start: '371:5839', reach: ['423:9063'] },

  { code: 'T9', title: 'Atur durasi sesi dan istirahat',
    text: 'Kamu biasa belajar 45 menit lalu istirahat 5 menit. Ubah jadwalmu supaya setiap sesi 45 menit dengan istirahat 5 menit.',
    start: '371:5839', reach: ['425:9592'],
    done: function (c) { return c.vars['sesi/combo'] === '45/5' && c.ovs.length === 0; } },

  { code: 'T10', title: 'Ubah waktu luang Rabu dan hitung ulang',
    text: 'Ternyata hari Rabu kamu hanya luang sampai pukul 18.00, bukan 21.00. Ubah rencanamu supaya sesuai, lalu lihat apa saja yang berubah.',
    start: '371:5288', reach: ['371:6209'],
    done: function (c) { return c.saw('371:6209') || c.saw('438:9367') || c.saw('371:5445') || c.saw('438:9126'); } },

  { code: 'T11', title: 'Arti peringatan waktu kurang', answer: true,
    text: 'Rencana barumu menunjukkan peringatan. Apa artinya menurutmu, dan apa yang akan kamu lakukan?',
    start: '371:5445' }
];
