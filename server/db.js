import { createClient } from "@libsql/client";
import bcrypt from "bcryptjs";
import fs from "node:fs";
import path from "node:path";

// Database: Turso (libSQL) saat DATABASE_URL diisi, file SQLite lokal saat development.
const REMOTE = !!process.env.DATABASE_URL;
let url = process.env.DATABASE_URL;
if (!REMOTE) {
  const file = process.env.DB_PATH || path.resolve("data/tumbuh.db");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  url = "file:" + file.replace(/\\/g, "/");
}
const client = createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN });

const toObj = (rs) => rs.rows.map((r) => Object.fromEntries(rs.columns.map((c, i) => [c, r[i]])));
const norm = (args) => args.map((v) => (v === undefined ? null : typeof v === "boolean" ? Number(v) : v));

// API mirip better-sqlite3, tetapi async: await db.prepare(sql).get/all/run(...args)
export const db = {
  prepare(sql) {
    return {
      sql,
      async get(...args) { return toObj(await client.execute({ sql, args: norm(args) }))[0]; },
      async all(...args) { return toObj(await client.execute({ sql, args: norm(args) })); },
      async run(...args) {
        const rs = await client.execute({ sql, args: norm(args) });
        return { changes: rs.rowsAffected, lastInsertRowid: rs.lastInsertRowid === undefined ? null : Number(rs.lastInsertRowid) };
      },
      bind(...args) { return { sql, args: norm(args) }; },
    };
  },
  exec(sql) { return client.executeMultiple(sql); },
  async batch(stmts) { for (let i = 0; i < stmts.length; i += 400) await client.batch(stmts.slice(i, i + 400), "write"); },
};

export const DEMO_PASSWORD = "tumbuh123";

async function init() {
if (!REMOTE) await db.exec("PRAGMA journal_mode = WAL;");

await db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('manager','admin','field','beneficiary')),
  title TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  program_access TEXT NOT NULL DEFAULT '-',
  status TEXT NOT NULL DEFAULT 'Aktif',
  last_active TEXT,
  beneficiary_id TEXT
);
CREATE TABLE IF NOT EXISTS programs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT UNIQUE NOT NULL,
  period TEXT NOT NULL,
  manager TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Aktif'
);
CREATE TABLE IF NOT EXISTS beneficiaries (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  program TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Rentan',
  trend TEXT NOT NULL DEFAULT 'Stagnan',
  last_checkin TEXT,
  color TEXT NOT NULL DEFAULT '#DBEAFE',
  phone TEXT,
  family_size INTEGER,
  address TEXT,
  officer TEXT,
  consent_date TEXT,
  photo TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS checkins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  beneficiary_id TEXT NOT NULL REFERENCES beneficiaries(id),
  officer TEXT NOT NULL,
  business_condition TEXT,
  income_change TEXT,
  basic_needs TEXT,
  note TEXT,
  review_status TEXT NOT NULL DEFAULT 'Menunggu Review',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS interventions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  beneficiary_id TEXT NOT NULL REFERENCES beneficiaries(id),
  date TEXT NOT NULL,
  type TEXT NOT NULL,
  description TEXT,
  officer TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS baselines (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  beneficiary_id TEXT,
  business TEXT,
  business_age TEXT,
  dependents INTEGER,
  basic_needs TEXT,
  note TEXT,
  officer TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS indicators (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  unit TEXT NOT NULL,
  frequency TEXT NOT NULL,
  group_name TEXT NOT NULL DEFAULT 'Semua program',
  description TEXT,
  status TEXT NOT NULL DEFAULT 'Menunggu Validasi'
);
CREATE TABLE IF NOT EXISTS alerts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  beneficiary_id TEXT,
  name TEXT NOT NULL,
  program TEXT NOT NULL,
  reason TEXT NOT NULL,
  severity TEXT NOT NULL,
  detected TEXT NOT NULL,
  officer TEXT NOT NULL DEFAULT 'Belum ditugaskan',
  icon TEXT NOT NULL,
  trigger TEXT, comparison TEXT, note TEXT, recommendation TEXT,
  reviewed INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS followups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  beneficiary_name TEXT NOT NULL,
  program TEXT NOT NULL,
  officer TEXT NOT NULL,
  due TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING',
  priority TEXT NOT NULL DEFAULT 'Sedang',
  instruction TEXT,
  result TEXT,
  decision TEXT,
  alert_id INTEGER REFERENCES alerts(id)
);
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Berhasil',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`);


async function seed() {
  const hasUsers = (await db.prepare("SELECT COUNT(*) AS n FROM users").get()).n;
  if (hasUsers) return;
  const hash = bcrypt.hashSync(DEMO_PASSWORD, 10);
  const ago = (minutes) => new Date(Date.now() - minutes * 60000).toISOString().replace("T", " ").slice(0, 19);

  const users = [
    ["Arif Nugroho", "arif@tumbuh.id", "manager", "Program Manager", "3 program", "Aktif", ago(30), null],
    ["Nadia Putri", "admin@tumbuh.id", "admin", "Institution Admin", "Semua program", "Aktif", ago(60), null],
    ["Rina Amalia", "rina@tumbuh.id", "field", "Field Officer", "2 program", "Aktif", ago(34), null],
    ["Dedi Pratama", "dedi@tumbuh.id", "field", "Field Officer", "1 program", "Aktif", ago(60 * 20), null],
    ["Maya Pratiwi", "maya@tumbuh.id", "manager", "Program Manager", "2 program", "Aktif", ago(60 * 22), null],
    ["Fajar Nugraha", "fajar@tumbuh.id", "field", "Field Officer", "1 program", "Nonaktif", ago(60 * 72), null],
    ["Siti Rahma", null, "beneficiary", "Mustahik", "UMKM Berdaya", "Aktif", ago(60 * 48), "MST-24018"],
  ];
  const insUser = db.prepare("INSERT INTO users (name,email,role,title,password_hash,program_access,status,last_active,beneficiary_id) VALUES (?,?,?,?,?,?,?,?,?)");
  const q = [];
  for (const u of users) q.push(insUser.bind(u[0], u[1], u[2], u[3], hash, u[4], u[5], u[6], u[7]));

  const insProgram = db.prepare("INSERT INTO programs (name,period,manager,status) VALUES (?,?,?,?)");
  for (const p of [
    ["UMKM Berdaya", "Jan–Des 2026", "Arif Nugroho", "Aktif"],
    ["Ternak Mandiri", "Mar–Des 2026", "Maya Pratiwi", "Aktif"],
    ["Warung Tumbuh", "Jan–Sep 2026", "Arif Nugroho", "Aktif"],
    ["Jahit Sejahtera", "Feb–Nov 2026", "Rahman Hakim", "Aktif"],
    ["Kebun Produktif", "Jan–Des 2025", "Maya Pratiwi", "Selesai"],
  ]) q.push(insProgram.bind(...p));

  const insB = db.prepare("INSERT INTO beneficiaries (id,name,program,status,trend,last_checkin,color,phone,family_size,address,officer,consent_date) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)");
  for (const b of [
    ["MST-24018", "Siti Rahma", "UMKM Berdaya", "Berkembang", "Membaik", "2026-06-12", "#DBEAFE", "081234567890", 4, "Sleman, Yogyakarta", "Rina Amalia", "2026-01-12"],
    ["MST-24031", "Ahmad Hidayat", "Ternak Mandiri", "Rentan", "Menurun", "2026-05-28", "#FEF3C7", "081298761234", 5, "Bantul, Yogyakarta", "Dedi Pratama", "2026-03-04"],
    ["MST-24027", "Nur Aisyah", "Jahit Sejahtera", "Mandiri", "Membaik", "2026-06-10", "#D1FAE5", "081377712345", 3, "Sleman, Yogyakarta", "Rina Amalia", "2026-02-10"],
    ["MST-24044", "Budi Santoso", "Kebun Produktif", "Berkembang", "Stagnan", "2026-06-04", "#EDE9FE", "081355598765", 4, "Kulon Progo, Yogyakarta", "Fajar Nugraha", "2025-01-15"],
    ["MST-24052", "Lina Marlina", "UMKM Berdaya", "Muzaki", "Membaik", "2026-06-14", "#D1FAE5", "081211122233", 3, "Yogyakarta Kota", "Rina Amalia", "2026-01-20"],
  ]) q.push(insB.bind(...b));

  const insInd = db.prepare("INSERT INTO indicators (name,category,unit,frequency,group_name,status) VALUES (?,?,?,?,?,?)");
  for (const i of [
    ["Pendapatan rumah tangga", "Ekonomi", "Rupiah", "Bulanan", "Semua program", "Aktif"],
    ["Status usaha produktif", "Usaha", "Pilihan", "Bulanan", "UMKM", "Aktif"],
    ["Kebutuhan dasar", "Ketahanan", "Indeks", "Triwulanan", "Semua program", "Menunggu Validasi"],
    ["Kriteria Muzaki", "Syariah", "Aturan", "Triwulanan", "Semua program", "Menunggu Validasi"],
    ["Had Kifayah", "Ekonomi", "Konfigurasi", "Tahunan", "Semua program", "Menunggu Validasi"],
  ]) q.push(insInd.bind(...i));

  const insAlert = db.prepare("INSERT INTO alerts (beneficiary_id,name,program,reason,severity,detected,officer,icon,trigger,comparison,note,recommendation) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)");
  for (const a of [
    ["MST-24031", "Ahmad Hidayat", "Ternak Mandiri", "Penurunan kondisi ekonomi", "Kritis", "2026-06-16", "Dedi Pratama", "trend", "Pendapatan usaha turun pada dua check-in berturut-turut.", "Pendapatan dan margin usaha lebih rendah dibanding baseline serta bulan sebelumnya.", "Harga pakan meningkat dan dua ekor ternak membutuhkan perawatan. Usaha tetap aktif, tetapi arus kas keluarga mulai tertekan.", "Kunjungan lapangan dalam 3 hari untuk memverifikasi kondisi ternak, biaya pakan, dan kebutuhan dukungan sementara."],
    [null, "Rina Kartika", "UMKM Berdaya", "Check-in melewati jadwal", "Sedang", "2026-06-16", "Belum ditugaskan", "clock", "Check-in belum diselesaikan 9 hari setelah tenggat.", "Tidak ada data terkini untuk membandingkan kondisi usaha sejak Mei 2026.", "Petugas sebelumnya telah mencoba menghubungi satu kali. Jadwal kunjungan perlu dikonfirmasi ulang.", "Tetapkan petugas dan jadwalkan ulang kunjungan tanpa menyimpulkan perubahan kondisi."],
    ["MST-24044", "Budi Santoso", "Kebun Produktif", "Perkembangan stagnan", "Sedang", "2026-06-15", "Fajar Nugraha", "chart", "Tiga indikator usaha tidak berubah dalam tiga periode.", "Volume panen dan jumlah pelanggan tetap sama, sementara biaya operasional meningkat ringan.", "Kualitas panen baik, tetapi pemasaran masih terbatas pada satu pengepul.", "Tinjau peluang akses pasar dan kebutuhan pendampingan penjualan."],
    [null, "Maya Lestari", "Jahit Sejahtera", "Tindak lanjut diperlukan", "Rendah", "2026-06-14", "Rina Amalia", "alert", "Petugas menandai kebutuhan dukungan alat pada check-in terakhir.", "Jumlah pesanan meningkat, tetapi kapasitas produksi belum bertambah.", "Mesin jahit utama sering mengalami gangguan dan menghambat penyelesaian pesanan.", "Verifikasi kebutuhan perbaikan alat dan dampaknya terhadap keberlanjutan usaha."],
  ]) q.push(insAlert.bind(...a));

  const insF = db.prepare("INSERT INTO followups (title,beneficiary_name,program,officer,due,status,priority) VALUES (?,?,?,?,?,?,?)");
  for (const f of [
    ["Verifikasi penurunan pendapatan", "Rina Kartika", "UMKM Berdaya", "Rina Amalia", "2026-06-18", "PENDING", "Tinggi"],
    ["Check-in kunjungan rumah", "Ahmad Hidayat", "Ternak Mandiri", "Dedi Pratama", "2026-06-19", "PENDING", "Tinggi"],
    ["Tinjau usaha ternak Ahmad", "Ahmad Hidayat", "Ternak Mandiri", "Dedi Pratama", "2026-06-19", "IN PROGRESS", "Sedang"],
    ["Pendampingan pencatatan usaha", "Siti Rahma", "Kebun Produktif", "Fajar Nugraha", "2026-06-20", "IN PROGRESS", "Sedang"],
    ["Hasil kunjungan Siti Rahma", "Siti Rahma", "Kebun Produktif", "Fajar Nugraha", "2026-06-20", "NEEDS REVIEW", "Sedang"],
    ["Review dokumen intervensi", "Nur Aisyah", "Jahit Sejahtera", "Rina Amalia", "2026-06-21", "NEEDS REVIEW", "Sedang"],
    ["Pembaruan kondisi Nur Aisyah", "Nur Aisyah", "Jahit Sejahtera", "Rina Amalia", "2026-06-21", "COMPLETED", "Selesai"],
    ["Konfirmasi jadwal pelatihan", "Rina Kartika", "UMKM Berdaya", "Rina Amalia", "2026-06-22", "COMPLETED", "Selesai"],
  ]) q.push(insF.bind(...f));

  const insA = db.prepare("INSERT INTO audit_log (actor,action,target,status,created_at) VALUES (?,?,?,?,?)");
  for (const a of [
    ["Dedi Pratama", "Memperbarui intervensi", "MST-24044", "Berhasil", ago(60 * 18)],
    ["System", "Sinkronisasi data", "18 catatan", "Berhasil", ago(120)],
    ["Nadia Putri", "Mengubah indikator", "Ketahanan dasar", "Review", ago(60)],
    ["Arif Nugroho", "Assign follow-up", "MST-24031", "Berhasil", ago(24)],
    ["Rina Amalia", "Membuat check-in", "MST-24018", "Berhasil", ago(8)],
  ]) q.push(insA.bind(...a));
  await db.batch(q);
}
await seed();

// ---- Migrasi: status awal + riwayat check-in agar statistik punya data historis ----
const cols = (await db.prepare("PRAGMA table_info(beneficiaries)").all()).map((c) => c.name);
if (!cols.includes("initial_status")) {
  await db.exec("ALTER TABLE beneficiaries ADD COLUMN initial_status TEXT");
  await db.exec("UPDATE beneficiaries SET initial_status = CASE status WHEN 'Muzaki' THEN 'Berkembang' WHEN 'Mandiri' THEN 'Rentan' ELSE 'Rentan' END");
}

async function seedHistory() {
  if ((await db.prepare("SELECT COUNT(*) AS n FROM checkins").get()).n > 0) return;
  const q = [];
  let s = 20260614;
  const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const now = new Date();
  const daysAgo = (d) => new Date(now.getTime() - d * 86400000);
  const sqlTime = (d) => d.toISOString().replace("T", " ").slice(0, 19);
  const iso = (d) => d.toISOString().slice(0, 10);

  const first = ["Siti", "Ahmad", "Nur", "Budi", "Lina", "Dewi", "Agus", "Rini", "Yusuf", "Fitri", "Hendra", "Wati", "Joko", "Sri", "Rahmat", "Ani", "Bambang", "Indah", "Eko", "Ratna", "Slamet", "Yanti", "Dian", "Teguh", "Maryam", "Ilham", "Endang", "Hasan", "Kartini", "Rudi"];
  const last = ["Rahayu", "Hidayat", "Santoso", "Wulandari", "Pratama", "Lestari", "Saputra", "Handayani", "Kurniawan", "Susanti", "Setiawan", "Maharani", "Nugroho", "Permata", "Firmansyah", "Puspita"];
  const programs = [["UMKM Berdaya", 0.3, 0.72], ["Ternak Mandiri", 0.2, 0.58], ["Warung Tumbuh", 0.18, 0.66], ["Jahit Sejahtera", 0.16, 0.76], ["Kebun Produktif", 0.16, 0.68]];
  const officers = ["Rina Amalia", "Dedi Pratama", "Fajar Nugraha"];
  const colors = ["#DBEAFE", "#FEF3C7", "#D1FAE5", "#EDE9FE"];
  const regions = ["Sleman", "Bantul", "Kulon Progo", "Gunungkidul", "Yogyakarta Kota"];

  const insB = db.prepare(`INSERT INTO beneficiaries (id,name,program,status,trend,last_checkin,color,phone,family_size,address,officer,consent_date,created_at,initial_status)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  let next = Number((await db.prepare("SELECT MAX(CAST(substr(id,5) AS INTEGER)) AS m FROM beneficiaries").get()).m) + 1;
  for (let i = 0; i < 115; i++) {
    let r = rnd(), prog = programs[0];
    for (const p of programs) { if ((r -= p[1]) <= 0) { prog = p; break; } prog = p; }
    const created = daysAgo(60 + Math.floor(rnd() * 300));
    const sr = rnd();
    const status = sr < 0.15 ? "Rentan" : sr < 0.69 ? "Berkembang" : sr < 0.92 ? "Mandiri" : "Muzaki";
    const initial = status === "Muzaki" ? "Berkembang" : rnd() < 0.75 ? "Rentan" : status === "Rentan" ? "Rentan" : "Berkembang";
    const tr = rnd();
    const trend = tr < prog[2] ? "Membaik" : tr < prog[2] + (1 - prog[2]) * 0.65 ? "Stagnan" : "Menurun";
    const name = `${pick(first)} ${pick(last)}`;
    q.push(insB.bind(`MST-${next++}`, name, prog[0], status, trend, null, pick(colors), `08${Math.floor(1e9 + rnd() * 8e9)}`,
      2 + Math.floor(rnd() * 5), `${pick(regions)}, Yogyakarta`, pick(officers), iso(created), sqlTime(created), initial));
  }
  await db.batch(q.splice(0));

  // Riwayat check-in bulanan untuk semua mustahik (kecuali yang baru didaftarkan)
  const all = await db.prepare("SELECT * FROM beneficiaries WHERE created_at < ?").all(sqlTime(daysAgo(20)));
  const insC = db.prepare("INSERT INTO checkins (beneficiary_id,officer,business_condition,income_change,basic_needs,note,review_status,created_at) VALUES (?,?,?,?,?,?,?,?)");
  const insI = db.prepare("INSERT INTO interventions (beneficiary_id,date,type,description,officer,created_at) VALUES (?,?,?,?,?,?)");
  const insBase = db.prepare("INSERT INTO baselines (beneficiary_id,business,business_age,dependents,basic_needs,note,officer,created_at) VALUES (?,?,?,?,?,?,?,?)");
  const upd = db.prepare("UPDATE beneficiaries SET last_checkin = ? WHERE id = ?");
  const business = { "UMKM Berdaya": "Warung kebutuhan harian", "Warung Tumbuh": "Warung makan", "Ternak Mandiri": "Peternakan kambing", "Jahit Sejahtera": "Jahit rumahan", "Kebun Produktif": "Kebun sayur" };
  for (const b of all) {
    const created = new Date(b.created_at.replace(" ", "T") + "Z");
    const officer = b.officer || pick(officers);
    q.push(insBase.bind(b.id, business[b.program] || "Usaha mikro", `${3 + Math.floor(rnd() * 24)} bulan`, b.family_size || 3, "Terpenuhi sebagian",
      "Usaha berjalan, pencatatan keuangan belum rutin. Pendampingan pencatatan menjadi prioritas.", officer, sqlTime(new Date(created.getTime() + 2 * 86400000))));
    q.push(insI.bind(b.id, iso(new Date(created.getTime() + 20 * 86400000)), pick(["Modal produktif", "Pelatihan", "Pendampingan"]),
      "Bantuan modal dan pendampingan untuk menambah stok serta memperbaiki pencatatan usaha.", officer, sqlTime(new Date(created.getTime() + 20 * 86400000))));
    const late = rnd() < 0.12; // sebagian sengaja terlambat check-in
    let last = null;
    for (let t = created.getTime() + 30 * 86400000; t < now.getTime() - (late ? 45 : 0) * 86400000; t += (26 + Math.floor(rnd() * 8)) * 86400000) {
      const d = new Date(t);
      const age = (now.getTime() - t) / (30 * 86400000);
      const p = b.trend === "Membaik" ? 0.75 : b.trend === "Menurun" ? 0.2 : 0.4;
      const pImprove = Math.min(0.92, p - age * 0.03 + 0.1);
      const x = rnd();
      const income = x < pImprove ? "Meningkat" : x < pImprove + 0.25 ? "Relatif sama" : "Menurun dibanding bulan lalu";
      q.push(insC.bind(b.id, officer, income === "Menurun dibanding bulan lalu" ? "Usaha aktif dengan kendala" : "Usaha aktif dan berkembang", income,
        income === "Meningkat" ? "Terpenuhi" : "Terpenuhi sebagian", "Kunjungan berkala; kondisi usaha dicatat.", "Disetujui", sqlTime(d)));
      last = d;
    }
    if (last) q.push(upd.bind(iso(last), b.id));
  }
  await db.batch(q);
}
await seedHistory();
await db.exec("CREATE TABLE IF NOT EXISTS notification_reads (user_id INTEGER NOT NULL, key TEXT NOT NULL, read_at TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (user_id, key))");
}

// Dipanggil sekali per proses (juga per cold start di Vercel)
export const ready = init();

export function audit(actor, action, target, status = "Berhasil") {
  return db.prepare("INSERT INTO audit_log (actor,action,target,status) VALUES (?,?,?,?)").run(actor, action, String(target), status);
}
