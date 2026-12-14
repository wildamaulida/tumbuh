import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import { Icon, type IconName, Logo, useData, useApi, Badge, Avatar, Skeleton, ErrorNote, Empty, Modal, LineChart, NotificationBell, STAGES, STAGE_TONE, rp, toast } from "../core";

type Tab = "home" | "progress" | "history" | "profile" | "settings";
const NAV: { id: Tab; label: string; icon: IconName }[] = [
  { id: "home", label: "Beranda", icon: "home" }, { id: "progress", label: "Perkembangan", icon: "trend" },
  { id: "history", label: "Riwayat", icon: "clipboard" }, { id: "profile", label: "Profil & Privasi", icon: "person" },
  { id: "settings", label: "Pengaturan", icon: "settings" },
];
const STAGE_TEXT: Record<string, string> = {
  "Baru Terdaftar": "Anda baru bergabung. Pendamping akan mencatat kondisi awal usaha dan keluarga.",
  "Dalam Pendampingan": "Anda sedang didampingi untuk memperkuat usaha dan kebutuhan keluarga.",
  Berkembang: "Usaha Anda mulai bertumbuh. Pertahankan pencatatan dan ikuti pendampingan.",
  "Menuju Mandiri": "Anda semakin dekat menuju kemandirian. Kondisi usaha dan keluarga terus membaik.",
  Graduated: "Selamat! Anda telah menyelesaikan program dan dinyatakan mandiri.",
};
const FRIENDLY: Record<string, string> = { revenue: "Omzet usaha per bulan", net_income: "Pendapatan bersih usaha", household_income: "Pendapatan keluarga", savings: "Tabungan", customers: "Jumlah pelanggan", assets: "Aset usaha" };
type Req = "correction" | "help" | "objection" | "consent" | null;
type Event = { date: string; sort: string; title: string; text: string; icon: IconName; tone: string; detail: [string, string][] };

const shortDate = (iso?: string | null) => (iso ? new Date(iso.slice(0, 10) + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" }) : "-");

export default function BeneficiaryPortal({ onLogout, settings }: { onLogout: () => void; settings: React.ReactNode }) {
  const { user } = useData();
  const benId = user?.beneficiaryId || "";
  const [d, loading, error] = useApi<any>(benId ? `/api/beneficiaries/${benId}` : null, null);
  const [tab, setTab] = useState<Tab>("home");
  const [navOpen, setNavOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [req, setReq] = useState<Req>(null);
  const [event, setEvent] = useState<Event | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!menu) return; const h = (e: MouseEvent) => { if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenu(false); }; document.addEventListener("mousedown", h); return () => document.removeEventListener("mousedown", h); }, [menu]);
  const go = (t: Tab) => { setTab(t); setNavOpen(false); setMenu(false); window.scrollTo(0, 0); };
  const name = user?.name || d?.name || "-";
  const label = NAV.find((n) => n.id === tab)!.label;

  const body = () => {
    if (tab === "settings") return <><PageHead title="Pengaturan akun" text="Ganti kata sandi dan kelola sesi masuk Anda." /><div className="app-shell legacy-page">{settings}</div></>;
    if (error) return <ErrorNote text={error} />;
    if (loading || !d) return <div className="t-card"><Skeleton rows={8} /></div>;
    if (tab === "home") return <Home d={d} name={name} go={go} open={setReq} />;
    if (tab === "progress") return <Progress d={d} open={setReq} />;
    if (tab === "history") return <History d={d} onOpen={setEvent} open={setReq} />;
    return <Profile d={d} name={name} open={setReq} />;
  };

  return <div className={"t-shell portal" + (navOpen ? " nav-open" : "")}>
    <aside className="t-side" aria-label="Navigasi portal mustahik">
      <Logo />
      <div className="t-org"><Avatar name={name} size={36} /><div><small>MUSTAHIK</small><b>{name}</b><em>{benId}</em></div></div>
      <nav className="t-nav"><div className="t-nav-label">Portal Saya</div>{NAV.map((n) => <button key={n.id} className={tab === n.id ? "active" : ""} aria-current={tab === n.id ? "page" : undefined} onClick={() => go(n.id)}><Icon name={n.icon} size={18} /><span>{n.label}</span></button>)}</nav>
      <div className="p-safe"><Icon name="shield" size={18} /><div><b>Data Anda milik Anda</b><p>Anda dapat melihat, mengoreksi, dan mengatur persetujuan penggunaan data.</p></div></div>
      <div className="t-side-foot"><Avatar name={name} size={34} /><div><b>{name}</b><small>{d?.program || "Mustahik"}</small></div><button aria-label="Keluar" title="Keluar" onClick={onLogout}><Icon name="logout" size={17} /></button></div>
    </aside>
    <main className="t-main">
      <header className="t-top">
        <button className="t-icon-btn t-menu-toggle" aria-label="Buka menu" onClick={() => setNavOpen(!navOpen)}><Icon name="tasks" size={18} /></button>
        <nav className="t-crumbs" aria-label="Breadcrumb"><button onClick={() => go("home")}>Portal Mustahik</button><Icon name="chevron" size={13} /><b>{label}</b></nav>
        <div className="t-top-actions">
          <button className="t-chip-btn" onClick={() => setReq("help")}><Icon name="users" size={15} /><span className="lbl">Pusat Bantuan</span></button>
          <NotificationBell onNavigate={(p) => go(p === "journey" ? "history" : (NAV.some((n) => n.id === p) ? p : "home") as Tab)} />
          <div className="t-profile" ref={menuRef}><button aria-label="Menu akun" aria-expanded={menu} onClick={() => setMenu(!menu)}><Avatar name={name} size={32} /><div><b>{name}</b><small>{benId}</small></div><Icon name="chevron" size={14} /></button>
            {menu && <div className="t-menu" role="menu"><div className="head"><b>{name}</b><small>{benId}</small></div>
              <button role="menuitem" onClick={() => go("profile")}><Icon name="person" size={16} /> Profil & Privasi</button>
              <button role="menuitem" onClick={() => go("settings")}><Icon name="settings" size={16} /> Pengaturan</button>
              <button role="menuitem" className="danger" onClick={onLogout}><Icon name="logout" size={16} /> Keluar</button></div>}</div>
        </div>
      </header>
      <div className="t-content">{body()}</div>
    </main>
    <nav className="p-bottom" aria-label="Navigasi bawah">{NAV.map((n) => <button key={n.id} className={tab === n.id ? "active" : ""} onClick={() => go(n.id)}><Icon name={n.icon} size={20} /><span>{n.label.split(" ")[0]}</span></button>)}</nav>
    {req && d && <RequestModal kind={req} d={d} close={() => setReq(null)} />}
    {event && <Modal title={event.title} subtitle={event.date} onClose={() => setEvent(null)} footer={<button className="t-btn" onClick={() => setEvent(null)}>Tutup</button>}>
      <div className="t-kv">{event.detail.map(([k, v]) => <div key={k}><span>{k}</span><b>{v}</b></div>)}</div>
      <p className="t-meta" style={{ marginTop: 12 }}>Catatan tersimpan permanen dan tidak menimpa catatan sebelumnya.</p>
    </Modal>}
  </div>;
}

function PageHead({ title, text, action }: { title: string; text: string; action?: React.ReactNode }) {
  return <div className="t-page-head portal-head"><div><h1>{title}</h1><p>{text}</p></div>{action}</div>;
}

function nextVisit(d: any) {
  const last = d.checkins[0]?.visit_date || d.checkins[0]?.created_at;
  if (!last) return null;
  const n = new Date(last.slice(0, 10) + "T00:00:00"); n.setDate(n.getDate() + 30);
  return n;
}

function Home({ d, name, go, open }: { d: any; name: string; go: (t: Tab) => void; open: (r: Req) => void }) {
  const idx = STAGES.indexOf(d.stage);
  const next = nextVisit(d);
  const late = next && next.getTime() < Date.now();
  const keys = d.comparison.filter((c: any) => ["revenue", "household_income", "savings"].includes(c.key));
  return <>
    <section className="t-hero p-hero">
      <div>
        <span className="eyebrow">PERJALANAN ANDA · {d.program.toUpperCase()}</span>
        <h1>{d.stage === "Graduated" ? `Selamat, ${name.split(" ")[0]}!` : `Halo, ${name.split(" ")[0]}. Usaha Anda terus bertumbuh.`}</h1>
        <p>{STAGE_TEXT[d.stage]}</p>
        <div className="t-actions"><button className="t-btn t-btn-primary" onClick={() => go("progress")}>Lihat perkembangan saya <Icon name="chevron" size={15} /></button><button className="t-btn p-ghost" onClick={() => go("history")}>Riwayat bantuan</button></div>
      </div>
      <div className="p-hero-stat"><small>Tahap saat ini</small><b>{d.stage}</b><span>Tahap {idx + 1} dari {STAGES.length}</span><div className="t-progress"><span style={{ width: `${d.progress}%` }} /></div></div>
    </section>

    <div className="p-grid">
      <section className="t-card">
        <div className="t-card-head"><div><h2>Tahap pertumbuhan Anda</h2><p>Perjalanan dari awal bergabung hingga mandiri</p></div><Badge tone={STAGE_TONE[d.stage]}>{d.stage}</Badge></div>
        <ol className="p-stages">{STAGES.map((s, i) => <li key={s} className={i < idx ? "done" : i === idx ? "on" : ""}><span>{i < idx ? <Icon name="check" size={14} /> : i + 1}</span><b>{s}</b></li>)}</ol>
      </section>
      <section className="t-card p-agenda">
        <div className="t-card-head"><div><h2>Kunjungan berikutnya</h2><p>Check-in bulanan oleh pendamping</p></div>{next && <span className="t-date"><b>{next.getDate()}</b><span>{next.toLocaleDateString("id-ID", { month: "short" }).toUpperCase()}</span></span>}</div>
        {next ? <p><b>{d.officer}</b> dijadwalkan mengunjungi usaha Anda sekitar <b>{next.toLocaleDateString("id-ID", { day: "numeric", month: "long" })}</b>.{late && " Jadwal ini sudah lewat — pendamping akan segera menghubungi Anda."}</p>
          : <p>Pendamping <b>{d.officer}</b> akan menghubungi Anda untuk kunjungan pertama.</p>}
        <p className="t-meta">Kunjungan terakhir: {d.lastMonitoring || "belum ada"}</p>
        <button className="t-btn" onClick={() => open("help")}><Icon name="users" size={16} /> Hubungi pendamping</button>
      </section>
    </div>

    <section className="t-card">
      <div className="t-card-head"><div><h2>Ringkasan kondisi</h2><p>Dibandingkan saat pertama bergabung</p></div><button className="t-btn t-btn-sm" onClick={() => go("progress")}>Detail</button></div>
      <div className="p-tiles">{keys.map((c: any) => <div key={c.key}><small>{FRIENDLY[c.key] || c.label}</small><b>{c.latest == null ? "Belum dicatat" : rp(c.latest)}</b>
        {c.change != null && c.baseline != null ? <em className={c.change > 0 ? "up" : c.change < 0 ? "down" : ""}>{c.change > 0 ? "▲ Naik" : c.change < 0 ? "▼ Turun" : "Tetap"}{c.changePct != null && c.change !== 0 ? ` ${Math.abs(c.changePct)}%` : ""} dari awal ({rp(c.baseline, true)})</em> : <em>Belum ada pembanding</em>}</div>)}</div>
    </section>

    <section className="t-card">
      <div className="t-card-head"><div><h2>Apa yang ingin Anda lakukan?</h2></div></div>
      <div className="p-quick">
        {([["trend", "Lihat perkembangan", "Ringkasan perubahan kondisi Anda", () => go("progress")], ["clipboard", "Riwayat bantuan", "Bantuan dan pendampingan yang tercatat", () => go("history")],
          ["shield", "Persetujuan data", "Lihat izin penggunaan data", () => open("consent")], ["settings", "Ajukan koreksi", "Laporkan data yang kurang tepat", () => open("correction")]] as [IconName, string, string, () => void][])
          .map(([icon, t, s, fn]) => <button key={t} onClick={fn}><span><Icon name={icon} size={19} /></span><div><b>{t}</b><small>{s}</small></div><Icon name="chevron" size={16} /></button>)}
      </div>
    </section>
  </>;
}

function Progress({ d, open }: { d: any; open: (r: Req) => void }) {
  const cks = [...d.checkins].reverse().slice(-12);
  const series = (k: string) => cks.map((c: any) => ({ label: c.date.slice(3, 6) + " " + c.date.slice(-2), value: c[k] ?? null }));
  const rows = d.comparison.filter((c: any) => c.key !== "debt");
  const training = d.checkins.filter((c: any) => c.training === "Mengikuti").length;
  const achievements: [string, string, boolean][] = [
    ["Mengikuti check-in rutin", `${d.checkins.length} kali kunjungan tercatat`, d.checkins.length >= 3],
    ["Menerima dukungan program", `${d.interventions.length} bantuan/pendampingan`, d.interventions.length > 0],
    ["Mengikuti pelatihan", training ? `${training} sesi tercatat` : "Belum ada sesi tercatat", training > 0],
    ["Omzet meningkat dari awal", (() => { const r = d.comparison.find((c: any) => c.key === "revenue"); return r?.change > 0 ? `Naik ${r.changePct}%` : "Belum terlihat"; })(), (d.comparison.find((c: any) => c.key === "revenue")?.change ?? 0) > 0],
  ];
  return <>
    <PageHead title="Perkembangan saya" text="Perubahan kondisi usaha dan keluarga dibanding saat pertama bergabung, dalam bahasa sederhana." />
    <div className="p-grid wide">
      <section className="t-card">
        <div className="t-card-head"><div><h2>Omzet usaha</h2><p>{cks.length ? `${cks.length} kunjungan terakhir` : "Belum ada kunjungan"}</p></div></div>
        {cks.length ? <LineChart points={series("revenue")} format={(v) => rp(v, true)} color="#10B981" height={220} /> : <Empty icon="trend" title="Belum ada data" text="Grafik muncul setelah kunjungan pertama." />}
      </section>
      <section className="t-card">
        <div className="t-card-head"><div><h2>Yang sudah dicapai</h2></div></div>
        <div className="p-achieve">{achievements.map(([t, s, ok]) => <div key={t} className={ok ? "ok" : ""}><span><Icon name={ok ? "check" : "clock"} size={15} /></span><p><b>{t}</b><small>{s}</small></p></div>)}</div>
      </section>
    </div>
    <section className="t-card">
      <div className="t-card-head"><div><h2>Sebelum dan sesudah</h2><p>Awal program ({d.baseline?.date || "belum dicatat"}) dibanding kunjungan terakhir</p></div></div>
      <div style={{ overflowX: "auto" }}><table className="t-compare"><thead><tr><th>Indikator</th><th>Awal</th><th>Sekarang</th><th>Perubahan</th></tr></thead>
        <tbody>{rows.map((c: any) => { const txt = (v: any) => (v == null ? "Belum dicatat" : c.unit === "rp" ? rp(v) : String(v)); return <tr key={c.key}><td>{FRIENDLY[c.key] || c.label}</td><td>{txt(c.baseline)}</td><td>{txt(c.latest)}</td>
          <td>{c.change == null ? (typeof c.baseline === "string" && c.baseline !== c.latest && c.latest ? <span className="t-chg up">Berubah</span> : <span className="t-meta">—</span>) : <span className={"t-chg " + (c.change > 0 ? "up" : c.change < 0 ? "down" : "")}>{c.change > 0 ? "▲" : c.change < 0 ? "▼" : "•"} {c.change === 0 ? "Tetap" : c.changePct != null ? `${Math.abs(c.changePct)}%` : ""}</span>}</td></tr>; })}</tbody></table></div>
    </section>
    <section className="t-card p-explain"><Icon name="shield" size={22} /><div><h2>Bagaimana perkembangan ditentukan?</h2><p>Ringkasan berasal dari catatan awal dan kunjungan pendamping. Keputusan tahap ditinjau oleh petugas dan manajer program, bukan diputuskan otomatis oleh komputer.</p></div><button className="t-btn" onClick={() => open("correction")}>Ada data yang kurang tepat?</button></section>
  </>;
}

function History({ d, onOpen, open }: { d: any; onOpen: (e: Event) => void; open: (r: Req) => void }) {
  const events: Event[] = [
    ...d.checkins.map((c: any) => ({ date: c.date, sort: c.visit_date || c.created_at, title: "Kunjungan pendamping", icon: "check" as IconName, tone: "green",
      text: `${c.business_condition || "Kondisi usaha dicatat"}${c.revenue != null ? ` · omzet ${rp(c.revenue, true)}` : ""}`,
      detail: [["Tanggal", c.date], ["Pendamping", c.officer], ["Kondisi usaha", c.business_condition || "-"], ["Perubahan pendapatan", c.income_change || "-"], ["Omzet", c.revenue != null ? rp(c.revenue) : "Belum dicatat"], ["Kebutuhan dasar", c.basic_needs || "-"], ["Pelatihan", c.training || "-"]] as [string, string][] })),
    ...d.interventions.map((i: any) => ({ date: i.date, sort: i.created_at || "", title: i.type || "Bantuan program", icon: "trend" as IconName, tone: "blue", text: `Dicatat oleh ${i.officer || "pendamping"}`,
      detail: [["Tanggal", i.date], ["Jenis bantuan", i.type || "-"], ["Program", d.program], ["Pendamping", i.officer || "-"]] as [string, string][] })),
    ...(d.baseline ? [{ date: d.baseline.date, sort: d.baseline.created_at, title: "Pencatatan kondisi awal", icon: "clipboard" as IconName, tone: "amber", text: "Kondisi awal usaha dan keluarga dicatat",
      detail: [["Tanggal", d.baseline.date], ["Usaha", d.baseline.business || "-"], ["Omzet awal", d.baseline.revenue != null ? rp(d.baseline.revenue) : "Belum dicatat"], ["Kebutuhan dasar", d.baseline.basic_needs || "-"]] as [string, string][] }] : []),
    { date: d.registered, sort: "0", title: "Mulai mengikuti program", icon: "users" as IconName, tone: "gray", text: d.consentDate ? `Persetujuan data diberikan ${d.consentDate}` : "Pendaftaran tercatat",
      detail: [["Tanggal", d.registered], ["Program", d.program], ["Pendamping", d.officer], ["Persetujuan data", d.consentDate || "Belum tercatat"]] as [string, string][] },
  ].sort((a, b) => (a.sort < b.sort ? 1 : -1));
  return <>
    <PageHead title="Riwayat bantuan & pendampingan" text="Semua dukungan dan kunjungan yang tercatat dalam program Anda." />
    <div className="p-grid wide">
      <section className="t-card"><div className="p-timeline">{events.map((e, i) => <button key={i} onClick={() => onOpen(e)}><span className={"t-badge t-" + e.tone}><Icon name={e.icon} size={15} /></span><div><small>{e.date}</small><b>{e.title}</b><p>{e.text}</p></div><Icon name="chevron" size={16} /></button>)}</div></section>
      <aside className="t-card p-note"><Icon name="shield" size={22} /><h2>Catatan Anda tersimpan</h2><p>Catatan baru tidak menimpa catatan sebelumnya, sehingga perjalanan program Anda tetap dapat ditelusuri.</p><button className="t-btn" onClick={() => open("correction")}>Ada data yang kurang tepat?</button></aside>
    </div>
  </>;
}

function Profile({ d, name, open }: { d: any; name: string; open: (r: Req) => void }) {
  return <>
    <PageHead title="Profil & privasi" text="Informasi Anda dan kontrol atas penggunaan data." />
    <section className="t-card p-id"><Avatar name={name} photo={d.photo} color={d.color} size={64} /><div><h2>{name}</h2><p>{d.id} · Program {d.program}</p><Badge tone="green">Akun terverifikasi</Badge></div><button className="t-btn" onClick={() => open("correction")}>Ajukan perubahan</button></section>
    <div className="p-grid">
      <section className="t-card"><div className="t-card-head"><div><h2>Data diri</h2></div></div>
        <div className="t-kv">{([["Usaha", d.businessType || "-"], ["Alamat", d.address || "-"], ["Anggota keluarga", d.familySize ? `${d.familySize} orang` : "-"], ["Telepon", d.phone ? d.phone.replace(/(\d{4})\d+(\d{3})/, "$1••••$2") : "-"], ["Terdaftar", d.registered], ["Pendamping", d.officer]] as [string, string][]).map(([k, v]) => <div key={k}><span>{k}</span><b>{v}</b></div>)}</div></section>
      <section className="t-card"><div className="t-card-head"><div><h2>Privasi & bantuan</h2></div></div>
        <div className="p-quick single">{([["shield", "Persetujuan & privasi", d.consentDate ? `Aktif sejak ${d.consentDate}` : "Belum tercatat", "consent"], ["settings", "Koreksi data", "Ajukan perbaikan informasi", "correction"],
          ["users", "Pendamping saya", `${d.officer} · Petugas lapangan`, "help"], ["alert", "Ajukan keberatan", "Sampaikan keberatan atas data atau proses", "objection"]] as [IconName, string, string, Req][])
          .map(([icon, t, s, r]) => <button key={t} onClick={() => open(r)}><span><Icon name={icon} size={19} /></span><div><b>{t}</b><small>{s}</small></div><Icon name="chevron" size={16} /></button>)}</div></section>
    </div>
  </>;
}

function RequestModal({ kind, d, close }: { kind: Exclude<Req, null>; d: any; close: () => void }) {
  const [field, setField] = useState("Informasi profil");
  const [message, setMessage] = useState("");
  const [phone, setPhone] = useState(d.phone || "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<{ ticket: string; officer: string } | null>(null);
  const send = async (type: string) => {
    setBusy(true); setErr("");
    try { const r = await api<{ ticket: string; officer: string }>("/api/portal/requests", { method: "POST", body: { type, field: kind === "correction" ? field : undefined, message, phone } }); setDone(r); toast("Permintaan terkirim ke pendamping."); }
    catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  if (done) return <Modal title="Permintaan terkirim" onClose={close} footer={<button className="t-btn t-btn-primary" onClick={close}>Selesai</button>}>
    <div className="t-success"><span><Icon name="check" size={28} /></span><h3>Terima kasih</h3><p>{done.officer} akan meninjau dan menghubungi Anda dalam 2 hari kerja.<br />Nomor tiket: <b>{done.ticket}</b></p></div>
  </Modal>;
  const titles = { consent: "Persetujuan penggunaan data", correction: "Ajukan perbaikan data", help: "Pusat bantuan", objection: "Ajukan keberatan" };
  const needsText = kind === "correction" || kind === "objection";
  return <Modal title={titles[kind]} onClose={close} footer={<>
    <button className="t-btn" onClick={close}>Tutup</button>
    {needsText && <button className="t-btn t-btn-primary" disabled={busy || message.trim().length < 10} onClick={() => send(kind)}>{busy ? "Mengirim..." : "Kirim Pengajuan"}</button>}
  </>}>
    {kind === "consent" && <>
      <div className="t-info"><Icon name="check" size={16} /><span><b>{d.consentDate ? "Persetujuan aktif" : "Persetujuan belum tercatat"}</b><br />{d.consentDate ? `Diberikan pada ${d.consentDate}.` : "Hubungi pendamping untuk mencatat persetujuan."}</span></div>
      <p style={{ margin: "14px 0 6px", fontWeight: 700 }}>Data Anda digunakan untuk:</p>
      <ul className="p-list"><li>Memantau perkembangan program Anda.</li><li>Menentukan pendampingan melalui tinjauan petugas.</li><li>Laporan gabungan lembaga tanpa identitas pribadi.</li></ul>
      <p className="t-meta">Mengubah persetujuan tidak otomatis memengaruhi hak menerima bantuan. Untuk mengubahnya, ajukan keberatan atau hubungi pendamping.</p>
    </>}
    {kind === "help" && <>
      <div className="p-officer"><Avatar name={d.officer || "-"} size={44} /><div><b>{d.officer}</b><small>Pendamping program {d.program}</small></div></div>
      <label className="t-field">Pesan (opsional)<textarea className="t-textarea" value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Ceritakan bantuan yang Anda butuhkan..." /></label>
      <label className="t-field">Nomor yang dapat dihubungi<input className="t-input" value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
      <div className="t-actions" style={{ marginTop: 4 }}>
        <button className="t-btn t-btn-primary" disabled={busy} onClick={() => send(message.trim().length >= 10 ? "help" : "call")}>{busy ? "Mengirim..." : message.trim().length >= 10 ? "Kirim permintaan bantuan" : "Minta dihubungi pendamping"}</button>
      </div>
      <small className="t-meta">Respons maksimal 2 hari kerja, Senin–Jumat 08.00–16.00.</small>
    </>}
    {needsText && <>
      {kind === "correction" && <label className="t-field">Data yang ingin diperbaiki<select className="t-select" value={field} onChange={(e) => setField(e.target.value)}><option>Informasi profil</option><option>Riwayat bantuan</option><option>Hasil kunjungan</option><option>Data usaha</option></select></label>}
      <label className="t-field"><span>{kind === "correction" ? "Jelaskan data yang benar" : "Jelaskan keberatan Anda"} <span className="req">*</span></span><textarea className="t-textarea" value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Minimal 10 karakter" /><small>{message.trim().length} karakter</small></label>
      <label className="t-field">Nomor yang dapat dihubungi<input className="t-input" value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
      <p className="t-meta">Pengajuan dikirim ke pendamping Anda ({d.officer}) dan tercatat di sistem.</p>
    </>}
    {err && <ErrorNote text={err} />}
  </Modal>;
}
