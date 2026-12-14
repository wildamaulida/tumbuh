import { useMemo, useState } from "react";
import { api } from "../api";
import { downloadExcel, downloadPdf } from "../exporters";
import {
  Icon, type IconName, useData, useApi, useNav, usePaged, Badge, Avatar, Skeleton, Empty, ErrorNote, SampleNote, Confirm, toast,
  STAGES, STAGE_TONE, STAGE_COLOR, RISK_TONE, MON_TONE, rp, fmtNum, type BenFilters, DEFAULT_BEN_FILTERS, type Person, LineChart,
} from "../core";

const RISKS = ["Semua Risiko", "Perlu tindakan", "Kritis", "Waspada", "Perhatian", "Aman"];
const SORTS = ["Terbaru diperbarui", "Check-in terlama", "Nama A–Z", "Risiko tertinggi"];
const riskRank: Record<string, number> = { Kritis: 0, Waspada: 1, Perhatian: 2, Aman: 3 };

export function Pager({ page, pages, setPage, total }: { page: number; pages: number; setPage: (n: number) => void; total: number }) {
  const from = total === 0 ? 0 : (page - 1) * 10 + 1, to = Math.min(total, page * 10);
  const nums = Array.from({ length: pages }, (_, i) => i + 1).filter((n) => n === 1 || n === pages || Math.abs(n - page) <= 1);
  return <div className="t-pager"><span>Menampilkan {from}–{to} dari {fmtNum(total)} data</span><div>
    <button disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Halaman sebelumnya">‹</button>
    {nums.map((n, i) => <span key={n} style={{ display: "contents" }}>{i > 0 && n - nums[i - 1] > 1 && <span style={{ padding: "6px 2px" }}>…</span>}<button className={n === page ? "active" : ""} onClick={() => setPage(n)}>{n}</button></span>)}
    <button disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label="Halaman berikutnya">›</button></div></div>;
}

export function BeneficiaryList({ filters: f, setFilters }: { filters: BenFilters; setFilters: (f: BenFilters) => void }) {
  const { beneficiaries, user, programs } = useData();
  const nav = useNav();
  const [busy, setBusy] = useState("");
  const set = (p: Partial<BenFilters>) => setFilters({ ...f, ...p });
  const officers = useMemo(() => [...new Set(beneficiaries.map((b) => b.officer).filter(Boolean))].sort() as string[], [beneficiaries]);
  const rows = useMemo(() => {
    const q = f.q.trim().toLowerCase();
    const list = beneficiaries.filter((b) => (!q || b.name.toLowerCase().includes(q) || b.id.toLowerCase().includes(q))
      && (f.program === "Semua Program" || b.program === f.program)
      && (f.stage === "Semua Tahap" || b.stage === f.stage)
      && (f.risk === "Semua Risiko" || (f.risk === "Perlu tindakan" ? b.risk !== "Aman" : b.risk === f.risk))
      && (f.officer === "Semua Petugas" || b.officer === f.officer)
      && (!f.candidate || b.candidate));
    const by: Record<string, (a: Person, b: Person) => number> = {
      "Terbaru diperbarui": (a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")),
      "Check-in terlama": (a, b) => String(a.lastCheckinIso || "").localeCompare(String(b.lastCheckinIso || "")),
      "Nama A–Z": (a, b) => a.name.localeCompare(b.name),
      "Risiko tertinggi": (a, b) => (riskRank[a.risk || "Aman"] - riskRank[b.risk || "Aman"]) || String(a.lastCheckinIso || "").localeCompare(String(b.lastCheckinIso || "")),
    };
    return [...list].sort(by[f.sort] || by["Terbaru diperbarui"]);
  }, [beneficiaries, f]);
  const paged = usePaged(rows, [JSON.stringify(f)]);
  const active = (Object.keys(DEFAULT_BEN_FILTERS) as (keyof BenFilters)[]).filter((k) => k !== "sort" && k !== "q" && f[k] !== DEFAULT_BEN_FILTERS[k]);
  const canExport = user?.role === "manager" || user?.role === "admin";
  const exp = async (kind: "pdf" | "excel") => {
    setBusy(kind);
    try { const p = { program: f.program }; kind === "pdf" ? await downloadPdf("beneficiaries", p) : await downloadExcel("beneficiaries", p); toast("Ekspor data mustahik berhasil diunduh."); }
    catch (e: any) { toast(e.message, "error"); } finally { setBusy(""); }
  };
  const loading = beneficiaries.length === 0;

  return <>
    <div className="t-page-head">
      <div><h1>Data Mustahik</h1><p>Basis data penerima manfaat beserta tahap pertumbuhan, status monitoring, dan indikator risiko.</p></div>
      <div className="t-actions">
        {canExport && <><button className="t-btn" disabled={!!busy} onClick={() => exp("excel")}><Icon name="download" size={16} /> {busy === "excel" ? "Menyiapkan..." : "Excel"}</button>
          <button className="t-btn" disabled={!!busy} onClick={() => exp("pdf")}><Icon name="report" size={16} /> {busy === "pdf" ? "Menyiapkan..." : "PDF"}</button></>}
        {user?.role !== "admin" && <button className="t-btn t-btn-primary" onClick={() => nav.action("Tambah Mustahik")}><Icon name="plus" size={16} /> Tambah Mustahik</button>}
      </div>
    </div>
    <section className="t-card">
      <div className="t-toolbar">
        <label className="t-search-inline"><Icon name="search" size={17} /><input value={f.q} onChange={(e) => set({ q: e.target.value })} placeholder="Cari nama atau ID mustahik..." aria-label="Cari mustahik" /></label>
        <select className="t-select" aria-label="Program" value={f.program} onChange={(e) => set({ program: e.target.value })}><option>Semua Program</option>{programs.map((p) => <option key={p}>{p}</option>)}</select>
        <select className="t-select" aria-label="Tahap" value={f.stage} onChange={(e) => set({ stage: e.target.value })}><option>Semua Tahap</option>{STAGES.map((s) => <option key={s}>{s}</option>)}</select>
        <select className="t-select" aria-label="Risiko" value={f.risk} onChange={(e) => set({ risk: e.target.value })}>{RISKS.map((r) => <option key={r}>{r}</option>)}</select>
        {user?.role !== "field" && <select className="t-select" aria-label="Petugas" value={f.officer} onChange={(e) => set({ officer: e.target.value })}><option>Semua Petugas</option>{officers.map((o) => <option key={o}>{o}</option>)}</select>}
        <select className="t-select" aria-label="Urutkan" value={f.sort} onChange={(e) => set({ sort: e.target.value })}>{SORTS.map((s) => <option key={s}>{s}</option>)}</select>
      </div>
      {active.length > 0 && <div className="t-filter-chips" style={{ marginTop: 12 }}>
        {active.map((k) => <button key={k} onClick={() => set({ [k]: DEFAULT_BEN_FILTERS[k] } as Partial<BenFilters>)} aria-label="Hapus filter">{k === "candidate" ? "Kandidat graduasi" : String(f[k])} <Icon name="close" size={12} /></button>)}
        <button className="t-btn t-btn-ghost t-btn-sm" style={{ border: 0, background: "none" }} onClick={() => setFilters({ ...DEFAULT_BEN_FILTERS })}>Reset filter</button>
      </div>}
      <div className="t-table-wrap" style={{ marginTop: 14 }}>
        {loading ? <div style={{ padding: "0 20px" }}><Skeleton rows={8} height={26} /></div> : rows.length === 0 ? <Empty icon="search" title="Tidak ada mustahik yang cocok" text="Ubah kata kunci atau reset filter untuk melihat data lain." action={<button className="t-btn" onClick={() => setFilters({ ...DEFAULT_BEN_FILTERS })}>Reset filter</button>} /> :
        <table className="t-table">
          <thead><tr><th>Mustahik</th><th>Program & Usaha</th><th>Petugas</th><th>Tahap</th><th>Monitoring</th><th>Risiko</th><th>Diperbarui</th></tr></thead>
          <tbody>{paged.rows.map((b) => <tr key={b.id} onClick={() => nav.openBen(b.id)} tabIndex={0} onKeyDown={(e) => e.key === "Enter" && nav.openBen(b.id)}>
            <td><div className="t-person"><Avatar name={b.name} photo={b.photo} color={b.color} /><div><b>{b.name}</b><small>{b.id}</small></div></div></td>
            <td title={b.businessType || ""}>{b.program}<small>{b.businessCategory || "-"}</small></td>
            <td>{b.officer || "-"}</td>
            <td><Badge tone={STAGE_TONE[b.stage || ""] || "gray"}>{b.stage || "-"}</Badge>{b.candidate && <small style={{ color: "#B45309", fontWeight: 600 }}>Kandidat graduasi</small>}</td>
            <td><Badge tone={MON_TONE[b.monitoring || ""] || "gray"} dot={false}>{b.monitoring || "-"}</Badge><small>{b.checkin !== "-" ? `Terakhir ${b.checkin}` : "Belum ada check-in"}</small></td>
            <td><span className="t-risk-dot" title={b.riskReason || ""}><i style={{ background: { Kritis: "#EF4444", Waspada: "#F59E0B", Perhatian: "#38BDF8", Aman: "#10B981" }[b.risk || "Aman"] }} />{b.risk || "-"}</span>{b.riskReason && <small className="clip" title={b.riskReason}>{b.riskReason}</small>}</td>
            <td style={{ whiteSpace: "nowrap" }}>{b.updatedAt ? new Date(b.updatedAt.replace(" ", "T") + (b.updatedAt.includes("T") ? "" : "Z")).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" }) : "-"}</td>
          </tr>)}</tbody>
        </table>}
      </div>
      {!loading && rows.length > 0 && <Pager {...paged} />}
    </section>
  </>;
}

// ---------------- Detail mustahik ----------------
const SECTIONS = ["Ringkasan", "Baseline", "Intervensi", "Monitoring", "Ekonomi", "Ketahanan RT", "Syariah", "Catatan Petugas", "Follow-up", "Asesmen Graduasi"] as const;

function Change({ c }: { c: any }) {
  if (c.change === null || c.change === undefined) return <span className="t-chg flat">—</span>;
  const good = c.lowerIsBetter ? c.change < 0 : c.change > 0;
  if (c.change === 0) return <span className="t-chg flat">• Tetap</span>;
  return <span className={"t-chg " + (good ? "up" : "down")}>{c.change > 0 ? "▲" : "▼"} {c.unit === "rp" ? rp(Math.abs(c.change), true) : fmtNum(Math.abs(c.change))}{c.changePct !== null && ` (${c.changePct > 0 ? "+" : ""}${c.changePct}%)`}</span>;
}
const val = (v: any, unit: string) => v === null || v === undefined || v === "" ? null : unit === "rp" ? rp(v) : unit === "n" ? fmtNum(v) : String(v);

export function BeneficiaryDetail({ id }: { id: string }) {
  const { user, refresh } = useData();
  const nav = useNav();
  const [d, loading, error] = useApi<any>(`/api/beneficiaries/${id}`, null);
  const [tab, setTab] = useState<(typeof SECTIONS)[number]>("Ringkasan");
  const [step, setStep] = useState<string | null>(null);
  const [stageOpen, setStageOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  if (error) return <ErrorNote text={error} retry={refresh} />;
  if (!d || d.id !== id) return <section className="t-card"><Skeleton rows={10} height={22} /></section>;
  const journeyStep = d.journey.find((j: any) => j.key === step) || null;
  const iconFor: Record<string, IconName> = { registration: "users", baseline: "report", intervention: "trend", monitoring: "clipboard", evaluation: "eye", graduation: "award" };
  const cls = (j: any) => j.status === "Selesai" ? "done" : j.status === "Berjalan" ? "run" : j.status === "Siap dievaluasi" ? "ready" : "";
  const cks: any[] = d.checkins || [];
  const series = (k: string) => [...cks].reverse().slice(-12).map((c) => ({ label: c.date.slice(3, 6) + " " + c.date.slice(-2), value: c[k] ?? null }));
  const isMgr = user?.role === "manager";
  const exportJourney = async () => { setBusy(true); try { await downloadPdf("journey", { id: d.id }); toast("Laporan perjalanan mustahik diunduh."); } catch (e: any) { toast(e.message, "error"); } finally { setBusy(false); } };

  return <>
    <section className="t-card">
      <div className="t-profile-head">
        <Avatar name={d.name} photo={d.photo} size={64} color={d.color} />
        <div><h1>{d.name}</h1>
          <div className="sub"><span>{d.id}</span>·<span>{d.program}</span>·<span>{d.businessType || "Usaha belum dicatat"}</span><Badge tone={STAGE_TONE[d.stage]}>{d.stage}</Badge><Badge tone={RISK_TONE[d.risk] || "gray"}>Risiko: {d.risk}</Badge><SampleNote show={d.sample} /></div>
        </div>
        <div className="t-actions">
          <button className="t-btn" disabled={busy} onClick={exportJourney}><Icon name="download" size={16} /> Ekspor</button>
          {isMgr && <button className="t-btn" onClick={() => nav.followup(d.id)}><Icon name="tasks" size={16} /> Jadwalkan Tindak Lanjut</button>}
          {isMgr && <button className="t-btn" onClick={() => setStageOpen(true)}><Icon name="award" size={16} /> Evaluasi Kemandirian</button>}
          {(isMgr || user?.role === "field") && <button className="t-btn t-btn-primary" onClick={() => nav.checkin(d.id)}><Icon name="clipboard" size={16} /> Mulai Check-in</button>}
        </div>
      </div>
      <div className="t-facts">
        <div><small>Petugas pendamping</small><b>{d.officer || "-"}</b></div>
        <div><small>Kategori usaha</small><b>{d.businessCategory || "-"}</b></div>
        <div><small>Tahap pertumbuhan</small><b>{d.stage}</b></div>
        <div><small>Progres keseluruhan</small><b>{d.progress}%</b><div className="t-progress"><span style={{ width: `${d.progress}%` }} /></div></div>
        <div><small>Monitoring terakhir</small><b>{d.lastMonitoring || "Belum ada"}</b></div>
        <div><small>Status monitoring</small><b><Badge tone={MON_TONE[d.monitoring] || "gray"} dot={false}>{d.monitoring}</Badge></b></div>
      </div>
    </section>

    <section className="t-card">
      <div className="t-card-head"><div><h2>Growth Journey</h2><p>Registrasi → Baseline → Intervensi → Monitoring → Evaluasi → Graduasi · klik tahap untuk detail</p></div></div>
      <div className="t-journey">{d.journey.map((j: any) => <button key={j.key} className={cls(j) + (step === j.key ? " sel" : "")} onClick={() => setStep(step === j.key ? null : j.key)} aria-expanded={step === j.key}>
        <span className="dot">{j.status === "Selesai" ? <Icon name="check" size={16} /> : <Icon name={iconFor[j.key]} size={16} />}</span><b>{j.title}</b><small>{j.date || j.status}</small></button>)}</div>
      {journeyStep && <div className="t-journey-detail">
        <div><small>Status</small><b>{journeyStep.status}</b></div>
        <div><small>Tanggal selesai</small><b>{journeyStep.date || "—"}</b></div>
        <div><small>Petugas</small><b>{journeyStep.officer || "—"}</b></div>
        <div><small>Dokumen terkait</small><b>{journeyStep.documents.length ? journeyStep.documents.join(", ") : "Belum ada dokumen"}</b></div>
        <div className="full"><small>Catatan</small><span>{journeyStep.notes}</span></div>
      </div>}
    </section>

    <div className="t-tabs" role="tablist">{SECTIONS.map((s) => <button key={s} role="tab" aria-selected={tab === s} className={tab === s ? "active" : ""} onClick={() => setTab(s)}>{s}{s === "Monitoring" && <em>{cks.length}</em>}{s === "Intervensi" && <em>{d.interventions.length}</em>}{s === "Follow-up" && <em>{d.followups.length}</em>}</button>)}</div>

    {tab === "Ringkasan" && <div className="t-detail-grid">
      <section className="t-card">
        <div className="t-card-head"><div><h2>Sebelum vs Sesudah</h2><p>Baseline {d.baseline ? `(${d.baseline.date})` : ""} dibanding data terbaru · perubahan yang teramati, bukan klaim sebab-akibat</p></div><SampleNote show={d.sample} /></div>
        <table className="t-compare"><thead><tr><th>Indikator</th><th>Baseline</th><th>Terbaru</th><th>Perubahan</th></tr></thead>
          <tbody>{d.comparison.map((c: any) => <tr key={c.key}>
            <td>{c.label}</td>
            {[c.baseline, c.latest].map((v, i) => { const s = val(v, c.unit); return s === null ? <td key={i} className="na">Belum ada data</td> : <td key={i}>{s}</td>; })}
            <td>{c.unit === "text" ? (c.baseline && c.latest ? (c.baseline === c.latest ? <span className="t-chg flat">• Tetap</span> : <span className={"t-chg " + (c.latest === "Terpenuhi" ? "up" : "down")}>{c.latest === "Terpenuhi" ? "▲ Membaik" : "▼ Berubah"}</span>) : <span className="t-chg flat">—</span>) : <Change c={c} />}</td>
          </tr>)}</tbody></table>
        <p className="t-meta" style={{ marginTop: 10 }}>"Belum ada data" berarti indikator belum pernah diukur — berbeda dengan nilai nol.</p>
      </section>
      <div className="t-stack">
        <section className="t-card"><div className="t-card-head"><div><h3>Temuan Early Warning</h3><p>Aturan transparan dari data monitoring</p></div></div>
          {d.issues.length === 0 ? <Empty title="Tidak ada temuan" text="Kondisi mustahik terpantau aman." /> : d.issues.map((i: any, k: number) => <div className="t-list-row" key={k}>
            <span className={"tone-" + (RISK_TONE[i.severity] || "blue")}><Icon name="alert" size={16} /></span><div><b>{i.text}</b><p>Rekomendasi: {i.action}</p></div><Badge tone={RISK_TONE[i.severity]}>{i.severity}</Badge></div>)}
        </section>
        <section className="t-card"><div className="t-card-head"><div><h3>Profil</h3></div></div>
          <div className="t-kv">
            <div><small>Terdaftar</small>{d.registered}</div><div><small>Consent</small>{d.consentDate ? `Aktif · ${d.consentDate}` : "Belum tercatat"}</div>
            <div><small>Wilayah</small>{d.address || "-"}</div><div><small>Anggota keluarga</small>{d.familySize ? `${d.familySize} orang` : "-"}</div>
            <div><small>Telepon</small>{d.phone ? `${d.phone.slice(0, 4)}••••${d.phone.slice(-3)}` : "-"}</div><div><small>Program</small>{d.program}</div>
          </div>
          <p className="t-meta" style={{ marginTop: 12 }}><Icon name="shield" size={14} /> Kontak disamarkan. Akses profil ini dicatat di audit log.</p>
        </section>
      </div>
    </div>}

    {tab === "Baseline" && <section className="t-card"><div className="t-card-head"><div><h2>Baseline Sosial-Ekonomi</h2><p>Potret kondisi awal sebelum intervensi. Tidak pernah ditimpa oleh check-in.</p></div><SampleNote show={!!d.baseline?.is_sample} /></div>
      {!d.baseline ? <Empty icon="report" title="Baseline belum diisi" text="Lakukan asesmen baseline agar perkembangan dapat dibandingkan." action={(isMgr || user?.role === "field") ? <button className="t-btn t-btn-primary" onClick={() => nav.baseline(d.id)}>Isi Baseline</button> : undefined} /> :
        <div className="t-kv" style={{ gridTemplateColumns: "repeat(3,minmax(0,1fr))" }}>
          {[["Tanggal asesmen", d.baseline.date], ["Petugas", d.baseline.officer], ["Jenis usaha", d.baseline.business], ["Lama usaha", d.baseline.business_age], ["Tanggungan", d.baseline.dependents ? `${d.baseline.dependents} orang` : null],
            ["Kebutuhan dasar", d.baseline.basic_needs], ["Omzet / bulan", d.baseline.revenue != null ? rp(d.baseline.revenue) : null], ["Biaya usaha / bulan", d.baseline.expenses != null ? rp(d.baseline.expenses) : null],
            ["Pendapatan bersih", d.baseline.net_income != null ? rp(d.baseline.net_income) : null], ["Pendapatan rumah tangga", d.baseline.household_income != null ? rp(d.baseline.household_income) : null],
            ["Aset usaha", d.baseline.assets != null ? rp(d.baseline.assets) : null], ["Tabungan", d.baseline.savings != null ? rp(d.baseline.savings) : null], ["Utang", d.baseline.debt != null ? rp(d.baseline.debt) : null], ["Pelanggan", d.baseline.customers != null ? fmtNum(d.baseline.customers) : null]]
            .map(([k, v]) => <div key={k}><small>{k}</small>{v ?? <span className="t-meta">Belum ada data</span>}</div>)}
          {d.baseline.note && <div style={{ gridColumn: "1/-1" }}><small>Catatan asesmen</small>{d.baseline.note}</div>}
        </div>}
    </section>}

    {tab === "Intervensi" && <section className="t-card"><div className="t-card-head"><div><h2>Riwayat Intervensi</h2><p>Setiap dukungan tersimpan sebagai entri terpisah</p></div>{user?.role !== "admin" && <button className="t-btn t-btn-sm" onClick={() => nav.action("Catat Intervensi")}><Icon name="plus" size={14} /> Catat Intervensi</button>}</div>
      {d.interventions.length === 0 ? <Empty icon="trend" title="Belum ada intervensi" /> : d.interventions.map((i: any) => <div className="t-list-row" key={i.id}><span className="tone-green"><Icon name="trend" size={16} /></span><div><b>{i.type}</b><p>{i.description || "-"} · {i.officer}</p></div><em>{i.date}</em></div>)}
    </section>}

    {tab === "Monitoring" && <section className="t-card"><div className="t-card-head"><div><h2>Riwayat Monitoring</h2><p>{cks.length} check-in · tidak ada catatan yang ditimpa</p></div></div>
      {cks.length === 0 ? <Empty icon="clipboard" title="Belum ada check-in" action={(isMgr || user?.role === "field") ? <button className="t-btn t-btn-primary" onClick={() => nav.checkin(d.id)}>Mulai Check-in</button> : undefined} /> :
        <div className="t-table-wrap"><table className="t-table"><thead><tr><th>Tanggal</th><th>Petugas</th><th>Kondisi usaha</th><th>Pendapatan</th><th className="num">Omzet</th><th className="num">Pendapatan RT</th><th>Kelengkapan</th></tr></thead>
          <tbody>{cks.map((c) => <tr key={c.id} style={{ cursor: "default" }}><td>{c.date}{c.is_sample ? <small>Data contoh</small> : <small>Dikirim {new Date(c.created_at.replace(" ", "T") + "Z").toLocaleString("id-ID", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</small>}</td><td>{c.officer}</td><td>{c.business_condition}</td>
            <td><Badge tone={c.income_change?.startsWith("Meningkat") ? "green" : c.income_change?.startsWith("Menurun") ? "red" : "gray"} dot={false}>{c.income_change}</Badge></td>
            <td className="num">{c.revenue != null ? rp(c.revenue) : "—"}</td><td className="num">{c.household_income != null ? rp(c.household_income) : "—"}</td>
            <td><Badge tone={c.completeness >= 90 ? "green" : c.completeness >= 70 ? "blue" : "amber"} dot={false}>{c.completeness}%</Badge></td></tr>)}</tbody></table></div>}
    </section>}

    {tab === "Ekonomi" && <div className="t-grid-2">
      {[["revenue", "Omzet usaha / bulan", "#2563EB"], ["net_income", "Pendapatan bersih usaha", "#0EA5E9"], ["assets", "Aset usaha", "#10B981"], ["savings", "Tabungan", "#F59E0B"]].map(([k, label, color]) =>
        <section className="t-card" key={k}><div className="t-card-head"><div><h3>{label}</h3><p>12 check-in terakhir</p></div><SampleNote show={d.sample} /></div><LineChart points={series(k)} format={(v) => rp(v, true)} color={color} height={200} /></section>)}
    </div>}

    {tab === "Ketahanan RT" && <section className="t-card"><div className="t-card-head"><div><h2>Ketahanan Rumah Tangga</h2><p>Pemenuhan kebutuhan dasar, pendapatan, pengeluaran, dan kewajiban keluarga</p></div></div>
      {cks.length === 0 ? <Empty title="Belum ada data monitoring" /> : <div className="t-table-wrap"><table className="t-table"><thead><tr><th>Tanggal</th><th>Kebutuhan dasar</th><th className="num">Pendapatan RT</th><th className="num">Pengeluaran RT</th><th className="num">Tabungan</th><th className="num">Utang</th></tr></thead>
        <tbody>{cks.map((c) => <tr key={c.id} style={{ cursor: "default" }}><td>{c.date}</td><td>{c.basic_needs || "—"}</td><td className="num">{c.household_income != null ? rp(c.household_income) : "—"}</td><td className="num">{c.household_expenses != null ? rp(c.household_expenses) : "—"}</td><td className="num">{c.savings != null ? rp(c.savings) : "—"}</td><td className="num">{c.debt != null ? rp(c.debt) : "—"}</td></tr>)}</tbody></table></div>}
    </section>}

    {tab === "Syariah" && <section className="t-card"><div className="t-card-head"><div><h2>Indikator Kepatuhan Syariah</h2><p>Partisipasi edukasi keuangan syariah, pemahaman transaksi, dan praktik usaha</p></div></div>
      <Empty icon="shield" title="Belum diukur" text="Indikator syariah belum diaktifkan oleh admin lembaga, sehingga belum ada data yang ditampilkan. Aktifkan di Indicator Settings agar petugas dapat mencatatnya." />
    </section>}

    {tab === "Catatan Petugas" && <section className="t-card"><div className="t-card-head"><div><h2>Catatan Petugas Lapangan</h2><p>Observasi, hambatan, dan kebutuhan bantuan dari setiap kunjungan</p></div></div>
      {cks.filter((c) => c.note || c.obstacles || c.assistance_needed).length === 0 ? <Empty title="Belum ada catatan" /> : cks.filter((c) => c.note || c.obstacles || c.assistance_needed).map((c) =>
        <div className="t-list-row" key={c.id}><span className="tone-navy"><Icon name="clipboard" size={16} /></span><div><b>{c.officer}</b><p>{c.note}</p>{c.obstacles && <p><b style={{ display: "inline" }}>Hambatan:</b> {c.obstacles}</p>}{c.assistance_needed && <p><b style={{ display: "inline" }}>Butuh bantuan:</b> {c.assistance_needed}</p>}</div><em>{c.date}</em></div>)}
    </section>}

    {tab === "Follow-up" && <section className="t-card"><div className="t-card-head"><div><h2>Riwayat Tindak Lanjut</h2><p>Tugas yang terkait dengan mustahik ini</p></div>{isMgr && <button className="t-btn t-btn-sm" onClick={() => nav.followup(d.id)}><Icon name="plus" size={14} /> Jadwalkan Tindak Lanjut</button>}</div>
      {d.followups.length === 0 ? <Empty icon="tasks" title="Belum ada tindak lanjut" /> : d.followups.map((f: any) => <div className="t-list-row" key={f.id}><span className="tone-amber"><Icon name="tasks" size={16} /></span><div><b>{f.title}</b><p>{f.officer} · tenggat {f.dueLabel}{f.result ? ` · Hasil: ${f.result}` : ""}</p></div><Badge tone={f.status === "COMPLETED" ? "green" : f.status === "PENDING" ? "amber" : "blue"}>{({ PENDING: "Menunggu", "IN PROGRESS": "Dikerjakan", "NEEDS REVIEW": "Perlu review", COMPLETED: "Selesai" } as any)[f.status] || f.status}</Badge></div>)}
    </section>}

    {tab === "Asesmen Graduasi" && <div className="t-detail-grid">
      <section className="t-card"><div className="t-card-head"><div><h2>Asesmen Graduasi</h2><p>Kriteria awal yang transparan. Bobot dan skor tertimbang belum dikonfigurasi lembaga.</p></div><Badge tone={d.assessmentSummary.missing ? "amber" : d.assessmentSummary.met >= 4 ? "green" : "blue"}>{d.assessmentSummary.met}/{d.assessmentSummary.total} terpenuhi</Badge></div>
        <div className="t-dims">{d.assessment.map((a: any) => <div className="t-dim" key={a.name}><b>{a.name}</b><Badge tone={a.status === "Terpenuhi" ? "green" : a.status === "Data kurang" ? "amber" : "gray"}>{a.status}</Badge><p>{a.evidence}</p></div>)}</div>
      </section>
      <section className="t-card"><div className="t-card-head"><div><h3>Rekomendasi</h3></div></div>
        <p style={{ fontSize: 16, fontWeight: 700, margin: "0 0 8px" }}>{d.assessmentSummary.recommendation}</p>
        <div className="t-info"><Icon name="shield" size={16} /><span>Sistem tidak pernah menetapkan graduasi otomatis. Keputusan akhir memerlukan tinjauan dan persetujuan manajer yang berwenang.</span></div>
        {d.stageHistory.length > 0 && <><h4 style={{ margin: "16px 0 4px", fontSize: 13 }}>Riwayat evaluasi</h4>{d.stageHistory.map((h: any) => <div className="t-list-row" key={h.id}><span className="tone-green"><Icon name="award" size={16} /></span><div><b>{h.from_stage} → {h.to_stage}</b><p>{h.reason} · {h.actor}</p></div><em>{h.date}</em></div>)}</>}
        {isMgr && <button className="t-btn t-btn-primary" style={{ marginTop: 14, width: "100%" }} onClick={() => setStageOpen(true)}>Evaluasi Kemandirian</button>}
      </section>
    </div>}

    {stageOpen && <StageDialog d={d} close={() => setStageOpen(false)} />}
  </>;
}

function StageDialog({ d, close }: { d: any; close: () => void }) {
  const { refresh } = useData();
  const [stage, setStage] = useState(d.stage);
  const [reason, setReason] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const submit = async () => {
    setBusy(true); setErr("");
    try { await api(`/api/beneficiaries/${d.id}/stage`, { method: "PATCH", body: { stage, reason, confirm } }); toast(`Tahap ${d.name} diubah ke ${stage}.`); close(); refresh(); }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  const ok = stage !== d.stage && reason.trim().length >= 10 && (stage !== "Graduated" || confirm);
  return <Confirm title="Evaluasi Kemandirian" text={`Ubah tahap pertumbuhan ${d.name}. Perubahan tercatat di riwayat evaluasi dan audit log.`} confirmLabel="Simpan perubahan tahap" busy={busy} disabled={!ok} onConfirm={submit} onClose={close}>
    <div className="t-info warn"><Icon name="alert" size={16} /><span>Asesmen saat ini: <b>{d.assessmentSummary.met}/{d.assessmentSummary.total}</b> kriteria terpenuhi — {d.assessmentSummary.recommendation.toLowerCase()}.</span></div>
    <label className="t-field">Tahap baru<select className="t-select" value={stage} onChange={(e) => setStage(e.target.value)}>{STAGES.map((s) => <option key={s}>{s}</option>)}</select>
      <small>Saat ini: {d.stage}</small></label>
    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{STAGES.map((s) => <span key={s} style={{ width: 14, height: 6, borderRadius: 3, background: STAGES.indexOf(s) <= STAGES.indexOf(stage) ? STAGE_COLOR[stage] : "#E5EAF2" }} />)}</div>
    <label className="t-field"><span>Alasan & bukti <span className="req">*</span></span><textarea className="t-textarea" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Contoh: Pendapatan bersih stabil di atas baseline selama 3 periode, kebutuhan dasar terpenuhi." />
      <small className={reason && reason.trim().length < 10 ? "err" : ""}>Minimal 10 karakter.</small></label>
    {stage === "Graduated" && <label style={{ display: "flex", gap: 8, fontSize: 13.5, alignItems: "flex-start" }}><input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} /> Saya telah meninjau bukti dan menyetujui graduasi mustahik ini sebagai manajer yang berwenang.</label>}
    {err && <ErrorNote text={err} />}
  </Confirm>;
}
