import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { randomInt } from "node:crypto";
import { db, audit, ready } from "./db.js";
import { computeStats, buildExport, toXlsx } from "./reports.js";
import { dashboard, activities, loadAll, derive, listRow, beneficiaryDetail, schedule, completeness, graduation, warnings, insight, impactReport, programsOverview, programDetail, dataQuality, intelligence, indicatorOverview, METRIC_KEYS, SCORING, ISSUE_TYPES, STAGES, LEGACY_STATUS } from "./intel.js";
import { BUSINESS, DEFAULT_SETTINGS } from "./db.js";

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
// Batas akses data per mustahik: petugas hanya mustahik dampingannya, mustahik hanya dirinya sendiri.
const canAccess = (user, b) => !!b && (user.role === "manager" || user.role === "admin"
  || (user.role === "field" && b.officer === user.name) || (user.role === "beneficiary" && user.beneficiary_id === b.id));
const officerScope = (user) => (user.role === "field" ? user.name : "");
const num = (v) => { if (v === "" || v === null || v === undefined) return null; const n = Math.round(Number(String(v).replace(/[^\d.-]/g, ""))); return Number.isFinite(n) && n >= 0 && n < 1e11 ? n : NaN; };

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
  const ctx = await loadAll();
  const mine = ctx.people.filter((b) => canAccess(req.user, b)).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  res.json(mine.map((b) => {
    const r = derive(b, ctx);
    const row = { ...beneficiaryDto(b), ...listRow(r) };
    if (req.user.role === "beneficiary") { delete row.risk; delete row.riskReason; delete row.candidate; }
    return row;
  }));
});

app.get("/api/beneficiaries/:id", auth, async (req, res) => {
  const b = await db.prepare("SELECT * FROM beneficiaries WHERE id = ?").get(req.params.id);
  if (!b) return res.status(404).json({ error: "Mustahik tidak ditemukan." });
  if (!canAccess(req.user, b)) return res.status(403).json({ error: "Akses ditolak." });
  const detail = await beneficiaryDetail(b.id, { forBeneficiary: req.user.role === "beneficiary" });
  if (req.user.role !== "beneficiary") await audit(req.user.name, "Membuka profil mustahik", b.id);
  res.json({ ...beneficiaryDto(b), ...detail });
});

// Ubah tahap pertumbuhan: hanya manajer, wajib alasan, tercatat di jejak tahap & audit log.
app.patch("/api/beneficiaries/:id/stage", auth, allow("manager"), async (req, res) => {
  const b = await db.prepare("SELECT * FROM beneficiaries WHERE id = ?").get(req.params.id);
  if (!b) return res.status(404).json({ error: "Mustahik tidak ditemukan." });
  const stage = clean(req.body.stage, 40), reason = clean(req.body.reason, 500);
  if (!STAGES.includes(stage)) return res.status(400).json({ error: "Tahap tidak valid." });
  if (stage === b.stage) return res.status(400).json({ error: "Mustahik sudah berada di tahap ini." });
  if (!reason || reason.length < 10) return res.status(400).json({ error: "Tuliskan alasan perubahan (minimal 10 karakter)." });
  if (stage === "Graduated" && !req.body.confirm) return res.status(400).json({ error: "Graduasi memerlukan konfirmasi persetujuan manajer." });
  await db.batch([
    db.prepare("INSERT INTO stage_history (beneficiary_id, from_stage, to_stage, reason, actor) VALUES (?,?,?,?,?)").bind(b.id, b.stage, stage, reason, req.user.name),
    db.prepare("UPDATE beneficiaries SET stage = ?, status = ?, updated_at = datetime('now') WHERE id = ?").bind(stage, LEGACY_STATUS[stage], b.id),
  ]);
  await audit(req.user.name, "Mengubah tahap", b.id);
  res.json({ ok: true });
});

app.get("/api/checkins/:id/evidence", auth, async (req, res) => {
  const c = await db.prepare("SELECT c.evidence, b.* FROM checkins c JOIN beneficiaries b ON b.id = c.beneficiary_id WHERE c.id = ?").get(req.params.id);
  if (!c || !c.evidence) return res.status(404).json({ error: "Bukti tidak ditemukan." });
  if (!canAccess(req.user, c) || req.user.role === "beneficiary") return res.status(403).json({ error: "Akses ditolak." });
  res.json({ evidence: c.evidence });
});

app.get("/api/dashboard", auth, allow("manager", "admin"), async (req, res) => {
  const program = clean(req.query.program, 120);
  const months = [3, 6, 12].includes(Number(req.query.months)) ? Number(req.query.months) : 6;
  res.json(await dashboard({ program: program && program !== "Semua Program" ? program : "", months }));
});

app.get("/api/activities", auth, allow("manager", "admin"), async (req, res) => {
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20)), offset = Math.max(0, Number(req.query.offset) || 0);
  const program = clean(req.query.program, 120);
  res.json(await activities({ limit, offset, program: program && program !== "Semua Program" ? program : "" }));
});

app.get("/api/monitoring/schedule", auth, allow("manager", "admin", "field"), async (req, res) => {
  const program = clean(req.query.program, 120);
  res.json(await schedule({ officer: officerScope(req.user), program: program && program !== "Semua Program" ? program : "" }));
});

const programParam = (req) => { const p = clean(req.query.program, 120); return p && p !== "Semua Program" ? p : ""; };

app.get("/api/graduation", auth, allow("manager", "admin"), async (req, res) => {
  res.json(await graduation({ program: programParam(req) }));
});

const monthsParam = (req, def = 6) => ([3, 6, 12].includes(Number(req.query.months)) ? Number(req.query.months) : def);
app.get("/api/insight", auth, allow("manager", "admin"), async (req, res) => {
  res.json(await insight({ program: programParam(req), months: monthsParam(req) }));
});
app.get("/api/impact-report", auth, allow("manager", "admin"), async (req, res) => {
  res.json(await impactReport({ program: programParam(req), months: monthsParam(req, 12) }));
});

app.get("/api/warnings", auth, allow("manager", "admin", "field"), async (req, res) => {
  res.json(await warnings({ program: programParam(req), officer: officerScope(req.user) }));
});

app.post("/api/warnings/review", auth, allow("manager"), async (req, res) => {
  const id = clean(req.body.beneficiaryId, 20), type = clean(req.body.type, 20), note = clean(req.body.note, 500);
  if (!ISSUE_TYPES[type]) return res.status(400).json({ error: "Jenis peringatan tidak valid." });
  if (!note || note.length < 5) return res.status(400).json({ error: "Tulis catatan tinjauan (minimal 5 karakter)." });
  const ctx = await loadAll();
  const b = ctx.people.find((p) => p.id === id);
  const issue = b && derive(b, ctx)?.issues.find((i) => i[0] === type);
  if (!issue) return res.status(404).json({ error: "Peringatan ini sudah tidak aktif." });
  await db.prepare("INSERT INTO warning_reviews (beneficiary_id, issue_type, severity, note, actor) VALUES (?,?,?,?,?)").run(id, type, issue[1], note, req.user.name);
  await audit(req.user.name, "Meninjau early warning", id);
  res.status(201).json({ ok: true });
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
  const officer = req.user.role === "field" ? req.user.name : clean(req.body.officer, 120) || req.user.name;
  (await db.prepare(`INSERT INTO beneficiaries (id,name,program,status,trend,last_checkin,color,phone,family_size,address,officer,consent_date,photo,initial_status,stage,business_type,business_category,updated_at)
    VALUES (?,?,?,'Rentan','Stagnan',NULL,?,?,?,?,?,?,?,'Rentan','Baru Terdaftar',?,?,datetime('now'))`).run(
    id, name, program, colors[Math.floor(Math.random() * colors.length)], clean(req.body.phone, 30),
    Number(req.body.familySize) || null, clean(req.body.address, 500), officer,
    clean(req.body.consentDate, 10) || today(), photo, clean(req.body.businessType, 120) || BUSINESS[program]?.[0] || null, BUSINESS[program]?.[1] || null));
  await audit(req.user.name, "Mendaftarkan mustahik", id);
  res.status(201).json(beneficiaryDto((await db.prepare("SELECT * FROM beneficiaries WHERE id = ?").get(id))));
});

// ---------- check-ins, interventions, baselines ----------
// Check-in selalu disimpan sebagai catatan BARU (riwayat tidak pernah ditimpa).
app.post("/api/checkins", auth, allow("field", "manager"), async (req, res) => {
  const body = req.body || {};
  const b = await db.prepare("SELECT * FROM beneficiaries WHERE id = ?").get(clean(body.beneficiaryId, 20));
  if (!b) return res.status(400).json({ error: "Mustahik tidak ditemukan." });
  if (!canAccess(req.user, b)) return res.status(403).json({ error: "Mustahik ini bukan dampingan Anda." });
  const clientId = clean(body.clientId, 64);
  if (clientId) {
    const dup = await db.prepare("SELECT id FROM checkins WHERE client_id = ?").get(clientId);
    if (dup) return res.json({ ok: true, id: dup.id, alreadySaved: true }); // sinkronisasi ulang: tidak membuat data ganda
  }
  const visit = clean(body.visitDate, 10) || today();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(visit) || visit > today()) return res.status(400).json({ error: "Tanggal kunjungan tidak valid atau di masa depan." });
  if (visit < String(b.created_at).slice(0, 10)) return res.status(400).json({ error: "Tanggal kunjungan sebelum mustahik terdaftar." });
  const n = {};
  for (const k of ["revenue", "expenses", "netIncome", "customers", "assets", "householdIncome", "householdExpenses", "savings", "debt"]) {
    n[k] = num(body[k]);
    if (Number.isNaN(n[k])) return res.status(400).json({ error: `Nilai ${k} harus berupa angka positif.` });
  }
  if (n.netIncome == null && n.revenue != null && n.expenses != null) n.netIncome = n.revenue - n.expenses;
  const condition = clean(body.businessCondition, 200), basic = clean(body.basicNeeds, 200);
  if (!condition) return res.status(400).json({ error: "Kondisi usaha wajib diisi." });
  if (!basic) return res.status(400).json({ error: "Pemenuhan kebutuhan dasar wajib diisi." });
  const same = await db.prepare("SELECT id FROM checkins WHERE beneficiary_id = ? AND visit_date = ?").get(b.id, visit);
  if (same && !body.confirmDuplicate) return res.status(409).json({ error: "Sudah ada check-in untuk mustahik ini pada tanggal yang sama.", duplicate: true });
  let income = clean(body.incomeChange, 100);
  const prev = await db.prepare("SELECT net_income FROM checkins WHERE beneficiary_id = ? AND net_income IS NOT NULL ORDER BY visit_date DESC, id DESC LIMIT 1").get(b.id);
  if (!income && n.netIncome != null && prev) income = n.netIncome > prev.net_income * 1.03 ? "Meningkat" : n.netIncome < prev.net_income * 0.97 ? "Menurun dibanding bulan lalu" : "Relatif sama";
  income = income || "Relatif sama";
  const evidence = typeof body.evidence === "string" && body.evidence.startsWith("data:image/") && body.evidence.length < 2_500_000 ? body.evidence : null;
  const row = { revenue: n.revenue, expenses: n.expenses, customers: n.customers, assets: n.assets, household_income: n.householdIncome, savings: n.savings, business_condition: condition, income_change: income, basic_needs: basic };
  const info = await db.prepare(`INSERT INTO checkins (beneficiary_id,officer,business_condition,income_change,basic_needs,note,visit_date,revenue,expenses,net_income,customers,assets,
      household_income,household_expenses,savings,debt,capital_use,training,mentoring,obstacles,assistance_needed,evidence,client_id,completeness,created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,datetime('now'))`)
    .run(b.id, req.user.name, condition, income, basic, clean(body.note), visit, n.revenue, n.expenses, n.netIncome, n.customers, n.assets,
      n.householdIncome, n.householdExpenses, n.savings, n.debt, clean(body.capitalUse, 200), clean(body.training, 200), clean(body.mentoring, 200),
      clean(body.obstacles), clean(body.assistanceNeeded), evidence, clientId, completeness(row));
  const trend = income.startsWith("Meningkat") ? "Membaik" : income.startsWith("Menurun") ? "Menurun" : "Stagnan";
  await db.prepare("UPDATE beneficiaries SET last_checkin = MAX(COALESCE(last_checkin, ''), ?), trend = ?, updated_at = datetime('now') WHERE id = ?").run(visit, trend, b.id);
  await audit(req.user.name, "Membuat check-in", b.id);
  res.status(201).json({ ok: true, id: info.lastInsertRowid, completeness: completeness(row) });
});

app.post("/api/interventions", auth, allow("field", "manager"), async (req, res) => {
  const id = clean(req.body.beneficiaryId, 20);
  const target = await db.prepare("SELECT * FROM beneficiaries WHERE id = ?").get(id);
  if (!target) return res.status(400).json({ error: "Mustahik tidak ditemukan." });
  if (!canAccess(req.user, target)) return res.status(403).json({ error: "Mustahik ini bukan dampingan Anda." });
  (await db.prepare("INSERT INTO interventions (beneficiary_id,date,type,description,officer) VALUES (?,?,?,?,?)")
    .run(id, clean(req.body.date, 10) || today(), clean(req.body.type, 100) || "Pendampingan", clean(req.body.description), req.user.name));
  await audit(req.user.name, "Mencatat intervensi", id);
  res.status(201).json({ ok: true });
});

app.post("/api/baselines", auth, allow("field", "manager"), async (req, res) => {
  const bid = clean(req.body.beneficiaryId, 20);
  const target = bid ? await db.prepare("SELECT * FROM beneficiaries WHERE id = ?").get(bid) : null;
  if (bid && !target) return res.status(400).json({ error: "Mustahik tidak ditemukan." });
  if (target && !canAccess(req.user, target)) return res.status(403).json({ error: "Mustahik ini bukan dampingan Anda." });
  const v = {};
  for (const k of ["revenue", "expenses", "customers", "assets", "householdIncome", "savings", "debt"]) { v[k] = num(req.body[k]); if (Number.isNaN(v[k])) return res.status(400).json({ error: `Nilai ${k} harus berupa angka positif.` }); }
  (await db.prepare("INSERT INTO baselines (beneficiary_id,business,business_age,dependents,basic_needs,note,officer,revenue,expenses,net_income,customers,assets,household_income,savings,debt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
    .run(bid, clean(req.body.business, 200), clean(req.body.businessAge, 50),
      Number(req.body.dependents) || null, clean(req.body.basicNeeds, 200), clean(req.body.note), req.user.name,
      v.revenue, v.expenses, v.revenue != null && v.expenses != null ? v.revenue - v.expenses : null, v.customers, v.assets, v.householdIncome, v.savings, v.debt));
  if (target?.stage === "Baru Terdaftar") await db.batch([
    db.prepare("INSERT INTO stage_history (beneficiary_id, from_stage, to_stage, reason, actor) VALUES (?,?,?,?,?)").bind(target.id, "Baru Terdaftar", "Dalam Pendampingan", "Baseline selesai", req.user.name),
    db.prepare("UPDATE beneficiaries SET stage = 'Dalam Pendampingan', updated_at = datetime('now') WHERE id = ?").bind(target.id)]);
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
  const push = (n) => list.push({ cat: "Info", ...n, time: toIso(n.time) });
  const day = today();
  const exports = async () => { for (const l of await db.prepare("SELECT * FROM audit_log WHERE actor = ? AND action LIKE 'Ekspor%' ORDER BY id DESC LIMIT 5").all(user.name))
    push({ key: "export:" + l.id, cat: "Laporan", kind: "success", title: `${l.action} selesai`, body: l.target, time: l.created_at, page: "reports" }); };
  if (user.role === "manager") {
    const [w, intel, sch] = await Promise.all([warnings({}), intelligence({}), schedule({})]);
    for (const i of w.items.filter((x) => x.severity === "Kritis" && x.status === "Baru").slice(0, 10))
      push({ key: `warn:${i.id}:${i.type}`, cat: "Peringatan", kind: "danger", title: `Peringatan kritis: ${i.name}`, body: `${i.text} · ${i.program}`, time: null, page: "warning" });
    for (const it of intel.items.filter((x) => ["decline", "overdue", "graduation"].includes(x.key)))
      push({ key: `intel:${it.key}:${day}`, cat: it.key === "graduation" ? "Graduasi" : "Monitoring", kind: it.key === "graduation" ? "info" : "warning",
        title: it.key === "graduation" ? `${it.count} kandidat menunggu evaluasi graduasi` : it.title, body: it.action, time: day, page: it.link.page });
    const soon = sch.upcoming.filter((u) => u.due <= new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10));
    if (soon.length) push({ key: `upcoming:${day}`, cat: "Monitoring", kind: "info", title: `${soon.length} check-in jatuh tempo dalam 7 hari`, body: soon.slice(0, 3).map((u) => u.name).join(", ") + (soon.length > 3 ? `, +${soon.length - 3} lainnya` : ""), time: day, page: "monitoring" });
    for (const c of (await db.prepare("SELECT c.*, b.name FROM checkins c JOIN beneficiaries b ON b.id = c.beneficiary_id WHERE c.review_status = 'Menunggu Review' ORDER BY c.created_at DESC LIMIT 8").all()))
      push({ key: "checkin:" + c.id, cat: "Monitoring", kind: "info", title: `Check-in baru menunggu review`, body: `${c.name} (${c.beneficiary_id}) oleh ${c.officer}`, time: c.created_at, page: "monitoring" });
    const limit = new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10);
    for (const f of (await db.prepare("SELECT * FROM followups WHERE status IN ('PENDING','IN PROGRESS') AND due <= ? ORDER BY due LIMIT 10").all(limit)))
      push({ key: `fu-due:${f.id}:${f.due}`, cat: "Tindak lanjut", kind: f.due < day ? "danger" : "warning", title: f.due < day ? "Tindak lanjut melewati tenggat" : "Tenggat tindak lanjut segera", body: `${f.title} · ${f.officer} · ${fmtDate(f.due)}`, time: f.due, page: "followup" });
    for (const f of (await db.prepare("SELECT * FROM followups WHERE status = 'NEEDS REVIEW' ORDER BY due LIMIT 8").all()))
      push({ key: "fu-review:" + f.id + ":" + (f.result || "").length, cat: "Tindak lanjut", kind: "info", title: "Hasil tindak lanjut menunggu review", body: `${f.title} · ${f.officer}`, time: f.due, page: "followup" });
    for (const f of (await db.prepare("SELECT * FROM followups WHERE status = 'COMPLETED' ORDER BY id DESC LIMIT 5").all()))
      push({ key: "followup-done:" + f.id, cat: "Tindak lanjut", kind: "success", title: "Follow-up selesai", body: `${f.title} · ${f.officer}`, time: f.completed_at || f.due, page: "followup" });
    await exports();
  } else if (user.role === "admin") {
    for (const i of (await db.prepare("SELECT * FROM indicators WHERE status = 'Menunggu Validasi'").all()))
      push({ key: "indicator:" + i.id, cat: "Sistem", kind: "warning", title: "Indikator menunggu validasi", body: `${i.name} · ${i.category}`, time: i.updated_at, page: "indicators" });
    for (const u of (await db.prepare("SELECT u.*, (SELECT COUNT(*) FROM beneficiaries b WHERE b.officer = u.name) AS n FROM users u WHERE u.status != 'Aktif' AND u.role != 'beneficiary'").all()))
      push({ key: `user-inactive:${u.id}:${u.n}`, cat: "Sistem", kind: u.n ? "danger" : "info", title: u.n ? `Petugas nonaktif masih memegang ${u.n} mustahik` : "Akun pengguna nonaktif", body: `${u.name} · ${u.title}`, time: u.last_active, page: "users" });
    const dq = await dataQuality({});
    if (dq.summary.affected) push({ key: `dq:${day}`, cat: "Sistem", kind: "warning", title: `${dq.summary.affected} mustahik memiliki masalah kualitas data`, body: `Skor data bersih ${dq.summary.clean}% · ${dq.summary.byType.officer} tanpa petugas aktif · ${dq.summary.byType.duplicate} kemungkinan ganda`, time: day, page: "quality" });
    for (const l of (await db.prepare("SELECT * FROM audit_log WHERE action NOT LIKE 'Masuk%' AND action NOT LIKE 'Keluar%' AND action NOT LIKE 'Ekspor%' ORDER BY id DESC LIMIT 10").all()))
      push({ key: "audit:" + l.id, cat: "Sistem", kind: l.status === "Berhasil" ? "info" : "danger", title: `${l.action}`, body: `${l.actor} · ${l.target}`, time: l.created_at, page: "audit" });
    await exports();
  } else if (user.role === "field") {
    for (const f of (await db.prepare("SELECT * FROM followups WHERE officer = ? AND status != 'COMPLETED' ORDER BY due").all(user.name)))
      push({ key: "task:" + f.id, cat: "Tindak lanjut", kind: f.priority === "Tinggi" ? "danger" : "warning", title: "Tugas follow-up dari manajer", body: `${f.title} · tenggat ${fmtDate(f.due)}`, time: f.due, page: "tasks" });
    for (const b of (await db.prepare("SELECT * FROM beneficiaries WHERE officer = ? AND (last_checkin IS NULL OR last_checkin < date('now','-30 day')) ORDER BY last_checkin LIMIT 10").all(user.name)))
      push({ key: `due:${b.id}:${b.last_checkin || "none"}`, cat: "Monitoring", kind: "info", title: `Check-in jatuh tempo: ${b.name}`, body: `${b.id} · ${b.program} · terakhir ${b.last_checkin ? fmtDate(b.last_checkin) : "belum pernah"}`, time: b.last_checkin, page: "checkin" });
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
  const ben = alert?.beneficiary_id || clean(req.body.beneficiaryId, 20) ? await db.prepare("SELECT * FROM beneficiaries WHERE id = ?").get(alert?.beneficiary_id || clean(req.body.beneficiaryId, 20)) : null;
  const priority = ["Tinggi", "Sedang", "Rendah"].includes(req.body.priority) ? req.body.priority : alert?.severity === "Kritis" ? "Tinggi" : "Sedang";
  const issueType = ISSUE_TYPES[req.body.issueType] ? req.body.issueType : null;
  const info = (await db.prepare("INSERT INTO followups (title,beneficiary_name,program,officer,due,status,priority,instruction,alert_id,beneficiary_id,category,issue_type,created_at) VALUES (?,?,?,?,?,'PENDING',?,?,?,?,?,?,date('now'))")
    .run(title, alert?.name || ben?.name || clean(req.body.beneficiaryName, 120) || "-", alert?.program || ben?.program || clean(req.body.program, 120) || "-",
      officer, clean(req.body.due, 10) || today(), priority, clean(req.body.instruction), alert?.id ?? null, ben?.id ?? null, clean(req.body.category, 60) || "Pendampingan usaha", issueType));
  if (alert) (await db.prepare("UPDATE alerts SET officer = ? WHERE id = ?").run(officer, alert.id));
  await audit(req.user.name, "Assign follow-up", alert?.beneficiary_id || alert?.name || title);
  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

app.patch("/api/followups/:id", auth, allow("manager", "field"), async (req, res) => {
  const f = (await db.prepare("SELECT * FROM followups WHERE id = ?").get(req.params.id));
  if (!f) return res.status(404).json({ error: "Tugas tidak ditemukan." });
  const STATUSES = ["PENDING", "IN PROGRESS", "NEEDS REVIEW", "COMPLETED"];
  const status = STATUSES.includes(req.body.status) ? req.body.status : f.status;
  const isField = req.user.role === "field";
  if (isField && f.officer !== req.user.name) return res.status(403).json({ error: "Tugas ini bukan milik Anda." });
  if (isField && status === "COMPLETED") return res.status(403).json({ error: "Tugas diselesaikan setelah ditinjau manajer." });
  if (f.status === "COMPLETED" && status !== "COMPLETED") return res.status(400).json({ error: "Tugas yang sudah selesai tidak dapat dibuka kembali." });
  const result = clean(req.body.result), decision = clean(req.body.decision, 500);
  if (status === "NEEDS REVIEW" && f.status !== "NEEDS REVIEW" && !(result || f.result)) return res.status(400).json({ error: "Isi hasil tindakan sebelum mengirim untuk review." });
  // Manajer mengembalikan tugas ke petugas: wajib catatan
  const returning = !isField && f.status === "NEEDS REVIEW" && status === "IN PROGRESS";
  if (returning && (!decision || decision.length < 5)) return res.status(400).json({ error: "Tulis catatan alasan pengembalian (minimal 5 karakter)." });
  let officer = f.officer, due = f.due, priority = f.priority;
  if (!isField) {
    if (req.body.officer && req.body.officer !== f.officer) {
      if (!(await db.prepare("SELECT 1 FROM users WHERE name = ? AND role = 'field' AND status = 'Aktif'").get(req.body.officer))) return res.status(400).json({ error: "Petugas tidak valid." });
      officer = req.body.officer;
    }
    if (req.body.due && /^\d{4}-\d{2}-\d{2}$/.test(req.body.due)) due = req.body.due;
    if (["Tinggi", "Sedang", "Rendah"].includes(req.body.priority)) priority = req.body.priority;
  }
  if (status === "COMPLETED") priority = "Selesai";
  await db.prepare("UPDATE followups SET status = ?, result = COALESCE(?, result), decision = COALESCE(?, decision), officer = ?, due = ?, priority = ?, completed_at = CASE WHEN ? = 'COMPLETED' THEN COALESCE(completed_at, date('now')) ELSE completed_at END WHERE id = ?")
    .run(status, result, decision, officer, due, priority, status, f.id);
  await audit(req.user.name, "Memperbarui follow-up", f.beneficiary_id || f.title);
  res.json({ ok: true });
});


// ---------- Fase 4: administrasi institusi ----------
const MONTH3 = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const periodLabel = (s, e) => { const a = new Date(s + "T00:00:00Z"), b = new Date(e + "T00:00:00Z");
  return a.getUTCFullYear() === b.getUTCFullYear() ? `${MONTH3[a.getUTCMonth()]}–${MONTH3[b.getUTCMonth()]} ${b.getUTCFullYear()}` : `${MONTH3[a.getUTCMonth()]} ${a.getUTCFullYear()}–${MONTH3[b.getUTCMonth()]} ${b.getUTCFullYear()}`; };
const isDate = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
const IV_TYPES = ["Modal produktif", "Pelatihan", "Pendampingan"];
const PROGRAM_STATUS = ["Draft", "Aktif", "Selesai"];

async function programInput(body, current) {
  const name = clean(body.name, 80);
  if (!name || name.length < 3) return { error: "Nama program minimal 3 karakter." };
  const dup = await db.prepare("SELECT id FROM programs WHERE lower(name) = lower(?)").get(name);
  if (dup && (!current || dup.id !== current.id)) return { error: "Nama program sudah dipakai." };
  if (!isDate(body.start) || !isDate(body.end)) return { error: "Tanggal mulai dan selesai wajib diisi." };
  if (body.end < body.start) return { error: "Tanggal selesai harus setelah tanggal mulai." };
  const budget = num(body.budget);
  if (budget === null || Number.isNaN(budget)) return { error: "Alokasi anggaran harus berupa angka (Rp)." };
  const manager = clean(body.manager, 120);
  if (!(await db.prepare("SELECT 1 FROM users WHERE name = ? AND role = 'manager' AND status = 'Aktif'").get(manager))) return { error: "Pilih program manager yang aktif." };
  const types = Array.isArray(body.interventionTypes) ? body.interventionTypes.filter((t) => IV_TYPES.includes(t)) : [];
  if (!types.length) return { error: "Pilih minimal satu jenis intervensi." };
  const status = PROGRAM_STATUS.includes(body.status) ? body.status : "Aktif";
  return { v: { name, description: clean(body.description, 600) || null, objectives: clean(body.objectives, 600) || null, start: body.start, end: body.end,
    budget, manager, types: types.join(", "), status, period: periodLabel(body.start, body.end) } };
}

app.get("/api/programs/manage", auth, allow("manager", "admin"), async (req, res) => res.json(await programsOverview()));
app.get("/api/programs/:id/detail", auth, allow("manager", "admin"), async (req, res) => {
  const d = await programDetail(req.params.id);
  if (!d) return res.status(404).json({ error: "Program tidak ditemukan." });
  res.json(d);
});
app.post("/api/programs", auth, allow("admin"), async (req, res) => {
  const { v, error } = await programInput(req.body);
  if (error) return res.status(400).json({ error });
  const info = await db.prepare("INSERT INTO programs (name, period, manager, status, description, objectives, start_date, end_date, budget, intervention_types, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,datetime('now'))")
    .run(v.name, v.period, v.manager, v.status, v.description, v.objectives, v.start, v.end, v.budget, v.types);
  await audit(req.user.name, "Membuat program", v.name);
  res.status(201).json({ id: Number(info.lastInsertRowid) });
});
app.patch("/api/programs/:id", auth, allow("admin"), async (req, res) => {
  const p = await db.prepare("SELECT * FROM programs WHERE id = ?").get(req.params.id);
  if (!p) return res.status(404).json({ error: "Program tidak ditemukan." });
  const { v, error } = await programInput(req.body, p);
  if (error) return res.status(400).json({ error });
  const q = [db.prepare("UPDATE programs SET name=?, period=?, manager=?, status=?, description=?, objectives=?, start_date=?, end_date=?, budget=?, intervention_types=? WHERE id=?")
    .bind(v.name, v.period, v.manager, v.status, v.description, v.objectives, v.start, v.end, v.budget, v.types, p.id)];
  if (v.name !== p.name) for (const tbl of ["beneficiaries", "followups", "alerts"]) q.push(db.prepare(`UPDATE ${tbl} SET program = ? WHERE program = ?`).bind(v.name, p.name));
  await db.batch(q);
  const changed = [v.name !== p.name && `nama "${p.name}" → "${v.name}"`, v.status !== p.status && `status ${p.status} → ${v.status}`, v.budget !== p.budget && "anggaran", v.manager !== p.manager && "manager"].filter(Boolean);
  await audit(req.user.name, "Memperbarui program", `${v.name}${changed.length ? " (" + changed.join(", ") + ")" : ""}`);
  res.json({ ok: true });
});

const IND_STATUS = ["Draft", "Menunggu Validasi", "Aktif", "Nonaktif"];
const IND_CATEGORIES = ["Ekonomi", "Ketahanan Rumah Tangga", "Pengembangan Usaha", "Syariah"];
function indicatorInput(b) {
  const name = clean(b.name, 120);
  if (!name || name.length < 3) return { error: "Nama indikator minimal 3 karakter." };
  if (!IND_CATEGORIES.includes(b.category)) return { error: "Pilih kategori indikator." };
  const weight = Number(b.weight ?? 0);
  if (!Number.isFinite(weight) || weight < 0 || weight > 100) return { error: "Bobot harus 0–100." };
  const min = b.min === "" || b.min == null ? null : Number(b.min), max = b.max === "" || b.max == null ? null : Number(b.max);
  if ((min != null && !Number.isFinite(min)) || (max != null && !Number.isFinite(max))) return { error: "Nilai minimum/maksimum harus angka." };
  if (min != null && max != null && min > max) return { error: "Nilai minimum tidak boleh lebih besar dari maksimum." };
  const scoring = SCORING.includes(b.scoring) ? b.scoring : "Belum ditentukan";
  const metric = b.metric && METRIC_KEYS[b.metric] ? b.metric : null;
  const status = IND_STATUS.includes(b.status) ? b.status : "Draft";
  if (status === "Aktif" && weight > 0 && scoring === "Belum ditentukan") return { error: "Tentukan metode skor sebelum mengaktifkan indikator berbobot." };
  if (scoring === "Dalam rentang" && min == null && max == null) return { error: "Metode 'Dalam rentang' butuh nilai minimum atau maksimum." };
  return { v: { name, category: b.category, description: clean(b.description, 500) || null, dataType: clean(b.dataType, 40) || "Angka", unit: clean(b.unit, 40) || "-",
    frequency: ["Bulanan", "Triwulanan", "Semesteran", "Tahunan"].includes(b.frequency) ? b.frequency : "Bulanan", scoring, weight, min, max, metric, status,
    group: clean(b.group, 120) || "Semua program" } };
}
app.get("/api/indicators", auth, allow("manager", "admin"), async (req, res) => {
  const [rows, scores] = await Promise.all([db.prepare("SELECT * FROM indicators ORDER BY id").all(), indicatorOverview()]);
  res.json({ rows, scores, metrics: METRIC_KEYS, scoring: SCORING, categories: IND_CATEGORIES, statuses: IND_STATUS });
});
app.post("/api/indicators", auth, allow("admin"), async (req, res) => {
  const { v, error } = indicatorInput(req.body);
  if (error) return res.status(400).json({ error });
  await db.prepare("INSERT INTO indicators (name,category,description,data_type,unit,frequency,scoring,weight,min_value,max_value,metric_key,status,group_name,updated_at,updated_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,datetime('now'),?)")
    .run(v.name, v.category, v.description, v.dataType, v.unit, v.frequency, v.scoring, v.weight, v.min, v.max, v.metric, v.status, v.group, req.user.name);
  await audit(req.user.name, "Menambah indikator", `${v.name} (${v.status})`);
  res.status(201).json({ ok: true });
});
app.patch("/api/indicators/:id", auth, allow("admin"), async (req, res) => {
  const cur = await db.prepare("SELECT * FROM indicators WHERE id = ?").get(req.params.id);
  if (!cur) return res.status(404).json({ error: "Indikator tidak ditemukan." });
  const { v, error } = indicatorInput({ name: cur.name, category: cur.category, description: cur.description, dataType: cur.data_type, unit: cur.unit, frequency: cur.frequency,
    scoring: cur.scoring, weight: cur.weight, min: cur.min_value, max: cur.max_value, metric: cur.metric_key, status: cur.status, group: cur.group_name, ...req.body });
  if (error) return res.status(400).json({ error });
  await db.prepare("UPDATE indicators SET name=?, category=?, description=?, data_type=?, unit=?, frequency=?, scoring=?, weight=?, min_value=?, max_value=?, metric_key=?, status=?, group_name=?, updated_at=datetime('now'), updated_by=? WHERE id=?")
    .run(v.name, v.category, v.description, v.dataType, v.unit, v.frequency, v.scoring, v.weight, v.min, v.max, v.metric, v.status, v.group, req.user.name, cur.id);
  const what = [cur.status !== v.status && `status ${cur.status} → ${v.status}`, cur.weight !== v.weight && `bobot ${cur.weight ?? 0} → ${v.weight}`, cur.scoring !== v.scoring && "metode skor"].filter(Boolean);
  await audit(req.user.name, v.status === "Aktif" && cur.status !== "Aktif" ? "Memvalidasi indikator" : "Mengubah indikator", `${v.name}${what.length ? " (" + what.join(", ") + ")" : ""}`);
  res.json({ ok: true });
});

app.get("/api/users", auth, allow("admin"), async (req, res) => {
  const [users, load, tasks] = await Promise.all([
    db.prepare("SELECT id, name, email, role, title, program_access, status, last_active FROM users WHERE role != 'beneficiary' ORDER BY id").all(),
    db.prepare("SELECT officer, COUNT(*) n FROM beneficiaries WHERE officer IS NOT NULL GROUP BY officer").all(),
    db.prepare("SELECT officer, COUNT(*) n FROM followups WHERE status != 'COMPLETED' GROUP BY officer").all(),
  ]);
  const lm = new Map(load.map((r) => [r.officer, r.n])), tm = new Map(tasks.map((r) => [r.officer, r.n]));
  res.json(users.map((u) => ({ ...u, lastActive: u.last_active ? fmtWhen(u.last_active) : null, assigned: lm.get(u.name) || 0, openTasks: tm.get(u.name) || 0, self: u.id === req.user.id })));
});
const ROLE_TITLES = { manager: "Program Manager", admin: "Institution Admin", field: "Field Officer" };
app.post("/api/users", auth, allow("admin"), async (req, res) => {
  const name = clean(req.body.name, 120), email = (clean(req.body.email, 160) || "").toLowerCase();
  if (!name || name.length < 3) return res.status(400).json({ error: "Nama minimal 3 karakter." });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: "Format email tidak valid." });
  if (!ROLE_TITLES[req.body.role]) return res.status(400).json({ error: "Pilih peran pengguna." });
  if (typeof req.body.password !== "string" || req.body.password.length < 8) return res.status(400).json({ error: "Kata sandi awal minimal 8 karakter." });
  if (await db.prepare("SELECT 1 FROM users WHERE lower(email) = ?").get(email)) return res.status(400).json({ error: "Email sudah terdaftar." });
  if (await db.prepare("SELECT 1 FROM users WHERE name = ? AND role != 'beneficiary'").get(name)) return res.status(400).json({ error: "Nama pengguna sudah dipakai (dipakai sebagai nama petugas di data)." });
  const info = await db.prepare("INSERT INTO users (name,email,role,title,password_hash,program_access,status) VALUES (?,?,?,?,?,?,'Aktif')")
    .run(name, email, req.body.role, clean(req.body.title, 80) || ROLE_TITLES[req.body.role], bcrypt.hashSync(req.body.password, 10), clean(req.body.programAccess, 400) || "Semua program");
  await audit(req.user.name, "Menambah pengguna", `${name} (${ROLE_TITLES[req.body.role]})`);
  res.status(201).json({ id: Number(info.lastInsertRowid) });
});
app.patch("/api/users/:id", auth, allow("admin"), async (req, res) => {
  const u = await db.prepare("SELECT * FROM users WHERE id = ? AND role != 'beneficiary'").get(req.params.id);
  if (!u) return res.status(404).json({ error: "Pengguna tidak ditemukan." });
  const self = u.id === req.user.id;
  const role = ROLE_TITLES[req.body.role] ? req.body.role : u.role;
  const status = ["Aktif", "Nonaktif"].includes(req.body.status) ? req.body.status : u.status;
  if (self && (role !== u.role || status !== u.status)) return res.status(400).json({ error: "Anda tidak dapat mengubah peran atau menonaktifkan akun sendiri." });
  if (u.role === "admin" && u.status === "Aktif" && (role !== "admin" || status !== "Aktif")) {
    const admins = await db.prepare("SELECT COUNT(*) n FROM users WHERE role = 'admin' AND status = 'Aktif'").get();
    if (admins.n <= 1) return res.status(400).json({ error: "Minimal harus ada satu admin aktif." });
  }
  const assigned = (await db.prepare("SELECT COUNT(*) n FROM beneficiaries WHERE officer = ?").get(u.name)).n;
  const reassignTo = clean(req.body.reassignTo, 120);
  if (reassignTo) {
    if (reassignTo === u.name || !(await db.prepare("SELECT 1 FROM users WHERE name = ? AND role = 'field' AND status = 'Aktif'").get(reassignTo))) return res.status(400).json({ error: "Pilih petugas aktif lain sebagai pengganti." });
  } else if (u.role === "field" && assigned > 0 && (status === "Nonaktif" || role !== "field") && u.status === "Aktif") {
    return res.status(400).json({ error: `${u.name} masih mendampingi ${assigned} mustahik. Pilih petugas pengganti terlebih dahulu.` });
  }
  const q = [db.prepare("UPDATE users SET role = ?, title = ?, program_access = ?, status = ? WHERE id = ?")
    .bind(role, clean(req.body.title, 80) || (role !== u.role ? ROLE_TITLES[role] : u.title), clean(req.body.programAccess, 400) || u.program_access, status, u.id)];
  if (reassignTo) {
    q.push(db.prepare("UPDATE beneficiaries SET officer = ? WHERE officer = ?").bind(reassignTo, u.name));
    q.push(db.prepare("UPDATE followups SET officer = ? WHERE officer = ? AND status != 'COMPLETED'").bind(reassignTo, u.name));
  }
  await db.batch(q);
  const what = [role !== u.role && `peran → ${ROLE_TITLES[role]}`, status !== u.status && `status → ${status}`, reassignTo && `${assigned} mustahik dialihkan ke ${reassignTo}`].filter(Boolean);
  await audit(req.user.name, "Memperbarui pengguna", `${u.name}${what.length ? " (" + what.join(", ") + ")" : ""}`);
  res.json({ ok: true, moved: reassignTo ? assigned : 0 });
});
app.post("/api/users/:id/reset-password", auth, allow("admin"), async (req, res) => {
  const u = await db.prepare("SELECT * FROM users WHERE id = ? AND role != 'beneficiary'").get(req.params.id);
  if (!u) return res.status(404).json({ error: "Pengguna tidak ditemukan." });
  if (u.id === req.user.id) return res.status(400).json({ error: "Ganti kata sandi Anda sendiri melalui Pengaturan." });
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const temp = Array.from({ length: 12 }, () => chars[randomInt(chars.length)]).join("");
  await db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(bcrypt.hashSync(temp, 10), u.id);
  await audit(req.user.name, "Mereset kata sandi", u.name);
  res.json({ temporary: temp });
});

app.get("/api/audit", auth, allow("admin"), async (req, res) => {
  const where = [], args = [];
  const q = clean(req.query.q, 100);
  if (q) { where.push("(actor LIKE ? OR action LIKE ? OR target LIKE ?)"); args.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  if (req.query.actor) { where.push("actor = ?"); args.push(clean(req.query.actor, 120)); }
  if (req.query.action) { where.push("action = ?"); args.push(clean(req.query.action, 120)); }
  if (req.query.status) { where.push("status = ?"); args.push(clean(req.query.status, 40)); }
  if (isDate(req.query.from)) { where.push("created_at >= ?"); args.push(req.query.from); }
  if (isDate(req.query.to)) { where.push("created_at < date(?, '+1 day')"); args.push(req.query.to); }
  const w = where.length ? "WHERE " + where.join(" AND ") : "";
  const page = Math.max(1, Number(req.query.page) || 1), size = 25;
  const [total, rows, actors, actions] = await Promise.all([
    db.prepare(`SELECT COUNT(*) n FROM audit_log ${w}`).get(...args),
    db.prepare(`SELECT * FROM audit_log ${w} ORDER BY id DESC LIMIT ${size} OFFSET ${(page - 1) * size}`).all(...args),
    db.prepare("SELECT DISTINCT actor FROM audit_log ORDER BY actor").all(),
    db.prepare("SELECT action, COUNT(*) n FROM audit_log GROUP BY action ORDER BY n DESC").all(),
  ]);
  res.json({ total: total.n, page, pages: Math.max(1, Math.ceil(total.n / size)), rows: rows.map((r) => ({ ...r, when: fmtWhen(r.created_at), iso: r.created_at.replace(" ", "T") + "Z" })),
    actors: actors.map((r) => r.actor), actions: actions.map((r) => r.action) });
});

async function getSettings() {
  const row = await db.prepare("SELECT value FROM app_meta WHERE key = 'settings'").get();
  try { return { ...DEFAULT_SETTINGS, ...(row ? JSON.parse(row.value) : {}) }; } catch { return { ...DEFAULT_SETTINGS }; }
}
app.get("/api/settings", auth, async (req, res) => res.json(await getSettings()));
app.patch("/api/settings", auth, allow("admin"), async (req, res) => {
  const cur = await getSettings();
  const next = { ...cur };
  for (const [k, max] of [["institution", 120], ["short", 4], ["address", 240], ["email", 160], ["phone", 40], ["reportFooter", 300]]) if (k in req.body) next[k] = clean(req.body[k], max) || "";
  if (!next.institution || next.institution.length < 3) return res.status(400).json({ error: "Nama institusi minimal 3 karakter." });
  next.short = (next.short || next.institution.split(/\s+/).map((w) => w[0]).join("")).slice(0, 4).toUpperCase();
  if (next.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next.email)) return res.status(400).json({ error: "Format email institusi tidak valid." });
  await db.prepare("INSERT INTO app_meta (key, value) VALUES ('settings', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(JSON.stringify(next));
  const changed = Object.keys(next).filter((k) => next[k] !== cur[k]);
  await audit(req.user.name, "Mengubah pengaturan institusi", changed.join(", ") || "tanpa perubahan");
  res.json(next);
});

app.get("/api/data-quality", auth, allow("manager", "admin"), async (req, res) => res.json(await dataQuality({ program: programParam(req) })));
app.get("/api/intelligence", auth, allow("manager", "admin"), async (req, res) => res.json(await intelligence({ program: programParam(req) })));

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
    beneficiaries: (await db.prepare(`SELECT id, name, program, status, stage, officer FROM beneficiaries WHERE (lower(name) LIKE ? OR lower(id) LIKE ?) ${req.user.role === "field" ? "AND officer = ?" : ""} ORDER BY name LIMIT 6`).all(q, q, ...(req.user.role === "field" ? [req.user.name] : []))),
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
    const months = [3, 6, 12].includes(Number(req.query.months)) ? Number(req.query.months) : undefined;
    const data = await buildExport(kind, { program: program && program !== "Semua Program" ? program : "", id: clean(req.query.id, 20) || "", months });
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
// Permintaan dari portal mustahik → menjadi tugas tindak lanjut untuk petugas pendamping
const REQUEST_TYPES = { correction: ["Permintaan koreksi data", "Tinggi"], help: ["Permintaan bantuan", "Sedang"], objection: ["Keberatan atas data/proses", "Tinggi"], call: ["Minta dihubungi", "Sedang"] };
app.post("/api/portal/requests", auth, allow("beneficiary"), async (req, res) => {
  const kind = REQUEST_TYPES[req.body.type];
  if (!kind) return res.status(400).json({ error: "Jenis permintaan tidak valid." });
  const message = clean(req.body.message, 1000);
  if (req.body.type !== "call" && (!message || message.length < 10)) return res.status(400).json({ error: "Jelaskan permintaan Anda (minimal 10 karakter)." });
  const b = await db.prepare("SELECT * FROM beneficiaries WHERE id = ?").get(req.user.beneficiary_id);
  if (!b) return res.status(404).json({ error: "Data mustahik tidak ditemukan." });
  const due = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
  const parts = [clean(req.body.field, 80) && `Bagian: ${clean(req.body.field, 80)}`, message, clean(req.body.phone, 30) && `Kontak: ${clean(req.body.phone, 30)}`].filter(Boolean);
  const info = await db.prepare("INSERT INTO followups (title,beneficiary_name,program,officer,due,status,priority,instruction,beneficiary_id,category,created_at) VALUES (?,?,?,?,?,'PENDING',?,?,?,?,date('now'))")
    .run(`${kind[0]} dari ${b.name}`, b.name, b.program, b.officer || "-", due, kind[1], parts.join(" · ") || "Mustahik meminta dihubungi oleh pendamping.", b.id, "Permintaan mustahik");
  const id = Number(info.lastInsertRowid);
  await audit(req.user.name, kind[0], b.id);
  res.status(201).json({ ticket: `TMB-${String(id).padStart(5, "0")}`, officer: b.officer, due });
});

app.post("/api/activity", auth, async (req, res) => {
  const action = clean(req.body.action, 120);
  if (!action) return res.status(400).json({ error: "Aksi wajib diisi." });
  await audit(req.user.name, action, clean(req.body.target, 120) || "-");
  res.status(201).json({ ok: true });
});

app.use("/api", (req, res) => res.status(404).json({ error: "Endpoint tidak ditemukan." }));

export default app;
