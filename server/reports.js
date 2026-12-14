import { insight, impactReport } from "./intel.js";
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
export async function computeStats({ program = "", months = 6 } = {}) {
  const args = program ? [program] : [];
  const now = new Date();
  const since = new Date(now.getFullYear(), now.getMonth() - (months - 1), 1);
  // Semua data diambil sekaligus (paralel) agar cepat walau database ada di server lain (Turso).
  const [allB, allCheckins, programRows, alertRows, followRow, baselineRows, counts, recent] = await Promise.all([
    db.prepare("SELECT * FROM beneficiaries").all(),
    db.prepare("SELECT beneficiary_id, income_change, created_at FROM checkins WHERE created_at >= ?").all(since.toISOString().replace("T", " ").slice(0, 19)),
    db.prepare("SELECT * FROM programs ORDER BY id").all(),
    db.prepare(`SELECT * FROM alerts WHERE reviewed = 0 ${program ? "AND program = ?" : ""} ORDER BY CASE severity WHEN 'Kritis' THEN 0 WHEN 'Sedang' THEN 1 ELSE 2 END, detected DESC`).all(...args),
    db.prepare(`SELECT COUNT(*) AS n FROM followups WHERE status != 'COMPLETED' ${program ? "AND program = ?" : ""}`).get(...args),
    db.prepare("SELECT DISTINCT beneficiary_id FROM baselines").all(),
    db.prepare(`SELECT
      (SELECT COUNT(*) FROM programs) AS programs,
      (SELECT COUNT(*) FROM programs WHERE status = 'Aktif') AS activePrograms,
      (SELECT COUNT(*) FROM users WHERE role = 'field' AND status = 'Aktif') AS officers,
      (SELECT COUNT(*) FROM checkins) AS checkins,
      (SELECT COUNT(*) FROM checkins WHERE review_status = 'Menunggu Review') AS pendingReviews,
      (SELECT COUNT(*) FROM indicators WHERE status != 'Aktif') AS pendingIndicators,
      (SELECT COUNT(*) FROM indicators WHERE status = 'Aktif') AS validIndicators,
      (SELECT COUNT(*) FROM indicators) AS indicators,
      (SELECT COUNT(*) FROM beneficiaries WHERE consent_date IS NOT NULL) AS consented,
      (SELECT COUNT(*) FROM beneficiaries) AS beneficiaries,
      (SELECT COUNT(*) FROM users WHERE status = 'Aktif' AND role != 'beneficiary') AS activeUsers,
      (SELECT COUNT(*) FROM users WHERE role != 'beneficiary') AS staff,
      (SELECT COUNT(*) FROM users WHERE status != 'Aktif' AND role != 'beneficiary') AS inactiveUsers`).get(),
    db.prepare("SELECT * FROM audit_log ORDER BY id DESC LIMIT 4").all(),
  ]);
  const people = program ? allB.filter((b) => b.program === program) : allB;
  const total = people.length;
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const cutoffLate = new Date(now.getTime() - 35 * 86400000).toISOString().slice(0, 10);

  const byStatus = Object.fromEntries(STATUSES.map((s) => [s, people.filter((p) => p.status === s).length]));
  const byTrend = Object.fromEntries(TRENDS.map((t) => [t, people.filter((p) => p.trend === t).length]));
  const initialByStatus = Object.fromEntries(STATUSES.map((s) => [s, people.filter((p) => (p.initial_status || "Rentan") === s).length]));
  const rank = (s) => STATUSES.indexOf(s);
  const movedUp = people.filter((p) => rank(p.status) > rank(p.initial_status || "Rentan")).length;

  // Tren bulanan: % check-in dengan pendapatan meningkat per bulan
  const ids = new Set(people.map((p) => p.id));
  const checkins = allCheckins.filter((c) => ids.has(c.beneficiary_id));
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

  const programs = programRows.map((pr) => {
    const list = allB.filter((b) => b.program === pr.name);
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

  const openFollowups = followRow.n;
  const withBaseline = new Set(baselineRows.map((r) => r.beneficiary_id));
  const newThisMonth = people.filter((p) => new Date(p.created_at.replace(" ", "T") + "Z") >= monthStart).length;

  return {
    program: program || "Semua Program",
    monthLabel: `${MONTHS_LONG[now.getMonth()].toUpperCase()} ${now.getFullYear()}`,
    periodLabel: `${MONTHS[since.getMonth()]} ${since.getFullYear()} – ${MONTHS[now.getMonth()]} ${now.getFullYear()}`,
    total, byStatus, byTrend, initialByStatus, movedUp, movedUpPct: pct(movedUp, total),
    improvingPct: pct(byTrend.Membaik, total), stagnantPct: pct(byTrend.Stagnan, total), decliningPct: pct(byTrend.Menurun, total),
    independent: byStatus.Mandiri + byStatus.Muzaki, newThisMonth, onTime,
    baselinePct: pct(people.filter((p) => withBaseline.has(p.id)).length, total),
    consentPct: pct(people.filter((p) => p.consent_date).length, total),
    pendingReviews: counts.pendingReviews,
    monitoring: { due: total, done, scheduled, late, donePct: pct(done, total) },
    monthly, programs,
    alerts: { open: alertRows.length, critical: alertRows.filter((a) => a.severity === "Kritis").length, followups: openFollowups,
      latest: alertRows.slice(0, 3).map((a) => ({ id: a.id, reason: a.reason, name: a.name, program: a.program, severity: a.severity, icon: a.icon, when: fmtDate(a.detected) })) },
    institution: {
      programs: counts.programs, activePrograms: counts.activePrograms,
      officers: counts.officers,
      checkins: counts.checkins,
      pendingIndicators: counts.pendingIndicators,
      consentPct: pct(counts.consented, counts.beneficiaries),
      verifiedPct: pct(counts.activeUsers, counts.staff),
      validatedPct: pct(counts.validIndicators, counts.indicators),
      inactiveUsers: counts.inactiveUsers,
      recentActivity: recent.map((a) => ({ actor: a.actor, action: a.action, target: a.target, when: ago(a.created_at) })),
    },
  };
}

/** Dataset ekspor: { title, subtitle, sheets: [{ name, headers, rows }] } */
export async function buildExport(kind, { program = "", id = "", months } = {}) {
  const generated = `Dibuat ${fmtDate(new Date().toISOString())}`;
  if (kind === "report") {
    const x = await impactReport({ program, months: months || 12 });
    const money = (o, v) => (v == null ? "-" : o.unit === "rp" ? `Rp${Math.round(v).toLocaleString("id-ID")}` : v.toLocaleString("id-ID"));
    return {
      title: "Laporan Dampak Program Zakat Produktif", subtitle: `${x.program} · ${x.period} · ${generated}`,
      cards: x.headline.slice(0, 4).map((h) => [h.label, h.value]),
      notes: x.method,
      sheets: [
        { name: "Ringkasan", headers: ["Indikator", "Nilai", "Keterangan"], rows: x.headline.map((h) => [h.label, h.value, h.note]) },
        { name: "Outcome Ekonomi (median)", headers: ["Indikator", "Baseline", "Terbaru", "Perubahan", "% mustahik membaik", "n"],
          rows: x.outcomes.map((o) => [o.label, money(o, o.baseline), money(o, o.latest), o.changePct == null ? "-" : `${o.changePct > 0 ? "+" : ""}${o.changePct}%`, o.improvedPct == null ? "-" : `${o.improvedPct}%`, o.n]) },
        { name: "Kebutuhan Dasar", headers: ["Kondisi", "Baseline", "Terbaru"], rows: x.needs.map((n) => [n.label, `${n.baseline}%`, `${n.latest}%`]) },
        { name: "Tahap Pertumbuhan", headers: ["Tahap", "Awal periode", "Akhir periode"], rows: x.stages.map((s) => [s.stage, s.start, s.end]) },
        { name: "Per Program", headers: ["Program", "Mustahik", "Aktif", "Graduated", "Pendapatan naik", "Median perubahan", "Kebutuhan dasar terpenuhi", "Kelengkapan monitoring"],
          rows: x.programs.map((p) => [p.name, p.total, p.active, p.graduated, p.positivePct == null ? "-" : `${p.positivePct}%`, p.netMedian == null ? "-" : `${p.netMedian > 0 ? "+" : ""}${p.netMedian}%`, p.needsPct == null ? "-" : `${p.needsPct}%`, p.monitoringPct == null ? "-" : `${p.monitoringPct}%`]) },
        { name: "Aktivitas Program", headers: ["Kegiatan", "Jumlah"], rows: [["Mustahik baru terdaftar", x.activity.registered], ["Asesmen baseline", x.activity.baselines], ["Kunjungan check-in", x.activity.checkins],
          ["Intervensi", x.activity.interventions], ...x.activity.interventionTypes.map((i) => [`  · ${i.type}`, i.n]), ["Tindak lanjut selesai", x.activity.followupsDone], ["Kenaikan tahap", x.activity.stageUps]] },
        { name: "Metodologi", headers: ["Catatan"], rows: x.method.map((m) => [m]) },
      ],
    };
  }
  if (kind === "insight") {
    const x = await insight({ program, months: months || 6 });
    const p = (v) => (v == null ? "-" : `${v}%`);
    return {
      title: "Program Insight", subtitle: `${x.program} · ${x.period} · ${generated}`,
      notes: ["Perbandingan kelompok bersifat observasional (korelasi), bukan bukti sebab-akibat.", "Kelompok dengan n < 10 perlu ditafsirkan hati-hati."],
      sheets: [
        { name: "Perbandingan Program", headers: ["Program", "Mustahik", "Aktif", "Pendapatan naik", "Median perubahan", "Monitoring", "Berisiko", "Kebutuhan dasar", "Kandidat", "Graduated"],
          rows: x.programs.map((r) => [r.name, r.total, r.active, p(r.positivePct), r.netMedian == null ? "-" : `${r.netMedian}%`, p(r.monitoringPct), p(r.riskPct), p(r.needsPct), r.candidates, r.graduated]) },
        { name: "Faktor Kemajuan", headers: ["Faktor", "Kelompok A", "n A", "% naik A", "Kelompok B", "n B", "% naik B", "Selisih"],
          rows: x.factors.map((f) => [f.name, f.a.label, f.a.n, p(f.a.pct), f.b.label, f.b.n, p(f.b.pct), f.diff == null ? "-" : `${f.diff > 0 ? "+" : ""}${f.diff} poin`]) },
        { name: "Petugas", headers: ["Petugas", "Mustahik", "Aktif", "Monitoring", "Terlambat", "Berisiko", "Tugas aktif", "Tugas lewat tenggat", "Check-in periode", "Kelengkapan"],
          rows: x.officers.map((o) => [o.name, o.total, o.active, p(o.monitoringPct), o.overdue, o.atRisk, o.openTasks, o.lateTasks, o.checkins, p(o.completeness)]) },
      ],
    };
  }
  if (kind === "beneficiaries") {
    const rows = (await db.prepare(`SELECT * FROM beneficiaries ${program ? "WHERE program = ?" : ""} ORDER BY id`).all(...(program ? [program] : [])));
    return { title: "Direktori Mustahik", subtitle: `${program || "Semua Program"} · ${rows.length} data · ${generated}`,
      sheets: [{ name: "Mustahik", headers: ["ID", "Nama", "Program", "Status", "Tren", "Check-in terakhir", "Pendamping"],
        rows: rows.map((b) => [b.id, b.name, b.program, b.status, b.trend, fmtDate(b.last_checkin), b.officer || "-"]) }] };
  }
  if (kind === "audit") {
    const rows = (await db.prepare("SELECT * FROM audit_log ORDER BY id DESC LIMIT 2000").all());
    return { title: "Audit Log", subtitle: `${rows.length} aktivitas · ${generated}`,
      sheets: [{ name: "Audit", headers: ["Waktu (UTC)", "Pengguna", "Aktivitas", "Data terdampak", "Status"],
        rows: rows.map((a) => [a.created_at, a.actor, a.action, a.target, a.status]) }] };
  }
  if (kind === "journey") {
    const b = (await db.prepare("SELECT * FROM beneficiaries WHERE id = ?").get(id));
    if (!b) return null;
    const checkins = (await db.prepare("SELECT * FROM checkins WHERE beneficiary_id = ? ORDER BY created_at DESC").all(id));
    const interventions = (await db.prepare("SELECT * FROM interventions WHERE beneficiary_id = ? ORDER BY date DESC").all(id));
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
