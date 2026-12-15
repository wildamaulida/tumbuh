import { useState } from "react";
import { downloadExcel } from "../exporters";
import { Icon, useData, useApi, useNav, Badge, Skeleton, ErrorNote, STAGES, STAGE_COLOR, toast, DetailButton, ProgramThumb } from "../core";

type Prog = { name: string; total: number; active: number; graduated: number; positivePct: number | null; measured: number; netMedian: number | null; monitoringPct: number | null;
  riskPct: number | null; needsPct: number | null; candidates: number; checkins: number; interventions: number; completeness: number | null; stages: number[] };
type Group = { label: string; n: number; pct: number | null; median: number | null };
type Factor = { name: string; desc: string; a: Group; b: Group; diff: number | null; lowSample: boolean };
type Officer = { name: string; total: number; active: number; monitoringPct: number | null; overdue: number; atRisk: number; openTasks: number; lateTasks: number; checkins: number; completeness: number | null };
type Data = { program: string; period: string; months: number; programs: Prog[]; factors: Factor[]; factorBase: number; officers: Officer[];
  conditions: { label: string; n: number; pct: number }[]; issueCounts: { key: string; label: string; n: number }[] };

const pc = (v: number | null) => (v == null ? "–" : `${v}%`);
const signed = (v: number | null) => (v == null ? "–" : `${v > 0 ? "+" : ""}${v}%`);
/** Warna sel: hijau bila terbaik, merah bila terburuk di kolomnya. */
const rank = (rows: Prog[], key: keyof Prog, v: number | null, lowerBetter = false) => {
  const vals = rows.map((r) => r[key] as number | null).filter((x): x is number => x != null);
  if (v == null || vals.length < 2) return "";
  const best = lowerBetter ? Math.min(...vals) : Math.max(...vals), worst = lowerBetter ? Math.max(...vals) : Math.min(...vals);
  return best === worst ? "" : v === best ? "best" : v === worst ? "worst" : "";
};

export default function Insight() {
  const { filters, setFilters, programs: programNames } = useData();
  const nav = useNav();
  const [d, , error] = useApi<Data | null>(`/api/insight?program=${encodeURIComponent(filters.program)}&months=${filters.months}`, null);
  const [busy, setBusy] = useState(false);
  const exportXlsx = async () => { setBusy(true); try { await downloadExcel("insight", { program: filters.program, months: String(filters.months) }); toast("File Excel Program Insight diunduh."); } catch (e: any) { toast(e.message, "error"); } finally { setBusy(false); } };
  const all = filters.program === "Semua Program";

  return <>
    <div className="t-page-head"><div><h1>Program Insight</h1></div>
      <div className="t-actions">
        <select className="t-select" aria-label="Program" value={filters.program} onChange={(e) => setFilters({ ...filters, program: e.target.value })}><option>Semua Program</option>{programNames.map((p) => <option key={p}>{p}</option>)}</select>
        <select className="t-select" aria-label="Periode" value={filters.months} onChange={(e) => setFilters({ ...filters, months: Number(e.target.value) })}><option value={3}>3 bulan terakhir</option><option value={6}>6 bulan terakhir</option><option value={12}>12 bulan terakhir</option></select>
        <button className="t-btn" disabled={busy || !d} onClick={exportXlsx}><Icon name="report" size={16} /> {busy ? "Menyiapkan..." : "Excel"}</button>
      </div></div>
    {error && <ErrorNote text={error} />}
    {d && <p className="t-meta" style={{ margin: "-8px 0 16px" }}>Periode {d.period} · {d.program}</p>}

    <section className="t-card t-section">
      <div className="t-card-head"><div><h2>Perbandingan Program</h2></div>
        {d && <DetailButton title="Perbandingan program — semua indikator"><div className="t-table-wrap"><table className="t-table t-compare-prog">
        <thead><tr><th>Program</th><th>Mustahik</th><th>Pendapatan bersih naik</th><th>Median perubahan</th><th>Monitoring tepat waktu</th><th>Berisiko</th><th>Kebutuhan dasar terpenuhi</th><th>Kandidat</th><th>Graduated</th></tr></thead>
        <tbody>{d.programs.map((p) => <tr key={p.name} style={{ cursor: "default" }}>
          <td><b>{p.name}</b><small>{p.active} aktif · {p.checkins} check-in</small></td><td>{p.total}</td>
          <td className={rank(d.programs, "positivePct", p.positivePct)}>{pc(p.positivePct)}<small>n={p.measured}</small></td>
          <td className={rank(d.programs, "netMedian", p.netMedian)}>{signed(p.netMedian)}</td>
          <td className={rank(d.programs, "monitoringPct", p.monitoringPct)}>{pc(p.monitoringPct)}</td>
          <td className={rank(d.programs, "riskPct", p.riskPct, true)}>{pc(p.riskPct)}</td>
          <td className={rank(d.programs, "needsPct", p.needsPct)}>{pc(p.needsPct)}</td>
          <td>{p.candidates}</td><td>{p.graduated}</td></tr>)}</tbody></table></div></DetailButton>}</div>
      {!d ? <Skeleton rows={5} height={28} /> : <div className="t-table-wrap"><table className="t-table t-compare-prog">
        <thead><tr><th>Program</th><th>Mustahik</th><th>Pendapatan naik</th><th>Monitoring</th><th>Berisiko</th></tr></thead>
        <tbody>{d.programs.map((p) => <tr key={p.name} className={!all && filters.program === p.name ? "sel" : ""} onClick={() => setFilters({ ...filters, program: p.name })}>
          <td><div className="t-prog-cell"><ProgramThumb name={p.name} size={30} /><b>{p.name}</b></div></td>
          <td>{p.total}</td>
          <td className={rank(d.programs, "positivePct", p.positivePct)}><div className="t-mini"><i><span style={{ width: `${p.positivePct ?? 0}%` }} /></i>{pc(p.positivePct)}</div></td>
          <td className={rank(d.programs, "monitoringPct", p.monitoringPct)}>{pc(p.monitoringPct)}</td>
          <td className={rank(d.programs, "riskPct", p.riskPct, true)}>{pc(p.riskPct)}</td></tr>)}</tbody></table></div>}
    </section>

    <section className="t-card t-section">
      <div className="t-card-head"><div><h2>Distribusi Tahap per Program</h2></div>
        <div className="t-legend">{STAGES.map((s) => <span key={s}><i style={{ background: STAGE_COLOR[s] }} />{s}</span>)}</div></div>
      {!d ? <Skeleton rows={5} /> : <div className="t-stackbars">{d.programs.map((p) => <div key={p.name} className="t-stackbar-row">
        <b>{p.name}</b>
        <div className="t-sbar">{p.stages.map((n, i) => n > 0 && <span key={i} style={{ width: `${(n / Math.max(1, p.total)) * 100}%`, background: STAGE_COLOR[STAGES[i]] }} title={`${STAGES[i]}: ${n}`} onClick={() => nav.listBen({ program: p.name, stage: STAGES[i] })}>{n / Math.max(1, p.total) >= 0.08 ? n : ""}</span>)}</div>
        <em>{p.total}</em></div>)}</div>}
    </section>

    <section className="t-card t-section">
      <div className="t-card-head"><div><h2>Faktor yang Menyertai Kemajuan</h2></div></div>
      <div className="t-info warn" style={{ marginBottom: 14 }}><Icon name="alert" size={16} /><span>Korelasi, bukan sebab-akibat.</span></div>
      {!d ? <Skeleton rows={4} /> : <div className="t-factors">{d.factors.map((f) => {
        const comparable = f.a.n > 0 && f.b.n > 0;
        return <div key={f.name} className="t-factor">
          <div className="head"><div><b>{f.name}</b></div>
            {comparable && f.diff != null && <Badge tone={Math.abs(f.diff) < 5 ? "gray" : f.diff > 0 ? "green" : "amber"} dot={false}>{f.diff > 0 ? "+" : ""}{f.diff} poin</Badge>}</div>
          {comparable ? <>{[f.a, f.b].map((g, i) => <div key={i} className="t-hbar"><span>{g.label}<small>n={g.n}</small></span><i><span style={{ width: `${g.pct ?? 0}%`, background: i ? "#94A3B8" : "#2563EB" }} /></i><b>{pc(g.pct)}</b></div>)}
            {f.lowSample && <small className="t-meta warn-text">Salah satu kelompok &lt; 10 orang — tafsirkan dengan hati-hati.</small>}</>
            : <p className="t-meta">Belum bisa dibandingkan: semua mustahik terukur berada di kelompok "{f.a.n ? f.a.label : f.b.label}".</p>}
        </div>; })}</div>}
    </section>

    <section className="t-card t-section">
      <div className="t-card-head"><div><h2>Petugas Lapangan</h2></div>
        {d && d.officers.length > 0 && <DetailButton title="Petugas lapangan — rincian"><div className="t-table-wrap"><table className="t-table wrap-head">
          <thead><tr><th>Petugas</th><th>Mustahik aktif</th><th>Monitoring tepat waktu</th><th>Kunjungan terlambat</th><th>Berisiko</th><th>Tugas aktif</th><th>Check-in periode</th><th>Kelengkapan data</th></tr></thead>
          <tbody>{d.officers.map((o) => <tr key={o.name} style={{ cursor: "default" }}><td><b>{o.name}</b><small>{o.total} mustahik total</small></td><td>{o.active}</td><td>{pc(o.monitoringPct)}</td><td>{o.overdue}</td><td>{o.atRisk}</td>
            <td>{o.openTasks}{o.lateTasks > 0 && <small style={{ color: "#B91C1C" }}>{o.lateTasks} lewat tenggat</small>}</td><td>{o.checkins}</td><td>{pc(o.completeness)}</td></tr>)}</tbody></table></div></DetailButton>}</div>
      {!d ? <Skeleton rows={4} /> : d.officers.length === 0 ? <p className="t-meta">Belum ada petugas pada program ini.</p> : <div className="t-table-wrap"><table className="t-table wrap-head">
        <thead><tr><th>Petugas</th><th>Mustahik aktif</th><th>Monitoring</th><th>Terlambat</th></tr></thead>
        <tbody>{d.officers.map((o) => <tr key={o.name} style={{ cursor: "default" }}>
          <td><b>{o.name}</b></td><td>{o.active}</td>
          <td><div className="t-mini"><i><span style={{ width: `${o.monitoringPct ?? 0}%`, background: (o.monitoringPct ?? 0) >= 80 ? "#10B981" : "#F59E0B" }} /></i>{pc(o.monitoringPct)}</div></td>
          <td style={o.overdue ? { color: "#B91C1C", fontWeight: 600 } : undefined}>{o.overdue}</td></tr>)}</tbody></table></div>}
    </section>

    <div className="t-grid-2">
      <section className="t-card">
        <div className="t-card-head"><div><h2>Kondisi Usaha Terakhir</h2></div></div>
        {!d ? <Skeleton rows={3} /> : d.conditions.length === 0 ? <p className="t-meta">Belum ada data.</p> : d.conditions.map((c) => <div key={c.label} className="t-hbar"><span>{c.label}<small>{c.n} mustahik</small></span><i><span style={{ width: `${c.pct}%`, background: /kendala/.test(c.label) ? "#F59E0B" : /berhenti|tutup/.test(c.label) ? "#EF4444" : "#10B981" }} /></i><b>{c.pct}%</b></div>)}
      </section>
      <section className="t-card">
        <div className="t-card-head"><div><h2>Temuan Early Warning</h2></div><button className="t-btn t-btn-sm" onClick={() => nav.go("warning")}>Buka Early Warning</button></div>
        {!d ? <Skeleton rows={3} /> : (() => { const max = Math.max(1, ...d.issueCounts.map((i) => i.n)); return d.issueCounts.map((i) => <div key={i.key} className="t-hbar"><span>{i.label}</span><i><span style={{ width: `${(i.n / max) * 100}%`, background: "#2563EB" }} /></i><b>{i.n}</b></div>); })()}
      </section>
    </div>
  </>;
}
