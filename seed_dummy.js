// ============================================================
// seed_dummy.js — Generator Data Dummy PulihKu
// Mengisi data Mood & Jurnal untuk akun "menyok" selama 14 hari
// (Minggu Ini & Minggu Lalu) untuk keperluan presentasi.
// ============================================================

const mongoose = require('mongoose');

const MONGO_URI = 'mongodb://127.0.0.1:27017/pulihku';

// Schema & Model
const userSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true },
  role: { type: String, default: 'user' }
});
const User = mongoose.model('User', userSchema);

const moodSchema = new mongoose.Schema({
  userId:    { type: String, required: true },
  tanggal:   { type: String, required: true },
  jam:       { type: String, default: '-' },
  mood:      { type: String, required: true },
  skor:      { type: Number, required: true },
  emosi:     { type: String, default: '' },
  tidur:     { type: Number, default: 0 },
  aktivitas: { type: String, default: '-' },
  catatan:   { type: String, default: '-' },
}, { timestamps: true });
const MoodEntry = mongoose.model('MoodEntry', moodSchema);

const jurnalSchema = new mongoose.Schema({
  userId:    { type: String, required: true },
  hari:      { type: Number, required: true },
  jam:       { type: String, default: '-' },
  bln:       { type: String, required: true },
  judul:     { type: String, required: true },
  preview:   { type: String, default: '' },
  mood:      { type: String, default: 'Tenang' },
  moodColor: { type: String, default: 'purple' },
}, { timestamps: true });
const Jurnal = mongoose.model('Jurnal', jurnalSchema);

async function runSeeder() {
  try {
    console.log('🔌 Menghubungkan ke MongoDB...');
    await mongoose.connect(MONGO_URI);
    console.log('✅ Terhubung ke database "pulihku"');

    // 1. Cari user "menyok"
    let user = await User.findOne({ username: 'menyok' });
    if (!user) {
      console.log('⚠️ Akun "menyok" tidak ditemukan di DB. Membuat akun baru...');
      // Buat akun baru jika belum ada
      user = new User({ username: 'menyok', role: 'user' });
      await user.save();
    }
    const userId = user._id.toString();
    console.log(`👤 Ditemukan user "menyok" dengan ID: ${userId}`);

    // 2. Bersihkan data mood & jurnal lama milik "menyok" agar tidak bertumpuk
    console.log('🧹 Membersihkan data mood & jurnal lama...');
    await MoodEntry.deleteMany({ userId });
    await Jurnal.deleteMany({ userId });

    // 3. Siapkan template data dummy
    const indonesianMonths = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
    
    // Variasi Mood Harian
    const dummyMoods = [
      { mood: 'Tenang', skor: 8, emosi: 'Tenang', tidur: 8, aktivitas: 'Yoga, Meditasi', catatan: 'Pikiran terasa tenang dan damai hari ini.' },
      { mood: 'Senang', skor: 9, emosi: 'Senang', tidur: 7.5, aktivitas: 'Olahraga pagi, Hangout', catatan: 'Proyek kelompok selesai dengan nilai sangat memuaskan!' },
      { mood: 'Lelah', skor: 6, emosi: 'Lelah', tidur: 6, aktivitas: 'Kerja kelompok intensif', catatan: 'Sesi presentasi panjang menguras tenaga, tapi semuanya lancar.' },
      { mood: 'Cemas', skor: 5, emosi: 'Cemas', tidur: 5.5, aktivitas: 'Belajar untuk UTS kognitif', catatan: 'Agak khawatir dengan materi ujian besok pagi.' },
      { mood: 'Tenang', skor: 7, emosi: 'Tenang', tidur: 7, aktivitas: 'Membaca buku di taman', catatan: 'Menikmati sore hari yang sejuk dengan membaca.' },
      { mood: 'Sedih', skor: 4, emosi: 'Sedih', tidur: 6.5, aktivitas: 'Tidur seharian', catatan: 'Hari yang sepi, rindu keluarga di rumah.' },
      { mood: 'Senang', skor: 8, emosi: 'Senang', tidur: 8.5, aktivitas: 'Memasak resep baru', catatan: 'Makan malam buatan sendiri rasanya sangat enak!' }
    ];

    // Variasi Jurnal Harian (Pagi, Siang, Malam)
    const dummyJournals = [
      { judul: 'Refleksi Pagi: Pikiran Positif', preview: 'Menghirup udara segar pagi ini dan melakukan meditasi pernapasan diafragma. Tubuh terasa segar bugar dan penuh energi positif untuk memulai perkuliahan.', mood: 'Tenang', slot: 'pagi' },
      { judul: 'Diskusi Kelompok yang Hangat', preview: 'Makan siang bareng tim presentasi di kantin. Kami berdiskusi santai tentang topik stres kerja sambil bercanda gurau.', mood: 'Senang', slot: 'siang' },
      { judul: 'Refleksi Malam Sebelum Tidur', preview: 'Membaca modul self-care mengenai teknik bersyukur. Menyadari begitu banyak hal kecil yang patut diapresiasi hari ini.', mood: 'Tenang', slot: 'malam' },
      { judul: 'Mengatasi Panik Ujian', preview: 'Sempat merasa cemas sebelum kuis kognitif dimulai. Beruntung saya mempraktikkan teknik napas 4-7-8 selama 3 siklus dan detak jantung berangsur normal.', mood: 'Cemas', slot: 'pagi' },
      { judul: 'Jalan Santai Sore Hari', preview: 'Meluangkan waktu 20 menit jalan sore keliling perumahan. Mendengarkan musik instrumental kesukaan untuk melepaskan penat.', mood: 'Tenang', slot: 'siang' },
      { judul: 'Menulis Ide Menarik di Kasur', preview: 'Merasa sangat lelah setelah seharian penuh kelas online. Memutuskan mematikan layar gawai lebih awal untuk istirahat optimal.', mood: 'Lelah', slot: 'malam' }
    ];

    const now = new Date("2026-05-29T16:00:00"); // Kunci waktu saat ini (Jumat, 29 Mei 2026)
    
    const seedMoodEntries = [];
    const seedJurnalEntries = [];

    console.log('🌱 Menghasilkan data 20 hari terakhir (termasuk data arsip)...');
    
    for (let i = 0; i < 20; i++) {
      const targetDate = new Date(now);
      targetDate.setDate(now.getDate() - i);
      
      const dayNum = targetDate.getDate();
      const monthStr = indonesianMonths[targetDate.getMonth()];
      const yearStr = targetDate.getFullYear();
      const formattedTanggal = `${dayNum} ${monthStr} ${yearStr}`;

      // ── A. MOOD CHECK-IN ──
      const moodIdx = i % dummyMoods.length;
      const moodData = dummyMoods[moodIdx];
      
      const moodTime = new Date(targetDate);
      // Set jam check-in yang bervariasi (sekitar 08:00 hingga 19:00)
      moodTime.setHours(8 + (i % 12), 10 + (i % 45), 0);

      seedMoodEntries.push({
        userId: userId,
        tanggal: formattedTanggal,
        jam: moodTime.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false }),
        mood: moodData.mood,
        skor: moodData.skor,
        emosi: moodData.emosi,
        tidur: moodData.tidur,
        aktivitas: moodData.aktivitas,
        catatan: moodData.catatan,
        createdAt: moodTime,
        updatedAt: moodTime
      });

      // ── B. JURNAL HARIAN (1 atau 2 jurnal per hari) ──
      const journalCount = 1 + (i % 2); // 1 atau 2 jurnal per hari
      for (let j = 0; j < journalCount; j++) {
        const journalIdx = (i * 2 + j) % dummyJournals.length;
        const journalData = dummyJournals[journalIdx];
        
        const journalTime = new Date(targetDate);
        if (journalData.slot === 'pagi') {
          journalTime.setHours(6 + j, 15 * j, 0);
        } else if (journalData.slot === 'siang') {
          journalTime.setHours(12 + j, 20 * j, 0);
        } else {
          journalTime.setHours(18 + j, 10 * j, 0);
        }

        const moodColorMap = { Senang: 'teal', Tenang: 'purple', Cemas: 'red', Sedih: 'blue', Lelah: 'amber' };

        seedJurnalEntries.push({
          userId: userId,
          hari: dayNum,
          jam: journalTime.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false }),
          bln: monthStr,
          judul: journalData.judul + ` (Hari -${i})`,
          preview: journalData.preview,
          mood: journalData.mood,
          moodColor: moodColorMap[journalData.mood] || 'purple',
          createdAt: journalTime,
          updatedAt: journalTime
        });
      }
    }

    console.log(`💾 Menyimpan ${seedMoodEntries.length} log mood...`);
    await MoodEntry.insertMany(seedMoodEntries);

    console.log(`💾 Menyimpan ${seedJurnalEntries.length} entri jurnal harian...`);
    await Jurnal.insertMany(seedJurnalEntries);

    console.log('✨ SEEDING SELESAI DENGAN SUKSES! ✨');
    console.log(`🎉 Akun "menyok" sekarang memiliki data 20 hari penuh (Aktif & Arsip > 2 Minggu).`);
  } catch (err) {
    console.error('❌ Terjadi kesalahan saat seeding:', err);
  } finally {
    mongoose.disconnect();
    console.log('🔌 Koneksi MongoDB diputus.');
  }
}

runSeeder();
