import { useMemo, useState } from "react";
import { api } from "../api";
import { Icon, useData, useApi, useNav, Badge, Skeleton, Empty, ErrorNote, StatCard, Modal, fmtNum, toast, todayIso } from "../core";

type Task = { id: number; title: string; beneficiary_name: string; beneficiary_id: string | null; program: string; officer: string; due: string; dueLabel: string;
  status: "PENDING" | "IN PROGRESS" | "NEEDS REVIEW" | "COMPLETED"; priority: string; instruction: string | null; result: string | null; decision: string | null;
  category: string | null; created_at: string | null; completed_at: string | null };
const COLS: [Task["status"], string, string][] = [
  ["PENDING", "Belum dimulai", "Ditugaskan, belum dikerjakan petugas"],
  ["IN PROGRESS", "Dikerjakan", "Petugas sedang menindaklanjuti"],
  ["NEEDS REVIEW", "Menunggu review", "Hasil dikirim, perlu keputusan manajer"],
  ["COMPLETED", "Selesai", "Disetujui manajer"],
];
const LABEL = Object.fromEntries(COLS.map(([k, l]) => [k, l]));
const PRI_TONE: Record<string, string> = { Tinggi: "red", Sedang: "amber", Rendah: "blue", Selesai: "green" };
const DAY = 864e5;
const days = (a: string, b: string) => Math.round((new Date(b + "T00:00:00").getTime() - new Date(a + "T00:00:00").getTime()) / DAY);

export default function Followups() {
  const { user } = useData();
  const nav = useNav();
  const isMgr = user?.role === "manager";
  const [tasks, loading, error] = useApi<Task[]>("/api/followups", []);
  const [view, setView] = useState<"board" | "list">("board");
  const [q, setQ] = useState("");
  const [officer, setOfficer] = useState("Semua Petugas");
  const [priority, setPriority] = useState("Semua Prioritas");
  const [category, setCategory] = useState("Semua Kategori");
  const [quick, setQuick] = useState<"" | "late" | "review">("");
  const [open, setOpen] = useState<Task | null>(null);
  const today = todayIso();
  const late = (t: Task) => t.status !== "COMPLETED" && t.due < today;

  const officers = useMemo(() => [...new Set(tasks.map((t) => t.officer))].sort(), [tasks]);
  const categories = useMemo(() => [...new Set(tasks.map((t) => t.category).filter(Boolean) as string[])].sort(), [tasks]);
  const list = tasks.filter((t) => (officer === "Semua Petugas" || t.officer === officer) && (priority === "Semua Prioritas" || t.priority === priority)
    && (category === "Semua Kategori" || t.category === category) && (!quick || (quick === "late" ? late(t) : t.status === "NEEDS REVIEW"))
    && (!q || `${t.title} ${t.beneficiary_name} ${t.beneficiary_id || ""}`.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => Number(late(b)) - Number(late(a)) || a.due.localeCompare(b.due));

  const active = tasks.filter((t) => t.status !== "COMPLETED");
  const done30 = tasks.filter((t) => t.status === "COMPLETED" && t.completed_at && days(t.completed_at, today) <= 30);
  const durations = tasks.filter((t) => t.status === "COMPLETED" && t.completed_at && t.created_at).map((t) => days(t.created_at!, t.completed_at!));
  const avg = durations.length ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) : null;

  return <>
    <div className="t-page-head"><div><h1>Follow-up Management</h1><p>Setiap peringatan dan permintaan mustahik ditindaklanjuti oleh petugas, lalu ditinjau manajer sebelum dinyatakan selesai.</p></div>
      {isMgr && <div className="t-actions"><button className="t-btn t-btn-primary" onClick={() => nav.followup()}><Icon name="plus" size={16} /> Buat Tindak Lanjut</button></div>}</div>
    {error && <ErrorNote text={error} />}

    <div className="t-stats">
      <StatCard label="Tugas aktif" value={fmtNum(active.length)} note={`${active.filter((t) => t.priority === "Tinggi").length} prioritas tinggi`} icon="tasks" tone="blue" active={!quick} onClick={() => setQuick("")} />
      <StatCard label="Melewati tenggat" value={fmtNum(active.filter(late).length)} note="Perlu dihubungi atau dijadwalkan ulang" icon="clock" tone="red" active={quick === "late"} onClick={() => setQuick(quick === "late" ? "" : "late")} />
      <StatCard label="Menunggu review" value={fmtNum(tasks.filter((t) => t.status === "NEEDS REVIEW").length)} note="Hasil lapangan menunggu keputusan" icon="check" tone="amber" active={quick === "review"} onClick={() => setQuick(quick === "review" ? "" : "review")} />
      <StatCard label="Selesai 30 hari" value={fmtNum(done30.length)} note={avg == null ? "Belum ada data durasi" : `Rata-rata ${avg} hari dari ditugaskan`} icon="award" tone="green" />
    </div>

    <section className="t-card">
      <div className="t-toolbar" style={{ marginBottom: 14 }}>
        <label className="t-search-inline"><Icon name="search" size={16} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari tugas atau mustahik..." aria-label="Cari tugas" /></label>
        <select className="t-select" aria-label="Petugas" value={officer} onChange={(e) => setOfficer(e.target.value)}><option>Semua Petugas</option>{officers.map((o) => <option key={o}>{o}</option>)}</select>
        <select className="t-select" aria-label="Prioritas" value={priority} onChange={(e) => setPriority(e.target.value)}><option>Semua Prioritas</option><option>Tinggi</option><option>Sedang</option><option>Rendah</option></select>
        <select className="t-select" aria-label="Kategori" value={category} onChange={(e) => setCategory(e.target.value)}><option>Semua Kategori</option>{categories.map((c) => <option key={c}>{c}</option>)}</select>
        <div className="t-seg" role="group" aria-label="Tampilan"><button className={view === "board" ? "active" : ""} onClick={() => setView("board")}>Papan</button><button className={view === "list" ? "active" : ""} onClick={() => setView("list")}>Daftar</button></div>
      </div>

      {loading && !tasks.length ? <Skeleton rows={8} height={34} /> : tasks.length === 0 ? <Empty icon="tasks" title="Belum ada tugas tindak lanjut" text="Tugas dibuat dari Early Warning, detail mustahik, atau tombol Buat Tindak Lanjut." /> :
        view === "board" ? <div className="t-board">{COLS.map(([k, l, hint]) => { const col = list.filter((t) => t.status === k); const shown = k === "COMPLETED" ? col.slice(0, 8) : col; return <div key={k} className="t-col">
          <header><span>{l}</span><em>{col.length}</em></header>
          {col.length === 0 ? <p>{hint}</p> : shown.map((t) => <TaskCard key={t.id} t={t} late={late(t)} onOpen={() => setOpen(t)} />)}
          {shown.length < col.length && <p>+{col.length - shown.length} tugas selesai lainnya — gunakan tampilan Daftar.</p>}
        </div>; })}</div>
        : list.length === 0 ? <Empty icon="search" title="Tidak ada tugas pada filter ini" /> :
        <div className="t-table-wrap"><table className="t-table"><thead><tr><th>Tugas</th><th>Mustahik</th><th>Petugas</th><th>Tenggat</th><th>Prioritas</th><th>Status</th></tr></thead>
          <tbody>{list.map((t) => <tr key={t.id} onClick={() => setOpen(t)}><td className="wrap"><b>{t.title}</b><small>{t.category || "-"}</small></td><td>{t.beneficiary_name}<small>{t.program}</small></td><td>{t.officer}</td>
            <td style={late(t) ? { color: "#DC2626", fontWeight: 600 } : undefined}>{t.dueLabel}{late(t) && <small style={{ color: "#DC2626" }}>Lewat {days(t.due, today)} hari</small>}</td>
            <td><Badge tone={PRI_TONE[t.priority]}>{t.priority}</Badge></td><td><Badge tone={t.status === "COMPLETED" ? "green" : t.status === "NEEDS REVIEW" ? "amber" : "gray"} dot={false}>{LABEL[t.status]}</Badge></td></tr>)}</tbody></table></div>}
    </section>
    {open && <TaskModal t={tasks.find((x) => x.id === open.id) || open} isMgr={isMgr} officers={officers} close={() => setOpen(null)} />}
  </>;
}

function TaskCard({ t, late, onOpen }: { t: Task; late: boolean; onOpen: () => void }) {
  const returned = t.status === "IN PROGRESS" && !!t.decision;
  return <button className={"t-task" + (returned ? " returned" : "")} onClick={onOpen}>
    <div className="top"><Badge tone={PRI_TONE[t.priority]}>{t.priority}</Badge><span className={"due" + (late ? " late" : "")}>{late ? "Lewat · " : ""}{t.dueLabel}</span></div>
    <b>{t.title}</b><small>{t.beneficiary_name} · {t.program}</small>
    <small><Icon name="person" size={12} /> {t.officer}{t.category ? ` · ${t.category}` : ""}</small>
    {returned && <small style={{ color: "#B45309", fontWeight: 600 }}>Dikembalikan untuk diperbaiki</small>}
  </button>;
}

function TaskModal({ t, isMgr, officers, close }: { t: Task; isMgr: boolean; officers: string[]; close: () => void }) {
  const { refresh } = useData();
  const nav = useNav();
  const [officer, setOfficer] = useState(t.officer);
  const [due, setDue] = useState(t.due);
  const [priority, setPriority] = useState(t.priority === "Selesai" ? "Sedang" : t.priority);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const editable = isMgr && (t.status === "PENDING" || t.status === "IN PROGRESS");
  const changed = officer !== t.officer || due !== t.due || priority !== t.priority;
  const patch = async (body: Record<string, unknown>, msg: string) => {
    setBusy(true); setErr("");
    try { await api(`/api/followups/${t.id}`, { method: "PATCH", body }); toast(msg); refresh(); close(); }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  return <Modal wide title={t.title} subtitle={`${t.beneficiary_name} · ${t.program}${t.category ? ` · ${t.category}` : ""}`} onClose={close} footer={<>
    <button className="t-btn" onClick={close}>Tutup</button>
    {editable && <button className="t-btn t-btn-primary" disabled={busy || !changed} onClick={() => patch({ officer, due, priority }, "Perubahan tugas disimpan.")}>Simpan perubahan</button>}
    {isMgr && t.status === "NEEDS REVIEW" && <>
      <button className="t-btn" disabled={busy || note.trim().length < 5} onClick={() => patch({ status: "IN PROGRESS", decision: `Dikembalikan: ${note.trim()}` }, "Tugas dikembalikan ke petugas.")}>Kembalikan ke petugas</button>
      <button className="t-btn t-btn-primary" disabled={busy} onClick={() => patch({ status: "COMPLETED", decision: note.trim() ? `Disetujui: ${note.trim()}` : "Disetujui" }, "Tugas disetujui dan selesai.")}>Setujui & selesaikan</button>
    </>}
  </>}>
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
      <Badge tone={t.status === "COMPLETED" ? "green" : t.status === "NEEDS REVIEW" ? "amber" : "gray"} dot={false}>{LABEL[t.status]}</Badge>
      <Badge tone={PRI_TONE[t.priority]}>{t.priority}</Badge>
      <span className="t-meta">Ditugaskan {t.created_at ? new Date(t.created_at + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }) : "-"} · tenggat {t.dueLabel}{t.completed_at ? ` · selesai ${new Date(t.completed_at + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "short" })}` : ""}</span>
      {t.beneficiary_id && <button className="t-btn t-btn-sm" style={{ marginLeft: "auto" }} onClick={() => { close(); nav.openBen(t.beneficiary_id!); }}>Buka profil mustahik</button>}
    </div>
    <div className="t-field">Instruksi / rencana tindakan<div className="t-note-box">{t.instruction || "Tidak ada instruksi tertulis."}</div></div>
    <div className="t-field">Hasil dari petugas ({t.officer})<div className="t-note-box">{t.result || "Petugas belum mengirim hasil."}</div></div>
    {t.decision && <div className="t-field">Keputusan manajer<div className={"t-note-box" + (t.status === "IN PROGRESS" ? " warn" : "")}>{t.decision}</div></div>}
    {editable && <div className="t-grid-3">
      <label className="t-field">Petugas<select className="t-select" value={officer} onChange={(e) => setOfficer(e.target.value)}>{[...new Set([t.officer, ...officers])].map((o) => <option key={o}>{o}</option>)}</select></label>
      <label className="t-field">Tenggat<input type="date" className="t-input" value={due} onChange={(e) => setDue(e.target.value)} /></label>
      <label className="t-field">Prioritas<select className="t-select" value={priority} onChange={(e) => setPriority(e.target.value)}><option>Tinggi</option><option>Sedang</option><option>Rendah</option></select></label>
    </div>}
    {isMgr && t.status === "NEEDS REVIEW" && <label className="t-field">Catatan keputusan<textarea className="t-textarea" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Wajib diisi bila dikembalikan (min. 5 karakter); opsional bila disetujui." /></label>}
    {!isMgr && <p className="t-meta">Hanya manajer program yang dapat mengubah atau menyetujui tugas.</p>}
    {err && <ErrorNote text={err} />}
  </Modal>;
}
