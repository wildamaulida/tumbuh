import { useEffect, useMemo, useState } from "react";
import { api, type SessionUser } from "../api";
import { downloadExcel, downloadPdf } from "../exporters";
import IntelligencePanel from "./Intelligence";
import { Icon, useApi, useData, useNav, Badge, Skeleton, ErrorNote, Empty, StatCard, Modal, Confirm, LineChart, Avatar, toast, rp, fmtNum,
  STAGE_COLOR, RISK_TONE, type Filters } from "../core";

// ---------------- Tipe ----------------
export type Program = { id: number; name: string; description: string | null; objectives: string | null; start: string | null; end: string | null; period: string;
  budget: number | null; interventionTypes: string[]; manager: string; status: string; total: number; active: number; graduated: number; positivePct: number | null;
  netMedian: number | null; monitoringPct: number | null; riskPct: number | null; needsPct: number | null; candidates: number; checkins: number; stages: number[];
  used: number; usedPct: number | null; officers: string[]; index: number | null };
type IndScore = { id: number; name: string; category: string; weight: number; scoring: string; status: string; metric: string | null; score: number | null; n: number; note: string | null };
type Indicator = { id: number; name: string; category: string; description: string | null; data_type: string | null; unit: string; frequency: string; scoring: string | null;
  weight: number | null; min_value: number | null; max_value: number | null; metric_key: string | null; status: string; group_name: string; updated_at: string | null; updated_by: string | null };
type User = { id: number; name: string; email: string; role: "manager" | "admin" | "field"; title: string; program_access: string; status: string; lastActive: string | null; assigned: number; openTasks: number; self: boolean };
type AuditRow = { id: number; actor: string; action: string; target: string; status: string; when: string; iso: string };
export type Settings = { institution: string; short: string; address: string; email: string; phone: string; reportFooter: string };

const IV_TYPES = ["Modal produktif", "Pelatihan", "Pendampingan"];
const PROG_TONE: Record<string, string> = { Aktif: "green", Draft: "gray", Selesai: "navy" };
const IND_TONE: Record<string, string> = { Aktif: "green", "Menunggu Validasi": "amber", Draft: "gray", Nonaktif: "red" };
const ROLE_LABEL: Record<string, string> = { manager: "Program Manager", admin: "Admin Institusi", field: "Petugas Lapangan" };
const ROLE_TONE: Record<string, string> = { manager: "blue", admin: "navy", field: "cyan" };
const pc = (v: number | null | undefined) => (v == null ? "–" : `${v}%`);
const fmtD = (iso: string | null) => (iso ? new Date(iso + "T00:00:00").toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" }) : "–");
const bar = (v: number | null, color = "#2563EB") => <div className="t-mini"><i><span style={{ width: `${Math.min(100, v ?? 0)}%`, background: color }} /></i>{pc(v)}</div>;

// ---------------- Dashboard admin ----------------
export function AdminDashboard() {
  const { user } = useData();
  const nav = useNav();
  const [programs] = useApi<Program[] | null>("/api/programs/manage", null);
  const [users] = useApi<User[] | null>("/api/users", null);
  const [ind] = useApi<{ rows: Indicator[] } | null>("/api/indicators", null);
  const [dq] = useApi<any>("/api/data-quality", null);
  const [audit] = useApi<{ rows: AuditRow[] } | null>("/api/audit?page=1", null);
  const today = new Date().toISOString().slice(0, 10);
  const attention = useMemo(() => {
    const out: { icon: any; tone: string; title: string; text: string; go: () => void }[] = [];
    for (const u of users || []) if (u.role === "field" && u.status !== "Aktif" && u.assigned > 0)
      out.push({ icon: "person", tone: "red", title: `${u.name} nonaktif, masih memegang ${u.assigned} mustahik`, text: "Alihkan ke petugas aktif agar monitoring tetap berjalan", go: () => nav.go("users") });
    const pending = (ind?.rows || []).filter((i) => i.status === "Menunggu Validasi").length;
    if (pending) out.push({ icon: "settings", tone: "amber", title: `${pending} indikator menunggu validasi`, text: "Indikator belum dihitung dalam skor program sampai divalidasi", go: () => nav.go("indicators") });
    if (dq?.summary.affected) out.push({ icon: "shield", tone: "amber", title: `${dq.summary.affected} mustahik dengan masalah kualitas data`, text: `Skor data bersih ${dq.summary.clean}%`, go: () => nav.go("quality") });
    for (const p of programs || []) {
      if (p.status === "Aktif" && p.end && p.end < today) out.push({ icon: "calendar", tone: "amber", title: `${p.name} melewati tanggal selesai`, text: `Berakhir ${fmtD(p.end)} · perbarui periode atau tandai selesai`, go: () => nav.go("program/" + p.id) });
      if ((p.usedPct ?? 0) >= 90) out.push({ icon: "chart", tone: "red", title: `Anggaran ${p.name} terserap ${p.usedPct}%`, text: `${rp(p.used, true)} dari ${rp(p.budget, true)}`, go: () => nav.go("program/" + p.id) });
    }
    return out;
  }, [users, ind, dq, programs]);
  const activeOfficers = (users || []).filter((u) => u.role === "field" && u.status === "Aktif").length;
  const total = (programs || []).reduce((a, p) => a + p.total, 0);

  return <>
    <div className="t-page-head"><div><h1>Selamat datang, {user?.name?.split(" ")[0]}</h1><p>Kelola program, indikator, pengguna, dan kualitas data institusi. {attention.length ? `${attention.length} hal perlu ditinjau.` : "Tidak ada hal mendesak."}</p></div>
      <div className="t-actions"><button className="t-btn t-btn-primary" onClick={() => nav.go("programs/new")}><Icon name="plus" size={16} /> Program baru</button></div></div>
    <div className="t-stats t-section">
      <StatCard label="Program aktif" value={programs ? programs.filter((p) => p.status === "Aktif").length : "–"} note={programs ? `${programs.length} program terdaftar` : ""} icon="chart" onClick={() => nav.go("programs")} />
      <StatCard label="Mustahik" value={programs ? fmtNum(total) : "–"} note={programs ? `${programs.reduce((a, p) => a + p.graduated, 0)} graduated` : ""} icon="users" tone="cyan" onClick={() => nav.go("beneficiaries")} />
      <StatCard label="Petugas aktif" value={users ? activeOfficers : "–"} note={users && activeOfficers ? `rata-rata ${Math.round(total / activeOfficers)} mustahik per petugas` : ""} icon="person" tone="green" onClick={() => nav.go("users")} />
      <StatCard label="Skor data bersih" value={dq ? pc(dq.summary.clean) : "–"} note={dq ? `${dq.summary.affected} mustahik perlu perbaikan data` : ""} icon="shield" tone={dq && dq.summary.clean >= 85 ? "green" : "amber"} onClick={() => nav.go("quality")} />
    </div>
    <div className="t-grid-2 t-section">
      <section className="t-card">
        <div className="t-card-head"><div><h2>Perlu Ditinjau</h2><p>Konfigurasi dan data yang memerlukan tindakan admin</p></div></div>
        {!users ? <Skeleton rows={4} /> : attention.length === 0 ? <Empty icon="check" title="Semua beres" text="Tidak ada konfigurasi yang perlu ditinjau." />
          : attention.map((a, i) => <button key={i} className="t-list-row" onClick={a.go}><span className={"t-" + a.tone}><Icon name={a.icon} size={16} /></span><div><b>{a.title}</b><p>{a.text}</p></div><Icon name="chevron" size={15} /></button>)}
      </section>
      <section className="t-card">
        <div className="t-card-head"><div><h2>Aktivitas Sistem Terbaru</h2><p>Jejak audit perubahan penting</p></div><button className="t-btn t-btn-sm" onClick={() => nav.go("audit")}>Audit log</button></div>
        {!audit ? <Skeleton rows={6} /> : audit.rows.slice(0, 7).map((r) => <div key={r.id} className="t-list-row"><Avatar name={r.actor} size={32} /><div><b>{r.actor} · <span style={{ fontWeight: 500 }}>{r.action}</span></b><p>{r.target}</p></div><em>{r.when}</em></div>)}
      </section>
    </div>
    <ProgramTable programs={programs} title="Ringkasan Program" />
    <IntelligencePanel limit={3} />
  </>;
}

// ---------------- Program Management ----------------
function ProgramTable({ programs, title, onEdit }: { programs: Program[] | null; title: string; onEdit?: (p: Program) => void }) {
  const nav = useNav();
  return <section className="t-card t-section">
    <div className="t-card-head"><div><h2>{title}</h2><p>Setiap program dihitung dari mustahiknya sendiri · klik baris untuk detail</p></div></div>
    {!programs ? <Skeleton rows={5} height={28} /> : programs.length === 0 ? <Empty icon="chart" title="Belum ada program" /> : <div className="t-table-wrap"><table className="t-table wrap-head">
      <thead><tr><th>Program</th><th>Status</th><th>Periode</th><th>Mustahik</th><th>Serapan anggaran</th><th>Monitoring tepat waktu</th><th>Pendapatan naik</th><th>Indeks indikator</th>{onEdit && <th></th>}</tr></thead>
      <tbody>{programs.map((p) => <tr key={p.id} onClick={() => nav.go("program/" + p.id)}>
        <td><b>{p.name}</b><small>{p.manager} · {p.officers.length} petugas</small></td>
        <td><Badge tone={PROG_TONE[p.status] || "gray"}>{p.status}</Badge></td>
        <td>{p.period}</td>
        <td>{p.total}<small>{p.active} aktif · {p.graduated} graduated</small></td>
        <td>{bar(p.usedPct, (p.usedPct ?? 0) >= 90 ? "#EF4444" : "#2563EB")}<small>{rp(p.used, true)} / {rp(p.budget, true)}</small></td>
        <td>{bar(p.monitoringPct, (p.monitoringPct ?? 0) >= 80 ? "#10B981" : "#F59E0B")}</td>
        <td>{pc(p.positivePct)}</td>
        <td><b>{p.index ?? "–"}</b>{p.index != null && <small>dari 100</small>}</td>
        {onEdit && <td onClick={(e) => e.stopPropagation()}><button className="t-btn t-btn-sm" onClick={() => onEdit(p)}>Ubah</button></td>}
      </tr>)}</tbody></table></div>}
  </section>;
}

export function ProgramsPage({ startNew = false }: { startNew?: boolean }) {
  const { user, version } = useData();
  const [programs, , error] = useApi<Program[] | null>("/api/programs/manage", null);
  const [edit, setEdit] = useState<Program | "new" | null>(startNew ? "new" : null);
  const [q, setQ] = useState(""), [status, setStatus] = useState("Semua Status");
  const admin = user?.role === "admin";
  const rows = (programs || []).filter((p) => (status === "Semua Status" || p.status === status) && (!q || `${p.name} ${p.manager} ${p.description || ""}`.toLowerCase().includes(q.toLowerCase())));
  const sum = (k: "budget" | "used") => (programs || []).reduce((a, p) => a + (p[k] || 0), 0);
  useEffect(() => { if (startNew && admin) setEdit("new"); }, [startNew, version]);
  return <>
    <div className="t-page-head"><div><h1>Program Management</h1><p>Program, periode, anggaran, jenis intervensi, penanggung jawab, dan kinerja setiap program.{admin ? "" : " Perubahan program dilakukan oleh admin institusi."}</p></div>
      {admin && <div className="t-actions"><button className="t-btn t-btn-primary" onClick={() => setEdit("new")}><Icon name="plus" size={16} /> Program baru</button></div>}</div>
    {error && <ErrorNote text={error} />}
    <div className="t-stats t-section">
      <StatCard label="Program aktif" value={programs ? programs.filter((p) => p.status === "Aktif").length : "–"} note={programs ? `${programs.length} total · ${programs.filter((p) => p.status === "Draft").length} draft` : ""} icon="chart" active={status === "Aktif"} onClick={() => setStatus(status === "Aktif" ? "Semua Status" : "Aktif")} />
      <StatCard label="Total anggaran" value={programs ? rp(sum("budget"), true) : "–"} note="Alokasi seluruh program" icon="report" tone="navy" />
      <StatCard label="Tersalurkan" value={programs ? rp(sum("used"), true) : "–"} note={programs && sum("budget") ? `${Math.round((sum("used") / sum("budget")) * 100)}% dari alokasi · dari nilai intervensi` : ""} icon="trend" tone="green" />
      <StatCard label="Mustahik" value={programs ? fmtNum(programs.reduce((a, p) => a + p.total, 0)) : "–"} note="Di seluruh program" icon="users" tone="cyan" />
    </div>
    <div className="t-toolbar t-section">
      <label className="t-search-inline"><Icon name="search" size={16} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari program atau manager..." /></label>
      <select className="t-select" value={status} onChange={(e) => setStatus(e.target.value)}><option>Semua Status</option><option>Aktif</option><option>Draft</option><option>Selesai</option></select>
    </div>
    <ProgramTable programs={programs ? rows : null} title={`Daftar Program (${rows.length})`} onEdit={admin ? setEdit : undefined} />
    {edit && <ProgramModal program={edit === "new" ? null : edit} close={() => setEdit(null)} />}
  </>;
}

function ProgramModal({ program, close }: { program: Program | null; close: () => void }) {
  const { refresh } = useData();
  const nav = useNav();
  const [managers] = useApi<User[] | null>("/api/users", null);
  const [f, setF] = useState({ name: program?.name || "", description: program?.description || "", objectives: program?.objectives || "", start: program?.start || new Date().toISOString().slice(0, 10),
    end: program?.end || `${new Date().getFullYear()}-12-31`, budget: program?.budget != null ? String(program.budget) : "", manager: program?.manager || "", interventionTypes: program?.interventionTypes || ["Modal produktif", "Pendampingan"], status: program?.status || "Aktif" });
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const set = (k: string, v: any) => setF((x) => ({ ...x, [k]: v }));
  const mgrs = (managers || []).filter((u) => u.role === "manager" && u.status === "Aktif");
  useEffect(() => { if (!f.manager && mgrs[0]) set("manager", mgrs[0].name); }, [managers]);
  const renamed = program && f.name.trim() !== program.name;
  const save = async () => {
    setBusy(true); setErr("");
    try {
      const body = { ...f, budget: f.budget.replace(/\D/g, "") };
      if (program) await api(`/api/programs/${program.id}`, { method: "PATCH", body });
      else { const r = await api<{ id: number }>("/api/programs", { method: "POST", body }); nav.go("program/" + r.id); }
      toast(program ? "Program diperbarui." : "Program baru dibuat."); refresh(); close();
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  return <Modal wide title={program ? `Ubah program · ${program.name}` : "Program baru"} subtitle="Perubahan tercatat di audit log." onClose={close}
    footer={<><button className="t-btn" onClick={close}>Batal</button><button className="t-btn t-btn-primary" disabled={busy} onClick={save}>{busy ? "Menyimpan..." : "Simpan program"}</button></>}>
    <div className="t-grid-2">
      <label className="t-field">Nama program <span className="req">*</span><input className="t-input" value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="Contoh: UMKM Berdaya 2027" /></label>
      <label className="t-field">Status<select className="t-select" value={f.status} onChange={(e) => set("status", e.target.value)}><option>Draft</option><option>Aktif</option><option>Selesai</option></select></label>
    </div>
    {renamed && <div className="t-info warn"><Icon name="alert" size={16} /><span>Nama baru juga diterapkan ke {program!.total} mustahik dan tugas tindak lanjut program ini.</span></div>}
    <label className="t-field">Deskripsi<textarea className="t-textarea" value={f.description} onChange={(e) => set("description", e.target.value)} placeholder="Sasaran penerima, jenis usaha, wilayah..." /></label>
    <label className="t-field">Tujuan program<textarea className="t-textarea" value={f.objectives} onChange={(e) => set("objectives", e.target.value)} placeholder="Contoh: pendapatan bersih naik ≥30% dalam 12 bulan" /></label>
    <div className="t-grid-3">
      <label className="t-field">Tanggal mulai <span className="req">*</span><input type="date" className="t-input" value={f.start} onChange={(e) => set("start", e.target.value)} /></label>
      <label className="t-field">Tanggal selesai <span className="req">*</span><input type="date" className="t-input" value={f.end} min={f.start} onChange={(e) => set("end", e.target.value)} /></label>
      <label className="t-field">Alokasi anggaran (Rp) <span className="req">*</span><input className="t-input" inputMode="numeric" value={f.budget ? Number(f.budget.replace(/\D/g, "") || 0).toLocaleString("id-ID") : ""} onChange={(e) => set("budget", e.target.value.replace(/\D/g, ""))} placeholder="0" /></label>
    </div>
    <div className="t-grid-2">
      <label className="t-field">Program manager <span className="req">*</span><select className="t-select" value={f.manager} onChange={(e) => set("manager", e.target.value)}>{mgrs.map((m) => <option key={m.id}>{m.name}</option>)}</select></label>
      <fieldset className="t-field t-checks"><legend>Jenis intervensi <span className="req">*</span></legend>
        {IV_TYPES.map((t) => <label key={t}><input type="checkbox" checked={f.interventionTypes.includes(t)} onChange={(e) => set("interventionTypes", e.target.checked ? [...f.interventionTypes, t] : f.interventionTypes.filter((x) => x !== t))} /> {t}</label>)}</fieldset>
    </div>
    {err && <p className="t-err" role="alert">{err}</p>}
  </Modal>;
}

type Detail = {
  program: Program; period: string; summary: Program;
  stages: { stage: string; n: number }[]; risks: { risk: string; n: number }[]; monitoring: { status: string; n: number }[];
  budget: { total: number | null; used: number; byType: { type: string; n: number; value: number }[]; perBeneficiary: number | null };
  trend: { label: string; positive: number | null; monitoring: number | null; n: number }[];
  officers: { name: string; active: number; monitoringPct: number | null; atRisk: number }[];
  indicators: { index: number | null; weightUsed: number; items: IndScore[] };
};
const RISK_COLOR: Record<string, string> = { Kritis: "#EF4444", Waspada: "#F59E0B", Perhatian: "#3B82F6", Aman: "#10B981" };
const MON_COLOR: Record<string, string> = { Terkini: "#10B981", "Jatuh tempo": "#F59E0B", Terlambat: "#EF4444", "Belum jadwal": "#94A3B8" };

export function ProgramDetailPage({ id }: { id: string }) {
  const { user, filters, setFilters } = useData();
  const nav = useNav();
  const [d, , error] = useApi<Detail | null>(`/api/programs/${id}/detail`, null);
  const [edit, setEdit] = useState(false);
  if (error) return <ErrorNote text={error} />;
  if (!d) return <Skeleton rows={10} height={30} />;
  const p = d.program, s = d.summary;
  const maxType = Math.max(1, ...d.budget.byType.map((b) => b.value));
  const sumN = (arr: { n: number }[]) => Math.max(1, arr.reduce((a, x) => a + x.n, 0));
  return <>
    <div className="t-page-head"><div>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}><h1>{p.name}</h1><Badge tone={PROG_TONE[p.status] || "gray"}>{p.status}</Badge></div>
      <p>{p.period} · {fmtD(p.start)} – {fmtD(p.end)} · Manager {p.manager} · {p.interventionTypes.join(", ")}</p></div>
      <div className="t-actions">
        <button className="t-btn" onClick={() => nav.listBen({ program: p.name })}><Icon name="users" size={16} /> Lihat mustahik</button>
        <button className="t-btn" onClick={() => { setFilters({ ...filters, program: p.name }); nav.go("reports"); }}><Icon name="report" size={16} /> Laporan dampak</button>
        {user?.role === "admin" && <button className="t-btn t-btn-primary" onClick={() => setEdit(true)}>Ubah program</button>}
      </div></div>
    {(p.description || p.objectives) && <div className="t-grid-2 t-section">
      <section className="t-card"><h3 className="t-h3">Deskripsi</h3><p className="t-muted">{p.description || "–"}</p></section>
      <section className="t-card"><h3 className="t-h3">Tujuan program</h3><p className="t-muted">{p.objectives || "–"}</p></section></div>}
    <div className="t-stats t-section">
      <StatCard label="Mustahik" value={s.total} note={`${s.active} aktif · ${s.graduated} graduated · ${s.candidates} kandidat`} icon="users" onClick={() => nav.listBen({ program: p.name })} />
      <StatCard label="Monitoring tepat waktu" value={pc(s.monitoringPct)} note={`${s.checkins} check-in dalam ${d.period}`} icon="clipboard" tone={(s.monitoringPct ?? 0) >= 80 ? "green" : "amber"} />
      <StatCard label="Pendapatan bersih naik" value={pc(s.positivePct)} note={s.netMedian == null ? "" : `median ${s.netMedian > 0 ? "+" : ""}${s.netMedian}% vs baseline`} icon="trend" tone="green" />
      <StatCard label="Serapan anggaran" value={pc(p.usedPct)} note={`${rp(d.budget.used, true)} dari ${rp(d.budget.total, true)}`} icon="report" tone={(p.usedPct ?? 0) >= 90 ? "red" : "navy"} />
    </div>
    <div className="t-grid-2 t-section">
      <section className="t-card">
        <div className="t-card-head"><div><h2>Tren Kinerja</h2><p>% mustahik aktif dengan pendapatan bersih di atas baseline, per akhir bulan</p></div></div>
        <LineChart height={200} points={d.trend.map((t) => ({ label: t.label, value: t.positive, n: t.n }))} format={(v) => String(Math.round(v))} unit="%" color="#10B981" />
      </section>
      <section className="t-card">
        <div className="t-card-head"><div><h2>Kelengkapan Monitoring</h2><p>% mustahik jatuh tempo yang dikunjungi ≤ 30 hari, per akhir bulan</p></div></div>
        <LineChart height={200} points={d.trend.map((t) => ({ label: t.label, value: t.monitoring, n: t.n }))} format={(v) => String(Math.round(v))} unit="%" color="#2563EB" />
      </section>
    </div>
    <div className="t-grid-3 t-section">
      <section className="t-card"><div className="t-card-head"><div><h2>Tahap Pertumbuhan</h2><p>Sebaran mustahik</p></div></div>
        {d.stages.map((x) => <div key={x.stage} className="t-hbar"><span>{x.stage}</span><i><span style={{ width: `${(x.n / sumN(d.stages)) * 100}%`, background: STAGE_COLOR[x.stage] }} /></i><b>{x.n}</b></div>)}</section>
      <section className="t-card"><div className="t-card-head"><div><h2>Risiko</h2><p>Mustahik aktif per tingkat</p></div></div>
        {d.risks.map((x) => <div key={x.risk} className="t-hbar"><span><Badge tone={RISK_TONE[x.risk]}>{x.risk}</Badge></span><i><span style={{ width: `${(x.n / sumN(d.risks)) * 100}%`, background: RISK_COLOR[x.risk] }} /></i><b>{x.n}</b></div>)}</section>
      <section className="t-card"><div className="t-card-head"><div><h2>Status Monitoring</h2><p>Jadwal kunjungan saat ini</p></div></div>
        {d.monitoring.map((x) => <div key={x.status} className="t-hbar"><span>{x.status}</span><i><span style={{ width: `${(x.n / sumN(d.monitoring)) * 100}%`, background: MON_COLOR[x.status] }} /></i><b>{x.n}</b></div>)}</section>
    </div>
    <div className="t-grid-2 t-section">
      <section className="t-card">
        <div className="t-card-head"><div><h2>Pemanfaatan Anggaran</h2><p>Dari nilai intervensi tercatat · rata-rata {rp(d.budget.perBeneficiary, true)} per mustahik</p></div></div>
        <div className="t-budget"><div><span>Tersalurkan</span><b>{rp(d.budget.used)}</b></div><div><span>Alokasi</span><b>{rp(d.budget.total)}</b></div><div><span>Sisa</span><b>{d.budget.total == null ? "–" : rp(Math.max(0, d.budget.total - d.budget.used))}</b></div></div>
        <div className="t-sbar" style={{ margin: "12px 0 16px" }}><span style={{ width: `${Math.min(100, p.usedPct ?? 0)}%`, background: (p.usedPct ?? 0) >= 90 ? "#EF4444" : "#2563EB" }}>{pc(p.usedPct)}</span></div>
        {d.budget.byType.length === 0 ? <p className="t-meta">Belum ada intervensi bernilai.</p> : d.budget.byType.map((b) => <div key={b.type} className="t-hbar"><span>{b.type}<small>{b.n} intervensi</small></span><i><span style={{ width: `${(b.value / maxType) * 100}%`, background: "#2563EB" }} /></i><b style={{ minWidth: 70 }}>{rp(b.value, true)}</b></div>)}
      </section>
      <section className="t-card">
        <div className="t-card-head"><div><h2>Petugas Lapangan</h2><p>{d.officers.length} petugas mendampingi program ini</p></div></div>
        {d.officers.length === 0 ? <p className="t-meta">Belum ada petugas.</p> : <div className="t-table-wrap"><table className="t-table"><thead><tr><th>Petugas</th><th>Aktif</th><th>Monitoring</th><th>Berisiko</th></tr></thead>
          <tbody>{d.officers.map((o) => <tr key={o.name} style={{ cursor: "default" }}><td><b>{o.name}</b></td><td>{o.active}</td><td>{bar(o.monitoringPct, (o.monitoringPct ?? 0) >= 80 ? "#10B981" : "#F59E0B")}</td><td>{o.atRisk}</td></tr>)}</tbody></table></div>}
      </section>
    </div>
    <IndicatorScoreCard scores={d.indicators} />
    {edit && <ProgramModal program={p} close={() => setEdit(false)} />}
  </>;
}

function IndicatorScoreCard({ scores }: { scores: { index: number | null; weightUsed: number; items: IndScore[] } }) {
  const nav = useNav();
  const used = scores.items.filter((i) => i.score != null && i.weight > 0);
  return <section className="t-card t-section">
    <div className="t-card-head"><div><h2>Indeks Indikator Program</h2><p>Rata-rata berbobot dari indikator aktif · skor indikator = % mustahik aktif yang mencapai target metode skornya</p></div>
      <button className="t-btn t-btn-sm" onClick={() => nav.go("indicators")}>Indicator Settings</button></div>
    <div className="t-index">
      <div className="t-index-ring" style={{ background: `conic-gradient(#2563EB 0 ${scores.index ?? 0}%, #E8EDF5 ${scores.index ?? 0}% 100%)` }}><div><strong>{scores.index ?? "–"}</strong><span>dari 100</span></div></div>
      <div className="t-index-list">{used.map((i) => <div key={i.id} className="t-hbar"><span>{i.name}<small>bobot {i.weight} · {i.scoring.toLowerCase()} · n={i.n}</small></span><i><span style={{ width: `${i.score}%`, background: "#2563EB" }} /></i><b>{i.score}%</b></div>)}
        <p className="t-meta">{scores.items.length - used.length} indikator lain tidak dihitung (draft, menunggu validasi, bobot 0, atau belum terhubung ke formulir).</p></div>
    </div>
  </section>;
}

// ---------------- Indicator Settings ----------------
const CAT_ICON: Record<string, any> = { Ekonomi: "trend", "Ketahanan Rumah Tangga": "home", "Pengembangan Usaha": "chart", Syariah: "shield" };
export function IndicatorsPage() {
  const { user } = useData();
  const [d, , error] = useApi<{ rows: Indicator[]; scores: { index: number | null; weightUsed: number; items: IndScore[] }; metrics: Record<string, string>; scoring: string[]; categories: string[]; statuses: string[] } | null>("/api/indicators", null);
  const [edit, setEdit] = useState<Indicator | "new" | null>(null);
  const [status, setStatus] = useState("Semua");
  const { refresh } = useData();
  const admin = user?.role === "admin";
  const scoreOf = new Map((d?.scores.items || []).map((s) => [s.id, s]));
  const quick = async (i: Indicator, next: string) => {
    try { await api(`/api/indicators/${i.id}`, { method: "PATCH", body: { status: next } }); toast(`${i.name}: status ${next}.`); refresh(); } catch (e: any) { toast(e.message, "error"); }
  };
  const rows = (d?.rows || []).filter((r) => status === "Semua" || r.status === status);
  const activeWeight = (d?.rows || []).filter((r) => r.status === "Aktif").reduce((a, r) => a + (r.weight || 0), 0);
  return <>
    <div className="t-page-head"><div><h1>Indicator Settings</h1><p>Kerangka pengukuran yang dapat dikonfigurasi: kategori, tipe data, satuan, frekuensi, metode skor, bobot, dan rentang nilai.</p></div>
      {admin && <div className="t-actions"><button className="t-btn t-btn-primary" onClick={() => setEdit("new")}><Icon name="plus" size={16} /> Indikator baru</button></div>}</div>
    {error && <ErrorNote text={error} />}
    <section className="t-card t-section t-explain">
      <div><h2>Bagaimana indikator memengaruhi asesmen?</h2>
        <ol>
          <li><b>Hanya indikator berstatus Aktif</b> yang dihitung. Indikator baru masuk sebagai Draft atau Menunggu Validasi dan baru dipakai setelah divalidasi admin.</li>
          <li><b>Skor indikator</b> = % mustahik aktif yang mencapai target sesuai metode skor (naik/turun dari baseline, kategori target, atau dalam rentang min–maks).</li>
          <li><b>Indeks Indikator Program</b> = rata-rata skor berbobot. Bobot dinormalisasi otomatis, jadi total tidak harus 100. Indeks tampil di setiap halaman detail program.</li>
          <li>Indikator yang belum terhubung ke formulir check-in/baseline tetap tercatat sebagai kerangka, tetapi belum memberi skor.</li>
          <li><b>Rekomendasi graduasi</b> memakai 5 kriteria tetap yang ditampilkan di Graduation Status; keputusan akhir selalu oleh manajer.</li>
        </ol></div>
      <div className="t-index-ring big" style={{ background: `conic-gradient(#2563EB 0 ${d?.scores.index ?? 0}%, #E8EDF5 ${d?.scores.index ?? 0}% 100%)` }}><div><strong>{d?.scores.index ?? "–"}</strong><span>Indeks institusi</span></div></div>
    </section>
    <div className="t-toolbar t-section">
      <div className="t-chips">{["Semua", ...(d?.statuses || [])].map((s) => <button key={s} className={status === s ? "active" : ""} onClick={() => setStatus(s)}>{s} <em>{s === "Semua" ? d?.rows.length ?? 0 : (d?.rows || []).filter((r) => r.status === s).length}</em></button>)}</div>
      <span className="t-meta" style={{ marginLeft: "auto" }}>Total bobot indikator aktif: <b>{activeWeight}</b></span>
    </div>
    {!d ? <Skeleton rows={8} height={30} /> : d.categories.map((cat) => {
      const list = rows.filter((r) => r.category === cat);
      if (!list.length) return null;
      return <section key={cat} className="t-card t-section">
        <div className="t-card-head"><div><h2><Icon name={CAT_ICON[cat] || "chart"} size={17} /> {cat}</h2><p>{list.length} indikator · {list.filter((r) => r.status === "Aktif").length} aktif</p></div></div>
        <div className="t-table-wrap"><table className="t-table wrap-head">
          <thead><tr><th>Indikator</th><th>Tipe & satuan</th><th>Frekuensi</th><th>Metode skor</th><th>Bobot</th><th>Rentang</th><th>Sumber data</th><th>Skor saat ini</th><th>Status</th>{admin && <th></th>}</tr></thead>
          <tbody>{list.map((i) => { const sc = scoreOf.get(i.id); return <tr key={i.id} style={{ cursor: admin ? "pointer" : "default" }} onClick={() => admin && setEdit(i)}>
            <td className="wrap" style={{ minWidth: 200 }}><b>{i.name}</b><small>{i.description || "–"}</small></td>
            <td>{i.data_type || "–"}<small>{i.unit}</small></td><td>{i.frequency}</td><td className="wrap">{i.scoring || "–"}</td><td><b>{i.weight ?? 0}</b></td>
            <td>{i.min_value == null && i.max_value == null ? "–" : `${i.min_value ?? "…"} – ${i.max_value ?? "…"}`}</td>
            <td className="wrap">{i.metric_key ? d.metrics[i.metric_key] : <span className="t-meta">Belum terhubung</span>}</td>
            <td>{sc?.score != null ? bar(sc.score) : <small className="t-meta">{sc?.note || "–"}</small>}</td>
            <td><Badge tone={IND_TONE[i.status]}>{i.status}</Badge><small>{i.updated_by ? `${i.updated_by}` : ""}</small></td>
            {admin && <td onClick={(e) => e.stopPropagation()} style={{ textAlign: "right" }}>
              {i.status === "Menunggu Validasi" && <button className="t-btn t-btn-sm t-btn-primary" onClick={() => quick(i, "Aktif")}>Validasi</button>}
              {i.status === "Aktif" && <button className="t-btn t-btn-sm" onClick={() => quick(i, "Nonaktif")}>Nonaktifkan</button>}
              {(i.status === "Nonaktif" || i.status === "Draft") && <button className="t-btn t-btn-sm" onClick={() => quick(i, i.status === "Draft" ? "Menunggu Validasi" : "Aktif")}>{i.status === "Draft" ? "Ajukan validasi" : "Aktifkan"}</button>}
            </td>}
          </tr>; })}</tbody></table></div>
      </section>;
    })}
    {edit && d && <IndicatorModal ind={edit === "new" ? null : edit} meta={d} close={() => setEdit(null)} />}
  </>;
}

function IndicatorModal({ ind, meta, close }: { ind: Indicator | null; meta: { metrics: Record<string, string>; scoring: string[]; categories: string[]; statuses: string[] }; close: () => void }) {
  const { refresh, programs } = useData();
  const [f, setF] = useState({ name: ind?.name || "", category: ind?.category || "Ekonomi", description: ind?.description || "", dataType: ind?.data_type || "Angka", unit: ind?.unit || "Rupiah",
    frequency: ind?.frequency || "Bulanan", scoring: ind?.scoring || "Naik dari baseline", weight: String(ind?.weight ?? 0), min: ind?.min_value ?? "", max: ind?.max_value ?? "",
    metric: ind?.metric_key || "", status: ind?.status || "Draft", group: ind?.group_name || "Semua program" });
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const set = (k: string, v: any) => setF((x) => ({ ...x, [k]: v }));
  const save = async () => {
    setBusy(true); setErr("");
    try { await api(ind ? `/api/indicators/${ind.id}` : "/api/indicators", { method: ind ? "PATCH" : "POST", body: f }); toast(ind ? "Indikator diperbarui." : "Indikator ditambahkan."); refresh(); close(); }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  return <Modal wide title={ind ? `Ubah indikator · ${ind.name}` : "Indikator baru"} subtitle="Indikator hanya dihitung setelah berstatus Aktif. Setiap perubahan tercatat di audit log." onClose={close}
    footer={<><button className="t-btn" onClick={close}>Batal</button><button className="t-btn t-btn-primary" disabled={busy} onClick={save}>{busy ? "Menyimpan..." : "Simpan indikator"}</button></>}>
    <div className="t-grid-2">
      <label className="t-field">Nama indikator <span className="req">*</span><input className="t-input" value={f.name} onChange={(e) => set("name", e.target.value)} /></label>
      <label className="t-field">Kategori / dimensi<select className="t-select" value={f.category} onChange={(e) => set("category", e.target.value)}>{meta.categories.map((c) => <option key={c}>{c}</option>)}</select></label>
    </div>
    <label className="t-field">Deskripsi<textarea className="t-textarea" value={f.description} onChange={(e) => set("description", e.target.value)} placeholder="Apa yang diukur dan bagaimana petugas mengumpulkannya" /></label>
    <div className="t-grid-3">
      <label className="t-field">Tipe data<select className="t-select" value={f.dataType} onChange={(e) => set("dataType", e.target.value)}>{["Angka", "Pilihan", "Ya/Tidak", "Skala 1–5", "Konfigurasi"].map((x) => <option key={x}>{x}</option>)}</select></label>
      <label className="t-field">Satuan<input className="t-input" value={f.unit} onChange={(e) => set("unit", e.target.value)} placeholder="Rupiah, orang, skor..." /></label>
      <label className="t-field">Frekuensi<select className="t-select" value={f.frequency} onChange={(e) => set("frequency", e.target.value)}>{["Bulanan", "Triwulanan", "Semesteran", "Tahunan"].map((x) => <option key={x}>{x}</option>)}</select></label>
      <label className="t-field">Metode skor<select className="t-select" value={f.scoring} onChange={(e) => set("scoring", e.target.value)}>{meta.scoring.map((x) => <option key={x}>{x}</option>)}</select></label>
      <label className="t-field">Bobot (0–100)<input className="t-input" type="number" min={0} max={100} value={f.weight} onChange={(e) => set("weight", e.target.value)} /><small>0 = dicatat, tidak masuk indeks</small></label>
      <label className="t-field">Sumber data<select className="t-select" value={f.metric} onChange={(e) => set("metric", e.target.value)}><option value="">Belum terhubung</option>{Object.entries(meta.metrics).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      <label className="t-field">Nilai minimum<input className="t-input" type="number" value={f.min} onChange={(e) => set("min", e.target.value)} /></label>
      <label className="t-field">Nilai maksimum<input className="t-input" type="number" value={f.max} onChange={(e) => set("max", e.target.value)} /></label>
      <label className="t-field">Status<select className="t-select" value={f.status} onChange={(e) => set("status", e.target.value)}>{meta.statuses.map((x) => <option key={x}>{x}</option>)}</select></label>
    </div>
    <label className="t-field">Berlaku untuk<select className="t-select" value={f.group} onChange={(e) => set("group", e.target.value)}><option>Semua program</option>{programs.map((p) => <option key={p}>{p}</option>)}</select></label>
    {err && <p className="t-err" role="alert">{err}</p>}
  </Modal>;
}

// ---------------- User Management ----------------
export function UsersPage() {
  const { programs } = useData();
  const [users, , error] = useApi<User[] | null>("/api/users", null);
  const [q, setQ] = useState(""), [role, setRole] = useState("Semua Peran"), [status, setStatus] = useState("Semua Status");
  const [edit, setEdit] = useState<User | "new" | null>(null);
  const [move, setMove] = useState<User | null>(null);
  const [reset, setReset] = useState<User | null>(null), [temp, setTemp] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const rows = (users || []).filter((u) => (role === "Semua Peran" || ROLE_LABEL[u.role] === role) && (status === "Semua Status" || u.status === status)
    && (!q || `${u.name} ${u.email} ${u.title}`.toLowerCase().includes(q.toLowerCase())));
  const doReset = async () => { if (!reset) return; setBusy(true); try { const r = await api<{ temporary: string }>(`/api/users/${reset.id}/reset-password`, { method: "POST" }); setTemp(r.temporary); } catch (e: any) { toast(e.message, "error"); setReset(null); } finally { setBusy(false); } };
  const stranded = (users || []).filter((u) => u.role === "field" && u.status !== "Aktif" && u.assigned > 0);
  return <>
    <div className="t-page-head"><div><h1>User Management</h1><p>Kelola akun staf, peran, akses program, dan pengalihan mustahik antar petugas.</p></div>
      <div className="t-actions"><button className="t-btn t-btn-primary" onClick={() => setEdit("new")}><Icon name="plus" size={16} /> Pengguna baru</button></div></div>
    {error && <ErrorNote text={error} />}
    {stranded.map((u) => <div key={u.id} className="t-info warn t-section"><Icon name="alert" size={16} /><span><b>{u.name}</b> berstatus nonaktif tetapi masih tercatat mendampingi {u.assigned} mustahik. Monitoring mereka tidak akan berjalan.</span>
      <button className="t-btn t-btn-sm t-btn-primary" style={{ marginLeft: "auto" }} onClick={() => setMove(u)}>Alihkan mustahik</button></div>)}
    <div className="t-stats t-section">
      {(["manager", "admin", "field"] as const).map((r) => <StatCard key={r} label={ROLE_LABEL[r]} value={users ? users.filter((u) => u.role === r && u.status === "Aktif").length : "–"} note={users ? `${users.filter((u) => u.role === r && u.status !== "Aktif").length} nonaktif` : ""} icon={r === "field" ? "clipboard" : r === "admin" ? "settings" : "chart"} tone={ROLE_TONE[r]} active={role === ROLE_LABEL[r]} onClick={() => setRole(role === ROLE_LABEL[r] ? "Semua Peran" : ROLE_LABEL[r])} />)}
      <StatCard label="Akun nonaktif" value={users ? users.filter((u) => u.status !== "Aktif").length : "–"} note="Tidak dapat masuk ke sistem" icon="person" tone="gray" active={status === "Nonaktif"} onClick={() => setStatus(status === "Nonaktif" ? "Semua Status" : "Nonaktif")} />
    </div>
    <section className="t-card">
      <div className="t-toolbar" style={{ marginBottom: 12 }}>
        <label className="t-search-inline"><Icon name="search" size={16} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nama, email, atau jabatan..." /></label>
        <select className="t-select" value={role} onChange={(e) => setRole(e.target.value)}><option>Semua Peran</option>{Object.values(ROLE_LABEL).map((r) => <option key={r}>{r}</option>)}</select>
        <select className="t-select" value={status} onChange={(e) => setStatus(e.target.value)}><option>Semua Status</option><option>Aktif</option><option>Nonaktif</option></select>
      </div>
      {!users ? <Skeleton rows={6} /> : <div className="t-table-wrap"><table className="t-table wrap-head">
        <thead><tr><th>Pengguna</th><th>Peran</th><th>Akses program</th><th>Mustahik didampingi</th><th>Tugas aktif</th><th>Aktivitas terakhir</th><th>Status</th><th></th></tr></thead>
        <tbody>{rows.map((u) => <tr key={u.id} style={{ cursor: "default" }}>
          <td><div style={{ display: "flex", gap: 10, alignItems: "center" }}><Avatar name={u.name} size={34} /><div><b>{u.name}{u.self && <em className="t-you">Anda</em>}</b><small>{u.email}</small></div></div></td>
          <td><Badge tone={ROLE_TONE[u.role]} dot={false}>{ROLE_LABEL[u.role]}</Badge><small>{u.title}</small></td>
          <td className="wrap" style={{ maxWidth: 200 }}>{u.program_access}</td>
          <td>{u.role === "field" ? <b style={u.status !== "Aktif" && u.assigned ? { color: "#B91C1C" } : undefined}>{u.assigned}</b> : "–"}</td>
          <td>{u.role === "field" ? u.openTasks : "–"}</td>
          <td>{u.lastActive || <span className="t-meta">Belum pernah</span>}</td>
          <td><Badge tone={u.status === "Aktif" ? "green" : "gray"}>{u.status}</Badge></td>
          <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
            <button className="t-btn t-btn-sm" onClick={() => setEdit(u)}>Ubah</button>{" "}
            {u.role === "field" && u.assigned > 0 && <><button className="t-btn t-btn-sm" onClick={() => setMove(u)}>Alihkan</button>{" "}</>}
            {!u.self && <button className="t-btn t-btn-sm t-btn-ghost" onClick={() => { setTemp(null); setReset(u); }}>Reset sandi</button>}
          </td></tr>)}</tbody></table></div>}
    </section>
    {edit && <UserModal user={edit === "new" ? null : edit} programs={programs} users={users || []} close={() => setEdit(null)} />}
    {move && <ReassignModal from={move} users={users || []} close={() => setMove(null)} />}
    {reset && (temp ? <Modal title="Kata sandi sementara" subtitle={`Untuk ${reset.name}`} onClose={() => { setReset(null); setTemp(null); }}
        footer={<button className="t-btn t-btn-primary" onClick={() => { setReset(null); setTemp(null); }}>Selesai</button>}>
        <div className="t-info"><Icon name="shield" size={16} /><span>Sampaikan kata sandi ini langsung ke pengguna. Kata sandi hanya ditampilkan sekali dan sebaiknya segera diganti melalui menu Pengaturan.</span></div>
        <div className="t-temp-pw"><code>{temp}</code><button className="t-btn t-btn-sm" onClick={() => navigator.clipboard?.writeText(temp).then(() => toast("Disalin."))}>Salin</button></div>
      </Modal>
      : <Confirm title={`Reset kata sandi ${reset.name}?`} text="Kata sandi lama langsung tidak berlaku. Sistem membuat kata sandi sementara yang hanya ditampilkan sekali." confirmLabel="Reset kata sandi" danger busy={busy} onConfirm={doReset} onClose={() => setReset(null)} />)}
  </>;
}

function UserModal({ user, programs, users, close }: { user: User | null; programs: string[]; users: User[]; close: () => void }) {
  const { refresh } = useData();
  const all = !user || /^semua/i.test(user.program_access);
  const [f, setF] = useState({ name: user?.name || "", email: user?.email || "", role: user?.role || "field", title: user?.title || "", status: user?.status || "Aktif", password: "",
    allPrograms: all, programs: all ? [] as string[] : programs.filter((p) => user!.program_access.includes(p)), reassignTo: "" });
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const set = (k: string, v: any) => setF((x) => ({ ...x, [k]: v }));
  const needsMove = user && user.role === "field" && user.assigned > 0 && user.status === "Aktif" && (f.status !== "Aktif" || f.role !== "field");
  const others = users.filter((u) => u.role === "field" && u.status === "Aktif" && u.id !== user?.id);
  const save = async () => {
    setBusy(true); setErr("");
    const programAccess = f.allPrograms ? "Semua program" : f.programs.join(", ") || "-";
    try {
      if (user) await api(`/api/users/${user.id}`, { method: "PATCH", body: { role: f.role, title: f.title, status: f.status, programAccess, reassignTo: needsMove ? f.reassignTo : undefined } });
      else await api("/api/users", { method: "POST", body: { name: f.name, email: f.email, role: f.role, title: f.title, programAccess, password: f.password } });
      toast(user ? "Pengguna diperbarui." : "Pengguna baru ditambahkan."); refresh(); close();
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  return <Modal wide title={user ? `Ubah pengguna · ${user.name}` : "Pengguna baru"} subtitle="Perubahan peran dan status tercatat di audit log." onClose={close}
    footer={<><button className="t-btn" onClick={close}>Batal</button><button className="t-btn t-btn-primary" disabled={busy || (!!needsMove && !f.reassignTo)} onClick={save}>{busy ? "Menyimpan..." : "Simpan"}</button></>}>
    <div className="t-grid-2">
      <label className="t-field">Nama lengkap <span className="req">*</span><input className="t-input" value={f.name} disabled={!!user} onChange={(e) => set("name", e.target.value)} />{user && <small>Nama dipakai sebagai identitas petugas di data, tidak dapat diubah di sini.</small>}</label>
      <label className="t-field">Email <span className="req">*</span><input className="t-input" type="email" value={f.email} disabled={!!user} onChange={(e) => set("email", e.target.value)} /></label>
      <label className="t-field">Peran<select className="t-select" value={f.role} disabled={user?.self} onChange={(e) => set("role", e.target.value)}>{Object.entries(ROLE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      <label className="t-field">Jabatan<input className="t-input" value={f.title} onChange={(e) => set("title", e.target.value)} placeholder={ROLE_LABEL[f.role]} /></label>
      {user && <label className="t-field">Status akun<select className="t-select" value={f.status} disabled={user.self} onChange={(e) => set("status", e.target.value)}><option>Aktif</option><option>Nonaktif</option></select>{user.self && <small>Anda tidak dapat menonaktifkan akun sendiri.</small>}</label>}
      {!user && <label className="t-field">Kata sandi awal <span className="req">*</span><input className="t-input" type="password" autoComplete="new-password" value={f.password} onChange={(e) => set("password", e.target.value)} /><small>Minimal 8 karakter. Minta pengguna menggantinya setelah masuk.</small></label>}
    </div>
    <fieldset className="t-field t-checks"><legend>Akses program</legend>
      <label><input type="checkbox" checked={f.allPrograms} onChange={(e) => set("allPrograms", e.target.checked)} /> Semua program</label>
      {!f.allPrograms && programs.map((p) => <label key={p}><input type="checkbox" checked={f.programs.includes(p)} onChange={(e) => set("programs", e.target.checked ? [...f.programs, p] : f.programs.filter((x) => x !== p))} /> {p}</label>)}
    </fieldset>
    {needsMove && <div className="t-info warn"><Icon name="alert" size={16} /><div><b>{user!.name} masih mendampingi {user!.assigned} mustahik.</b> Pilih petugas pengganti; mustahik dan tugas aktifnya akan dialihkan.
      <select className="t-select" style={{ marginTop: 8, width: "100%" }} value={f.reassignTo} onChange={(e) => set("reassignTo", e.target.value)}><option value="">Pilih petugas pengganti...</option>{others.map((o) => <option key={o.id}>{o.name}</option>)}</select></div></div>}
    {err && <p className="t-err" role="alert">{err}</p>}
  </Modal>;
}

function ReassignModal({ from, users, close }: { from: User; users: User[]; close: () => void }) {
  const { refresh } = useData();
  const others = users.filter((u) => u.role === "field" && u.status === "Aktif" && u.id !== from.id);
  const [to, setTo] = useState(""), [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try { const r = await api<{ moved: number }>(`/api/users/${from.id}`, { method: "PATCH", body: { reassignTo: to } }); toast(`${r.moved} mustahik dialihkan ke ${to}.`); refresh(); close(); }
    catch (e: any) { toast(e.message, "error"); } finally { setBusy(false); }
  };
  return <Confirm title={`Alihkan mustahik dari ${from.name}`} text={`${from.assigned} mustahik dan ${from.openTasks} tugas aktif akan dipindahkan ke petugas yang dipilih. Riwayat check-in lama tetap atas nama ${from.name}.`}
    confirmLabel="Alihkan sekarang" disabled={!to} busy={busy} onConfirm={go} onClose={close}>
    <label className="t-field" style={{ marginTop: 12 }}>Petugas pengganti<select className="t-select" value={to} onChange={(e) => setTo(e.target.value)}><option value="">Pilih petugas...</option>{others.map((o) => <option key={o.id} value={o.name}>{o.name} · {o.assigned} mustahik saat ini</option>)}</select></label>
  </Confirm>;
}

// ---------------- Audit Log ----------------
export function AuditPage() {
  const [f, setF] = useState({ q: "", actor: "", action: "", status: "", from: "", to: "" });
  const [page, setPage] = useState(1);
  const [qDebounced, setQD] = useState("");
  useEffect(() => { const t = setTimeout(() => setQD(f.q), 300); return () => clearTimeout(t); }, [f.q]);
  const qs = new URLSearchParams(Object.entries({ ...f, q: qDebounced, page: String(page) }).filter(([, v]) => v) as [string, string][]).toString();
  const [d, loading, error] = useApi<{ total: number; page: number; pages: number; rows: AuditRow[]; actors: string[]; actions: string[] } | null>(`/api/audit?${qs}`, null);
  const set = (k: string, v: string) => { setF((x) => ({ ...x, [k]: v })); setPage(1); };
  const [busy, setBusy] = useState("");
  const exp = async (k: "pdf" | "xlsx") => { setBusy(k); try { if (k === "pdf") await downloadPdf("audit"); else await downloadExcel("audit"); toast("Audit log diekspor."); } catch (e: any) { toast(e.message, "error"); } finally { setBusy(""); } };
  const filtered = Object.values(f).some(Boolean);
  return <>
    <div className="t-page-head"><div><h1>Audit Log</h1><p>Jejak permanen aktivitas dan perubahan penting. Log tidak dapat diubah atau dihapus dari aplikasi.</p></div>
      <div className="t-actions"><button className="t-btn" disabled={!!busy} onClick={() => exp("xlsx")}><Icon name="report" size={16} /> {busy === "xlsx" ? "Menyiapkan..." : "Excel"}</button><button className="t-btn" disabled={!!busy} onClick={() => exp("pdf")}><Icon name="download" size={16} /> {busy === "pdf" ? "Menyiapkan..." : "PDF"}</button></div></div>
    {error && <ErrorNote text={error} />}
    <section className="t-card">
      <div className="t-toolbar t-audit-filters" style={{ marginBottom: 12 }}>
        <label className="t-search-inline"><Icon name="search" size={16} /><input value={f.q} onChange={(e) => set("q", e.target.value)} placeholder="Cari pengguna, aktivitas, atau data..." /></label>
        <select className="t-select" value={f.actor} onChange={(e) => set("actor", e.target.value)}><option value="">Semua pengguna</option>{(d?.actors || []).map((a) => <option key={a}>{a}</option>)}</select>
        <select className="t-select" value={f.action} onChange={(e) => set("action", e.target.value)}><option value="">Semua aktivitas</option>{(d?.actions || []).map((a) => <option key={a}>{a}</option>)}</select>
        <select className="t-select" value={f.status} onChange={(e) => set("status", e.target.value)}><option value="">Semua status</option><option>Berhasil</option><option>Review</option><option>Gagal</option></select>
        <label className="t-date"><span>Dari</span><input type="date" className="t-input" value={f.from} onChange={(e) => set("from", e.target.value)} /></label>
        <label className="t-date"><span>Sampai</span><input type="date" className="t-input" value={f.to} onChange={(e) => set("to", e.target.value)} /></label>
        {filtered && <button className="t-btn t-btn-ghost" onClick={() => { setF({ q: "", actor: "", action: "", status: "", from: "", to: "" }); setPage(1); }}>Reset filter</button>}
      </div>
      {!d ? <Skeleton rows={8} /> : d.rows.length === 0 ? <Empty icon="shield" title="Tidak ada aktivitas" text="Coba ubah filter pencarian." /> : <>
        <div className="t-table-wrap" style={{ opacity: loading ? 0.6 : 1 }}><table className="t-table">
          <thead><tr><th>Waktu</th><th>Pengguna</th><th>Aktivitas</th><th>Data terdampak</th><th>Status</th></tr></thead>
          <tbody>{d.rows.map((r) => <tr key={r.id} style={{ cursor: "default" }}>
            <td>{r.when}<small>{new Date(r.iso).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })}</small></td>
            <td><div style={{ display: "flex", gap: 8, alignItems: "center" }}><Avatar name={r.actor} size={28} /><b>{r.actor}</b></div></td>
            <td>{r.action}</td><td className="wrap" style={{ maxWidth: 380 }}>{r.target}</td>
            <td><Badge tone={r.status === "Berhasil" ? "green" : r.status === "Review" ? "amber" : "red"}>{r.status}</Badge></td></tr>)}</tbody></table></div>
        <div className="t-pager"><span>{fmtNum(d.total)} aktivitas · halaman {d.page} dari {d.pages}</span><div>
          <button className="t-btn t-btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Sebelumnya</button>
          <button className="t-btn t-btn-sm" disabled={page >= d.pages} onClick={() => setPage(page + 1)}>Berikutnya</button></div></div>
      </>}
    </section>
  </>;
}

// ---------------- Settings ----------------
export const PREFS_KEY = "tumbuh_prefs";
export function loadPrefs(): Filters { try { const p = JSON.parse(localStorage.getItem(PREFS_KEY) || "null"); if (p && typeof p.months === "number" && typeof p.program === "string") return p; } catch {} return { program: "Semua Program", months: 6 }; }

export function SettingsPage({ beneficiary = false, settings, onSettings }: { beneficiary?: boolean; settings?: Settings | null; onSettings?: (s: Settings) => void }) {
  const { user, setUser, programs, setFilters, logout } = useData();
  const admin = user?.role === "admin";
  const [name, setName] = useState(user?.name || "");
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [prefs, setPrefs] = useState<Filters>(loadPrefs());
  const [inst, setInst] = useState<Settings | null>(settings || null);
  useEffect(() => { if (settings) setInst(settings); }, [settings]);
  const [busy, setBusy] = useState("");
  const run = async (k: string, fn: () => Promise<void>) => { setBusy(k); try { await fn(); } catch (e: any) { toast(e.message, "error"); } finally { setBusy(""); } };
  const saveProfile = (e: React.FormEvent) => { e.preventDefault(); run("profile", async () => { const r = await api<{ user: SessionUser }>("/api/auth/profile", { method: "PATCH", body: { name } }); setUser?.(r.user); toast("Profil disimpan."); }); };
  const savePw = (e: React.FormEvent) => { e.preventDefault(); if (pw.next !== pw.confirm) return toast("Konfirmasi kata sandi tidak sama.", "error");
    run("pw", async () => { await api("/api/auth/password", { method: "POST", body: { current: pw.current, next: pw.next } }); setPw({ current: "", next: "", confirm: "" }); toast("Kata sandi diganti."); }); };
  const savePrefs = (e: React.FormEvent) => { e.preventDefault(); localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); setFilters(prefs); toast("Preferensi disimpan dan diterapkan."); };
  const saveInst = (e: React.FormEvent) => { e.preventDefault(); if (!inst) return; run("inst", async () => { const r = await api<Settings>("/api/settings", { method: "PATCH", body: inst }); onSettings?.(r); setInst(r); toast("Pengaturan institusi disimpan."); }); };
  const sI = (k: keyof Settings, v: string) => setInst((x) => (x ? { ...x, [k]: v } : x));
  return <>
    {!beneficiary && <div className="t-page-head"><div><h1>Settings</h1><p>{admin ? "Profil institusi, akun Anda, keamanan, dan preferensi tampilan." : "Akun Anda, keamanan, dan preferensi tampilan."}</p></div></div>}
    <div className="t-settings">
      {!beneficiary && inst && <section className="t-card t-settings-wide">
        <div className="t-card-head"><div><h2>Profil Institusi</h2><p>{admin ? "Tampil di sidebar, kop laporan PDF, dan footer laporan." : "Dikelola oleh admin institusi."}</p></div></div>
        <form onSubmit={saveInst} className="t-form">
          <div className="t-grid-3">
            <label className="t-field">Nama institusi<input className="t-input" value={inst.institution} disabled={!admin} onChange={(e) => sI("institution", e.target.value)} required minLength={3} /></label>
            <label className="t-field">Singkatan<input className="t-input" value={inst.short} disabled={!admin} maxLength={4} onChange={(e) => sI("short", e.target.value.toUpperCase())} /></label>
            <label className="t-field">Telepon<input className="t-input" value={inst.phone} disabled={!admin} onChange={(e) => sI("phone", e.target.value)} /></label>
            <label className="t-field">Email<input className="t-input" type="email" value={inst.email} disabled={!admin} onChange={(e) => sI("email", e.target.value)} /></label>
            <label className="t-field" style={{ gridColumn: "span 2" }}>Alamat<input className="t-input" value={inst.address} disabled={!admin} onChange={(e) => sI("address", e.target.value)} /></label>
          </div>
          <label className="t-field">Catatan kaki laporan<textarea className="t-textarea" value={inst.reportFooter} disabled={!admin} onChange={(e) => sI("reportFooter", e.target.value)} /></label>
          {admin && <div><button className="t-btn t-btn-primary" disabled={busy === "inst"}>{busy === "inst" ? "Menyimpan..." : "Simpan pengaturan institusi"}</button></div>}
        </form>
      </section>}
      {!beneficiary && <section className="t-card"><div className="t-card-head"><div><h2>Profil Anda</h2><p>Informasi akun yang tampil di sistem.</p></div></div>
        <form onSubmit={saveProfile} className="t-form">
          <div style={{ display: "flex", gap: 12, alignItems: "center" }}><Avatar name={user?.name || "-"} size={44} /><div><b>{user?.name}</b><div className="t-meta">{user?.title} · {user?.email}</div></div></div>
          <label className="t-field">Nama lengkap<input className="t-input" value={name} onChange={(e) => setName(e.target.value)} required minLength={3} /></label>
          <div><button className="t-btn t-btn-primary" disabled={busy === "profile" || name.trim() === user?.name}>{busy === "profile" ? "Menyimpan..." : "Simpan profil"}</button></div>
        </form></section>}
      <section className="t-card"><div className="t-card-head"><div><h2>Keamanan</h2><p>Ganti kata sandi akun Anda.</p></div></div>
        <form onSubmit={savePw} className="t-form">
          <label className="t-field">Kata sandi saat ini<input className="t-input" type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} required /></label>
          <label className="t-field">Kata sandi baru<input className="t-input" type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} required minLength={8} /><small>Minimal 8 karakter.</small></label>
          <label className="t-field">Ulangi kata sandi baru<input className="t-input" type="password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} required minLength={8} /></label>
          <div><button className="t-btn t-btn-primary" disabled={busy === "pw"}>{busy === "pw" ? "Menyimpan..." : "Ganti kata sandi"}</button></div>
        </form></section>
      {!beneficiary && <section className="t-card"><div className="t-card-head"><div><h2>Preferensi Tampilan</h2><p>Filter bawaan saat membuka dashboard.</p></div></div>
        <form onSubmit={savePrefs} className="t-form">
          <label className="t-field">Periode bawaan<select className="t-select" value={prefs.months} onChange={(e) => setPrefs({ ...prefs, months: Number(e.target.value) })}><option value={3}>3 bulan terakhir</option><option value={6}>6 bulan terakhir</option><option value={12}>12 bulan terakhir</option></select></label>
          <label className="t-field">Program bawaan<select className="t-select" value={prefs.program} onChange={(e) => setPrefs({ ...prefs, program: e.target.value })}><option>Semua Program</option>{programs.map((p) => <option key={p}>{p}</option>)}</select></label>
          <div><button className="t-btn t-btn-primary">Simpan preferensi</button></div>
        </form></section>}
      <section className="t-card"><div className="t-card-head"><div><h2>Sesi</h2><p>Akhiri sesi di perangkat ini.</p></div></div>
        <p className="t-muted">Sesi masuk berlaku 12 jam. Keluar jika Anda memakai perangkat bersama.</p>
        <button className="t-btn t-btn-danger" onClick={logout}><Icon name="logout" size={16} /> Keluar dari akun</button></section>
    </div>
  </>;
}
