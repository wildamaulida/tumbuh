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

Setiap perubahan dicatat di audit log.

## Struktur

- `server/app.js` — API Express (dipakai lokal dan di Vercel)
- `server/index.js` — server lokal/produksi (API + `dist/`)
- `api/index.js` — entry point fungsi Vercel
- `server/db.js` — koneksi database (Turso/libSQL atau file lokal), skema & data awal
- `server/reports.js` — statistik dashboard & data ekspor
- `src/App.tsx` — semua layar
- `src/api.ts` — klien API + penyimpanan token
