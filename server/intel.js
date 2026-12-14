// Analitik TUMBUH: semua angka dihitung dari data di database (tanpa angka tetap).
// Aturan risiko bersifat transparan (rule-based), bukan machine learning.
import { db } from "./db.js";

export const STAGES = ["Baru Terdaftar", "Dalam Pendampingan", "Berkembang", "Menuju Mandiri", "Graduated"];
export const LEGACY_STATUS = { "Baru Terdaftar": "Rentan", "Dalam Pendampingan": "Rentan", Berkembang: "Berkembang", "Menuju Mandiri": "Mandiri", Graduated: "Muzaki" };
const DAY = 864e5;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const MONTHS_LONG = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
export const METRICS = [
  ["revenue", "Omzet usaha / bulan", "rp"],
  ["net_income", "Pendapatan bersih usaha", "rp"],
  ["household_income", "Pendapatan rumah tangga", "rp"],
  ["assets", "Aset usaha", "rp"],
  ["customers", "Jumlah pelanggan", "n"],
  ["savings", "Tabungan", "rp"],
  ["debt", "Kewajiban utang", "rp"],
];
const COMPLETENESS_FIELDS = ["revenue", "expenses", "customers", "assets", "household_income", "savings", "business_condition", "income_change", "basic_needs"];

const t = (v) => (!v ? NaN : new Date(v.length <= 10 ? v + "T00:00:00Z" : v.includes("T") ? v : v.replace(" ", "T") + "Z").getTime());
export const fmtDate = (v) => { const x = t(v); if (isNaN(x)) return "-"; const d = new Date(x); return `${String(d.getUTCDate()).padStart(2, "0")} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
const pct = (n, d) => (d ? Math.round((n / d) * 100) : 0);
const isDown = (c) => !!c?.income_change?.startsWith("Menurun");
const isUp = (c) => !!c?.income_change?.startsWith("Meningkat");
const visitTime = (c) => t(c.visit_date || c.created_at);
export const completeness = (c) => pct(COMPLETENESS_FIELDS.filter((f) => c[f] !== null && c[f] !== undefined && c[f] !== "").length, COMPLETENESS_FIELDS.length);

/** Ambil semua data yang dibutuhkan analitik dalam satu putaran paralel. */
export async function loadAll() {
  const [people, checkins, baselines, interventions, followups, history, alerts] = await Promise.all([
    db.prepare("SELECT * FROM beneficiaries").all(),
    db.prepare(`SELECT id, beneficiary_id, officer, business_condition, income_change, basic_needs, note, review_status, created_at, visit_date,
      revenue, expenses, net_income, customers, assets, household_income, household_expenses, savings, debt, obstacles, assistance_needed,
      training, mentoring, capital_use, completeness, is_sample, CASE WHEN evidence IS NULL THEN 0 ELSE 1 END AS has_evidence FROM checkins ORDER BY visit_date, created_at`).all(),
    db.prepare("SELECT * FROM baselines ORDER BY created_at").all(),
    db.prepare("SELECT id, beneficiary_id, date, type, officer, created_at FROM interventions ORDER BY date").all(),
    db.prepare("SELECT * FROM followups").all(),
    db.prepare("SELECT * FROM stage_history ORDER BY created_at").all(),
    db.prepare("SELECT * FROM alerts WHERE reviewed = 0").all(),
  ]);
  const group = (rows, key = "beneficiary_id") => { const m = new Map(); for (const r of rows) { const k = r[key]; if (!m.has(k)) m.set(k, []); m.get(k).push(r); } return m; };
  return { people, checkins: group(checkins), baselines: group(baselines), interventions: group(interventions), followups, history: group(history), alerts, allCheckins: checkins };
}

/** Tahap pada tanggal tertentu, direkonstruksi dari jejak perubahan tahap (stage_history). */
function stageAt(b, hist, at) {
  const later = (hist || []).filter((h) => t(h.created_at) > at);
  return later.length ? later[0].from_stage || b.stage : b.stage;
}

/** Kondisi satu mustahik pada waktu `at` (default: sekarang). */
export function derive(b, ctx, at = Date.now()) {
  const created = t(b.created_at);
  if (created > at) return null;
  const cks = (ctx.checkins.get(b.id) || []).filter((c) => visitTime(c) <= at);
  const baseline = (ctx.baselines.get(b.id) || []).find((x) => t(x.created_at) <= at) || null;
  const ivs = (ctx.interventions.get(b.id) || []).filter((i) => t(i.date) <= at);
  const stage = stageAt(b, ctx.history.get(b.id), at) || "Dalam Pendampingan";
  const last = cks.at(-1) || null, prev = cks.at(-2) || null;
  const since = Math.floor((at - (last ? visitTime(last) : created)) / DAY);
  const graduated = stage === "Graduated";
  const monitoring = graduated ? "Selesai program" : !last && since < 30 ? "Belum jadwal" : since <= 30 ? "Terkini" : since <= 45 ? "Jatuh tempo" : "Terlambat";
  const latestNum = (k) => { for (let i = cks.length - 1; i >= 0; i--) if (cks[i][k] != null) return cks[i][k]; return null; };

  const issues = [];
  if (!graduated) {
    if (!last && since >= 30) issues.push(["overdue", "Kritis", `Belum pernah check-in sejak terdaftar ${since} hari lalu`, "Jadwalkan kunjungan check-in pertama minggu ini"]);
    else if (last && since > 60) issues.push(["overdue", "Kritis", `Check-in terlewat · terakhir ${since} hari lalu`, "Hubungi mustahik dan jadwalkan kunjungan dalam 3 hari"]);
    else if (last && since > 45) issues.push(["overdue", "Waspada", `Check-in melewati jadwal · terakhir ${since} hari lalu`, "Jadwalkan ulang kunjungan check-in dalam 7 hari"]);
    if (isDown(last) && isDown(prev)) issues.push(["decline", "Kritis", "Pendapatan turun dua periode berturut-turut", "Kunjungan verifikasi kondisi usaha dan tinjau kebutuhan dukungan"]);
    else if (isDown(last)) issues.push(["decline", "Waspada", "Pendapatan menurun pada check-in terakhir", "Konfirmasi penyebab penurunan pada kunjungan berikutnya"]);
    if (last && /berhenti|tutup/i.test(last.business_condition || "")) issues.push(["business", "Kritis", "Usaha berhenti / tutup", "Kunjungan segera untuk menilai kelanjutan usaha"]);
    else if (last && /kendala/i.test(last.business_condition || "") && !isDown(last)) issues.push(["business", "Waspada", "Usaha mengalami kendala", "Tinjau hambatan usaha bersama pendamping"]);
    if (!baseline && since >= 14) issues.push(["data", "Perhatian", "Baseline belum diisi", "Lakukan asesmen baseline sebagai titik pembanding"]);
    else if (last && completeness(last) < 70) issues.push(["data", "Perhatian", `Data monitoring belum lengkap (${completeness(last)}%)`, "Lengkapi data pada kunjungan berikutnya"]);
    const lastIv = ivs.at(-1);
    if (cks.length >= 3 && !isUp(last) && (!lastIv || at - t(lastIv.date) > 180 * DAY)) issues.push(["review", "Perhatian", "Belum ada tinjauan intervensi > 6 bulan", "Tinjau kesesuaian intervensi dengan kondisi terkini"]);
  }
  const rank = { Kritis: 0, Waspada: 1, Perhatian: 2 };
  issues.sort((a, b) => rank[a[1]] - rank[b[1]]);
  const risk = issues[0]?.[1] || "Aman";

  const baseNet = baseline?.net_income, lastNet = latestNum("net_income");
  const positive = !graduated && last && since <= 60 && (baseNet != null && lastNet != null ? lastNet > baseNet : isUp(last));
  const recent3 = cks.slice(-3);
  const candidate = ["Berkembang", "Menuju Mandiri"].includes(stage) && recent3.length === 3 && !recent3.some(isDown)
    && baseNet != null && lastNet != null && lastNet >= baseNet * 1.3 && (last?.basic_needs || "").startsWith("Terpenuhi") && !(last?.basic_needs || "").includes("sebagian");

  return { b, stage, last, prev, cks, baseline, ivs, since, monitoring, issues, risk, positive, candidate, graduated, latestNum };
}

const inProgram = (program) => (b) => !program || b.program === program;
const monthEnd = (y, m) => Date.UTC(y, m + 1, 1) - 1;

/** Data dashboard utama (Impact Command Center). */
export async function dashboard({ program = "", months = 6, officer = "" } = {}) {
  const ctx = await loadAll();
  const people = ctx.people.filter(inProgram(program)).filter((b) => !officer || b.officer === officer);
  const now = Date.now();
  const d0 = new Date(now);
  const startMonth = new Date(Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth() - (months - 1), 1));
  const prevAt = startMonth.getTime() - 1;

  const snapshot = (at) => {
    const rows = people.map((b) => derive(b, ctx, at)).filter(Boolean);
    const active = rows.filter((r) => !r.graduated);
    const due = active.filter((r) => at - t(r.b.created_at) >= 30 * DAY);
    return {
      rows,
      total: rows.length,
      active: active.length,
      monitoringRate: pct(due.filter((r) => r.last && r.since <= 30).length, due.length),
      monitoringDue: due.length,
      monitoringDone: due.filter((r) => r.last && r.since <= 30).length,
      positive: rows.filter((r) => r.positive).length,
      atRisk: rows.filter((r) => r.risk === "Kritis" || r.risk === "Waspada").length,
      candidates: rows.filter((r) => r.candidate).length,
    };
  };
  const cur = snapshot(now), prev = snapshot(prevAt);
  const delta = (a, b, unit = "") => ({ value: a, prev: b, change: a - b, changePct: b ? Math.round(((a - b) / b) * 100) : null, unit });
  const prevLabel = `${MONTHS[new Date(prevAt).getUTCMonth()]} ${new Date(prevAt).getUTCFullYear()}`;
  const kpis = [
    { key: "total", label: "Total Mustahik", ...delta(cur.total, prev.total), note: "Terdaftar di program terpilih", good: "up" },
    { key: "active", label: "Mustahik Aktif", ...delta(cur.active, prev.active), note: "Masih dalam pendampingan (belum graduated)", good: "up" },
    { key: "monitoring", label: "Kelengkapan Monitoring", ...delta(cur.monitoringRate, prev.monitoringRate, "%"), note: `${cur.monitoringDone} dari ${cur.monitoringDue} check-in dalam 30 hari terakhir`, good: "up", pp: true },
    { key: "positive", label: "Perkembangan Positif", ...delta(cur.positive, prev.positive), note: `${pct(cur.positive, cur.active)}% mustahik aktif · pendapatan bersih di atas baseline`, good: "up" },
    { key: "risk", label: "Mustahik Berisiko", ...delta(cur.atRisk, prev.atRisk), note: "Tingkat Kritis atau Waspada (aturan early warning)", good: "down" },
    { key: "candidates", label: "Kandidat Graduasi", ...delta(cur.candidates, prev.candidates), note: "Memenuhi kriteria awal · perlu evaluasi manajer", good: "up" },
  ];

  const stages = STAGES.map((s) => ({ stage: s, count: cur.rows.filter((r) => r.stage === s).length }));

  // Tren bulanan dari check-in terakhir tiap mustahik per akhir bulan
  const series = [];
  let sampleUsed = false;
  for (let i = 0; i < months; i++) {
    const m = new Date(Date.UTC(startMonth.getUTCFullYear(), startMonth.getUTCMonth() + i, 1));
    const end = Math.min(now, monthEnd(m.getUTCFullYear(), m.getUTCMonth()));
    const rows = people.map((b) => derive(b, ctx, end)).filter((r) => r && r.last && end - visitTime(r.last) <= 60 * DAY);
    const avg = (k) => { const v = rows.map((r) => r.latestNum(k)).filter((x) => x != null); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; };
    if (rows.some((r) => r.last.is_sample)) sampleUsed = true;
    const withBase = rows.filter((r) => r.baseline?.net_income != null && r.latestNum("net_income") != null);
    series.push({
      label: `${MONTHS[m.getUTCMonth()]} ${String(m.getUTCFullYear()).slice(2)}`,
      n: rows.length,
      household_income: avg("household_income"),
      revenue: avg("revenue"),
      resilience: rows.length ? pct(rows.filter((r) => /^Terpenuhi$/.test(r.last.basic_needs || "")).length, rows.length) : null,
      path: withBase.length ? pct(withBase.filter((r) => r.latestNum("net_income") >= r.baseline.net_income * 1.25).length, withBase.length) : null,
    });
  }

  const attention = cur.rows.filter((r) => r.issues.length).map((r) => ({
    id: r.b.id, name: r.b.name, program: r.b.program, officer: r.b.officer || "Belum ditugaskan",
    issue: r.issues[0][2], type: r.issues[0][0], severity: r.issues[0][1], more: r.issues.length - 1,
    lastMonitoring: r.last ? fmtDate(r.last.visit_date || r.last.created_at) : "Belum pernah", action: r.issues[0][3], since: r.since,
  })).sort((a, b) => ({ Kritis: 0, Waspada: 1, Perhatian: 2 }[a.severity] - { Kritis: 0, Waspada: 1, Perhatian: 2 }[b.severity]) || b.since - a.since);
  const attentionCounts = {};
  for (const r of cur.rows) for (const i of r.issues) attentionCounts[i[0]] = (attentionCounts[i[0]] || 0) + 1;

  const lastSync = ctx.allCheckins.reduce((m, c) => (c.created_at > m ? c.created_at : m), "");
  return {
    program: program || "Semua Program",
    period: `${MONTHS_LONG[startMonth.getUTCMonth()]} ${startMonth.getUTCFullYear()} – ${MONTHS_LONG[d0.getUTCMonth()]} ${d0.getUTCFullYear()}`,
    compareLabel: `vs ${prevLabel}`,
    lastSync: lastSync ? lastSync.replace(" ", "T") + "Z" : null,
    kpis, stages, series, sampleUsed,
    attention: attention.slice(0, 8), attentionTotal: attention.length, attentionCounts,
    activities: await activities({ limit: 7, program }),
  };
}

const ACTIVITY = {
  "Mendaftarkan mustahik": ["new", "Mustahik baru terdaftar"],
  "Mencatat baseline": ["baseline", "Baseline selesai"],
  "Membuat check-in": ["monitoring", "Monitoring dikirim"],
  "Mencatat intervensi": ["intervention", "Intervensi diperbarui"],
  "Memperbarui follow-up": ["followup", "Follow-up diperbarui"],
  "Assign follow-up": ["followup", "Follow-up ditugaskan"],
  "Mengubah tahap": ["stage", "Tahap pertumbuhan berubah"],
  "Meninjau early warning": ["alert", "Peringatan ditinjau"],
};

/** Umpan aktivitas program (bukan login/ekspor). */
export async function activities({ limit = 20, offset = 0, program = "" } = {}) {
  const keys = Object.keys(ACTIVITY);
  const rows = await db.prepare(`SELECT a.*, b.name AS ben_name, b.program AS ben_program FROM audit_log a LEFT JOIN beneficiaries b ON b.id = a.target
    WHERE a.action IN (${keys.map(() => "?").join(",")}) ${program ? "AND b.program = ?" : ""} ORDER BY a.id DESC LIMIT ? OFFSET ?`).all(...keys, ...(program ? [program] : []), limit, offset);
  return rows.map((a) => ({
    id: a.id, type: ACTIVITY[a.action][0], title: ACTIVITY[a.action][1], actor: a.actor,
    target: a.ben_name ? `${a.ben_name} · ${a.target}` : a.target, beneficiaryId: a.ben_name ? a.target : null,
    program: a.ben_program, time: a.created_at.replace(" ", "T") + "Z",
  }));
}

/** Ringkasan per mustahik untuk daftar Data Mustahik. */
export function listRow(r) {
  const b = r.b;
  return {
    id: b.id, name: b.name, program: b.program, stage: r.stage, status: b.status, trend: b.trend,
    businessType: b.business_type, businessCategory: b.business_category, officer: b.officer,
    monitoring: r.monitoring, risk: r.risk, riskReason: r.issues[0]?.[2] || null,
    lastCheckinIso: r.last ? (r.last.visit_date || r.last.created_at).slice(0, 10) : null,
    checkin: r.last ? fmtDate(r.last.visit_date || r.last.created_at) : "-",
    updatedAt: [b.updated_at, r.last?.created_at, b.created_at].filter(Boolean).sort().at(-1),
    color: b.color, photo: b.photo, candidate: r.candidate,
  };
}

/** Asesmen kemandirian: 5 dimensi dengan acuan yang ditampilkan apa adanya. */
export function assess(r) {
  const baseNet = r.baseline?.net_income, lastNet = r.latestNum("net_income");
  const recent3 = r.cks.slice(-3);
  const dim = (name, ok, missing, evidence) => ({ name, status: missing ? "Data kurang" : ok ? "Terpenuhi" : "Belum", evidence });
  const sav0 = r.baseline?.savings, sav1 = r.latestNum("savings"), as0 = r.baseline?.assets, as1 = r.latestNum("assets");
  const assessment = [
    dim("Kemandirian ekonomi", baseNet != null && lastNet >= baseNet * 1.3, baseNet == null || lastNet == null,
      baseNet != null && lastNet != null ? `Pendapatan bersih ${Math.round(((lastNet - baseNet) / Math.abs(baseNet || 1)) * 100)}% dibanding baseline (acuan ≥ +30%)` : "Butuh angka baseline & check-in"),
    dim("Keberlanjutan usaha", recent3.length === 3 && !recent3.some(isDown) && !/berhenti|tutup/i.test(r.last?.business_condition || ""), recent3.length < 3,
      recent3.length < 3 ? `Baru ${recent3.length} check-in (butuh 3)` : `3 check-in terakhir: ${recent3.map((c) => (isUp(c) ? "naik" : isDown(c) ? "turun" : "tetap")).join(", ")}`),
    dim("Ketahanan rumah tangga", r.last?.basic_needs === "Terpenuhi", !r.last?.basic_needs, `Kebutuhan dasar: ${r.last?.basic_needs || "belum diukur"}`),
    dim("Tabungan & aset", sav1 > (sav0 ?? Infinity) && as1 >= (as0 ?? Infinity), sav0 == null || sav1 == null,
      sav0 != null && sav1 != null ? `Tabungan ${sav1 > sav0 ? "naik" : "belum naik"}, aset ${as1 >= as0 ? "naik/tetap" : "turun"}` : "Butuh angka tabungan & aset"),
    dim("Partisipasi program", r.cks.length >= 3 && r.ivs.length >= 1, false, `${r.cks.length} check-in · ${r.ivs.length} intervensi`),
  ];
  const met = assessment.filter((a) => a.status === "Terpenuhi").length, missing = assessment.filter((a) => a.status === "Data kurang").length;
  const recommendation = missing ? "Lengkapi data sebelum evaluasi kemandirian" : met >= 4 ? "Layak diajukan untuk evaluasi kemandirian" : "Lanjutkan pendampingan";
  const netPct = baseNet != null && lastNet != null ? Math.round(((lastNet - baseNet) / Math.abs(baseNet || 1)) * 100) : null;
  return { assessment, met, missing, recommendation, netPct };
}

/** Detail lengkap satu mustahik. `forBeneficiary` menyembunyikan risiko & catatan internal. */
export async function beneficiaryDetail(id, { forBeneficiary = false } = {}) {
  const ctx = await loadAll();
  const b = ctx.people.find((p) => p.id === id);
  if (!b) return null;
  const r = derive(b, ctx);
  const fus = ctx.followups.filter((f) => f.beneficiary_id === id);
  const hist = ctx.history.get(id) || [];
  const n = (c, k) => (c ? c[k] ?? null : null);

  const comparison = METRICS.map(([k, label, unit]) => {
    const base = n(r.baseline, k), latest = r.latestNum(k);
    return { key: k, label, unit, baseline: base, latest, change: base != null && latest != null ? latest - base : null,
      changePct: base && latest != null ? Math.round(((latest - base) / Math.abs(base)) * 100) : null, lowerIsBetter: k === "debt" };
  });
  comparison.push({ key: "basic_needs", label: "Pemenuhan kebutuhan dasar", unit: "text", baseline: r.baseline?.basic_needs || null, latest: r.last?.basic_needs || null });

  const first = (arr) => arr[0];
  const evalH = hist.filter((h) => h.to_stage !== "Graduated").at(-1);
  const gradH = hist.find((h) => h.to_stage === "Graduated");
  const journey = [
    { key: "registration", title: "Registrasi", date: fmtDate(b.consent_date || b.created_at), officer: b.officer, status: "Selesai",
      notes: b.consent_date ? `Consent tercatat ${fmtDate(b.consent_date)}` : "Consent belum tercatat", documents: b.consent_date ? ["Formulir persetujuan data"] : [] },
    { key: "baseline", title: "Baseline", date: r.baseline ? fmtDate(r.baseline.created_at) : null, officer: r.baseline?.officer, status: r.baseline ? "Selesai" : "Belum",
      notes: r.baseline ? `${r.baseline.business || "Usaha"} · kebutuhan dasar ${String(r.baseline.basic_needs || "-").toLowerCase()}` : "Asesmen awal belum dilakukan", documents: r.baseline ? ["Lembar asesmen baseline"] : [] },
    { key: "intervention", title: "Intervensi", date: r.ivs.length ? fmtDate(first(r.ivs).date) : null, officer: first(r.ivs)?.officer, status: r.ivs.length ? "Selesai" : "Belum",
      notes: r.ivs.length ? `${r.ivs.length} intervensi · terakhir ${r.ivs.at(-1).type} (${fmtDate(r.ivs.at(-1).date)})` : "Belum ada intervensi tercatat", documents: [] },
    { key: "monitoring", title: "Monitoring", date: r.last ? fmtDate(r.last.visit_date || r.last.created_at) : null, officer: r.last?.officer, status: r.cks.length ? (r.graduated ? "Selesai" : "Berjalan") : "Belum",
      notes: r.cks.length ? `${r.cks.length} check-in · status ${r.monitoring.toLowerCase()}` : "Belum ada check-in", documents: r.cks.filter((c) => c.has_evidence).map((c) => `Foto kunjungan ${fmtDate(c.visit_date)}`) },
    { key: "evaluation", title: "Evaluasi", date: evalH ? fmtDate(evalH.created_at) : null, officer: evalH?.actor, status: evalH ? "Selesai" : r.candidate ? "Siap dievaluasi" : "Belum",
      notes: evalH ? `Tahap diubah ke ${evalH.to_stage}${evalH.reason ? ` · ${evalH.reason}` : ""}` : "Belum ada evaluasi kemandirian tercatat", documents: [] },
    { key: "graduation", title: "Graduasi", date: gradH ? fmtDate(gradH.created_at) : null, officer: gradH?.actor, status: r.graduated ? "Selesai" : "Belum",
      notes: r.graduated ? (gradH ? `Disetujui ${gradH.actor}` : "Status graduated dari data awal") : "Belum graduated", documents: [] },
  ];

  const { assessment, met, missing, recommendation } = assess(r);

  const out = {
    id: b.id, name: b.name, program: b.program, stage: r.stage, status: b.status, trend: b.trend, officer: b.officer,
    businessType: b.business_type, businessCategory: b.business_category, phone: b.phone, familySize: b.family_size, address: b.address,
    consentDate: b.consent_date ? fmtDate(b.consent_date) : null, registered: fmtDate(b.created_at), photo: b.photo, color: b.color,
    monitoring: r.monitoring, lastMonitoring: r.last ? fmtDate(r.last.visit_date || r.last.created_at) : null,
    progress: Math.round(((STAGES.indexOf(r.stage) + 1) / STAGES.length) * 100),
    baseline: r.baseline ? { ...r.baseline, date: fmtDate(r.baseline.created_at) } : null,
    checkins: [...r.cks].reverse().map((c) => ({ ...c, date: fmtDate(c.visit_date || c.created_at), completeness: c.completeness ?? completeness(c) })),
    interventions: [...r.ivs].reverse().map((i) => ({ ...i, date: fmtDate(i.date) })),
    comparison, journey, sample: !!(r.baseline?.is_sample || r.cks.some((c) => c.is_sample)),
  };
  if (forBeneficiary) {
    // Portal mustahik: tanpa risiko, catatan internal petugas, atau asesmen lembaga
    out.checkins = out.checkins.map(({ note, obstacles, assistance_needed, review_status, ...c }) => c);
    if (out.baseline) delete out.baseline.note;
    out.journey = journey.filter((j) => j.key !== "evaluation").map(({ notes, ...j }) => ({ ...j, notes: j.key === "graduation" ? notes : "" }));
    return out;
  }
  return {
    ...out, risk: r.risk, issues: r.issues.map((i) => ({ type: i[0], severity: i[1], text: i[2], action: i[3] })), candidate: r.candidate,
    followups: fus.map((f) => ({ ...f, dueLabel: fmtDate(f.due) })),
    stageHistory: hist.map((h) => ({ ...h, date: fmtDate(h.created_at) })),
    assessment, assessmentSummary: { met, total: assessment.length, missing,
      recommendation, weighted: null },
  };
}

/** Jadwal monitoring: mendatang, terlambat, selesai (30 hari), perlu kunjungan tambahan. */
export async function schedule({ officer = "", program = "" } = {}) {
  const ctx = await loadAll();
  const now = Date.now();
  const rows = ctx.people.filter(inProgram(program)).filter((b) => !officer || b.officer === officer).map((b) => derive(b, ctx, now)).filter((r) => r && !r.graduated);
  const item = (r) => {
    const dueAt = (r.last ? visitTime(r.last) : t(r.b.created_at)) + 30 * DAY;
    return { id: r.b.id, name: r.b.name, program: r.b.program, officer: r.b.officer, stage: r.stage, risk: r.risk,
      due: new Date(dueAt).toISOString().slice(0, 10), dueLabel: fmtDate(new Date(dueAt).toISOString()), daysLate: Math.floor((now - dueAt) / DAY),
      last: r.last ? fmtDate(r.last.visit_date || r.last.created_at) : null, reason: r.issues[0]?.[2] || null, photo: r.b.photo, color: r.b.color };
  };
  const overdue = rows.filter((r) => r.monitoring === "Terlambat" || (r.monitoring === "Jatuh tempo")).map(item).sort((a, b) => b.daysLate - a.daysLate);
  const upcoming = rows.filter((r) => r.monitoring === "Terkini" || r.monitoring === "Belum jadwal").map(item).sort((a, b) => a.due.localeCompare(b.due));
  const additional = rows.filter((r) => r.issues.some((i) => i[0] === "decline" || i[0] === "business")).map(item);
  const allowed = new Set(ctx.people.filter(inProgram(program)).filter((b) => !officer || b.officer === officer).map((b) => b.id));
  const recent = ctx.allCheckins.filter((c) => allowed.has(c.beneficiary_id) && now - t(c.created_at) <= 30 * DAY)
    .reverse().map((c) => { const p = ctx.people.find((x) => x.id === c.beneficiary_id); return { checkinId: c.id, id: c.beneficiary_id, name: p?.name, program: p?.program, officer: c.officer,
      date: fmtDate(c.visit_date || c.created_at), submitted: c.created_at.replace(" ", "T") + "Z", completeness: c.completeness ?? completeness(c), income: c.income_change, review: c.review_status, sample: !!c.is_sample }; });
  const avgComplete = recent.length ? Math.round(recent.reduce((a, c) => a + c.completeness, 0) / recent.length) : null;
  return { upcoming, overdue, completed: recent, additional, quality: { avgComplete, incomplete: recent.filter((c) => c.completeness < 70).length,
    noBaseline: rows.filter((r) => !r.baseline).length, total: rows.length } };
}

/** Status graduasi: pipeline tahap, kandidat dengan asesmen, dan riwayat graduasi. */
export async function graduation({ program = "" } = {}) {
  const ctx = await loadAll();
  const now = Date.now();
  const rows = ctx.people.filter(inProgram(program)).map((b) => derive(b, ctx, now)).filter(Boolean);
  const pipeline = STAGES.map((s) => ({ stage: s, count: rows.filter((r) => r.stage === s).length }));
  const months = (r) => Math.max(0, Math.round((now - t(r.b.created_at)) / (30.4 * DAY)));
  const pool = rows.filter((r) => ["Berkembang", "Menuju Mandiri"].includes(r.stage)).map((r) => {
    const a = assess(r);
    return { id: r.b.id, name: r.b.name, program: r.b.program, officer: r.b.officer, stage: r.stage, risk: r.risk, candidate: r.candidate,
      met: a.met, total: a.assessment.length, missing: a.missing, recommendation: a.recommendation, netPct: a.netPct, months: months(r),
      dims: a.assessment.map((x) => ({ name: x.name, status: x.status, evidence: x.evidence })),
      lastMonitoring: r.last ? fmtDate(r.last.visit_date || r.last.created_at) : null, photo: r.b.photo, color: r.b.color };
  }).sort((a, b) => Number(b.candidate) - Number(a.candidate) || b.met - a.met || a.missing - b.missing);
  const byId = new Map(ctx.people.map((p) => [p.id, p]));
  const allHist = [...ctx.history.values()].flat();
  const graduations = allHist.filter((h) => h.to_stage === "Graduated" && (!program || byId.get(h.beneficiary_id)?.program === program))
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
    .map((h) => { const p = byId.get(h.beneficiary_id); return { id: h.beneficiary_id, name: p?.name, program: p?.program, actor: h.actor, reason: h.reason, from: h.from_stage, date: fmtDate(h.created_at) }; });
  const graduated = rows.filter((r) => r.graduated).map((r) => ({ id: r.b.id, name: r.b.name, program: r.b.program, officer: r.b.officer, months: months(r),
    since: (() => { const h = (ctx.history.get(r.b.id) || []).find((x) => x.to_stage === "Graduated"); return h ? fmtDate(h.created_at) : "Data awal"; })(),
    lastMonitoring: r.last ? fmtDate(r.last.visit_date || r.last.created_at) : null }));
  const moves90 = allHist.filter((h) => now - t(h.created_at) <= 90 * DAY && (!program || byId.get(h.beneficiary_id)?.program === program));
  const up = moves90.filter((h) => STAGES.indexOf(h.to_stage) > STAGES.indexOf(h.from_stage)).length;
  return {
    pipeline, candidates: pool, graduations: graduations.slice(0, 12), graduated,
    summary: { total: rows.length, eligible: pool.filter((p) => p.candidate).length, ready: pool.filter((p) => p.met >= 4 && !p.missing).length,
      dataGap: pool.filter((p) => p.missing).length, graduated: graduated.length, graduatedYear: allHist.filter((h) => h.to_stage === "Graduated" && now - t(h.created_at) <= 365 * DAY && (!program || byId.get(h.beneficiary_id)?.program === program)).length,
      movesUp90: up, movesDown90: moves90.length - up },
  };
}

export const ISSUE_TYPES = { overdue: "Check-in terlambat", decline: "Pendapatan menurun", business: "Kondisi usaha", data: "Kualitas data", review: "Perlu tinjauan intervensi" };
const SEV_RANK = { Kritis: 0, Waspada: 1, Perhatian: 2 };

/** Early warning: semua temuan aturan per mustahik, dengan status tinjauan & tindak lanjut. */
export async function warnings({ program = "", officer = "" } = {}) {
  const ctx = await loadAll();
  const now = Date.now();
  const reviews = await db.prepare("SELECT * FROM warning_reviews ORDER BY created_at DESC").all();
  const lastReview = new Map();
  for (const r of reviews) { const k = r.beneficiary_id + ":" + r.issue_type; if (!lastReview.has(k)) lastReview.set(k, r); }
  const openFu = new Map();
  for (const f of ctx.followups) if (f.beneficiary_id && f.status !== "COMPLETED") { if (!openFu.has(f.beneficiary_id)) openFu.set(f.beneficiary_id, []); openFu.get(f.beneficiary_id).push(f); }
  const rows = ctx.people.filter(inProgram(program)).filter((b) => !officer || b.officer === officer).map((b) => derive(b, ctx, now)).filter((r) => r && r.issues.length);
  const items = [];
  for (const r of rows) for (const [type, severity, text, action] of r.issues) {
    const rev = lastReview.get(r.b.id + ":" + type);
    // Tinjauan berlaku 30 hari dan gugur bila tingkat keparahan memburuk
    const reviewed = rev && now - t(rev.created_at) <= 30 * DAY && SEV_RANK[severity] >= SEV_RANK[rev.severity] ? rev : null;
    const fus = openFu.get(r.b.id) || [];
    const fu = fus.find((f) => f.issue_type === type) || fus[0] || null;
    const status = fu ? "Ditindaklanjuti" : reviewed ? "Ditinjau" : "Baru";
    items.push({ key: r.b.id + ":" + type, id: r.b.id, name: r.b.name, program: r.b.program, officer: r.b.officer || "Belum ditugaskan", stage: r.stage,
      type, typeLabel: ISSUE_TYPES[type], severity, text, action, since: r.since, status,
      lastMonitoring: r.last ? fmtDate(r.last.visit_date || r.last.created_at) : "Belum pernah",
      review: reviewed ? { actor: reviewed.actor, note: reviewed.note, date: fmtDate(reviewed.created_at) } : null,
      followup: fu ? { id: fu.id, title: fu.title, status: fu.status, officer: fu.officer, due: fmtDate(fu.due), overdue: fu.due < new Date(now).toISOString().slice(0, 10) } : null,
      photo: r.b.photo, color: r.b.color });
  }
  items.sort((a, b) => SEV_RANK[a.severity] - SEV_RANK[b.severity] || ({ Baru: 0, Ditinjau: 1, Ditindaklanjuti: 2 }[a.status] - { Baru: 0, Ditinjau: 1, Ditindaklanjuti: 2 }[b.status]) || b.since - a.since);
  const count = (f) => items.filter(f).length;
  const sevs = ["Kritis", "Waspada", "Perhatian"];
  return {
    items,
    summary: {
      total: items.length, people: rows.length, newCritical: count((i) => i.severity === "Kritis" && i.status === "Baru"),
      bySeverity: Object.fromEntries(sevs.map((s) => [s, count((i) => i.severity === s)])),
      byStatus: { Baru: count((i) => i.status === "Baru"), Ditinjau: count((i) => i.status === "Ditinjau"), Ditindaklanjuti: count((i) => i.status === "Ditindaklanjuti") },
      byType: Object.fromEntries(Object.keys(ISSUE_TYPES).map((k) => [k, count((i) => i.type === k)])),
    },
    rules: [
      ["Check-in terlambat", "Waspada bila > 45 hari sejak kunjungan terakhir; Kritis bila > 60 hari atau belum pernah dikunjungi setelah 30 hari."],
      ["Pendapatan menurun", "Waspada bila check-in terakhir menurun; Kritis bila menurun dua kali berturut-turut."],
      ["Kondisi usaha", "Waspada bila usaha mengalami kendala; Kritis bila usaha berhenti atau tutup."],
      ["Kualitas data", "Perhatian bila baseline belum diisi setelah 14 hari, atau kelengkapan check-in terakhir < 70%."],
      ["Perlu tinjauan intervensi", "Perhatian bila ≥ 3 check-in tanpa kenaikan dan tidak ada intervensi dalam 6 bulan."],
    ],
  };
}

// ---------------- Fase 3: Program Insight & Impact Report ----------------
const median = (arr) => { const v = arr.filter((x) => x != null && !isNaN(x)).sort((a, b) => a - b); if (!v.length) return null; const m = Math.floor(v.length / 2); return v.length % 2 ? v[m] : Math.round((v[m - 1] + v[m]) / 2); };
const netPctOf = (r) => { const b = r.baseline?.net_income, l = r.latestNum("net_income"); return b != null && l != null && b !== 0 ? Math.round(((l - b) / Math.abs(b)) * 100) : null; };
const periodOf = (months) => { const now = Date.now(); const d0 = new Date(now); const start = Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth() - (months - 1), 1);
  return { now, start, label: `${MONTHS_LONG[new Date(start).getUTCMonth()]} ${new Date(start).getUTCFullYear()} – ${MONTHS_LONG[d0.getUTCMonth()]} ${d0.getUTCFullYear()}` }; };
const programsOf = (ctx) => [...new Set(ctx.people.map((p) => p.program))].sort();

function programRow(name, rows, ctx, start, now) {
  const active = rows.filter((r) => !r.graduated);
  const due = active.filter((r) => now - t(r.b.created_at) >= 30 * DAY);
  const measured = active.filter((r) => netPctOf(r) != null);
  const ids = new Set(rows.map((r) => r.b.id));
  const cks = ctx.allCheckins.filter((c) => ids.has(c.beneficiary_id) && visitTime(c) >= start);
  const ivs = [...ctx.interventions.values()].flat().filter((i) => ids.has(i.beneficiary_id) && t(i.date) >= start);
  return {
    name, total: rows.length, active: active.length, graduated: rows.filter((r) => r.graduated).length,
    positivePct: measured.length ? pct(measured.filter((r) => netPctOf(r) > 0).length, measured.length) : null, measured: measured.length,
    netMedian: median(measured.map(netPctOf)),
    monitoringPct: due.length ? pct(due.filter((r) => r.last && r.since <= 30).length, due.length) : null,
    riskPct: active.length ? pct(active.filter((r) => r.risk === "Kritis" || r.risk === "Waspada").length, active.length) : null,
    needsPct: active.filter((r) => r.last?.basic_needs).length ? pct(active.filter((r) => r.last?.basic_needs === "Terpenuhi").length, active.filter((r) => r.last?.basic_needs).length) : null,
    candidates: rows.filter((r) => r.candidate).length,
    checkins: cks.length, interventions: ivs.length,
    completeness: cks.length ? Math.round(cks.reduce((a, c) => a + (c.completeness ?? completeness(c)), 0) / cks.length) : null,
    stages: STAGES.map((st) => rows.filter((r) => r.stage === st).length),
  };
}

/** Program Insight: perbandingan program, faktor yang menyertai kemajuan (observasional), beban petugas. */
export async function insight({ program = "", months = 6 } = {}) {
  const ctx = await loadAll();
  const { now, start, label } = periodOf(months);
  const all = ctx.people.map((b) => derive(b, ctx, now)).filter(Boolean);
  const rows = all.filter((r) => !program || r.b.program === program);
  const programs = programsOf(ctx).map((p) => programRow(p, all.filter((r) => r.b.program === p), ctx, start, now));

  // Faktor: bandingkan % pendapatan bersih naik antara dua kelompok (bukan klaim sebab-akibat)
  const base = rows.filter((r) => !r.graduated && netPctOf(r) != null && r.cks.length >= 2);
  const has = (r, type) => r.ivs.some((i) => i.type === type);
  const perMonth = (r) => r.cks.length / Math.max(1, (now - t(r.b.created_at)) / (30.4 * DAY));
  const group = (f) => { const g = base.filter(f); return { n: g.length, pct: g.length ? pct(g.filter((r) => netPctOf(r) > 0).length, g.length) : null, median: median(g.map(netPctOf)) }; };
  const factor = (name, desc, aLabel, bLabel, f) => { const a = group(f), b = group((r) => !f(r)); return { name, desc, a: { label: aLabel, ...a }, b: { label: bLabel, ...b },
    diff: a.pct != null && b.pct != null ? a.pct - b.pct : null, lowSample: Math.min(a.n, b.n) < 10 }; };
  const factors = [
    factor("Pelatihan", "Pernah tercatat menerima intervensi pelatihan", "Menerima pelatihan", "Belum menerima", (r) => has(r, "Pelatihan") || r.cks.some((c) => c.training === "Mengikuti")),
    factor("Pendampingan usaha", "Pernah tercatat menerima intervensi pendampingan", "Menerima pendampingan", "Belum menerima", (r) => has(r, "Pendampingan") || r.cks.some((c) => c.mentoring === "Mengikuti")),
    factor("Modal produktif", "Pernah menerima bantuan modal produktif", "Menerima modal", "Belum menerima", (r) => has(r, "Modal produktif")),
    factor("Intervensi tercatat", "Ada minimal satu intervensi (modal, pelatihan, atau pendampingan)", "Ada intervensi", "Belum ada intervensi", (r) => r.ivs.length >= 1),
    factor("Kunjungan rutin", "Rata-rata check-in per bulan sejak terdaftar", "≥ 0,8 kunjungan/bulan", "< 0,8 kunjungan/bulan", (r) => perMonth(r) >= 0.8),
  ];

  // Beban & kinerja petugas
  const officerNames = [...new Set(rows.map((r) => r.b.officer).filter(Boolean))].sort();
  const today = new Date(now).toISOString().slice(0, 10);
  const officers = officerNames.map((o) => {
    const mine = rows.filter((r) => r.b.officer === o), act = mine.filter((r) => !r.graduated);
    const due = act.filter((r) => now - t(r.b.created_at) >= 30 * DAY);
    const fus = ctx.followups.filter((f) => f.officer === o && f.status !== "COMPLETED" && (!program || f.program === program));
    const cks = ctx.allCheckins.filter((c) => c.officer === o && visitTime(c) >= start && (!program || ctx.people.find((p) => p.id === c.beneficiary_id)?.program === program));
    return { name: o, total: mine.length, active: act.length, monitoringPct: due.length ? pct(due.filter((r) => r.last && r.since <= 30).length, due.length) : null,
      overdue: act.filter((r) => r.monitoring === "Terlambat" || r.monitoring === "Jatuh tempo").length, atRisk: act.filter((r) => r.risk === "Kritis" || r.risk === "Waspada").length,
      openTasks: fus.length, lateTasks: fus.filter((f) => f.due < today).length, checkins: cks.length,
      completeness: cks.length ? Math.round(cks.reduce((a, c) => a + (c.completeness ?? completeness(c)), 0) / cks.length) : null };
  });

  const act = rows.filter((r) => !r.graduated && r.last);
  const conditions = Object.entries(act.reduce((m, r) => { const k = r.last.business_condition || "Tidak dicatat"; m[k] = (m[k] || 0) + 1; return m; }, {})).map(([k, n]) => ({ label: k, n, pct: pct(n, act.length) })).sort((a, b) => b.n - a.n);
  const issueCounts = Object.entries(ISSUE_TYPES).map(([k, l]) => ({ key: k, label: l, n: rows.filter((r) => r.issues.some((i) => i[0] === k)).length }));

  return { program: program || "Semua Program", period: label, months, programs, factors, factorBase: base.length, officers, conditions, issueCounts,
    focus: programs.filter((p) => !program || p.name === program) };
}

/** Laporan dampak agregat (tanpa identitas) untuk periode & program terpilih. */
export async function impactReport({ program = "", months = 12 } = {}) {
  const ctx = await loadAll();
  const { now, start, label } = periodOf(months);
  const people = ctx.people.filter(inProgram(program));
  const rows = people.map((b) => derive(b, ctx, now)).filter(Boolean);
  const startRows = people.map((b) => derive(b, ctx, start)).filter(Boolean);
  const ids = new Set(people.map((p) => p.id));
  const inPeriod = (v) => { const x = t(v); return x >= start && x <= now; };
  const hist = [...ctx.history.values()].flat().filter((h) => ids.has(h.beneficiary_id));
  const gradIn = hist.filter((h) => h.to_stage === "Graduated" && inPeriod(h.created_at)).length;
  const upIn = hist.filter((h) => inPeriod(h.created_at) && STAGES.indexOf(h.to_stage) > STAGES.indexOf(h.from_stage)).length;
  const measured = rows.filter((r) => !r.graduated && netPctOf(r) != null);
  const needsBase = rows.filter((r) => r.baseline?.basic_needs && r.last?.basic_needs);

  const outcomes = METRICS.map(([k, labelM, unit]) => {
    const both = rows.filter((r) => r.baseline?.[k] != null && r.latestNum(k) != null);
    const better = both.filter((r) => (k === "debt" ? r.latestNum(k) < r.baseline[k] : r.latestNum(k) > r.baseline[k])).length;
    const b0 = median(both.map((r) => r.baseline[k])), b1 = median(both.map((r) => r.latestNum(k)));
    return { key: k, label: labelM, unit, n: both.length, baseline: b0, latest: b1, changePct: b0 ? Math.round(((b1 - b0) / Math.abs(b0)) * 100) : null, improvedPct: both.length ? pct(better, both.length) : null, lowerIsBetter: k === "debt" };
  });
  const NEEDS = ["Terpenuhi", "Terpenuhi sebagian", "Belum terpenuhi"];
  const needs = NEEDS.map((n) => ({ label: n, baseline: pct(needsBase.filter((r) => r.baseline.basic_needs === n).length, needsBase.length), latest: pct(needsBase.filter((r) => r.last.basic_needs === n).length, needsBase.length) }));
  const stages = STAGES.map((st) => ({ stage: st, start: startRows.filter((r) => r.stage === st).length, end: rows.filter((r) => r.stage === st).length }));
  const allIvs = [...ctx.interventions.values()].flat().filter((i) => ids.has(i.beneficiary_id) && inPeriod(i.date));
  const activity = {
    registered: people.filter((p) => inPeriod(p.created_at)).length,
    baselines: [...ctx.baselines.values()].flat().filter((b) => ids.has(b.beneficiary_id) && inPeriod(b.created_at)).length,
    checkins: ctx.allCheckins.filter((c) => ids.has(c.beneficiary_id) && inPeriod(c.visit_date || c.created_at)).length,
    interventions: allIvs.length,
    interventionTypes: Object.entries(allIvs.reduce((m, i) => { m[i.type] = (m[i.type] || 0) + 1; return m; }, {})).map(([k, n]) => ({ type: k, n })),
    followupsDone: ctx.followups.filter((f) => (f.beneficiary_id ? ids.has(f.beneficiary_id) : !program || f.program === program) && f.status === "COMPLETED" && f.completed_at && inPeriod(f.completed_at)).length,
    stageUps: upIn,
  };
  const programs = programsOf(ctx).filter((p) => !program || p === program).map((p) => programRow(p, rows.filter((r) => r.b.program === p), ctx, start, now));
  const needsNow = needs[0].latest, needsThen = needs[0].baseline;
  return {
    program: program || "Semua Program", period: label, months, generated: fmtDate(new Date(now).toISOString()),
    headline: [
      { label: "Mustahik didampingi", value: String(rows.length), note: `${rows.filter((r) => !r.graduated).length} aktif · ${activity.registered} baru dalam periode` },
      { label: "Pendapatan bersih naik", value: measured.length ? `${pct(measured.filter((r) => netPctOf(r) > 0).length, measured.length)}%` : "–", note: `dari ${measured.length} mustahik aktif yang terukur` },
      { label: "Median perubahan pendapatan", value: median(measured.map(netPctOf)) == null ? "–" : `${median(measured.map(netPctOf)) > 0 ? "+" : ""}${median(measured.map(netPctOf))}%`, note: "pendapatan bersih vs baseline" },
      { label: "Kebutuhan dasar terpenuhi", value: needsBase.length ? `${needsNow}%` : "–", note: needsBase.length ? `baseline ${needsThen}% · n=${needsBase.length}` : "belum ada data" },
      { label: "Graduated dalam periode", value: String(gradIn), note: `${rows.filter((r) => r.graduated).length} graduated total · ${upIn} kenaikan tahap` },
    ],
    outcomes, needs, needsN: needsBase.length, stages, activity, programs,
    method: [
      "Angka dihitung otomatis dari data baseline, check-in, intervensi, dan riwayat tahap yang tercatat di TUMBUH.",
      "Perubahan dibandingkan dengan baseline masing-masing mustahik; nilai yang ditampilkan adalah median agar tidak terdistorsi nilai ekstrem.",
      "Hanya mustahik yang memiliki angka baseline dan angka terbaru yang dihitung (n ditampilkan pada setiap indikator).",
      "Perubahan yang teramati tidak serta-merta disebabkan oleh program; faktor eksternal tidak dikontrol.",
      "Laporan berisi data agregat tanpa identitas mustahik.",
    ],
  };
}

// ---------------- Fase 4: Program, Indikator, Kualitas Data, TUMBUH Intelligence ----------------
export const METRIC_KEYS = { revenue: "Omzet usaha", net_income: "Pendapatan bersih", assets: "Aset usaha", savings: "Tabungan", household_income: "Pendapatan rumah tangga",
  debt: "Kewajiban utang", customers: "Jumlah pelanggan", expenses: "Biaya usaha", household_expenses: "Pengeluaran rumah tangga",
  basic_needs: "Kebutuhan dasar (check-in)", business_condition: "Kondisi usaha (check-in)" };
export const SCORING = ["Naik dari baseline", "Turun dari baseline", "Kategori target", "Dalam rentang", "Belum ditentukan"];

/** Skor indikator: % mustahik yang mencapai target tiap indikator aktif; indeks = rata-rata berbobot. */
export function indicatorScores(rows, indicators) {
  const active = rows.filter((r) => !r.graduated);
  const items = indicators.map((ind) => {
    const k = ind.metric_key;
    const base = { id: ind.id, name: ind.name, category: ind.category, weight: ind.weight || 0, scoring: ind.scoring, status: ind.status, metric: k };
    if (ind.status !== "Aktif") return { ...base, score: null, n: 0, note: `Status ${ind.status.toLowerCase()} — belum dihitung` };
    if (!k || !METRIC_KEYS[k]) return { ...base, score: null, n: 0, note: "Belum terhubung ke formulir pengumpulan data" };
    let pool, ok;
    if (k === "basic_needs" || k === "business_condition") {
      pool = active.filter((r) => r.last?.[k]);
      ok = (r) => (k === "basic_needs" ? r.last.basic_needs === "Terpenuhi" : /berkembang/i.test(r.last.business_condition));
    } else if (ind.scoring === "Dalam rentang") {
      pool = active.filter((r) => r.latestNum(k) != null);
      ok = (r) => { const v = r.latestNum(k); return (ind.min_value == null || v >= ind.min_value) && (ind.max_value == null || v <= ind.max_value); };
    } else {
      pool = active.filter((r) => r.baseline?.[k] != null && r.latestNum(k) != null);
      ok = ind.scoring === "Turun dari baseline" ? (r) => r.latestNum(k) < r.baseline[k] || r.latestNum(k) === 0 : (r) => r.latestNum(k) > r.baseline[k];
    }
    if (!pool.length) return { ...base, score: null, n: 0, note: "Belum ada data" };
    return { ...base, score: pct(pool.filter(ok).length, pool.length), n: pool.length, note: null };
  });
  const scored = items.filter((i) => i.score != null && i.weight > 0);
  const w = scored.reduce((a, i) => a + i.weight, 0);
  return { index: w ? Math.round(scored.reduce((a, i) => a + i.score * i.weight, 0) / w) : null, weightUsed: w, items };
}

async function programContext() {
  const [ctx, programs, indicators] = await Promise.all([loadAll(), db.prepare("SELECT * FROM programs ORDER BY id").all(), db.prepare("SELECT * FROM indicators ORDER BY id").all()]);
  const values = await db.prepare("SELECT i.beneficiary_id, i.type, i.value, i.date, b.program FROM interventions i JOIN beneficiaries b ON b.id = i.beneficiary_id").all();
  return { ctx, programs, indicators, values };
}
const programDto = (p) => ({ id: p.id, name: p.name, description: p.description, objectives: p.objectives, start: p.start_date, end: p.end_date, period: p.period,
  budget: p.budget, interventionTypes: (p.intervention_types || "").split(",").map((x) => x.trim()).filter(Boolean), manager: p.manager, status: p.status });

/** Daftar program beserta ringkasan kinerja, tanpa mencampur data mustahik antar program. */
export async function programsOverview() {
  const { ctx, programs, indicators, values } = await programContext();
  const now = Date.now(), start = periodOf(6).start;
  const all = ctx.people.map((b) => derive(b, ctx, now)).filter(Boolean);
  return programs.map((p) => {
    const rows = all.filter((r) => r.b.program === p.name);
    const used = values.filter((v) => v.program === p.name).reduce((a, v) => a + (v.value || 0), 0);
    return { ...programDto(p), ...programRow(p.name, rows, ctx, start, now), used, usedPct: p.budget ? pct(used, p.budget) : null,
      officers: [...new Set(rows.map((r) => r.b.officer).filter(Boolean))].sort(), index: indicatorScores(rows, indicators).index };
  });
}

/** Halaman detail program. */
export async function programDetail(id) {
  const { ctx, programs, indicators, values } = await programContext();
  const p = programs.find((x) => String(x.id) === String(id));
  if (!p) return null;
  const now = Date.now(), { start, label } = periodOf(6);
  const rows = ctx.people.filter((b) => b.program === p.name).map((b) => derive(b, ctx, now)).filter(Boolean);
  const mine = values.filter((v) => v.program === p.name);
  const used = mine.reduce((a, v) => a + (v.value || 0), 0);
  const byType = Object.entries(mine.reduce((m, v) => { m[v.type] = m[v.type] || { n: 0, value: 0 }; m[v.type].n++; m[v.type].value += v.value || 0; return m; }, {}))
    .map(([type, x]) => ({ type, ...x })).sort((a, b) => b.value - a.value);
  const RISKS = ["Kritis", "Waspada", "Perhatian", "Aman"];
  const active = rows.filter((r) => !r.graduated);
  const d0 = new Date(now);
  const trend = [];
  for (let i = 5; i >= 0; i--) {
    const end = Math.min(now, monthEnd(d0.getUTCFullYear(), d0.getUTCMonth() - i));
    const rs = ctx.people.filter((b) => b.program === p.name).map((b) => derive(b, ctx, end)).filter((r) => r && !r.graduated);
    const measured = rs.filter((r) => netPctOf(r) != null);
    const due = rs.filter((r) => end - t(r.b.created_at) >= 30 * DAY);
    trend.push({ label: `${MONTHS[new Date(end).getUTCMonth()]} ${String(new Date(end).getUTCFullYear()).slice(2)}`,
      positive: measured.length ? pct(measured.filter((r) => netPctOf(r) > 0).length, measured.length) : null,
      monitoring: due.length ? pct(due.filter((r) => r.last && r.since <= 30).length, due.length) : null, n: rs.length });
  }
  const officers = [...new Set(rows.map((r) => r.b.officer).filter(Boolean))].sort().map((o) => {
    const m = active.filter((r) => r.b.officer === o), due = m.filter((r) => now - t(r.b.created_at) >= 30 * DAY);
    return { name: o, active: m.length, monitoringPct: due.length ? pct(due.filter((r) => r.last && r.since <= 30).length, due.length) : null, atRisk: m.filter((r) => r.risk === "Kritis" || r.risk === "Waspada").length };
  });
  return {
    program: { ...programDto(p), used, usedPct: p.budget ? pct(used, p.budget) : null },
    period: label, summary: programRow(p.name, rows, ctx, start, now),
    stages: STAGES.map((s) => ({ stage: s, n: rows.filter((r) => r.stage === s).length })),
    risks: RISKS.map((k) => ({ risk: k, n: active.filter((r) => r.risk === k).length })),
    monitoring: ["Terkini", "Jatuh tempo", "Terlambat", "Belum jadwal"].map((k) => ({ status: k, n: active.filter((r) => r.monitoring === k).length })),
    budget: { total: p.budget, used, byType, perBeneficiary: rows.length ? Math.round(used / rows.length) : null },
    trend, officers, indicators: indicatorScores(rows, indicators),
  };
}

/** Pusat kualitas data. */
export async function dataQuality({ program = "", officer = "" } = {}) {
  const ctx = await loadAll();
  const now = Date.now();
  const people = ctx.people.filter(inProgram(program)).filter((b) => !officer || b.officer === officer);
  const rows = people.map((b) => derive(b, ctx, now)).filter(Boolean);
  const users = await db.prepare("SELECT name, status FROM users WHERE role = 'field'").all();
  const activeOfficers = new Set(users.filter((u) => u.status === "Aktif").map((u) => u.name));
  const norm = (s) => (s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const phoneKey = (s) => (s || "").replace(/\D/g, "").replace(/^62/, "0");
  const byName = new Map(), byPhone = new Map();
  for (const b of ctx.people) {
    const nk = norm(b.name) + "|" + b.program; (byName.get(nk) || byName.set(nk, []).get(nk)).push(b.id);
    const pk = phoneKey(b.phone); if (pk.length >= 9) (byPhone.get(pk) || byPhone.set(pk, []).get(pk)).push(b.id);
  }
  const TYPES = {
    profile: "Profil belum lengkap", baseline: "Baseline belum ada", overdue: "Monitoring terlambat", duplicate: "Kemungkinan data ganda",
    invalid: "Nilai tidak wajar", evidence: "Bukti kunjungan belum ada", officer: "Petugas tidak aktif / belum ditugaskan",
  };
  const issues = [];
  const add = (r, type, detail, fix) => issues.push({ id: r.b.id, name: r.b.name, program: r.b.program, officer: r.b.officer || "-", stage: r.stage, type, label: TYPES[type], detail, fix });
  for (const r of rows) {
    const b = r.b;
    const missing = [["telepon", b.phone], ["alamat", b.address], ["jumlah anggota keluarga", b.family_size], ["persetujuan data", b.consent_date], ["jenis usaha", b.business_type]].filter(([, v]) => v == null || v === "").map(([k]) => k);
    if (missing.length) add(r, "profile", `Belum diisi: ${missing.join(", ")}`, "Lengkapi profil pada kunjungan berikutnya");
    if (r.graduated) continue;
    if (!r.baseline) add(r, "baseline", `Terdaftar ${Math.floor((now - t(b.created_at)) / DAY)} hari tanpa asesmen baseline`, "Lakukan asesmen baseline");
    else if (METRICS.some(([k]) => r.baseline[k] == null)) add(r, "baseline", "Baseline ada, tetapi angka ekonomi belum lengkap", "Lengkapi angka baseline");
    if (r.monitoring === "Terlambat") add(r, "overdue", r.last ? `Check-in terakhir ${r.since} hari lalu` : `Belum pernah check-in (${r.since} hari)`, "Jadwalkan kunjungan");
    if (!b.officer || !activeOfficers.has(b.officer)) add(r, "officer", b.officer ? `${b.officer} berstatus nonaktif` : "Belum ada petugas pendamping", "Alihkan ke petugas aktif");
    const dupN = (byName.get(norm(b.name) + "|" + b.program) || []).filter((x) => x !== b.id);
    const dupP = (byPhone.get(phoneKey(b.phone)) || []).filter((x) => x !== b.id);
    if (dupN.length || dupP.length) add(r, "duplicate", [dupN.length ? `Nama sama dengan ${dupN.join(", ")}` : "", dupP.length ? `Telepon sama dengan ${dupP.join(", ")}` : ""].filter(Boolean).join(" · "), "Periksa dan gabungkan bila orang yang sama");
    const l = r.last;
    if (l) {
      const bad = [];
      if (l.revenue != null && l.expenses != null && l.expenses > l.revenue * 3 && l.revenue > 0) bad.push("biaya > 3× omzet");
      if (l.revenue != null && l.expenses != null && l.net_income != null && Math.abs(l.revenue - l.expenses - l.net_income) > Math.max(50000, l.revenue * 0.1)) bad.push("pendapatan bersih ≠ omzet − biaya");
      if (l.household_expenses != null && l.household_income != null && l.household_expenses > l.household_income * 4 && l.household_income > 0) bad.push("pengeluaran RT > 4× pendapatan RT");
      const prevRev = r.prev?.revenue;
      if (prevRev && l.revenue != null && (l.revenue > prevRev * 5 || l.revenue < prevRev / 5)) bad.push("omzet berubah > 5× dari kunjungan sebelumnya");
      if (bad.length) add(r, "invalid", `Check-in ${fmtDate(l.visit_date || l.created_at)}: ${bad.join("; ")}`, "Verifikasi angka dengan petugas");
      if (!l.has_evidence && !l.is_sample) add(r, "evidence", `Check-in ${fmtDate(l.visit_date || l.created_at)} tanpa foto bukti`, "Lampirkan foto pada kunjungan berikutnya");
    }
  }
  const total = rows.length;
  const score = (rs) => {
    if (!rs.length) return null;
    const ids = new Set(rs.map((r) => r.b.id));
    const bad = new Set(issues.filter((i) => ids.has(i.id) && i.type !== "evidence").map((i) => i.id));
    return pct(rs.length - bad.size, rs.length);
  };
  const group = (key) => [...new Set(rows.map((r) => (key === "program" ? r.b.program : r.b.officer || "Belum ditugaskan")))].sort().map((name) => {
    const rs = rows.filter((r) => (key === "program" ? r.b.program : r.b.officer || "Belum ditugaskan") === name);
    const ids = new Set(rs.map((r) => r.b.id));
    const counts = Object.fromEntries(Object.keys(TYPES).map((k) => [k, issues.filter((i) => ids.has(i.id) && i.type === k).length]));
    return { name, total: rs.length, score: score(rs), counts, inactive: key === "officer" && name !== "Belum ditugaskan" && !activeOfficers.has(name) };
  });
  return { types: TYPES, summary: { total, clean: score(rows), affected: new Set(issues.map((i) => i.id)).size, byType: Object.fromEntries(Object.keys(TYPES).map((k) => [k, issues.filter((i) => i.type === k).length])) },
    issues, byProgram: group("program"), byOfficer: group("officer") };
}

/** TUMBUH Intelligence: temuan berbasis aturan dan statistik sederhana, masing-masing dengan sumber, periode, jumlah, penjelasan, saran, dan tautan. */
export async function intelligence({ program = "" } = {}) {
  const ctx = await loadAll();
  const now = Date.now();
  const rows = ctx.people.filter(inProgram(program)).map((b) => derive(b, ctx, now)).filter(Boolean);
  const active = rows.filter((r) => !r.graduated);
  const out = [];
  const add = (o) => out.push({ program: program || "Semua Program", ...o });
  const fmt = (ms) => fmtDate(new Date(ms).toISOString());
  const last60 = `${fmt(now - 60 * DAY)} – ${fmt(now)}`;

  const declining = active.filter((r) => isDown(r.last) && r.since <= 60);
  const twice = declining.filter((r) => isDown(r.prev));
  if (declining.length) add({ key: "decline", tone: twice.length ? "danger" : "warning", count: declining.length,
    title: `${declining.length} mustahik mengalami penurunan pendapatan pada monitoring terakhir`,
    explanation: `${twice.length} di antaranya menurun dua periode berturut-turut. Dihitung dari jawaban "perubahan pendapatan" pada check-in terakhir dalam 60 hari.`,
    source: "Check-in petugas lapangan", period: last60, action: "Prioritaskan kunjungan verifikasi dan tinjau kebutuhan dukungan usaha.",
    link: { page: "warning", label: "Buka Early Warning" }, ids: declining.map((r) => r.b.id) });

  const overdue = active.filter((r) => r.monitoring === "Terlambat");
  if (overdue.length) {
    const byOff = Object.entries(overdue.reduce((m, r) => { const k = r.b.officer || "Belum ditugaskan"; m[k] = (m[k] || 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]);
    add({ key: "overdue", tone: "warning", count: overdue.length, title: `${overdue.length} mustahik belum menyelesaikan check-in terjadwal`,
      explanation: `Kunjungan terakhir lebih dari 45 hari lalu. Terbanyak pada ${byOff.slice(0, 2).map(([k, n]) => `${k} (${n})`).join(" dan ")}.`,
      source: "Jadwal monitoring (interval 30 hari)", period: `per ${fmt(now)}`, action: "Atur ulang jadwal kunjungan atau alihkan sebagian beban petugas.",
      link: { page: "monitoring", label: "Buka jadwal monitoring" }, ids: overdue.map((r) => r.b.id) });
  }

  const consistent = active.filter((r) => r.cks.length >= 3 && r.cks.slice(-3).every(isUp));
  if (consistent.length) add({ key: "consistent", tone: "success", count: consistent.length,
    title: `${consistent.length} mustahik menunjukkan perkembangan pendapatan positif yang konsisten`,
    explanation: "Pendapatan dilaporkan meningkat pada tiga check-in terakhir secara berturut-turut.",
    source: "Check-in petugas lapangan", period: "3 kunjungan terakhir", action: "Tinjau kesiapan graduasi dan dokumentasikan praktik baiknya.",
    link: { page: "graduation", label: "Buka Graduation Status" }, ids: consistent.map((r) => r.b.id) });

  const ready = active.filter((r) => ["Berkembang", "Menuju Mandiri"].includes(r.stage)).map((r) => ({ r, a: assess(r) })).filter((x) => x.a.met >= 4 && !x.a.missing);
  if (ready.length) add({ key: "graduation", tone: "info", count: ready.length, title: `${ready.length} mustahik memenuhi ≥4 dari 5 kriteria kemandirian`,
    explanation: "Asesmen 5 dimensi (pendapatan, keberlanjutan, ketahanan RT, tabungan & aset, partisipasi) dengan data lengkap. Keputusan tetap di tangan manajer.",
    source: "Baseline, check-in, intervensi", period: `per ${fmt(now)}`, action: "Jadwalkan evaluasi kemandirian untuk kandidat teratas.",
    link: { page: "graduation", label: "Evaluasi kandidat" }, ids: ready.map((x) => x.r.b.id) });

  // Penyelesaian follow-up per kategori: periode ini vs sebelumnya (90 hari)
  const ids = new Set(rows.map((r) => r.b.id));
  const fus = ctx.followups.filter((f) => !program || ids.has(f.beneficiary_id) || f.program === program);
  const win = (a, b) => fus.filter((f) => { const x = t(f.due); return x > now - a * DAY && x <= now - b * DAY; });
  const rate = (list) => (list.length ? pct(list.filter((f) => f.status === "COMPLETED").length, list.length) : null);
  const cats = [...new Set(fus.map((f) => f.category).filter(Boolean))];
  for (const c of cats) {
    const cur = win(90, 0).filter((f) => f.category === c), prev = win(180, 90).filter((f) => f.category === c);
    const a = rate(cur), b = rate(prev);
    if (a != null && b != null && cur.length >= 2 && Math.abs(a - b) >= 15) add({ key: "fu-" + c, tone: a > b ? "success" : "warning", count: cur.length,
      title: `Penyelesaian tindak lanjut "${c}" ${a > b ? "naik" : "turun"} menjadi ${a}% (sebelumnya ${b}%)`,
      explanation: `Perbandingan tugas bertenggat 90 hari terakhir (${cur.length} tugas) dengan 90 hari sebelumnya (${prev.length} tugas).`,
      source: "Follow-up Management", period: `${fmt(now - 180 * DAY)} – ${fmt(now)}`, action: a > b ? "Pertahankan pola penugasan saat ini." : "Periksa hambatan penyelesaian tugas bersama petugas.",
      link: { page: "followup", label: "Buka Follow-up" }, ids: [] });
  }
  const lateFu = fus.filter((f) => f.status !== "COMPLETED" && t(f.due) < now - DAY);
  if (lateFu.length) add({ key: "fu-late", tone: "warning", count: lateFu.length, title: `${lateFu.length} tugas tindak lanjut melewati tenggat`,
    explanation: `Tugas belum selesai dan tanggal tenggatnya sudah lewat. ${lateFu.filter((f) => f.status === "NEEDS REVIEW").length} di antaranya menunggu review manajer.`,
    source: "Follow-up Management", period: `per ${fmt(now)}`, action: "Hubungi petugas terkait atau perbarui tenggat yang realistis.",
    link: { page: "followup", label: "Buka Follow-up" }, ids: [] });

  // Program dengan proporsi berisiko tertinggi
  if (!program) {
    const progs = [...new Set(active.map((r) => r.b.program))].map((p) => { const rs = active.filter((r) => r.b.program === p); return { p, n: rs.length, risk: pct(rs.filter((r) => r.risk === "Kritis" || r.risk === "Waspada").length, rs.length) }; })
      .filter((x) => x.n >= 5).sort((a, b) => b.risk - a.risk);
    const avg = pct(active.filter((r) => r.risk === "Kritis" || r.risk === "Waspada").length, active.length);
    if (progs[0] && progs[0].risk >= avg + 10) add({ key: "program-risk", tone: "warning", count: Math.round((progs[0].risk * progs[0].n) / 100),
      title: `${progs[0].p} memiliki proporsi mustahik berisiko tertinggi (${progs[0].risk}%)`,
      explanation: `Rata-rata seluruh program ${avg}%. Berisiko = tingkat Kritis atau Waspada pada aturan early warning.`,
      source: "Early Warning", period: `per ${fmt(now)}`, action: "Diskusikan dengan manajer program dan tinjau intervensi yang diberikan.",
      link: { page: "insight", label: "Buka Program Insight" }, ids: [] });
  }

  const noBase = active.filter((r) => !r.baseline && r.since >= 14);
  if (noBase.length) add({ key: "baseline", tone: "info", count: noBase.length, title: `${noBase.length} mustahik belum memiliki baseline`,
    explanation: "Tanpa baseline, perkembangan tidak dapat dibandingkan dan asesmen graduasi tidak lengkap.",
    source: "Data Quality Center", period: `per ${fmt(now)}`, action: "Lakukan asesmen baseline pada kunjungan berikutnya.",
    link: { page: "quality", label: "Buka Kualitas Data" }, ids: noBase.map((r) => r.b.id) });

  const rank = { danger: 0, warning: 1, info: 2, success: 3 };
  return { generated: new Date(now).toISOString(), items: out.sort((a, b) => rank[a.tone] - rank[b.tone] || b.count - a.count).map((o) => ({ ...o, ids: o.ids.slice(0, 50) })) };
}

/** Skor indikator seluruh institusi (pratinjau di halaman Indicator Settings). */
export async function indicatorOverview() {
  const [ctx, indicators] = await Promise.all([loadAll(), db.prepare("SELECT * FROM indicators ORDER BY id").all()]);
  const rows = ctx.people.map((b) => derive(b, ctx)).filter(Boolean);
  return indicatorScores(rows, indicators);
}
