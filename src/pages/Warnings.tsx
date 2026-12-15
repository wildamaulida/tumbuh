import { useMemo, useState } from "react";
import { api } from "../api";
import { Icon, useData, useApi, useNav, Badge, Avatar, Skeleton, Empty, ErrorNote, StatCard, Modal, RISK_TONE, fmtNum, toast } from "../core";
import { Pager } from "./Beneficiaries";

type Item = { key: string; id: string; name: string; program: string; officer: string; stage: string; type: string; typeLabel: string; severity: "Kritis" | "Waspada" | "Perhatian";
  text: string; action: string; since: number; status: "Baru" | "Ditinjau" | "Ditindaklanjuti"; lastMonitoring: string;
  review: { actor: string; note: string; date: string } | null; followup: { id: number; title: string; status: string; officer: string; due: string; overdue: boolean } | null;
  photo?: string | null; color?: string };
type W = { items: Item[]; rules: [string, string][];
  summary: { total: number; people: number; newCritical: number; bySeverity: Record<string, number>; byStatus: Record<string, number>; byType: Record<string, number> } };
const TYPES: [string, string][] = [["overdue", "Check-in terlambat"], ["decline", "Pendapatan menurun"], ["business", "Kondisi usaha"], ["data", "Kualitas data"], ["review", "Tinjauan intervensi"]];
const STATUS_TONE: Record<string, string> = { Baru: "red", Ditinjau: "blue", Ditindaklanjuti: "green" };
const CATEGORY: Record<string, string> = { overdue: "Kunjungan", decline: "Pendampingan usaha", business: "Pendampingan usaha", data: "Verifikasi data", review: "Pendampingan usaha" };

export default function Warnings() {
  const { user, filters, setFilters, programs } = useData();
  const nav = useNav();
  const isMgr = user?.role === "manager";
  const [d, loading, error] = useApi<W | null>(`/api/warnings?program=${encodeURIComponent(filters.program)}`, null);
  const [status, setStatus] = useState<"Baru" | "Ditinjau" | "Ditindaklanjuti" | "Semua">("Baru");
  const [sev, setSev] = useState("Semua");
  const [type, setType] = useState("");
  const [officer, setOfficer] = useState("Semua Petugas");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [review, setReview] = useState<Item | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const reset = (fn: () => void) => { fn(); setPage(1); };

  const officers = useMemo(() => [...new Set((d?.items || []).map((i) => i.officer))].sort(), [d]);
  const base = useMemo(() => (d?.items || []).filter((i) => (sev === "Semua" || i.severity === sev) && (!type || i.type === type)
    && (officer === "Semua Petugas" || i.officer === officer) && (!q || i.name.toLowerCase().includes(q.toLowerCase()) || i.id.toLowerCase().includes(q.toLowerCase()))), [d, sev, type, officer, q]);
  const list = base.filter((i) => status === "Semua" || i.status === status);
  const pages = Math.max(1, Math.ceil(list.length / 10)), cur = Math.min(page, pages);
  const s = d?.summary;

  const assign = (i: Item) => nav.followup(i.id, { title: `Tindak lanjut: ${i.text}`, priority: i.severity === "Kritis" ? "Tinggi" : i.severity === "Waspada" ? "Sedang" : "Rendah", category: CATEGORY[i.type], instruction: i.action, issueType: i.type });

  return <>
    <div className="t-page-head"><div><h1>Early Warning</h1></div>
      <div className="t-actions"><button className="t-btn" onClick={() => setRulesOpen(true)}><Icon name="shield" size={16} /> Aturan deteksi</button><select className="t-select" aria-label="Program" value={filters.program} onChange={(e) => setFilters({ ...filters, program: e.target.value })}><option>Semua Program</option>{programs.map((p) => <option key={p}>{p}</option>)}</select></div></div>
    {error && <ErrorNote text={error} />}

    <div className="t-stats">
      <StatCard label="Kritis belum ditangani" value={s ? fmtNum(s.newCritical) : "–"} icon="alert" tone="red" active={status === "Baru" && sev === "Kritis"} onClick={() => reset(() => { setStatus("Baru"); setSev("Kritis"); })} />
      <StatCard label="Belum ditangani" value={s ? fmtNum(s.byStatus.Baru) : "–"} icon="bell" tone="amber" active={status === "Baru" && sev === "Semua"} onClick={() => reset(() => { setStatus("Baru"); setSev("Semua"); })} />
      <StatCard label="Sedang ditindaklanjuti" value={s ? fmtNum(s.byStatus.Ditindaklanjuti) : "–"} icon="tasks" tone="green" active={status === "Ditindaklanjuti"} onClick={() => reset(() => { setStatus("Ditindaklanjuti"); setSev("Semua"); })} />
      <StatCard label="Total peringatan aktif" value={s ? fmtNum(s.total) : "–"} note={s ? `${s.people} mustahik` : ""} icon="users" tone="blue" active={status === "Semua" && sev === "Semua"} onClick={() => reset(() => { setStatus("Semua"); setSev("Semua"); setType(""); })} />
    </div>

    <section className="t-card">
        <div className="t-tabs" role="tablist" style={{ margin: "-6px -4px 12px" }}>
          {(["Baru", "Ditinjau", "Ditindaklanjuti", "Semua"] as const).map((k) => <button key={k} role="tab" aria-selected={status === k} className={status === k ? "active" : ""} onClick={() => reset(() => setStatus(k))}>
            {k === "Baru" ? "Belum ditangani" : k}<em>{k === "Semua" ? base.length : base.filter((i) => i.status === k).length}</em></button>)}
        </div>
        <div className="t-chips" style={{ marginBottom: 10 }}>
          <button className={!type ? "active" : ""} onClick={() => reset(() => setType(""))}>Semua jenis</button>
          {TYPES.map(([k, l]) => <button key={k} className={type === k ? "active" : ""} onClick={() => reset(() => setType(type === k ? "" : k))}>{l}<em>{s?.byType[k] ?? 0}</em></button>)}
        </div>
        <div className="t-toolbar" style={{ marginBottom: 6 }}>
          <label className="t-search-inline"><Icon name="search" size={16} /><input value={q} onChange={(e) => reset(() => setQ(e.target.value))} placeholder="Cari nama atau ID mustahik..." aria-label="Cari" /></label>
          <select className="t-select" aria-label="Tingkat" value={sev} onChange={(e) => reset(() => setSev(e.target.value))}><option>Semua</option><option>Kritis</option><option>Waspada</option><option>Perhatian</option></select>
          <select className="t-select" aria-label="Petugas" value={officer} onChange={(e) => reset(() => setOfficer(e.target.value))}><option>Semua Petugas</option>{officers.map((o) => <option key={o}>{o}</option>)}</select>
        </div>

        {loading && !d ? <Skeleton rows={8} height={34} /> : list.length === 0 ? <Empty icon="check" title={status === "Baru" ? "Semua peringatan sudah ditangani" : "Tidak ada peringatan pada filter ini"} text="Ubah filter untuk melihat peringatan lain." /> : <div>
          {list.slice((cur - 1) * 10, cur * 10).map((i) => <div key={i.key} className="t-warn-row">
            <i className={"sev-" + i.severity} aria-hidden />
            <button className="t-expand t-who" onClick={() => nav.openBen(i.id)}><Avatar name={i.name} photo={i.photo} color={i.color} size={36} /><div><b>{i.name}</b><small>{i.program} · {i.officer}</small></div></button>
            <div className="t-line"><div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}><Badge tone={RISK_TONE[i.severity]}>{i.severity}</Badge><b style={{ fontSize: 13.5 }}>{i.typeLabel}</b></div>
              <small title={i.text}>{i.action}</small></div>
            <div className="t-line"><Badge tone={STATUS_TONE[i.status]} dot={false}>{i.status === "Baru" ? "Belum ditangani" : i.status}</Badge>
              {i.followup ? <small>Tenggat {i.followup.due}{i.followup.overdue ? " (lewat)" : ""}</small>
                : i.review ? <small title={i.review.note}>Ditinjau {i.review.date}</small> : null}</div>
            <div className="t-actions">
              {isMgr && !i.followup && <button className="t-btn t-btn-sm t-btn-primary" onClick={() => assign(i)}>Tugaskan</button>}
              {isMgr && i.status === "Baru" && <button className="t-btn t-btn-sm" onClick={() => setReview(i)}>Tinjau</button>}
              {i.followup && <button className="t-btn t-btn-sm" onClick={() => nav.go("followup")}>Lihat tugas</button>}
              {!isMgr && <button className="t-btn t-btn-sm" onClick={() => nav.openBen(i.id)}>Detail</button>}
            </div>
          </div>)}
          <Pager page={cur} pages={pages} setPage={setPage} total={list.length} />
        </div>}
      </section>

    {rulesOpen && <Modal title="Aturan deteksi" onClose={() => setRulesOpen(false)}><div className="t-rules">{(d?.rules || []).map(([t, r]) => <div key={t}><b>{t}</b><p>{r}</p></div>)}</div></Modal>}
    {review && <ReviewModal item={review} close={() => setReview(null)} />}
  </>;
}

function ReviewModal({ item, close }: { item: Item; close: () => void }) {
  const { refresh } = useData();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const submit = async () => {
    setBusy(true); setErr("");
    try { await api("/api/warnings/review", { method: "POST", body: { beneficiaryId: item.id, type: item.type, note } }); toast(`Peringatan ${item.name} ditandai sudah ditinjau.`); refresh(); close(); }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  return <Modal title="Tinjau peringatan" subtitle={`${item.name} · ${item.program}`} onClose={close}
    footer={<><button className="t-btn" onClick={close}>Batal</button><button className="t-btn t-btn-primary" disabled={busy || note.trim().length < 5} onClick={submit}>{busy ? "Menyimpan..." : "Tandai ditinjau"}</button></>}>
    <div className="t-info warn"><Icon name="alert" size={16} /><span><b>{item.severity} · {item.typeLabel}</b><br />{item.text}</span></div>
    <label className="t-field"><span>Catatan tinjauan <span className="req">*</span></span><textarea className="t-textarea" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Contoh: Sudah dikonfirmasi via telepon, mustahik sedang sakit; kunjungan dijadwalkan minggu depan." /><small>Minimal 5 karakter. Tercatat di audit log.</small></label>
    {err && <ErrorNote text={err} />}
  </Modal>;
}
