import { useState } from "react";
import { downloadExcel, downloadPdf } from "../exporters";
import { Icon, useData, useApi, Skeleton, ErrorNote, StatCard, STAGE_COLOR, rp, fmtNum, toast } from "../core";

type Outcome = { key: string; label: string; unit: string; n: number; baseline: number | null; latest: number | null; changePct: number | null; improvedPct: number | null; lowerIsBetter: boolean };
type Prog = { name: string; total: number; active: number; graduated: number; positivePct: number | null; netMedian: number | null; needsPct: number | null; monitoringPct: number | null };
type Data = {
  program: string; period: string; months: number; generated: string;
  headline: { label: string; value: string; note: string }[];
  outcomes: Outcome[]; needs: { label: string; baseline: number; latest: number }[]; needsN: number;
  stages: { stage: string; start: number; end: number }[];
  activity: { registered: number; baselines: number; checkins: number; interventions: number; interventionTypes: { type: string; n: number }[]; followupsDone: number; stageUps: number };
  programs: Prog[]; method: string[];
};

const val = (o: Outcome, v: number | null) => (v == null ? "–" : o.unit === "rp" ? rp(v) : fmtNum(v));
const pc = (v: number | null) => (v == null ? "–" : `${v}%`);
const NEED_COLOR: Record<string, string> = { Terpenuhi: "#10B981", "Terpenuhi sebagian": "#F59E0B", "Belum terpenuhi": "#EF4444" };

export default function Reports() {
  const { filters, setFilters, programs: programNames } = useData();
  const [months, setMonths] = useState(12);
  const [d, , error] = useApi<Data | null>(`/api/impact-report?program=${encodeURIComponent(filters.program)}&months=${months}`, null);
  const [busy, setBusy] = useState<"" | "pdf" | "xlsx">("");
  const run = async (kind: "pdf" | "xlsx") => {
    setBusy(kind);
    try {
      const params = { program: filters.program, months: String(months) };
      if (kind === "pdf") await downloadPdf("report", params); else await downloadExcel("report", params);
      toast(`Laporan ${kind === "pdf" ? "PDF" : "Excel"} diunduh dan tercatat di audit log.`);
    } catch (e: any) { toast(e.message, "error"); } finally { setBusy(""); }
  };
  const maxStage = d ? Math.max(1, ...d.stages.flatMap((s) => [s.start, s.end])) : 1;

  return <>
    <div className="t-page-head"><div><h1>Impact Reports</h1><p>Laporan dampak agregat untuk pengurus, muzaki, dan mitra. Tanpa identitas mustahik — siap dibagikan.</p></div>
      <div className="t-actions">
        <select className="t-select" aria-label="Program" value={filters.program} onChange={(e) => setFilters({ ...filters, program: e.target.value })}><option>Semua Program</option>{programNames.map((p) => <option key={p}>{p}</option>)}</select>
        <select className="t-select" aria-label="Periode" value={months} onChange={(e) => setMonths(Number(e.target.value))}><option value={3}>3 bulan terakhir</option><option value={6}>6 bulan terakhir</option><option value={12}>12 bulan terakhir</option></select>
        <button className="t-btn" disabled={!!busy || !d} onClick={() => run("xlsx")}><Icon name="report" size={16} /> {busy === "xlsx" ? "Menyiapkan..." : "Excel"}</button>
        <button className="t-btn t-btn-primary" disabled={!!busy || !d} onClick={() => run("pdf")}><Icon name="download" size={16} /> {busy === "pdf" ? "Menyiapkan..." : "Unduh PDF"}</button>
      </div></div>
    {error && <ErrorNote text={error} />}

    <section className="t-report-hero">
      <div><span>LAPORAN DAMPAK PROGRAM ZAKAT PRODUKTIF</span><h2>{d?.program ?? filters.program}</h2><p>Periode {d?.period ?? "…"} · dibuat {d?.generated ?? "…"}</p></div>
      <div className="t-report-badge"><Icon name="shield" size={18} /><span>Agregat &amp; terdeidentifikasi</span></div>
    </section>

    <div className="t-stats t-stats-5 t-section">{!d ? [0, 1, 2, 3, 4].map((i) => <div key={i} className="t-kpi"><Skeleton rows={2} /></div>)
      : d.headline.map((h, i) => <StatCard key={h.label} label={h.label} value={h.value} note={h.note} icon={(["users", "trend", "chart", "home", "award"] as const)[i]} tone={["blue", "green", "blue", "amber", "green"][i]} />)}</div>

    <section className="t-card t-section">
      <div className="t-card-head"><div><h2>Outcome Ekonomi</h2><p>Median nilai baseline dibanding data terbaru per mustahik{d ? ` · n = jumlah mustahik dengan kedua angka` : ""}</p></div></div>
      {!d ? <Skeleton rows={6} height={26} /> : <div className="t-table-wrap"><table className="t-table wrap-head">
        <thead><tr><th>Indikator</th><th>Baseline (median)</th><th>Terbaru (median)</th><th>Perubahan</th><th>Mustahik membaik</th><th>n</th></tr></thead>
        <tbody>{d.outcomes.map((o) => {
          const good = o.changePct == null ? null : o.lowerIsBetter ? o.changePct <= 0 : o.changePct >= 0;
          return <tr key={o.key} style={{ cursor: "default" }}>
            <td><b>{o.label}</b>{o.lowerIsBetter && <small>lebih rendah lebih baik</small>}</td>
            <td>{val(o, o.baseline)}</td><td><b>{val(o, o.latest)}</b></td>
            <td><span className={`t-delta ${good == null ? "" : good ? "up" : "down"}`}>{o.changePct == null ? (o.baseline === 0 && o.latest ? "dari 0" : "–") : `${o.changePct > 0 ? "+" : ""}${o.changePct}%`}</span></td>
            <td><div className="t-mini"><i><span style={{ width: `${o.improvedPct ?? 0}%` }} /></i>{pc(o.improvedPct)}</div></td>
            <td>{o.n}</td></tr>; })}</tbody></table></div>}
    </section>

    <div className="t-grid-2 t-section">
      <section className="t-card">
        <div className="t-card-head"><div><h2>Kebutuhan Dasar Rumah Tangga</h2><p>Baseline dibanding kunjungan terakhir{d ? ` · n=${d.needsN}` : ""}</p></div></div>
        {!d ? <Skeleton rows={3} /> : d.needsN === 0 ? <p className="t-meta">Belum ada data.</p> : <>
          {(["baseline", "latest"] as const).map((k) => <div key={k} className="t-hbar t-hbar-stack"><span>{k === "baseline" ? "Baseline" : "Terbaru"}</span>
            <div className="t-sbar">{d.needs.map((n) => n[k] > 0 && <span key={n.label} style={{ width: `${n[k]}%`, background: NEED_COLOR[n.label] }} title={`${n.label}: ${n[k]}%`}>{n[k] >= 10 ? `${n[k]}%` : ""}</span>)}</div></div>)}
          <div className="t-legend" style={{ marginTop: 12 }}>{d.needs.map((n) => <span key={n.label}><i style={{ background: NEED_COLOR[n.label] }} />{n.label}</span>)}</div>
        </>}
      </section>
      <section className="t-card">
        <div className="t-card-head"><div><h2>Pergerakan Tahap Pertumbuhan</h2><p>Jumlah mustahik di awal dan akhir periode</p></div>
          <div className="t-legend"><span><i style={{ background: "#CBD5E1" }} />Awal</span><span><i style={{ background: "#2563EB" }} />Akhir</span></div></div>
        {!d ? <Skeleton rows={5} /> : <div className="t-pairs">{d.stages.map((s) => <div key={s.stage} className="t-pair">
          <span>{s.stage}</span>
          <div><i style={{ width: `${(s.start / maxStage) * 100}%`, background: "#CBD5E1" }} /><i style={{ width: `${(s.end / maxStage) * 100}%`, background: STAGE_COLOR[s.stage] }} /></div>
          <b>{s.start} → {s.end}</b></div>)}</div>}
      </section>
    </div>

    <div className="t-grid-2 t-section">
      <section className="t-card">
        <div className="t-card-head"><div><h2>Aktivitas Pendampingan</h2><p>Kegiatan yang tercatat dalam periode</p></div></div>
        {!d ? <Skeleton rows={4} /> : <div className="t-activity-grid">
          {[["Mustahik baru", d.activity.registered, "person"], ["Asesmen baseline", d.activity.baselines, "clipboard"], ["Kunjungan check-in", d.activity.checkins, "calendar"],
            ["Intervensi", d.activity.interventions, "trend"], ["Tindak lanjut selesai", d.activity.followupsDone, "check"], ["Kenaikan tahap", d.activity.stageUps, "chart"]].map(([l, n, ic]) =>
            <div key={l as string}><Icon name={ic as any} size={18} /><strong>{fmtNum(n as number)}</strong><span>{l}</span></div>)}
        </div>}
        {d && d.activity.interventionTypes.length > 0 && <p className="t-meta" style={{ marginTop: 12 }}>Intervensi: {d.activity.interventionTypes.map((i) => `${i.type} ${i.n}`).join(" · ")}</p>}
      </section>
      <section className="t-card">
        <div className="t-card-head"><div><h2>Metodologi &amp; Batasan</h2><p>Agar pembaca menafsirkan angka dengan tepat</p></div></div>
        <ul className="t-method">{(d?.method ?? []).map((m) => <li key={m}>{m}</li>)}</ul>
      </section>
    </div>

    {d && d.programs.length > 1 && <section className="t-card t-section">
      <div className="t-card-head"><div><h2>Ringkasan per Program</h2><p>Kondisi terkini setiap program dalam laporan</p></div></div>
      <div className="t-table-wrap"><table className="t-table wrap-head">
        <thead><tr><th>Program</th><th>Mustahik</th><th>Aktif</th><th>Graduated</th><th>Pendapatan naik</th><th>Median perubahan</th><th>Kebutuhan dasar terpenuhi</th><th>Monitoring tepat waktu</th></tr></thead>
        <tbody>{d.programs.map((p) => <tr key={p.name} onClick={() => setFilters({ ...filters, program: p.name })}>
          <td><b>{p.name}</b></td><td>{p.total}</td><td>{p.active}</td><td>{p.graduated}</td><td>{pc(p.positivePct)}</td>
          <td>{p.netMedian == null ? "–" : `${p.netMedian > 0 ? "+" : ""}${p.netMedian}%`}</td><td>{pc(p.needsPct)}</td><td>{pc(p.monitoringPct)}</td></tr>)}</tbody></table></div>
    </section>}
  </>;
}
