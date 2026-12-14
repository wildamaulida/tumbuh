import { useEffect, useMemo, useState } from "react";
import { api } from "../api";
import { Icon, type IconName, Logo, useData, useApi, useNav, Badge, Avatar, Skeleton, Empty, ErrorNote, SampleNote, toast, NotificationBell, STAGE_TONE, RISK_TONE, MON_TONE, rp, timeAgo } from "../core";
import { getDrafts, getOutbox, syncOutbox, dropDraft } from "./CheckinWizard";
import "./field.css";

type Tab = "home" | "people" | "checkin" | "tasks" | "profile";
const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: "home", label: "Beranda", icon: "home" }, { id: "people", label: "Mustahik", icon: "users" }, { id: "checkin", label: "Check-in", icon: "clipboard" },
  { id: "tasks", label: "Tugas", icon: "tasks" }, { id: "profile", label: "Profil", icon: "person" },
];
const STATUS_LABEL: Record<string, string> = { PENDING: "Belum dimulai", "IN PROGRESS": "Dikerjakan", "NEEDS REVIEW": "Menunggu review", COMPLETED: "Selesai" };

function useOnline() {
  const [on, setOn] = useState(navigator.onLine);
  useEffect(() => { const a = () => setOn(true), b = () => setOn(false); window.addEventListener("online", a); window.addEventListener("offline", b); return () => { window.removeEventListener("online", a); window.removeEventListener("offline", b); }; }, []);
  return on;
}

export default function FieldApp({ onExit, onAction }: { onExit: () => void; onAction: (label: string) => void }) {
  const { user, beneficiaries, refresh, version, logout } = useData();
  const nav = useNav();
  const online = useOnline();
  const [tab, setTab] = useState<Tab>("home");
  const [open, setOpen] = useState<string | null>(null);
  const [task, setTask] = useState<any>(null);
  const [syncing, setSyncing] = useState(false);
  const [tick, setTick] = useState(0); // render ulang setelah draft/outbox berubah
  const [sched, , schedErr] = useApi<any>("/api/monitoring/schedule", null);
  const [tasks, tasksLoading] = useApi<any[]>("/api/followups", []);
  const drafts = useMemo(() => Object.entries(getDrafts()), [tick, version]);
  const outbox = useMemo(() => Object.values(getOutbox()), [tick, version]);
  const today = new Date().toISOString().slice(0, 10);
  const activeTasks = tasks.filter((t) => t.status !== "COMPLETED");
  const dueToday = activeTasks.filter((t) => t.due <= today);
  const sync = async (quiet = false) => {
    setSyncing(true);
    try { const r = await syncOutbox(); refresh(); setTick((x) => x + 1); if (!quiet) toast(r.left ? `${r.sent} terkirim, ${r.left} masih menunggu koneksi.` : r.sent ? `${r.sent} check-in tertunda berhasil dikirim.` : "Semua data sudah tersinkron.", r.left ? "error" : "success"); }
    finally { setSyncing(false); }
  };
  useEffect(() => { if (online && Object.keys(getOutbox()).length) sync(true); }, [online]);
  useEffect(() => { setTick((x) => x + 1); }, [version]);
  const go = (t: Tab) => { setTab(t); setOpen(null); document.querySelector(".f-screen")?.scrollTo(0, 0); };
  const hour = new Date().getHours();

  const Person = ({ b, right }: { b: any; right?: React.ReactNode }) => <button className="f-row" onClick={() => setOpen(b.id)}>
    <Avatar name={b.name} photo={b.photo} color={b.color} size={42} /><div><b>{b.name}</b><small>{b.program} · {b.id}</small>{b.reason && <small className="warn">{b.reason}</small>}</div>{right || <Icon name="chevron" size={18} />}</button>;

  return <div className="f-stage">
    {user?.role !== "field" && <div className="f-preview-bar"><button className="t-btn t-btn-sm" onClick={onExit}>← Kembali ke dashboard</button><span>Pratinjau aplikasi petugas lapangan</span></div>}
    <div className="f-phone">
      <header className="f-top">
        <Logo compact /><div className="f-top-title"><b>TUMBUH Field</b><small className={online ? "on" : "off"}><i />{online ? "Online" : "Offline — data disimpan di perangkat"}</small></div>
        <NotificationBell className="f-bell" size={20} onNavigate={(p) => go(p === "checkin" ? "checkin" : p === "tasks" ? "tasks" : "home")} />
      </header>

      <main className="f-screen">
        {open ? <MobileProfile id={open} back={() => setOpen(null)} /> : <>
          {tab === "home" && <div className="f-page">
            <div className="f-hello"><small>{hour < 11 ? "Selamat pagi" : hour < 15 ? "Selamat siang" : hour < 18 ? "Selamat sore" : "Selamat malam"},</small><h1>{user?.name}</h1><p>{beneficiaries.length} mustahik dampingan · {new Date().toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long" })}</p></div>
            {(outbox.length > 0 || !online) && <div className={"f-sync " + (online ? "" : "off")}><Icon name="sync" size={18} /><div><b>{outbox.length ? `${outbox.length} check-in menunggu dikirim` : "Sedang offline"}</b><small>{online ? "Tekan kirim untuk sinkronisasi sekarang" : "Check-in tetap bisa diisi dan disimpan"}</small></div>{online && outbox.length > 0 && <button disabled={syncing} onClick={() => sync()}>{syncing ? "..." : "Kirim"}</button>}</div>}
            <div className="f-stats">
              <button onClick={() => go("tasks")}><b>{dueToday.length}</b><span>Tugas hari ini</span></button>
              <button onClick={() => go("checkin")} className={sched?.overdue.length ? "late" : ""}><b>{sched ? sched.overdue.length : "–"}</b><span>Check-in terlambat</span></button>
              <button onClick={() => go("checkin")}><b>{drafts.length}</b><span>Draft</span></button>
            </div>
            <button className="f-cta" onClick={() => nav.checkin()}><Icon name="clipboard" size={22} /><span><b>Mulai Check-in</b><small>Formulir terpandu 6 langkah</small></span><Icon name="chevron" size={20} /></button>
            <div className="f-quick"><button onClick={() => onAction("Tambah Mustahik")}><Icon name="plus" size={18} />Tambah Mustahik</button><button onClick={() => onAction("Catat Intervensi")}><Icon name="trend" size={18} />Catat Intervensi</button><button onClick={() => nav.baseline()}><Icon name="report" size={18} />Isi Baseline</button></div>
            {schedErr && <ErrorNote text={schedErr} retry={refresh} />}
            <section><div className="f-title"><h2>Tugas hari ini</h2><button onClick={() => go("tasks")}>Semua</button></div>
              {tasksLoading && !tasks.length ? <Skeleton rows={2} /> : dueToday.length === 0 ? <p className="f-note">Tidak ada tugas jatuh tempo hari ini.</p> : dueToday.slice(0, 3).map((t) => <button key={t.id} className="f-task" onClick={() => setTask(t)}><div><Badge tone={t.priority === "Tinggi" ? "red" : "amber"}>{t.priority}</Badge><small>{t.dueLabel}</small></div><b>{t.title}</b><p>{t.beneficiary_name}</p></button>)}</section>
            <section><div className="f-title"><h2>Terlambat</h2><button onClick={() => go("checkin")}>Semua</button></div>
              {!sched ? <Skeleton rows={2} /> : sched.overdue.length === 0 ? <p className="f-note">Semua kunjungan sesuai jadwal. 👍</p> : sched.overdue.slice(0, 3).map((b: any) => <Person key={b.id} b={b} right={<Badge tone="red" dot={false}>{b.daysLate} hr</Badge>} />)}</section>
            <section><div className="f-title"><h2>Kunjungan mendatang</h2></div>
              {!sched ? <Skeleton rows={2} /> : sched.upcoming.length === 0 ? <p className="f-note">Belum ada jadwal mendatang.</p> : sched.upcoming.slice(0, 3).map((b: any) => <Person key={b.id} b={b} right={<span className="f-due">{b.dueLabel.slice(0, 6)}</span>} />)}</section>
            <section><div className="f-title"><h2>Prioritas</h2></div>
              {beneficiaries.filter((b) => b.risk === "Kritis").slice(0, 3).map((b) => <Person key={b.id} b={{ ...b, reason: b.riskReason }} right={<Badge tone="red">Kritis</Badge>} />)}
              {beneficiaries.filter((b) => b.risk === "Kritis").length === 0 && <p className="f-note">Tidak ada mustahik berisiko kritis.</p>}</section>
            <section><div className="f-title"><h2>Aktivitas terakhir</h2></div>
              {!sched ? <Skeleton rows={2} /> : sched.completed.slice(0, 4).map((c: any) => <div key={c.checkinId} className="f-act"><Icon name="check" size={15} /><span><b>Check-in {c.name}</b><small>{c.date} · kelengkapan {c.completeness}%</small></span></div>)}</section>
          </div>}

          {tab === "people" && <PeopleTab onOpen={setOpen} />}

          {tab === "checkin" && <div className="f-page">
            <h1 className="f-h1">Check-in</h1>
            <button className="f-cta" onClick={() => nav.checkin()}><Icon name="plus" size={22} /><span><b>Check-in baru</b><small>Pilih mustahik lalu isi 6 langkah</small></span><Icon name="chevron" size={20} /></button>
            {outbox.length > 0 && <section><div className="f-title"><h2>Menunggu dikirim ({outbox.length})</h2><button disabled={!online || syncing} onClick={() => sync()}>{syncing ? "Mengirim..." : "Kirim ulang"}</button></div>
              {outbox.map((o: any) => <div key={o.body.clientId} className="f-act"><Icon name="sync" size={15} /><span><b>{o.name}</b><small>Disimpan {timeAgo(o.queuedAt)} · akan dikirim otomatis saat online</small></span></div>)}</section>}
            {drafts.length > 0 && <section><div className="f-title"><h2>Draft ({drafts.length})</h2></div>
              {drafts.map(([id, d]) => <div key={id} className="f-row static"><Icon name="report" size={18} /><div><b>{d.name || id}</b><small>Langkah {d.step + 1}/6 · disimpan {timeAgo(d.savedAt)}</small></div><button className="t-btn t-btn-sm t-btn-primary" onClick={() => nav.checkin(id)}>Lanjutkan</button><button className="t-icon-btn" aria-label="Hapus draft" onClick={() => { if (confirm(`Hapus draft check-in ${d.name || id}?`)) { dropDraft(id); setTick((x) => x + 1); } }}><Icon name="close" size={15} /></button></div>)}</section>}
            <section><div className="f-title"><h2>Perlu dikunjungi</h2></div>
              {!sched ? <Skeleton rows={4} /> : [...sched.overdue, ...sched.upcoming].slice(0, 12).map((b: any) => <div key={b.id} className="f-row static"><Avatar name={b.name} photo={b.photo} color={b.color} size={40} /><div><b>{b.name}</b><small>{b.daysLate > 0 ? `Terlambat ${b.daysLate} hari` : `Jadwal ${b.dueLabel}`} · terakhir {b.last || "-"}</small></div><button className="t-btn t-btn-sm t-btn-primary" onClick={() => nav.checkin(b.id)}>Mulai</button></div>)}</section>
          </div>}

          {tab === "tasks" && <TasksTab tasks={tasks} loading={tasksLoading} onOpen={setTask} />}

          {tab === "profile" && <div className="f-page">
            <div className="f-me"><Avatar name={user?.name || "-"} size={64} /><h1>{user?.name}</h1><p>{user?.title} · LAZ Tumbuh Bersama</p></div>
            <div className="f-menu">
              <div><Icon name="users" size={18} /><span><b>Mustahik dampingan</b><small>{beneficiaries.length} orang · {[...new Set(beneficiaries.map((b) => b.program))].join(", ") || "-"}</small></span></div>
              <button onClick={() => sync()} disabled={syncing || !online}><Icon name="sync" size={18} /><span><b>Sinkronisasi data</b><small>{outbox.length ? `${outbox.length} menunggu dikirim` : "Semua data tersinkron"}</small></span><Icon name="chevron" size={16} /></button>
              <div><Icon name="shield" size={18} /><span><b>Privasi & keamanan</b><small>Anda hanya dapat melihat mustahik dampingan sendiri. Setiap akses tercatat di audit log.</small></span></div>
              <button className="danger" onClick={() => { if (outbox.length && !confirm(`${outbox.length} check-in belum terkirim dan tetap tersimpan di perangkat ini. Keluar sekarang?`)) return; user?.role === "field" ? logout() : onExit(); }}><Icon name="logout" size={18} /><span><b>Keluar</b><small>Kembali ke halaman login</small></span></button>
            </div>
          </div>}
        </>}
      </main>

      <nav className="f-nav" aria-label="Navigasi aplikasi lapangan">{TABS.map((t) => <button key={t.id} className={tab === t.id && !open ? "active" : ""} onClick={() => go(t.id)} aria-current={tab === t.id ? "page" : undefined}><Icon name={t.icon} size={21} /><span>{t.label}</span>{t.id === "tasks" && activeTasks.length > 0 && <i>{activeTasks.length}</i>}{t.id === "checkin" && outbox.length > 0 && <i className="warn">{outbox.length}</i>}</button>)}</nav>
      {task && <TaskSheet task={task} close={() => setTask(null)} />}
    </div>
  </div>;
}

function PeopleTab({ onOpen }: { onOpen: (id: string) => void }) {
  const { beneficiaries } = useData();
  const [q, setQ] = useState("");
  const [chip, setChip] = useState("Semua");
  const chips = ["Semua", "Terlambat", "Berisiko", "Kandidat graduasi"];
  const list = beneficiaries.filter((b) => (!q || b.name.toLowerCase().includes(q.toLowerCase()) || b.id.toLowerCase().includes(q.toLowerCase()))
    && (chip === "Semua" || (chip === "Terlambat" && (b.monitoring === "Terlambat" || b.monitoring === "Jatuh tempo")) || (chip === "Berisiko" && (b.risk === "Kritis" || b.risk === "Waspada")) || (chip === "Kandidat graduasi" && b.candidate)));
  return <div className="f-page">
    <h1 className="f-h1">Mustahik dampingan</h1>
    <label className="f-search"><Icon name="search" size={18} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nama atau ID..." aria-label="Cari mustahik" /></label>
    <div className="f-chips">{chips.map((c) => <button key={c} className={chip === c ? "active" : ""} onClick={() => setChip(c)}>{c}</button>)}</div>
    {list.length === 0 ? <Empty icon="search" title="Tidak ada mustahik" text="Ubah pencarian atau filter." /> : list.map((b) => <button key={b.id} className="f-row" onClick={() => onOpen(b.id)}>
      <Avatar name={b.name} photo={b.photo} color={b.color} size={42} /><div><b>{b.name}</b><small>{b.program} · terakhir {b.checkin}</small>
        <span className="f-tags"><Badge tone={STAGE_TONE[b.stage || ""]} dot={false}>{b.stage}</Badge><Badge tone={MON_TONE[b.monitoring || ""]} dot={false}>{b.monitoring}</Badge></span></div>
      {b.risk && b.risk !== "Aman" ? <Badge tone={RISK_TONE[b.risk]}>{b.risk}</Badge> : <Icon name="chevron" size={18} />}</button>)}
  </div>;
}

function MobileProfile({ id, back }: { id: string; back: () => void }) {
  const nav = useNav();
  const [d, , error] = useApi<any>(`/api/beneficiaries/${id}`, null);
  if (error) return <div className="f-page"><button className="f-back" onClick={back}>← Kembali</button><ErrorNote text={error} /></div>;
  if (!d || d.id !== id) return <div className="f-page"><button className="f-back" onClick={back}>← Kembali</button><Skeleton rows={8} /></div>;
  const key = d.comparison.filter((c: any) => ["revenue", "household_income", "savings", "customers"].includes(c.key));
  return <div className="f-page">
    <button className="f-back" onClick={back}>← Kembali</button>
    <div className="f-profile"><Avatar name={d.name} photo={d.photo} color={d.color} size={72} /><h1>{d.name}</h1><p>{d.id} · {d.program}</p>
      <div className="f-tags"><Badge tone={STAGE_TONE[d.stage]}>{d.stage}</Badge><Badge tone={RISK_TONE[d.risk]}>Risiko {d.risk}</Badge></div></div>
    <div className="f-actions">
      <button className="t-btn t-btn-primary" onClick={() => nav.checkin(d.id)}><Icon name="clipboard" size={17} /> Mulai Check-in</button>
      {d.phone && <a className="t-btn" href={`tel:${d.phone}`}><Icon name="person" size={17} /> Telepon</a>}
    </div>
    {d.issues.length > 0 && <div className="t-info warn"><Icon name="alert" size={16} /><span><b>{d.issues[0].text}</b><br />{d.issues[0].action}</span></div>}
    <section><div className="f-title"><h2>Indikator penting</h2><SampleNote show={d.sample} /></div>
      <div className="f-kpis">{key.map((c: any) => <div key={c.key}><small>{c.label}</small><b>{c.latest == null ? "Belum ada data" : c.unit === "rp" ? rp(c.latest, true) : c.latest}</b>
        {c.change != null && c.change !== 0 && <em className={c.change > 0 ? "up" : "down"}>{c.change > 0 ? "▲" : "▼"} {c.changePct != null ? `${Math.abs(c.changePct)}%` : ""} vs baseline</em>}</div>)}</div></section>
    <section><div className="f-title"><h2>Monitoring</h2></div><div className="f-kv"><span>Terakhir</span><b>{d.lastMonitoring || "Belum ada"}</b><span>Status</span><b>{d.monitoring}</b><span>Usaha</span><b>{d.businessType || "-"}</b><span>Kebutuhan dasar</span><b>{d.checkins[0]?.basic_needs || "-"}</b></div></section>
    <section><div className="f-title"><h2>Riwayat kunjungan ({d.checkins.length})</h2></div>
      {d.checkins.length === 0 ? <p className="f-note">Belum ada kunjungan.</p> : d.checkins.slice(0, 8).map((c: any) => <div key={c.id} className="f-act"><Icon name={c.income_change?.startsWith("Menurun") ? "alert" : "check"} size={15} /><span><b>{c.date} · {c.income_change}</b><small>{c.business_condition}{c.revenue != null ? ` · omzet ${rp(c.revenue, true)}` : ""}</small></span></div>)}</section>
  </div>;
}

function TasksTab({ tasks, loading, onOpen }: { tasks: any[]; loading: boolean; onOpen: (t: any) => void }) {
  const [f, setF] = useState("Aktif");
  const list = tasks.filter((t) => (f === "Aktif" ? t.status !== "COMPLETED" : t.status === "COMPLETED"));
  return <div className="f-page">
    <h1 className="f-h1">Tugas saya</h1>
    <div className="f-chips">{["Aktif", "Selesai"].map((c) => <button key={c} className={f === c ? "active" : ""} onClick={() => setF(c)}>{c} {tasks.filter((t) => (c === "Aktif" ? t.status !== "COMPLETED" : t.status === "COMPLETED")).length}</button>)}</div>
    {loading && !tasks.length ? <Skeleton rows={4} /> : list.length === 0 ? <Empty icon="tasks" title={f === "Aktif" ? "Tidak ada tugas aktif" : "Belum ada tugas selesai"} /> :
      list.map((t) => <button key={t.id} className="f-task" onClick={() => onOpen(t)}><div><Badge tone={t.priority === "Tinggi" ? "red" : t.priority === "Selesai" ? "green" : "amber"}>{t.priority}</Badge><small>{t.dueLabel}</small></div><b>{t.title}</b><p>{t.beneficiary_name} · {t.program}</p>
        <div className="t-progress"><span style={{ width: { PENDING: "15%", "IN PROGRESS": "50%", "NEEDS REVIEW": "80%", COMPLETED: "100%" }[t.status as string] }} /></div><small className="f-status">{STATUS_LABEL[t.status] || t.status}</small></button>)}
  </div>;
}

function TaskSheet({ task, close }: { task: any; close: () => void }) {
  const { refresh } = useData();
  const [result, setResult] = useState(task.result || "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const next = task.status === "PENDING" ? "IN PROGRESS" : task.status === "IN PROGRESS" ? "NEEDS REVIEW" : null;
  const update = async (status: string) => {
    if (status === "NEEDS REVIEW" && result.trim().length < 10) return setErr("Tuliskan hasil tindakan (minimal 10 karakter) sebelum mengirim untuk review.");
    setBusy(true); setErr("");
    try { await api(`/api/followups/${task.id}`, { method: "PATCH", body: { status, result: result || undefined } }); toast(status === "IN PROGRESS" ? "Tugas mulai dikerjakan." : "Hasil dikirim ke manajer untuk review."); refresh(); close(); }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  return <div className="f-sheet-back" onMouseDown={close}><div className="f-sheet" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label="Detail tugas">
    <span className="f-grip" />
    <div style={{ display: "flex", gap: 8, alignItems: "center" }}><Badge tone={task.priority === "Tinggi" ? "red" : "amber"}>{task.priority}</Badge><small className="t-meta">Tenggat {task.dueLabel}</small></div>
    <h2>{task.title}</h2><p className="t-muted">{task.beneficiary_name} · {task.program}</p>
    {task.instruction && <div className="t-info"><Icon name="tasks" size={16} /><span><b>Instruksi manajer:</b><br />{task.instruction}</span></div>}
    <p className="t-meta">Status: <b>{STATUS_LABEL[task.status]}</b></p>
    {task.decision && <div className={"t-info" + (task.status === "IN PROGRESS" ? " warn" : "")}><Icon name={task.status === "IN PROGRESS" ? "alert" : "check"} size={16} /><span><b>Catatan manajer:</b><br />{task.decision}</span></div>}
    {!next && task.result && <div className="t-info"><Icon name="check" size={16} /><span><b>Hasil yang dikirim:</b><br />{task.result}</span></div>}
    {next && <label className="t-field">Hasil tindakan<textarea className="t-textarea" value={result} onChange={(e) => setResult(e.target.value)} placeholder="Apa yang sudah dilakukan dan bagaimana hasilnya?" /></label>}
    {err && <ErrorNote text={err} />}
    <div className="f-actions">
      <button className="t-btn" onClick={close}>Tutup</button>
      {next && <button className="t-btn t-btn-primary" disabled={busy} onClick={() => update(next)}>{busy ? "Menyimpan..." : next === "IN PROGRESS" ? "Mulai kerjakan" : "Kirim untuk review"}</button>}
    </div>
  </div></div>;
}
