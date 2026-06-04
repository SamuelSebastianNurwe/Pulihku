// ============================================================
// server.js — Backend PulihKu dengan Sistem 2 Role & Quiz Harian
// Framework  : Express.js
// Database   : MongoDB (via Mongoose)
// PORT       : 3000
// ============================================================

const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs');

const app = express();
const PORT = 3000;

// ── MIDDLEWARE ──────────────────────────────────────────────
app.use(cors());
app.use(express.json());
app.use(express.static(__dirname));

// ── KONEKSI MONGODB ─────────────────────────────────────────
const MONGO_URI = 'mongodb://127.0.0.1:27017/pulihku';

mongoose.connect(MONGO_URI)
  .then(() => {
    console.log('✅ MongoDB terhubung ke database "pulihku"');
    seedDatabase(); // Jalankan seeder setelah terhubung
  })
  .catch(err => console.error('❌ Gagal terhubung ke MongoDB:', err));


// ── SCHEMA & MODEL: USER ────────────────────────────────────
const userSchema = new mongoose.Schema({
  username:  { type: String, required: true, unique: true },
  password:  { type: String, required: true },
  role:      { type: String, enum: ['user', 'admin'], default: 'user' }
}, {
  timestamps: true
});

const User = mongoose.model('User', userSchema);


// ── SCHEMA & MODEL: QUIZ (BANK SOAL C4) ──────────────────────
const quizSchema = new mongoose.Schema({
  pertanyaan: { type: String, required: true },
  pilihan:    [{ type: String, required: true }],
  jawaban:    { type: Number, required: true }, // Index 0-3
  kategori:   { type: String, required: true }, // Anxiety, Teknik, Tidur, Self-care, Stres, Relasi
  level:      { type: String, default: 'C4' },
  createdBy:  { type: String, default: 'system' }
}, {
  timestamps: true
});

const Quiz = mongoose.model('Quiz', quizSchema);


// ── SCHEMA & MODEL: MOOD ENTRY ──────────────────────────────
const moodSchema = new mongoose.Schema({
  userId:    { type: String, required: true },   // Menghubungkan data ke user penginput
  tanggal:   { type: String, required: true },   // Tanggal check-in ("DD Bulan YYYY")
  jam:       { type: String, default: '-' },
  mood:      { type: String, required: true },   // Senang, Tenang, Cemas, Sedih, Lelah
  skor:      { type: Number, required: true, min: 1, max: 10 },
  emosi:     { type: String, default: '' },
  tidur:     { type: Number, default: 0 },
  aktivitas: { type: String, default: '-' },
  catatan:   { type: String, default: '-' },
}, {
  timestamps: true
});

const MoodEntry = mongoose.model('MoodEntry', moodSchema);


// ── SCHEMA & MODEL: JURNAL HARIAN ───────────────────────────
const jurnalSchema = new mongoose.Schema({
  userId:    { type: String, required: true },   // Menghubungkan data ke user penginput
  hari:      { type: Number, required: true },   // Hari (cth: 16)
  jam:       { type: String, default: '-' },
  bln:       { type: String, required: true },   // Bulan (cth: "Mei")
  judul:     { type: String, required: true },
  preview:   { type: String, default: '' },
  mood:      { type: String, default: 'Tenang' },
  moodColor: { type: String, default: 'purple' },
}, {
  timestamps: true
});

const Jurnal = mongoose.model('Jurnal', jurnalSchema);


// ════════════════════════════════════════════════════════════
// API ROUTES — AUTHENTICATION
// ════════════════════════════════════════════════════════════

// ── REGISTER ─────────
app.post('/api/auth/register', async (req, res) => {
  try {
    const { username, password, role } = req.body;
    if (!username || !password) {
      return res.status(400).json({ success: false, message: 'Username dan password wajib diisi' });
    }

    const existingUser = await User.findOne({ username });
    if (existingUser) {
      return res.status(400).json({ success: false, message: 'Username sudah digunakan' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const newUser = new User({
      username,
      password: hashedPassword,
      role: role || 'user'
    });

    await newUser.save();
    res.status(201).json({ success: true, message: 'Registrasi berhasil!' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal melakukan registrasi', error: err.message });
  }
});

// ── LOGIN ─────────
app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ success: false, message: 'Username dan password wajib diisi' });
    }

    const user = await User.findOne({ username });
    if (!user) {
      return res.status(400).json({ success: false, message: 'Username atau password salah' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ success: false, message: 'Username atau password salah' });
    }

    res.json({
      success: true,
      message: 'Login berhasil!',
      data: {
        userId: user._id,
        username: user.username,
        role: user.role
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal melakukan login', error: err.message });
  }
});

// ── GET USERS (Untuk Dashboard Admin) ─────────
app.get('/api/users', async (req, res) => {
  try {
    const users = await User.find({}, '-password').sort({ createdAt: -1 });
    res.json({ success: true, data: users });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal mengambil data user', error: err.message });
  }
});


// ════════════════════════════════════════════════════════════
// API ROUTES — MOOD ENTRY (FILTERED BY USERID)
// ════════════════════════════════════════════════════════════
//
// ┌─────────────────────────────────────────────────────────┐
// │  CRUD MOOD ENTRY                                        │
// │  File Backend  : pulihku/server.js                      │
// │  Baris Backend : ~172–232 (GET, POST, PUT, DELETE)      │
// │                                                         │
// │  File Frontend : pulihku/assets/user.js                 │
// │  Baris Frontend: ~868–977                               │
// │    - fetchMoodEntries() → GET /api/mood   (baris ~868)  │
// │    - addMood()          → POST /api/mood  (baris ~886)  │
// │    - editMood()         → PUT /api/mood/:id (baris ~931)│
// │    - deleteMood()       → DELETE /api/mood/:id (~962)   │
// │                                                         │
// │  Cara tampil di web :                                   │
// │  - Halaman  : pages/mood.html (Tracker Mood)            │
// │  - Grafik   : <div id="moodChart2">  → baris 36 mood.html│
// │  - Tabel    : <tbody id="moodTableBody"> → baris 54      │
// │  - Render   : renderMoodChart2()  user.js baris ~323    │
// │               renderMoodTable()   user.js baris ~487    │
// └─────────────────────────────────────────────────────────┘

app.get('/api/mood', async (req, res) => {
  try {
    const { userId } = req.query;
    if (!userId) {
      return res.status(400).json({ success: false, message: 'userId wajib disertakan' });
    }
    const entries = await MoodEntry.find({ userId }).sort({ createdAt: -1 });
    res.json({ success: true, data: entries });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal mengambil data mood', error: err.message });
  }
});

app.post('/api/mood', async (req, res) => {
  try {
    const { userId, tanggal, jam, mood, skor, emosi, tidur, aktivitas, catatan } = req.body;

    if (!userId || !tanggal || !mood || !skor) {
      return res.status(400).json({ success: false, message: 'Field userId, tanggal, mood, dan skor wajib diisi' });
    }

    const newEntry = new MoodEntry({ userId, tanggal, jam, mood, skor, emosi, tidur, aktivitas, catatan });
    const saved = await newEntry.save();

    res.status(201).json({ success: true, message: 'Data mood berhasil ditambahkan', data: saved });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal menambah data mood', error: err.message });
  }
});

app.put('/api/mood/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = req.body;

    const updated = await MoodEntry.findByIdAndUpdate(id, updateData, { new: true, runValidators: true });

    if (!updated) {
      return res.status(404).json({ success: false, message: 'Data mood tidak ditemukan' });
    }

    res.json({ success: true, message: 'Data mood berhasil diupdate', data: updated });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal mengupdate data mood', error: err.message });
  }
});

app.delete('/api/mood/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await MoodEntry.findByIdAndDelete(id);

    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Data mood tidak ditemukan' });
    }

    res.json({ success: true, message: 'Data mood berhasil dihapus', data: deleted });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal menghapus data mood', error: err.message });
  }
});


// ════════════════════════════════════════════════════════════
// API ROUTES — JURNAL HARIAN (FILTERED BY USERID)
// ════════════════════════════════════════════════════════════
//
// ┌─────────────────────────────────────────────────────────┐
// │  CRUD JURNAL HARIAN                                     │
// │  File Backend  : pulihku/server.js                      │
// │  Baris Backend : ~251–299 (GET, POST, PUT, DELETE)      │
// │                                                         │
// │  File Frontend : pulihku/assets/user.js                 │
// │  Baris Frontend: ~984–1128                              │
// │    - fetchJurnalEntries() → GET /api/jurnal  (~984)     │
// │    - saveJurnalFromModal()→ POST /api/jurnal (~1027)    │
// │    - editJurnal()         → PUT /api/jurnal/:id (~1086) │
// │    - deleteJurnal()       → DELETE /api/jurnal/:id (~1113)│
// │                                                         │
// │  Cara tampil di web :                                   │
// │  - Halaman  : pages/jurnal.html (Jurnal Harian)         │
// │  - Daftar   : <div id="jurnalList">                     │
// │  - Render   : renderJurnal()         user.js baris ~549 │
// │  - Dashboard: renderDashboardJournals() user.js ~635    │
// └─────────────────────────────────────────────────────────┘

app.get('/api/jurnal', async (req, res) => {
  try {
    const { userId } = req.query;
    if (!userId) {
      return res.status(400).json({ success: false, message: 'userId wajib disertakan' });
    }
    const entries = await Jurnal.find({ userId }).sort({ createdAt: -1 });
    res.json({ success: true, data: entries });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal mengambil data jurnal', error: err.message });
  }
});

app.post('/api/jurnal', async (req, res) => {
  try {
    const { userId, hari, jam, bln, judul, preview, mood, moodColor } = req.body;

    if (!userId || !hari || !bln || !judul) {
      return res.status(400).json({ success: false, message: 'Field userId, hari, bln, dan judul wajib diisi' });
    }

    const newJurnal = new Jurnal({ userId, hari, jam, bln, judul, preview, mood, moodColor });
    const saved = await newJurnal.save();

    res.status(201).json({ success: true, message: 'Jurnal berhasil ditambahkan', data: saved });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal menambah jurnal', error: err.message });
  }
});

app.put('/api/jurnal/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = req.body;

    const updated = await Jurnal.findByIdAndUpdate(id, updateData, { new: true });

    if (!updated) {
      return res.status(404).json({ success: false, message: 'Jurnal tidak ditemukan' });
    }

    res.json({ success: true, message: 'Jurnal berhasil diupdate', data: updated });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal mengupdate jurnal', error: err.message });
  }
});

app.delete('/api/jurnal/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await Jurnal.findByIdAndDelete(id);

    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Jurnal tidak ditemukan' });
    }

    res.json({ success: true, message: 'Jurnal berhasil dihapus', data: deleted });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal menghapus jurnal', error: err.message });
  }
});


// ════════════════════════════════════════════════════════════
// API ROUTES — QUIZ MANAGEMENT (CRUD + ROTATION)
// ════════════════════════════════════════════════════════════

// ── GET SEMUA SOAL (Admin) ─────────
app.get('/api/quiz', async (req, res) => {
  try {
    const quizzes = await Quiz.find().sort({ createdAt: -1 });
    res.json({ success: true, data: quizzes });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal memuat semua soal', error: err.message });
  }
});

// ── GET 5 SOAL HARIAN PER KATEGORI (User) ─────────
app.get('/api/quiz/:kategori', async (req, res) => {
  try {
    const { kategori } = req.params;
    const allQuiz = await Quiz.find({ kategori });

    if (allQuiz.length === 0) {
      return res.json({ success: true, data: [] });
    }

    // Hitung hari ke-berapa dalam tahun ini
    const now = new Date();
    const start = new Date(now.getFullYear(), 0, 0);
    const diff = now - start;
    const oneDay = 1000 * 60 * 60 * 24;
    const dayOfYear = Math.floor(diff / oneDay);

    // Rotasi harian dari bank soal
    const setSize = 5;
    const totalSets = Math.max(1, Math.ceil(allQuiz.length / setSize));
    const setIndex = dayOfYear % totalSets;
    const startIndex = setIndex * setSize;

    let quizHariIni = allQuiz.slice(startIndex, startIndex + setSize);

    // Jika soal kurang dari 5 di set tersebut, penuhi dari awal koleksi
    if (quizHariIni.length < setSize && allQuiz.length >= setSize) {
      const extraNeeded = setSize - quizHariIni.length;
      quizHariIni = quizHariIni.concat(allQuiz.slice(0, extraNeeded));
    }

    res.json({ success: true, data: quizHariIni });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal memuat soal kuis', error: err.message });
  }
});

// ── TAMBAH SOAL BARU (Admin) ─────────
app.post('/api/quiz', async (req, res) => {
  try {
    const { pertanyaan, pilihan, jawaban, kategori, level, createdBy } = req.body;
    if (!pertanyaan || !pilihan || pilihan.length < 4 || jawaban === undefined || !kategori) {
      return res.status(400).json({ success: false, message: 'Formulir soal tidak lengkap' });
    }

    const newQuiz = new Quiz({ pertanyaan, pilihan, jawaban, kategori, level: level || 'C4', createdBy: createdBy || 'admin' });
    await newQuiz.save();

    res.status(201).json({ success: true, message: 'Soal berhasil ditambahkan!', data: newQuiz });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal menambah soal', error: err.message });
  }
});

// ── UPDATE SOAL (Admin) ─────────
app.put('/api/quiz/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const updated = await Quiz.findByIdAndUpdate(id, req.body, { new: true });
    if (!updated) {
      return res.status(404).json({ success: false, message: 'Soal tidak ditemukan' });
    }
    res.json({ success: true, message: 'Soal berhasil diperbarui', data: updated });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal memperbarui soal', error: err.message });
  }
});

// ── HAPUS SOAL (Admin) ─────────
app.delete('/api/quiz/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await Quiz.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Soal tidak ditemukan' });
    }
    res.json({ success: true, message: 'Soal berhasil dihapus' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Gagal menghapus soal', error: err.message });
  }
});


// ── ROOT ROUTE ──────────────────────────────────────────────
app.get('/', (req, res) => {
  res.sendFile(__dirname + '/login.html'); // Arahkan ke halaman login secara default
});

// ── STATIS FILE FALLBACK ────────────────────────────────────
app.get('/index.html', (req, res) => {
  res.sendFile(__dirname + '/index.html');
});
app.get('/admin.html', (req, res) => {
  res.sendFile(__dirname + '/admin.html');
});
app.get('/login.html', (req, res) => {
  res.sendFile(__dirname + '/login.html');
});


// ════════════════════════════════════════════════════════════
// DATABASE SEEDER (Untuk Demo & Tes Langsung)
// ════════════════════════════════════════════════════════════
async function seedDatabase() {
  try {
    // 1. Seed Users
    const userCount = await User.countDocuments();
    if (userCount === 0) {
      console.log('🌱 Seeding users...');
      const adminPass = await bcrypt.hash('admin123', 10);
      const userPass = await bcrypt.hash('user123', 10);

      await User.insertMany([
        { username: 'admin', password: adminPass, role: 'admin' },
        { username: 'user1', password: userPass, role: 'user' }
      ]);
      console.log('✅ Seeding users selesai (admin / admin123, user1 / user123)');
    }

    // 2. Seed 120 Soal C4 (20 per kategori)
    const quizCount = await Quiz.countDocuments();
    if (quizCount === 0) {
      console.log('🌱 Seeding 120 Soal C4 (20 Soal x 6 Kategori)...');
      
      const categories = ['Anxiety', 'Teknik', 'Tidur', 'Self-care', 'Stres', 'Relasi'];
      const rawBank = {
        'Anxiety': [
          {
            q: "Ria tiba-tiba merasakan jantungnya berdebar kencang, berkeringat dingin, dan sesak napas sesaat sebelum naik ke panggung untuk pidato. Gejala fisik ini paling tepat dipahami secara psikologis sebagai...",
            o: ["Aktivasi respons 'fight or flight' akibat ancaman imajiner yang diproses oleh amigdala", "Gangguan jantung koroner akut yang dipicu oleh kelelahan otot dada", "Ketidakseimbangan kadar kalsium akibat pola makan yang kurang teratur", "Respons alami tubuh untuk mendinginkan suhu organ vital luar"],
            a: 0
          },
          {
            q: "Seseorang yang mengalami kecemasan kronis cenderung melakukan 'catastrophizing'. Manakah perilaku berikut yang mencerminkan pola pikir kognitif tersebut?",
            o: ["Mempersiapkan alternatif presentasi cadangan agar terlihat profesional", "Mengasumsikan bahwa kesalahan kecil dalam laporan kerja akan langsung memicu pemecatan dirinya", "Mengingat semua kegagalan masa kecil sebagai motivasi bertumbuh", "Mengabaikan gejala stres fisik karena menganggap semuanya akan berlalu sendiri"],
            a: 1
          },
          {
            q: "Ketika menghadapi situasi sosial baru, Budi merasa semua orang memperhatikannya dan menilainya buruk (mind reading). Pendekatan restrukturisasi kognitif yang paling objektif untuk menganalisis pemikiran ini adalah...",
            o: ["Menghindari situasi sosial tersebut sepenuhnya agar kecemasan mereda", "Menantang asumsi tersebut dengan menanyakan 'Apakah ada bukti nyata semua orang fokus pada saya?'", "Membenarkan pemikiran tersebut agar bisa bersiap menghadapi kritik", "Mencari pengakuan konstan dari teman dekat tentang penampilannya"],
            a: 1
          },
          {
            q: "Analisis dampak jangka panjang dari taktik 'avoidance' (menghindari objek kecemasan) menunjukkan bahwa taktik ini...",
            o: ["Sangat efektif karena memutus rantai stimulus stres secara permanen", "Memperkuat kecemasan dalam jangka panjang karena mencegah otak membuktikan bahwa situasi tersebut aman", "Membantu menstabilkan hormon kortisol secara perlahan tanpa intervensi klinis", "Hanya berguna untuk kelompok usia remaja akhir dalam membentuk kepribadian"],
            a: 1
          },
          {
            q: "Mengapa membedakan 'kecemasan situasional yang sehat' dan 'gangguan kecemasan klinis' sangat penting dalam manajemen diri? Karena...",
            o: ["Kecemasan situasional membantu memfokuskan energi dan kewaspadaan, sementara kecemasan klinis bersifat melumpuhkan dan tidak proporsional", "Kecemasan klinis hanya bisa disembuhkan melalui prosedur bedah medis", "Kecemasan situasional tidak melibatkan reaksi hormon kortisol di dalam darah", "Kecemasan klinis tidak memiliki manifestasi fisik seperti gemetar atau pusing"],
            a: 0
          },
          {
            q: "Seseorang merasakan kecemasan hebat namun tidak mengetahui pemicu spesifiknya (free-floating anxiety). Langkah analisis pertama yang paling direkomendasikan adalah...",
            o: ["Mengkonsumsi obat tidur dosis tinggi agar memori pemicu terhapus", "Menulis jurnal harian tentang aktivitas, perasaan, dan jam tidur untuk memetakan pola pemicu tersembunyi", "Melakukan olahraga intensitas ekstrem untuk menguras seluruh energi tubuh", "Mengabaikannya secara sadar dengan melakukan aktivitas belanja berlebihan"],
            a: 1
          },
          {
            q: "Dalam perspektif kognitif-perilaku (CBT), kecemasan dipelihara oleh siklus tertentu. Manakah urutan komponen siklus yang paling akurat?",
            o: ["Keyakinan Inti Negatif -> Pikiran Otomatis -> Reaksi Fisik/Perilaku Menghindar -> Penguatan Kecemasan", "Perilaku Menghindar -> Penghapusan Pikiran -> Penurunan Fisik -> Ketakutan Baru", "Stimulus Eksternal -> Evaluasi Positif -> Respons Tenang -> Relaksasi Otot", "Respons Fisik -> Keputusan Logis -> Pengabaian Masalah -> Kesembuhan"],
            a: 0
          },
          {
            q: "Saat panik menyerang, seseorang disarankan melakukan teknik 'Grounding 5-4-3-2-1'. Mengapa teknik pengaktifan indra sensorik ini dinilai efektif meredakan kecemasan akut?",
            o: ["Karena memaksa otak memproses informasi logis matematika rumit", "Karena mengalihkan perhatian sistem kognitif dari pikiran cemas internal kembali ke realitas fisik saat ini", "Karena menurunkan detak jantung secara mekanis melalui pijatan saraf luar", "Karena memicu pelepasan hormon adrenalin dalam jumlah besar ke pembuluh darah"],
            a: 1
          },
          {
            q: "Seorang pekerja mengalami kecemasan setiap kali menerima email dari atasannya, terlepas dari apa pun isinya. Berdasarkan teori pengondisian klasik (classical conditioning), email tersebut bertindak sebagai...",
            o: ["Unconditioned Stimulus (Stimulus Tidak Terkondisi)", "Conditioned Stimulus (Stimulus Terkondisi)", "Unconditioned Response (Respons Tidak Terkondisi)", "Conditioned Response (Respons Terkondisi)"],
            a: 1
          },
          {
            q: "Manakah hipotesis yang paling masuk akal untuk menjelaskan mengapa wanita memiliki prevalensi gangguan kecemasan lebih tinggi berdasarkan interaksi biopsikososial?",
            o: ["Kombinasi fluktuasi hormon estrogen, sosialisasi peran gender dalam mengekspresikan kerentanan, dan tingkat stresor lingkungan", "Perbedaan struktur otak belakang yang murni genetik tanpa pengaruh lingkungan", "Hanya disebabkan oleh faktor kurangnya aktivitas fisik luar ruangan", "Kemampuan kognitif yang secara bawaan lebih sensitif terhadap perubahan suhu"],
            a: 0
          },
          {
            q: "Rendi merasa cemas akan gagal ujian sehingga ia memilih bermain game semalaman daripada belajar. Bagaimana analisis fungsional terhadap perilaku menghindar (prokrastinasi) Rendi?",
            o: ["Perilaku tersebut memberikan peredaan kecemasan jangka pendek namun memperbesar kecemasan jangka panjang", "Perilaku tersebut secara logis mempersiapkan otak Rendi untuk menghadapi kegagalan ujian", "Bermain game menurunkan hormon kortisol secara permanen sehingga sangat direkomendasikan", "Prokrastinasi membuktikan bahwa Rendi tidak memiliki kecemasan sama sekali"],
            a: 0
          },
          {
            q: "Manakah bentuk pertanyaan evaluatif yang paling tajam untuk membongkar distorsi pikiran 'Personalization' (merasa semua hal buruk terjadi karena kesalahan diri sendiri)?",
            o: ["'Apakah saya orang paling hebat di dunia ini?'", "'Faktor eksternal apa saja yang berada di luar kendali saya dalam kejadian ini?'", "'Mengapa orang lain selalu membenci keputusan yang saya ambil?'", "'Bagaimana cara saya meminta maaf kepada semua orang atas hal ini?'"],
            a: 1
          },
          {
            q: "Mengapa penerimaan (acceptance) terhadap gejala kecemasan (seperti menerima bahwa dada berdebar adalah hal yang wajar saat gugup) sering kali justru menurunkan intensitas kecemasan tersebut?",
            o: ["Karena menghentikan perjuangan kognitif melawan kecemasan yang biasanya memicu kepanikan sekunder", "Karena memaksa sistem kekebalan tubuh memproduksi antibodi cemas", "Karena menghentikan aliran darah ke otak depan secara sementara", "Karena membuat tubuh langsung lemas dan tertidur pulas"],
            a: 0
          },
          {
            q: "Seseorang selalu mencemaskan masa depannya hingga tidak mampu menikmati hari ini. Distorsi waktu kognitif apa yang sedang mendominasi dirinya?",
            o: ["Mengabaikan masa lalu dan terlalu fokus pada kesenangan instan", "Antisipasi masa depan yang katastrofik (futurizing) disertai ketidakpercayaan pada kemampuan koping diri", "Nostalgia berlebihan terhadap masa keemasan pra-remaja", "Distorsi persepsi jam biologis internal yang melambat"],
            a: 1
          },
          {
            q: "Dari analisis efektivitas terapi, mengapa Cognitive Behavioral Therapy (CBT) dianggap sebagai standar emas untuk kecemasan?",
            o: ["Karena fokus pada restrukturisasi hubungan timbal balik antara pikiran, perasaan, dan perilaku secara sistematis", "Karena menggunakan metode hipnotis untuk menghapus ingatan buruk masa lalu secara permanen", "Karena murni mengandalkan obat-obatan herbal alami tanpa diskusi psikologis", "Karena melatih ketahanan fisik melalui program latihan militer intensif"],
            a: 0
          },
          {
            q: "Seorang manajer merasa sangat cemas setiap kali harus memimpin rapat besar. Ia memutuskan menulis draf kata demi kata yang akan diucapkannya. Strategi ini dalam psikologi disebut sebagai...",
            o: ["Exposure therapy (terapi paparan mandiri)", "Safety behavior (perilaku pengaman yang mempertahankan kecemasan jangka panjang)", "Problem-focused coping yang sangat adaptif dan tanpa celah", "Cognitive reappraisal tingkat lanjut"],
            a: 1
          },
          {
            q: "Ketika seseorang mengalami serangan panik (panic attack), apa analisis terbaik mengenai fungsi amigdala saat kejadian tersebut?",
            o: ["Amigdala mendeteksi ancaman nyata dan mengaktifkan pertahanan fisik", "Amigdala salah mengartikan sinyal stres internal sebagai bahaya hidup-mati dan memicu alarm darurat tubuh secara berlebihan", "Amigdala mengalami penurunan fungsi total sehingga tidak aktif", "Amigdala merelaksasi pembuluh darah besar di seluruh tubuh"],
            a: 1
          },
          {
            q: "Bagaimana cara membedakan kecemasan sosial dengan kepribadian introvert secara analitis?",
            o: ["Introvert merasa nyaman dengan kesendirian tanpa rasa takut dihakimi; kecemasan sosial disertai ketakutan intens akan penilaian negatif dalam situasi sosial", "Kecemasan sosial hanya terjadi pada ekstrovert yang kehilangan energinya", "Introvert tidak menyukai interaksi karena merasa tertekan secara fisik", "Kedua istilah tersebut memiliki definisi klinis yang persis sama"],
            a: 0
          },
          {
            q: "Seorang pasien didiagnosis Gangguan Kecemasan Menyeluruh (GAD). Manakah analisis gejala psikologis utama yang membedakannya dari fobia spesifik?",
            o: ["Kekhawatiran GAD bersifat meluas, persisten, dan mencakup berbagai aspek kehidupan sehari-hari tanpa objek tunggal", "GAD hanya dipicu oleh ketakutan terhadap ketinggian", "Kekhawatiran GAD hilang sepenuhnya saat malam hari", "Penderita fobia tidak merasakan detak jantung cepat"],
            a: 0
          },
          {
            q: "Mengapa konsumsi kafein berlebih dapat memperburuk kondisi penderita gangguan kecemasan? Berdasarkan analisis biologis...",
            o: ["Kafein menurunkan kadar gula darah secara mendadak", "Kafein meniru gejala fisik kecemasan (detak jantung cepat, gemetar) yang dapat disalahartikan oleh otak sebagai serangan panik", "Kafein menghentikan produksi hormon serotonin secara permanen", "Kafein merusak sistem saraf sensorik perifer pada ujung jari tangan"],
            a: 1
          }
        ],
        'Teknik': [
          {
            q: "Saat mempraktikkan teknik napas 4-7-8, mengapa bagian menahan napas selama 7 hitungan memiliki peran yang sangat krusial berdasarkan analisis fisiologis?",
            o: ["Untuk menurunkan kadar oksigen ke tingkat terendah agar tubuh lemas", "Untuk membiarkan oksigen memenuhi aliran darah secara maksimal dan menstabilkan detak jantung", "Untuk melatih kekuatan otot diafragma menahan tekanan udara luar", "Untuk meningkatkan kadar hormon adrenalin agar tubuh tetap terjaga"],
            a: 1
          },
          {
            q: "Seorang praktisi napas merasakan pusing ringan pada siklus ketiga teknik 4-7-8. Berdasarkan analisis pertukaran gas, kondisi ini kemungkinan besar disebabkan oleh...",
            o: ["Hiperventilasi ringan akibat pengeluaran karbondioksida berlebih atau tarikan napas terlalu cepat", "Kekurangan asupan air putih sebelum latihan dimulai", "Penurunan volume darah di seluruh tubuh secara drastis", "Peningkatan tekanan intraokular pada mata akibat menahan napas"],
            a: 0
          },
          {
            q: "Bagaimana mekanisme stimulasi saraf vagus (vagus nerve stimulation) bekerja saat kita melakukan hembusan napas yang lambat dan panjang (8 detik)?",
            o: ["Mengirimkan sinyal ke otak untuk mengaktifkan sistem saraf parasimpatis, menurunkan detak jantung dan tekanan darah", "Memaksa paru-paru berkontraksi untuk memproduksi hormon kortisol", "Mengurangi aliran darah ke otak tengah agar konsentrasi terhenti", "Mempercepat metabolisme glukosa di dalam hati untuk energi darurat"],
            a: 0
          },
          {
            q: "Bandingkan teknik pernapasan diafragma dengan pernapasan dada. Mengapa pernapasan diafragma jauh lebih efektif dalam meredakan stres emosional?",
            o: ["Diafragma menampung lebih banyak udara panas yang berguna untuk otot", "Pernapasan diafragma memaksimalkan ventilasi paru bagian bawah, meningkatkan efisiensi oksigen, dan mencegah pola napas dangkal yang memicu kecemasan", "Pernapasan dada membutuhkan energi otot yang terlalu besar untuk ukuran paru-paru", "Pernapasan diafragma mematikan sinyal sensorik rasa sakit di sumsum tulang belakang"],
            a: 1
          },
          {
            q: "Seorang atlet menggunakan teknik 'Box Breathing' (4-4-4-4) sebelum kompetisi. Apa analisis keuntungan utama teknik ini dibanding teknik 4-7-8 dalam konteks kinerja aktif?",
            o: ["Box Breathing menenangkan sistem saraf sekaligus menjaga kewaspadaan mental tetap tinggi, ideal untuk fokus aktif", "Box Breathing membuat atlet langsung mengantuk dan tertidur dalam 2 menit", "Box Breathing tidak memerlukan kontrol otot perut sama sekali", "Box Breathing meningkatkan hormon stres untuk energi tambahan yang agresif"],
            a: 0
          },
          {
            q: "Mengapa hembusan napas lewat mulut dengan suara mendesis halus ('whoosh') direkomendasikan pada teknik 4-7-8? Secara analisis mekanis...",
            o: ["Memastikan pelepasan udara secara lambat, terkontrol, dan menciptakan hambatan udara ringan untuk menjaga kestabilan tekanan alveolus", "Untuk menarik perhatian orang sekitar agar memberikan bantuan medis", "Untuk mendinginkan rongga mulut secara instan dari suhu panas tubuh", "Karena suara mendesis memblokir gelombang suara eksternal di telinga"],
            a: 0
          },
          {
            q: "Jika seseorang memiliki riwayat asma akut, penyesuaian apa yang paling logis dan aman dilakukan saat mempraktikkan latihan pernapasan dalam?",
            o: ["Memaksa menahan napas lebih lama dari 7 detik untuk melatih paru-paru", "Mengurangi durasi menahan napas atau meniadakannya, fokus pada ritme napas yang nyaman tanpa paksaan", "Menghentikan semua latihan pernapasan selamanya tanpa alternatif", "Mengkonsumsi kafein dosis tinggi sesaat sebelum mulai berlatih"],
            a: 1
          },
          {
            q: "Analisis peran karbon dioksida (CO2) dalam tubuh menunjukkan bahwa menahan napas secara terkontrol membantu meningkatkan toleransi CO2. Manakah manfaat langsung dari hal ini?",
            o: ["Pelepasan oksigen dari hemoglobin ke jaringan tubuh menjadi lebih efisien (Bohr Effect)", "Tubuh menjadi kebal terhadap polusi udara luar ruangan", "Karbondioksida akan diubah menjadi protein glukosa di dalam sel paru", "Menurunkan kapasitas paru-paru secara sukarela"],
            a: 0
          },
          {
            q: "Seseorang bernapas sangat cepat dan dangkal saat mengalami serangan panik. Apa analisis Anda mengenai apa yang terjadi pada keseimbangan asam-basa darahnya?",
            o: ["Mengalami asidosis karena penumpukan asam laktat di otot dada", "Mengalami alkalosis respiratorik karena terlalu banyak CO2 yang terbuang cepat", "Darah menjadi sangat netral mendekati PH air murni", "Terjadi pengentalan darah yang menghentikan metabolisme organ vital"],
            a: 1
          },
          {
            q: "Mengapa teknik napas disarankan dilakukan dalam posisi duduk tegak atau berbaring rata? Analisis biomekanik menunjukkan bahwa...",
            o: ["Posisi ini memaksimalkan ruang ekspansi paru dan diafragma tanpa tekanan dari organ pencernaan", "Posisi tegak mencegah terjadinya penyumbatan pembuluh darah di telapak kaki", "Berbaring meminimalkan produksi air liur yang mengganggu aliran udara", "Duduk tegak mempercepat waktu penyerapan zat gizi di usus halus"],
            a: 0
          },
          {
            q: "Dalam praktik relaksasi pernapasan, apa peran visualisasi (seperti membayangkan menghirup kedamaian dan menghembuskan beban pikiran)?",
            o: ["Membantu memfokuskan perhatian kognitif (cognitive anchoring) untuk memblokir pikiran intrusif yang cemas", "Membuktikan bahwa visualisasi memiliki kekuatan mistis menyembuhkan penyakit fisik", "Mengurangi kebutuhan volume oksigen yang dihirup oleh paru-paru", "Visualisasi murni merupakan bagian formalitas estetika tanpa fungsi mental"],
            a: 0
          },
          {
            q: "Seorang pasien dengan stres pasca-trauma (PTSD) merasa tidak nyaman saat diminta menutup mata saat latihan napas. Tindakan analisis koping terbaik adalah...",
            o: ["Memaksa pasien tetap menutup mata demi hasil meditasi maksimal", "Membolehkan pasien membuka mata dan memfokuskan pandangan pada satu titik netral di ruangan saat berlatih", "Membatalkan seluruh sesi terapi pernapasan bagi pasien tersebut", "Memindahkan latihan ke ruangan gelap total agar mata tidak lelah"],
            a: 1
          },
          {
            q: "Bagaimana latihan pernapasan dalam secara teratur mempengaruhi variabilitas detak jantung (Heart Rate Variability / HRV)?",
            o: ["Menurunkan HRV sehingga detak jantung menjadi monoton seperti robot", "Meningkatkan HRV yang mengindikasikan kemampuan adaptasi sistem saraf otonom yang lebih baik terhadap stres", "HRV menjadi tidak terukur akibat gangguan sinyal jantung", "HRV menurun drastis hanya pada kelompok usia lanjut"],
            a: 1
          },
          {
            q: "Mengapa bernapas melalui hidung (nasal breathing) jauh lebih direkomendasikan daripada melalui mulut saat menarik napas dalam?",
            o: ["Hidung memiliki filter alami, menghangatkan dan melembapkan udara, serta memicu pelepasan Nitric Oxide yang melebarkan pembuluh darah", "Nasal breathing membatasi volume udara hingga setengah kapasitas normal", "Hidung langsung menyalurkan udara ke sistem pencernaan untuk meredakan kembung", "Bernapas lewat hidung tidak memerlukan energi kontraksi otot wajah"],
            a: 0
          },
          {
            q: "Seorang pemula merasa dadanya tegang saat mencoba teknik napas 4-7-8. Berdasarkan analisis postur dan teknik, kesalahan umum apa yang mungkin terjadi?",
            o: ["Ia menggunakan pernapasan dada yang dangkal dan mengangkat bahu, bukan pernapasan diafragma yang santai", "Ia menghirup udara terlalu sedikit sehingga paru-parunya mengempis", "Ia tidak mengencangkan otot leher dengan maksimal selama menahan napas", "Ia melakukan latihan di dekat tanaman hijau pada pagi hari"],
            a: 0
          },
          {
            q: "Manakah hipotesis yang paling menjelaskan hubungan antara pola napas lambat dengan penurunan aktivitas di amigdala (pusat emosi takut)?",
            o: ["Pola napas lambat mengirimkan sinyal umpan balik sensorik ke otak bahwa tubuh berada dalam kondisi aman, sehingga menurunkan alarm amigdala", "Napas lambat menonaktifkan suplai nutrisi ke amigdala secara permanen", "Amigdala tidak merespons perubahan pola napas melainkan murni faktor genetik", "Napas lambat memaksa sel otak mengalami hibernasi parsial"],
            a: 0
          },
          {
            q: "Apa dampak fisiologis dari teknik pernapasan 'alternating nostril breathing' (Nadi Shodhana) terhadap fungsi belahan otak kanan dan kiri?",
            o: ["Membantu menyeimbangkan aktivitas hemisfer otak kiri (logis) dan kanan (kreatif) melalui stimulasi saraf penciuman dan aliran udara bilateral", "Mematikan fungsi kognitif logika agar emosi mengalir tanpa kendali", "Membuat salah satu lubang hidung mengalami penyumbatan permanen", "Meningkatkan ketajaman penglihatan pada mata sebelah kanan saja"],
            a: 0
          },
          {
            q: "Bila seseorang menderita hipertensi, mengapa teknik hembusan napas yang diperpanjang (extended exhalation) sangat disarankan?",
            o: ["Karena hembusan napas yang panjang merangsang reseptor regangan paru yang memicu penurunan tekanan darah secara refleks", "Karena menahan air di dalam pembuluh darah agar tidak terjadi dehidrasi", "Hembusan napas panjang menaikkan kadar natrium dalam darah", "Tidak ada pengaruh klinis apa pun bagi penderita hipertensi"],
            a: 0
          },
          {
            q: "Mengapa latihan napas diafragma disarankan dilakukan minimal 5-10 menit setiap sesi untuk mendapatkan efek terapeutik?",
            o: ["Waktu tersebut diperlukan agar sistem saraf otonom bertransisi sepenuhnya dari dominasi simpatis ke parasimpatis", "Untuk memastikan semua makanan di lambung tercerna dengan sempurna", "Agar suhu tubuh meningkat hingga menyamai suhu ruangan", "Waktu tersebut adalah batas ketahanan rata-rata otot diafragma"],
            a: 0
          },
          {
            q: "Bagaimana cara mengevaluasi keberhasilan suatu sesi latihan pernapasan secara objektif mandiri?",
            o: ["Dengan mengukur penurunan frekuensi napas per menit, penurunan detak jantung, dan peningkatan rasa tenang yang dirasakan", "Dengan menghitung berapa kali bersin setelah latihan selesai", "Dengan mengamati perubahan warna kulit telapak tangan menjadi merah menyala", "Keberhasilan hanya bisa dievaluasi menggunakan alat pemindai MRI rumah sakit"],
            a: 0
          }
        ],
        'Tidur': [
          {
            q: "Seorang mahasiswa sering begadang untuk belajar, lalu tidur 10 jam di hari Sabtu-Minggu untuk 'membayar utang tidur'. Analisis efektivitas metode ini menunjukkan...",
            o: ["Sangat efektif karena total jam tidur mingguan terpenuhi secara akumulatif", "Kurang efektif karena tidak dapat memulihkan gangguan ritme sirkadian dan defisit kognitif jangka pendek yang sudah terjadi", "Sangat dianjurkan oleh ahli saraf untuk menjaga elastisitas memori", "Dapat memicu regenerasi sel saraf otak dua kali lebih cepat"],
            a: 1
          },
          {
            q: "Mengapa paparan cahaya biru (blue light) dari layar gawai 1 jam sebelum tidur dapat merusak arsitektur tidur seseorang? Berdasarkan analisis hormonal...",
            o: ["Cahaya biru menghambat kelenjar pineal memproduksi melatonin, hormon yang memberi sinyal tubuh untuk tidur", "Cahaya biru mempercepat sekresi insulin yang memicu rasa lapar tengah malam", "Cahaya biru menghancurkan molekul serotonin di retina mata secara langsung", "Cahaya biru memicu penurunan suhu tubuh secara ekstrem yang mencegah tidur nyenyak"],
            a: 0
          },
          {
            q: "Seseorang mengalami insomnia dan memilih berbaring di tempat tidur sambil bermain gawai meskipun tidak bisa tidur selama berjam-jam. Bagaimana analisis psikologis perilaku ini?",
            o: ["Perilaku tersebut baik untuk melatih kesabaran mental menunggu kantuk", "Perilaku ini menciptakan asosiasi kognitif negatif bahwa tempat tidur adalah tempat frustrasi dan terjaga, memperburuk insomnia", "Gawai membantu melepaskan hormon dopamin yang menenangkan otot leher", "Tempat tidur adalah tempat terbaik untuk memproses semua kecemasan kerjaan"],
            a: 1
          },
          {
            q: "Evaluasi peran fase tidur 'Deep Sleep' (Non-REM Tahap 3) terhadap kesehatan fisik menunjukkan bahwa pada fase ini terjadi...",
            o: ["Mimpi kreatif yang memecahkan masalah matematika rumit", "Pelepasan hormon pertumbuhan untuk perbaikan jaringan sel, detoksifikasi otak (sistem glimfatik), dan pemulihan energi fisik", "Konsolidasi ingatan emosional masa lalu tanpa perbaikan jaringan tubuh", "Aktivitas motorik mata yang sangat cepat untuk melatih otot kornea"],
            a: 1
          },
          {
            q: "Seseorang meminum alkohol agar bisa tidur lebih cepat. Bagaimana analisis dampak alkohol terhadap kualitas tidur malamnya?",
            o: ["Alkohol meningkatkan durasi fase REM tidur secara signifikan sehingga mimpi terasa indah", "Alkohol membantu tidur lebih cepat tetapi merusak arsitektur tidur, menekan fase REM, dan memicu terjaga di paruh kedua malam", "Alkohol adalah suplemen tidur alami terbaik tanpa efek samping jangka panjang", "Alkohol menstabilkan detak jantung selama fase deep sleep"],
            a: 1
          },
          {
            q: "Mengapa suhu ruangan yang sejuk (sekitar 18-22 derajat Celcius) secara biologis mempermudah transisi tubuh ke fase tidur?",
            o: ["Karena tubuh perlu menurunkan suhu inti (core temperature) sekitar 1 derajat Celcius untuk memicu sinyal tidur", "Karena suhu dingin membunuh bakteri penyebab mimpi buruk di bantal", "Suhu sejuk mencegah terjadinya kontraksi diafragma saat mendengkur", "Suhu dingin mempercepat pembekuan sel lemak untuk energi cadangan"],
            a: 0
          },
          {
            q: "Dalam analisis siklus tidur manusia yang berlangsung sekitar 90 menit, apa yang terjadi jika seseorang dibangunkan di tengah fase Deep Sleep?",
            o: ["Ia akan terbangun dengan segar karena energi fisik telah terisi penuh", "Ia akan mengalami inersia tidur (sleep inertia) berupa rasa linglung, lemas, dan pusing yang hebat saat bangun", "Ia akan langsung lupa ingatan jangka pendek mengenai nama dirinya", "Tidak ada dampak apa pun karena otak langsung menyesuaikan diri"],
            a: 1
          },
          {
            q: "Bagaimana kafein mempengaruhi rasa kantuk berdasarkan interaksinya dengan reseptor adenosin di otak?",
            o: ["Kafein memproduksi zat adenosin baru yang membuat otak segar", "Kafein memblokir reseptor adenosin sehingga otak tidak mendeteksi akumulasi 'tekanan tidur' (sleep pressure), padahal adenosin tetap menumpuk", "Kafein menghancurkan molekul adenosin secara kimiawi", "Kafein menurunkan sensitivitas indra pendengaran terhadap kebisingan"],
            a: 1
          },
          {
            q: "Seorang pekerja shift malam harus tidur pada siang hari. Strategi modifikasi lingkungan apa yang paling logis untuk menjaga kualitas tidurnya?",
            o: ["Menggunakan tirai blackout untuk memblokir cahaya matahari total dan menggunakan white noise untuk meredam kebisingan siang hari", "Membuka jendela kamar lebar-lebar agar sirkulasi udara luar masuk optimal", "Menyalakan televisi dengan volume keras sebagai suara latar penenang", "Tidur menggunakan pakaian tebal dan selimut wol rangkap tiga"],
            a: 0
          },
          {
            q: "Mengapa konsolidasi memori jangka panjang sangat bergantung pada kualitas fase tidur REM (Rapid Eye Movement)? Analisis neurosains menunjukkan...",
            o: ["Sel otak beristirahat total tanpa aktivitas listrik pada fase REM", "Pada fase REM terjadi integrasi informasi baru dengan jaringan memori yang ada dan pemrosesan emosional dari kejadian siang hari", "Fase REM menyaring racun dari makanan yang dikonsumsi sebelum tidur", "Fase REM menghentikan proses pelupa bawaan pada hipokampus"],
            a: 1
          },
          {
            q: "Manakah perilaku sleep hygiene yang paling tepat disarankan untuk seseorang yang mengalami kesulitan memulai tidur (onset insomnia)?",
            o: ["Membaca buku fisik yang santai di bawah cahaya hangat redup di luar tempat tidur, dan baru kembali ke kasur saat merasa benar-benar mengantuk", "Melakukan olahraga angkat beban berat 15 menit sebelum tidur di kamar", "Makan malam dengan porsi besar kaya karbohidrat sesaat sebelum tidur", "Mencoba tidur pada jam yang sangat acak setiap harinya"],
            a: 0
          },
          {
            q: "Seseorang mengalami 'Sleep Paralysis' (ketindihan) saat terbangun. Analisis keadaan neurofisiologis yang mendasari fenomena ini adalah...",
            o: ["Adanya makhluk halus yang menekan saraf dada secara mekanis", "Ketidaksinkronan transisi fase tidur: kesadaran otak sudah terbangun namun otot tubuh masih dalam fase kelumpuhan REM (atonia)", "Kekurangan asupan zat besi dalam sel darah merah secara akut", "Akibat dari mimpi buruk yang terlalu nyata hingga merusak saraf motorik"],
            a: 1
          },
          {
            q: "Mengapa penderita 'Sleep Apnea' (henti napas saat tidur) sering kali merasa sangat lelah di siang hari meskipun tidur selama 8 jam?",
            o: ["Karena mereka terlalu banyak bermimpi buruk yang menguras energi mental", "Karena henti napas memicu terjaga singkat (micro-arousals) berulang kali untuk bernapas, merusak kontinuitas tidur nyenyak", "Karena mereka menggunakan energi perut berlebih untuk mendengkur keras", "Karena kadar oksigen dalam darah mereka terlalu tinggi selama tidur"],
            a: 1
          },
          {
            q: "Bagaimana hubungan antara kurang tidur kronis dengan peningkatan risiko obesitas dan diabetes tipe 2? Analisis metabolik menunjukkan...",
            o: ["Kurang tidur menurunkan nafsu makan secara ekstrem sehingga tubuh lemas", "Kurang tidur mengacaukan hormon ghrelin (meningkat) dan leptin (menurun), meningkatkan nafsu makan, serta menurunkan sensitivitas insulin", "Kurang tidur mempercepat pembakaran kalori di malam hari", "Kurang tidur tidak memiliki korelasi metabolik sama sekali"],
            a: 1
          },
          {
            q: "Seorang anak remaja mengalami perubahan ritme sirkadian menjadi 'night owl'. Analisis perkembangan yang mendasari hal ini adalah...",
            o: ["Kerusakan fungsi otak akibat radiasi gawai modern", "Pola sirkadian remaja secara biologis mengalami pergeseran fase ke arah lebih lambat (delayed sleep phase) sekitar 2 jam selama pubertas", "Sifat malas bawaan yang dipengaruhi oleh lingkungan pertemanan", "Kelebihan hormon melatonin pada pagi hari"],
            a: 1
          },
          {
            q: "Seseorang ingin mencoba 'Power Nap' di siang hari. Berapakah durasi terbaik yang disarankan agar ia tidak terbangun dalam kondisi linglung?",
            o: ["15-20 menit, agar otak hanya memasuki fase tidur ringan tanpa masuk ke deep sleep yang memicu inersia tidur", "60-70 menit, agar bisa bermimpi kreatif secara lengkap", "Bebas, minimal 2 jam agar energi pulih seutuhnya", "Kurang dari 5 menit karena lebih dari itu merusak fokus sore"],
            a: 0
          },
          {
            q: "Mengapa paparan sinar matahari pagi (segera setelah bangun tidur) sangat penting untuk kesehatan tidur malam berikutnya?",
            o: ["Matahari pagi meningkatkan suhu kulit luar untuk membakar kalori", "Sinar matahari menekan sekresi melatonin saat itu juga dan mengatur ulang jam biologis sirkadian untuk mulai memproduksi melatonin sekitar 14 jam kemudian", "Matahari pagi mensterilkan mata dari debu tidur", "Sinar matahari langsung diserap oleh paru-paru sebagai energi murni"],
            a: 1
          },
          {
            q: "Seseorang selalu mencemaskan pekerjaannya saat berada di tempat tidur. Metode 'Worry Time' menyarankan tindakan...",
            o: ["Menjadwalkan 15 menit khusus di sore hari di luar kamar untuk menulis semua kecemasan dan solusinya, agar otak tidak memprosesnya di kasur", "Memikirkan masalah tersebut berulang-ulang sampai larut malam", "Menulis kecemasan di dinding kamar agar selalu teringat sebelum tidur", "Mengonsumsi obat penenang tanpa resep setiap kali cemas menyerang"],
            a: 0
          },
          {
            q: "Bagaimana cara kerja terapi kognitif perilaku khusus insomnia (CBT-I) sebagai terapi utama jangka panjang?",
            o: ["Dengan membatasi waktu di tempat tidur, menghilangkan kebiasaan buruk terkait tidur, dan merestrukturisasi kecemasan akan kurang tidur", "Murni mengandalkan terapi musik klasik selama tidur tanpa perubahan perilaku", "Menggunakan metode hipnosis untuk memprogram ulang memori tidur pasien", "Mewajibkan pasien melakukan yoga ekstrem selama 4 jam per hari"],
            a: 0
          },
          {
            q: "Manakah indikator paling valid untuk menilai apakah seseorang telah mendapatkan kualitas tidur yang cukup secara mandiri?",
            o: ["Terbangun tanpa alarm pada waktu yang hampir sama setiap hari, merasa segar dan fokus terjaga sepanjang siang tanpa bergantung pada kafein", "Mengukur panjang mimpi yang dialami semalam menggunakan aplikasi ponsel", "Berapa kali ia mendengkur dengan keras selama tidur malam", "Perasaan lapar yang luar biasa sesaat setelah bangun tidur"],
            a: 0
          }
        ],
        'Self-care': [
          {
            q: "Rani merasa bersalah setiap kali meluangkan waktu 1 jam untuk hobinya karena merasa mengabaikan pekerjaan kantor. Bagaimana analisis psikologis yang tepat mengenai konsep self-care Rani?",
            o: ["Rani benar, self-care adalah bentuk keegoisan yang merugikan produktivitas jangka panjang", "Rani mengalami distorsi kognitif; self-care yang tepat adalah investasi kesehatan mental yang mencegah burnout dan meningkatkan kualitas kerja", "Rani harus mengundurkan diri dari pekerjaannya agar bisa self-care sepenuhnya", "Self-care Rani tidak berguna karena hobi tidak menghasilkan uang"],
            a: 1
          },
          {
            q: "Seseorang menerapkan self-care dengan cara 'retail therapy' (belanja berlebihan secara impulsif) setiap kali merasa stres. Apa analisis dampak dari perilaku koping ini?",
            o: ["Sangat adaptif karena memberikan kebahagiaan sejati yang bertahan seumur hidup", "Maladaptif karena hanya memberikan lonjakan dopamin sesaat, tidak menyelesaikan akar stresor, dan berisiko menciptakan stres finansial baru", "Membantu menstabilkan hormon kortisol secara permanen", "Membuktikan bahwa ia memiliki harga diri yang sangat tinggi"],
            a: 1
          },
          {
            q: "Mengapa menetapkan batasan diri (personal boundaries) seperti berkata 'tidak' pada tugas tambahan yang melebihi kapasitas dianggap sebagai bentuk self-care?",
            o: ["Karena itu menunjukkan kesombongan profesi yang disegani rekan kerja", "Karena melindungi energi mental dan fisik dari kelelahan ekstrem (burnout) serta menjaga kualitas pekerjaan yang ada", "Karena mengurangi waktu interaksi sosial yang membosankan", "Karena mempermudah kita untuk mendapatkan promosi jabatan secara instan"],
            a: 1
          },
          {
            q: "Dalam konsep self-compassion oleh Kristin Neff, ketika kita mengalami kegagalan, tindakan self-care kognitif yang paling tepat adalah...",
            o: ["Mengkritik diri sendiri dengan keras agar tidak mengulangi kesalahan", "Memahami bahwa kegagalan adalah bagian dari pengalaman manusia bersama (common humanity) dan memperlakukan diri dengan kebaikan", "Mengabaikan kegagalan tersebut seolah-olah tidak pernah terjadi sama sekali", "Menyalahkan orang lain atas situasi buruk yang menimpa kita"],
            a: 1
          },
          {
            q: "Bandingkan 'self-care fisik' dengan 'self-care emosional'. Manakah contoh self-care emosional yang paling objektif dan berdampak mendalam?",
            o: ["Mandi air hangat dengan busa melimpah selama 2 jam", "Mengizinkan diri merasakan dan memproses emosi negatif tanpa penghakiman melalui penulisan jurnal ekspresif", "Mengonsumsi makanan manis kesukaan dalam jumlah besar", "Melakukan lari maraton sejauh 10 kilometer di siang hari"],
            a: 1
          },
          {
            q: "Mengapa praktik bersyukur (gratitude journaling) secara ilmiah terbukti meningkatkan kesejahteraan mental? Analisis neurosains menunjukkan...",
            o: ["Menulis rasa syukur mengubah struktur kimia makanan yang kita konsumsi", "Membantu melatih otak untuk fokus pada aspek positif kehidupan, memicu pelepasan dopamin dan serotonin, serta menurunkan bias negatif bawaan", "Gratitude journaling menghapus ingatan traumatis masa lalu secara ajaib", "Mengurangi kebutuhan sel darah putih untuk melawan infeksi bakteri"],
            a: 1
          },
          {
            q: "Seorang profesional muda merasa sangat lelah secara emosional karena terus-menerus terhubung dengan berita buruk di media sosial. Self-care apa yang paling mendesak dianalisis untuknya?",
            o: ["Melakukan digital detox (membatasi waktu layar dan menonaktifkan notifikasi berita) untuk memberi ruang istirahat bagi stimulasi sensorik", "Membaca lebih banyak komentar perdebatan untuk melatih kesabaran", "Membeli gawai baru dengan layar yang lebih ramah mata", "Mengonsumsi suplemen vitamin otak dosis tinggi"],
            a: 0
          },
          {
            q: "Manakah hipotesis yang paling menjelaskan mengapa 'mindfulness' (kesadaran penuh saat ini) dikategorikan sebagai self-care mental?",
            o: ["Mindfulness mengajarkan kita untuk meramal masa depan dengan lebih akurat", "Mindfulness melatih kapasitas kognitif untuk mengamati pikiran tanpa reaksi emosional berlebih, menurunkan reaktivitas stres amigdala", "Mindfulness menghentikan seluruh proses berpikir logis manusia", "Mindfulness mempercepat proses penuaan sel kulit luar secara alami"],
            a: 1
          },
          {
            q: "Seseorang mendefinisikan self-care sebagai 'menghindari semua konflik dengan orang lain'. Bagaimana analisis Anda terhadap definisi ini?",
            o: ["Definisi yang sangat baik demi kedamaian hidup abadi", "Kurang tepat karena menghindari konflik secara pasif sering kali mengorbankan kebutuhan diri sendiri, self-care yang sehat melibatkan komunikasi asertif", "Menghindari konflik membuktikan tingkat spiritual yang sangat tinggi", "Konflik adalah hal ilegal dalam kesehatan mental"],
            a: 1
          },
          {
            q: "Dari analisis kebutuhan dasar, mengapa tidur yang cukup dikategorikan sebagai fondasi non-negosiasi dari self-care?",
            o: ["Karena kurang tidur secara drastis menurunkan kapasitas regulasi emosi di otak depan (prefrontal cortex), membuat teknik self-care lain tidak efektif", "Tidur adalah satu-satunya aktivitas self-care yang gratis", "Tidur melatih kekuatan memori motorik jari kaki", "Tidur mencegah tubuh menghasilkan keringat berbau asam"],
            a: 0
          },
          {
            q: "Seorang ibu rumah tangga merasa tidak memiliki waktu untuk self-care karena sibuk mengurus anak. Solusi analisis koping mikro-self-care yang paling logis adalah...",
            o: ["Menunggu anak-anak tumbuh dewasa terlebih dahulu sebelum mulai self-care", "Mengintegrasikan momen kecil self-care (seperti bernapas dalam 3 menit dengan sadar saat minum teh pagi) ke dalam rutinitas harian", "Meninggalkan semua pekerjaan rumah tangga selama seminggu penuh", "Meminta tetangga mengasuh anak tanpa imbalan apa pun"],
            a: 1
          },
          {
            q: "Mengapa nutrisi seimbang diklasifikasikan sebagai self-care biologis yang mempengaruhi suasana hati?",
            o: ["Karena sekitar 90% reseptor serotonin (hormon bahagia) terletak di usus, sehingga kesehatan pencernaan berdampak langsung pada mood", "Nutrisi seimbang langsung mengubah warna iris mata menjadi lebih cerah", "Makanan sehat memblokir semua polusi udara yang masuk lewat hidung", "Nutrisi seimbang mencegah terjadinya mimpi buruk saat tidur siang"],
            a: 0
          },
          {
            q: "Seseorang merasa cemas setiap kali tidak produktif. Untuk merestrukturisasi pola pikir ini sebagai self-care mental, ia harus memahami bahwa...",
            o: ["Istirahat bukan merupakan hadiah setelah bekerja, melainkan prasyarat biologis agar fungsi kognitif dapat bekerja dengan baik", "Ia memang harus terus bekerja tanpa henti agar tidak cemas", "Produktivitas adalah satu-satunya indikator harga diri manusia", "Kecemasan adalah tanda bahwa ia kurang giat berbisnis"],
            a: 0
          },
          {
            q: "Manakah bentuk self-care spiritual yang paling inklusif dan tidak terbatas pada ritual keagamaan tertentu?",
            o: ["Meluangkan waktu di alam terbuka untuk merefleksikan nilai-nilai hidup, koneksi mendalam dengan semesta, dan tujuan keberadaan diri", "Membaca buku biografi tokoh politik terkenal selama 5 jam", "Menghafal nama-nama pulau di seluruh wilayah Indonesia", "Melakukan meditasi ekstrem menatap matahari siang tanpa berkedip"],
            a: 0
          },
          {
            q: "Bagaimana cara mengevaluasi apakah suatu aktivitas self-care yang kita pilih benar-benar efektif meremajakan energi kita?",
            o: ["Dengan membandingkan tingkat kedamaian, kejernihan mental, dan kesiapan emosional sebelum dan sesudah melakukan aktivitas tersebut", "Dengan menghitung berapa banyak pujian dari teman di media sosial tentang aktivitas tersebut", "Berdasarkan seberapa mahal biaya yang dikeluarkan untuk aktivitas tersebut", "Melihat perubahan berat badan yang turun drastis secara instan"],
            a: 0
          },
          {
            q: "Seorang karyawan merasa cemas saat mengambil cuti tahunan untuk self-care karena takut dianggap malas oleh tim. Analisis distorsi kognitif karyawan tersebut menunjukkan...",
            o: ["Pikiran 'all-or-nothing' dan overgeneralization mengenai persepsi tim terhadap loyalitas kerjanya", "Loyalitas kerja memang diukur dari tidak pernah mengambil cuti", "Cuti adalah tindakan pelanggaran etika profesional tingkat tinggi", "Rasa cemasnya membuktikan ia tidak cocok bekerja di kantoran"],
            a: 0
          },
          {
            q: "Mengapa merapikan ruang fisik tempat tinggal (decluttering) dianalisis memiliki efek terapeutik bagi pikiran?",
            o: ["Decluttering meminimalkan stimulasi visual yang berantakan, mengurangi beban kognitif berlebih pada otak untuk memproses lingkungan", "Ruang yang rapi memproduksi oksigen murni dalam jumlah tak terbatas", "Merapikan barang membakar kalori setara dengan olahraga lari cepat", "Barang yang berantakan memancarkan gelombang radiasi elektromagnetik cemas"],
            a: 0
          },
          {
            q: "Dalam konteks regulasi diri, self-care yang sehat harus membedakan antara 'self-soothing' (menenangkan diri instan) dan 'self-care jangka panjang'. Manakah contoh self-care jangka panjang?",
            o: ["Menyelesaikan masalah keuangan keluarga dengan membuat anggaran ketat dan realistis, meskipun terasa tidak nyaman saat ini", "Menonton serial film favorit selama 12 jam berturut-turut tanpa jeda", "Membeli pakaian mahal menggunakan kartu kredit melebihi limit", "Mengonsumsi makanan cepat saji porsi jumbo untuk merayakan kelulusan"],
            a: 0
          },
          {
            q: "Mengapa memiliki jaringan dukungan sosial (social support) dikategorikan sebagai self-care relasional yang penting?",
            o: ["Karena interaksi hangat dengan orang terpercaya memicu pelepasan hormon oksitosin yang menurunkan stres fisik secara sistematis", "Dukungan sosial memastikan ada orang yang bisa dipinjam uangnya saat darurat", "Agar memiliki teman untuk diajak bergosip tentang kehidupan rekan kerja", "Sosialisasi mencegah terjadinya penurunan daya dengar telinga luar"],
            a: 0
          },
          {
            q: "Seseorang ingin menyusun rencana self-care mingguan yang berkelanjutan. Langkah awal terbaik yang harus dianalisis adalah...",
            o: ["Mengidentifikasi kebutuhan area kehidupan yang paling kering (fisik, emosional, mental, sosial) dan menjadwalkan tindakan kecil yang realistis", "Meniru seluruh rutinitas self-care milik selebritas terkenal di internet", "Membeli semua perlengkapan olahraga mahal yang tersedia di toko terdekat", "Mengosongkan jadwal kerja sebulan penuh untuk fokus meditasi"],
            a: 0
          }
        ],
        'Stres': [
          {
            q: "Seorang manajer proyek mulai merasa sinis terhadap pekerjaannya, sering terlambat, dan merasa tidak kompeten meskipun prestasinya baik. Analisis fase stres menunjukkan ia mengalami...",
            o: ["Stres situasional akut yang akan hilang dalam 2 hari", "Burnout (kejenuhan kerja ekstrem) akibat stres kerja kronis yang tidak dikelola dengan baik", "Gangguan kepribadian antisosial yang baru muncul", "Penurunan kemampuan intelektual akibat faktor usia biologis"],
            a: 1
          },
          {
            q: "Bagaimana hormon kortisol yang dilepaskan secara kronis akibat stres terus-menerus mempengaruhi sistem kekebalan tubuh manusia?",
            o: ["Meningkatkan produksi sel darah putih untuk melawan virus", "Menekan respons imun tubuh, membuat seseorang lebih rentan terhadap infeksi dan memperlambat proses penyembuhan", "Mengubah struktur DNA sel darah secara acak dan berbahaya", "Meningkatkan kemampuan detoksifikasi racun di organ ginjal secara alami"],
            a: 1
          },
          {
            q: "Seseorang menggunakan strategi 'Emotion-focused coping' (seperti meditasi) untuk menghadapi atasan yang abusive secara verbal setiap hari. Mengapa strategi ini kurang tepat sebagai solusi tunggal jangka panjang?",
            o: ["Karena meditasi merusak kemampuan analisis verbal otak depan", "Karena emosi tidak boleh dikelola saat bekerja profesional", "Karena teknik ini tidak menyelesaikan akar masalah struktural; ia perlu 'Problem-focused coping' seperti berdiskusi dengan HRD atau mencari pekerjaan baru", "Karena merangsang hormon adrenalin yang membuat jantung semakin berdebar"],
            a: 2
          },
          {
            q: "Mengapa stres akut (eustress) dalam tingkat sedang terkadang dianggap bermanfaat bagi performa kerja? Analisis psikologis menunjukkan...",
            o: ["Eustress mematikan rasa sakit fisik secara sementara", "Eustress meningkatkan fokus kognitif, motivasi, dan kewaspadaan melalui pelepasan adrenalin terkontrol untuk menyelesaikan tantangan", "Eustress mencegah terjadinya penuaan dini pada sel otak besar", "Eustress membuat seseorang kebal terhadap kritik eksternal"],
            a: 1
          },
          {
            q: "Seseorang mengalami stres berat dan melampiaskannya dengan makan makanan tinggi gula dan lemak secara berlebihan (stress eating). Analisis biologis perilaku ini adalah...",
            o: ["Otak mencari cara instan menurunkan hormon kortisol dengan memicu pelepasan dopamin lewat makanan lezat, namun merugikan kesehatan jangka panjang", "Stress eating adalah mekanisme pembakaran kalori tercepat saat panik", "Makanan manis meningkatkan asupan oksigen ke otak secara instan", "Stres membuat sistem pencernaan bekerja sepuluh kali lipat lebih lambat"],
            a: 0
          },
          {
            q: "Bandingkan respons stres 'Fight, Flight, Freeze, Fawn'. Perilaku 'Fawn' dalam stres relasional ditandai dengan...",
            o: ["Menyerang orang lain secara verbal untuk mempertahankan harga diri", "Menghindari perdebatan dengan melarikan diri dari rumah", "Mencoba menyenangkan pelaku stres secara berlebihan (people-pleasing) untuk menghindari konflik dan merasa aman", "Tubuh terasa kaku dan tidak mampu berkata-kata di depan umum"],
            a: 2
          },
          {
            q: "Seorang guru merasa kewalahan dengan beban administrasi sekolah. Manakah tindakan koping berbasis 'Problem-focused' yang paling taktis dianalisis?",
            o: ["Melakukan yoga relaksasi selama 1 jam setiap malam sebelum tidur", "Mendiskusikan pembagian tugas administrasi dengan kepala sekolah atau menggunakan aplikasi efisiensi dokumen untuk menghemat waktu kerja", "Mengabaikan tugas administrasi tersebut dan menerima konsekuensi hukuman", "Mengeluh secara konstan kepada rekan sejawat di ruang guru"],
            a: 1
          },
          {
            q: "Mengapa teknik relaksasi otot progresif (Progressive Muscle Relaxation) dinilai sangat efektif untuk meredakan ketegangan stres emosional?",
            o: ["Karena merentangkan pembuluh darah besar secara paksa", "Karena melatih kesadaran fisik untuk membedakan kondisi otot tegang dan rileks, yang secara refleks mengirimkan sinyal tenang ke sistem saraf pusat", "Membakar lemak otot secara instan tanpa perlu diet ketat", "Menghilangkan asam urat dari sendi-sendi jari kaki"],
            a: 1
          },
          {
            q: "Seorang pasien menunjukkan gejala stres berupa maag kronis, sakit kepala tegang, dan nyeri punggung bawah. Pemeriksaan medis tidak menunjukkan kelainan patologis organ. Kondisi ini secara psikofisiologis dianalisis sebagai...",
            o: ["Penyakit imajiner yang dibuat-buat oleh pasien untuk mencari perhatian", "Gangguan somatoform / manifestasi fisik dari stres emosional kronis (psikosomatis) melalui jalur saraf otonom", "Keracunan makanan ringan yang berlangsung terus-menerus", "Penurunan massa otot akibat kurang tidur siang"],
            a: 1
          },
          {
            q: "Bagaimana teori 'Cognitive Appraisal' oleh Lazarus menjelaskan mengapa dua orang menghadapi kemacetan jalan raya yang sama dengan tingkat stres yang sangat berbeda?",
            o: ["Karena perbedaan kapasitas volume paru-paru masing-masing orang", "Stres tidak ditentukan oleh situasi objektif, melainkan oleh penilaian kognitif individu terhadap situasi tersebut (ancaman vs tantangan) dan sumber daya koping mereka", "Orang yang lebih tua secara otomatis lebih tenang menghadapi stresor", "Kemacetan jalan raya hanya memicu stres pada pengemudi wanita"],
            a: 1
          },
          {
            q: "Mengapa menulis ekspresif (expressive writing) tentang kejadian traumatis atau stres selama 15 menit terbukti menurunkan tingkat stres fisik?",
            o: ["Menulis memaksa tangan membakar energi kalori cemas", "Membantu menata pikiran yang kacau menjadi narasi logis terstruktur, memfasilitasi pemrosesan emosional di prefrontal cortex", "Menghapus memori buruk dari hipokampus secara kimiawi", "Menulis ekspresif meningkatkan produksi hormon insulin"],
            a: 1
          },
          {
            q: "Seseorang mengalami stres kronis akibat lingkungan kerja yang kompetitif tidak sehat. Apa analisis dampak stres kronis ini terhadap sistem kardiovaskular?",
            o: ["Stres kronis melenturkan pembuluh darah untuk memperlancar aliran darah", "Pelepasan konstan katekolamin dan kortisol meningkatkan tekanan darah, mempercepat detak jantung, dan meningkatkan risiko pengerasan arteri (aterosklerosis)", "Stres kronis menurunkan risiko stroke karena jantung terlatih memompa cepat", "Menurunkan denyut nadi hingga batas minimal saat tidur"],
            a: 1
          },
          {
            q: "Manakah strategi restrukturisasi kognitif yang paling valid untuk mengubah stresor 'Saya harus melakukan presentasi ini dengan sempurna atau saya hancur' menjadi lebih adaptif?",
            o: ["'Presentasi ini tidak penting sama sekali, saya tidak peduli jika gagal'", "'Saya akan berusaha melakukan yang terbaik, dan jika ada kesalahan, itu adalah kesempatan belajar yang berharga'", "'Semua orang pasti menginginkan saya gagal dalam presentasi ini'", "'Saya harus minum obat penenang dosis tinggi agar tampil percaya diri'"],
            a: 1
          },
          {
            q: "Mengapa olahraga aerobik seperti lari santai atau bersepeda sangat efektif menurunkan stres emosional secara biologis?",
            o: ["Olahraga aerobik membakar seluruh pasokan gula dalam hati", "Memicu pelepasan endorfin (pereda nyeri alami) dan menurunkan kadar hormon stres tubuh seperti adrenalin dan kortisol", "Olahraga memaksa otak menonaktifkan seluruh sel memori cemas", "Meningkatkan kapasitas lambung untuk menampung air putih"],
            a: 1
          },
          {
            q: "Seorang mahasiswa merasa stres karena besok harus mengumpulkan skripsi yang belum selesai. Ia memilih membersihkan kamarnya hingga bersih mengkilap sepanjang malam. Perilaku ini dianalisis sebagai...",
            o: ["Problem-focused coping yang sangat produktif menyelesaikan skripsi", "Displacement (pengalihan energi stres ke aktivitas lain yang lebih mudah dikendalikan) sebagai bentuk penundaan cemas", "Mekanisme pertahanan diri yang membuktikan ia memiliki kepribadian higienis", "Gejala awal gangguan halusinasi visual"],
            a: 1
          },
          {
            q: "Bagaimana korelasi antara stres dengan kesehatan sistem pencernaan (Gut-Brain Axis)?",
            o: ["Stres mengaktifkan saraf simpatis yang menghambat pencernaan, mengurangi aliran darah ke usus, dan dapat mengacaukan mikrobioma usus", "Stres mempercepat pencernaan makanan hingga tiga kali lipat", "Stres tidak memiliki korelasi fisik dengan kesehatan lambung", "Sistem pencernaan memproduksi hormon kortisol untuk membantu usus"],
            a: 0
          },
          {
            q: "Seorang manajer sering meluapkan stres kerjanya dengan memarahi anggota keluarganya di rumah. Mekanisme pertahanan ego ego (ego defense mechanism) apa yang sedang ia lakukan?",
            o: ["Projection (proyeksi kesalahan diri ke orang lain)", "Displacement (pemindahan emosi dari objek stresor asli ke target pengganti yang lebih aman)", "Rationalization (pembenaran logis atas kesalahan perilaku)", "Sublimation (pengalihan energi negatif ke aktivitas positif berkelanjutan)"],
            a: 1
          },
          {
            q: "Mengapa teknik 'Stop, Breathe, Reflect, Choose' (SBRC) direkomendasikan saat kita terpapar stresor mendadak?",
            o: ["Teknik ini menghentikan denyut jantung secara refleks selama 10 detik", "Memutus reaksi otomatis amigdala yang reaktif, memberi waktu bagi prefrontal cortex untuk menganalisis respons terbaik yang rasional", "Membatalkan stimulus stresor luar secara magis", "SBRC menaikkan suhu tubuh untuk melawan rasa cemas dingin"],
            a: 1
          },
          {
            q: "Dari perspektif analisis kepribadian, mengapa kepribadian 'Tipe A' lebih rentan terhadap stres kronis dan gangguan jantung?",
            o: ["Karena mereka memiliki kebiasaan makan yang buruk secara genetik", "Karakteristik mereka yang kompetitif, berorientasi pencapaian tinggi, tidak sabar, dan memiliki permusuhan terpendam (hostility) yang memicu reaktivitas kardiovaskular tinggi", "Kepribadian Tipe A tidak menyukai interaksi dengan tenaga medis", "Mereka memiliki volume otak depan yang lebih kecil dari rata-rata"],
            a: 1
          },
          {
            q: "Seseorang ingin membangun resiliensi (ketahanan) jangka panjang terhadap stres lingkungan. Langkah berbasis kognitif yang paling mendasar adalah...",
            o: ["Menghilangkan semua masalah hidup secara permanen", "Mengembangkan 'Growth Mindset' (melihat tantangan sebagai kesempatan belajar), memperkuat dukungan sosial, dan menjaga rutinitas self-care", "Mengisolasikan diri dari pergaulan sosial yang kompetitif", "Mengonsumsi vitamin saraf setiap hari seumur hidup"],
            a: 1
          }
        ],
        'Relasi': [
          {
            q: "Adi selalu menyetujui semua permintaan temannya bahkan saat dia sangat sibuk, lalu merasa kesal secara diam-diam. Gaya komunikasi Adi diklasifikasikan sebagai...",
            o: ["Asertif, karena sangat mengutamakan kedamaian kelompok", "Pasif (Submisif), karena gagal mengekspresikan kebutuhan diri dan memprioritaskan orang lain secara berlebihan demi menghindari konflik", "Agresif, karena menyimpan kekesalan rahasia di dalam hatinya", "Pasif-Agresif, karena secara langsung menolak permintaan dengan kemarahan"],
            a: 1
          },
          {
            q: "Dalam perdebatan suami-istri, sang istri berkata: 'Kamu SELALU mengabaikan saya saat saya berbicara!'. Bagaimana analisis penggunaan kata 'selalu' (overgeneralization) ini terhadap dinamika komunikasi?",
            o: ["Sangat baik karena mempertegas poin kritik secara dramatis", "Merusak komunikasi karena merupakan tuduhan mutlak tak berdasar yang memaksa lawan bicara bersikap defensif daripada mendengarkan masalah inti", "Membantu suami mengingat semua kesalahan masa lalu secara logis", "Merupakan teknik komunikasi asertif tingkat tinggi"],
            a: 1
          },
          {
            q: "Manakah contoh respon 'I-Message' yang paling tepat untuk menggantikan kalimat tuduhan 'Kamu sangat tidak bertanggung jawab atas kebersihan rumah!'?",
            o: ["'Saya merasa lelah dan kewalahan ketika melihat rumah berantakan, bisakah kita membagi tugas merapikannya?'", "'Kamu membuat saya sangat marah karena sifat pemalas yang kamu miliki!'", "'Saya rasa semua orang di dunia ini akan setuju bahwa kamu sangat jorok'", "'Mengapa kamu tidak pernah belajar merapikan barang sejak kecil?'"],
            a: 0
          },
          {
            q: "Budi ingin mempraktikkan 'Active Listening' (mendengarkan aktif) saat temannya bercerita tentang masalah pribadinya. Langkah analitis terpenting adalah...",
            o: ["Langsung memotong pembicaraan untuk memberikan nasihat terbaik berdasarkan pengalaman pribadi", "Fokus mendengarkan tanpa menghakimi, melakukan refleksi perasaan ('Sepertinya kamu merasa sangat kecewa...'), dan menanyakan pertanyaan klarifikasi", "Mendengarkan sambil membalas pesan penting di gawai agar efisien", "Mengangguk-angguk cepat tanpa benar-benar memproses makna kata-katanya"],
            a: 1
          },
          {
            q: "Mengapa penetapan batas diri (boundaries) yang sehat sering kali memicu penolakan awal dari orang-orang terdekat? Secara psikososial hal ini terjadi karena...",
            o: ["Batas diri adalah tindakan ilegal dalam hubungan kekeluargaan", "Penetapan batas mengubah dinamika kenyamanan lama mereka yang terbiasa memanfaatkan ketidakmampuan kita untuk berkata 'tidak'", "Batas diri membuktikan bahwa kita tidak lagi menyayangi mereka", "Mereka mendeteksi adanya gangguan emosional dalam diri kita"],
            a: 1
          },
          {
            q: "Analisis perbedaan konflik yang sehat (konstruktif) dan konflik merusak (destruktif) menunjukkan bahwa konflik konstruktif...",
            o: ["Fokus pada penyelesaian masalah spesifik saat ini dengan saling menghargai tanpa menyerang karakter pribadi lawan bicara", "Menghindari perdebatan argumen secara total demi menjaga formalitas kesopanan luar", "Menggunakan sarkasme halus untuk menyampaikan pesan ketidakpuasan", "Mewajibkan salah satu pihak mengalah secara mutlak tanpa syarat"],
            a: 0
          },
          {
            q: "Seorang anak remaja merasa tidak dipahami oleh orang tuanya dan merespons dengan membanting pintu kamar setiap kali diajak bicara. Gaya relasi anak tersebut dianalisis sebagai...",
            o: ["Asertif non-verbal yang sangat efektif mengekspresikan kekecewaan", "Pasif-Agresif (stonewalling/menolak komunikasi terbuka secara bermusuhan indirect)", "Perilaku melarikan diri yang adaptif demi kesehatan mental remaja", "Respons rasional akibat kurangnya asupan nutrisi otak"],
            a: 1
          },
          {
            q: "Bagaimana 'Gottman's Four Horsemen' (Kritik, Defensif, Penghinaan, Stonewalling) memprediksi kegagalan suatu hubungan jangka panjang?",
            o: ["Kehadiran empat perilaku tersebut secara konstan merusak fondasi rasa aman emosional dan rasa saling menghargai dalam interaksi relasi", "Empat perilaku tersebut adalah bumbu wajib hubungan yang romantis", "Perilaku tersebut hanya berbahaya jika dilakukan oleh pihak pria saja", "Prediksi kegagalan murni didasarkan pada tingkat kecocokan zodiak pasangan"],
            a: 0
          },
          {
            q: "Ketika seseorang terus-menerus terjebak dalam hubungan yang abusif secara emosional (toxic relationship) namun sangat sulit melepaskan diri. Analisis trauma menunjukkan adanya...",
            o: ["Kecocokan kepribadian yang mendalam secara spiritual bawah sadar", "Trauma bonding (ikatan trauma akibat siklus kekerasan yang diselingi afeksi manis berulang kali)", "Kurangnya kecerdasan intelektual penderita dalam menganalisis bahaya fisik", "Sifat bawaan penderita yang memang menyukai penderitaan mental"],
            a: 1
          },
          {
            q: "Mengapa empati kognitif (perspective-taking) dianggap sebagai pilar resolusi konflik relasional?",
            o: ["Karena empati kognitif memaksa kita menyetujui semua argumen salah dari lawan bicara", "Karena membantu kita memahami dasar logis dan emosional di balik sudut pandang lawan bicara, meskipun kita tidak setuju dengan keputusan mereka", "Empati kognitif menonaktifkan memori jangka panjang tentang kesalahan masa lalu", "Empati kognitif mempercepat proses penyelesaian masalah secara sepihak"],
            a: 1
          },
          {
            q: "Seorang manajer sering menggunakan sindiran sarkastik dalam rapat untuk menegur kesalahan stafnya. Gaya komunikasi manajer tersebut dianalisis sebagai...",
            o: ["Asertif persuasif karena tidak langsung membentak staf di depan umum", "Pasif-Agresif (mengekspresikan agresi secara tidak langsung untuk menghindari konfrontasi jujur)", "Agresif murni yang sangat disarankan dalam kepemimpinan otoriter", "Komunikasi empati tingkat lanjut"],
            a: 1
          },
          {
            q: "Bagaimana cara merespons secara asertif ketika seseorang memotong pembicaraan Anda di tengah rapat penting?",
            o: ["Diam saja lalu cemberut sepanjang sisa waktu rapat", "Berkata dengan nada tenang namun tegas: 'Mohon maaf Budi, saya ingin menyelesaikan penjelasan poin ini terlebih dahulu, setelah itu saya sangat menghargai masukan Anda'", "Langsung berteriak menyuruh orang tersebut diam karena tidak sopan", "Meninggalkan ruang rapat secara mendadak sebagai tanda protes"],
            a: 1
          },
          {
            q: "Mengapa ketergantungan emosional yang berlebihan pada pasangan (codependency) berbahaya bagi kesehatan mental individu?",
            o: ["Karena codependency membuat harga diri individu murni ditentukan oleh validasi pasangan, merusak otonomi diri dan kapasitas regulasi emosi mandiri", "Codependency mempercepat terjadinya penurunan metabolisme tubuh", "Codependency membuat hubungan terlalu harmonis tanpa ada perdebatan logis", "Tidak ada bahaya klinis apa pun selama kedua pihak merasa bahagia"],
            a: 0
          },
          {
            q: "Dalam teori kelekatan (attachment theory), orang dewasa dengan 'Anxious Attachment Style' cenderung menunjukkan perilaku...",
            o: ["Sangat mandiri dan menghindari komitmen emosional yang mendalam", "Terus-menerus mencemaskan penolakan atau ditinggalkan oleh pasangan, serta membutuhkan validasi dan kedekatan konstan", "Sangat santai menghadapi konflik relasional tanpa beban pikiran", "Menolak berkomunikasi secara verbal dengan lawan jenis"],
            a: 1
          },
          {
            q: "Sebaliknya, individu dengan 'Avoidant Attachment Style' merespons kedekatan emosional intim dengan cara...",
            o: ["Sangat senang mengekspresikan kerentanan diri secara terbuka", "Menarik diri atau menciptakan jarak emosional ketika hubungan terasa terlalu dekat demi melindungi rasa otonomi diri dari ketakutan dikendalikan", "Meminta pernikahan instan dalam pertemuan pertama", "Menerima semua kritik pasangan tanpa melakukan pembelaan diri"],
            a: 1
          },
          {
            q: "Bagaimana cara melakukan 'Emotional Validation' (validasi emosi) yang tepat saat anak menangis karena mainannya rusak?",
            o: ["Berkata: 'Ah begitu saja menangis, cengeng sekali! Nanti beli lagi yang baru'", "'Mainanmu rusak ya, wajar sekali kamu merasa sedih karena itu mainan kesukaanmu. Ayah di sini menemani kamu'", "'Jangan menangis, tangisanmu membuat kepala Ayah pusing'", "Mengabaikan anak tersebut sampai ia berhenti menangis sendiri"],
            a: 1
          },
          {
            q: "Seorang istri merasa suaminya kurang memberikan perhatian. Ia memutuskan membalas dengan tidak menyiapkan makan malam tanpa penjelasan apa pun. Tindakan istri tersebut dianalisis sebagai...",
            o: ["Strategi asertif non-verbal yang sangat mendidik suami", "Tindakan pasif-agresif yang memperburuk masalah karena tidak mengomunikasikan kebutuhan emosionalnya secara langsung dan jujur", "Problem-focused coping yang sangat logis menyelesaikan akar masalah relasi", "Bentuk kemandirian finansial istri"],
            a: 1
          },
          {
            q: "Mengapa penting untuk menghindari melakukan diskusi penting/sensitif dengan pasangan saat salah satu pihak sedang lelah atau lapar (HALT: Hungry, Angry, Lonely, Tired)?",
            o: ["Karena kondisi fisik yang lelah menurunkan kapasitas kontrol emosi di otak depan, meningkatkan risiko reaksi impulsif reaktif agresif", "Karena makanan akan terasa hambar jika dimakan saat berdiskusi", "Membahas masalah saat lapar memicu penimbunan asam lambung kronis", "HALT adalah singkatan mistis yang tidak memiliki penjelasan ilmiah"],
            a: 0
          },
          {
            q: "Ketika teman dekat melakukan pengkhianatan kepercayaan, langkah analisis koping relasional awal yang paling adaptif adalah...",
            o: ["Membalas dendam dengan membongkar rahasia teman tersebut di media sosial", "Menarik diri sementara untuk memproses emosi kecewa, lalu melakukan diskusi klarifikasi asertif atau mengevaluasi kembali batasan kedekatan hubungan", "Berpura-pura seolah tidak terjadi apa-apa demi menjaga nama baik pertemanan", "Memutus komunikasi selamanya tanpa memberikan kesempatan penjelasan"],
            a: 1
          },
          {
            q: "Bagaimana cara membangun hubungan sosial yang sehat dan memuaskan berdasarkan prinsip timbal balik (reciprocity)?",
            o: ["Dengan selalu memberi bantuan tanpa batas sampai energi diri habis seutuhnya", "Mengembangkan relasi yang didasarkan pada keseimbangan memberi dan menerima dukungan, kejujuran emosional, batasan sehat, dan saling menghargai", "Menghitung secara rinci nilai finansial dari setiap bantuan yang kita berikan kepada teman", "Menuntut teman selalu memahami seluruh keinginan kita tanpa perlu kita sampaikan"],
            a: 1
          }
        ]
      };

      const seedQuizzes = [];
      for (const cat of categories) {
        const rawList = rawBank[cat];
        if (rawList) {
          rawList.forEach((item, index) => {
            seedQuizzes.push({
              pertanyaan: item.q,
              pilihan: item.o,
              jawaban: item.a,
              kategori: cat,
              level: 'C4',
              createdBy: 'system'
            });
          });
        }
      }

      await Quiz.insertMany(seedQuizzes);
      console.log(`✅ Seeding kuis selesai! Berhasil memasukkan ${seedQuizzes.length} soal.`);
    }

  } catch (err) {
    console.error('❌ Gagal menjalankan seeder database:', err);
  }
}

// ── JALANKAN SERVER ─────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`🚀 Server PulihKu berjalan di http://localhost:${PORT}`);
  console.log(`📡 API Mood   : http://localhost:${PORT}/api/mood`);
  console.log(`📡 API Jurnal : http://localhost:${PORT}/api/jurnal`);
});
