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
await migrateV2();
await migrateV3();
}

// ---- Migrasi v2: tahap pertumbuhan, angka monitoring, jejak perubahan tahap ----
// Hanya MENAMBAH kolom/tabel. Data lama tidak dihapus. Angka contoh untuk data seed ditandai is_sample = 1.
async function addColumns(table, defs) {
  const have = new Set((await db.prepare(`PRAGMA table_info(${table})`).all()).map((c) => c.name));
  for (const [name, type] of defs) {
    if (have.has(name)) continue;
    try { await db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${type}`); }
    catch (e) { if (!/duplicate column/i.test(String(e.message))) throw e; } // proses lain sudah menambahkan
  }
}

const NUM = ["revenue", "expenses", "net_income", "customers", "assets", "household_income", "household_expenses", "savings", "debt"];
export const BUSINESS = {
  "UMKM Berdaya": ["Warung kebutuhan harian", "Perdagangan"],
  "Warung Tumbuh": ["Warung makan", "Kuliner"],
  "Ternak Mandiri": ["Peternakan kambing", "Peternakan"],
  "Jahit Sejahtera": ["Jahit rumahan", "Konveksi & jasa"],
  "Kebun Produktif": ["Kebun sayur", "Pertanian"],
};
const SEED_CHECKIN_NOTE = "Kunjungan berkala; kondisi usaha dicatat.";
const SEED_BASELINE_NOTE = "Usaha berjalan, pencatatan keuangan belum rutin. Pendampingan pencatatan menjadi prioritas.";
const ORIGINAL = ["MST-24018", "MST-24031", "MST-24027", "MST-24044", "MST-24052"];

async function migrateV2() {
  await addColumns("beneficiaries", [["stage", "TEXT"], ["business_type", "TEXT"], ["business_category", "TEXT"], ["updated_at", "TEXT"]]);
  await addColumns("checkins", [["visit_date", "TEXT"], ...NUM.map((n) => [n, "INTEGER"]), ["capital_use", "TEXT"], ["training", "TEXT"], ["mentoring", "TEXT"],
    ["obstacles", "TEXT"], ["assistance_needed", "TEXT"], ["evidence", "TEXT"], ["client_id", "TEXT"], ["completeness", "INTEGER"], ["is_sample", "INTEGER NOT NULL DEFAULT 0"]]);
  await addColumns("baselines", [...NUM.map((n) => [n, "INTEGER"]), ["is_sample", "INTEGER NOT NULL DEFAULT 0"]]);
  await addColumns("followups", [["beneficiary_id", "TEXT"], ["category", "TEXT"], ["created_at", "TEXT"], ["completed_at", "TEXT"], ["issue_type", "TEXT"]]);
  await db.exec(`
    CREATE TABLE IF NOT EXISTS stage_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      beneficiary_id TEXT NOT NULL,
      from_stage TEXT, to_stage TEXT NOT NULL,
      reason TEXT, actor TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_checkins_client ON checkins(client_id);
    CREATE INDEX IF NOT EXISTS idx_checkins_ben ON checkins(beneficiary_id, created_at);
    CREATE TABLE IF NOT EXISTS app_meta (key TEXT PRIMARY KEY, value TEXT);
    CREATE TABLE IF NOT EXISTS warning_reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      beneficiary_id TEXT NOT NULL,
      issue_type TEXT NOT NULL,
      severity TEXT NOT NULL,
      note TEXT,
      actor TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_warning_reviews ON warning_reviews(beneficiary_id, issue_type, created_at);
  `);
  // Jalankan pengisian sekali saja (aman bila dua instance Vercel menyala bersamaan)
  const claim = await db.prepare("INSERT OR IGNORE INTO app_meta (key, value) VALUES ('v2_backfill', datetime('now'))").run();
  if (!claim.changes) return;

  const q = [];
  for (const [program, [type, cat]] of Object.entries(BUSINESS))
    q.push(db.prepare("UPDATE beneficiaries SET business_type = COALESCE(business_type, ?), business_category = COALESCE(business_category, ?) WHERE program = ?").bind(type, cat, program));
  q.push(db.prepare("UPDATE followups SET beneficiary_id = (SELECT id FROM beneficiaries b WHERE b.name = followups.beneficiary_name LIMIT 1) WHERE beneficiary_id IS NULL").bind());
  q.push(db.prepare("UPDATE followups SET created_at = date(due, '-5 day') WHERE created_at IS NULL").bind());
  q.push(db.prepare("UPDATE followups SET category = CASE WHEN title LIKE '%check-in%' OR title LIKE '%kunjungan%' THEN 'Kunjungan' WHEN title LIKE '%dokumen%' THEN 'Administrasi' ELSE 'Pendampingan usaha' END WHERE category IS NULL").bind());
  q.push(db.prepare("UPDATE checkins SET visit_date = substr(created_at, 1, 10) WHERE visit_date IS NULL").bind());
  await db.batch(q.splice(0));

  // Riwayat contoh untuk 5 mustahik awal yang belum punya riwayat
  let s = 20261214;
  const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const sqlTime = (d) => d.toISOString().replace("T", " ").slice(0, 19);
  const now = Date.now();
  for (const id of ORIGINAL) {
    const b = await db.prepare("SELECT * FROM beneficiaries WHERE id = ?").get(id);
    if (!b || (await db.prepare("SELECT 1 FROM checkins WHERE beneficiary_id = ?").get(id))) continue;
    const start = new Date((b.consent_date || "2026-01-15") + "T08:00:00Z").getTime();
    q.push(db.prepare("UPDATE beneficiaries SET created_at = ? WHERE id = ?").bind(sqlTime(new Date(start)), id));
    q.push(db.prepare("INSERT INTO baselines (beneficiary_id,business,business_age,dependents,basic_needs,note,officer,created_at) VALUES (?,?,?,?,?,?,?,?)")
      .bind(id, BUSINESS[b.program]?.[0] || "Usaha mikro", "12 bulan", b.family_size || 3, "Terpenuhi sebagian", SEED_BASELINE_NOTE, b.officer || "Rina Amalia", sqlTime(new Date(start + 2 * 864e5))));
    q.push(db.prepare("INSERT INTO interventions (beneficiary_id,date,type,description,officer,created_at) VALUES (?,?,?,?,?,?)")
      .bind(id, new Date(start + 20 * 864e5).toISOString().slice(0, 10), "Modal produktif", "Bantuan modal dan pendampingan untuk menambah stok serta memperbaiki pencatatan usaha.", b.officer || "Rina Amalia", sqlTime(new Date(start + 20 * 864e5))));
    const p = b.trend === "Membaik" ? 0.75 : b.trend === "Menurun" ? 0.25 : 0.45;
    for (let t = start + 30 * 864e5; t < now - 5 * 864e5; t += (27 + Math.floor(rnd() * 6)) * 864e5) {
      const late = now - t < 70 * 864e5;
      const x = rnd();
      const income = b.trend === "Menurun" && late ? "Menurun dibanding bulan lalu" : x < p ? "Meningkat" : x < p + 0.25 ? "Relatif sama" : "Menurun dibanding bulan lalu";
      q.push(db.prepare("INSERT INTO checkins (beneficiary_id,officer,business_condition,income_change,basic_needs,note,review_status,created_at,visit_date) VALUES (?,?,?,?,?,?,?,?,?)")
        .bind(id, b.officer || "Rina Amalia", income.startsWith("Menurun") ? "Usaha aktif dengan kendala" : "Usaha aktif dan berkembang", income,
          income === "Meningkat" ? "Terpenuhi" : "Terpenuhi sebagian", SEED_CHECKIN_NOTE, "Disetujui", sqlTime(new Date(t)), new Date(t).toISOString().slice(0, 10)));
    }
  }
  if (q.length) await db.batch(q.splice(0));
  q.push(db.prepare("UPDATE beneficiaries SET last_checkin = (SELECT MAX(visit_date) FROM checkins c WHERE c.beneficiary_id = beneficiaries.id) WHERE id IN (" + ORIGINAL.map(() => "?").join(",") + ") AND EXISTS (SELECT 1 FROM checkins c WHERE c.beneficiary_id = beneficiaries.id)").bind(...ORIGINAL));

  // Tahap pertumbuhan dari status lama (disetujui pengguna):
  // belum baseline → Baru Terdaftar; Rentan → Dalam Pendampingan; Berkembang; Mandiri → Menuju Mandiri; Muzaki → Graduated
  q.push(db.prepare(`UPDATE beneficiaries SET stage = CASE
      WHEN NOT EXISTS (SELECT 1 FROM baselines x WHERE x.beneficiary_id = beneficiaries.id) THEN 'Baru Terdaftar'
      WHEN status = 'Berkembang' THEN 'Berkembang'
      WHEN status = 'Mandiri' THEN 'Menuju Mandiri'
      WHEN status = 'Muzaki' THEN 'Graduated'
      ELSE 'Dalam Pendampingan' END WHERE stage IS NULL`).bind());
  await db.batch(q.splice(0));

  // Angka contoh (omzet, pendapatan, aset, dst.) untuk baseline & check-in hasil seed, konsisten dengan tren tiap mustahik
  const base = { "UMKM Berdaya": 3200000, "Warung Tumbuh": 3600000, "Ternak Mandiri": 2600000, "Jahit Sejahtera": 2300000, "Kebun Produktif": 2100000 };
  const r1000 = (n) => Math.round(n / 1000) * 1000;
  const people = await db.prepare("SELECT id, program, family_size FROM beneficiaries").all();
  const bls = await db.prepare("SELECT id, beneficiary_id FROM baselines WHERE is_sample = 0 AND revenue IS NULL AND note = ?").all(SEED_BASELINE_NOTE);
  const cks = await db.prepare("SELECT id, beneficiary_id, income_change, basic_needs FROM checkins WHERE is_sample = 0 AND revenue IS NULL AND note = ? ORDER BY created_at").all(SEED_CHECKIN_NOTE);
  const blBy = new Map(bls.map((x) => [x.beneficiary_id, x]));
  const ckBy = new Map();
  for (const c of cks) (ckBy.get(c.beneficiary_id) || ckBy.set(c.beneficiary_id, []).get(c.beneficiary_id)).push(c);
  const updBl = db.prepare("UPDATE baselines SET revenue=?, expenses=?, net_income=?, customers=?, assets=?, household_income=?, household_expenses=?, savings=?, debt=?, is_sample=1 WHERE id=?");
  const updCk = db.prepare("UPDATE checkins SET revenue=?, expenses=?, net_income=?, customers=?, assets=?, household_income=?, household_expenses=?, savings=?, debt=?, completeness=100, is_sample=1 WHERE id=?");
  for (const p of people) {
    let rev = (base[p.program] || 2500000) * (0.7 + rnd() * 0.6);
    let margin = 0.3 + rnd() * 0.1, cust = 15 + Math.floor(rnd() * 40), assets = 2500000 + rnd() * 6000000;
    let other = 400000 + rnd() * 900000, savings = Math.floor(rnd() * 4) * 100000, debt = rnd() < 0.5 ? 500000 + rnd() * 1500000 : 0;
    const fam = p.family_size || 3;
    const row = () => { const exp = rev * (1 - margin), net = rev - exp, hh = net + other;
      return [r1000(rev), r1000(exp), r1000(net), Math.round(cust), r1000(assets), r1000(hh), r1000(Math.min(hh * 0.95, 450000 * fam + 300000)), r1000(savings), r1000(debt)]; };
    const bl = blBy.get(p.id);
    if (bl) q.push(updBl.bind(...row(), bl.id));
    for (const c of ckBy.get(p.id) || []) {
      const up = c.income_change?.startsWith("Meningkat"), down = c.income_change?.startsWith("Menurun");
      const f = up ? 1.04 + rnd() * 0.07 : down ? 0.86 + rnd() * 0.08 : 0.98 + rnd() * 0.04;
      rev *= f; cust = Math.max(5, cust * (up ? 1.03 + rnd() * 0.05 : down ? 0.9 + rnd() * 0.06 : 1));
      margin = Math.min(0.45, Math.max(0.2, margin + (up ? 0.005 : down ? -0.01 : 0)));
      assets *= up ? 1.01 + rnd() * 0.03 : down ? 0.99 : 1.005;
      savings = Math.max(0, savings + (up ? 50000 + rnd() * 150000 : down ? -(rnd() * 150000) : rnd() * 50000));
      debt = Math.max(0, debt + (down ? rnd() * 300000 : -(rnd() * 150000)));
      q.push(updCk.bind(...row(), c.id));
    }
  }
  await db.batch(q.splice(0));
}

// ---------- V3 (Fase 4): program, indikator, intervensi, pengaturan ----------
export const DEFAULT_SETTINGS = { institution: "LAZ Tumbuh Bersama", short: "LT", address: "Jl. Contoh No. 1, Bandung", email: "info@tumbuh.id", phone: "022-000000",
  reportFooter: "Data agregat dan terdeidentifikasi kecuali dinyatakan lain. Keputusan status tetap melalui tinjauan manusia." };
const SEED_INDICATORS = [
  // [nama, kategori, deskripsi, tipe data, satuan, frekuensi, metode skor, bobot, min, maks, metric_key, status]
  ["Omzet usaha", "Ekonomi", "Total penjualan usaha per bulan", "Angka", "Rupiah", "Bulanan", "Naik dari baseline", 20, 0, null, "revenue", "Aktif"],
  ["Pendapatan bersih usaha", "Ekonomi", "Omzet dikurangi biaya usaha per bulan", "Angka", "Rupiah", "Bulanan", "Naik dari baseline", 25, null, null, "net_income", "Aktif"],
  ["Aset produktif", "Ekonomi", "Nilai alat, stok, dan ternak yang dipakai untuk usaha", "Angka", "Rupiah", "Triwulanan", "Naik dari baseline", 10, 0, null, "assets", "Aktif"],
  ["Tabungan", "Ekonomi", "Saldo tabungan rumah tangga", "Angka", "Rupiah", "Bulanan", "Naik dari baseline", 10, 0, null, "savings", "Aktif"],
  ["Kewajiban keuangan", "Ketahanan Rumah Tangga", "Sisa utang/cicilan rumah tangga", "Angka", "Rupiah", "Bulanan", "Turun dari baseline", 5, 0, null, "debt", "Aktif"],
  ["Pertumbuhan pelanggan", "Pengembangan Usaha", "Jumlah pelanggan aktif per bulan", "Angka", "Orang", "Bulanan", "Naik dari baseline", 0, 0, null, "customers", "Aktif"],
  ["Kapasitas produksi", "Pengembangan Usaha", "Jumlah produk/jasa yang mampu dihasilkan", "Angka", "Unit", "Triwulanan", "Naik dari baseline", 0, 0, null, null, "Draft"],
  ["Keterampilan manajemen usaha", "Pengembangan Usaha", "Pencatatan keuangan dan pemisahan uang usaha", "Skala 1–5", "Skor", "Triwulanan", "Dalam rentang", 0, 1, 5, null, "Menunggu Validasi"],
  ["Partisipasi edukasi keuangan syariah", "Syariah", "Kehadiran kajian/pelatihan keuangan syariah", "Ya/Tidak", "Kehadiran", "Triwulanan", "Kategori target", 0, null, null, null, "Menunggu Validasi"],
  ["Pemahaman transaksi syariah", "Syariah", "Pemahaman akad dan transaksi yang sesuai syariah", "Skala 1–5", "Skor", "Semesteran", "Dalam rentang", 0, 1, 5, null, "Draft"],
];
const SEED_PROGRAMS = {
  "UMKM Berdaya": ["Penguatan usaha mikro perdagangan melalui modal produktif dan pendampingan pencatatan.", "Pendapatan bersih naik ≥30% dan 25% mustahik graduated dalam 12 bulan.", "2026-01-01", "2026-12-31", 180000000, "Modal produktif, Pendampingan, Pelatihan"],
  "Ternak Mandiri": ["Pengembangan peternakan kambing skala rumah tangga.", "Aset ternak bertambah dan pendapatan stabil setiap bulan.", "2026-03-01", "2026-12-31", 150000000, "Modal produktif, Pendampingan"],
  "Warung Tumbuh": ["Pendampingan warung makan dan kuliner rumahan.", "Usaha berjalan konsisten dan kebutuhan dasar terpenuhi.", "2026-01-01", "2026-09-30", 120000000, "Modal produktif, Pelatihan"],
  "Jahit Sejahtera": ["Usaha jahit rumahan dan konveksi kecil untuk ibu rumah tangga.", "Pesanan rutin dan pendapatan bersih naik ≥30%.", "2026-02-01", "2026-11-30", 90000000, "Modal produktif, Pelatihan, Pendampingan"],
  "Kebun Produktif": ["Kebun sayur pekarangan untuk ketahanan pangan dan pendapatan tambahan.", "Kebutuhan pangan terpenuhi dan hasil panen terjual rutin.", "2025-01-01", "2025-12-31", 80000000, "Modal produktif, Pendampingan"],
};
async function migrateV3() {
  await addColumns("programs", [["description", "TEXT"], ["objectives", "TEXT"], ["start_date", "TEXT"], ["end_date", "TEXT"], ["budget", "INTEGER"], ["intervention_types", "TEXT"], ["created_at", "TEXT"]]);
  await addColumns("indicators", [["data_type", "TEXT"], ["scoring", "TEXT"], ["weight", "REAL"], ["min_value", "REAL"], ["max_value", "REAL"], ["metric_key", "TEXT"], ["updated_at", "TEXT"], ["updated_by", "TEXT"]]);
  await addColumns("interventions", [["value", "INTEGER"], ["expected_outcome", "TEXT"]]);
  const claim = await db.prepare("INSERT OR IGNORE INTO app_meta (key, value) VALUES ('v3_backfill', datetime('now'))").run();
  if (!claim.changes) return;
  const q = [db.prepare("INSERT OR IGNORE INTO app_meta (key, value) VALUES ('settings', ?)").bind(JSON.stringify(DEFAULT_SETTINGS))];
  for (const [name, [desc, obj, start, end, budget, types]] of Object.entries(SEED_PROGRAMS))
    q.push(db.prepare("UPDATE programs SET description = COALESCE(description, ?), objectives = COALESCE(objectives, ?), start_date = COALESCE(start_date, ?), end_date = COALESCE(end_date, ?), budget = COALESCE(budget, ?), intervention_types = COALESCE(intervention_types, ?) WHERE name = ?")
      .bind(desc, obj, start, end, budget, types, name));
  q.push(db.prepare("UPDATE programs SET created_at = COALESCE(created_at, start_date, datetime('now'))").bind());
  // Nilai bantuan contoh untuk intervensi lama (dipakai untuk serapan anggaran)
  q.push(db.prepare(`UPDATE interventions SET value = CASE type WHEN 'Modal produktif' THEN 2000000 + (id * 7919 % 31) * 100000 WHEN 'Pelatihan' THEN 350000 + (id * 104729 % 7) * 50000 ELSE 150000 END,
    expected_outcome = CASE type WHEN 'Modal produktif' THEN 'Omzet dan pendapatan bersih naik' WHEN 'Pelatihan' THEN 'Pencatatan usaha lebih rapi' ELSE 'Kendala usaha teratasi' END WHERE value IS NULL`).bind());
  // Indikator lama dilengkapi, indikator baru ditambahkan bila namanya belum ada
  const OLD = [
    ["Pendapatan rumah tangga", "Ketahanan Rumah Tangga", "Pendapatan rumah tangga dari usaha dan sumber lain per bulan", "Angka", "Naik dari baseline", 5, 0, null, "household_income"],
    ["Status usaha produktif", "Ekonomi", "Keberlanjutan usaha: aktif berkembang, aktif dengan kendala, atau berhenti", "Pilihan", "Kategori target", 10, null, null, "business_condition"],
    ["Kebutuhan dasar", "Ketahanan Rumah Tangga", "Pemenuhan pangan, pendidikan, kesehatan, dan tempat tinggal", "Pilihan", "Kategori target", 15, null, null, "basic_needs"],
    ["Kriteria Muzaki", "Syariah", "Aturan penetapan mustahik menjadi muzaki (wajib zakat)", "Konfigurasi", "Belum ditentukan", 0, null, null, null],
    ["Had Kifayah", "Ketahanan Rumah Tangga", "Batas kecukupan kebutuhan rumah tangga sebagai acuan kelayakan", "Konfigurasi", "Belum ditentukan", 0, null, null, null],
  ];
  for (const [name, cat, desc, type, scoring, w, min, max, key] of OLD)
    q.push(db.prepare("UPDATE indicators SET category = ?, description = COALESCE(description, ?), data_type = COALESCE(data_type, ?), scoring = COALESCE(scoring, ?), weight = COALESCE(weight, ?), min_value = COALESCE(min_value, ?), max_value = COALESCE(max_value, ?), metric_key = COALESCE(metric_key, ?), group_name = 'Semua program', updated_at = COALESCE(updated_at, datetime('now')), updated_by = COALESCE(updated_by, 'Sistem') WHERE name = ?")
      .bind(cat, desc, type, scoring, w, min, max, key, name));
  q.push(db.prepare("UPDATE indicators SET data_type = COALESCE(data_type, 'Konfigurasi'), scoring = COALESCE(scoring, 'Belum ditentukan'), weight = COALESCE(weight, 0) WHERE data_type IS NULL").bind());
  await db.batch(q.splice(0));
  const have = new Set((await db.prepare("SELECT name FROM indicators").all()).map((r) => r.name.toLowerCase()));
  for (const i of SEED_INDICATORS) if (!have.has(i[0].toLowerCase()))
    q.push(db.prepare("INSERT INTO indicators (name,category,description,data_type,unit,frequency,scoring,weight,min_value,max_value,metric_key,status,group_name,updated_at,updated_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,'Semua program',datetime('now'),'Sistem')").bind(...i));
  if (q.length) await db.batch(q.splice(0));
}

// Dipanggil sekali per proses (juga per cold start di Vercel)
export const ready = init();

export function audit(actor, action, target, status = "Berhasil") {
  return db.prepare("INSERT INTO audit_log (actor,action,target,status) VALUES (?,?,?,?)").run(actor, action, String(target), status);
}
