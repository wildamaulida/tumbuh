import { useMemo, useState } from "react";
import { Icon, useData, useApi, useNav, Badge, Avatar, Skeleton, Empty, ErrorNote, StatCard, STAGE_TONE, STAGE_COLOR, RISK_TONE, fmtNum } from "../core";
import { StageDialog, Pager } from "./Beneficiaries";

type Dim = { name: string; status: "Terpenuhi" | "Belum" | "Data kurang"; evidence: string };
type Cand = { id: string; name: string; program: string; officer: string; stage: string; risk: string; candidate: boolean; met: number; total: number; missing: number;
  recommendation: string; netPct: number | null; months: number; dims: Dim[]; lastMonitoring: string | null; photo?: string | null; color?: string };
type Grad = {
  pipeline: { stage: string; count: number }[]; candidates: Cand[];
  graduations: { id: string; name: string; program: string; actor: string; reason: string; from: string; date: string }[];
  graduated: { id: string; name: string; program: string; officer: string; months: number; since: string; lastMonitoring: string | null }[];
  summary: { total: number; eligible: number; ready: number; dataGap: number; graduated: number; graduatedYear: number; movesUp90: number; movesDown90: number };
};
const FILTERS = [["all", "Semua"], ["eligible", "Memenuhi kriteria"], ["ready", "Asesmen ≥ 4/5"], ["gap", "Data kurang"]] as const;
type F = (typeof FILTERS)[number][0];
const DIM_TONE: Record<string, string> = { Terpenuhi: "green", Belum: "gray", "Data kurang": "amber" };

export default function Graduation() {
  const { user, filters, setFilters, programs } = useData();
  const nav = useNav();
  const isMgr = user?.role === "manager";
  const [d, loading, error] = useApi<Grad | null>(`/api/graduation?program=${encodeURIComponent(filters.program)}`, null);
  const [tab, setTab] = useState<"pool" | "graduated" | "history">("pool");
  const [f, setF] = useState<F>("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [evalFor, setEvalFor] = useState<Cand | null>(null);
  const [page, setPage] = useState(1);

  const list = useMemo(() => (d?.candidates || []).filter((c) =>
    (f === "all" || (f === "eligible" && c.candidate) || (f === "ready" && c.met >= 4 && !c.missing) || (f === "gap" && c.missing > 0))
    && (!q || c.name.toLowerCase().includes(q.toLowerCase()) || c.id.toLowerCase().includes(q.toLowerCase()))), [d, f, q]);
  const pages = Math.max(1, Math.ceil(list.length / 10));
  const cur = Math.min(page, pages);
  const shown = list.slice((cur - 1) * 10, cur * 10);
  const setFilter = (x: F) => { setF(x); setPage(1); setTab("pool"); };
  const s = d?.summary;
  const max = Math.max(1, ...(d?.pipeline.map((p) => p.count) || [1]));

  return <>
    <div className="t-page-head"><div><h1>Graduation Status</h1><p>Pantau perjalanan mustahik menuju kemandirian. Keputusan graduasi tetap ditetapkan manajer berdasarkan asesmen.</p></div>
      <div className="t-actions"><select className="t-select" aria-label="Program" value={filters.program} onChange={(e) => setFilters({ ...filters, program: e.target.value })}><option>Semua Program</option>{programs.map((p) => <option key={p}>{p}</option>)}</select></div></div>
    {error && <ErrorNote text={error} />}

    <div className="t-stats">
      <StatCard label="Memenuhi kriteria awal" value={s ? fmtNum(s.eligible) : "–"} note="Lolos aturan kandidat graduasi" icon="award" tone="green" active={f === "eligible"} onClick={() => setFilter("eligible")} />
      <StatCard label="Asesmen ≥ 4 dari 5" value={s ? fmtNum(s.ready) : "–"} note="Layak diajukan untuk evaluasi" icon="check" tone="blue" active={f === "ready"} onClick={() => setFilter("ready")} />
      <StatCard label="Data asesmen kurang" value={s ? fmtNum(s.dataGap) : "–"} note="Perlu dilengkapi sebelum dievaluasi" icon="alert" tone="amber" active={f === "gap"} onClick={() => setFilter("gap")} />
      <StatCard label="Sudah graduated" value={s ? fmtNum(s.graduated) : "–"} note={s ? `${s.graduatedYear} disetujui dalam 12 bulan terakhir` : ""} icon="users" tone="navy" active={tab === "graduated"} onClick={() => setTab("graduated")} />
    </div>

    <section className="t-card t-section">
      <div className="t-card-head"><div><h2>Pipeline Kemandirian</h2><p>Jumlah mustahik per tahap · klik untuk melihat daftarnya{s ? ` · 90 hari terakhir: ${s.movesUp90} naik tahap, ${s.movesDown90} turun` : ""}</p></div></div>
      {!d ? <Skeleton rows={2} height={60} /> : <div className="t-funnel">{d.pipeline.map((p, i) => <button key={p.stage} onClick={() => nav.listBen({ stage: p.stage, program: filters.program })}>
        <small>Tahap {i + 1}</small><b>{fmtNum(p.count)}</b><i><span style={{ width: `${(p.count / max) * 100}%`, background: STAGE_COLOR[p.stage] }} /></i><em>{p.stage}</em></button>)}</div>}
    </section>

    <div className="t-two">
      <section className="t-card">
        <div className="t-tabs" role="tablist" style={{ margin: "-6px -4px 12px" }}>
          {([["pool", "Kandidat & evaluasi", d?.candidates.length], ["graduated", "Sudah graduated", d?.graduated.length], ["history", "Riwayat keputusan", d?.graduations.length]] as const)
            .map(([k, l, n]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "active" : ""} onClick={() => setTab(k)}>{l}{n != null && <em>{n}</em>}</button>)}
        </div>

        {tab === "pool" && <>
          <div className="t-seg-wrap">
            <div className="t-chips">{FILTERS.map(([k, l]) => <button key={k} className={f === k ? "active" : ""} onClick={() => setFilter(k)}>{l}</button>)}</div>
            <label className="t-search-inline"><Icon name="search" size={16} /><input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Cari nama atau ID..." aria-label="Cari kandidat" /></label>
          </div>
          <p className="t-meta" style={{ margin: "0 0 4px" }}>Mustahik di tahap Berkembang dan Menuju Mandiri. Klik baris untuk melihat bukti tiap dimensi.</p>
          {loading && !d ? <Skeleton rows={8} height={34} /> : list.length === 0 ? <Empty icon="award" title="Tidak ada mustahik pada filter ini" /> : <div className="t-rows">
            {shown.map((c) => <div key={c.id} className="t-row">
              <div className="t-row-main">
                <button className="t-expand t-who" onClick={() => setOpen(open === c.id ? null : c.id)} aria-expanded={open === c.id}>
                  <Avatar name={c.name} photo={c.photo} color={c.color} size={36} /><div><b>{c.name}</b><small>{c.program} · {c.officer}</small></div></button>
                <div className="t-line"><Badge tone={STAGE_TONE[c.stage]}>{c.stage}</Badge>{c.candidate && <Badge tone="green" dot={false}>Kandidat</Badge>}
                  <small>{c.months} bln di program · {c.netPct == null ? "pendapatan belum terukur" : `pendapatan bersih ${c.netPct > 0 ? "+" : ""}${c.netPct}%`}</small></div>
                <div className="t-line"><div className="t-dots" title={c.dims.map((x) => `${x.name}: ${x.status}`).join("\n")}>{c.dims.map((x) => <i key={x.name} className={x.status === "Terpenuhi" ? "ok" : x.status === "Data kurang" ? "gap" : ""} />)}<b>{c.met}/{c.total}</b></div>
                  <small>{c.recommendation}</small></div>
                <div className="t-actions"><button className="t-btn t-btn-sm" onClick={() => nav.openBen(c.id)}>Detail</button>
                  {isMgr && <button className="t-btn t-btn-sm t-btn-primary" onClick={() => setEvalFor(c)}>Evaluasi</button>}</div>
              </div>
              {open === c.id && <div className="t-row-detail">{c.dims.map((x) => <div key={x.name} className="t-dim"><b>{x.name}</b><Badge tone={DIM_TONE[x.status]} dot={false}>{x.status}</Badge><small>{x.evidence}</small></div>)}
                {c.risk !== "Aman" && <div className="t-dim"><b>Risiko saat ini</b><Badge tone={RISK_TONE[c.risk]}>{c.risk}</Badge><small>Selesaikan peringatan sebelum graduasi.</small></div>}</div>}
            </div>)}
            <Pager page={cur} pages={pages} setPage={setPage} total={list.length} />
          </div>}
        </>}

        {tab === "graduated" && (!d ? <Skeleton rows={6} /> : d.graduated.length === 0 ? <Empty icon="award" title="Belum ada mustahik graduated" /> :
          <div className="t-table-wrap"><table className="t-table"><thead><tr><th>Mustahik</th><th>Program</th><th>Graduated sejak</th><th>Lama di program</th><th>Kunjungan terakhir</th><th /></tr></thead>
            <tbody>{d.graduated.map((g) => <tr key={g.id} onClick={() => nav.openBen(g.id)}><td><b>{g.name}</b><small>{g.id}</small></td><td>{g.program}<small>{g.officer}</small></td><td>{g.since}</td><td>{g.months} bulan</td><td>{g.lastMonitoring || "-"}</td><td><Icon name="chevron" size={16} /></td></tr>)}</tbody></table></div>)}

        {tab === "history" && (!d ? <Skeleton rows={6} /> : d.graduations.length === 0 ? <Empty icon="clipboard" title="Belum ada keputusan graduasi tercatat" text="Keputusan graduasi yang disetujui manajer akan muncul di sini beserta alasannya." /> :
          <div className="t-feed">{d.graduations.map((g, i) => <button key={i} className="t-list-row" onClick={() => nav.openBen(g.id)}><Icon name="award" size={18} /><div><b>{g.name} · {g.from} → Graduated</b><small>{g.date} · disetujui {g.actor}{g.reason ? ` · "${g.reason}"` : ""}</small></div><Icon name="chevron" size={16} /></button>)}</div>)}
      </section>

      <aside className="t-card">
        <div className="t-card-head"><div><h2>Kriteria Asesmen</h2><p>Acuan transparan, bukan skor AI</p></div></div>
        <div className="t-rules">
          <div><b>1. Kemandirian ekonomi</b><p>Pendapatan bersih usaha ≥ 30% di atas baseline.</p></div>
          <div><b>2. Keberlanjutan usaha</b><p>Tiga check-in terakhir tidak menurun dan usaha masih berjalan.</p></div>
          <div><b>3. Ketahanan rumah tangga</b><p>Kebutuhan dasar terpenuhi penuh pada kunjungan terakhir.</p></div>
          <div><b>4. Tabungan & aset</b><p>Tabungan naik dan aset usaha tidak turun dibanding baseline.</p></div>
          <div><b>5. Partisipasi program</b><p>Minimal 3 check-in dan 1 intervensi tercatat.</p></div>
        </div>
        <div className="t-info" style={{ marginTop: 14 }}><Icon name="shield" size={16} /><span>Perubahan tahap ke <b>Graduated</b> hanya dapat dilakukan manajer dengan alasan tertulis dan konfirmasi. Semua keputusan tercatat di audit log.</span></div>
        <div className="t-dots" style={{ marginTop: 14, flexWrap: "wrap", gap: 10 }}><span className="t-meta" style={{ display: "flex", gap: 6, alignItems: "center" }}><i className="ok" /> Terpenuhi</span><span className="t-meta" style={{ display: "flex", gap: 6, alignItems: "center" }}><i /> Belum</span><span className="t-meta" style={{ display: "flex", gap: 6, alignItems: "center" }}><i className="gap" /> Data kurang</span></div>
      </aside>
    </div>

    {evalFor && <StageDialog d={{ id: evalFor.id, name: evalFor.name, stage: evalFor.stage, assessmentSummary: { met: evalFor.met, total: evalFor.total, recommendation: evalFor.recommendation } }} close={() => setEvalFor(null)} />}
  </>;
}


