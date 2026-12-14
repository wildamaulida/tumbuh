# TUMBUH — Graduation Intelligence

Dibangun ulang dari desain Figma Make "Platform TUMBUH".
Frontend React + Vite + TypeScript, backend Express + SQLite/libSQL (file lokal saat development, Turso saat online).

## Menjalankan (development)

```
npm install
npm run dev        # API di :3001 + web di http://localhost:5173 (proxy /api)
```

Jika port 3001 sedang dipakai: jalankan API dengan `PORT=3011` dan web dengan `API_URL=http://localhost:3011`.

Database dibuat otomatis di `data/tumbuh.db` dan diisi data awal saat pertama jalan.
Hapus file itu untuk mengulang dari data awal.

## Deploy ke Vercel + Turso (gratis)

1. **Turso** (turso.tech): buat database (pilih region Singapore), lalu buat token.
   Catat *Database URL* (`libsql://...`) dan *token*-nya.
2. **Vercel** (vercel.com): *Add New → Project*, impor repo GitHub ini.
   Isi *Environment Variables* sebelum klik Deploy:

   | Nama | Isi |
   |---|---|
   | `DATABASE_URL` | URL dari Turso (`libsql://...`) |
   | `DATABASE_AUTH_TOKEN` | token dari Turso |
   | `JWT_SECRET` | teks acak panjang (contoh: hasil `node -e "console.log(crypto.randomBytes(32).toString('hex'))"`) |

3. Deploy. Buka situsnya sekali: permintaan pertama membuat tabel dan data awal di Turso (beberapa detik).

Setiap `git push` ke branch utama otomatis men-deploy ulang. Konfigurasi ada di `vercel.json`
(`api/index.js` menjalankan Express sebagai fungsi serverless; frontend dari `dist/`).

## Produksi di server sendiri

```
npm run build
JWT_SECRET=<rahasia-panjang> NODE_ENV=production npm start   # satu server di :3001
```
Tambahkan `DATABASE_URL` dan `DATABASE_AUTH_TOKEN` untuk memakai Turso; tanpa itu data disimpan di `data/tumbuh.db`.

## Akun demo (kata sandi semua: `tumbuh123`)

| Peran    | Login              |
|----------|--------------------|
| Manager  | arif@tumbuh.id     |
| Admin    | admin@tumbuh.id    |
| Petugas  | rina@tumbuh.id (juga dedi@tumbuh.id) |
| Mustahik | MST-24018          |

## API utama

| Endpoint | Akses | Fungsi |
|---|---|---|
| `POST /api/auth/login` · `GET /api/auth/me` · `POST /api/auth/logout` | publik / login | Login JWT, peran harus cocok |
| `GET/POST /api/beneficiaries`, `GET /api/beneficiaries/:id` | semua (mustahik hanya datanya sendiri) | Data mustahik |
| `POST /api/checkins`, `/api/interventions`, `/api/baselines` | petugas, manager | Catat kegiatan lapangan |
| `GET /api/alerts`, `PATCH /api/alerts/:id/review` | manager, admin | Early warning |
| `GET/POST /api/followups`, `PATCH /api/followups/:id` | manager (petugas: tugasnya sendiri) | Papan tindak lanjut |
| `GET /api/admin/{programs,users,indicators,audit}` | admin | Tabel admin |
| `POST /api/indicators` | admin | Tambah indikator |
| `GET /api/stats`, `GET /api/programs`, `GET /api/search` | manager, admin (search: + petugas) | Statistik dashboard, daftar program, pencarian |
| `GET /api/export/:kind?format=json\|xlsx` | sesuai jenis | Data ekspor PDF / file Excel |
| `GET /api/notifications`, `POST /api/notifications/read` | semua | Notifikasi per peran |
| `PATCH /api/auth/profile`, `POST /api/auth/password` | semua | Pengaturan akun |
| `GET /api/dashboard?program=&months=` | manager, admin | 6 KPI + pembanding periode, tahap pertumbuhan, tren dampak, perlu perhatian |
| `GET /api/activities` | manager, admin | Umpan aktivitas (dari audit log) |
| `GET /api/monitoring/schedule` | manager, admin, petugas (miliknya) | Jadwal terlambat / mendatang / selesai / kunjungan tambahan + kualitas data |
| `PATCH /api/beneficiaries/:id/stage` | manager | Ubah tahap pertumbuhan (alasan wajib; Graduated perlu konfirmasi) |
| `GET /api/checkins/:id/evidence` | sesuai akses mustahik | Foto bukti kunjungan |
| `GET /api/graduation` | manager, admin | Pipeline tahap, kandidat + asesmen 5 dimensi, riwayat graduasi |
| `GET /api/warnings`, `POST /api/warnings/review` | manager (petugas: miliknya, baca saja) | Early warning berbasis aturan + status tinjauan/tindak lanjut |
| `GET /api/insight` | manager, admin | Perbandingan program, faktor kemajuan (observasional), kinerja petugas |
| `GET /api/impact-report` | manager, admin | Laporan dampak agregat: outcome median vs baseline, kebutuhan dasar, tahap, aktivitas |
| `POST /api/portal/requests` | mustahik | Koreksi data / bantuan / keberatan → tugas untuk petugas |

Setiap perubahan dicatat di audit log.

## Tahap pertumbuhan & analitik

- Lima tahap: Baru Terdaftar → Dalam Pendampingan → Berkembang → Menuju Mandiri → Graduated. Riwayat perubahan disimpan di `stage_history`; pindah ke Graduated hanya lewat persetujuan manajer.
- Risiko, status monitoring, dan kandidat graduasi dihitung dengan **aturan transparan** di `server/intel.js` (bukan AI). Aturannya ditampilkan di aplikasi.
- Check-in tidak pernah menimpa data lama. Duplikat pada tanggal yang sama perlu konfirmasi; `clientId` mencegah kiriman ganda dari antrean offline.
- **Data contoh:** angka ekonomi (omzet, pendapatan, tabungan, dst.) untuk data awal dibuat otomatis dan ditandai `is_sample = 1`. Di aplikasi muncul label "Data contoh". Data yang diinput pengguna tidak pernah ditandai contoh.
- Alur follow-up: Belum dimulai → Dikerjakan → Menunggu review → Selesai. Petugas tidak bisa menutup tugas sendiri; manajer menyetujui atau mengembalikan dengan catatan.
- Early warning yang ditinjau manajer disembunyikan dari "Belum ditangani" selama 30 hari, kecuali kondisinya memburuk.
- Migrasi skema (`migrateV2` di `server/db.js`) bersifat aditif dan berjalan otomatis sekali saat server pertama kali menyala, termasuk di Turso.

## Struktur

- `server/app.js` — API Express (dipakai lokal dan di Vercel)
- `server/index.js` — server lokal/produksi (API + `dist/`)
- `api/index.js` — entry point fungsi Vercel
- `server/db.js` — koneksi database (Turso/libSQL atau file lokal), skema & data awal
- `server/reports.js` — statistik dashboard & data ekspor
- `server/intel.js` — aturan tahap, risiko, KPI dashboard, detail mustahik, jadwal monitoring
- `src/App.tsx` — shell aplikasi (navigasi per peran, pencarian global, breadcrumb) + halaman lama
- `src/core.tsx` — komponen & utilitas bersama
- `src/pages/` — Dashboard, Data Mustahik + detail, Monitoring, wizard check-in 6 langkah, aplikasi petugas lapangan
- `src/ui.css`, `src/pages/field.css` — design system baru
- `src/api.ts` — klien API + penyimpanan token
