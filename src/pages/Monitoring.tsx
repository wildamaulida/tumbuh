import { useState } from "react";
import { api } from "../api";
import { Icon, useData, useApi, useNav, Badge, Avatar, Skeleton, Empty, ErrorNote, Modal, toast, RISK_TONE, STAGE_TONE , type FollowupPreset } from "../core";
import { getDrafts, getOutbox, Money, Choice } from "./CheckinWizard";

type Item = { id: string; name: string; program: string; officer: string; stage: string; risk: string; due: string; dueLabel: string; daysLate: number; last: string | null; reason: string | null; photo?: string | null; color?: string };
type Done = { checkinId: number; id: string; name: string; program: string; officer: string; date: string; submitted: string; completeness: number; income: string; review: string; sample: boolean };
type Schedule = { upcoming: Item[]; overdue: Item[]; completed: Done[]; additional: Item[]; quality: { avgComplete: number | null; incomplete: number; noBaseline: number; total: number } };
const MON = ["JAN", "FEB", "MAR", "APR", "MEI", "JUN", "JUL", "AGU", "SEP", "OKT", "NOV", "DES"];

export default function Monitoring() {
  const { user, filters, refresh } = useData();
  const nav = useNav();
  const [tab, setTab] = useState<"overdue" | "upcoming" | "completed" | "additional">("overdue");
  const [s, loading, error] = useApi<Schedule | null>(`/api/monitoring/schedule?program=${encodeURIComponent(filters.program)}`, null);
  const canCheckin = user?.role === "manager" || user?.role === "field";
  const drafts = Object.entries(getDrafts());
  const queued = Object.keys(getOutbox()).length;
  const tabs: [typeof tab, string, number][] = [["overdue", "Terlambat & jatuh tempo", s?.overdue.length ?? 0], ["upcoming", "Mendatang", s?.upcoming.length ?? 0], ["completed", "Selesai (30 hari)", s?.completed.length ?? 0], ["additional", "Perlu kunjungan tambahan", s?.additional.length ?? 0]];
  const list = s ? (tab === "completed" ? s.completed : s[tab]) : [];
  return <>
    <div className="t-page-head">
      <div><h1>Monitoring & Check-in</h1><p>Jadwal kunjungan, kualitas data monitoring, dan pengisian check-in terpandu · {filters.program}</p></div>
      {canCheckin && <div className="t-actions"><button className="t-btn t-btn-primary" onClick={() => nav.checkin()}><Icon name="clipboard" size={16} /> Mulai Check-in</button></div>}
    </div>
    {error && <ErrorNote text={error} retry={refresh} />}
    {(drafts.length > 0 || queued > 0) && <div className="t-info warn"><Icon name="clock" size={16} /><span>
      {drafts.length > 0 && <>Ada {drafts.length} draft check-in di perangkat ini: {drafts.map(([id, d]) => <button key={id} className="t-btn t-btn-sm" style={{ margin: "2px 4px" }} onClick={() => nav.checkin(id)}>Lanjutkan {d.name || id}</button>)}</>}
      {queued > 0 && <> {queued} check-in menunggu dikirim ulang saat koneksi tersedia.</>}</span></div>}
    <div className="t-dash-grid">
      <section className="t-card">
        <div className="t-tabs" role="tablist" style={{ margin: "-6px -4px 8px" }}>{tabs.map(([k, l, n]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "active" : ""} onClick={() => setTab(k)}>{l}<em>{n}</em></button>)}</div>
        {loading && !s ? <Skeleton rows={8} height={30} /> : list.length === 0 ? <Empty title={tab === "overdue" ? "Tidak ada check-in terlambat" : "Tidak ada data"} text={tab === "overdue" ? "Semua mustahik terpantau sesuai jadwal." : undefined} /> :
          tab === "completed" ? (list as Done[]).slice(0, 40).map((c) => <div key={c.checkinId} className="t-sched-row" style={{ gridTemplateColumns: "minmax(0,1.4fr) minmax(0,1fr) auto auto" }}>
            <div><b style={{ fontSize: 14 }}>{c.name}</b><small style={{ display: "block", color: "var(--c-text-2)", fontSize: 12.5 }}>{c.program} · {c.id}</small></div>
            <div style={{ fontSize: 13.5 }}>{c.officer}<small style={{ display: "block", color: "var(--c-text-2)", fontSize: 12.5 }}>Kunjungan {c.date}</small></div>
            <div className="t-sched-badges"><Badge tone={c.income?.startsWith("Meningkat") ? "green" : c.income?.startsWith("Menurun") ? "red" : "gray"} dot={false}>{c.income}</Badge><Badge tone={c.completeness >= 90 ? "green" : c.completeness >= 70 ? "blue" : "amber"} dot={false}>Lengkap {c.completeness}%</Badge></div>
            <button className="t-btn t-btn-sm" onClick={() => nav.openBen(c.id)}>Lihat Riwayat</button>
          </div>) :
          (list as Item[]).slice(0, 40).map((b) => { const d = new Date(b.due + "T00:00:00"); const late = b.daysLate > 0; return <div key={b.id} className="t-sched-row">
            <div className={"t-date" + (late ? " late" : "")}><b>{d.getDate()}</b><span>{MON[d.getMonth()]}</span></div>
            <div style={{ display: "flex", gap: 10, alignItems: "center", minWidth: 0 }}><Avatar name={b.name} photo={b.photo} color={b.color} size={34} /><div style={{ minWidth: 0 }}><b style={{ fontSize: 14 }}>{b.name}</b><small style={{ display: "block", color: "var(--c-text-2)", fontSize: 12.5 }}>{b.program} · {b.id}</small></div></div>
            <div style={{ fontSize: 13.5 }}>{b.officer}<small style={{ display: "block", color: "var(--c-text-2)", fontSize: 12.5 }}>Terakhir: {b.last || "belum pernah"}</small></div>
            <div className="t-sched-badges">{late ? <Badge tone="red">Terlambat {b.daysLate} hari</Badge> : <Badge tone="blue" dot={false}>{-b.daysLate} hari lagi</Badge>}<Badge tone={RISK_TONE[b.risk]}>Risiko {b.risk}</Badge></div>
            <div className="t-actions">{canCheckin ? <button className="t-btn t-btn-sm t-btn-primary" onClick={() => nav.checkin(b.id)}>Mulai Check-in</button> : <button className="t-btn t-btn-sm" onClick={() => nav.openBen(b.id)}>Lihat</button>}</div>
          </div>; })}
        {list.length > 40 && <p className="t-meta" style={{ marginTop: 10 }}>Menampilkan 40 dari {list.length}. Gunakan Data Mustahik untuk penyaringan lebih lanjut.</p>}
      </section>
      <div className="t-stack">
        <section className="t-card"><div className="t-card-head"><div><h3>Kualitas Data Monitoring</h3><p>Check-in 30 hari terakhir</p></div></div>
          {!s ? <Skeleton rows={4} /> : <div className="t-quality">
            <div className="row"><span>Rata-rata kelengkapan</span><b>{s.quality.avgComplete ?? "—"}{s.quality.avgComplete !== null && "%"}</b></div>
            <div className="t-progress"><span style={{ width: `${s.quality.avgComplete ?? 0}%` }} /></div>
            <div className="row"><span>Check-in belum lengkap (&lt;70%)</span><b>{s.quality.incomplete}</b></div>
            <div className="row"><span>Mustahik tanpa baseline</span><b>{s.quality.noBaseline} dari {s.quality.total}</b></div>
            <div className="row"><span>Terlambat / jatuh tempo</span><b>{s.overdue.length}</b></div>
          </div>}
        </section>
        <section className="t-card"><div className="t-card-head"><div><h3>Aturan Monitoring</h3></div></div>
          <div className="t-quality" style={{ fontSize: 13.5, color: "var(--c-text-2)", lineHeight: 1.55 }}>
            <span>• Check-in dijadwalkan setiap 30 hari sejak kunjungan terakhir.</span>
            <span>• Lewat 45 hari: <Badge tone="amber">Waspada</Badge> · lewat 60 hari: <Badge tone="red">Kritis</Badge></span>
            <span>• Check-in baru tidak pernah menimpa catatan lama; duplikat pada tanggal yang sama memerlukan konfirmasi.</span>
          </div></section>
      </div>
    </div>
  </>;
}

export function FollowupModal({ beneficiaryId, preset, close }: { beneficiaryId?: string; preset?: FollowupPreset; close: () => void }) {
  const { beneficiaries, refresh } = useData();
  const [officers] = useApi<string[]>("/api/officers", []);
  const b = beneficiaries.find((x) => x.id === beneficiaryId);
  const [f, setF] = useState({ beneficiaryId: beneficiaryId || "", title: preset?.title || (b?.riskReason ? `Tindak lanjut: ${b.riskReason}` : ""), officer: b?.officer || "", due: new Date(Date.now() + (preset?.priority === "Tinggi" ? 3 : 5) * 864e5).toISOString().slice(0, 10), priority: preset?.priority || (b?.risk === "Kritis" ? "Tinggi" : "Sedang"), category: preset?.category || "Kunjungan", instruction: preset?.instruction || "", issueType: preset?.issueType || "" });
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const set = (k: string, v: string) => setF({ ...f, [k]: v });
  const officer = f.officer && officers.includes(f.officer) ? f.officer : officers[0] || "";
  const submit = async () => {
    if (!f.beneficiaryId || f.title.trim().length < 5) return setErr("Pilih mustahik dan tulis judul tugas (minimal 5 karakter).");
    setBusy(true); setErr("");
    try { await api("/api/followups", { method: "POST", body: { ...f, officer } }); toast("Tindak lanjut dijadwalkan dan dikirim ke petugas."); refresh(); close(); }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  return <Modal title="Jadwalkan Tindak Lanjut" subtitle="Tugas akan muncul di aplikasi petugas lapangan dan tercatat di audit log." onClose={close}
    footer={<><button className="t-btn" onClick={close}>Batal</button><button className="t-btn t-btn-primary" disabled={busy} onClick={submit}>{busy ? "Menyimpan..." : "Jadwalkan"}</button></>}>
    <label className="t-field">Mustahik<select className="t-select" value={f.beneficiaryId} onChange={(e) => set("beneficiaryId", e.target.value)} disabled={!!beneficiaryId}><option value="">Pilih mustahik...</option>{beneficiaries.map((x) => <option key={x.id} value={x.id}>{x.name} · {x.id}</option>)}</select></label>
    {b && <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><Badge tone={STAGE_TONE[b.stage || ""]}>{b.stage}</Badge><Badge tone={RISK_TONE[b.risk || "Aman"]}>Risiko {b.risk}</Badge>{b.riskReason && <span className="t-meta">{b.riskReason}</span>}</div>}
    <label className="t-field">Judul tugas<input className="t-input" value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="Contoh: Verifikasi penurunan omzet" /></label>
    <div className="t-grid-2">
      <label className="t-field">Petugas<select className="t-select" value={officer} onChange={(e) => set("officer", e.target.value)}>{officers.map((o) => <option key={o}>{o}</option>)}</select></label>
      <label className="t-field">Tenggat<input type="date" className="t-input" value={f.due} min={new Date().toISOString().slice(0, 10)} onChange={(e) => set("due", e.target.value)} /></label>
      <label className="t-field">Prioritas<select className="t-select" value={f.priority} onChange={(e) => set("priority", e.target.value)}><option>Tinggi</option><option>Sedang</option><option>Rendah</option></select></label>
      <label className="t-field">Kategori<select className="t-select" value={f.category} onChange={(e) => set("category", e.target.value)}><option>Kunjungan</option><option>Pendampingan usaha</option><option>Verifikasi data</option><option>Administrasi</option></select></label>
    </div>
    <label className="t-field">Rencana tindakan<textarea className="t-textarea" value={f.instruction} onChange={(e) => set("instruction", e.target.value)} placeholder="Apa yang perlu dilakukan petugas?" /></label>
    {err && <ErrorNote text={err} />}
  </Modal>;
}

export function BaselineModal({ beneficiaryId, close, mobile = false }: { beneficiaryId?: string; close: () => void; mobile?: boolean }) {
  const { beneficiaries, refresh } = useData();
  const candidates = beneficiaries.filter((b) => b.stage === "Baru Terdaftar" || b.id === beneficiaryId);
  const [f, setF] = useState<Record<string, any>>({ beneficiaryId: beneficiaryId || candidates[0]?.id || "", basicNeeds: "Terpenuhi sebagian" });
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const set = (k: string, v: any) => setF((x) => ({ ...x, [k]: v }));
  const b = beneficiaries.find((x) => x.id === f.beneficiaryId);
  const submit = async () => {
    if (!f.beneficiaryId) return setErr("Pilih mustahik.");
    if (f.revenue == null || f.householdIncome == null) return setErr("Omzet dan pendapatan rumah tangga wajib diisi sebagai titik pembanding.");
    setBusy(true); setErr("");
    try { await api("/api/baselines", { method: "POST", body: { ...f, business: f.business || b?.businessType } }); toast("Baseline tersimpan. Tahap mustahik menjadi Dalam Pendampingan."); refresh(); close(); }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  void mobile;
  return <><Modal wide title="Asesmen Baseline" subtitle="Kondisi awal sebelum intervensi — menjadi pembanding untuk semua check-in berikutnya." onClose={close}
    footer={<><button className="t-btn" onClick={close}>Batal</button><button className="t-btn t-btn-primary" disabled={busy} onClick={submit}>{busy ? "Menyimpan..." : "Simpan Baseline"}</button></>}>
    <label className="t-field">Mustahik<select className="t-select" value={f.beneficiaryId} onChange={(e) => set("beneficiaryId", e.target.value)} disabled={!!beneficiaryId}>
      {candidates.length === 0 && <option value="">Semua mustahik sudah memiliki baseline</option>}{candidates.map((x) => <option key={x.id} value={x.id}>{x.name} · {x.id}</option>)}</select>
      <small>Hanya mustahik tahap "Baru Terdaftar" yang belum punya baseline.</small></label>
    <div className="t-grid-3">
      <label className="t-field">Jenis usaha<input className="t-input" value={f.business ?? b?.businessType ?? ""} onChange={(e) => set("business", e.target.value)} /></label>
      <label className="t-field">Lama usaha<input className="t-input" value={f.businessAge || ""} onChange={(e) => set("businessAge", e.target.value)} placeholder="cth. 8 bulan" /></label>
      <label className="t-field">Jumlah tanggungan<input className="t-input" inputMode="numeric" value={f.dependents || ""} onChange={(e) => set("dependents", e.target.value.replace(/\D/g, ""))} /></label>
    </div>
    <div className="t-grid-3">
      <Money label="Omzet / bulan" name="revenue" form={f} set={set} required /><Money label="Biaya usaha / bulan" name="expenses" form={f} set={set} /><Money label="Aset usaha" name="assets" form={f} set={set} />
      <Money label="Pendapatan RT / bulan" name="householdIncome" form={f} set={set} required /><Money label="Tabungan" name="savings" form={f} set={set} /><Money label="Utang" name="debt" form={f} set={set} />
    </div>
    <label className="t-field">Jumlah pelanggan / bulan<input className="t-input" inputMode="numeric" value={f.customers ?? ""} onChange={(e) => set("customers", e.target.value.replace(/\D/g, ""))} /></label>
    <div className="t-field">Kebutuhan dasar<Choice options={["Terpenuhi", "Terpenuhi sebagian", "Belum terpenuhi"]} value={f.basicNeeds} onChange={(v) => set("basicNeeds", v)} /></div>
    <label className="t-field">Catatan asesmen<textarea className="t-textarea" value={f.note || ""} onChange={(e) => set("note", e.target.value)} /></label>
    {err && <ErrorNote text={err} />}
  </Modal></>;
}
