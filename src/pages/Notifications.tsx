import { useEffect, useMemo, useState } from "react";
import { api } from "../api";
import { Icon, useData, useNav, Skeleton, Empty, StatCard, NOTIF_ICON, relTime, toast, type Notif } from "../core";

/** Pusat notifikasi: riwayat, status baca, dan filter kategori. */
export default function NotificationsPage() {
  const { version } = useData();
  const nav = useNav();
  const [data, setData] = useState<{ items: Notif[]; unread: number } | null>(null);
  const [tab, setTab] = useState<"all" | "unread" | "read">("unread");
  const [cat, setCat] = useState("Semua");
  const load = () => api<{ items: Notif[]; unread: number }>("/api/notifications").then(setData).catch((e) => toast(e.message, "error"));
  useEffect(() => { load(); }, [version]);
  const mark = (body: any) => api<{ items: Notif[]; unread: number }>("/api/notifications/read", { method: "POST", body }).then(setData).catch((e) => toast(e.message, "error"));
  const cats = useMemo(() => [...new Set((data?.items || []).map((n) => n.cat || "Info"))], [data]);
  const items = (data?.items || []).filter((n) => (tab === "all" || (tab === "unread" ? !n.read : n.read)) && (cat === "Semua" || (n.cat || "Info") === cat));
  const count = (k: Notif["kind"]) => (data?.items || []).filter((n) => n.kind === k && !n.read).length;
  const open = (n: Notif) => { if (!n.read) mark({ keys: [n.key] }); nav.go(n.page); };

  return <>
    <div className="t-page-head"><div><h1>Notifikasi</h1><p>Penugasan, jadwal check-in, peringatan, tenggat tindak lanjut, review graduasi, dan laporan — dihitung ulang dari data terbaru.</p></div>
      <div className="t-actions">{data && data.unread > 0 && <button className="t-btn" onClick={() => mark({ all: true }).then(() => toast("Semua notifikasi ditandai dibaca."))}><Icon name="check" size={16} /> Tandai semua dibaca</button>}</div></div>

    <div className="t-stats t-section">
      <StatCard label="Belum dibaca" value={data?.unread ?? "–"} note={data ? `dari ${data.items.length} notifikasi` : ""} icon="bell" tone="blue" active={tab === "unread"} onClick={() => setTab("unread")} />
      <StatCard label="Prioritas" value={data ? count("danger") : "–"} note="Kritis atau melewati tenggat" icon="alert" tone="red" />
      <StatCard label="Perlu perhatian" value={data ? count("warning") : "–"} note="Belum dibaca" icon="clock" tone="amber" />
      <StatCard label="Riwayat dibaca" value={data ? data.items.length - data.unread : "–"} note="Notifikasi yang sudah dibuka" icon="check" tone="green" active={tab === "read"} onClick={() => setTab("read")} />
    </div>

    <section className="t-card">
      <div className="t-tabs" style={{ marginBottom: 12 }}>
        {([["unread", "Belum dibaca"], ["all", "Semua"], ["read", "Sudah dibaca"]] as const).map(([k, l]) => <button key={k} className={tab === k ? "active" : ""} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      <div className="t-chips" style={{ marginBottom: 8 }}>
        {["Semua", ...cats].map((c) => <button key={c} className={cat === c ? "active" : ""} onClick={() => setCat(c)}>{c} <em>{c === "Semua" ? data?.items.length ?? 0 : (data?.items || []).filter((n) => (n.cat || "Info") === c).length}</em></button>)}
      </div>
      {!data ? <Skeleton rows={6} height={36} /> : items.length === 0 ? <Empty icon="check" title={tab === "unread" ? "Semua notifikasi sudah dibaca" : "Tidak ada notifikasi"} text="Notifikasi baru muncul otomatis ketika ada penugasan, peringatan, atau tenggat." />
        : <div className="t-notif-list">{items.map((n) => <div key={n.key} className={"t-notif " + n.kind + (n.read ? " read" : "")}>
          <span className="ico"><Icon name={NOTIF_ICON[n.kind]} size={16} /></span>
          <button className="body" onClick={() => open(n)}><b>{n.title}</b><small>{n.body}</small><em>{n.cat || "Info"}{n.time ? ` · ${relTime(n.time)}` : ""}</em></button>
          {!n.read ? <button className="t-btn t-btn-sm t-btn-ghost" onClick={() => mark({ keys: [n.key] })}>Tandai dibaca</button> : <span className="t-meta">Dibaca</span>}
        </div>)}</div>}
    </section>
  </>;
}
