
// ── AUTH GUARD ────────────────────────────────────────────────────────────────
let currentUser = null;
(function () {
  const session = localStorage.getItem('pulihku_session');
  if (!session) {
    window.location.href = 'login.html';
    return;
  }
  try {
    currentUser = JSON.parse(session);
    if (currentUser.role !== 'user') {
      window.location.href = 'login.html';
      return;
    }
  } catch (e) {
    localStorage.removeItem('pulihku_session');
    window.location.href = 'login.html';
  }
})();

// Bind username to sidebar on load
window.addEventListener('DOMContentLoaded', () => {
  if (currentUser) {
    const initialEl = document.getElementById('user-initial');
    const nameEl = document.getElementById('user-display-name');
    if (initialEl) initialEl.textContent = currentUser.username.substring(0, 2).toUpperCase();
    if (nameEl) nameEl.textContent = currentUser.username;
  }
});

function handleLogout() {
  localStorage.removeItem('pulihku_session');
  window.location.href = 'login.html';
}

// ── KONFIGURASI API ──────────────────────────────────────────────────────────
const API_BASE = 'http://localhost:3000/api';

// ── STATE VARIABEL ────────────────────────────────────────────────────────────
// Menyimpan filter mood yang sedang dipilih user.
// Nilainya bisa: 'Semua', 'Senang', 'Tenang', 'Cemas', 'Sedih', atau 'Lelah'.
// Variabel ini dipakai oleh renderMoodTable() dan renderMoodChart2().
let currentMoodFilter = 'Semua';
let moodSearchQuery = '';
let currentJurnalFilter = 'Semua';
let jurnalSearchQuery = '';
let moodChartWeekOffset = 0; // 0 = minggu ini, 1 = minggu lalu
let currentMoodTimeFilter = 'Aktif'; // 'Aktif' = 14 hari terakhir, 'Arsip' = > 14 hari

let moodEntries = [];
let journals = [];

const modules = [
  {
    emoji: '🌱', bg: '#E0F5EE', cat: 'Anxiety', catColor: '#0D9E75', title: 'Mengenal Anxiety', meta: '8 menit · Pemula', progress: 100, done: true,
    ringkasan: 'Anxiety adalah rasa cemas yang muncul saat otak membaca situasi sebagai ancaman. Modul ini membantu kamu membedakan cemas normal dan cemas yang perlu dikelola.',
    poin: [
      'Kenali tanda fisik: jantung berdebar, napas pendek, tangan dingin, atau sulit fokus.',
      'Pisahkan fakta dan pikiran: tulis apa yang benar-benar terjadi, bukan hanya kekhawatiran.',
      'Gunakan teknik grounding 5-4-3-2-1 saat pikiran terasa penuh.',
      'Cari bantuan teman, keluarga, atau profesional jika cemas mengganggu aktivitas harian.'
    ],
    latihan: 'Tulis 1 hal yang membuatmu cemas hari ini, lalu tulis 1 fakta yang mendukung dan 1 fakta yang menenangkan.',
    videoTitle: 'Video materi: Apa itu Anxiety?',
    videoUrl: 'https://www.youtube.com/embed/WWloIAQpMcQ'
  },
  {
    emoji: '🧠', bg: '#EDE9FF', cat: 'Teknik', catColor: '#6B5CE7', title: 'Teknik Napas 4-7-8', meta: '5 menit · Pemula', progress: 60, done: false,
    ringkasan: 'Teknik 4-7-8 membantu tubuh masuk ke mode lebih tenang dengan pola tarik napas, tahan, dan buang napas secara teratur.',
    poin: [
      'Tarik napas lewat hidung selama 4 detik.',
      'Tahan napas selama 7 detik.',
      'Buang napas perlahan selama 8 detik.',
      'Ulangi 3–4 putaran, jangan dipaksakan jika terasa pusing.'
    ],
    latihan: 'Coba 3 putaran napas 4-7-8, lalu catat perubahan yang kamu rasakan.',
    videoTitle: 'Video materi: Latihan pernapasan singkat',
    videoUrl: 'https://www.youtube.com/embed/tybOi4hjZFQ'
  },
  {
    emoji: '🌙', bg: '#E8F0FD', cat: 'Tidur', catColor: '#3B7DD8', title: 'Tidur Berkualitas', meta: '10 menit · Menengah', progress: 0, done: false,
    ringkasan: 'Tidur berkualitas membantu emosi lebih stabil, fokus lebih baik, dan tubuh punya waktu untuk pulih.',
    poin: [
      'Buat jam tidur dan bangun yang konsisten.',
      'Kurangi layar 30–60 menit sebelum tidur.',
      'Hindari kafein terlalu malam.',
      'Buat rutinitas tenang seperti membaca ringan atau journaling.'
    ],
    latihan: 'Tuliskan rutinitas 15 menit sebelum tidur yang paling realistis untuk kamu lakukan.',
    videoTitle: 'Video materi: Sleep hygiene',
    videoUrl: 'https://www.youtube.com/embed/A5dE25ANU0k'
  },
  {
    emoji: '☀️', bg: '#FEF0E3', cat: 'Self-care', catColor: '#E8893A', title: 'Pola Pikir Positif', meta: '7 menit · Menengah', progress: 0, done: false,
    ringkasan: 'Pola pikir positif bukan berarti mengabaikan masalah, tetapi melatih diri melihat pilihan, harapan, dan langkah kecil yang bisa dilakukan.',
    poin: [
      'Ganti kalimat “aku gagal” menjadi “aku sedang belajar”.',
      'Catat 3 hal kecil yang berjalan baik hari ini.',
      'Berikan jeda sebelum menyimpulkan sesuatu secara negatif.',
      'Fokus pada tindakan kecil yang bisa dikendalikan.'
    ],
    latihan: 'Tulis satu pikiran negatif, lalu ubah menjadi kalimat yang lebih realistis dan suportif.',
    videoTitle: 'Video materi: Reframing pikiran',
    videoUrl: 'https://www.youtube.com/embed/ZToicYcHIOU'
  },
  {
    emoji: '💪', bg: '#E0F5EE', cat: 'Stres', catColor: '#0D9E75', title: 'Mengelola Stres Kerja', meta: '12 menit · Menengah', progress: 0, done: false,
    ringkasan: 'Stres muncul saat tuntutan terasa lebih besar daripada energi atau sumber daya yang kita miliki.',
    poin: [
      'Bagi tugas besar menjadi langkah kecil.',
      'Gunakan prioritas: penting-mendesak, penting-tidak mendesak, dan bisa ditunda.',
      'Ambil jeda 5 menit untuk peregangan atau minum air.',
      'Komunikasikan batas kemampuan saat beban terlalu berat.'
    ],
    latihan: 'Pilih satu tugas yang membuat stres, lalu pecah menjadi 3 langkah kecil.',
    videoTitle: 'Video materi: Stress management',
    videoUrl: 'https://www.youtube.com/embed/hnpQrMqDoqE'
  },
  {
    emoji: '🤝', bg: '#EDE9FF', cat: 'Relasi', catColor: '#6B5CE7', title: 'Komunikasi Asertif', meta: '9 menit · Lanjutan', progress: 0, done: false,
    ringkasan: 'Komunikasi asertif membantu kamu menyampaikan perasaan dan kebutuhan tanpa menyerang orang lain.',
    poin: [
      'Gunakan kalimat “Aku merasa…” bukan “Kamu selalu…”.',
      'Sampaikan kebutuhan dengan jelas dan singkat.',
      'Dengarkan respon lawan bicara tanpa langsung memotong.',
      'Tetapkan batas dengan sopan tetapi tegas.'
    ],
    latihan: 'Buat satu contoh kalimat asertif untuk situasi yang sedang kamu hadapi.',
    videoTitle: 'Video materi: Komunikasi asertif',
    videoUrl: 'https://www.youtube.com/embed/l_NYrWqUR40'
  },
];

// ── HELPER: CEK APAKAH ENTRY MASIH BISA DIEDIT/DIHAPUS (< 1 jam) ────────────
// ── HELPER: CEK APAKAH DATA MASIH BISA DIEDIT/DIHAPUS ─────────────
// Data hanya bisa diedit/dihapus jika:
// 1. createdAt valid
// 2. createdAt tidak berada di masa depan
// 3. umur data kurang dari 1 jam
function isEditable(createdAt) {
  if (!createdAt) return false;

  const created = new Date(createdAt);
  const now = new Date();

  const diff = now - created;

  // Kalau tanggal data ada di masa depan, jangan izinkan edit/hapus
  if (diff < 0) return false;

  // Data hanya bisa diedit/hapus dalam 1 jam pertama
  return diff < (60 * 60 * 1000);
}

// ── HELPER: TOAST NOTIFIKASI ──────────────────────────────────────────────────
function showToast(msg, type = 'success') {
  const existing = document.getElementById('toastNotif');
  if (existing) existing.remove();
  const colors = { success: 'var(--teal)', error: 'var(--red)', info: 'var(--purple)' };
  const toast = document.createElement('div');
  toast.id = 'toastNotif';
  toast.style.cssText = `
      position:fixed; bottom:28px; right:28px; z-index:9999;
      background:${colors[type] || colors.success}; color:#fff;
      padding:12px 20px; border-radius:10px; font-size:14px;
      font-family:'DM Sans',sans-serif; font-weight:500;
      box-shadow:0 4px 20px rgba(0,0,0,0.18);
      animation: toastIn 0.3s ease;
    `;
  toast.textContent = msg;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 3000);
}

const toastStyle = document.createElement('style');
toastStyle.textContent = `@keyframes toastIn { from{opacity:0;transform:translateY(16px)} to{opacity:1;transform:translateY(0)} }`;
document.head.appendChild(toastStyle);


// ── HELPER: FORMAT JAM INPUT ─────────────────────────────────────────────────
function getCurrentTimeString() {
  return new Date().toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
}

function getEntryTime(entry) {
  if (entry && entry.jam) return entry.jam;
  if (entry && entry.createdAt) {
    return new Date(entry.createdAt).toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });
  }
  return '-';
}

// ── CHART WEEK FILTER ─────────────────────────────────────────────────────────
function setChartWeek(offset) {
  moodChartWeekOffset = offset;
  const btnNow = document.getElementById('chartFilterNow');
  const btnLast = document.getElementById('chartFilterLast');
  if (btnNow) btnNow.classList.toggle('active', offset === 0);
  if (btnLast) btnLast.classList.toggle('active', offset === 1);
  renderMoodChart();
}

// ── RENDER: GRAFIK JURNAL + KORELASI MOOD 7 HARI ─────────────────────────────

function renderMoodChart() {
  const chart = document.getElementById('moodChart');
  const labelsEl = document.getElementById('moodChartDayLabels');
  const statsEl = document.getElementById('journalCorrelationStats');
  if (!chart) return;

  const now = new Date();
  const dayOfWeek = now.getDay();
  const diffToMon = (dayOfWeek + 6) % 7;
  const startOfWeek = new Date(now);
  startOfWeek.setDate(now.getDate() - diffToMon - (moodChartWeekOffset * 7));
  startOfWeek.setHours(0, 0, 0, 0);

  const days = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

  const dayData = Array.from({ length: 7 }, (_, i) => {
    const dayDate = new Date(startOfWeek);
    dayDate.setDate(startOfWeek.getDate() + i);
    const dayEnd = new Date(dayDate);
    dayEnd.setDate(dayDate.getDate() + 1);

    const dayMoods = moodEntries.filter(e => {
      const ed = new Date(e.createdAt || e.tanggal || new Date());
      return ed >= dayDate && ed < dayEnd;
    });

    const dayJournals = journals.filter(j => {
      const jd = new Date(j.createdAt || new Date());
      return jd >= dayDate && jd < dayEnd;
    });

    const avgMood = dayMoods.length
      ? Number((dayMoods.reduce((sum, e) => sum + Number(e.skor || 0), 0) / dayMoods.length).toFixed(1))
      : 0;

    return {
      dayDate,
      label: days[i],
      avgMood,
      moodCount: dayMoods.length,
      journalCount: dayJournals.length,
      hasJournal: dayJournals.length > 0
    };
  });

  const withJournal = dayData.filter(d => d.hasJournal && d.avgMood > 0);
  const withoutJournal = dayData.filter(d => !d.hasJournal && d.avgMood > 0);
  const avgWith = withJournal.length
    ? (withJournal.reduce((s, d) => s + d.avgMood, 0) / withJournal.length).toFixed(1)
    : '-';
  const avgWithout = withoutJournal.length
    ? (withoutJournal.reduce((s, d) => s + d.avgMood, 0) / withoutJournal.length).toFixed(1)
    : '-';
  const totalJournal = dayData.reduce((s, d) => s + d.journalCount, 0);

  if (statsEl) {
    statsEl.innerHTML = `
        <div style="background:var(--purple-light); border-radius:12px; padding:12px 14px;">
          <div style="font-size:11px; color:var(--purple); font-weight:700; text-transform:uppercase; letter-spacing:.04em;">Mood saat ada jurnal</div>
          <div style="font-family:'Instrument Serif',serif; font-size:28px; color:var(--purple); line-height:1; margin-top:4px;">${avgWith}</div>
        </div>
        <div style="background:var(--surface2); border-radius:12px; padding:12px 14px;">
          <div style="font-size:11px; color:var(--text3); font-weight:700; text-transform:uppercase; letter-spacing:.04em;">Mood tanpa jurnal</div>
          <div style="font-family:'Instrument Serif',serif; font-size:28px; color:var(--text); line-height:1; margin-top:4px;">${avgWithout}</div>
        </div>
        <div style="background:var(--teal-light); border-radius:12px; padding:12px 14px;">
          <div style="font-size:11px; color:var(--teal); font-weight:700; text-transform:uppercase; letter-spacing:.04em;">Total jurnal minggu ini</div>
          <div style="font-family:'Instrument Serif',serif; font-size:28px; color:var(--teal); line-height:1; margin-top:4px;">${totalJournal}</div>
        </div>
      `;
  }

  const chartHtml = dayData.map(d => {
    const moodHeight = d.avgMood > 0 ? Math.max(12, d.avgMood * 12) : 6;
    const moodLabel = d.avgMood > 0 ? d.avgMood : '-';
    const dotBg = d.hasJournal ? 'var(--teal)' : 'var(--surface2)';
    const dotBorder = d.hasJournal ? 'transparent' : 'var(--border)';
    const isToday = d.dayDate.toDateString() === now.toDateString();

    return `<div style="flex:1; min-width:74px; display:flex; flex-direction:column; align-items:center; justify-content:flex-end; gap:8px;">
        <div style="font-size:11px; color:var(--text2); font-weight:700;">${moodLabel}</div>
        <div style="position:relative; width:34px; height:${moodHeight}px; border-radius:12px 12px 6px 6px; background:linear-gradient(180deg, var(--purple), var(--purple-mid)); opacity:${d.avgMood > 0 ? '1' : '.25'}; box-shadow:${d.avgMood > 0 ? '0 12px 22px rgba(107,92,231,.16)' : 'none'};" title="${d.label}: rata-rata mood ${moodLabel} dari ${d.moodCount} check-in"></div>
        <div style="width:32px; height:32px; border-radius:50%; background:${dotBg}; border:1.5px solid ${dotBorder}; color:${d.hasJournal ? '#fff' : 'var(--text3)'}; display:flex; align-items:center; justify-content:center; font-size:12px; font-weight:700;" title="${d.label}: ${d.journalCount} jurnal">${d.journalCount}</div>
        <div style="height:3px; width:32px; border-radius:99px; background:${isToday ? 'var(--purple)' : 'transparent'};"></div>
      </div>`;
  }).join('');

  chart.innerHTML = chartHtml;
  if (labelsEl) {
    labelsEl.innerHTML = dayData.map(d => `<span style="font-size:12px; color:${d.dayDate.toDateString() === now.toDateString() ? 'var(--purple)' : 'var(--text3)'}; font-weight:${d.dayDate.toDateString() === now.toDateString() ? '700' : '400'};">${d.label}</span>`).join('');
  }
}

// ── RENDER: RINGKASAN GRAFIK MOOD ───────────────────────────────────────────
function renderMoodInsightCards(dayScores) {
  const el = document.getElementById('moodInsightCards');
  if (!el || !dayScores) return;
  const scored = dayScores.filter(d => d.avg > 0);
  const avg = scored.length ? (scored.reduce((s, d) => s + d.avg, 0) / scored.length).toFixed(1) : '0.0';
  const highest = scored.length ? Math.max(...scored.map(d => d.avg)) : '-';
  const lowest = scored.length ? Math.min(...scored.map(d => d.avg)) : '-';
  const checkins = dayScores.reduce((s, d) => s + d.total, 0);

  el.innerHTML = `
      <div style="background:var(--purple-light); border-radius:12px; padding:12px 14px;"><div style="font-size:11px; color:var(--purple); font-weight:700;">Rata-rata</div><div style="font-family:'Instrument Serif',serif; font-size:26px; color:var(--purple);">${avg}</div></div>
      <div style="background:var(--teal-light); border-radius:12px; padding:12px 14px;"><div style="font-size:11px; color:var(--teal); font-weight:700;">Tertinggi</div><div style="font-family:'Instrument Serif',serif; font-size:26px; color:var(--teal);">${highest}</div></div>
      <div style="background:var(--red-light); border-radius:12px; padding:12px 14px;"><div style="font-size:11px; color:var(--red); font-weight:700;">Terendah</div><div style="font-family:'Instrument Serif',serif; font-size:26px; color:var(--red);">${lowest}</div></div>
      <div style="background:var(--surface2); border-radius:12px; padding:12px 14px;"><div style="font-size:11px; color:var(--text3); font-weight:700;">Check-in</div><div style="font-family:'Instrument Serif',serif; font-size:26px; color:var(--text);">${checkins}</div></div>
    `;
}

// ── RENDER: GRAFIK MOOD 14 HARI (halaman Tracker Mood) ───────────────────────
// KODE INI UNTUK MENGGAMBAR GRAFIK TRACKER MOOD.
// Grafik ini akan ikut berubah ketika user memilih filter mood:
// - Semua  = tampilkan semua data mood
// - Senang = tampilkan hanya data mood Senang
// - Tenang = tampilkan hanya data mood Tenang
// - Cemas  = tampilkan hanya data mood Cemas
// - Sedih  = tampilkan hanya data mood Sedih
// - Lelah  = tampilkan hanya data mood Lelah
// Selain filter kategori mood, grafik juga mengikuti:
// - Filter waktu Aktif / Arsip
// - Search catatan / aktivitas / emosi
//
// Cara tampil di web:
//   File   : pulihku/pages/mood.html
//   Elemen : <div id="moodChart2"> (baris 36 mood.html)
//   Dipanggil dari : renderPageContent() saat user buka halaman mood
function renderMoodChart2() {
  const chart = document.getElementById('moodChart2');
  if (!chart) return;

  // Ambil tanggal hari ini dan batas 14 hari terakhir.
  // Data yang masuk range ini dianggap sebagai data Aktif.
  const now = new Date();
  const twoWeeksAgo = new Date();
  twoWeeksAgo.setDate(now.getDate() - 14);
  twoWeeksAgo.setHours(0, 0, 0, 0);

  // ── FILTER DATA UNTUK GRAFIK ───────────────────────────────────────────────
  // moodEntries disaring dulu sesuai tombol filter yang sedang aktif.
  // Jadi saat klik Senang, grafik hanya pakai data Senang.
  let filteredData = moodEntries.filter(entry => {
    // 1. Filter waktu: Aktif = 14 hari terakhir, Arsip = lebih dari 14 hari.
    const entryDate = new Date(entry.createdAt || new Date());
    const isOld = entryDate < twoWeeksAgo;
    if (currentMoodTimeFilter === 'Aktif' && isOld) return false;
    if (currentMoodTimeFilter === 'Arsip' && !isOld) return false;

    // 2. Filter kategori mood: Semua / Senang / Tenang / Cemas / Sedih / Lelah.
    const matchesMood = currentMoodFilter === 'Semua' || entry.mood === currentMoodFilter;
    if (!matchesMood) return false;

    // 3. Filter search: grafik ikut berubah kalau user mencari catatan tertentu.
    const matchesSearch = moodSearchQuery === '' ||
      (entry.catatan  && entry.catatan.toLowerCase().includes(moodSearchQuery)) ||
      (entry.aktivitas && entry.aktivitas.toLowerCase().includes(moodSearchQuery)) ||
      (entry.emosi    && entry.emosi.toLowerCase().includes(moodSearchQuery));

    return matchesSearch;
  });

  // Tentukan 14 titik tanggal untuk sumbu X grafik.
  // Kalau mode Aktif, tanggalnya 14 hari terakhir.
  // Kalau mode Arsip, tetap dibuat 14 slot berdasarkan data arsip paling lama/terbaru.
  let start = new Date();
  if (currentMoodTimeFilter === 'Arsip' && filteredData.length > 0) {
    const sortedArchive = [...filteredData].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    start = new Date(sortedArchive[0].createdAt || new Date());
  } else {
    start.setDate(now.getDate() - 13);
  }
  start.setHours(0, 0, 0, 0);

  const days = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return d;
  });

  // Hitung rata-rata skor mood per hari dari data yang SUDAH DIFILTER.
  // Contoh: jika filter = Senang, maka rata-rata dihitung hanya dari mood Senang.
  const dayScores = days.map(day => {
    const dayEntries = filteredData.filter(entry => {
      const entryDate = new Date(entry.createdAt || entry.tanggal || new Date());
      return entryDate.toDateString() === day.toDateString();
    });

    const avg = dayEntries.length
      ? dayEntries.reduce((sum, entry) => sum + Number(entry.skor || 0), 0) / dayEntries.length
      : 0;

    return {
      day,
      avg: Number(avg.toFixed(1)),
      total: dayEntries.length
    };
  });

  // Ukuran area SVG grafik.
  const width = 980;
  const height = 210;
  const padX = 34;
  const padY = 28;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;
  const step = plotW / 13;

  // Ubah data skor menjadi koordinat x-y untuk line chart.
  const points = dayScores.map((data, index) => {
    const x = padX + index * step;
    const y = data.avg > 0 ? padY + (10 - data.avg) / 10 * plotH : padY + plotH;
    return { ...data, x, y };
  });

  // Garis penghubung antar titik mood.
  const polyline = points
    .filter(point => point.avg > 0)
    .map(point => `${point.x},${point.y}`)
    .join(' ');

  // Garis bantu horizontal di grafik untuk skor 2,4,6,8,10.
  const grid = [2, 4, 6, 8, 10].map(value => {
    const y = padY + (10 - value) / 10 * plotH;
    return `<line x1="${padX}" y1="${y}" x2="${width - padX}" y2="${y}" stroke="rgba(0,0,0,0.08)" stroke-dasharray="4 4"/>
              <text x="6" y="${y + 4}" font-size="11" fill="var(--text3)">${value}</text>`;
  }).join('');

  // Bar transparan di belakang line chart.
  // Warna bar menandakan level mood: hijau = baik, ungu = sedang, merah = rendah.
  const bars = points.map(point => {
    const barH = point.avg > 0 ? Math.max(8, (point.avg / 10) * plotH) : 4;
    const barY = padY + plotH - barH;

    let fill = 'var(--surface2)';
    if (point.avg >= 7) fill = 'var(--teal)';
    else if (point.avg >= 5) fill = 'var(--purple)';
    else if (point.avg > 0) fill = 'var(--red)';

    return `<rect x="${point.x - 12}" y="${barY}" width="24" height="${barH}" rx="6" fill="${fill}" opacity="${point.avg > 0 ? 0.22 : 0.35}">
        <title>${point.day.toLocaleDateString('id-ID')} — Rata-rata ${point.avg || 'belum ada'} (${point.total} check-in)</title>
      </rect>`;
  }).join('');

  // Titik lingkaran pada line chart dan label skor di atasnya.
  const circles = points.filter(point => point.avg > 0).map(point => `
      <circle cx="${point.x}" cy="${point.y}" r="5.5" fill="white" stroke="var(--purple)" stroke-width="3">
        <title>${point.day.toLocaleDateString('id-ID')} — Rata-rata mood ${point.avg}</title>
      </circle>
      <text x="${point.x}" y="${point.y - 10}" text-anchor="middle" font-size="10" font-weight="700" fill="var(--text2)">${point.avg}</text>
    `).join('');

  // Label tanggal di bawah grafik.
  const labels = points.map(point => `
      <text x="${point.x}" y="${height - 6}" text-anchor="middle" font-size="10" fill="${point.day.toDateString() === now.toDateString() ? 'var(--purple)' : 'var(--text3)'}" font-weight="${point.day.toDateString() === now.toDateString() ? '700' : '400'}">${point.day.getDate()}</text>
    `).join('');

  // Update kartu ringkasan di atas grafik agar ikut mengikuti filter.
  renderMoodInsightCards(dayScores);

  // Kalau setelah difilter datanya kosong, tampilkan pesan kosong.
  const totalData = dayScores.filter(data => data.total > 0).length;
  if (totalData === 0) {
    chart.innerHTML = `
        <div style="height:210px; display:flex; align-items:center; justify-content:center; color:var(--text3); font-size:13px; text-align:center;">
          Belum ada data mood untuk filter <strong style="color:var(--purple); margin-left:4px;">${currentMoodFilter}</strong>.
        </div>`;
    return;
  }

  // Render SVG chart ke dalam elemen moodChart2.
  chart.innerHTML = `
      <div style="width:100%; overflow-x:auto;">
        <svg viewBox="0 0 ${width} ${height}" style="width:100%; min-width:720px; height:210px;">
          ${grid}
          ${bars}
          <polyline points="${polyline}" fill="none" stroke="var(--purple)" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
          ${circles}
          ${labels}
        </svg>
      </div>
      <div style="display:flex; gap:12px; flex-wrap:wrap; margin-top:8px; font-size:12px; color:var(--text3);">
        <span><span class="legend-dot" style="background:var(--teal);"></span> Baik (≥7)</span>
        <span><span class="legend-dot" style="background:var(--purple);"></span> Sedang (5–6.9)</span>
        <span><span class="legend-dot" style="background:var(--red);"></span> Rendah (&lt;5)</span>
      </div>
    `;
}



// ── RENDER: TABEL MOOD (dengan kunci 1 jam) ───────────────────────────────────
// MENAMPILKAN DATA MOOD KE TABEL
// Data yang sudah diambil dari MongoDB ditampilkan ke halaman Tracker Mood
function renderMoodTable() {
  const body = document.getElementById('moodTableBody');
  if (!body) return;

  const now = new Date();
  const twoWeeksAgo = new Date();
  twoWeeksAgo.setDate(now.getDate() - 14);
  twoWeeksAgo.setHours(0, 0, 0, 0);

  const filtered = moodEntries.filter(e => {
    // 1. Time Filter
    const entryDate = new Date(e.createdAt || new Date());
    const isOld = entryDate < twoWeeksAgo;
    if (currentMoodTimeFilter === 'Aktif' && isOld) return false;
    if (currentMoodTimeFilter === 'Arsip' && !isOld) return false;

    // 2. Mood Type Filter
    const matchesCat = currentMoodFilter === 'Semua' || e.mood === currentMoodFilter;

    // 3. Search Filter
    const matchesSearch = moodSearchQuery === '' ||
      (e.catatan && e.catatan.toLowerCase().includes(moodSearchQuery)) ||
      (e.aktivitas && e.aktivitas.toLowerCase().includes(moodSearchQuery)) ||
      (e.emosi && e.emosi.toLowerCase().includes(moodSearchQuery));

    return matchesCat && matchesSearch;
  });

  body.innerHTML = filtered.map(e => {
    const colors = { Senang: 'teal', Tenang: 'purple', Cemas: 'red', Sedih: 'blue', Lelah: 'amber' };
    const c = colors[e.mood] || 'gray';

    const bgMap = { teal: 'var(--teal-light)', purple: 'var(--purple-light)', red: 'var(--red-light)', blue: 'var(--blue-light)', amber: 'var(--amber-light)', gray: 'var(--surface2)' };
    const txMap = { teal: 'var(--teal)', purple: 'var(--purple)', red: 'var(--red)', blue: 'var(--blue)', amber: 'var(--amber)', gray: 'var(--text2)' };

    const canEdit = isEditable(e.createdAt);
    const lockedStyle = 'opacity:0.4; cursor:not-allowed;';
    const lockedTitle = 'Tidak dapat diubah setelah 1 jam';

    const editBtn = canEdit
      ? `<button class="btn btn-ghost" style="padding:4px 10px; font-size:12px;" onclick="editMood('${e._id}')">Edit</button>`
      : `<button class="btn btn-ghost" style="padding:4px 10px; font-size:12px; ${lockedStyle}" disabled title="${lockedTitle}">🔒 Edit</button>`;

    const delBtn = canEdit
      ? `<button class="btn" style="padding:4px 10px; font-size:12px; background:var(--red-light); color:var(--red); border:none;" onclick="deleteMood('${e._id}')">Hapus</button>`
      : `<button class="btn" style="padding:4px 10px; font-size:12px; background:var(--surface2); color:var(--text3); border:none; ${lockedStyle}" disabled title="${lockedTitle}">🔒 Hapus</button>`;

    return `<tr>
        <td>${e.tanggal}</td>
        <td>${getEntryTime(e)}</td>
        <td><span class="tag" style="background:${bgMap[c]};color:${txMap[c]};">${e.mood}</span></td>
        <td><strong>${e.skor}</strong>/10</td>
        <td style="color:var(--text2); font-size:13px;">${e.emosi}</td>
        <td>${e.tidur} jam</td>
        <td>${e.aktivitas}</td>
        <td style="color:var(--text2); font-size:13px;">${e.catatan}</td>
        <td style="display:flex; gap:6px;">${editBtn}${delBtn}</td>
      </tr>`;
  }).join('');
}

// ── RENDER: JURNAL HARIAN (display only, dengan kunci 1 jam) ─────────────────
function renderJurnal() {
  const list = document.getElementById('jurnalList');
  if (!list) return;

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  // Hitung awal minggu ini (Senin)
  const dayOfWeek = now.getDay();
  const diffToMon = (dayOfWeek + 6) % 7;
  const startOfThisWeek = new Date(startOfToday);
  startOfThisWeek.setDate(startOfToday.getDate() - diffToMon);
  startOfThisWeek.setHours(0, 0, 0, 0);

  // Hitung awal minggu lalu
  const startOfLastWeek = new Date(startOfThisWeek);
  startOfLastWeek.setDate(startOfThisWeek.getDate() - 7);

  // Batas 2 minggu (14 hari lalu)
  const twoWeeksAgo = new Date();
  twoWeeksAgo.setDate(now.getDate() - 14);
  twoWeeksAgo.setHours(0, 0, 0, 0);

  const filtered = journals.filter(j => {
    let matchesTime = true;
    const date = new Date(j.createdAt || new Date());

    if (currentJurnalFilter === 'Minggu Ini') {
      matchesTime = date >= startOfThisWeek;
    } else if (currentJurnalFilter === 'Minggu Lalu') {
      matchesTime = date >= startOfLastWeek && date < startOfThisWeek;
    } else if (currentJurnalFilter === 'Arsip') {
      matchesTime = date < twoWeeksAgo;
    } else {
      // 'Semua' filter: show all current entries (this week & last week = last 14 days)
      matchesTime = date >= twoWeeksAgo;
    }

    const matchesSearch = jurnalSearchQuery === '' ||
      (j.judul && j.judul.toLowerCase().includes(jurnalSearchQuery)) ||
      (j.preview && j.preview.toLowerCase().includes(jurnalSearchQuery)) ||
      (j.mood && j.mood.toLowerCase().includes(jurnalSearchQuery));

    return matchesTime && matchesSearch;
  });

  if (filtered.length === 0) {
    list.innerHTML = `<div style="text-align:center; padding:40px 20px; color:var(--text3); font-size:15px;">
        Belum ada entri jurnal.<br>
        <span style="font-size:13px;">Gunakan tombol <strong>✍ Tulis Jurnal</strong> di Dashboard untuk menulis.</span>
      </div>`;
    return;
  }

  const bgMap = { teal: 'var(--teal-light)', purple: 'var(--purple-light)', amber: 'var(--amber-light)', red: 'var(--red-light)' };
  const txMap = { teal: 'var(--teal)', purple: 'var(--purple)', amber: 'var(--amber)', red: 'var(--red)' };

  list.innerHTML = filtered.map(j => {
    const canEdit = isEditable(j.createdAt);
    const lockedStyle = 'opacity:0.4; cursor:not-allowed;';
    const lockedTitle = 'Tidak dapat diubah setelah 1 jam';

    const editBtn = canEdit
      ? `<button class="btn btn-ghost" style="padding:3px 8px; font-size:12px;" onclick="editJurnal('${j._id}')">Edit</button>`
      : `<button class="btn btn-ghost" style="padding:3px 8px; font-size:12px; ${lockedStyle}" disabled title="${lockedTitle}">🔒</button>`;

    const delBtn = canEdit
      ? `<button class="btn" style="padding:3px 8px; font-size:12px; background:var(--red-light); color:var(--red); border:none;" onclick="deleteJurnal('${j._id}')">Hapus</button>`
      : `<button class="btn" style="padding:3px 8px; font-size:12px; background:var(--surface2); color:var(--text3); border:none; ${lockedStyle}" disabled title="${lockedTitle}">🔒</button>`;

    return `<div class="journal-item" style="cursor:default;">
        <div class="journal-date-box"><div class="journal-date-day">${j.hari}</div><div class="journal-date-mon">${j.bln}</div></div>
        <div style="flex:1; min-width:0;">
          <div class="journal-title">${j.judul}</div>
          <div style="font-size:12px; color:var(--text3); margin-bottom:4px;">Ditulis pukul ${getEntryTime(j)}</div>
          <div class="journal-preview">${j.preview}</div>
        </div>
        <div style="display:flex; flex-direction:column; align-items:flex-end; gap:6px; flex-shrink:0;">
          <span class="tag" style="background:${bgMap[j.moodColor]};color:${txMap[j.moodColor]};">${j.mood}</span>
          <div style="display:flex; gap:4px;">${editBtn}${delBtn}</div>
        </div>
      </div>`;
  }).join('');
}

// ── RENDER: JURNAL TERBARU DI DASHBOARD ──────────────────────────────────────
function renderDashboardJournals() {
  const list = document.getElementById('dashJournalList');
  if (!list) return;

  const now = new Date();
  const twoWeeksAgo = new Date();
  twoWeeksAgo.setDate(now.getDate() - 14);
  twoWeeksAgo.setHours(0, 0, 0, 0);

  // Only show active journals (< 2 weeks) on dashboard
  const activeJournals = journals.filter(j => new Date(j.createdAt || new Date()) >= twoWeeksAgo);
  const latestJournals = activeJournals.slice(0, 3);

  if (latestJournals.length === 0) {
    list.innerHTML = `<div style="text-align:center; padding:20px; color:var(--text3); font-size:13px;">Belum ada entri jurnal. Tulis dengan tombol di atas!</div>`;
    return;
  }

  const bgMap = { teal: 'var(--teal-light)', purple: 'var(--purple-light)', amber: 'var(--amber-light)', red: 'var(--red-light)' };
  const txMap = { teal: 'var(--teal)', purple: 'var(--purple)', amber: 'var(--amber)', red: 'var(--red)' };

  list.innerHTML = latestJournals.map(j => `
      <div class="journal-item" onclick="showPage('jurnal')">
        <div class="journal-date-box"><div class="journal-date-day">${j.hari}</div><div class="journal-date-mon">${j.bln}</div></div>
        <div style="flex:1; min-width:0;">
          <div class="journal-title">${j.judul}</div>
          <div style="font-size:12px; color:var(--text3); margin-bottom:4px;">Ditulis pukul ${getEntryTime(j)}</div>
          <div class="journal-preview">${j.preview}</div>
        </div>
        <span class="journal-mood-tag tag" style="background:${bgMap[j.moodColor]};color:${txMap[j.moodColor]};">${j.mood}</span>
      </div>`).join('');
}

// ── RENDER: MODUL EDUKASI ─────────────────────────────────────────────────────
function renderModules() {
  const grid = document.getElementById('moduleGrid');
  if (!grid) return;

  grid.innerHTML = modules.map((m, index) => `
      <div class="module-card" onclick="openModuleModal(${index})" style="cursor:pointer;">
        ${m.done ? `<div class="module-status" style="background:var(--teal-light);color:var(--teal);">✓</div>` : ''}
        <div class="module-thumb" style="background:${m.bg};">${m.emoji}</div>
        <div class="module-cat" style="color:${m.catColor};">${m.cat}</div>
        <div class="module-title">${m.title}</div>
        <div class="module-meta"><span>⏱ ${m.meta}</span><span>• Klik untuk materi</span></div>
        <div class="progress-wrap"><div class="progress-fill" style="width:${m.progress}%; background:${m.catColor};"></div></div>
        <div style="font-size:12px; color:var(--text3); margin-top:5px; margin-bottom: 12px;">${m.progress === 100 ? 'Selesai' : m.progress > 0 ? m.progress + '% selesai' : 'Belum dimulai'}</div>
        <div style="display:flex; gap:8px;">
          <button class="btn btn-primary" style="flex:1; font-size:12px; padding:7px 8px;" onclick="event.stopPropagation(); openModuleModal(${index})">📖 Baca Materi</button>
          <button class="btn btn-ghost" style="flex:1; font-size:12px; font-weight:600; padding:7px 8px; border:1.5px solid ${m.catColor}; color:${m.catColor};" onclick="event.stopPropagation(); startQuiz('${m.cat}', '${m.title}')">🎯 Quiz</button>
        </div>
      </div>
    `).join('');
}

// ── MODUL EDUKASI: MATERI + VIDEO ────────────────────────────────────────────
function openModuleModal(index) {
  const m = modules[index];
  if (!m) return;

  document.getElementById('moduleBadge').textContent = `${m.emoji} ${m.cat}`;
  document.getElementById('moduleBadge').style.background = m.bg;
  document.getElementById('moduleBadge').style.color = m.catColor;
  document.getElementById('moduleTitle').textContent = m.title;
  document.getElementById('moduleMeta').textContent = m.meta;
  document.getElementById('moduleSummary').textContent = m.ringkasan;

  document.getElementById('modulePoints').innerHTML = m.poin.map(item => `
      <li style="margin-bottom:8px; line-height:1.55;">${item}</li>
    `).join('');

  document.getElementById('moduleExercise').textContent = m.latihan;
  document.getElementById('moduleVideoTitle').textContent = m.videoTitle || 'Video materi';
  document.getElementById('moduleVideo').src = m.videoUrl || '';
  document.getElementById('moduleQuizBtn').onclick = () => {
    closeModuleModal();
    startQuiz(m.cat, m.title);
  };

  document.getElementById('moduleModal').classList.add('open');
}

function closeModuleModal() {
  const video = document.getElementById('moduleVideo');
  if (video) video.src = '';
  document.getElementById('moduleModal').classList.remove('open');
}

// ── UPDATE STATISTIK DINAMIS ──────────────────────────────────────────────────
function updateDynamicStats() {
  // Rata-rata mood 7 hari terakhir
  const oneWeekAgo = new Date();
  oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);
  const lastWeekMoods = moodEntries.filter(e => new Date(e.createdAt || new Date()) >= oneWeekAgo);
  const avgMoodWeek = lastWeekMoods.length > 0
    ? (lastWeekMoods.reduce((sum, e) => sum + e.skor, 0) / lastWeekMoods.length).toFixed(1)
    : '0.0';

  const dashAvgMoodEl = document.getElementById('dashAvgMood');
  if (dashAvgMoodEl) dashAvgMoodEl.textContent = avgMoodWeek;

  // Jurnal bulan ini
  const now = new Date();
  const thisMonthJournals = journals.filter(j => {
    const d = new Date(j.createdAt || new Date());
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  });

  const dashJournalsEl = document.getElementById('dashJournals');
  if (dashJournalsEl) dashJournalsEl.textContent = thisMonthJournals.length;
}

// ── NAVIGASI ──────────────────────────────────────────────────────────────────
async function showPage(id) {
  const app = document.getElementById('app');
  if (!app) return;
  try {
    const res = await fetch(`pages/${id}.html`);
    app.innerHTML = await res.text();
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    document.querySelectorAll('.nav-item').forEach(n => {
      if (n.getAttribute('onclick') && n.getAttribute('onclick').includes("'" + id + "'")) n.classList.add('active');
    });
    const page = app.querySelector('.page');
    if (page) page.classList.add('active');
    updateDashboardDate();
    renderPageContent(id);
  } catch (err) {
    console.error('Gagal memuat halaman:', err);
    app.innerHTML = '<div class="card">Halaman tidak ditemukan.</div>';
  }
}

function updateDashboardDate() {
  const now = new Date();
  const hariArr = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const bulanArr = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const jam = now.getHours();
  const greet = jam < 11 ? 'pagi' : jam < 15 ? 'siang' : jam < 18 ? 'sore' : 'malam';
  const emoji = jam < 11 ? '☀️' : jam < 18 ? '🌤️' : '🌙';
  const titleEl = document.querySelector('#page-dashboard .page-title');
  const subEl = document.getElementById('dashSubTitle');
  const username = currentUser ? currentUser.username : 'Arya';
  if (titleEl) titleEl.textContent = `Selamat ${greet}, ${username} ${emoji}`;
  if (subEl) subEl.textContent = `${hariArr[now.getDay()]}, ${now.getDate()} ${bulanArr[now.getMonth()]} ${now.getFullYear()} · Bagaimana perasaanmu hari ini?`;
}

function renderPageContent(id) {
  if (id === 'dashboard') { renderMoodChart(); renderDashboardJournals(); updateDynamicStats(); }
  if (id === 'mood') { renderMoodChart2(); renderMoodTable(); }
  if (id === 'jurnal') renderJurnal();
  if (id === 'edukasi') renderModules();
}

function setMoodTimeFilter(timeFilter) {
  currentMoodTimeFilter = timeFilter;
  document.getElementById('moodTimeFilterAktif').classList.toggle('active', timeFilter === 'Aktif');
  document.getElementById('moodTimeFilterArsip').classList.toggle('active', timeFilter === 'Arsip');
  renderMoodTable();
  renderMoodChart2();
}

// ── FILTER MOOD: TABEL DAN GRAFIK IKUT BERUBAH ────────────────────────────────
// KODE INI DIJALANKAN SAAT USER KLIK TOMBOL FILTER MOOD.
// Contoh tombol: Semua, Senang, Tenang, Cemas, Sedih, Lelah.
// Setelah tombol diklik, sistem akan:
// 1. Mengubah tombol yang aktif
// 2. Menyimpan jenis mood yang dipilih ke currentMoodFilter
// 3. Render ulang tabel mood
// 4. Render ulang grafik mood agar data grafik sesuai filter yang dipilih
function filterMood(btn, cat) {
  document.querySelectorAll('#page-mood .filter-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');

  currentMoodFilter = cat;

  renderMoodTable();
  renderMoodChart2();
}

function searchMood(query) {
  moodSearchQuery = query.toLowerCase();
  renderMoodTable();
  renderMoodChart2();
}

function filterJurnal(btn, filterType) {
  document.querySelectorAll('#page-jurnal .filter-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  currentJurnalFilter = filterType;
  renderJurnal();
}

function searchJurnal(query) {
  jurnalSearchQuery = query.toLowerCase();
  renderJurnal();
}

// ── MODAL ─────────────────────────────────────────────────────────────────────
function openModal() { document.getElementById('modal').classList.add('open'); }
function closeModal() { document.getElementById('modal').classList.remove('open'); }
const moodModalEl = document.getElementById('modal');
if (moodModalEl) moodModalEl.addEventListener('click', function (e) {
  if (e.target === this) closeModal();
});

const jurnalModalEl = document.getElementById('jurnalModal');
if (jurnalModalEl) jurnalModalEl.addEventListener('click', function (e) {
  if (e.target === this) closeJurnalModal();
});

function selectMood(el) {
  document.querySelectorAll('.mood-opt').forEach(o => o.classList.remove('selected'));
  el.classList.add('selected');
}

// ── INIT APLIKASI SPLIT FILE ────────────────────────────────────────────────
window.addEventListener('DOMContentLoaded', () => {
  if (currentUser) {
    const initialEl = document.getElementById('user-initial');
    const nameEl = document.getElementById('user-display-name');
    if (initialEl) initialEl.textContent = currentUser.username.substring(0, 2).toUpperCase();
    if (nameEl) nameEl.textContent = currentUser.username;
  }
  showPage('dashboard');
  fetchMoodEntries();
  fetchJurnalEntries();
});

// ════════════════════════════════════════════════════════════════════════════
// CRUD MOOD — MongoDB REST API
//
// ┌───────────────────────────────────────────────────────────┐
// │  File ini     : pulihku/assets/user.js                    │
// │  Baris CRUD Mood : ~869 – 978                             │
// │                                                           │
// │  Endpoint Backend (server.js) :                           │
// │    GET    /api/mood?userId=...  → baris ~192 server.js    │
// │    POST   /api/mood            → baris ~205 server.js    │
// │    PUT    /api/mood/:id        → baris ~222 server.js    │
// │    DELETE /api/mood/:id        → baris ~239 server.js    │
// │                                                           │
// │  Cara tampil di web :                                     │
// │  1. Halaman    : pages/mood.html (menu Tracker Mood)      │
// │  2. Grafik jam : <div id="moodChart2"> baris 36 mood.html │
// │     Grafik menampilkan 3 slot: 06:00, 12:00, 18:00        │
// │     Fungsi render : renderMoodChart2() baris ~327         │
// │  3. Tabel data  : <tbody id="moodTableBody"> baris 54     │
// │     Fungsi render : renderMoodTable() baris ~497          │
// └───────────────────────────────────────────────────────────┘
// ════════════════════════════════════════════════════════════════════════════

async function fetchMoodEntries() {
  try {
    if (!currentUser) return;
    const res = await fetch(`${API_BASE}/mood?userId=${currentUser.userId}`);
    const json = await res.json();
    if (json.success) {
      moodEntries = json.data;
      renderMoodTable();
      renderMoodChart();
      renderMoodChart2();
      updateDynamicStats();
    }
  } catch (err) {
    console.error('Gagal mengambil data mood:', err);
    showToast('Server tidak dapat dijangkau. Pastikan server.js berjalan!', 'error');
  }
}

// ======================================================
// CREATE DATA MOOD
// Menambah data mood baru ke MongoDB
// ======================================================
function addMood() {
  if (!currentUser) return;
  const selectedMood = document.querySelector('.mood-opt.selected span:last-child').textContent;
  const score = parseInt(document.getElementById('moodScore').value);
  const sleep = parseFloat(document.getElementById('sleepInput').value) || 0;
  const activity = document.getElementById('activityInput').value;
  const note = document.getElementById('noteInput').value;

  const today = new Date();
  const tanggal = today.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  const jam = getCurrentTimeString();

  const payload = {
    userId: currentUser.userId,
    tanggal,
    jam,
    mood: selectedMood,
    skor: score,
    emosi: selectedMood,
    tidur: sleep,
    aktivitas: activity || '-',
    catatan: note || '-'
  };

  fetch(`${API_BASE}/mood`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  })
    .then(res => res.json())
    .then(json => {
      if (json.success) {
        closeModal();
        document.getElementById('sleepInput').value = '';
        document.getElementById('activityInput').value = '';
        document.getElementById('noteInput').value = '';
        showToast('✅ Data mood berhasil ditambahkan!');
        fetchMoodEntries();
      } else {
        showToast('Gagal menyimpan: ' + json.message, 'error');
      }
    })
    .catch(err => { console.error(err); showToast('Error koneksi ke server!', 'error'); });
}

function editMood(id) {
  const mood = moodEntries.find(e => e._id === id);
  if (!mood) return;

  if (!isEditable(mood.createdAt)) {
    showToast('⛔ Data ini tidak dapat diedit setelah 1 jam.', 'error');
    return;
  }

  const newScore = prompt('Masukkan skor mood baru (1-10):', mood.skor);
  if (newScore === null) return;
  const newSleep = prompt('Masukkan jam tidur baru:', mood.tidur);
  if (newSleep === null) return;
  const newActivity = prompt('Masukkan aktivitas baru:', mood.aktivitas);
  if (newActivity === null) return;
  const newNote = prompt('Masukkan catatan baru:', mood.catatan);
  if (newNote === null) return;

  fetch(`${API_BASE}/mood/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ skor: parseInt(newScore), tidur: parseFloat(newSleep), aktivitas: newActivity, catatan: newNote })
  })
    .then(res => res.json())
    .then(json => {
      if (json.success) { showToast('✏️ Data mood berhasil diupdate!'); fetchMoodEntries(); }
      else showToast('Gagal update: ' + json.message, 'error');
    })
    .catch(err => { console.error(err); showToast('Error koneksi ke server!', 'error'); });
}

function deleteMood(id) {
  const mood = moodEntries.find(e => e._id === id);
  if (mood && !isEditable(mood.createdAt)) {
    showToast('⛔ Data ini tidak dapat dihapus setelah 1 jam.', 'error');
    return;
  }
  if (!confirm('Yakin ingin menghapus data mood ini?')) return;

  fetch(`${API_BASE}/mood/${id}`, { method: 'DELETE' })
    .then(res => res.json())
    .then(json => {
      if (json.success) { showToast('🗑️ Data mood berhasil dihapus!'); fetchMoodEntries(); }
      else showToast('Gagal hapus: ' + json.message, 'error');
    })
    .catch(err => { console.error(err); showToast('Error koneksi ke server!', 'error'); });
}


// ════════════════════════════════════════════════════════════════════════════
// CRUD JURNAL — MongoDB REST API
//
// ┌───────────────────────────────────────────────────────────┐
// │  File ini     : pulihku/assets/user.js                    │
// │  Baris CRUD Jurnal : ~1008 – 1147                         │
// │                                                           │
// │  Endpoint Backend (server.js) :                           │
// │    GET    /api/jurnal?userId=... → baris ~271 server.js   │
// │    POST   /api/jurnal           → baris ~283 server.js   │
// │    PUT    /api/jurnal/:id       → baris ~299 server.js   │
// │    DELETE /api/jurnal/:id       → baris ~316 server.js   │
// │                                                           │
// │  Cara tampil di web :                                     │
// │  1. Halaman      : pages/jurnal.html (menu Jurnal Harian) │
// │  2. Daftar jurnal: <div id="jurnalList"> di jurnal.html   │
// │     Fungsi render : renderJurnal() baris ~549             │
// │  3. Dashboard    : 3 jurnal terbaru di                    │
// │     <div id="dashJournalList"> di dashboard.html          │
// │     Fungsi render : renderDashboardJournals() baris ~635  │
// └───────────────────────────────────────────────────────────┘
// ════════════════════════════════════════════════════════════════════════════

async function fetchJurnalEntries() {
  try {
    if (!currentUser) return;
    const res = await fetch(`${API_BASE}/jurnal?userId=${currentUser.userId}`);
    const json = await res.json();
    if (json.success) {
      journals = json.data;
      renderJurnal();
      renderDashboardJournals();
      renderMoodChart();
      updateDynamicStats();
    }
  } catch (err) {
    console.error('Gagal mengambil jurnal:', err);
    showToast('Gagal memuat jurnal dari server!', 'error');
  }
}

// ── MODAL JURNAL: BUKA / TUTUP / PILIH MOOD / SIMPAN ───────────────────────
function openJurnalModal() {
  document.getElementById('jurnalModal').classList.add('open');
}

function closeJurnalModal() {
  document.getElementById('jurnalModal').classList.remove('open');
}

function selectJurnalMood(el, mood) {
  document.querySelectorAll('.journal-mood-option').forEach(opt => opt.classList.remove('selected'));
  el.classList.add('selected');
  document.getElementById('jurnalMoodInput').value = mood;
}

function resetJurnalForm() {
  document.getElementById('jurnalTitleInput').value = '';
  document.getElementById('jurnalTagInput').value = '';
  document.getElementById('jurnalContentInput').value = '';
  document.getElementById('jurnalMoodInput').value = 'Tenang';
  document.querySelectorAll('.journal-mood-option').forEach(opt => opt.classList.remove('selected'));
  const tenangOpt = document.querySelectorAll('.journal-mood-option')[1];
  if (tenangOpt) tenangOpt.classList.add('selected');
}

async function saveJurnalFromModal() {
  if (!currentUser) return;
  const today = new Date();
  const bulanID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

  const judul = document.getElementById('jurnalTitleInput').value.trim();
  const tag = document.getElementById('jurnalTagInput').value.trim();
  const isi = document.getElementById('jurnalContentInput').value.trim();
  const moodPilihan = document.getElementById('jurnalMoodInput').value || 'Tenang';

  if (!judul) {
    showToast('Judul jurnal wajib diisi.', 'error');
    document.getElementById('jurnalTitleInput').focus();
    return;
  }

  if (!isi) {
    showToast('Isi jurnal wajib diisi.', 'error');
    document.getElementById('jurnalContentInput').focus();
    return;
  }

  const moodColorMap = { Senang: 'teal', Tenang: 'purple', Cemas: 'red', Sedih: 'blue', Lelah: 'amber' };

  const payload = {
    userId: currentUser.userId,
    hari: today.getDate(),
    jam: getCurrentTimeString(),
    bln: bulanID[today.getMonth()],
    judul,
    preview: tag ? `${isi} — #${tag}` : isi,
    mood: moodPilihan,
    moodColor: moodColorMap[moodPilihan] || 'purple'
  };

  try {
    const res = await fetch(`${API_BASE}/jurnal`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const json = await res.json();

    if (json.success) {
      showToast('📝 Jurnal berhasil ditambahkan!');
      closeJurnalModal();
      resetJurnalForm();
      fetchJurnalEntries();
    } else {
      showToast('Gagal tambah jurnal: ' + json.message, 'error');
    }
  } catch (err) {
    console.error(err);
    showToast('Error koneksi ke server!', 'error');
  }
}


function editJurnal(id) {
  const jurnal = journals.find(j => j._id === id);
  if (!jurnal) return;

  if (!isEditable(jurnal.createdAt)) {
    showToast('⛔ Jurnal ini tidak dapat diedit setelah 1 jam.', 'error');
    return;
  }

  const newJudul = prompt('Judul baru:', jurnal.judul);
  if (newJudul === null) return;
  const newPreview = prompt('Isi baru:', jurnal.preview);
  if (newPreview === null) return;

  fetch(`${API_BASE}/jurnal/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ judul: newJudul, preview: newPreview })
  })
    .then(res => res.json())
    .then(json => {
      if (json.success) { showToast('✏️ Jurnal berhasil diupdate!'); fetchJurnalEntries(); }
      else showToast('Gagal update jurnal: ' + json.message, 'error');
    })
    .catch(err => { console.error(err); showToast('Error koneksi ke server!', 'error'); });
}

function deleteJurnal(id) {
  const jurnal = journals.find(j => j._id === id);
  if (jurnal && !isEditable(jurnal.createdAt)) {
    showToast('⛔ Jurnal ini tidak dapat dihapus setelah 1 jam.', 'error');
    return;
  }
  if (!confirm('Yakin ingin menghapus jurnal ini?')) return;

  fetch(`${API_BASE}/jurnal/${id}`, { method: 'DELETE' })
    .then(res => res.json())
    .then(json => {
      if (json.success) { showToast('🗑️ Jurnal berhasil dihapus!'); fetchJurnalEntries(); }
      else showToast('Gagal hapus jurnal: ' + json.message, 'error');
    })
    .catch(err => { console.error(err); showToast('Error koneksi ke server!', 'error'); });
}




// ── STATE QUIZ HARIAN & ROTASI ──
let quizQuestions = [];
let currentQuizIndex = 0;
let userAnswers = [];
let selectedOptionIndex = null;
let currentQuizCategory = '';

function openQuizModal() {
  document.getElementById('quizModal').classList.add('open');
}

function closeQuizModal() {
  document.getElementById('quizModal').classList.remove('open');
}

async function startQuiz(kategori, title) {
  currentQuizCategory = kategori;
  document.getElementById('quizTitle').textContent = `Kuis: ${title}`;
  document.getElementById('quizBadge').textContent = `🎯 Kuis Harian: ${kategori}`;

  // Fetch 5 daily rotated questions from server
  try {
    const res = await fetch(`${API_BASE}/quiz/${kategori}`);
    const json = await res.json();

    if (json.success && json.data && json.data.length > 0) {
      quizQuestions = json.data;
      currentQuizIndex = 0;
      userAnswers = [];
      selectedOptionIndex = null;

      openQuizModal();
      showQuizQuestion();
    } else {
      showToast('Kuis belum tersedia untuk modul ini. Admin dapat menambahkannya di dashboard!', 'info');
    }
  } catch (err) {
    console.error(err);
    showToast('Gagal memuat kuis dari server!', 'error');
  }
}

function showQuizQuestion() {
  const q = quizQuestions[currentQuizIndex];
  const content = document.getElementById('quizContent');
  if (!content) return;

  document.getElementById('quizProgressText').textContent = `Soal ${currentQuizIndex + 1} dari ${quizQuestions.length}`;

  selectedOptionIndex = null;

  // Hide next & submit buttons initially
  document.getElementById('btnNextQuiz').style.display = 'none';
  document.getElementById('btnSubmitQuiz').style.display = 'none';

  let optionsHtml = q.pilihan.map((opt, idx) => `
      <div class="quiz-option" id="quiz-opt-${idx}" onclick="selectQuizOption(${idx})" style="
        padding: 12px 16px; border: 1.5px solid var(--border); border-radius: 10px;
        margin-bottom: 10px; cursor: pointer; transition: all 0.2s;
        font-size: 14px; font-weight: 500; color: var(--text2); display: flex; align-items: center; gap: 10px;
      ">
        <span class="opt-badge" style="font-weight:700; width: 24px; height: 24px; border-radius: 50%; background: var(--surface2); display: inline-flex; align-items: center; justify-content: center; font-size:12px; color:var(--text3); border:1px solid var(--border); transition: all 0.2s;">
          ${String.fromCharCode(65 + idx)}
        </span>
        <span style="flex: 1;">${escapeQuizText(opt)}</span>
      </div>
    `).join('');

  content.innerHTML = `
      <div style="font-size: 15px; font-weight: 600; color: var(--text1); margin-bottom: 18px; line-height: 1.5;">
        ${escapeQuizText(q.pertanyaan)}
      </div>
      <div style="display:flex; flex-direction:column;">
        ${optionsHtml}
      </div>
    `;
}

function selectQuizOption(idx) {
  selectedOptionIndex = idx;

  // Highlight selected option
  document.querySelectorAll('.quiz-option').forEach((opt, i) => {
    const badge = opt.querySelector('.opt-badge');
    if (i === idx) {
      opt.style.borderColor = 'var(--purple)';
      opt.style.background = 'var(--purple-light)';
      if (badge) {
        badge.style.background = 'var(--purple)';
        badge.style.color = '#fff';
        badge.style.borderColor = 'var(--purple)';
      }
    } else {
      opt.style.borderColor = 'var(--border)';
      opt.style.background = 'transparent';
      if (badge) {
        badge.style.background = 'var(--surface2)';
        badge.style.color = 'var(--text3)';
        badge.style.borderColor = 'var(--border)';
      }
    }
  });

  // Show appropriate button
  if (currentQuizIndex < quizQuestions.length - 1) {
    document.getElementById('btnNextQuiz').style.display = 'inline-block';
  } else {
    document.getElementById('btnSubmitQuiz').style.display = 'inline-block';
  }
}

function nextQuizQuestion() {
  if (selectedOptionIndex === null) return;
  userAnswers.push(selectedOptionIndex);
  currentQuizIndex++;
  showQuizQuestion();
}

function submitQuiz() {
  if (selectedOptionIndex === null) return;
  userAnswers.push(selectedOptionIndex);

  // Calculate score
  let correctCount = 0;
  let explanationHtml = '';

  quizQuestions.forEach((q, idx) => {
    const uAns = userAnswers[idx];
    const isCorrect = uAns === q.jawaban;
    if (isCorrect) correctCount++;

    explanationHtml += `
        <div style="margin-bottom: 16px; padding: 12px; border-radius: 8px; border: 1px solid ${isCorrect ? 'var(--teal)' : 'var(--red)'}; background: ${isCorrect ? 'var(--teal-light)' : 'var(--red-light)'};">
          <div style="font-size:13px; font-weight:700; color:var(--text1); margin-bottom: 4px;">Soal ${idx + 1}: ${isCorrect ? 'Benar ✅' : 'Salah ❌'}</div>
          <div style="font-size:12px; color:var(--text2); line-height: 1.4;">${escapeQuizText(q.pertanyaan)}</div>
          <div style="font-size:12px; font-weight: 600; color: var(--text3); margin-top: 4px;">
            Jawaban Anda: ${String.fromCharCode(65 + uAns)}. ${escapeQuizText(q.pilihan[uAns])}<br>
            Jawaban Benar: ${String.fromCharCode(65 + q.jawaban)}. ${escapeQuizText(q.pilihan[q.jawaban])}
          </div>
        </div>
      `;
  });

  const content = document.getElementById('quizContent');
  content.innerHTML = `
      <div style="text-align: center; margin-bottom: 24px;">
        <div style="font-size: 54px;">🎉</div>
        <div style="font-size: 20px; font-weight: 700; color: var(--text1); margin-top: 8px;">Kuis Selesai!</div>
        <div style="font-size: 14px; color: var(--text3); margin-top: 4px;">Persentase Kelulusan Modul:</div>
        <div style="font-size: 32px; font-weight: 800; color: var(--purple); margin-top: 4px;">${correctCount} / ${quizQuestions.length} Soal</div>
        <div style="font-size: 13px; color: var(--teal); font-weight:600; margin-top: 4px;">(${Math.round((correctCount / quizQuestions.length) * 100)}% Pemahaman C4)</div>
      </div>
      <div style="max-height: 200px; overflow-y: auto; padding-right: 4px;">
        <div style="font-size: 13px; font-weight: 700; margin-bottom: 8px;">Review Analisis Kasus:</div>
        ${explanationHtml}
      </div>
    `;

  document.getElementById('btnNextQuiz').style.display = 'none';
  document.getElementById('btnSubmitQuiz').style.display = 'none';
  document.getElementById('quizProgressText').textContent = `Hasil Evaluasi`;

  // Mark this module as completed in state if score is high
  const targetModule = modules.find(m => m.cat === currentQuizCategory);
  if (targetModule) {
    targetModule.progress = Math.round((correctCount / quizQuestions.length) * 100);
    targetModule.done = targetModule.progress >= 80;
    renderModules();
  }
}

function escapeQuizText(str) {
  if (!str) return '';
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
