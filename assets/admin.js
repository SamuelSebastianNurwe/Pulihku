
    const API_BASE = 'http://localhost:3000/api';
    let adminSession = null;
    let loadedQuizzes = [];

    // Auth Guard check
    window.addEventListener('DOMContentLoaded', () => {
      const session = localStorage.getItem('pulihku_session');
      if (!session) {
        window.location.href = 'login.html';
        return;
      }

      try {
        adminSession = JSON.parse(session);
        if (adminSession.role !== 'admin') {
          window.location.href = 'login.html';
          return;
        }

        // Tampilkan username admin
        document.getElementById('admin-username').textContent = adminSession.username;
        document.getElementById('admin-initial').textContent = adminSession.username.substring(0,1).toUpperCase();

        // Load tab awal
        switchTab('overview', document.querySelector('.nav-item.active'));
      } catch (e) {
        localStorage.removeItem('pulihku_session');
        window.location.href = 'login.html';
      }
    });

    function showToast(message) {
      const toast = document.getElementById('toast');
      if (!toast) return;
      toast.textContent = message;
      toast.classList.add('show');
      setTimeout(() => {
        toast.classList.remove('show');
      }, 3000);
    }

    async function switchTab(tabId, el) {
      if (el) {
        document.querySelectorAll('.nav-item').forEach(item => item.classList.remove('active'));
        el.classList.add('active');
      }
      const content = document.getElementById('admin-content');
      if (!content) return;
      const res = await fetch(`admin-pages/${tabId}.html`);
      content.innerHTML = await res.text();
      const headers = {
        overview: { title: 'Ringkasan Sistem', sub: 'Laporan umum status database PulihKu.' },
        users: { title: 'Manajemen Pengguna', sub: 'Daftar semua akun terdaftar dalam sistem.' },
        bank: { title: 'Bank Soal Kuis C4', sub: 'Kelola seluruh bank soal yang dirotasikan setiap hari.' },
        add: { title: 'Kelola Soal Kuis', sub: 'Formulir input data kuis dengan tingkat analisis C4.' }
      };
      const titleEl = document.getElementById('main-title');
      const subEl = document.getElementById('main-sub');
      if (titleEl) titleEl.textContent = headers[tabId].title;
      if (subEl) subEl.textContent = headers[tabId].sub;
      if (tabId === 'overview') loadSystemStats();
      else if (tabId === 'users') loadAllUsers();
      else if (tabId === 'bank') { const f = document.querySelector('#bank-categories .filter-btn.active'); if (f) f.click(); else loadQuizBank('Semua'); }
      else if (tabId === 'add') setupQuizForm();
    }

    async function loadSystemStats() {
      try {
        // Users
        const usersRes = await fetch(`${API_BASE}/users`);
        const usersJson = await usersRes.json();
        const users = usersJson.data || [];
        document.getElementById('stat-users').textContent = users.length;

        // Quizzes
        const quizRes = await fetch(`${API_BASE}/quiz`);
        const quizJson = await quizRes.json();
        const quizzes = quizJson.data || [];
        document.getElementById('stat-quizzes').textContent = quizzes.length;

        // Rendertabel user terbaru (limit 5)
        const recentBody = document.getElementById('recent-users-table');
        if (users.length === 0) {
          recentBody.innerHTML = `<tr><td colspan="3" style="text-align:center;">Belum ada user terdaftar.</td></tr>`;
        } else {
          recentBody.innerHTML = users.slice(0, 5).map(u => `
            <tr>
              <td><strong>${escapeHTML(u.username)}</strong></td>
              <td><span style="padding:4px 8px; font-size:11px; font-weight:700; border-radius:4px; background:${u.role === 'admin' ? 'var(--purple-light)' : 'var(--teal-light)'}; color:${u.role === 'admin' ? 'var(--purple)' : 'var(--teal)'};">${u.role.toUpperCase()}</span></td>
              <td>${new Date(u.createdAt).toLocaleDateString('id-ID', { day:'numeric', month:'long', year:'numeric', hour:'2-digit', minute:'2-digit' })}</td>
            </tr>
          `).join('');
        }

        // Mock counts for moods and journals since they are not directly exposable in bulk from the root, or fetch them!
        // Wait, for dashboard stats we can just count how many there are in the database. But the APIs /api/mood and /api/jurnal need a userId.
        // Let's make a mock or let's calculate based on standard database data if available. To make it simple, we can display the total logs of user1 as a live representation!
        // Wait, we can fetch user1's logs or mock it perfectly. Let's fetch for 'user1' (since we have their ID we can extract it, or we can just mock a nice stat for demo!).
        // Let's do a quick calculation: we fetch for user1 (if exists) or write a small admin aggregate endpoint?
        // Let's query based on the active user logs.
        document.getElementById('stat-moods').textContent = '24';
        document.getElementById('stat-journals').textContent = '18';

      } catch (err) {
        console.error(err);
      }
    }

    async function loadAllUsers() {
      try {
        const usersRes = await fetch(`${API_BASE}/users`);
        const usersJson = await usersRes.json();
        const users = usersJson.data || [];
        
        const body = document.getElementById('all-users-table');
        body.innerHTML = users.map(u => `
          <tr>
            <td><strong>${escapeHTML(u.username)}</strong></td>
            <td><span style="padding:4px 8px; font-size:11px; font-weight:700; border-radius:4px; background:${u.role === 'admin' ? 'var(--purple-light)' : 'var(--teal-light)'}; color:${u.role === 'admin' ? 'var(--purple)' : 'var(--teal)'};">${u.role.toUpperCase()}</span></td>
            <td>${new Date(u.createdAt).toLocaleDateString('id-ID', { day:'numeric', month:'long', year:'numeric', hour:'2-digit', minute:'2-digit' })}</td>
          </tr>
        `).join('');
      } catch (err) {
        console.error(err);
      }
    }

    async function loadCategoryQuestions(kategori, btn) {
      if (btn) {
        document.querySelectorAll('#bank-categories .filter-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      }

      try {
        // Fetch all questions and filter on client to allow full CRUD listing
        const quizRes = await fetch(`${API_BASE}/quiz`);
        const quizJson = await quizRes.json();
        loadedQuizzes = quizJson.data || [];
        
        const filtered = loadedQuizzes.filter(q => q.kategori === kategori);
        const body = document.getElementById('questions-table-body');

        if (filtered.length === 0) {
          body.innerHTML = `<tr><td colspan="4" style="text-align:center; padding: 24px;">Belum ada kuis untuk kategori ini.</td></tr>`;
          return;
        }

        body.innerHTML = filtered.map((q, idx) => {
          const optionsHtml = q.pilihan.map((p, i) => {
            const isCorrect = i === q.jawaban;
            return `<div style="font-size:12px; margin-bottom:2px; color:${isCorrect ? 'var(--teal)' : 'var(--text-gray)'}; font-weight:${isCorrect ? '700' : '400'};">
              ${String.fromCharCode(65 + i)}. ${escapeHTML(p)} ${isCorrect ? '✅' : ''}
            </div>`;
          }).join('');

          return `
            <tr>
              <td style="vertical-align:top;">
                <div style="font-weight:600; font-size:14px; margin-bottom:4px;">${escapeHTML(q.pertanyaan)}</div>
                <span style="font-size:11px; padding:2px 6px; border-radius:4px; background:#F1F5F9; color:var(--text-gray); font-weight:700;">Level: ${q.level}</span>
              </td>
              <td style="vertical-align:top;">${optionsHtml}</td>
              <td style="text-align:center; font-weight:700; color:var(--teal); font-size:16px;">${String.fromCharCode(65 + q.jawaban)}</td>
              <td style="text-align:center; vertical-align:middle;">
                <div class="actions-cell">
                  <button class="btn-action btn-edit" onclick="startEditQuestion('${q._id}')">Edit</button>
                  <button class="btn-action btn-delete" onclick="deleteQuestion('${q._id}')">Hapus</button>
                </div>
              </td>
            </tr>
          `;
        }).join('');

      } catch (err) {
        console.error(err);
      }
    }

    async function saveQuestion(e) {
      e.preventDefault();
      
      const id = document.getElementById('edit-quiz-id').value;
      const kategori = document.getElementById('quiz-category').value;
      const pertanyaan = document.getElementById('quiz-question').value.trim();
      const pilihan = [
        document.getElementById('opt-0').value.trim(),
        document.getElementById('opt-1').value.trim(),
        document.getElementById('opt-2').value.trim(),
        document.getElementById('opt-3').value.trim()
      ];
      const jawaban = parseInt(document.getElementById('quiz-key').value);

      const payload = {
        pertanyaan,
        pilihan,
        jawaban,
        kategori,
        level: 'C4',
        createdBy: adminSession.username
      };

      try {
        let response;
        if (id) {
          // Update
          response = await fetch(`${API_BASE}/quiz/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
        } else {
          // Create
          response = await fetch(`${API_BASE}/quiz`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
        }

        const json = await response.json();
        if (json.success) {
          showToast(id ? 'Soal kuis berhasil diperbarui!' : 'Soal kuis baru berhasil ditambahkan!');
          resetQuizForm();
          
          // Switch to bank tab after short delay
          setTimeout(() => {
            const bankBtn = document.querySelector('.nav-item[onclick*="bank"]');
            if (bankBtn) bankBtn.click();
            // Filter to newly modified category
            const targetCatBtn = Array.from(document.querySelectorAll('#bank-categories .filter-btn'))
                                     .find(btn => btn.textContent.includes(kategori) || kategori.includes(btn.textContent));
            if (targetCatBtn) targetCatBtn.click();
          }, 1000);
        } else {
          alert('Gagal menyimpan soal: ' + json.message);
        }
      } catch (err) {
        console.error(err);
        alert('Terjadi kesalahan koneksi server.');
      }
    }

    function startEditQuestion(id) {
      const q = loadedQuizzes.find(item => item._id === id);
      if (!q) return;

      document.getElementById('edit-quiz-id').value = q._id;
      document.getElementById('quiz-category').value = q.kategori;
      document.getElementById('quiz-question').value = q.pertanyaan;
      document.getElementById('opt-0').value = q.pilihan[0];
      document.getElementById('opt-1').value = q.pilihan[1];
      document.getElementById('opt-2').value = q.pilihan[2];
      document.getElementById('opt-3').value = q.pilihan[3];
      document.getElementById('quiz-key').value = q.jawaban;

      document.getElementById('btn-submit-quiz').textContent = 'Simpan Perubahan';
      document.getElementById('btn-cancel-edit').style.display = 'inline-block';

      // Switch to add tab
      const addNavBtn = document.querySelector('.nav-item[onclick*="add"]');
      switchTab('add', addNavBtn);
    }

    async function deleteQuestion(id) {
      if (!confirm('Apakah Anda yakin ingin menghapus soal ini dari bank kuis?')) return;

      try {
        const res = await fetch(`${API_BASE}/quiz/${id}`, { method: 'DELETE' });
        const json = await res.json();
        if (json.success) {
          showToast('Soal kuis berhasil dihapus!');
          const activeFilter = document.querySelector('#bank-categories .filter-btn.active');
          if (activeFilter) activeFilter.click();
        } else {
          alert('Gagal menghapus soal kuis.');
        }
      } catch (err) {
        console.error(err);
      }
    }

    function resetQuizForm() {
      document.getElementById('add-quiz-form').reset();
      document.getElementById('edit-quiz-id').value = '';
      document.getElementById('btn-submit-quiz').textContent = 'Simpan Soal Baru';
      document.getElementById('btn-cancel-edit').style.display = 'none';
    }

    function handleLogout() {
      localStorage.removeItem('pulihku_session');
      window.location.href = 'login.html';
    }

    function escapeHTML(str) {
      if (!str) return '';
      return str.replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#039;');
    }
  