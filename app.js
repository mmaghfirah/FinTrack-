'use strict';

const SUPABASE_URL = "https://znvrkdlyusycxbgalmnb.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_KV2m-vp4TqGmmMDaWLLPyQ_YbrIhNfP";
const REMEMBER_PREF_KEY = 'fintrack_remember_me';

const CATEGORIES = ['Makan', 'Transport', 'Kuota', 'Kuliah', 'Hiburan', 'Lainnya'];
const CATEGORY_COLORS = {
  Makan: '#ead19a',
  Kuliah: '#bda2df',
  Kuota: '#84a9d8',
  Transport: '#4caa83',
  Hiburan: '#e7a28d',
  Lainnya: '#a9b6ad'
};

const WALLET_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-2"/><path d="M21 12a2 2 0 0 0-2-2h-5a2 2 0 0 0 0 4h5a2 2 0 0 0 2-2Z"/></svg>`;
const EDIT_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>`;
const TRASH_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>`;

let usePersistentStorage = localStorage.getItem(REMEMBER_PREF_KEY) !== 'false';
const authStorage = {
  getItem: (key) => localStorage.getItem(key) ?? sessionStorage.getItem(key),
  setItem: (key, value) => {
    if (usePersistentStorage) {
      sessionStorage.removeItem(key);
      localStorage.setItem(key, value);
    } else {
      localStorage.removeItem(key);
      sessionStorage.setItem(key, value);
    }
  },
  removeItem: (key) => {
    localStorage.removeItem(key);
    sessionStorage.removeItem(key);
  }
};

const sb = window.supabase?.createClient
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: {
        storage: authStorage,
        autoRefreshToken: true,
        persistSession: true
      }
    })
  : null;

let currentUser = null;
let transactions = [];
let editingTransactionId = null;
let returnPageAfterForm = 'dashboard';
let activeHistoryMonth = currentMonthKey();
let activeHistoryDate = '';
let activeHistoryType = 'all';
let activeHistoryCategory = 'all';
let reportMonth = currentMonthKey();
let toastTimer = null;

const $ = (id) => document.getElementById(id);

function currentMonthKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function localDateString(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
function monthKey(dateString) { return String(dateString || '').slice(0, 7); }
function idr(value) {
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(Math.round(Number(value) || 0));
}
function rupiah(value) { return `Rp ${idr(value)}`; }
function signedRupiah(tx) { return `${tx.type === 'income' ? '+' : '-'}Rp ${idr(tx.amount)}`; }
function parseNumericInput(value) {
  const digits = String(value || '').replace(/\D/g, '');
  return digits ? Number(digits) : 0;
}
function formatDate(dateString) {
  if (!dateString) return '-';
  const [y, m, d] = dateString.split('-').map(Number);
  if (!y || !m || !d) return '-';
  return `${d} ${['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'][m - 1]} ${y}`;
}
function formatMonth(key) {
  if (!key || key === 'all') return 'Semua Bulan';
  const [y, m] = key.split('-').map(Number);
  return `${['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'][m - 1]} ${y}`;
}
function formatPercentId(value) {
  return `${Number(value || 0).toFixed(1).replace('.', ',')}%`;
}
function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

function showToast(message) {
  const toast = $('toast');
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2600);
}
function showAuthForm(which) {
  $('loginForm').classList.toggle('hidden', which !== 'login');
  $('registerForm').classList.toggle('hidden', which !== 'register');
  $('loginMessage').textContent = '';
  $('registerMessage').textContent = '';
}
function setButtonLoading(btn, loading, loadingText, defaultText) {
  if (!btn) return;
  btn.disabled = loading;
  btn.textContent = loading ? loadingText : defaultText;
}

function buildDemoTransactions(userId) {
  // Data demo Desember 2026 yang selaras dengan angka desain Figma:
  // Pemasukan: Rp 8.500.000 (2 transaksi) | Pengeluaran: Rp 3.650.000 (40 transaksi) | Saldo: Rp 4.850.000
  const baseRows = [
    { type: 'expense', amount: 65000, category: 'Makan', date: '2026-12-06', title: 'Makan Siang & Kopi', note: 'Restoran Kenangan' },
    { type: 'expense', amount: 35000, category: 'Transport', date: '2026-12-06', title: 'Bensin Motor', note: 'SPBU Pertamina' },
    { type: 'income', amount: 8000000, category: 'Pemasukan', date: '2026-12-05', title: 'Gaji Pokok', note: 'PT Teknologi Maju' },
    { type: 'expense', amount: 420000, category: 'Kuliah', date: '2026-12-05', title: 'Buku Kuliah', note: 'Toko Buku Kampus' },
    { type: 'expense', amount: 350000, category: 'Kuota', date: '2026-12-04', title: 'Paket Data Bulanan', note: 'Telkomsel' },
    { type: 'income', amount: 500000, category: 'Pemasukan', date: '2026-12-04', title: 'Bonus Proyek Freelance', note: 'Klien' },
    { type: 'expense', amount: 50000, category: 'Hiburan', date: '2026-12-03', title: 'Nonton Bioskop', note: 'Cinema XXI' },
    { type: 'expense', amount: 30000, category: 'Lainnya', date: '2026-12-02', title: 'Potong Rambut', note: 'Barbershop' }
  ];

  const pushBatch = (count, type, category, amount, title, note) => {
    for (let i = 0; i < count; i++) {
      baseRows.push({ type, amount, category, date: '2026-12-01', title, note });
    }
  };

  pushBatch(15, 'expense', 'Makan', 80000, 'Makan Harian', 'Warteg & Kantin');
  pushBatch(1, 'expense', 'Makan', 85000, 'Makan Malam', 'Kedai Nusantara');
  pushBatch(6, 'expense', 'Kuliah', 60000, 'Fotokopi & Modul', 'Percetakan Kampus');
  pushBatch(1, 'expense', 'Kuliah', 40000, 'Alat Tulis', 'Koperasi Mahasiswa');
  pushBatch(2, 'expense', 'Kuota', 80000, 'Kuota Tambahan', 'Provider Seluler');
  pushBatch(1, 'expense', 'Kuota', 70000, 'Langganan WiFi Kost', 'WiFi Bulanan');
  pushBatch(5, 'expense', 'Transport', 70000, 'Transportasi Kampus', 'Ojek Online');
  pushBatch(1, 'expense', 'Transport', 65000, 'Parkir & Tol', 'Area Kampus');
  pushBatch(1, 'expense', 'Hiburan', 200000, 'Hiburan Akhir Pekan', 'Hangout');
  pushBatch(1, 'expense', 'Lainnya', 170000, 'Keperluan Pribadi', 'Perlengkapan Kost');

  const baseTime = Date.UTC(2026, 11, 6, 12, 0, 0);
  return baseRows.map((row, idx) => ({
    user_id: userId,
    type: row.type,
    amount: row.amount,
    category: row.category,
    date: row.date,
    title: row.title,
    note: row.note,
    created_at: new Date(baseTime - idx * 60000).toISOString()
  }));
}

async function seedDemoDataIfEmpty(userId) {
  const { count } = await sb
    .from('transactions')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId);
  if (count && count > 0) return;

  const demoRows = buildDemoTransactions(userId);
  await sb.from('transactions').insert(demoRows);
  await sb.from('monthly_budgets').upsert(
    { user_id: userId, month: '2026-12', amount: 8000000 },
    { onConflict: 'user_id,month' }
  );
}

async function fetchUserDataFromSupabase() {
  const [{ data: txRows, error: txErr }, { data: budgetRows, error: bErr }] = await Promise.all([
    sb.from('transactions')
      .select('id, type, amount, category, date, title, note, created_at')
      .order('date', { ascending: false })
      .order('created_at', { ascending: false }),
    sb.from('monthly_budgets')
      .select('month, amount')
  ]);

  if (txErr) throw txErr;
  if (bErr) throw bErr;

  transactions = (txRows || []).map((row) => ({
    ...row,
    amount: Number(row.amount)
  }));

  const budgets = {};
  (budgetRows || []).forEach((row) => {
    budgets[row.month] = Number(row.amount);
  });
  currentUser.budgets = budgets;
}

async function enterApp(authUser) {
  const displayName = authUser.user_metadata?.full_name
    || authUser.email?.split('@')[0]
    || 'Pengguna';

  currentUser = {
    id: authUser.id,
    name: displayName,
    email: authUser.email,
    budgets: {}
  };

  await fetchUserDataFromSupabase();

  $('authScreen').classList.add('hidden');
  $('appScreen').classList.remove('hidden');
  $('profileButton').textContent = (displayName || 'S').trim().charAt(0).toUpperCase();
  $('greeting').textContent = `Halo, ${displayName}`;

  const curMonth = currentMonthKey();
  const hasCurrentMonth = transactions.some((tx) => monthKey(tx.date) === curMonth);
  activeHistoryMonth = transactions.length && !hasCurrentMonth ? 'all' : curMonth;
  activeHistoryDate = '';
  reportMonth = curMonth;

  resetTransactionForm();
  navigate('dashboard');
  renderAll();
}

async function signOut() {
  if (sb) await sb.auth.signOut();
  currentUser = null;
  transactions = [];
  $('appScreen').classList.add('hidden');
  $('authScreen').classList.remove('hidden');
  $('loginPassword').value = '';
  showAuthForm('login');
}

function navigate(page) {
  const allowed = ['dashboard', 'add', 'transactions', 'report'];
  if (!allowed.includes(page)) page = 'dashboard';
  document.querySelectorAll('.page').forEach((el) => el.classList.remove('active-page'));
  $(`page-${page}`).classList.add('active-page');
  document.querySelectorAll('.nav-item').forEach((el) => el.classList.toggle('active', el.dataset.nav === page));
  if (page === 'dashboard') renderDashboard();
  if (page === 'transactions') renderHistory();
  if (page === 'report') renderReport();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function monthTransactions(key) {
  if (!key || key === 'all') return transactions;
  return transactions.filter((tx) => monthKey(tx.date) === key);
}
function totals(list) {
  const income = list.filter((tx) => tx.type === 'income').reduce((sum, tx) => sum + Number(tx.amount), 0);
  const expense = list.filter((tx) => tx.type === 'expense').reduce((sum, tx) => sum + Number(tx.amount), 0);
  return { income, expense, balance: income - expense };
}
function sortedTransactions(list = transactions) {
  return [...list].sort((a, b) => {
    const dateDiff = String(b.date || '').localeCompare(String(a.date || ''));
    if (dateDiff !== 0) return dateDiff;
    return String(b.created_at || '').localeCompare(String(a.created_at || ''));
  });
}
function transactionMeta(tx) {
  const hasTitle = Boolean(tx.title && tx.title.trim());
  const hasNote = Boolean(tx.note && tx.note.trim());
  const primary = hasTitle ? tx.title.trim() : (hasNote ? tx.note.trim() : tx.category);
  const tableSub = hasTitle ? (hasNote ? tx.note.trim() : tx.category) : (hasNote ? tx.category : (tx.type === 'income' ? 'Pemasukan' : 'Pengeluaran'));
  const dashboardSub = hasTitle && hasNote
    ? `${tx.category} • ${tx.note.trim()}`
    : `${tx.category} • ${tx.type === 'income' ? 'Pemasukan' : 'Pengeluaran'}`;
  return { primary, tableSub, dashboardSub };
}

// H2: DASHBOARD (KF-04, KF-05, KNF-04)
function renderDashboard() {
  const t = totals(transactions);
  $('dashboardBalance').textContent = idr(t.balance);
  $('dashboardIncome').textContent = rupiah(t.income);
  $('dashboardExpense').textContent = rupiah(t.expense);
  $('dashboardPeriodText').textContent = transactions.length
    ? 'Total pemasukan dikurangi total pengeluaran.'
    : 'Belum ada transaksi tercatat.';

  const latest = sortedTransactions(transactions).slice(0, 4);
  $('latestTransactions').innerHTML = latest.length ? latest.map((tx) => {
    const meta = transactionMeta(tx);
    return `<article class="latest-item">
      <div class="transaction-icon" aria-hidden="true">${WALLET_SVG}</div>
      <div class="latest-main">
        <strong>${escapeHTML(meta.primary)}</strong>
        <span>${escapeHTML(meta.dashboardSub)}</span>
      </div>
      <div class="latest-trailing">
        <strong class="${tx.type === 'income' ? 'amount-income' : ''}">${signedRupiah(tx)}</strong>
        <span class="type-badge ${tx.type === 'income' ? 'income' : ''}">${tx.type === 'income' ? 'Masuk' : 'Keluar'}</span>
      </div>
    </article>`;
  }).join('') : '<div class="empty-state">Belum ada transaksi. Mulai catat keuanganmu.</div>';
}

// H3: FORM TRANSAKSI (KF-02, KF-03, KF-06, KNF-03)
function setTransactionKind(kind) {
  $('transactionKind').value = kind;
  document.querySelectorAll('.segment').forEach((btn) => btn.classList.toggle('selected', btn.dataset.kind === kind));
  renderCategoryChoices();
}
function renderCategoryChoices(selected = $('transactionCategory').value || CATEGORIES[0]) {
  $('categoryChoices').innerHTML = CATEGORIES.map((category) => `<button type="button" class="category-choice ${category === selected ? 'selected' : ''}" data-category="${category}">${category}</button>`).join('');
  $('transactionCategory').value = selected;
}
function updateFormDateDisplay() {
  $('transactionDateLabel').textContent = formatDate($('transactionDate').value);
}
function resetTransactionForm() {
  editingTransactionId = null;
  $('transactionForm').reset();
  $('transactionAmount').value = '';
  $('transactionDate').value = localDateString();
  updateFormDateDisplay();
  $('addPageTitle').textContent = 'Tambah Transaksi';
  $('saveTransaction').textContent = 'Simpan Transaksi';
  $('transactionMessage').textContent = '';
  setTransactionKind('expense');
  renderCategoryChoices(CATEGORIES[0]);
}
function startEditTransaction(id) {
  const tx = transactions.find((item) => item.id === id);
  if (!tx) return;
  editingTransactionId = id;
  returnPageAfterForm = 'transactions';
  $('addPageTitle').textContent = 'Ubah Transaksi';
  $('saveTransaction').textContent = 'Simpan Perubahan';
  $('transactionAmount').value = idr(tx.amount);
  $('transactionDate').value = tx.date;
  updateFormDateDisplay();
  $('transactionNote').value = tx.title ? (tx.note ? `${tx.title} — ${tx.note}` : tx.title) : (tx.note || '');
  setTransactionKind(tx.type);
  renderCategoryChoices(CATEGORIES.includes(tx.category) ? tx.category : (tx.type === 'income' ? 'Pemasukan' : CATEGORIES[0]));
  $('transactionMessage').textContent = '';
  navigate('add');
}

async function saveTransaction(event) {
  event.preventDefault();
  if (!sb || !currentUser) return;

  const amount = parseNumericInput($('transactionAmount').value);
  const date = $('transactionDate').value;
  const kind = $('transactionKind').value;
  let category = $('transactionCategory').value;
  if (!category) category = kind === 'income' ? 'Pemasukan' : CATEGORIES[0];

  if (!Number.isFinite(amount) || amount <= 0) {
    $('transactionMessage').textContent = 'Nominal harus lebih besar dari nol.';
    return;
  }
  if (!date) {
    $('transactionMessage').textContent = 'Tanggal transaksi wajib diisi.';
    return;
  }

  const rawNote = $('transactionNote').value.trim();
  const parts = rawNote.split('—').map((s) => s.trim()).filter(Boolean);
  const title = parts.length > 1 ? parts[0] : '';
  const note = parts.length > 1 ? parts.slice(1).join(' — ') : rawNote;

  const wasEditing = Boolean(editingTransactionId);
  const saveBtn = $('saveTransaction');
  setButtonLoading(saveBtn, true, 'Menyimpan...', wasEditing ? 'Simpan Perubahan' : 'Simpan Transaksi');

  try {
    if (wasEditing) {
      const { data, error } = await sb
        .from('transactions')
        .update({ type: kind, amount, category, date, title, note })
        .eq('id', editingTransactionId)
        .select('id, type, amount, category, date, title, note, created_at')
        .single();
      if (error) throw error;
      transactions = transactions.map((tx) => tx.id === editingTransactionId ? { ...data, amount: Number(data.amount) } : tx);
    } else {
      const { data, error } = await sb
        .from('transactions')
        .insert([{ user_id: currentUser.id, type: kind, amount, category, date, title, note }])
        .select('id, type, amount, category, date, title, note, created_at')
        .single();
      if (error) throw error;
      transactions.unshift({ ...data, amount: Number(data.amount) });
    }

    const destination = wasEditing ? returnPageAfterForm : 'dashboard';
    resetTransactionForm();
    renderAll();
    navigate(destination);
    showToast(wasEditing ? 'Transaksi berhasil diperbarui.' : 'Transaksi berhasil disimpan.');
  } catch (err) {
    $('transactionMessage').textContent = `Gagal menyimpan transaksi: ${err.message}`;
  } finally {
    setButtonLoading(saveBtn, false, 'Menyimpan...', editingTransactionId ? 'Simpan Perubahan' : 'Simpan Transaksi');
  }
}

async function deleteTransaction(id) {
  if (!sb || !currentUser) return;
  const tx = transactions.find((item) => item.id === id);
  if (!tx) return;
  if (!window.confirm(`Hapus transaksi ${rupiah(tx.amount)}?`)) return;

  try {
    const { error } = await sb.from('transactions').delete().eq('id', id);
    if (error) throw error;
    transactions = transactions.filter((item) => item.id !== id);
    renderAll();
    showToast('Transaksi berhasil dihapus.');
  } catch (err) {
    showToast(`Gagal menghapus transaksi: ${err.message}`);
  }
}

// H4: DAFTAR TRANSAKSI (KF-03, KF-08)
function renderHistoryMonthOptions() {
  const months = new Set([currentMonthKey()]);
  transactions.forEach((tx) => {
    const mk = monthKey(tx.date);
    if (mk) months.add(mk);
  });
  const sortedMonths = [...months].sort((a, b) => b.localeCompare(a));
  const options = [
    `<option value="all">Semua Bulan</option>`,
    ...sortedMonths.map((mk) => `<option value="${mk}">${formatMonth(mk)}</option>`)
  ];
  const select = $('historyMonth');
  select.innerHTML = options.join('');
  select.value = sortedMonths.includes(activeHistoryMonth) || activeHistoryMonth === 'all'
    ? activeHistoryMonth
    : 'all';
}
function renderHistoryCategoryFilters() {
  $('historyCategoryFilters').innerHTML = CATEGORIES.map((category) => `<button class="filter-chip ${activeHistoryCategory === category ? 'selected' : ''}" data-category-filter="${category}">${category}</button>`).join('');
}
function getFilteredHistory() {
  const query = $('transactionSearch').value.trim().toLowerCase();
  return sortedTransactions(transactions.filter((tx) => {
    const matchesMonth = activeHistoryDate
      ? tx.date === activeHistoryDate
      : (activeHistoryMonth === 'all' || monthKey(tx.date) === activeHistoryMonth);
    const matchesType = activeHistoryType === 'all' || tx.type === activeHistoryType;
    const matchesCategory = activeHistoryCategory === 'all' || tx.category === activeHistoryCategory;
    const searchable = `${tx.title || ''} ${tx.note || ''} ${tx.category} ${tx.amount}`.toLowerCase();
    return matchesMonth && matchesType && matchesCategory && searchable.includes(query);
  }));
}
function renderHistory() {
  renderHistoryMonthOptions();
  renderHistoryCategoryFilters();

  const dateChip = $('historyDate').closest('.date-filter-chip');
  dateChip.classList.toggle('active', Boolean(activeHistoryDate));
  $('historyDateLabel').textContent = activeHistoryDate ? formatDate(activeHistoryDate) : 'Semua Tanggal';
  $('clearHistoryDate').classList.toggle('hidden', !activeHistoryDate);

  const list = getFilteredHistory();
  const t = totals(list);
  $('historyIncome').textContent = rupiah(t.income);
  $('historyExpense').textContent = rupiah(t.expense);
  $('historyCount').textContent = `${list.length} Transaksi`;

  $('transactionTableBody').innerHTML = list.map((tx) => {
    const meta = transactionMeta(tx);
    return `<tr>
      <td>${formatDate(tx.date)}</td>
      <td><div class="transaction-description"><strong>${escapeHTML(meta.primary)}</strong><span>${escapeHTML(meta.tableSub)}</span></div></td>
      <td>${escapeHTML(tx.category)}</td>
      <td><span class="type-badge ${tx.type === 'income' ? 'income' : ''}">${tx.type === 'income' ? 'Masuk' : 'Keluar'}</span></td>
      <td class="align-right ${tx.type === 'income' ? 'amount-income' : 'amount-expense'}">${signedRupiah(tx)}</td>
      <td><div class="row-actions">
        <button class="icon-button" data-edit="${tx.id}" aria-label="Ubah transaksi" title="Ubah">${EDIT_SVG}</button>
        <button class="icon-button delete" data-delete="${tx.id}" aria-label="Hapus transaksi" title="Hapus">${TRASH_SVG}</button>
      </div></td>
    </tr>`;
  }).join('');
  $('emptyHistory').classList.toggle('hidden', list.length > 0);
}

// H5: REKAP BULANAN (KF-07, KF-09, KF-10, KF-11)
function getMonthBudget(key) {
  return Number(currentUser?.budgets?.[key]) || 0;
}
function renderReport() {
  const list = monthTransactions(reportMonth);
  const t = totals(list);
  $('reportMonthLabel').textContent = formatMonth(reportMonth);
  $('reportBalance').textContent = `${t.balance < 0 ? '-' : '+'}Rp ${idr(Math.abs(t.balance))}`;
  $('reportIncome').textContent = rupiah(t.income);
  $('reportExpense').textContent = rupiah(t.expense);

  const [year, month] = reportMonth.split('-').map(Number);
  const previous = new Date(year, month - 2, 1);
  const prevKey = `${previous.getFullYear()}-${String(previous.getMonth() + 1).padStart(2, '0')}`;
  const prev = totals(monthTransactions(prevKey));

  setComparisonText($('incomeCompare'), t.income, prev.income, 'income');
  setComparisonText($('expenseCompare'), t.expense, prev.expense, 'expense');

  const budget = getMonthBudget(reportMonth);
  $('monthlyBudget').value = budget > 0 ? idr(budget) : '';
  renderBudget(t.expense, budget);
  renderCategoryBreakdown(list);
}
function setComparisonText(el, current, previous, kind) {
  el.className = 'compare-neutral';
  if (!previous && !current) {
    el.textContent = 'Belum ada data';
    return;
  }
  if (!previous) {
    el.textContent = 'Ada transaksi bulan ini';
    if (kind === 'income') el.className = 'compare-positive';
    return;
  }
  const percent = Math.round(((current - previous) / previous) * 100);
  el.textContent = `${percent > 0 ? '+' : ''}${percent}% dibanding bulan lalu`;
  if (kind === 'income') {
    el.className = percent >= 0 ? 'compare-positive' : 'compare-negative';
  } else {
    el.className = percent < 0 ? 'compare-negative' : (percent > 0 ? 'compare-negative' : 'compare-neutral');
  }
}
function renderBudget(expense, budget = getMonthBudget(reportMonth)) {
  const percent = budget > 0 ? (expense / budget) * 100 : 0;
  const fill = $('budgetProgress');
  fill.style.width = `${Math.min(percent, 100)}%`;
  fill.classList.toggle('over-budget', budget > 0 && expense > budget);
  $('budgetSummary').textContent = budget > 0
    ? `${Math.round(percent)}% terpakai • ${expense > budget ? `Melebihi ${rupiah(expense - budget)}` : `Sisa ${rupiah(budget - expense)}`}`
    : 'Belum ada target pengeluaran untuk bulan ini.';
}
function renderCategoryBreakdown(list) {
  const expenses = list.filter((tx) => tx.type === 'expense');
  const sums = CATEGORIES.map((category) => {
    const items = expenses.filter((tx) => tx.category === category);
    return {
      category,
      color: CATEGORY_COLORS[category] || '#a9b6ad',
      total: items.reduce((sum, tx) => sum + Number(tx.amount), 0),
      count: items.length
    };
  }).filter((item) => item.total > 0).sort((a, b) => b.total - a.total);

  const total = sums.reduce((sum, item) => sum + item.total, 0);
  $('categoryCount').textContent = `${sums.length} Kategori`;
  $('categoryStack').innerHTML = sums.map((item) => `<span style="width:${total ? (item.total / total) * 100 : 0}%;background:${item.color}"></span>`).join('');
  $('categoryBreakdown').innerHTML = sums.length ? sums.map((item) => {
    const percent = total ? (item.total / total) * 100 : 0;
    return `<div class="category-line">
      <div class="category-line-header">
        <div class="category-line-left">
          <div class="category-line-icon" aria-hidden="true">${WALLET_SVG}</div>
          <div class="category-line-meta">
            <strong>${escapeHTML(item.category)}</strong>
            <span>${item.count} transaksi</span>
          </div>
        </div>
        <div class="category-line-right">
          <strong>${rupiah(item.total)}</strong>
          <span>${formatPercentId(percent)}</span>
        </div>
      </div>
      <div class="category-mini-track">
        <div class="category-mini-fill" style="width:${percent}%;background:${item.color}"></div>
      </div>
    </div>`;
  }).join('') : '<div class="empty-state">Belum ada data pengeluaran pada bulan ini.</div>';
}

// KF-11: EKSPOR DATA KE EXCEL (.XLSX ASLI TANPA DEPENDENSI EKSTERNAL)
function xmlEscape(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
function excelColName(index) {
  let name = '';
  let n = index + 1;
  while (n > 0) {
    const rem = (n - 1) % 26;
    name = String.fromCharCode(65 + rem) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
}
function buildWorksheetXml(rows) {
  const sheetRows = rows.map((row, rIdx) => {
    const cells = row.map((val, cIdx) => {
      const ref = `${excelColName(cIdx)}${rIdx + 1}`;
      const styleAttr = rIdx === 0 ? ' s="1"' : '';
      if (typeof val === 'number' && Number.isFinite(val)) {
        return `<c r="${ref}"${styleAttr}><v>${val}</v></c>`;
      }
      return `<c r="${ref}" t="inlineStr"${styleAttr}><is><t>${xmlEscape(val)}</t></is></c>`;
    }).join('');
    return `<row r="${rIdx + 1}">${cells}</row>`;
  }).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<cols><col min="1" max="1" width="14" customWidth="1"/><col min="2" max="2" width="15" customWidth="1"/><col min="3" max="3" width="14" customWidth="1"/><col min="4" max="4" width="16" customWidth="1"/><col min="5" max="5" width="32" customWidth="1"/></cols>` +
    `<sheetData>${sheetRows}</sheetData></worksheet>`;
}
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    table[i] = c >>> 0;
  }
  return table;
})();
function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
function createZipBlob(entries, mimeType) {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  entries.forEach((entry) => {
    const nameBytes = encoder.encode(entry.name);
    const dataBytes = encoder.encode(entry.content);
    const crc = crc32(dataBytes);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  });

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  return new Blob([...localParts, ...centralParts, eocd], { type: mimeType });
}
function exportExcel() {
  const list = sortedTransactions(monthTransactions(reportMonth));
  if (!list.length) {
    showToast('Tidak ada transaksi untuk diekspor pada bulan ini.');
    return;
  }
  const rows = [['Tanggal', 'Jenis', 'Kategori', 'Nominal (Rp)', 'Catatan']];
  list.forEach((tx) => {
    const desc = tx.title ? (tx.note ? `${tx.title} — ${tx.note}` : tx.title) : (tx.note || '');
    rows.push([
      tx.date,
      tx.type === 'income' ? 'Pemasukan' : 'Pengeluaran',
      tx.category,
      Number(tx.amount),
      desc
    ]);
  });

  const entries = [
    {
      name: '[Content_Types].xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`
    },
    {
      name: '_rels/.rels',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`
    },
    {
      name: 'xl/workbook.xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/package/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Rekap ${xmlEscape(reportMonth)}" sheetId="1" r:id="rId1"/></sheets></workbook>`
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`
    },
    {
      name: 'xl/styles.xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/package/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0"/></cellXfs></styleSheet>`
    },
    {
      name: 'xl/worksheets/sheet1.xml',
      content: buildWorksheetXml(rows)
    }
  ];

  const blob = createZipBlob(entries, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `FinTrack_Rekap_${reportMonth}.xlsx`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  showToast('Berkas Excel (.xlsx) berhasil diunduh.');
}

function renderAll() {
  renderDashboard();
  renderHistory();
  renderReport();
}

function attachCurrencyFormatter(inputEl, onUpdate) {
  inputEl.addEventListener('input', () => {
    const numeric = parseNumericInput(inputEl.value);
    inputEl.value = numeric > 0 ? idr(numeric) : '';
    if (onUpdate) onUpdate(numeric);
  });
}

// EVENT LISTENERS
$('showRegister').addEventListener('click', () => showAuthForm('register'));
$('showLogin').addEventListener('click', () => showAuthForm('login'));

$('loginForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!sb) {
    $('loginMessage').textContent = 'Koneksi Supabase gagal dimuat. Periksa koneksi internetmu.';
    return;
  }

  const email = $('loginEmail').value.trim().toLowerCase();
  const password = $('loginPassword').value;
  if (!email || !password) {
    $('loginMessage').textContent = 'Email dan kata sandi wajib diisi.';
    return;
  }

  usePersistentStorage = $('rememberMe').checked;
  localStorage.setItem(REMEMBER_PREF_KEY, String(usePersistentStorage));

  const submitBtn = $('loginForm').querySelector('button[type="submit"]');
  setButtonLoading(submitBtn, true, 'Masuk...', 'Masuk ke FinTrack');
  $('loginMessage').textContent = '';

  try {
    let { data, error } = await sb.auth.signInWithPassword({ email, password });

    // Jika akun demo belum pernah dibuat di Supabase, buat otomatis + isi data contoh
    if (error && email === 'sarah@fintrack.demo' && password === 'fintrack123') {
      const signUpRes = await sb.auth.signUp({
        email,
        password,
        options: { data: { full_name: 'Sarah Putri' } }
      });
      if (!signUpRes.error && signUpRes.data?.user && signUpRes.data?.session) {
        await seedDemoDataIfEmpty(signUpRes.data.user.id);
        data = signUpRes.data;
        error = null;
      }
    }

    if (error || !data?.user) {
      $('loginMessage').textContent = 'Email atau kata sandi tidak sesuai. Periksa kembali atau daftar akun baru.';
      return;
    }

    await enterApp(data.user);
  } catch (err) {
    $('loginMessage').textContent = `Gagal masuk: ${err.message}`;
  } finally {
    setButtonLoading(submitBtn, false, 'Masuk...', 'Masuk ke FinTrack');
  }
});

$('registerForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!sb) {
    $('registerMessage').textContent = 'Koneksi Supabase gagal dimuat. Periksa koneksi internetmu.';
    return;
  }

  const name = $('registerName').value.trim();
  const email = $('registerEmail').value.trim().toLowerCase();
  const password = $('registerPassword').value;
  const again = $('registerPasswordAgain').value;

  if (!name) { $('registerMessage').textContent = 'Nama lengkap wajib diisi.'; return; }
  if (!email || !email.includes('@')) { $('registerMessage').textContent = 'Masukkan alamat email yang valid.'; return; }
  if (password.length < 8) { $('registerMessage').textContent = 'Kata sandi minimal 8 karakter.'; return; }
  if (password !== again) { $('registerMessage').textContent = 'Ulangan kata sandi belum sama.'; return; }

  usePersistentStorage = true;
  localStorage.setItem(REMEMBER_PREF_KEY, 'true');

  const submitBtn = $('registerForm').querySelector('button[type="submit"]');
  setButtonLoading(submitBtn, true, 'Mendaftarkan...', 'Daftar Akun');
  $('registerMessage').textContent = '';

  try {
    const { data, error } = await sb.auth.signUp({
      email,
      password,
      options: { data: { full_name: name } }
    });

    if (error) {
      const msg = error.message.toLowerCase();
      if (msg.includes('already') || msg.includes('registered')) {
        $('registerMessage').textContent = 'Email sudah terdaftar. Silakan masuk.';
      } else if (msg.includes('invalid')) {
        $('registerMessage').textContent = 'Format email tidak valid.';
      } else {
        $('registerMessage').textContent = `Gagal mendaftar: ${error.message}`;
      }
      return;
    }

    if (!data?.session || !data?.user) {
      $('registerMessage').textContent = 'Akun dibuat. Silakan konfirmasi email terlebih dahulu lalu masuk.';
      return;
    }

    await enterApp(data.user);
    showToast('Akun berhasil dibuat.');
  } catch (err) {
    $('registerMessage').textContent = `Gagal mendaftar: ${err.message}`;
  } finally {
    setButtonLoading(submitBtn, false, 'Mendaftarkan...', 'Daftar Akun');
  }
});

$('logoutButton').addEventListener('click', signOut);

document.querySelectorAll('[data-nav]').forEach((button) => button.addEventListener('click', () => {
  if (button.dataset.nav === 'add') {
    returnPageAfterForm = document.querySelector('.page.active-page')?.id?.replace('page-', '') || 'dashboard';
    resetTransactionForm();
  }
  navigate(button.dataset.nav);
}));

document.querySelectorAll('.segment').forEach((button) => button.addEventListener('click', () => setTransactionKind(button.dataset.kind)));
$('categoryChoices').addEventListener('click', (event) => {
  const button = event.target.closest('[data-category]');
  if (button) renderCategoryChoices(button.dataset.category);
});
attachCurrencyFormatter($('transactionAmount'));
$('transactionDate').addEventListener('change', updateFormDateDisplay);
$('transactionForm').addEventListener('submit', saveTransaction);
$('cancelTransaction').addEventListener('click', () => {
  const target = editingTransactionId ? returnPageAfterForm : 'dashboard';
  resetTransactionForm();
  navigate(target);
});

$('transactionTableBody').addEventListener('click', (event) => {
  const edit = event.target.closest('[data-edit]');
  const del = event.target.closest('[data-delete]');
  if (edit) startEditTransaction(edit.dataset.edit);
  if (del) deleteTransaction(del.dataset.delete);
});

document.querySelectorAll('[data-filter]').forEach((button) => button.addEventListener('click', () => {
  activeHistoryType = button.dataset.filter;
  document.querySelectorAll('[data-filter]').forEach((item) => item.classList.toggle('selected', item === button));
  renderHistory();
}));
$('historyCategoryFilters').addEventListener('click', (event) => {
  const button = event.target.closest('[data-category-filter]');
  if (!button) return;
  activeHistoryCategory = activeHistoryCategory === button.dataset.categoryFilter ? 'all' : button.dataset.categoryFilter;
  renderHistory();
});
$('transactionSearch').addEventListener('input', renderHistory);
$('historyMonth').addEventListener('change', () => {
  activeHistoryMonth = $('historyMonth').value || 'all';
  activeHistoryDate = '';
  $('historyDate').value = '';
  renderHistory();
});
$('historyDate').addEventListener('change', () => {
  activeHistoryDate = $('historyDate').value || '';
  renderHistory();
});
$('clearHistoryDate').addEventListener('click', () => {
  activeHistoryDate = '';
  $('historyDate').value = '';
  renderHistory();
});

$('previousMonth').addEventListener('click', () => {
  const [year, month] = reportMonth.split('-').map(Number);
  const date = new Date(year, month - 2, 1);
  reportMonth = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  renderReport();
});
$('nextMonth').addEventListener('click', () => {
  const [year, month] = reportMonth.split('-').map(Number);
  const date = new Date(year, month, 1);
  reportMonth = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  renderReport();
});

attachCurrencyFormatter($('monthlyBudget'), (value) => {
  const monthExpense = totals(monthTransactions(reportMonth)).expense;
  renderBudget(monthExpense, value);
});
async function commitBudgetChange() {
  if (!sb || !currentUser) return;
  const value = parseNumericInput($('monthlyBudget').value);
  if (!currentUser.budgets) currentUser.budgets = {};

  try {
    if (value > 0) {
      const { error } = await sb
        .from('monthly_budgets')
        .upsert(
          {
            user_id: currentUser.id,
            month: reportMonth,
            amount: value,
            updated_at: new Date().toISOString()
          },
          { onConflict: 'user_id,month' }
        );
      if (error) throw error;
      currentUser.budgets[reportMonth] = value;
      showToast('Target pengeluaran bulanan disimpan.');
    } else {
      const { error } = await sb
        .from('monthly_budgets')
        .delete()
        .eq('user_id', currentUser.id)
        .eq('month', reportMonth);
      if (error) throw error;
      delete currentUser.budgets[reportMonth];
      showToast('Target pengeluaran bulan ini dihapus.');
    }
    renderReport();
  } catch (err) {
    showToast(`Gagal menyimpan target: ${err.message}`);
  }
}
$('monthlyBudget').addEventListener('change', commitBudgetChange);
$('monthlyBudget').addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    $('monthlyBudget').blur();
  }
});

$('exportButton').addEventListener('click', exportExcel);
$('profileButton').addEventListener('click', () => showToast(`Masuk sebagai ${currentUser?.name || 'Pengguna'}`));

// INISIALISASI & PULIHKAN SESI SUPABASE
resetTransactionForm();
$('rememberMe').checked = usePersistentStorage;
(async function initSession() {
  if (!sb) return;
  try {
    const { data: { session } } = await sb.auth.getSession();
    if (session?.user) {
      await enterApp(session.user);
    }
  } catch {
    // Abaikan jika belum ada sesi aktif
  }
})();
