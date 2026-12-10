// Skenario dan tugas, disalin dari tab "Lembar Jawaban Iterasi 3" (Google Doc).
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
    start: '705:9809' },

  { code: 'T2', title: 'Ubah, tambah, dan hapus ujian',
    text: 'Layar ini sudah berisi jadwal ujianmu. Coba ubah salah satu ujianmu, lalu simpan. Setelah itu, tambahkan satu ujian baru. Terakhir, anggap ujian baru itu dibatalkan, lalu hapus dari daftar.',
    start: '705:9863',
    done: function (c) { var h = c.hist('st/ujian'), e = -1, a = -1, i; for (i = 0; i < h.length; i++) { if (e < 0 && /^edit/.test(h[i])) e = i; else if (e >= 0 && a < 0 && h[i] === 'tambahJK') a = i; } return e >= 0 && a > e && h.length > a + 1; } },

  { code: 'T3', title: 'Pilih bab dan isi tingkat pemahaman',
    text: 'Lanjut ke langkah berikutnya. Pertama, pilih bab Basis Data yang keluar di ujian, lalu tambahkan satu topik baru untuk Basis Data. Kedua, isi seberapa paham kamu di tiap bab. Untuk satu bab, anggap kamu belum yakin seberapa paham.',
    start: '705:9969',
    done: function (c) { return c.saw('705:10034') && c.hist('st/topikBD').some(function (v) { return v > 0; }); } },

  { code: 'T4', title: 'Isi waktu luang dan susun rencana',
    text: 'Sekarang isi waktu luangmu. Tambahkan satu waktu luang baru, lalu ubah satu waktu luang yang sudah ada.',
    start: '705:10034',
    done: function (c) { var h = c.hist('st/waktu'); return h.indexOf('tambah') >= 0 && h.indexOf('editSel') >= 0; } },

  { code: 'T4b', title: 'Waktu luang tampilan Minggu', optional: true,
    text: 'Coba lihat waktu luangmu untuk satu minggu sekaligus. Dari tampilan itu, ubah jam luang Selasa malam supaya selesai pukul 21.00, bukan 21.45.',
    start: '705:10034',
    done: function (c) { var h = c.hist('st/waktu'); return c.hist('ui/tampilMinggu').indexOf(true) >= 0 && h.indexOf('editSel') >= 0; } },

  { code: 'T4c', title: 'Salin interval ke hari lain',
    text: 'Waktu luang Selasa pukul 16.30–17.30 juga berlaku di hari Senin dan Kamis. Salin interval itu ke dua hari tersebut tanpa mengetik ulang.',
    start: '705:10034',
    done: function (c) { return c.hist('st/waktu').indexOf('salin') >= 0 && c.saw('705:18427'); } },

  { code: 'T5', title: 'Mata kuliah pertama dan alasannya', answer: true,
    text: 'Rencananya sudah jadi. Mata kuliah mana yang harus kamu pelajari pertama, dan kenapa? Tekan mata kuliah itu untuk melihat alasannya.',
    start: '705:11230', reach: ['705:11273', '705:11461', '705:11520'] },

  { code: 'T6', title: 'Cari versi rencana lain',
    text: 'Misalnya kamu merasa waktu untuk Basis Data terlalu banyak dan ingin pembagian yang lebih rata. Cari apakah ada pilihan rencana lain. Bandingkan, lalu pilih satu yang mau kamu pakai.',
    start: '705:11230', reach: ['705:11579'],
    done: function (c) { var h = c.hist('rencana/versi'); return c.saw('705:11579') && (h.indexOf('Seimbang') >= 0 || h.indexOf('Sesi pendek') >= 0); } },

  { code: 'T7', title: 'Buka jadwal', answer: true,
    text: 'Buka jadwalnya. Kapan sesi belajar pertamamu? Menurutmu, jadwal belajarnya muat di waktu luangmu atau tidak?',
    start: '705:11230', reach: ['705:11769', '705:11907'],
    done: function (c) { return c.saw('705:11769') || c.saw('705:11907'); } },

  { code: 'T8', title: 'Isi sesi pertama', optional: true, answer: true,
    text: 'Cari tahu apa yang akan kamu pelajari di sesi pertama.',
    start: '705:11907', reach: ['705:16359'] },

  { code: 'T9', title: 'Atur durasi sesi dan istirahat',
    text: 'Kamu biasa belajar 45 menit lalu istirahat 5 menit. Ubah jadwalmu supaya setiap sesi 45 menit dengan istirahat 5 menit.',
    start: '705:11907', reach: ['705:17172'],
    done: function (c) { return c.vars['sesi/combo'] === '45/5' && c.saw('705:17198') && c.ovs.length === 0; } },

  { code: 'T9b', title: 'Tambah jadwal ke Google Calendar', optional: true,
    text: 'Kamu ingin jadwal belajar ini muncul di kalendermu. Tambahkan jadwalnya ke Google Calendar.',
    start: '705:11769',
    done: function (c) { return c.saw('706:9168'); } },

  { code: 'T10', title: 'Ubah waktu luang Rabu dan hitung ulang', answer: true,
    text: 'Ternyata hari Rabu kamu hanya luang sampai pukul 18.00, bukan 21.00. Ubah rencanamu supaya sesuai, lalu lihat apa saja yang berubah.',
    start: '705:11230', reach: ['705:12762', '705:11393', '705:11664'] },   // dijawab lisan (apa yang berubah), jadi berhenti lewat tombol

  { code: 'T11', title: 'Tambah waktu luang saat waktu kurang',
    text: 'Bayangkan rencana barumu ternyata waktunya tidak cukup untuk semua topik, jadi kamu perlu menambah waktu luang. Tunjukkan caranya dari layar ini.',
    start: '705:11393',
    done: function (c) { return c.cur !== '705:11393'; } }
];
