import ExcelJS from "exceljs";
import { db } from "./db.js";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const MONTHS_LONG = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const STATUSES = ["Rentan", "Berkembang", "Mandiri", "Muzaki"];
const TRENDS = ["Membaik", "Stagnan", "Menurun"];
const pct = (n, d) => (d ? Math.round((n / d) * 100) : 0);
const fmtDate = (iso) => {
  if (!iso) return "-";
  const d = new Date(iso.length <= 10 ? iso + "T00:00:00" : iso.includes("T") ? iso : iso.replace(" ", "T") + "Z");
  return `${String(d.getDate()).padStart(2, "0")} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};
const ago = (sqlTime) => {
  const mins = Math.max(1, Math.round((Date.now() - new Date(sqlTime.replace(" ", "T") + "Z").getTime()) / 60000));
  if (mins < 60) return `${mins} menit lalu`;
  if (mins < 1440) return `${Math.round(mins / 60)} jam lalu`;
  return `${Math.round(mins / 1440)} hari lalu`;
};

/** Ringkasan statistik program. `program` opsional untuk memfilter satu program. */
export function computeStats({ program = "", months = 6 } = {}) {
  const where = program ? "WHERE program = ?" : "";
  const args = program ? [program] : [];
  const people = db.prepare(`SELECT * FROM beneficiaries ${where}`).all(...args);
  const total = people.length;
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const cutoffLate = new Date(now.getTime() - 35 * 86400000).toISOString().slice(0, 10);

  const byStatus = Object.fromEntries(STATUSES.map((s) => [s, people.filter((p) => p.status === s).length]));
  const byTrend = Object.fromEntries(TRENDS.map((t) => [t, people.filter((p) => p.trend === t).length]));
  const initialByStatus = Object.fromEntries(STATUSES.map((s) => [s, people.filter((p) => (p.initial_status || "Rentan") === s).length]));
  const rank = (s) => STATUSES.indexOf(s);
  const movedUp = people.filter((p) => rank(p.status) > rank(p.initial_status || "Rentan")).length;

  // Tren bulanan: % check-in dengan pendapatan meningkat per bulan
  const ids = new Set(people.map((p) => p.id));
  const since = new Date(now.getFullYear(), now.getMonth() - (months - 1), 1);
  const checkins = db.prepare("SELECT beneficiary_id, income_change, created_at FROM checkins WHERE created_at >= ?")
    .all(since.toISOString().replace("T", " ").slice(0, 19)).filter((c) => ids.has(c.beneficiary_id));
  const monthly = [];
  for (let i = 0; i < months; i++) {
    const m = new Date(since.getFullYear(), since.getMonth() + i, 1);
    const inMonth = checkins.filter((c) => { const d = new Date(c.created_at.replace(" ", "T") + "Z"); return d.getFullYear() === m.getFullYear() && d.getMonth() === m.getMonth(); });
    monthly.push({ label: MONTHS[m.getMonth()], checkins: inMonth.length, improvingPct: pct(inMonth.filter((c) => c.income_change?.startsWith("Meningkat")).length, inMonth.length) });
  }

  // Aktivitas monitoring bulan ini
  const doneIds = new Set(checkins.filter((c) => new Date(c.created_at.replace(" ", "T") + "Z") >= monthStart).map((c) => c.beneficiary_id));
  const late = people.filter((p) => !doneIds.has(p.id) && (p.last_checkin ? p.last_checkin < cutoffLate : p.created_at.slice(0, 10) < cutoffLate)).length;
  const done = doneIds.size;
  const scheduled = Math.max(0, total - done - late);
  const onTime = pct(people.filter((p) => p.last_checkin && p.last_checkin >= cutoffLate).length, total);

  const programs = db.prepare("SELECT * FROM programs ORDER BY id").all().map((pr) => {
    const list = db.prepare("SELECT * FROM beneficiaries WHERE program = ?").all(pr.name);
    const n = list.length;
    const story = list.find((b) => b.trend === "Membaik") || list[0];
    return {
      name: pr.name, status: pr.status, manager: pr.manager, period: pr.period, count: n,
      improving: pct(list.filter((b) => b.trend === "Membaik").length, n),
      stagnant: pct(list.filter((b) => b.trend === "Stagnan").length, n),
      declining: pct(list.filter((b) => b.trend === "Menurun").length, n),
      developing: pct(list.filter((b) => b.status !== "Rentan").length, n),
      checkinRate: pct(list.filter((b) => b.last_checkin && b.last_checkin >= cutoffLate).length, n),
      story: story ? { name: story.name, id: story.id } : null,
    };
  });

  const alertRows = db.prepare(`SELECT * FROM alerts WHERE reviewed = 0 ${program ? "AND program = ?" : ""} ORDER BY CASE severity WHEN 'Kritis' THEN 0 WHEN 'Sedang' THEN 1 ELSE 2 END, detected DESC`).all(...args);
  const openFollowups = db.prepare(`SELECT COUNT(*) AS n FROM followups WHERE status != 'COMPLETED' ${program ? "AND program = ?" : ""}`).get(...args).n;
  const newThisMonth = people.filter((p) => new Date(p.created_at.replace(" ", "T") + "Z") >= monthStart).length;
  const count = (sql) => db.prepare(sql).get().n;

  return {
    program: program || "Semua Program",
    monthLabel: `${MONTHS_LONG[now.getMonth()].toUpperCase()} ${now.getFullYear()}`,
    periodLabel: `${MONTHS[since.getMonth()]} ${since.getFullYear()} – ${MONTHS[now.getMonth()]} ${now.getFullYear()}`,
    total, byStatus, byTrend, initialByStatus, movedUp, movedUpPct: pct(movedUp, total),
    improvingPct: pct(byTrend.Membaik, total), stagnantPct: pct(byTrend.Stagnan, total), decliningPct: pct(byTrend.Menurun, total),
    independent: byStatus.Mandiri + byStatus.Muzaki, newThisMonth, onTime,
    baselinePct: pct(people.filter((p) => db.prepare("SELECT 1 FROM baselines WHERE beneficiary_id = ?").get(p.id)).length, total),
    consentPct: pct(people.filter((p) => p.consent_date).length, total),
    pendingReviews: db.prepare("SELECT COUNT(*) AS n FROM checkins WHERE review_status = 'Menunggu Review'").get().n,
    monitoring: { due: total, done, scheduled, late, donePct: pct(done, total) },
    monthly, programs,
    alerts: { open: alertRows.length, critical: alertRows.filter((a) => a.severity === "Kritis").length, followups: openFollowups,
      latest: alertRows.slice(0, 3).map((a) => ({ id: a.id, reason: a.reason, name: a.name, program: a.program, severity: a.severity, icon: a.icon, when: fmtDate(a.detected) })) },
    institution: {
      programs: count("SELECT COUNT(*) AS n FROM programs"), activePrograms: count("SELECT COUNT(*) AS n FROM programs WHERE status = 'Aktif'"),
      officers: count("SELECT COUNT(*) AS n FROM users WHERE role = 'field' AND status = 'Aktif'"),
      checkins: count("SELECT COUNT(*) AS n FROM checkins"),
      pendingIndicators: count("SELECT COUNT(*) AS n FROM indicators WHERE status != 'Aktif'"),
      consentPct: pct(count("SELECT COUNT(*) AS n FROM beneficiaries WHERE consent_date IS NOT NULL"), count("SELECT COUNT(*) AS n FROM beneficiaries")),
      verifiedPct: pct(count("SELECT COUNT(*) AS n FROM users WHERE status = 'Aktif' AND role != 'beneficiary'"), count("SELECT COUNT(*) AS n FROM users WHERE role != 'beneficiary'")),
      validatedPct: pct(count("SELECT COUNT(*) AS n FROM indicators WHERE status = 'Aktif'"), count("SELECT COUNT(*) AS n FROM indicators")),
      inactiveUsers: count("SELECT COUNT(*) AS n FROM users WHERE status != 'Aktif' AND role != 'beneficiary'"),
      recentActivity: db.prepare("SELECT * FROM audit_log ORDER BY id DESC LIMIT 4").all().map((a) => ({ actor: a.actor, action: a.action, target: a.target, when: ago(a.created_at) })),
    },
  };
}

/** Dataset ekspor: { title, subtitle, sheets: [{ name, headers, rows }] } */
export function buildExport(kind, { program = "", id = "" } = {}) {
  const generated = `Dibuat ${fmtDate(new Date().toISOString())}`;
  if (kind === "report") {
    const s = computeStats({ program });
    return {
      title: "Laporan Dampak Program Zakat Produktif", subtitle: `${s.program} · ${s.periodLabel} · ${generated}`, stats: s,
      sheets: [
        { name: "Ringkasan", headers: ["Indikator", "Nilai"], rows: [
          ["Total mustahik", s.total], ["Tren membaik", `${s.improvingPct}%`], ["Mandiri / Muzaki", s.independent],
          ["Naik status sejak awal", `${s.movedUp} (${s.movedUpPct}%)`], ["Check-in tepat waktu", `${s.onTime}%`], ["Alert terbuka", s.alerts.open]] },
        { name: "Status Graduasi", headers: ["Status", "Awal program", "Saat ini", "Persentase saat ini"],
          rows: STATUSES.map((st) => [st, s.initialByStatus[st], s.byStatus[st], `${pct(s.byStatus[st], s.total)}%`]) },
        { name: "Per Program", headers: ["Program", "Mustahik", "Membaik", "Stagnan", "Menurun", "Check-in tepat waktu"],
          rows: s.programs.map((p) => [p.name, p.count, `${p.improving}%`, `${p.stagnant}%`, `${p.declining}%`, `${p.checkinRate}%`]) },
        { name: "Tren Bulanan", headers: ["Bulan", "Jumlah check-in", "% pendapatan meningkat"], rows: s.monthly.map((m) => [m.label, m.checkins, `${m.improvingPct}%`]) },
      ],
    };
  }
  if (kind === "beneficiaries") {
    const rows = db.prepare(`SELECT * FROM beneficiaries ${program ? "WHERE program = ?" : ""} ORDER BY id`).all(...(program ? [program] : []));
    return { title: "Direktori Mustahik", subtitle: `${program || "Semua Program"} · ${rows.length} data · ${generated}`,
      sheets: [{ name: "Mustahik", headers: ["ID", "Nama", "Program", "Status", "Tren", "Check-in terakhir", "Pendamping"],
        rows: rows.map((b) => [b.id, b.name, b.program, b.status, b.trend, fmtDate(b.last_checkin), b.officer || "-"]) }] };
  }
  if (kind === "audit") {
    const rows = db.prepare("SELECT * FROM audit_log ORDER BY id DESC LIMIT 2000").all();
    return { title: "Audit Log", subtitle: `${rows.length} aktivitas · ${generated}`,
      sheets: [{ name: "Audit", headers: ["Waktu (UTC)", "Pengguna", "Aktivitas", "Data terdampak", "Status"],
        rows: rows.map((a) => [a.created_at, a.actor, a.action, a.target, a.status]) }] };
  }
  if (kind === "journey") {
    const b = db.prepare("SELECT * FROM beneficiaries WHERE id = ?").get(id);
    if (!b) return null;
    const checkins = db.prepare("SELECT * FROM checkins WHERE beneficiary_id = ? ORDER BY created_at DESC").all(id);
    const interventions = db.prepare("SELECT * FROM interventions WHERE beneficiary_id = ? ORDER BY date DESC").all(id);
    return { title: `Perjalanan Mustahik · ${b.name}`, subtitle: `${b.id} · ${b.program} · Status ${b.status} · ${generated}`,
      sheets: [
        { name: "Profil", headers: ["Data", "Nilai"], rows: [["ID", b.id], ["Nama", b.name], ["Program", b.program], ["Status awal", b.initial_status || "-"], ["Status saat ini", b.status], ["Tren", b.trend], ["Pendamping", b.officer || "-"], ["Terdaftar", fmtDate(b.created_at)]] },
        { name: "Check-in", headers: ["Tanggal", "Petugas", "Kondisi usaha", "Pendapatan", "Kebutuhan dasar", "Catatan"],
          rows: checkins.map((c) => [fmtDate(c.created_at), c.officer, c.business_condition || "-", c.income_change || "-", c.basic_needs || "-", c.note || "-"]) },
        { name: "Intervensi", headers: ["Tanggal", "Jenis", "Deskripsi", "Petugas"], rows: interventions.map((i) => [fmtDate(i.date), i.type, i.description || "-", i.officer]) },
      ] };
  }
  return null;
}

export async function toXlsx(data) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "TUMBUH";
  for (const sheet of data.sheets) {
    const ws = wb.addWorksheet(sheet.name.slice(0, 31));
    ws.addRow([data.title]).font = { bold: true, size: 14, color: { argb: "FF0B2D5B" } };
    ws.addRow([data.subtitle]).font = { italic: true, color: { argb: "FF64748B" } };
    ws.addRow([]);
    const head = ws.addRow(sheet.headers);
    head.eachCell((c) => { c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0B2D5B" } }; });
    sheet.rows.forEach((r) => ws.addRow(r));
    ws.columns.forEach((col, i) => { col.width = Math.min(60, Math.max(12, ...[sheet.headers[i] ?? "", ...sheet.rows.map((r) => r[i] ?? "")].map((v) => String(v).length + 2))); });
  }
  return wb.xlsx.writeBuffer();
}
