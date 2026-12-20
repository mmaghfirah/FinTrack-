FINTRACK — APLIKASI PENCATATAN KEUANGAN PRIBADI MAHASISWA
=========================================================

CARA MENJALANKAN DI WINDOWS + VS CODE
1. Buka folder `fintrack-website` di VS Code (File > Open Folder).
2. Buka file `index.html`.
3. Klik kanan di area kode lalu pilih "Open with Live Server" (disarankan menggunakan Live Server atau GitHub Pages agar koneksi Supabase & penyimpanan sesi berjalan optimal).

AKUN DEMO
Email      : firah@fintrack.demo
Kata sandi : firah123
(Jika belum ada di Supabase, akun demo + 42 data contoh otomatis dibuat saat pertama kali login.)

FITUR APLIKASI
- Login dan daftar akun terhubung ke Supabase Authentication.
- Dashboard: total saldo otomatis, total pemasukan, total pengeluaran, transaksi terbaru.
- Tambah transaksi pemasukan/pengeluaran (maksimal 3 langkah).
- Ubah dan hapus transaksi.
- Daftar transaksi dengan pencarian, filter bulan/tanggal spesifik, jenis, dan kategori.
- Rekap bulanan dan target batas pengeluaran per bulan.
- Ekspor transaksi bulanan ke berkas Excel (.xlsx).
- Tampilan responsif untuk laptop dan HP.

PENYIMPANAN DATA & PRIVASI (KNF-01)
Aplikasi ini terhubung ke Supabase (Authentication + PostgreSQL) dengan Row Level Security (RLS) aktif pada tabel `transactions` dan `monthly_budgets`, sehingga setiap pengguna hanya dapat mengakses, mengubah, dan menghapus data miliknya sendiri secara tersinkronisasi di laptop maupun HP.

CATATAN RUANG LINGKUP
Fitur Transfer, Insight, pembayaran online, dan koneksi rekening bank tidak dibuat karena belum termasuk kebutuhan final yang disetujui dalam SRS/brief.

CARA MENYAMBUNGKAN KE DATABASE SUPABASE SENDIRI
1. Buat akun/project baru di https://supabase.com
2. Buka menu SQL Editor > New query, jalankan SQL berikut lalu klik Run:

   create table if not exists public.transactions (
     id uuid primary key default gen_random_uuid(),
     user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
     type text not null check (type in ('income', 'expense')),
     amount bigint not null check (amount > 0),
     category text not null,
     date date not null,
     title text not null default '',
     note text not null default '',
     created_at timestamptz not null default now()
   );

   create table if not exists public.monthly_budgets (
     id uuid primary key default gen_random_uuid(),
     user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
     month text not null,
     amount bigint not null check (amount > 0),
     updated_at timestamptz not null default now(),
     unique (user_id, month)
   );

   alter table public.transactions enable row level security;
   alter table public.monthly_budgets enable row level security;

   create policy "Users manage own transactions"
     on public.transactions for all
     using ((select auth.uid()) = user_id)
     with check ((select auth.uid()) = user_id);

   create policy "Users manage own budgets"
     on public.monthly_budgets for all
     using ((select auth.uid()) = user_id)
     with check ((select auth.uid()) = user_id);

3. Matikan konfirmasi email agar user baru langsung bisa masuk:
   Authentication > Sign In / Providers > Email > matikan "Confirm email" > Save.
4. Ambil kunci API di Project Settings > API Keys:
   - Project URL (https://xxxx.supabase.co)
   - Publishable key (sb_publishable_...) — JANGAN pernah pakai Secret key (sb_secret_...) di front-end.
5. Buka file app.js baris 3-4, lalu ganti SUPABASE_URL dan SUPABASE_PUBLISHABLE_KEY dengan milik project Supabase-mu.
6. Push ke GitHub dan aktifkan GitHub Pages (Settings > Pages > Branch main).
