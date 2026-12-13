# TUMBUH — Graduation Intelligence

Dibangun ulang dari desain Figma Make "Platform TUMBUH".
Frontend React + Vite + TypeScript, backend Express + SQLite (bawaan Node 22.13+).

## Menjalankan (development)

```
npm install
npm run dev        # API di :3001 + web di http://localhost:5173 (proxy /api)
```

Database dibuat otomatis di `data/tumbuh.db` dan diisi data awal saat pertama jalan.
Hapus file itu untuk mengulang dari data awal.

## Produksi

```
npm run build
JWT_SECRET=<rahasia-panjang> NODE_ENV=production npm start   # satu server di :3001
```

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

Setiap perubahan dicatat di audit log.

## Struktur

- `server/index.js` — API Express
- `server/db.js` — skema & data awal SQLite
- `src/App.tsx` — semua layar
- `src/api.ts` — klien API + penyimpanan token
