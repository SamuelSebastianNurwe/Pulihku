Struktur sudah dipisahkan agar mudah diedit.

User:
- index.html = kerangka utama + sidebar
- pages/dashboard.html = isi menu Dashboard
- pages/mood.html = isi menu Tracker Mood
- pages/jurnal.html = isi menu Jurnal Harian
- pages/edukasi.html = isi menu Belajar Kesehatan Mental
- assets/user.css = style user
- assets/user.js = logic user

Admin:
- admin.html = kerangka utama admin + sidebar
- admin-pages/overview.html = Ringkasan Sistem
- admin-pages/users.html = Manajemen Pengguna
- admin-pages/bank.html = Bank Soal
- admin-pages/add.html = Tambah/Edit Soal
- assets/admin.css = style admin
- assets/admin.js = logic admin

Jalankan tetap dengan: npm start
Lalu buka: http://localhost:3000/login.html

═══════════════════════════════════════════════════════════════
DOKUMENTASI CRUD — LOKASI KODE DAN CARA TAMPIL DI WEB
═══════════════════════════════════════════════════════════════

┌─────────────────────────────────────────────────────────────┐
│  CRUD MOOD ENTRY                                            │
├─────────────────────────────────────────────────────────────┤
│  BACKEND — server.js                                        │
│    GET    /api/mood?userId=...  → baris ~192 (ambil data)   │
│    POST   /api/mood             → baris ~205 (tambah data)  │
│    PUT    /api/mood/:id         → baris ~222 (edit data)    │
│    DELETE /api/mood/:id         → baris ~239 (hapus data)   │
│    (bagian ini ada di server.js mulai baris ~168)           │
│                                                             │
│  FRONTEND — assets/user.js                                  │
│    fetchMoodEntries() → GET    → baris ~869  (ambil data)   │
│    addMood()          → POST   → baris ~886  (tambah data)  │
│    editMood()         → PUT    → baris ~931  (edit data)    │
│    deleteMood()       → DELETE → baris ~962  (hapus data)   │
│                                                             │
│  CARA TAMPIL DI WEB:                                        │
│    Halaman   : pages/mood.html (menu Tracker Mood)          │
│    Grafik jam: <div id="moodChart2"> baris 36 mood.html     │
│      - Grafik menampilkan 3 slot waktu:                     │
│        ☀️ Pagi  06:00 (jam 06–11)                           │
│        🌤️ Siang 12:00 (jam 12–17)                           │
│        🌙 Malam 18:00 (jam 18–05)                           │
│      - Fungsi render: renderMoodChart2() baris ~327         │
│    Tabel data: <tbody id="moodTableBody"> baris 54          │
│      - Fungsi render: renderMoodTable() baris ~497          │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│  CRUD JURNAL HARIAN                                         │
├─────────────────────────────────────────────────────────────┤
│  BACKEND — server.js                                        │
│    GET    /api/jurnal?userId=... → baris ~271 (ambil data)  │
│    POST   /api/jurnal            → baris ~283 (tambah data) │
│    PUT    /api/jurnal/:id        → baris ~299 (edit data)   │
│    DELETE /api/jurnal/:id        → baris ~316 (hapus data)  │
│    (bagian ini ada di server.js mulai baris ~235)           │
│                                                             │
│  FRONTEND — assets/user.js                                  │
│    fetchJurnalEntries()  → GET    → baris ~1008 (ambil)     │
│    saveJurnalFromModal() → POST   → baris ~1047 (tambah)    │
│    editJurnal()          → PUT    → baris ~1105 (edit)      │
│    deleteJurnal()        → DELETE → baris ~1133 (hapus)     │
│                                                             │
│  CARA TAMPIL DI WEB:                                        │
│    Halaman Jurnal : pages/jurnal.html (menu Jurnal Harian)  │
│      - Daftar: <div id="jurnalList">                        │
│      - Fungsi render: renderJurnal() baris ~549             │
│    Dashboard      : pages/dashboard.html                    │
│      - 3 jurnal terbaru: <div id="dashJournalList">         │
│      - Fungsi render: renderDashboardJournals() baris ~635  │
└─────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────┐
│  CRUD QUIZ (Admin)                                          │
├─────────────────────────────────────────────────────────────┤
│  BACKEND — server.js                                        │
│    GET    /api/quiz             → baris ~307 (semua soal)   │
│    GET    /api/quiz/:kategori   → baris ~317 (soal harian)  │
│    POST   /api/quiz             → baris ~354 (tambah soal)  │
│    PUT    /api/quiz/:id         → baris ~371 (edit soal)    │
│    DELETE /api/quiz/:id         → baris ~385 (hapus soal)   │
│                                                             │
│  FRONTEND (Admin) — assets/admin.js                         │
│    CARA TAMPIL DI WEB:                                      │
│    Halaman Admin: admin-pages/bank.html (Bank Soal)         │
│    Halaman Admin: admin-pages/add.html  (Tambah/Edit Soal)  │
└─────────────────────────────────────────────────────────────┘
