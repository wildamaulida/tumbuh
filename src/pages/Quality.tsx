import { useMemo, useState } from "react";
import { Icon, useApi, useData, useNav, Badge, Skeleton, ErrorNote, StatCard, Empty, Pager, usePaged } from "../core";

type Issue = { id: string; name: string; program: string; officer: string; stage: string; type: string; label: string; detail: string; fix: string };
type Group = { name: string; total: number; score: number | null; counts: Record<string, number>; inactive?: boolean };
type Data = { types: Record<string, string>; summary: { total: number; clean: number | null; affected: number; byType: Record<string, number> }; issues: Issue[]; byProgram: Group[]; byOfficer: Group[] };

const TONE: Record<string, string> = { profile: "gray", baseline: "amber", overdue: "red", duplicate: "amber", invalid: "red", evidence: "gray", officer: "red" };
const scoreTone = (s: number | null) => (s == null ? "#94A3B8" : s >= 85 ? "#10B981" : s >= 65 ? "#F59E0B" : "#EF4444");

export default function QualityPage() {
  const { filters, setFilters, programs, user } = useData();
  const nav = useNav();
  const [d, , error] = useApi<Data | null>(`/api/data-quality?program=${encodeURIComponent(filters.program)}`, null);
  const [type, setType] = useState("all");
  const [q, setQ] = useState("");
  const [officer, setOfficer] = useState("Semua Petugas");
  const [by, setBy] = useState<"program" | "officer">("program");
  const rows = useMemo(() => (d?.issues || []).filter((i) => (type === "all" || i.type === type) && (officer === "Semua Petugas" || i.officer === officer)
    && (!q || `${i.name} ${i.id} ${i.detail}`.toLowerCase().includes(q.toLowerCase()))), [d, type, q, officer]);
  const paged = usePaged(rows, [type, q, officer, filters.program]);
  const manager = user?.role === "manager";
  const fixAction = (i: Issue) => {
    if (i.type === "officer" && user?.role === "admin") return nav.go("users");
    if (i.type === "baseline" && manager) return nav.baseline(i.id);
    if (i.type === "overdue" && manager) return nav.followup(i.id, { title: `Jadwalkan kunjungan: ${i.name}`, priority: "Tinggi", category: "Kunjungan", instruction: i.fix, issueType: "overdue" });
    if (manager) return nav.followup(i.id, { title: `Perbaiki data: ${i.label}`, priority: "Sedang", category: "Verifikasi data", instruction: `${i.detail}. ${i.fix}.`, issueType: "data" });
    nav.openBen(i.id);
  };
  const groups = d ? (by === "program" ? d.byProgram : d.byOfficer) : [];
  const typeKeys = d ? Object.keys(d.types) : [];

  return <>
    <div className="t-page-head"><div><h1>Data Quality Center</h1><p>Pantau kelengkapan dan kewajaran data agar analitik, early warning, dan laporan dampak dapat dipercaya.</p></div>
      <div className="t-actions"><select className="t-select" aria-label="Program" value={filters.program} onChange={(e) => setFilters({ ...filters, program: e.target.value })}><option>Semua Program</option>{programs.map((p) => <option key={p}>{p}</option>)}</select></div></div>
    {error && <ErrorNote text={error} />}

    <div className="t-stats t-section">
      <StatCard label="Skor data bersih" value={d?.summary.clean == null ? "–" : `${d.summary.clean}%`} note={d ? `${d.summary.total - d.summary.affected} dari ${d.summary.total} mustahik tanpa masalah utama` : ""} icon="shield" tone={d && (d.summary.clean ?? 0) >= 85 ? "green" : "amber"} />
      <StatCard label="Mustahik terdampak" value={d?.summary.affected ?? "–"} note="Memiliki minimal satu masalah data" icon="users" tone="amber" active={type === "all"} onClick={() => setType("all")} />
      <StatCard label="Tanpa petugas aktif" value={d?.summary.byType.officer ?? "–"} note="Pendamping nonaktif atau belum ditugaskan" icon="person" tone="red" active={type === "officer"} onClick={() => setType(type === "officer" ? "all" : "officer")} />
      <StatCard label="Monitoring terlambat" value={d?.summary.byType.overdue ?? "–"} note="Check-in terakhir > 45 hari" icon="clock" tone="red" active={type === "overdue"} onClick={() => setType(type === "overdue" ? "all" : "overdue")} />
    </div>

    <section className="t-card t-section">
      <div className="t-card-head"><div><h2>Kelengkapan per {by === "program" ? "Program" : "Petugas"}</h2><p>Skor = % mustahik tanpa masalah data utama (bukti foto tidak dihitung)</p></div>
        <div className="t-seg"><button className={by === "program" ? "active" : ""} onClick={() => setBy("program")}>Program</button><button className={by === "officer" ? "active" : ""} onClick={() => setBy("officer")}>Petugas</button></div></div>
      {!d ? <Skeleton rows={5} /> : <div className="t-table-wrap"><table className="t-table wrap-head">
        <thead><tr><th>{by === "program" ? "Program" : "Petugas"}</th><th>Mustahik</th><th>Skor</th>{typeKeys.map((k) => <th key={k}>{d.types[k]}</th>)}</tr></thead>
        <tbody>{groups.map((g) => <tr key={g.name} onClick={() => by === "program" ? setFilters({ ...filters, program: g.name }) : setOfficer(g.name)}>
          <td><b>{g.name}</b>{g.inactive && <small style={{ color: "#B91C1C" }}>Akun nonaktif</small>}</td><td>{g.total}</td>
          <td><div className="t-mini"><i><span style={{ width: `${g.score ?? 0}%`, background: scoreTone(g.score) }} /></i>{g.score == null ? "–" : `${g.score}%`}</div></td>
          {typeKeys.map((k) => <td key={k} style={g.counts[k] ? { fontWeight: 700, color: ["overdue", "invalid", "officer"].includes(k) ? "#B91C1C" : undefined } : { color: "#98A2B3" }}>{g.counts[k] || "–"}</td>)}</tr>)}</tbody></table></div>}
    </section>

    <section className="t-card">
      <div className="t-card-head"><div><h2>Daftar Masalah Data</h2><p>{rows.length} temuan · klik nama untuk membuka profil</p></div></div>
      <div className="t-chips" style={{ marginBottom: 12 }}>
        <button className={type === "all" ? "active" : ""} onClick={() => setType("all")}>Semua <em>{d?.issues.length ?? 0}</em></button>
        {typeKeys.map((k) => <button key={k} className={type === k ? "active" : ""} onClick={() => setType(k)}>{d!.types[k]} <em>{d!.summary.byType[k]}</em></button>)}
      </div>
      <div className="t-toolbar" style={{ marginBottom: 12 }}>
        <label className="t-search-inline"><Icon name="search" size={16} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nama, ID, atau detail..." /></label>
        <select className="t-select" value={officer} onChange={(e) => setOfficer(e.target.value)}><option>Semua Petugas</option>{(d?.byOfficer || []).map((o) => <option key={o.name}>{o.name}</option>)}</select>
      </div>
      {!d ? <Skeleton rows={6} /> : rows.length === 0 ? <Empty icon="check" title="Tidak ada masalah data" text="Semua data pada filter ini lengkap dan wajar." /> : <>
        <div className="t-table-wrap"><table className="t-table">
          <thead><tr><th>Mustahik</th><th>Masalah</th><th>Detail</th><th>Petugas</th><th></th></tr></thead>
          <tbody>{paged.rows.map((i, n) => <tr key={i.id + i.type + n} style={{ cursor: "default" }}>
            <td><button className="t-link" onClick={() => nav.openBen(i.id)}><b>{i.name}</b></button><small>{i.id} · {i.program}</small></td>
            <td><Badge tone={TONE[i.type]}>{i.label}</Badge></td>
            <td className="wrap" style={{ maxWidth: 360 }}>{i.detail}<small>{i.fix}</small></td>
            <td>{i.officer}</td>
            <td style={{ textAlign: "right" }}>{(manager || (i.type === "officer" && user?.role === "admin")) && <button className="t-btn t-btn-sm" onClick={() => fixAction(i)}>
              {i.type === "officer" ? "Alihkan petugas" : i.type === "baseline" ? "Isi baseline" : "Tugaskan"}</button>}</td>
          </tr>)}</tbody></table></div>
        <Pager {...paged} suffix="temuan" />
      </>}
    </section>
  </>;
}
