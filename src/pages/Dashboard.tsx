import { useState } from "react";
import IntelligencePanel from "./Intelligence";
import { Icon, type IconName, useData, useApi, useNav, Badge, Skeleton, Empty, ErrorNote, SampleNote, LineChart, rp, fmtNum, timeAgo, STAGE_COLOR, RISK_TONE } from "../core";

type Kpi = { key: string; label: string; value: number; prev: number; change: number; changePct: number | null; unit: string; note: string; good: "up" | "down"; pp?: boolean };
type Dash = {
  program: string; period: string; compareLabel: string; lastSync: string | null; sampleUsed: boolean;
  kpis: Kpi[]; stages: { stage: string; count: number }[];
  series: { label: string; n: number; household_income: number | null; revenue: number | null; resilience: number | null; path: number | null }[];
  attention: { id: string; name: string; program: string; officer: string; issue: string; type: string; severity: string; more: number; lastMonitoring: string; action: string }[];
  attentionTotal: number; attentionCounts: Record<string, number>;
  activities: Activity[];
};
export type Activity = { id: number; type: string; title: string; actor: string; target: string; beneficiaryId: string | null; program: string | null; time: string };

const KPI_ICON: Record<string, [IconName, string]> = {
  total: ["users", "tone-blue"], active: ["person", "tone-cyan"], monitoring: ["clipboard", "tone-navy"],
  positive: ["trend", "tone-green"], risk: ["alert", "tone-red"], candidates: ["award", "tone-amber"],
};
const ISSUE_LABEL: Record<string, string> = { overdue: "Check-in terlewat", decline: "Pendapatan menurun", business: "Usaha bermasalah", data: "Data belum lengkap", review: "Perlu tinjauan intervensi" };
export const ACT_ICON: Record<string, [IconName, string]> = {
  new: ["users", "tone-blue"], baseline: ["report", "tone-navy"], monitoring: ["clipboard", "tone-cyan"], intervention: ["trend", "tone-green"],
  followup: ["tasks", "tone-amber"], stage: ["award", "tone-green"], alert: ["shield", "tone-red"],
};
const INDICATORS = [
  { key: "household_income", label: "Ekonomi rumah tangga", desc: "Rata-rata pendapatan rumah tangga per bulan", fmt: (v: number) => rp(v, true), unit: "", color: "#2563EB" },
  { key: "revenue", label: "Perkembangan usaha", desc: "Rata-rata omzet usaha per bulan", fmt: (v: number) => rp(v, true), unit: "", color: "#0EA5E9" },
  { key: "resilience", label: "Ketahanan rumah tangga", desc: "% mustahik dengan kebutuhan dasar terpenuhi", fmt: (v: number) => String(Math.round(v)), unit: "%", color: "#10B981" },
  { key: "path", label: "Progres graduasi", desc: "% mustahik dengan pendapatan bersih ≥ 125% dari baseline", fmt: (v: number) => String(Math.round(v)), unit: "%", color: "#F59E0B" },
] as const;

function greeting() {
  const h = new Date().getHours();
  return h < 11 ? "Selamat pagi" : h < 15 ? "Selamat siang" : h < 18 ? "Selamat sore" : "Selamat malam";
}

export function Delta({ k, label }: { k: Kpi; label: string }) {
  if (k.change === 0) return <span className="t-delta flat">Tetap <em>{label}</em></span>;
  const goodDir = (k.change > 0) === (k.good === "up");
  const sign = k.change > 0 ? "+" : "−";
  const abs = Math.abs(k.change);
  const text = k.unit === "%" ? `${sign}${abs} poin` : `${sign}${fmtNum(abs)}${k.changePct !== null ? ` (${sign}${Math.abs(k.changePct)}%)` : ""}`;
  return <span className={"t-delta " + (goodDir ? "good" : "bad")}>{k.change > 0 ? "▲" : "▼"} {text} <em>{label}</em></span>;
}

export default function Dashboard() {
  const { user, filters, setFilters, programs, refresh } = useData();
  const nav = useNav();
  const [ind, setInd] = useState<(typeof INDICATORS)[number]["key"]>("household_income");
  const [d, loading, error] = useApi<Dash | null>(`/api/dashboard?program=${encodeURIComponent(filters.program)}&months=${filters.months}`, null);
  const total = d ? d.stages.reduce((a, s) => a + s.count, 0) : 0;
  const indicator = INDICATORS.find((i) => i.key === ind)!;
  const points = d ? d.series.map((p) => ({ label: p.label, value: p[ind], n: p.n })) : [];
  const vals = points.filter((p) => p.value !== null);
  const first = vals[0]?.value ?? null, last = vals.at(-1)?.value ?? null;
  const kpiGo: Record<string, () => void> = {
    total: () => nav.listBen({}), active: () => nav.listBen({}), monitoring: () => nav.go("monitoring"),
    positive: () => nav.listBen({ sort: "Terbaru diperbarui" }), risk: () => nav.listBen({ risk: "Perlu tindakan" }), candidates: () => nav.listBen({ candidate: true }),
  };

  return <>
    <section className="t-hero">
      <div style={{ position: "relative", zIndex: 1 }}>
        <small>Impact Command Center · LAZ Tumbuh Bersama</small>
        <h1>{greeting()}, {user?.name?.split(" ")[0]}.</h1>
        <p>{d ? <>Periode <b style={{ color: "#fff" }}>{d.period}</b> · {d.program}</> : "Menyiapkan ringkasan dampak program..."}</p>
        <div className="t-meta" style={{ marginTop: 10 }}><Icon name="sync" size={14} /> Data terakhir masuk {d?.lastSync ? timeAgo(d.lastSync) : "-"}<SampleNote show={d?.sampleUsed} /></div>
      </div>
      <div className="t-hero-controls">
        <select className="t-select" aria-label="Program" value={filters.program} onChange={(e) => setFilters({ ...filters, program: e.target.value })}>
          <option>Semua Program</option>{programs.map((p) => <option key={p}>{p}</option>)}</select>
        <select className="t-select" aria-label="Rentang waktu" value={filters.months} onChange={(e) => setFilters({ ...filters, months: Number(e.target.value) })}>
          <option value={3}>3 bulan terakhir</option><option value={6}>6 bulan terakhir</option><option value={12}>12 bulan terakhir</option></select>
        {user?.role === "manager" && <button className="t-btn t-btn-primary" onClick={() => nav.checkin()}><Icon name="clipboard" size={16} /> Mulai Check-in</button>}
        <button className="t-btn" onClick={() => nav.listBen({ risk: "Perlu tindakan" })}><Icon name="alert" size={16} /> Tinjau Prioritas</button>
      </div>
    </section>

    {error && <ErrorNote text={error} retry={refresh} />}

    <div className="t-kpis">
      {(d?.kpis || Array.from({ length: 6 }, (_, i) => ({ key: "s" + i }) as Kpi)).map((k) => d
        ? <button key={k.key} className="t-kpi" onClick={kpiGo[k.key]}>
            <div className="top"><span>{k.label}</span><span className={"ico " + KPI_ICON[k.key][1]}><Icon name={KPI_ICON[k.key][0]} size={16} /></span></div>
            <strong>{fmtNum(k.value)}{k.unit}</strong>
            <Delta k={k} label={d.compareLabel} />
            <small>{k.note}</small>
          </button>
        : <div key={k.key} className="t-kpi"><Skeleton rows={3} /></div>)}
    </div>

    <IntelligencePanel />

    <section className="t-card">
      <div className="t-card-head"><div><h2>Mustahik Growth Overview</h2><p>Sebaran mustahik di lima tahap pertumbuhan · klik tahap untuk melihat daftarnya</p></div>
        <span className="t-meta">{fmtNum(total)} mustahik</span></div>
      {!d ? <Skeleton rows={2} height={40} /> : total === 0 ? <Empty title="Belum ada mustahik di program ini" /> : <>
        <div className="t-stagebar">{d.stages.map((s) => s.count > 0 && <button key={s.stage} style={{ flex: `${s.count} 1 0`, background: STAGE_COLOR[s.stage] }} title={`${s.stage}: ${s.count}`} onClick={() => nav.listBen({ stage: s.stage })}>{Math.round((s.count / total) * 100)}%</button>)}</div>
        <div className="t-stages">{d.stages.map((s, i) => <button key={s.stage} className="t-stage" onClick={() => nav.listBen({ stage: s.stage })}>
          <span className="n"><i style={{ background: STAGE_COLOR[s.stage] }} />TAHAP {i + 1}</span><strong>{fmtNum(s.count)}</strong><small>{s.stage}</small>
          <span className="go"><Icon name="chevron" size={15} /></span></button>)}</div>
      </>}
    </section>

    <div className="t-dash-grid">
      <section className="t-card">
        <div className="t-card-head"><div><h2>Tren Dampak</h2><p>{indicator.desc} · {filters.months} bulan terakhir</p></div><SampleNote show={d?.sampleUsed} /></div>
        <div className="t-seg" role="tablist" style={{ marginBottom: 14 }}>{INDICATORS.map((i) => <button key={i.key} role="tab" aria-selected={ind === i.key} className={ind === i.key ? "active" : ""} onClick={() => setInd(i.key)}>{i.label}</button>)}</div>
        {!d ? <Skeleton rows={6} height={24} /> : <>
          {first !== null && last !== null && <div className="t-chart-sum">
            <div><small>Awal periode</small><b>{indicator.fmt(first)}{indicator.unit}</b></div>
            <div><small>Terkini</small><b>{indicator.fmt(last)}{indicator.unit}</b></div>
            <div><small>Perubahan</small><b className={"t-chg " + (last > first ? "up" : last < first ? "down" : "flat")}>{last > first ? "▲" : last < first ? "▼" : "•"} {indicator.unit === "%" ? `${Math.abs(Math.round(last - first))} poin` : first ? `${Math.abs(Math.round(((last - first) / first) * 100))}%` : "-"}</b></div>
          </div>}
          <LineChart points={points} format={indicator.fmt} unit={indicator.unit} color={indicator.color} />
          <p className="t-meta" style={{ marginTop: 6 }}><Icon name="shield" size={14} /> Menggambarkan perubahan yang teramati, bukan klaim sebab-akibat.</p>
        </>}
      </section>

      <section className="t-card">
        <div className="t-card-head"><div><h2>Aktivitas Terbaru</h2><p>Pembaruan dari tim program</p></div><button className="t-btn t-btn-ghost t-btn-sm" onClick={() => nav.go("activities")}>Lihat Semua Aktivitas <Icon name="chevron" size={14} /></button></div>
        {!d ? <Skeleton rows={6} /> : d.activities.length === 0 ? <Empty title="Belum ada aktivitas" text="Aktivitas pendaftaran, baseline, monitoring, dan tindak lanjut akan muncul di sini." /> :
          <div className="t-feed">{d.activities.map((a) => <ActivityItem key={a.id} a={a} />)}</div>}
      </section>
    </div>

    <section className="t-card">
      <div className="t-card-head"><div><h2>Perlu Perhatian</h2><p>Deteksi berbasis aturan dari data monitoring · urut berdasarkan tingkat keparahan</p></div>
        <button className="t-btn t-btn-sm" onClick={() => nav.listBen({ risk: "Perlu tindakan" })}>Lihat semua ({d?.attentionTotal ?? 0}) <Icon name="chevron" size={14} /></button></div>
      {d && Object.keys(d.attentionCounts).length > 0 && <div className="t-attn-chips" style={{ marginBottom: 10 }}>{Object.entries(d.attentionCounts).map(([k, n]) => <Badge key={k} tone={k === "overdue" || k === "decline" ? "red" : k === "business" ? "amber" : "blue"}>{ISSUE_LABEL[k] || k}: {n}</Badge>)}</div>}
      {!d ? <Skeleton rows={5} height={28} /> : d.attention.length === 0 ? <Empty title="Tidak ada mustahik yang perlu perhatian" text="Semua mustahik dalam kondisi terpantau." /> :
        <div className="t-attn">
          <div className="t-attn-row head"><span>Mustahik</span><span>Kondisi</span><span>Tingkat</span><span className="col-last">Monitoring terakhir</span><span>Rekomendasi tindak lanjut</span><span /></div>
          {d.attention.map((a) => <button key={a.id} className="t-attn-row" onClick={() => nav.openBen(a.id)}>
            <span><b>{a.name}</b><small>{a.program} · {a.officer}</small></span>
            <span className="issue">{a.issue}{a.more > 0 && <small>+{a.more} temuan lain</small>}</span>
            <span><Badge tone={RISK_TONE[a.severity]}>{a.severity}</Badge></span>
            <span className="col-last" style={{ fontSize: 13.5 }}>{a.lastMonitoring}</span>
            <span className="act">{a.action}</span>
            <span style={{ color: "#98A2B3" }}><Icon name="chevron" size={16} /></span>
          </button>)}
        </div>}
    </section>
  </>;
}

export function ActivityItem({ a }: { a: Activity }) {
  const nav = useNav();
  const [icon, tone] = ACT_ICON[a.type] || ["bell", "tone-blue"];
  return <button className="t-feed-item" onClick={() => a.beneficiaryId && nav.openBen(a.beneficiaryId)} disabled={!a.beneficiaryId} style={{ cursor: a.beneficiaryId ? "pointer" : "default" }}>
    <span className={tone}><Icon name={icon} size={16} /></span>
    <div><b>{a.title}</b><p>{a.target} · oleh {a.actor}</p><em>{timeAgo(a.time)}</em></div>
  </button>;
}

export function ActivitiesPage() {
  const [limit, setLimit] = useState(30);
  const { filters } = useData();
  const [items, loading, error] = useApi<Activity[]>(`/api/activities?limit=${limit}&program=${encodeURIComponent(filters.program)}`, []);
  return <section className="t-card">
    <div className="t-card-head"><div><h2>Semua Aktivitas Program</h2><p>Pendaftaran, baseline, monitoring, intervensi, tindak lanjut, dan perubahan tahap · {filters.program}</p></div></div>
    {error && <ErrorNote text={error} />}
    {loading && !items.length ? <Skeleton rows={8} /> : items.length === 0 ? <Empty title="Belum ada aktivitas" /> :
      <div className="t-feed">{items.map((a) => <ActivityItem key={a.id} a={a} />)}</div>}
    {items.length >= limit && <div style={{ textAlign: "center", marginTop: 12 }}><button className="t-btn" disabled={loading} onClick={() => setLimit(limit + 30)}>{loading ? "Memuat..." : "Muat lebih banyak"}</button></div>}
  </section>;
}
