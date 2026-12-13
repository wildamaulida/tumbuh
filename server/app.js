import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { db, audit, ready } from "./db.js";
import { computeStats, buildExport, toXlsx } from "./reports.js";

const JWT_SECRET = process.env.JWT_SECRET || "dev-only-secret-ganti-di-produksi";
if ((process.env.NODE_ENV === "production" || process.env.VERCEL) && !process.env.JWT_SECRET) {
  throw new Error("JWT_SECRET wajib diisi di produksi.");
}

const app = express();
app.use(express.json({ limit: "4mb" }));
// Tunggu database siap (tabel + data awal) sebelum melayani permintaan
app.use(async (req, res, next) => { await ready; next(); });

// ---------- helpers ----------
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const fmtDate = (iso) => {
  if (!iso) return "-";
  const d = new Date(iso.length <= 10 ? iso + "T00:00:00" : iso.includes("T") ? iso : iso.replace(" ", "T") + "Z");
  return `${String(d.getDate()).padStart(2, "0")} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};
const fmtWhen = (sqlTime) => {
  const d = new Date(sqlTime.replace(" ", "T") + "Z");
  const now = new Date();
  const hm = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const dayDiff = Math.round((new Date(now.toDateString()) - new Date(d.toDateString())) / 86400000);
  if (dayDiff === 0) return `Hari ini, ${hm}`;
  if (dayDiff === 1) return `Kemarin, ${hm}`;
  return `${fmtDate(d.toISOString())}, ${hm}`;
};
const initials = (name) => name.split(/\s+/).map((x) => x[0]).slice(0, 2).join("").toUpperCase();
const today = () => new Date().toISOString().slice(0, 10);
const clean = (v, max = 2000) => (typeof v === "string" ? v.trim().slice(0, max) : v == null ? null : String(v).slice(0, max));

const publicUser = (u) => ({
  id: u.id, name: u.name, email: u.email, role: u.role, title: u.title,
  initials: initials(u.name), beneficiaryId: u.beneficiary_id,
});

const beneficiaryDto = (b) => ({
  id: b.id, name: b.name, initials: initials(b.name), program: b.program, status: b.status,
  trend: b.trend, checkin: fmtDate(b.last_checkin), lastCheckinIso: b.last_checkin, color: b.color, officer: b.officer,
  phone: b.phone, familySize: b.family_size, address: b.address,
  consentDate: b.consent_date ? fmtDate(b.consent_date) : null, photo: b.photo, registered: fmtDate(b.created_at),
});

// ---------- auth ----------
async function auth(req, res, next) {
  const token = (req.headers.authorization || "").replace(/^Bearer /, "");
  let sub;
  try {
    sub = jwt.verify(token, JWT_SECRET).sub;
  } catch {
    return res.status(401).json({ error: "Silakan masuk terlebih dahulu." });
  }
  const user = await db.prepare("SELECT * FROM users WHERE id = ?").get(sub);
  if (!user || user.status !== "Aktif") return res.status(401).json({ error: "Sesi tidak valid." });
  req.user = user;
  next();
}
const allow = (...roles) => (req, res, next) =>
  roles.includes(req.user.role) ? next() : res.status(403).json({ error: "Anda tidak memiliki akses untuk tindakan ini." });

app.post("/api/auth/login", async (req, res) => {
  const identifier = clean(req.body?.identifier, 200)?.toLowerCase();
  const { password, role } = req.body || {};
  if (!identifier || !password) return res.status(400).json({ error: "Email/ID dan kata sandi wajib diisi." });
  const user = (await db.prepare("SELECT * FROM users WHERE lower(email) = ? OR lower(beneficiary_id) = ?").get(identifier, identifier));
  if (!user || !bcrypt.compareSync(String(password), user.password_hash)) {
    return res.status(401).json({ error: "Email/ID atau kata sandi salah." });
  }
  if (user.status !== "Aktif") return res.status(403).json({ error: "Akun Anda dinonaktifkan. Hubungi admin." });
  if (role && role !== user.role) {
    return res.status(403).json({ error: "Akun ini tidak terdaftar untuk peran yang dipilih." });
  }
  (await db.prepare("UPDATE users SET last_active = datetime('now') WHERE id = ?").run(user.id));
  await audit(user.name, "Masuk ke sistem", user.email || user.beneficiary_id);
  const token = jwt.sign({ sub: user.id }, JWT_SECRET, { expiresIn: "12h" });
  res.json({ token, user: publicUser(user) });
});

app.get("/api/auth/me", auth, async (req, res) => res.json({ user: publicUser(req.user) }));

app.post("/api/auth/logout", auth, async (req, res) => {
  await audit(req.user.name, "Keluar dari sistem", req.user.email || req.user.beneficiary_id);
  res.json({ ok: true });
});

// ---------- pengaturan akun ----------
app.patch("/api/auth/profile", auth, async (req, res) => {
  const name = clean(req.body.name, 120);
  if (!name || name.length < 3) return res.status(400).json({ error: "Nama minimal 3 karakter." });
  (await db.prepare("UPDATE users SET name = ? WHERE id = ?").run(name, req.user.id));
  await audit(name, "Memperbarui profil", req.user.email || req.user.beneficiary_id);
  res.json({ user: publicUser((await db.prepare("SELECT * FROM users WHERE id = ?").get(req.user.id))) });
});

app.post("/api/auth/password", auth, async (req, res) => {
  const { current, next } = req.body || {};
  if (!bcrypt.compareSync(String(current || ""), req.user.password_hash)) return res.status(400).json({ error: "Kata sandi saat ini salah." });
  if (typeof next !== "string" || next.length < 8) return res.status(400).json({ error: "Kata sandi baru minimal 8 karakter." });
  if (next === current) return res.status(400).json({ error: "Kata sandi baru harus berbeda dari yang lama." });
  (await db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(bcrypt.hashSync(next, 10), req.user.id));
  await audit(req.user.name, "Mengganti kata sandi", req.user.email || req.user.beneficiary_id);
  res.json({ ok: true });
});

// ---------- beneficiaries ----------
app.get("/api/beneficiaries", auth, async (req, res) => {
  const rows = req.user.role === "beneficiary"
    ? (await db.prepare("SELECT * FROM beneficiaries WHERE id = ?").all(req.user.beneficiary_id))
    : (await db.prepare("SELECT * FROM beneficiaries ORDER BY created_at DESC, id").all());
  res.json(rows.map(beneficiaryDto));
});

app.get("/api/beneficiaries/:id", auth, async (req, res) => {
  if (req.user.role === "beneficiary" && req.user.beneficiary_id !== req.params.id) return res.status(403).json({ error: "Akses ditolak." });
  const b = (await db.prepare("SELECT * FROM beneficiaries WHERE id = ?").get(req.params.id));
  if (!b) return res.status(404).json({ error: "Mustahik tidak ditemukan." });
  const checkins = (await db.prepare("SELECT * FROM checkins WHERE beneficiary_id = ? ORDER BY created_at DESC").all(b.id))
    .map((c) => ({ ...c, date: fmtDate(c.created_at) }));
  const interventions = (await db.prepare("SELECT * FROM interventions WHERE beneficiary_id = ? ORDER BY date DESC").all(b.id))
    .map((i) => ({ ...i, date: fmtDate(i.date) }));
  const baseline = (await db.prepare("SELECT * FROM baselines WHERE beneficiary_id = ? ORDER BY created_at LIMIT 1").get(b.id));
  if (req.user.role !== "beneficiary") await audit(req.user.name, "Membuka profil mustahik", b.id);
  res.json({ ...beneficiaryDto(b), initialStatus: b.initial_status, checkins, interventions, baseline: baseline ? { ...baseline, date: fmtDate(baseline.created_at) } : null });
});

app.post("/api/beneficiaries", auth, allow("field", "manager", "admin"), async (req, res) => {
  const name = clean(req.body.name, 120);
  const program = clean(req.body.program, 120);
  if (!name) return res.status(400).json({ error: "Nama lengkap wajib diisi." });
  if (!program || !(await db.prepare("SELECT 1 FROM programs WHERE name = ?").get(program))) return res.status(400).json({ error: "Program tidak valid." });
  if (!req.body.consent) return res.status(400).json({ error: "Persetujuan (consent) mustahik wajib dicatat." });
  const photo = typeof req.body.photo === "string" && req.body.photo.startsWith("data:image/") ? req.body.photo : null;
  const last = (await db.prepare("SELECT id FROM beneficiaries ORDER BY CAST(substr(id,5) AS INTEGER) DESC LIMIT 1").get());
  const id = `MST-${Number(last?.id.slice(4) || 24000) + 1}`;
  const colors = ["#DBEAFE", "#FEF3C7", "#D1FAE5", "#EDE9FE"];
  (await db.prepare(`INSERT INTO beneficiaries (id,name,program,status,trend,last_checkin,color,phone,family_size,address,officer,consent_date,photo,initial_status)
    VALUES (?,?,?,'Rentan','Stagnan',NULL,?,?,?,?,?,?,?,'Rentan')`).run(
    id, name, program, colors[Math.floor(Math.random() * colors.length)], clean(req.body.phone, 30),
    Number(req.body.familySize) || null, clean(req.body.address, 500), clean(req.body.officer, 120) || req.user.name,
    clean(req.body.consentDate, 10) || today(), photo));
  await audit(req.user.name, "Mendaftarkan mustahik", id);
  res.status(201).json(beneficiaryDto((await db.prepare("SELECT * FROM beneficiaries WHERE id = ?").get(id))));
});

// ---------- check-ins, interventions, baselines ----------
app.post("/api/checkins", auth, allow("field", "manager"), async (req, res) => {
  const b = (await db.prepare("SELECT * FROM beneficiaries WHERE id = ?").get(clean(req.body.beneficiaryId, 20)));
  if (!b) return res.status(400).json({ error: "Mustahik tidak ditemukan." });
  const income = clean(req.body.incomeChange, 100) || "";
  (await db.prepare("INSERT INTO checkins (beneficiary_id,officer,business_condition,income_change,basic_needs,note) VALUES (?,?,?,?,?,?)")
    .run(b.id, req.user.name, clean(req.body.businessCondition, 200), income, clean(req.body.basicNeeds, 200), clean(req.body.note)));
  const trend = income.startsWith("Meningkat") ? "Membaik" : income.startsWith("Menurun") ? "Menurun" : "Stagnan";
  (await db.prepare("UPDATE beneficiaries SET last_checkin = ?, trend = ? WHERE id = ?").run(today(), trend, b.id));
  await audit(req.user.name, "Membuat check-in", b.id);
  res.status(201).json({ ok: true });
});

app.post("/api/interventions", auth, allow("field", "manager"), async (req, res) => {
  const id = clean(req.body.beneficiaryId, 20);
  if (!(await db.prepare("SELECT 1 FROM beneficiaries WHERE id = ?").get(id))) return res.status(400).json({ error: "Mustahik tidak ditemukan." });
  (await db.prepare("INSERT INTO interventions (beneficiary_id,date,type,description,officer) VALUES (?,?,?,?,?)")
    .run(id, clean(req.body.date, 10) || today(), clean(req.body.type, 100) || "Pendampingan", clean(req.body.description), req.user.name));
  await audit(req.user.name, "Mencatat intervensi", id);
  res.status(201).json({ ok: true });
});

app.post("/api/baselines", auth, allow("field", "manager"), async (req, res) => {
  (await db.prepare("INSERT INTO baselines (beneficiary_id,business,business_age,dependents,basic_needs,note,officer) VALUES (?,?,?,?,?,?,?)")
    .run(clean(req.body.beneficiaryId, 20), clean(req.body.business, 200), clean(req.body.businessAge, 50),
      Number(req.body.dependents) || null, clean(req.body.basicNeeds, 200), clean(req.body.note), req.user.name));
  await audit(req.user.name, "Mencatat baseline", clean(req.body.beneficiaryId, 20) || "Draft baseline");
  res.status(201).json({ ok: true });
});

// ---------- early warning & follow-up ----------
app.get("/api/alerts", auth, allow("manager", "admin"), async (req, res) => {
  res.json((await db.prepare("SELECT * FROM alerts WHERE reviewed = 0 ORDER BY CASE severity WHEN 'Kritis' THEN 0 WHEN 'Sedang' THEN 1 ELSE 2 END, detected DESC").all())
    .map((a) => ({ ...a, date: fmtDate(a.detected) })));
});

app.patch("/api/alerts/:id/review", auth, allow("manager"), async (req, res) => {
  const a = (await db.prepare("SELECT * FROM alerts WHERE id = ?").get(req.params.id));
  if (!a) return res.status(404).json({ error: "Alert tidak ditemukan." });
  (await db.prepare("UPDATE alerts SET reviewed = 1 WHERE id = ?").run(a.id));
  await audit(req.user.name, "Meninjau early warning", a.beneficiary_id || a.name);
  res.json({ ok: true });
});

// ---------- notifications ----------
const toIso = (v) => !v ? null : v.length <= 10 ? v + "T00:00:00" : v.includes("T") ? v : v.replace(" ", "T") + "Z";

async function buildNotifications(user) {
  const list = [];
  const push = (n) => list.push({ ...n, time: toIso(n.time) });
  if (user.role === "manager") {
    for (const a of (await db.prepare("SELECT * FROM alerts WHERE reviewed = 0 ORDER BY detected DESC LIMIT 15").all()))
      push({ key: "alert:" + a.id, kind: a.severity === "Kritis" ? "danger" : "warning", title: `Early warning ${a.severity.toLowerCase()}: ${a.name}`, body: `${a.reason} · ${a.program}`, time: a.detected, page: "warning" });
    for (const c of (await db.prepare("SELECT c.*, b.name FROM checkins c JOIN beneficiaries b ON b.id = c.beneficiary_id WHERE c.review_status = 'Menunggu Review' ORDER BY c.created_at DESC LIMIT 8").all()))
      push({ key: "checkin:" + c.id, kind: "info", title: `Check-in baru menunggu review`, body: `${c.name} (${c.beneficiary_id}) oleh ${c.officer}`, time: c.created_at, page: "monitoring" });
    for (const f of (await db.prepare("SELECT * FROM followups WHERE status = 'COMPLETED' ORDER BY id DESC LIMIT 5").all()))
      push({ key: "followup-done:" + f.id, kind: "success", title: "Follow-up selesai", body: `${f.title} · ${f.officer}`, time: f.due, page: "followup" });
  } else if (user.role === "admin") {
    for (const i of (await db.prepare("SELECT * FROM indicators WHERE status = 'Menunggu Validasi'").all()))
      push({ key: "indicator:" + i.id, kind: "warning", title: "Indikator menunggu validasi", body: `${i.name} · ${i.group_name}`, time: null, page: "indicators" });
    for (const u of (await db.prepare("SELECT * FROM users WHERE status != 'Aktif'").all()))
      push({ key: "user-inactive:" + u.id, kind: "info", title: "Akun pengguna nonaktif", body: `${u.name} · ${u.title}`, time: u.last_active, page: "users" });
    for (const l of (await db.prepare("SELECT * FROM audit_log WHERE action NOT LIKE 'Masuk%' AND action NOT LIKE 'Keluar%' ORDER BY id DESC LIMIT 10").all()))
      push({ key: "audit:" + l.id, kind: l.status === "Berhasil" ? "info" : "danger", title: `${l.action}`, body: `${l.actor} · ${l.target}`, time: l.created_at, page: "audit" });
  } else if (user.role === "field") {
    for (const f of (await db.prepare("SELECT * FROM followups WHERE officer = ? AND status != 'COMPLETED' ORDER BY due").all(user.name)))
      push({ key: "task:" + f.id, kind: f.priority === "Tinggi" ? "danger" : "warning", title: "Tugas follow-up dari manajer", body: `${f.title} · tenggat ${fmtDate(f.due)}`, time: f.due, page: "tasks" });
    for (const b of (await db.prepare("SELECT * FROM beneficiaries WHERE officer = ? AND (last_checkin IS NULL OR last_checkin < date('now','-30 day')) ORDER BY last_checkin LIMIT 10").all(user.name)))
      push({ key: `due:${b.id}:${b.last_checkin || "none"}`, kind: "info", title: `Check-in jatuh tempo: ${b.name}`, body: `${b.id} · ${b.program} · terakhir ${b.last_checkin ? fmtDate(b.last_checkin) : "belum pernah"}`, time: b.last_checkin, page: "checkin" });
  } else if (user.role === "beneficiary" && user.beneficiary_id) {
    for (const c of (await db.prepare("SELECT * FROM checkins WHERE beneficiary_id = ? ORDER BY created_at DESC LIMIT 6").all(user.beneficiary_id)))
      push({ key: "my-checkin:" + c.id, kind: "success", title: "Kunjungan pendamping tercatat", body: `Check-in oleh ${c.officer}${c.business_condition ? " · usaha " + c.business_condition.toLowerCase() : ""}`, time: c.created_at, page: "journey" });
    const me = (await db.prepare("SELECT * FROM beneficiaries WHERE id = ?").get(user.beneficiary_id));
    if (me) for (const f of (await db.prepare("SELECT * FROM followups WHERE beneficiary_name = ? ORDER BY due DESC LIMIT 5").all(me.name)))
      push({ key: "my-followup:" + f.id + ":" + f.status, kind: f.status === "COMPLETED" ? "success" : "info", title: f.status === "COMPLETED" ? "Pendampingan telah selesai" : "Pendamping akan menghubungi Anda", body: `${f.officer} · jadwal ${fmtDate(f.due)}`, time: f.due, page: "home" });
    if (me && !me.last_checkin) push({ key: "welcome:" + me.id, kind: "info", title: "Selamat datang di program " + me.program, body: "Pendamping Anda akan menjadwalkan check-in pertama.", time: me.created_at, page: "home" });
    for (const i of (await db.prepare("SELECT * FROM interventions WHERE beneficiary_id = ? ORDER BY date DESC LIMIT 4").all(user.beneficiary_id)))
      push({ key: "my-intervention:" + i.id, kind: "info", title: "Intervensi program baru", body: i.type || i.title || "Pendampingan program", time: i.date, page: "journey" });
  }
  const read = new Set((await db.prepare("SELECT key FROM notification_reads WHERE user_id = ?").all(user.id)).map((r) => r.key));
  const rank = { danger: 0, warning: 1, info: 2, success: 3 };
  list.sort((a, b) => rank[a.kind] - rank[b.kind] || (b.time || "").localeCompare(a.time || ""));
  const items = list.map((n) => ({ ...n, read: read.has(n.key) }));
  return { items, unread: items.filter((n) => !n.read).length };
}

app.get("/api/notifications", auth, async (req, res) => res.json(await buildNotifications(req.user)));

app.post("/api/notifications/read", auth, async (req, res) => {
  const keys = req.body.all ? (await buildNotifications(req.user)).items.map((n) => n.key) : (Array.isArray(req.body.keys) ? req.body.keys : []);
  const stmt = db.prepare("INSERT OR IGNORE INTO notification_reads (user_id, key) VALUES (?, ?)");
  if (keys.length) await db.batch(keys.slice(0, 200).map((k) => stmt.bind(req.user.id, String(k).slice(0, 120))));
  res.json(await buildNotifications(req.user));
});

app.get("/api/officers", auth, async (req, res) => {
  res.json((await db.prepare("SELECT name FROM users WHERE role = 'field' AND status = 'Aktif' ORDER BY name").all()).map((u) => u.name));
});

app.get("/api/followups", auth, allow("manager", "admin", "field"), async (req, res) => {
  const rows = req.user.role === "field"
    ? (await db.prepare("SELECT * FROM followups WHERE officer = ? ORDER BY due").all(req.user.name))
    : (await db.prepare("SELECT * FROM followups ORDER BY due").all());
  res.json(rows.map((f) => ({ ...f, dueLabel: fmtDate(f.due) })));
});

app.post("/api/followups", auth, allow("manager"), async (req, res) => {
  const officer = clean(req.body.officer, 120);
  if (!(await db.prepare("SELECT 1 FROM users WHERE name = ? AND role = 'field'").get(officer))) return res.status(400).json({ error: "Petugas tidak valid." });
  const alert = req.body.alertId ? (await db.prepare("SELECT * FROM alerts WHERE id = ?").get(req.body.alertId)) : null;
  const title = clean(req.body.title, 200) || (alert ? `Tindak lanjut: ${alert.reason}` : null);
  if (!title) return res.status(400).json({ error: "Judul tugas wajib diisi." });
  const info = (await db.prepare("INSERT INTO followups (title,beneficiary_name,program,officer,due,status,priority,instruction,alert_id) VALUES (?,?,?,?,?,'PENDING',?,?,?)")
    .run(title, alert?.name || clean(req.body.beneficiaryName, 120) || "-", alert?.program || clean(req.body.program, 120) || "-",
      officer, clean(req.body.due, 10) || today(), alert?.severity === "Kritis" ? "Tinggi" : "Sedang", clean(req.body.instruction), alert?.id ?? null));
  if (alert) (await db.prepare("UPDATE alerts SET officer = ? WHERE id = ?").run(officer, alert.id));
  await audit(req.user.name, "Assign follow-up", alert?.beneficiary_id || alert?.name || title);
  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

app.patch("/api/followups/:id", auth, allow("manager", "field"), async (req, res) => {
  const f = (await db.prepare("SELECT * FROM followups WHERE id = ?").get(req.params.id));
  if (!f) return res.status(404).json({ error: "Tugas tidak ditemukan." });
  const status = ["PENDING", "IN PROGRESS", "NEEDS REVIEW", "COMPLETED"].includes(req.body.status) ? req.body.status : f.status;
  (await db.prepare("UPDATE followups SET status = ?, result = COALESCE(?, result), decision = COALESCE(?, decision), priority = CASE WHEN ? = 'COMPLETED' THEN 'Selesai' ELSE priority END WHERE id = ?")
    .run(status, clean(req.body.result), clean(req.body.decision, 200), status, f.id));
  await audit(req.user.name, "Memperbarui follow-up", f.title);
  res.json({ ok: true });
});

// ---------- admin ----------
app.get("/api/admin/:type", auth, allow("admin", "manager"), async (req, res) => {
  const t = req.params.type;
  if (t === "programs") {
    const rows = (await db.prepare(`SELECT p.*, (SELECT COUNT(*) FROM beneficiaries b WHERE b.program = p.name) AS n FROM programs p ORDER BY p.id`).all());
    return res.json({ desc: `${rows.length} program · ${rows.filter((r) => r.status === "Aktif").length} aktif`, rows: rows.map((p) => [p.name, p.period, String(p.n), p.manager, p.status]) });
  }
  if (req.user.role !== "admin") return res.status(403).json({ error: "Khusus admin institusi." });
  if (t === "users") {
    const rows = (await db.prepare("SELECT * FROM users WHERE role != 'beneficiary' ORDER BY id").all());
    return res.json({ desc: `${rows.length} pengguna dalam institusi`, rows: rows.map((u) => [u.name, u.title, u.program_access, u.last_active ? fmtWhen(u.last_active) : "-", u.status]) });
  }
  if (t === "indicators") {
    const rows = (await db.prepare("SELECT * FROM indicators ORDER BY id").all());
    return res.json({ desc: "Nilai tanpa validasi tidak digunakan untuk keputusan", rows: rows.map((i) => [`${i.category} · ${i.name}`, i.unit, i.frequency, i.group_name, i.status]) });
  }
  if (t === "audit") {
    const rows = (await db.prepare("SELECT * FROM audit_log ORDER BY id DESC LIMIT 200").all());
    return res.json({ desc: "Log tidak dapat diubah oleh pengguna biasa", rows: rows.map((a) => [a.actor, a.action, a.target, fmtWhen(a.created_at), a.status]) });
  }
  res.status(404).json({ error: "Data tidak dikenal." });
});

app.post("/api/indicators", auth, allow("admin"), async (req, res) => {
  const name = clean(req.body.name, 150);
  if (!name) return res.status(400).json({ error: "Nama indikator wajib diisi." });
  const category = (clean(req.body.category, 100) || "Ekonomi").replace(/ rumah tangga| usaha| dasar/i, "");
  (await db.prepare("INSERT INTO indicators (name,category,unit,frequency,description,status) VALUES (?,?,?,?,?,?)")
    .run(name, category, clean(req.body.unit, 50) || "-", clean(req.body.frequency, 50) || "Bulanan", clean(req.body.description),
      req.body.status === "Draft" ? "Draft" : "Menunggu Validasi"));
  await audit(req.user.name, "Menambah indikator", name, "Review");
  res.status(201).json({ ok: true });
});

app.get("/api/stats", auth, allow("manager", "admin"), async (req, res) => {
  const program = clean(req.query.program, 120);
  const months = Math.min(12, Math.max(3, Number(req.query.months) || 6));
  res.json(await computeStats({ program: program && program !== "Semua Program" ? program : "", months }));
});

app.get("/api/programs", auth, async (req, res) => {
  res.json((await db.prepare("SELECT name, status FROM programs ORDER BY id").all()));
});

app.get("/api/search", auth, allow("manager", "admin", "field"), async (req, res) => {
  const q = `%${(clean(req.query.q, 80) || "").toLowerCase()}%`;
  if (q === "%%") return res.json({ beneficiaries: [], programs: [], followups: [] });
  res.json({
    beneficiaries: (await db.prepare("SELECT id, name, program, status FROM beneficiaries WHERE lower(name) LIKE ? OR lower(id) LIKE ? ORDER BY name LIMIT 6").all(q, q)),
    programs: (await db.prepare("SELECT name, status FROM programs WHERE lower(name) LIKE ? LIMIT 4").all(q)),
    followups: (await db.prepare("SELECT id, title, beneficiary_name FROM followups WHERE lower(title) LIKE ? OR lower(beneficiary_name) LIKE ? LIMIT 4").all(q, q)),
  });
});

// Ekspor: ?format=json (untuk PDF di browser) atau ?format=xlsx (file Excel)
app.get("/api/export/:kind", auth, async (req, res, next) => {
  try {
    const kind = req.params.kind;
    const role = req.user.role;
    const ok = kind === "audit" ? role === "admin"
      : kind === "journey" ? (role !== "beneficiary" || req.user.beneficiary_id === req.query.id)
      : ["manager", "admin"].includes(role);
    if (!ok) return res.status(403).json({ error: "Anda tidak memiliki akses untuk ekspor ini." });
    const program = clean(req.query.program, 120);
    const data = await buildExport(kind, { program: program && program !== "Semua Program" ? program : "", id: clean(req.query.id, 20) || "" });
    if (!data) return res.status(404).json({ error: "Data ekspor tidak ditemukan." });
    const format = req.query.format === "xlsx" ? "xlsx" : "json";
    await audit(req.user.name, `Ekspor ${format === "xlsx" ? "Excel" : "PDF"}`, data.title);
    if (format === "json") return res.json(data);
    const buf = await toXlsx(data);
    const filename = `TUMBUH-${data.title.replace(/[^\w]+/g, "-").replace(/-+$/, "")}.xlsx`;
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.send(Buffer.from(buf));
  } catch (e) { next(e); }
});


// Catatan aktivitas umum (ekspor, sinkronisasi, filter) agar tercatat di audit log.
app.post("/api/activity", auth, async (req, res) => {
  const action = clean(req.body.action, 120);
  if (!action) return res.status(400).json({ error: "Aksi wajib diisi." });
  await audit(req.user.name, action, clean(req.body.target, 120) || "-");
  res.status(201).json({ ok: true });
});

app.use("/api", (req, res) => res.status(404).json({ error: "Endpoint tidak ditemukan." }));

export default app;
