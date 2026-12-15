// Komponen & utilitas bersama TUMBUH (ikon, konteks data, tabel berhalaman, notifikasi)
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { api, type SessionUser } from "./api";
import umkmImage from "./assets/programs/umkm-warung.webp";
import ternakImage from "./assets/programs/ternak-mandiri.webp";
import jahitImage from "./assets/programs/jahit-sejahtera.webp";
import kebunImage from "./assets/programs/kebun-produktif.webp";
export { umkmImage, ternakImage, jahitImage, kebunImage };

export type IconName =
  | "grid"
  | "users"
  | "clipboard"
  | "award"
  | "alert"
  | "tasks"
  | "chart"
  | "report"
  | "search"
  | "bell"
  | "chevron"
  | "arrow"
  | "calendar"
  | "check"
  | "clock"
  | "trend"
  | "shield"
  | "plus"
  | "download"
  | "home"
  | "person"
  | "sync"
  | "close"
  | "eye"
  | "settings"
  | "logout";

export const paths: Record<IconName, React.ReactNode> = {
  grid: <><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/></>,
  users: <><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><path d="M20 8v6M23 11h-6"/></>,
  clipboard: <><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2h6v2M9 10h6M9 14h6M9 18h4"/></>,
  award: <><circle cx="12" cy="8" r="6"/><path d="m8.5 13-1.5 9 5-3 5 3-1.5-9"/></>,
  alert: <><path d="M12 3 2.7 20h18.6L12 3Z"/><path d="M12 9v4M12 17h.01"/></>,
  tasks: <><path d="m4 6 2 2 4-4M4 12l2 2 4-4M4 18l2 2 4-4M13 7h7M13 13h7M13 19h7"/></>,
  chart: <><path d="M4 19V9M10 19V5M16 19v-8M22 19V2"/><path d="M2 19h21"/></>,
  report: <><path d="M5 3h10l4 4v14H5z"/><path d="M14 3v5h5M9 13h6M9 17h6"/></>,
  search: <><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></>,
  bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></>,
  chevron: <path d="m9 18 6-6-6-6"/>,
  arrow: <path d="m5 12 5 5L20 7"/>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></>,
  check: <path d="m5 12 4 4L19 6"/>,
  clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v6l4 2"/></>,
  trend: <><path d="m3 17 6-6 4 4 8-9"/><path d="M15 6h6v6"/></>,
  shield: <><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-5"/></>,
  plus: <path d="M12 5v14M5 12h14"/>,
  download: <><path d="M12 3v13M7 11l5 5 5-5M4 21h16"/></>,
  home: <><path d="m3 11 9-8 9 8"/><path d="M5 10v11h14V10M9 21v-7h6v7"/></>,
  person: <><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></>,
  sync: <><path d="M20 7h-5V2M4 17h5v5"/><path d="M18.4 18A9 9 0 0 1 4 17M5.6 6A9 9 0 0 1 20 7"/></>,
  close: <path d="M5 5l14 14M19 5 5 19"/>,
  logout: <><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/></>,
  eye: <><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/></>,
  settings: <><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1a1.7 1.7 0 0 0 1.9.3A1.7 1.7 0 0 0 10 3v-.2h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1Z"/></>,
};

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`logo ${compact ? "compact" : ""}`}>
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="14" cy="10" r="5" fill="#0B2D5B"/>
        <path d="M7 25c0-7 4-11 9-11 7 0 10 5 10 12-7-6-13-5-19 2v-3Z" fill="#36D399"/>
        <path d="M5 32c8-10 16-9 25 1 4 4 8 4 13 1-9 10-20 10-29 2-3-3-6-4-9-4Z" fill="#0B2D5B"/>
        <path d="M24 23 39 8l4 4v17h-7V20L27 29l-3-6Z" fill="#2E86EB"/>
      </svg>
      {!compact && <div><strong>TUMBUH</strong><span>Graduation Intelligence</span></div>}
    </div>
  );
}

export type Person = { id: string; name: string; initials: string; program: string; status: string; trend: string; checkin: string; lastCheckinIso?: string | null; color: string; image: string; officer?: string; phone?: string | null; familySize?: number | null; address?: string | null; consentDate?: string | null; registered?: string;
  stage?: string; risk?: string; riskReason?: string | null; monitoring?: string; businessType?: string | null; businessCategory?: string | null; updatedAt?: string; candidate?: boolean; photo?: string | null };
export const programImages: Record<string, string> = { "UMKM Berdaya": umkmImage, "Warung Tumbuh": umkmImage, "Ternak Mandiri": ternakImage, "Jahit Sejahtera": jahitImage, "Kebun Produktif": kebunImage };
export const toPerson = (b: any): Person => ({ ...b, image: b.photo || programImages[b.program] || umkmImage });
export const todayIso = () => new Date().toISOString().slice(0, 10);
export const STATUSES = ["Rentan", "Berkembang", "Mandiri", "Muzaki"];
export const STATUS_COLORS: Record<string, string> = { Rentan: "#F59E0B", Berkembang: "#2E86EB", Mandiri: "#10B981", Muzaki: "#0B2D5B" };
export type Filters = { program: string; months: number };
export type DataCtx = { user: SessionUser | null; beneficiaries: Person[]; version: number; refresh: () => void; stats: any; filters: Filters; setFilters: (f: Filters) => void; programs: string[]; logout: () => void; setUser?: (u: SessionUser) => void };
export const DataContext = createContext<DataCtx>({ user: null, beneficiaries: [], version: 0, refresh: () => {}, stats: null, filters: { program: "Semua Program", months: 6 }, setFilters: () => {}, programs: [], logout: () => {} });
export const useData = () => useContext(DataContext);
export const useBeneficiaries = () => useData().beneficiaries;
export function useApi<T>(path: string | null, initial: T): [T, boolean, string] {
  const { version } = useData();
  const [data, setData] = useState<T>(initial);
  const [loading, setLoading] = useState(!!path);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!path) return;
    let alive = true;
    setLoading(true);
    api<T>(path).then(d => { if (alive) { setData(d); setError(""); } }).catch(e => alive && setError(e.message)).finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [path, version]);
  return [data, loading, error];
}

export function StatusBadge({ children, type }: { children: React.ReactNode; type?: string }) {
  const key = (type || String(children)).toLowerCase().replaceAll(" ", "-");
  return <span className={`badge badge-${key}`}><span className="badge-dot"/>{children}</span>;
}

export function LoadingCard({ text = "Memuat data..." }: { text?: string }) {
  return <section className="card"><p style={{padding:24,color:"#64748B",fontSize:14}}>{text}</p></section>;
}

export const PAGE_SIZE=10;
export function usePaged<T>(rows:T[],deps:unknown[]){
  const [page,setPage]=useState(1);
  useEffect(()=>setPage(1),deps);
  const pages=Math.max(1,Math.ceil(rows.length/PAGE_SIZE));
  const current=Math.min(page,pages);
  return {rows:rows.slice((current-1)*PAGE_SIZE,current*PAGE_SIZE),page:current,pages,setPage,total:rows.length};
}
export function Pager({page,pages,setPage,total,suffix=""}:{page:number;pages:number;setPage:(n:number)=>void;total:number;suffix?:string}){
  const from=total===0?0:(page-1)*PAGE_SIZE+1, to=Math.min(total,page*PAGE_SIZE);
  const nums=Array.from({length:pages},(_,i)=>i+1).filter(n=>n===1||n===pages||Math.abs(n-page)<=1);
  return <div className="pagination"><span>Menampilkan {from}–{to} dari {total} data{suffix}</span><div>
    <button disabled={page<=1} onClick={()=>setPage(page-1)} aria-label="Halaman sebelumnya">‹</button>
    {nums.map((n,i)=><span key={n} style={{display:"contents"}}>{i>0&&n-nums[i-1]>1&&<em className="pager-gap">…</em>}<button className={n===page?"active":""} onClick={()=>setPage(n)}>{n}</button></span>)}
    <button disabled={page>=pages} onClick={()=>setPage(page+1)} aria-label="Halaman berikutnya">›</button></div></div>;
}

export type Notif={key:string;cat?:string;kind:"danger"|"warning"|"info"|"success";title:string;body:string;time:string|null;page:string;read:boolean};
export function relTime(iso:string|null){
  if(!iso) return "";
  const d=new Date(iso); const diff=(Date.now()-d.getTime())/1000;
  if(isNaN(diff)) return "";
  if(diff<0) return "Tenggat "+d.toLocaleDateString("id-ID",{day:"numeric",month:"short"});
  if(diff<60) return "Baru saja";
  if(diff<3600) return Math.floor(diff/60)+" menit lalu";
  if(diff<86400) return Math.floor(diff/3600)+" jam lalu";
  if(diff<86400*7) return Math.floor(diff/86400)+" hari lalu";
  return d.toLocaleDateString("id-ID",{day:"numeric",month:"short",year:"numeric"});
}
export const NOTIF_ICON:Record<Notif["kind"],IconName>={danger:"alert",warning:"clock",info:"bell",success:"check"};
export function NotificationBell({onNavigate,className="top-icon notification",size,onAll}:{onNavigate:(page:string)=>void;className?:string;size?:number;onAll?:()=>void}){
  const {version}=useData();
  const [data,setData]=useState<{items:Notif[];unread:number}>({items:[],unread:0});
  const [open,setOpen]=useState(false);
  const [filter,setFilter]=useState<"all"|"unread">("all");
  const ref=useRef<HTMLDivElement>(null);
  const load=()=>api<{items:Notif[];unread:number}>("/api/notifications").then(setData).catch(()=>{});
  useEffect(()=>{load();const t=setInterval(load,60000);return()=>clearInterval(t)},[version]);
  useEffect(()=>{if(!open)return;const h=(e:MouseEvent)=>{if(ref.current&&!ref.current.contains(e.target as Node))setOpen(false)};document.addEventListener("mousedown",h);return()=>document.removeEventListener("mousedown",h)},[open]);
  const markRead=(body:any)=>api<{items:Notif[];unread:number}>("/api/notifications/read",{method:"POST",body}).then(setData).catch(()=>{});
  const items=filter==="unread"?data.items.filter(n=>!n.read):data.items;
  return <div className="notif-wrap" ref={ref}>
    <button className={className} aria-label="Notifikasi" aria-expanded={open} title="Notifikasi" onClick={()=>{setOpen(!open);if(!open)load()}}><Icon name="bell" size={size}/>{data.unread>0&&<i>{data.unread>99?"99+":data.unread}</i>}</button>
    {open&&<div className="notif-panel" role="dialog" aria-label="Notifikasi">
      <div className="notif-head"><div><b>Notifikasi</b><small>{data.unread>0?`${data.unread} belum dibaca`:"Semua sudah dibaca"}</small></div>{data.unread>0&&<button className="notif-markall" onClick={()=>markRead({all:true})}>Tandai semua dibaca</button>}</div>
      <div className="notif-tabs"><button className={filter==="all"?"active":""} onClick={()=>setFilter("all")}>Semua ({data.items.length})</button><button className={filter==="unread"?"active":""} onClick={()=>setFilter("unread")}>Belum dibaca ({data.unread})</button></div>
      <div className="notif-list">{items.length===0&&<p className="notif-empty"><Icon name="check"/> Tidak ada notifikasi{filter==="unread"?" yang belum dibaca":""}.</p>}
        {items.map(n=><button key={n.key} className={"notif-item "+n.kind+(n.read?" read":"")} onClick={()=>{if(!n.read)markRead({keys:[n.key]});setOpen(false);onNavigate(n.page)}}>
          <span className="notif-icon"><Icon name={NOTIF_ICON[n.kind]} size={16}/></span>
          <span className="notif-text"><b>{n.title}</b><small>{n.body}</small>{n.time&&<em>{relTime(n.time)}</em>}</span>
          {!n.read&&<span className="notif-dot" aria-label="Belum dibaca"/>}
        </button>)}
      </div>
      {onAll&&<button className="notif-all" onClick={()=>{setOpen(false);onAll()}}>Lihat semua notifikasi →</button>}
    </div>}
  </div>;
}

// ---------- Sistem desain: tahap, risiko, format angka ----------
export const STAGES = ["Baru Terdaftar", "Dalam Pendampingan", "Berkembang", "Menuju Mandiri", "Graduated"];
export const STAGE_TONE: Record<string, string> = { "Baru Terdaftar": "gray", "Dalam Pendampingan": "amber", Berkembang: "blue", "Menuju Mandiri": "cyan", Graduated: "green" };
export const STAGE_COLOR: Record<string, string> = { "Baru Terdaftar": "#94A3B8", "Dalam Pendampingan": "#F59E0B", Berkembang: "#2563EB", "Menuju Mandiri": "#38BDF8", Graduated: "#10B981" };
export const RISK_TONE: Record<string, string> = { Kritis: "red", Waspada: "amber", Perhatian: "blue", Aman: "green" };
export const MON_TONE: Record<string, string> = { Terkini: "green", "Jatuh tempo": "amber", Terlambat: "red", "Belum jadwal": "gray", "Selesai program": "navy" };
export const rp = (n: number | null | undefined, short = false) => {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  if (short && Math.abs(n) >= 1e6) return "Rp" + (n / 1e6).toLocaleString("id-ID", { maximumFractionDigits: 1 }) + " jt";
  if (short && Math.abs(n) >= 1e3) return "Rp" + Math.round(n / 1e3).toLocaleString("id-ID") + " rb";
  return "Rp" + Math.round(n).toLocaleString("id-ID");
};
export const fmtNum = (n: number | null | undefined) => (n === null || n === undefined ? "—" : n.toLocaleString("id-ID"));
export const initialsOf = (n: string) => n.split(/\s+/).map((x) => x[0]).slice(0, 2).join("").toUpperCase();

export function Badge({ tone = "gray", children, dot = true }: { tone?: string; children: React.ReactNode; dot?: boolean }) {
  return <span className={"t-badge t-" + tone}>{dot && <i />}{children}</span>;
}
export function Avatar({ name, photo, size = 36, color }: { name: string; photo?: string | null; size?: number; color?: string }) {
  return photo ? <img className="t-avatar" src={photo} alt="" style={{ width: size, height: size }} />
    : <span className="t-avatar" style={{ width: size, height: size, fontSize: Math.max(11, size * 0.36), background: color || "#E8EEFC" }}>{initialsOf(name)}</span>;
}
export function Skeleton({ rows = 3, height = 18 }: { rows?: number; height?: number }) {
  return <div className="t-skel-wrap" aria-busy="true" aria-label="Memuat">{Array.from({ length: rows }, (_, i) => <span key={i} className="t-skel" style={{ height, width: `${92 - i * 11}%` }} />)}</div>;
}
export function Empty({ icon = "check", title, text, action }: { icon?: IconName; title: string; text?: string; action?: React.ReactNode }) {
  return <div className="t-empty"><span><Icon name={icon} size={22} /></span><b>{title}</b>{text && <p>{text}</p>}{action}</div>;
}
export function ErrorNote({ text, retry }: { text: string; retry?: () => void }) {
  return <div className="t-error" role="alert"><Icon name="alert" size={18} /><span>{text}</span>{retry && <button className="t-btn t-btn-sm" onClick={retry}>Coba lagi</button>}</div>;
}
export function SampleNote({ show }: { show?: boolean }) {
  void show;
  return null;
}

// Toast sederhana lewat event agar bisa dipanggil dari mana saja
export const toast = (text: string, kind: "success" | "error" | "info" = "success") => window.dispatchEvent(new CustomEvent("tumbuh-toast", { detail: { text, kind } }));
export function Toaster() {
  const [items, setItems] = useState<{ id: number; text: string; kind: string }[]>([]);
  useEffect(() => {
    const h = (e: Event) => { const d = (e as CustomEvent).detail; const id = Date.now() + Math.random(); setItems((x) => [...x, { id, ...d }]); setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 4200); };
    window.addEventListener("tumbuh-toast", h); return () => window.removeEventListener("tumbuh-toast", h);
  }, []);
  return <div className="t-toasts" role="status" aria-live="polite">{items.map((t) => <div key={t.id} className={"t-toast " + t.kind}><Icon name={t.kind === "error" ? "alert" : t.kind === "info" ? "bell" : "check"} size={17} />{t.text}</div>)}</div>;
}

export function Modal({ title, subtitle, onClose, children, footer, wide = false }: { title: string; subtitle?: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean }) {
  useEffect(() => { const h = (e: KeyboardEvent) => e.key === "Escape" && onClose(); window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h); }, [onClose]);
  return <div className="t-modal-back" onMouseDown={onClose}><div className={"t-modal" + (wide ? " wide" : "")} role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.stopPropagation()}>
    <header><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div><button className="t-icon-btn" onClick={onClose} aria-label="Tutup"><Icon name="close" size={18} /></button></header>
    <div className="t-modal-body">{children}</div>{footer && <footer>{footer}</footer>}
  </div></div>;
}
export function Confirm({ title, text, confirmLabel = "Ya, lanjutkan", danger = false, onConfirm, onClose, busy = false, disabled = false, children }: { title: string; text: string; confirmLabel?: string; danger?: boolean; onConfirm: () => void; onClose: () => void; busy?: boolean; disabled?: boolean; children?: React.ReactNode }) {
  return <Modal title={title} onClose={onClose} footer={<><button className="t-btn" onClick={onClose}>Batal</button><button className={"t-btn " + (danger ? "t-btn-danger" : "t-btn-primary")} disabled={busy || disabled} onClick={onConfirm}>{busy ? "Memproses..." : confirmLabel}</button></>}>
    <p className="t-muted">{text}</p>{children}
  </Modal>;
}

// ---------- Navigasi antar halaman ----------
export type BenFilters = { q: string; program: string; stage: string; risk: string; officer: string; sort: string; candidate: boolean };
export const DEFAULT_BEN_FILTERS: BenFilters = { q: "", program: "Semua Program", stage: "Semua Tahap", risk: "Semua Risiko", officer: "Semua Petugas", sort: "Terbaru diperbarui", candidate: false };
export type FollowupPreset = { title?: string; priority?: string; category?: string; instruction?: string; issueType?: string };
export type Nav = {
  go: (page: string) => void;
  openBen: (id: string) => void;
  listBen: (f?: Partial<BenFilters>) => void;
  checkin: (beneficiaryId?: string) => void;
  followup: (beneficiaryId?: string, preset?: FollowupPreset) => void;
  baseline: (beneficiaryId?: string) => void;
  action: (label: string) => void;
};
export const NavContext = createContext<Nav>({ go: () => {}, openBen: () => {}, listBen: () => {}, checkin: () => {}, followup: () => {}, baseline: () => {}, action: () => {} });
export const useNav = () => useContext(NavContext);

export function timeAgo(iso: string | null | undefined) {
  if (!iso) return "-";
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (isNaN(s)) return "-";
  if (s < 60) return "baru saja";
  if (s < 3600) return Math.floor(s / 60) + " menit lalu";
  if (s < 86400) return Math.floor(s / 3600) + " jam lalu";
  if (s < 86400 * 30) return Math.floor(s / 86400) + " hari lalu";
  return new Date(iso).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}

/** Grafik garis sederhana dengan tooltip (SVG, tanpa pustaka tambahan). */
export function LineChart({ points, format, color = "#2563EB", height = 240, unit = "" }: { points: { label: string; value: number | null; n?: number }[]; format: (v: number) => string; color?: string; height?: number; unit?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 640, H = height, L = 52, R = 14, T = 16, B = 30;
  const vals = points.map((p) => p.value).filter((v): v is number => v !== null);
  if (!vals.length) return <Empty icon="chart" title="Belum ada data untuk periode ini" text="Grafik akan muncul setelah ada check-in dengan angka terukur." />;
  let lo = Math.min(...vals), hi = Math.max(...vals);
  const pad = (hi - lo) * 0.18 || Math.abs(hi) * 0.1 || 1; lo = Math.max(0, lo - pad); hi = hi + pad;
  const x = (i: number) => L + (i * (W - L - R)) / Math.max(1, points.length - 1);
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const ticks = [0, 1, 2, 3].map((i) => lo + ((hi - lo) * i) / 3);
  const segs: string[] = []; let cur = "";
  points.forEach((p, i) => { if (p.value === null) { if (cur) segs.push(cur); cur = ""; } else cur += `${cur ? "L" : "M"}${x(i).toFixed(1)} ${y(p.value).toFixed(1)} `; });
  if (cur) segs.push(cur);
  const last = points.map((p, i) => [p, i] as const).filter(([p]) => p.value !== null);
  const area = last.length > 1 ? `M${x(last[0][1])} ${H - B} ` + last.map(([p, i]) => `L${x(i)} ${y(p.value!)}`).join(" ") + ` L${x(last.at(-1)![1])} ${H - B}Z` : "";
  const hp = hover !== null ? points[hover] : null;
  return <div className="t-chart" onMouseLeave={() => setHover(null)}>
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Grafik tren">
      <defs><linearGradient id={"g" + color.slice(1)} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".18" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
      <g className="grid">{ticks.map((v, i) => <line key={i} x1={L} x2={W - R} y1={y(v)} y2={y(v)} />)}</g>
      <g className="axis">{ticks.map((v, i) => <text key={i} x={L - 8} y={y(v) + 4} textAnchor="end">{format(v)}{unit}</text>)}
        {points.map((p, i) => <text key={i} x={x(i)} y={H - 8} textAnchor="middle">{p.label}</text>)}</g>
      {area && <path d={area} fill={`url(#g${color.slice(1)})`} />}
      {segs.map((d, i) => <path key={i} d={d} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />)}
      {points.map((p, i) => p.value !== null && <circle key={i} cx={x(i)} cy={y(p.value)} r={hover === i ? 6 : 4} fill="#fff" stroke={color} strokeWidth="2.5" vectorEffect="non-scaling-stroke" />)}
      {points.map((_, i) => <rect key={i} x={x(i) - (W - L - R) / Math.max(2, points.length) / 2} y={0} width={(W - L - R) / Math.max(2, points.length)} height={H} fill="transparent" onMouseEnter={() => setHover(i)} />)}
    </svg>
    {hp && hp.value !== null && <div className="t-tip" style={{ left: `${(x(hover!) / W) * 100}%`, top: `${(y(hp.value) / H) * 100}%` }}><b>{format(hp.value)}{unit}</b>{hp.label}{hp.n !== undefined && ` · ${hp.n} mustahik`}</div>}
  </div>;
}

/** Kartu angka ringkas; bila onClick diberikan, berfungsi sebagai filter. */
export function StatCard({ label, value, note, tone = "blue", icon, active = false, onClick }: { label: string; value: React.ReactNode; note?: string; tone?: string; icon?: IconName; active?: boolean; onClick?: () => void }) {
  const inner = <><div className="top"><span>{label}</span>{icon && <i className={"ico t-" + tone}><Icon name={icon} size={16} /></i>}</div><strong>{value}</strong>{note && <small>{note}</small>}</>;
  return onClick ? <button className={"t-kpi t-stat" + (active ? " active" : "")} aria-pressed={active} onClick={onClick}>{inner}</button> : <div className="t-kpi t-stat static">{inner}</div>;
}

/** Tombol "Rincian" yang membuka tabel/isi lengkap dalam modal, agar halaman depan tetap ringkas. */
export function DetailButton({ title, children, label = "Rincian" }: { title: string; children: React.ReactNode; label?: string }) {
  const [open, setOpen] = useState(false);
  return <>
    <button className="t-btn t-btn-sm" onClick={() => setOpen(true)}>{label} <Icon name="chevron" size={14} /></button>
    {open && <Modal wide title={title} onClose={() => setOpen(false)}>{children}</Modal>}
  </>;
}

/** Foto per program: aset lokal; UMKM Berdaya memakai foto Unsplash (lisensi bebas pakai). */
const PROGRAM_PHOTO: Record<string, string> = { ...programImages, "UMKM Berdaya": "https://images.unsplash.com/photo-1582607285869-08536f2fcb96?auto=format&fit=crop&q=70" };
export function programPhoto(name?: string | null, w = 400): string | null {
  const src = name ? PROGRAM_PHOTO[name] : undefined;
  return !src ? null : src.startsWith("https://images.unsplash.com") ? `${src}&w=${w}` : src;
}
export function ProgramThumb({ name, size = 42 }: { name: string; size?: number }) {
  const src = programPhoto(name, Math.round(size * 4));
  const st = { width: Math.round(size * 1.35), height: size };
  return src ? <img className="t-prog-thumb" src={src} alt="" loading="lazy" style={st} />
    : <span className="t-prog-thumb ph" style={st}><Icon name="chart" size={Math.round(size * 0.45)} /></span>;
}
/** Latar foto bergradasi gelap untuk hero program. */
export function heroPhoto(name?: string | null): React.CSSProperties | undefined {
  const src = programPhoto(name, 1400);
  return src ? { backgroundImage: `linear-gradient(90deg, rgba(8, 22, 52, .94) 0%, rgba(8, 22, 52, .78) 45%, rgba(8, 22, 52, .35) 100%), url(${src})`, backgroundSize: "cover", backgroundPosition: "center" } : undefined;
}
