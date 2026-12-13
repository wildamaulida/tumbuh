import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { api, getToken, setToken, type SessionUser } from "./api";
import { downloadExcel, downloadPdf, type ExportKind } from "./exporters";
import umkmImage from "./assets/programs/umkm-warung.webp";
import ternakImage from "./assets/programs/ternak-mandiri.webp";
import jahitImage from "./assets/programs/jahit-sejahtera.webp";
import kebunImage from "./assets/programs/kebun-produktif.webp";

type IconName =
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

const paths: Record<IconName, React.ReactNode> = {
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

function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

function Logo({ compact = false }: { compact?: boolean }) {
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

type Person = { id: string; name: string; initials: string; program: string; status: string; trend: string; checkin: string; lastCheckinIso?: string | null; color: string; image: string; officer?: string; phone?: string | null; familySize?: number | null; address?: string | null; consentDate?: string | null; registered?: string };
const programImages: Record<string, string> = { "UMKM Berdaya": umkmImage, "Warung Tumbuh": umkmImage, "Ternak Mandiri": ternakImage, "Jahit Sejahtera": jahitImage, "Kebun Produktif": kebunImage };
const toPerson = (b: any): Person => ({ ...b, image: b.photo || programImages[b.program] || umkmImage });
const todayIso = () => new Date().toISOString().slice(0, 10);
const STATUSES = ["Rentan", "Berkembang", "Mandiri", "Muzaki"];
const STATUS_COLORS: Record<string, string> = { Rentan: "#F59E0B", Berkembang: "#2E86EB", Mandiri: "#10B981", Muzaki: "#0B2D5B" };
type Filters = { program: string; months: number };
type DataCtx = { user: SessionUser | null; beneficiaries: Person[]; version: number; refresh: () => void; stats: any; filters: Filters; setFilters: (f: Filters) => void; programs: string[]; logout: () => void; setUser?: (u: SessionUser) => void };
const DataContext = createContext<DataCtx>({ user: null, beneficiaries: [], version: 0, refresh: () => {}, stats: null, filters: { program: "Semua Program", months: 6 }, setFilters: () => {}, programs: [], logout: () => {} });
const useData = () => useContext(DataContext);
const useBeneficiaries = () => useData().beneficiaries;
function useApi<T>(path: string | null, initial: T): [T, boolean, string] {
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

const navItems: { id: string; label: string; icon: IconName }[] = [
  { id: "dashboard", label: "Dashboard", icon: "grid" },
  { id: "beneficiaries", label: "Data Mustahik", icon: "users" },
  { id: "monitoring", label: "Monitoring & Check-in", icon: "clipboard" },
  { id: "graduation", label: "Graduation Status", icon: "award" },
  { id: "warning", label: "Early Warning", icon: "alert" },
  { id: "followup", label: "Follow-up", icon: "tasks" },
  { id: "insight", label: "Program Insight", icon: "chart" },
  { id: "reports", label: "Impact Reports", icon: "report" },
];

const adminNavItems: { id: string; label: string; icon: IconName }[] = [
  { id: "admin-dashboard", label: "Dashboard", icon: "grid" },
  { id: "programs", label: "Program Management", icon: "chart" },
  { id: "beneficiaries", label: "Beneficiary Data", icon: "users" },
  { id: "users", label: "User Management", icon: "person" },
  { id: "indicators", label: "Indicator Settings", icon: "settings" },
  { id: "reports", label: "Reports", icon: "report" },
  { id: "audit", label: "Audit Log", icon: "shield" },
];

const pageMeta: Record<string, [string, string]> = {
  dashboard: ["Dashboard Monitoring", "Pantau perkembangan dan dampak program zakat produktif."],
  beneficiaries: ["Data Mustahik", "Kelola dan tinjau perjalanan setiap penerima manfaat."],
  monitoring: ["Monitoring & Check-in", "Tinjau kelengkapan dan hasil asesmen berkala."],
  graduation: ["Graduation Status", "Status berbasis aturan tervalidasi dengan tinjauan manusia."],
  warning: ["Early Warning", "Identifikasi kondisi yang membutuhkan perhatian lebih cepat."],
  followup: ["Follow-up Management", "Pastikan setiap peringatan ditindaklanjuti secara manusiawi."],
  insight: ["Program Insight", "Pahami pola perkembangan tanpa klaim sebab-akibat."],
  reports: ["Impact Reports", "Ringkasan outcome program yang agregat dan terdeidentifikasi."],
  "admin-dashboard": ["Dashboard Admin", "Kelola ruang kerja lembaga dan pantau aktivitas sistem."],
  programs: ["Program Management", "Atur program, periode, penanggung jawab, dan petugas lapangan."],
  users: ["User Management", "Kelola pengguna, peran, serta batas akses program."],
  indicators: ["Indicator Settings", "Konfigurasikan indikator berdasarkan kriteria yang tervalidasi."],
  audit: ["Audit Log", "Jejak transparan untuk aktivitas dan perubahan penting."],
  settings: ["Pengaturan", "Kelola profil, keamanan akun, dan preferensi tampilan Anda."],
};

const PREFS_KEY="tumbuh_prefs";
function loadPrefs():Filters{ try{ const p=JSON.parse(localStorage.getItem(PREFS_KEY)||"null"); if(p&&typeof p.months==="number"&&typeof p.program==="string") return p; }catch{} return {program:"Semua Program",months:6}; }

function SettingsPage({beneficiary=false}:{beneficiary?:boolean}={}){
  const {user,setUser,programs,setFilters,logout}=useData();
  const [name,setName]=useState(user?.name||"");
  const [pw,setPw]=useState({current:"",next:"",confirm:""});
  const [prefs,setPrefs]=useState<Filters>(loadPrefs());
  const [msg,setMsg]=useState<Record<string,{ok:boolean;text:string}|undefined>>({});
  const [busy,setBusy]=useState("");
  const say=(k:string,ok:boolean,text:string)=>setMsg(m=>({...m,[k]:{ok,text}}));
  const saveProfile=async(e:React.FormEvent)=>{e.preventDefault();setBusy("profile");try{const r=await api<{user:SessionUser}>("/api/auth/profile",{method:"PATCH",body:{name}});setUser?.(r.user);say("profile",true,"Profil berhasil disimpan.")}catch(err:any){say("profile",false,err.message)}finally{setBusy("")}};
  const savePw=async(e:React.FormEvent)=>{e.preventDefault();if(pw.next!==pw.confirm)return say("pw",false,"Konfirmasi kata sandi tidak sama.");setBusy("pw");try{await api("/api/auth/password",{method:"POST",body:{current:pw.current,next:pw.next}});setPw({current:"",next:"",confirm:""});say("pw",true,"Kata sandi berhasil diganti. Gunakan kata sandi baru saat masuk berikutnya.")}catch(err:any){say("pw",false,err.message)}finally{setBusy("")}};
  const savePrefs=(e:React.FormEvent)=>{e.preventDefault();localStorage.setItem(PREFS_KEY,JSON.stringify(prefs));setFilters(prefs);say("prefs",true,"Preferensi disimpan dan langsung diterapkan.")};
  const Note=({k}:{k:string})=>msg[k]?<p className={"settings-note "+(msg[k]!.ok?"ok":"err")} role="status">{msg[k]!.text}</p>:null;
  return <div className="settings-grid">
    {!beneficiary&&<section className="card settings-card"><div className="section-heading"><div><h2>Profil</h2><p>Informasi akun yang tampil di sistem.</p></div></div>
      <form onSubmit={saveProfile} className="settings-form">
        <div className="settings-identity"><span className="avatar">{user?.initials}</span><div><b>{user?.name}</b><small>{user?.title}</small></div></div>
        <label>Nama lengkap<input value={name} onChange={e=>setName(e.target.value)} required minLength={3}/></label>
        <label>Email<input value={user?.email||""} disabled/></label>
        <label>Peran<input value={user?.title||""} disabled/></label>
        <Note k="profile"/>
        <button className="primary-button" disabled={busy==="profile"||name.trim()===user?.name}>{busy==="profile"?"Menyimpan...":"Simpan profil"}</button>
      </form></section>}
    <section className="card settings-card"><div className="section-heading"><div><h2>Keamanan</h2><p>Ganti kata sandi akun Anda.</p></div></div>
      <form onSubmit={savePw} className="settings-form">
        <label>Kata sandi saat ini<input type="password" autoComplete="current-password" value={pw.current} onChange={e=>setPw({...pw,current:e.target.value})} required/></label>
        <label>Kata sandi baru<input type="password" autoComplete="new-password" value={pw.next} onChange={e=>setPw({...pw,next:e.target.value})} required minLength={8}/><small>Minimal 8 karakter.</small></label>
        <label>Ulangi kata sandi baru<input type="password" autoComplete="new-password" value={pw.confirm} onChange={e=>setPw({...pw,confirm:e.target.value})} required minLength={8}/></label>
        <Note k="pw"/>
        <button className="primary-button" disabled={busy==="pw"}>{busy==="pw"?"Menyimpan...":"Ganti kata sandi"}</button>
      </form></section>
    {!beneficiary&&<section className="card settings-card"><div className="section-heading"><div><h2>Preferensi Tampilan</h2><p>Filter bawaan saat membuka dashboard.</p></div></div>
      <form onSubmit={savePrefs} className="settings-form">
        <label>Periode bawaan<select value={prefs.months} onChange={e=>setPrefs({...prefs,months:Number(e.target.value)})}><option value={3}>3 bulan terakhir</option><option value={6}>6 bulan terakhir</option><option value={12}>12 bulan terakhir</option></select></label>
        <label>Program bawaan<select value={prefs.program} onChange={e=>setPrefs({...prefs,program:e.target.value})}><option>Semua Program</option>{programs.map(p=><option key={p}>{p}</option>)}</select></label>
        <Note k="prefs"/>
        <button className="primary-button">Simpan preferensi</button>
      </form></section>}
    <section className="card settings-card"><div className="section-heading"><div><h2>Sesi</h2><p>Akhiri sesi di perangkat ini.</p></div></div>
      <div className="settings-form"><p className="settings-help">Sesi masuk berlaku 12 jam. Keluar jika Anda memakai perangkat bersama.</p><button className="outline-button danger-outline" onClick={logout}><Icon name="logout" size={17}/> Keluar dari akun</button></div></section>
  </div>;
}

function StatusBadge({ children, type }: { children: React.ReactNode; type?: string }) {
  const key = (type || String(children)).toLowerCase().replaceAll(" ", "-");
  return <span className={`badge badge-${key}`}><span className="badge-dot"/>{children}</span>;
}

function KpiCard({ icon, label, value, note, tone }: { icon: IconName; label: string; value: string; note: string; tone: string }) {
  return (
    <div className="kpi-card">
      <div className={`kpi-icon ${tone}`}><Icon name={icon}/></div>
      <div className="kpi-copy"><span>{label}</span><strong>{value}</strong><small>{note}</small></div>
      <button className="icon-button" aria-label={`Lihat ${label}`}><Icon name="chevron" size={16}/></button>
    </div>
  );
}

function DemoLabel() {
  return null;
}

function LoginScreen({ onLogin }: { onLogin: (user: SessionUser) => void }) {
  const [role, setRole] = useState<"manager" | "admin" | "field" | "beneficiary">("manager");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setLoading(true);
    setError("");
    try {
      const { token, user } = await api<{ token: string; user: SessionUser }>("/api/auth/login", { method: "POST", body: { identifier: fd.get("identifier"), password: fd.get("password"), role } });
      setToken(token, fd.get("remember") === "on");
      onLogin(user);
    } catch (err: any) {
      setError(err.message);
      setLoading(false);
    }
  };
  return (
    <div className="login-screen">
      <section className="login-brand">
        <div className="login-brand-top"><Logo/><span className="secure-pill"><Icon name="shield" size={14}/> Platform monitoring terpercaya</span></div>
        <div className="login-story">
          <span className="eyebrow">GRADUATION INTELLIGENCE</span>
          <h1>Setiap bantuan memiliki perjalanan yang perlu dijaga.</h1>
          <p>TUMBUH menghubungkan baseline, intervensi, check-in, status graduasi, dan tindak lanjut dalam satu sistem yang transparan.</p>
          <div className="login-impact">
            <div><strong>1.248</strong><span>Mustahik dipantau</span></div>
            <div><strong>68%</strong><span>Tren membaik</span></div>
            <div><strong>92%</strong><span>Check-in tepat waktu</span></div>
          </div>
        </div>
        <div className="journey-visual">
          <div className="journey-heading"><span>Perjalanan menuju kemandirian</span><DemoLabel/></div>
          <div className="journey-line">
            {[
              ["01", "Baseline", "Titik awal"],
              ["02", "Intervensi", "Dukungan"],
              ["03", "Check-in", "Perkembangan"],
              ["04", "Graduasi", "Kemandirian"],
            ].map((item, index) => <div className={index < 3 ? "complete" : "current"} key={item[0]}><span><Icon name={index < 3 ? "check" : "award"} size={15}/></span><b>{item[1]}</b><small>{item[2]}</small></div>)}
          </div>
        </div>
        <footer><span>© 2026 TUMBUH</span><span>Mengukur Perjalanan, Mengawal Kemandirian.</span></footer>
      </section>
      <section className="login-panel">
        <div className="login-form-wrap">
          <div className="login-mobile-logo"><Logo/></div>
          <div className="login-heading"><span className="eyebrow">SELAMAT DATANG</span><h2>Masuk ke ruang kerja</h2><p>Gunakan akun institusi Anda untuk melanjutkan.</p></div>
          <div className="role-selector four">
            <button className={role === "manager" ? "active" : ""} onClick={() => setRole("manager")}><Icon name="chart"/><span><b>Manager</b><small>Monitoring program</small></span></button>
            <button className={role === "admin" ? "active" : ""} onClick={() => setRole("admin")}><Icon name="settings"/><span><b>Admin</b><small>Kelola institusi</small></span></button>
            <button className={role === "field" ? "active" : ""} onClick={() => setRole("field")}><Icon name="users"/><span><b>Petugas</b><small>Aplikasi lapangan</small></span></button>
            <button className={role === "beneficiary" ? "active" : ""} onClick={() => setRole("beneficiary")}><Icon name="person"/><span><b>Mustahik</b><small>Portal pribadi</small></span></button>
          </div>
          <form onSubmit={submit}>
            <label>{role === "beneficiary" ? "Nomor telepon atau ID Mustahik" : "Alamat email"}<div className="login-input"><Icon name="person" size={18}/><input key={role} name="identifier" type={role === "beneficiary" ? "text" : "email"} defaultValue={role === "admin" ? "admin@tumbuh.id" : role === "field" ? "rina@tumbuh.id" : role === "beneficiary" ? "MST-24018" : "arif@tumbuh.id"} required/></div></label>
            <label>Kata sandi<div className="login-input"><Icon name="shield" size={18}/><input type={showPassword ? "text" : "password"} name="password" placeholder="Masukkan kata sandi" autoComplete="current-password" required/><button type="button" onClick={() => setShowPassword(!showPassword)}><Icon name="eye" size={17}/></button></div></label>
            <div className="login-options"><label><input type="checkbox" name="remember" defaultChecked/> Ingat saya</label><button type="button">Lupa kata sandi?</button></div>
            {error&&<p role="alert" style={{color:"#DC2626",fontSize:13,fontWeight:600,margin:"0 0 12px"}}>{error}</p>}<button className="login-button" type="submit" disabled={loading}>{loading ? <><span className="spinner"/> Menyiapkan ruang kerja...</> : <>Masuk ke TUMBUH <span>→</span></>}</button>
          </form>
          <div className="login-security"><Icon name="shield" size={18}/><p><b>Akses aman berbasis peran</b><span>Data yang Anda lihat dibatasi sesuai institusi, program, dan penugasan.</span></p></div>
          <p className="demo-hint">Akun demo: kata sandi <b>tumbuh123</b> untuk semua peran.</p>
        </div>
      </section>
    </div>
  );
}

function Dashboard({ goTo }: { goTo: (id: string) => void }) {
  const { stats: s } = useData();
  const all = useBeneficiaries();
  if (!s) return <LoadingCard/>;
  const recent=[...all].sort((a,b)=>String(b.lastCheckinIso||"").localeCompare(String(a.lastCheckinIso||"")));
  const share=(n:number)=>s.total?Math.round(n/s.total*100):0;
  let acc=0;
  const donut=STATUSES.map(st=>{const from=acc;acc+=share(s.byStatus[st]);return `${STATUS_COLORS[st]} ${from}% ${st==="Muzaki"?100:acc}%`}).join(",");
  const vals=s.monthly.map((m:any)=>m.improvingPct);
  const lo=Math.max(0,Math.min(...vals)-10), hi=Math.min(100,Math.max(...vals)+10);
  const pts=s.monthly.map((m:any,i:number)=>[5+i*(490/Math.max(1,s.monthly.length-1)),178-((m.improvingPct-lo)/Math.max(1,hi-lo))*158]);
  const line=pts.map((p:number[],i:number)=>`${i?"L":"M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ");
  const stories=[...s.programs].filter((p:any)=>p.count>0).sort((a:any,b:any)=>b.count-a.count).slice(0,4);
  const fmt=(n:number)=>n.toLocaleString("id-ID");
  return (
    <>
      <section className="command-hero">
        <div className="command-copy">
          <span className="eyebrow">PROGRAM PULSE · {s.monthLabel}</span>
          <h2>{s.improvingPct}% mustahik menunjukkan perkembangan positif.</h2>
          <p>Fokus saat ini adalah menyelesaikan {s.monitoring.late} check-in terlambat dan meninjau {s.alerts.critical} alert prioritas tinggi.</p>
          <div><button className="hero-primary" onClick={() => goTo("warning")}>Tinjau prioritas hari ini <span>→</span></button><button className="hero-link" onClick={() => goTo("reports")}>Buka laporan dampak</button></div>
        </div>
        <div className="journey-snapshot">
          <div className="snapshot-head"><span>Perjalanan Program</span><b>{fmt(s.total)} Mustahik</b></div>
          <div className="snapshot-track">
            {STATUSES.map(st=><div key={st} style={{flex:`${Math.max(1,s.byStatus[st]||0)} 1 0`}} title={`${st}: ${s.byStatus[st]} mustahik (${share(s.byStatus[st])}%)`}><span>{s.byStatus[st]}</span><small>{st}</small></div>)}
          </div>
          <div className="snapshot-note"><Icon name="trend" size={16}/><span><b>{s.movedUpPct}%</b> mustahik naik status sejak awal program</span></div>
        </div>
      </section>
      <section className="program-stories">
        <div className="stories-heading"><div><span className="eyebrow">CERITA PROGRAM</span><h2>Aktivitas nyata dari lapangan</h2></div><button onClick={() => goTo("insight")}>Lihat semua program <Icon name="chevron" size={17}/></button></div>
        <div className="stories-grid">
          {stories.map((p:any,i:number)=><button className="story-card" key={p.name} onClick={() => goTo("beneficiaries")}><img src={programImages[p.name]||umkmImage} alt={`Dokumentasi program ${p.name}`}/><span className="story-overlay"/><div><span className="story-index">0{i+1}</span><StatusBadge type={p.status==="Aktif"?"aktif":"selesai"}>{p.status==="Aktif"?"Program Aktif":"Selesai"}</StatusBadge><h3>{p.name}</h3><p>{p.story?`${p.story.name} dan ${p.count-1} mustahik lain didampingi program ini.`:"Belum ada mustahik terdaftar."}</p><footer><span>{p.count} mustahik</span><b>{p.improving}% membaik</b></footer></div></button>)}
        </div>
      </section>
      <div className="kpi-grid">
        <KpiCard icon="users" label="Total Mustahik" value={fmt(s.total)} note={`+${s.newThisMonth} bulan ini`} tone="blue"/>
        <KpiCard icon="trend" label="Mustahik Berkembang" value={fmt(s.byStatus.Berkembang)} note={`${share(s.byStatus.Berkembang)}% dari total`} tone="cyan"/>
        <KpiCard icon="award" label="Mandiri & Muzaki" value={fmt(s.independent)} note={`${s.byStatus.Muzaki} sudah menjadi muzaki`} tone="green"/>
        <KpiCard icon="alert" label="Perlu Tindak Lanjut" value={fmt(s.alerts.open)} note={`${s.alerts.critical} prioritas tinggi · ${s.alerts.followups} tugas aktif`} tone="orange"/>
      </div>
      <div className="dashboard-grid">
        <section className="card distribution-card">
          <div className="section-heading"><div><h2>Distribusi Status Graduasi</h2><p>{s.program} · {s.monthLabel.toLowerCase().replace(/^\w/,(c:string)=>c.toUpperCase())}</p></div><button className="ghost-button" onClick={()=>goTo("graduation")}>Lihat detail <Icon name="chevron" size={15}/></button></div>
          <div className="distribution-content">
            <div className="donut-wrap">
              <div className="donut" style={{background:`conic-gradient(${donut})`}}><div><strong>{fmt(s.total)}</strong><span>Total Mustahik</span></div></div>
            </div>
            <div className="legend">
              {STATUSES.map(st=><div key={st}><span className={`legend-color ${st.toLowerCase()}`}/><p><b>{st}</b><small>{s.byStatus[st]} mustahik</small></p><strong>{share(s.byStatus[st])}%</strong></div>)}
            </div>
          </div>
          <div className="rule-note"><Icon name="shield" size={18}/><span>Status dihitung dengan aturan lembaga yang tervalidasi dan tetap memerlukan tinjauan manajer.</span></div>
        </section>
        <section className="card trend-card">
          <div className="section-heading"><div><h2>Tren Perkembangan</h2><p>% check-in dengan pendapatan meningkat · {s.monthly.length} bulan terakhir</p></div></div>
          <div className="chart-legend"><span className="positive">Membaik <b>{s.improvingPct}%</b></span><span className="neutral">Stagnan <b>{s.stagnantPct}%</b></span><span className="negative">Menurun <b>{s.decliningPct}%</b></span></div>
          <div className="line-chart">
            <div className="chart-lines"><i/><i/><i/><i/></div>
            <svg viewBox="0 0 500 190" preserveAspectRatio="none">
              <defs><linearGradient id="area" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2E86EB" stopOpacity=".22"/><stop offset="1" stopColor="#2E86EB" stopOpacity="0"/></linearGradient></defs>
              <path d={`${line} L495 188 L5 188Z`} fill="url(#area)"/>
              <path d={line} fill="none" stroke="#2E86EB" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>
              {pts.map((p:number[],i:number)=><circle key={i} cx={p[0]} cy={p[1]} r="5" fill="white" stroke="#2E86EB" strokeWidth="3"><title>{`${s.monthly[i].label}: ${s.monthly[i].improvingPct}% (${s.monthly[i].checkins} check-in)`}</title></circle>)}
            </svg>
            <div className="chart-months">{s.monthly.map((m:any)=><span key={m.label} title={`${m.improvingPct}% dari ${m.checkins} check-in`}>{m.label} · {m.improvingPct}%</span>)}</div>
          </div>
        </section>
        <section className="card monitoring-card">
          <div className="section-heading"><div><h2>Aktivitas Monitoring</h2><p>Bulan berjalan</p></div><button className="ghost-button" onClick={() => goTo("monitoring")}>Semua aktivitas <Icon name="chevron" size={15}/></button></div>
          <div className="completion">
            <div className="completion-ring" style={{background:`conic-gradient(var(--blue) 0 ${s.monitoring.donePct}%,#e7eef7 ${s.monitoring.donePct}%)`}}><div><strong>{s.monitoring.donePct}%</strong><span>Selesai</span></div></div>
            <div className="completion-copy"><strong>{s.monitoring.done} dari {s.monitoring.due} check-in selesai</strong><p>{s.monitoring.due-s.monitoring.done} check-in perlu diselesaikan sebelum akhir bulan.</p><div className="progress"><span style={{width:`${s.monitoring.donePct}%`}}/></div></div>
          </div>
          <div className="mini-stats">
            <div><span className="mini-icon blue"><Icon name="check" size={16}/></span><p><b>{s.monitoring.done}</b><small>Selesai</small></p></div>
            <div><span className="mini-icon orange"><Icon name="clock" size={16}/></span><p><b>{s.monitoring.scheduled}</b><small>Terjadwal</small></p></div>
            <div><span className="mini-icon red"><Icon name="alert" size={16}/></span><p><b>{s.monitoring.late}</b><small>Terlambat</small></p></div>
          </div>
        </section>
        <section className="card alerts-card">
          <div className="section-heading"><div><h2>Early Warning Terbaru</h2><p>Memerlukan tinjauan Anda</p></div><button className="ghost-button" onClick={() => goTo("warning")}>Lihat semua <Icon name="chevron" size={15}/></button></div>
          <div className="alert-list">
            {s.alerts.latest.length===0&&<p style={{color:"#64748B",fontSize:13}}>Tidak ada alert terbuka.</p>}
            {s.alerts.latest.map((a:any)=><button key={a.id} onClick={() => goTo("warning")}><span className={`alert-symbol ${a.severity==="Kritis"?"critical":"warning"}`}><Icon name={a.icon as IconName}/></span><div><b>{a.reason}</b><p>{a.name} · {a.program}</p></div><span><StatusBadge type={a.severity.toLowerCase()}>{a.severity}</StatusBadge><small>{a.when}</small></span></button>)}
          </div>
        </section>
      </div>
      <section className="card recent-card">
        <div className="section-heading"><div><h2>Perkembangan Mustahik Terbaru</h2><p>Pembaruan dari petugas lapangan</p></div><button className="ghost-button" onClick={() => goTo("beneficiaries")}>Lihat semua mustahik <Icon name="chevron" size={15}/></button></div>
        <BeneficiaryTable compact items={recent} onSelect={() => goTo("beneficiaries")}/>
      </section>
    </>
  );
}

function LoadingCard({ text = "Memuat data..." }: { text?: string }) {
  return <section className="card"><p style={{padding:24,color:"#64748B",fontSize:14}}>{text}</p></section>;
}

function AdminDashboard({ goTo }: { goTo: (id: string) => void }) {
  const { stats: s, user } = useData();
  if (!s) return <LoadingCard/>;
  const inst=s.institution;
  const colors=["#2E86EB","#10B981","#F59E0B","#7367F0","#0B2D5B"];
  const attention=[inst.pendingIndicators>0,inst.inactiveUsers>0].filter(Boolean).length+1;
  return <>
    <div className="admin-welcome">
      <div><span className="eyebrow">INSTITUTION OVERVIEW</span><h2>Selamat datang kembali, {user?.name?.split(" ")[0]}.</h2><p>Semua layanan berjalan normal. Ada {attention} hal yang perlu ditinjau.</p></div>
      <button className="primary-button" onClick={() => goTo("programs")}><Icon name="plus" size={17}/> Buat Program Baru</button>
    </div>
    <div className="kpi-grid">
      <KpiCard icon="chart" label="Total Programs" value={String(inst.programs)} note={`${inst.activePrograms} aktif · ${inst.programs-inst.activePrograms} selesai`} tone="blue"/>
      <KpiCard icon="users" label="Total Mustahik" value={s.total.toLocaleString("id-ID")} note={`+${s.newThisMonth} bulan ini`} tone="cyan"/>
      <KpiCard icon="person" label="Active Field Officers" value={String(inst.officers)} note={`Mendampingi ${s.total} mustahik`} tone="green"/>
      <KpiCard icon="clipboard" label="Total Check-ins" value={inst.checkins.toLocaleString("id-ID")} note={`${s.monitoring.donePct}% selesai bulan ini`} tone="orange"/>
    </div>
    <div className="admin-grid">
      <section className="card program-overview">
        <div className="section-heading"><div><h2>Program Activity Overview</h2><p>Check-in tepat waktu per program</p></div><button className="ghost-button" onClick={() => goTo("programs")}>Kelola program <Icon name="chevron" size={15}/></button></div>
        {s.programs.slice(0,5).map((p:any,i:number)=><div className="program-progress" key={p.name}><span className="program-logo" style={{background:colors[i%colors.length]}}>{p.name.split(" ").map((x:string)=>x[0]).join("")}</span><div><b>{p.name}</b><small>{p.count} mustahik</small></div><div className="progress"><span style={{width:`${p.checkinRate}%`,background:colors[i%colors.length]}}/></div><strong>{p.checkinRate}%</strong></div>)}
      </section>
      <section className="card system-health">
        <div className="section-heading"><div><h2>System Health</h2><p>Kualitas data hari ini</p></div><span className="healthy"><i/> Semua normal</span></div>
        <div className="health-ring" style={{background:`conic-gradient(#10B981 0 ${s.onTime}%,#e7eef7 ${s.onTime}%)`}}><div><strong>{s.onTime}%</strong><span>Check-in tepat waktu</span></div></div>
        <div className="health-details"><span><i className="green"/> Consent aktif <b>{inst.consentPct}%</b></span><span><i className="blue"/> Akun aktif <b>{inst.verifiedPct}%</b></span><span><i className="orange"/> Indikator tervalidasi <b>{inst.validatedPct}%</b></span></div>
      </section>
      <section className="card activity-panel">
        <div className="section-heading"><div><h2>Latest System Activity</h2><p>Aktivitas penting lintas program</p></div><button className="ghost-button" onClick={() => goTo("audit")}>Audit log <Icon name="chevron" size={15}/></button></div>
        {inst.recentActivity.map((x:any,i:number)=><div className="activity-item" key={i}><span className="avatar small">{x.actor.split(" ").map((w:string)=>w[0]).slice(0,2).join("")}</span><p><b>{x.actor}</b> {x.action.toLowerCase()} · {x.target}<small>{x.when}</small></p><button onClick={()=>goTo("audit")} aria-label="Buka audit log">•••</button></div>)}
      </section>
      <section className="card attention-panel">
        <div className="section-heading"><div><h2>Needs Attention</h2><p>Konfigurasi yang perlu ditinjau</p></div><span className="count-pill">{attention} item</span></div>
        {inst.pendingIndicators>0&&<button onClick={() => goTo("indicators")}><span className="alert-symbol warning"><Icon name="settings"/></span><div><b>{inst.pendingIndicators} indikator menunggu validasi</b><small>Formula dan ambang belum diterbitkan</small></div><Icon name="chevron"/></button>}
        {inst.inactiveUsers>0&&<button onClick={() => goTo("users")}><span className="alert-symbol critical"><Icon name="person"/></span><div><b>{inst.inactiveUsers} akun nonaktif</b><small>Tinjau apakah akses masih diperlukan</small></div><Icon name="chevron"/></button>}
        <button onClick={() => goTo("audit")}><span className="alert-symbol warning"><Icon name="shield"/></span><div><b>Review akses kuartalan</b><small>Jadwal peninjauan hak akses</small></div><Icon name="chevron"/></button>
      </section>
    </div>
  </>;
}

function AdminDataPage({ type, onAction }: { type: "programs" | "users" | "indicators" | "audit"; onAction: (label: string) => void }) {
  const [query,setQuery]=useState("");
  const [statusFilter,setStatusFilter]=useState("Semua Status");
  const configs = {
    programs: { title: "Daftar Program", desc: "6 program · 4 aktif", action: "Tambah Program", headers: ["Program", "Periode", "Mustahik", "Program Manager", "Status"], rows: [
      ["UMKM Berdaya","Jan–Des 2026","324","Arif Nugroho","Aktif"],["Ternak Mandiri","Mar–Des 2026","216","Maya Pratiwi","Aktif"],["Warung Tumbuh","Jan–Sep 2026","198","Arif Nugroho","Aktif"],["Jahit Sejahtera","Feb–Nov 2026","165","Rahman Hakim","Aktif"],["Kebun Produktif","Jan–Des 2025","186","Maya Pratiwi","Selesai"],
    ]},
    users: { title: "Direktori Pengguna", desc: "48 pengguna dalam institusi", action: "Tambah User", headers: ["Pengguna", "Role", "Akses Program", "Aktivitas Terakhir", "Status"], rows: [
      ["Arif Nugroho","Program Manager","3 program","Hari ini, 09:42","Aktif"],["Rina Amalia","Field Officer","2 program","Hari ini, 09:38","Aktif"],["Dedi Pratama","Field Officer","1 program","Kemarin, 16:20","Aktif"],["Maya Pratiwi","Program Manager","2 program","Kemarin, 14:12","Aktif"],["Fajar Nugraha","Field Officer","1 program","3 hari lalu","Nonaktif"],
    ]},
    indicators: { title: "Konfigurasi Indikator", desc: "Nilai tanpa validasi tidak digunakan untuk keputusan", action: "Tambah Indikator", headers: ["Kategori & Indikator", "Satuan", "Frekuensi", "Kelompok", "Status"], rows: [
      ["Ekonomi · Pendapatan rumah tangga","Rupiah","Bulanan","Semua program","Aktif"],["Usaha · Status usaha produktif","Pilihan","Bulanan","UMKM","Aktif"],["Ketahanan · Kebutuhan dasar","Indeks","Triwulanan","Semua program","Menunggu Validasi"],["Syariah · Kriteria Muzaki","Aturan","Triwulanan","Semua program","Menunggu Validasi"],["Ekonomi · Had Kifayah","Konfigurasi","Tahunan","Semua program","Menunggu Validasi"],
    ]},
    audit: { title: "Aktivitas Sistem", desc: "Log tidak dapat diubah oleh pengguna biasa", action: "Export Log", headers: ["Pengguna", "Aktivitas", "Data Terdampak", "Waktu", "Status"], rows: [
      ["Rina Amalia","Membuat check-in","MST-24018","Hari ini, 09:38","Berhasil"],["Arif Nugroho","Assign follow-up","MST-24031","Hari ini, 09:22","Berhasil"],["Nadia Putri","Mengubah indikator","Ketahanan dasar","Hari ini, 08:41","Review"],["System","Sinkronisasi data","18 catatan","Hari ini, 08:32","Berhasil"],["Dedi Pratama","Memperbarui intervensi","MST-24044","Kemarin, 16:20","Berhasil"],
    ]},
  }[type];
  const [remote,remoteLoading]=useApi<{desc:string;rows:string[][]}|null>(`/api/admin/${type}`,null);
  configs.rows=remote?remote.rows:[];
  if(remote)configs.desc=remote.desc;else if(remoteLoading)configs.desc="Memuat data...";
  const displayedRows=configs.rows.filter(row=>
    row.join(" ").toLowerCase().includes(query.toLowerCase())&&
    (statusFilter==="Semua Status"||row[row.length-1]===statusFilter)
  );
  const paged=usePaged(displayedRows,[query,statusFilter,type,displayedRows.length]);
  return <>
    {type === "indicators" && <div className="governance-banner"><Icon name="shield"/><div><b>Konfigurasi aman dan dapat ditelusuri</b><p>IKB, had kifayah, nisab, formula, bobot, dan ambang tidak akan digunakan sebelum divalidasi lembaga.</p></div><StatusBadge type="menunggu-validasi">Menunggu Validasi</StatusBadge></div>}
    <div className="toolbar"><label className="search-box"><Icon name="search" size={18}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder={`Cari ${configs.title.toLowerCase()}...`}/></label><select className="filter-select" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option>Semua Status</option>{[...new Set(configs.rows.map(row=>row[row.length-1]))].map(value=><option key={value}>{value}</option>)}</select><select className="filter-select"><option>Semua Periode</option><option>Januari–Juni 2026</option><option>Juli–Desember 2026</option></select><button className="primary-button"><Icon name={type==="audit"?"download":"plus"} size={17}/> {configs.action}</button></div>
    <section className="card data-card admin-table">
      <div className="section-heading"><div><h2>{configs.title}</h2><p>{configs.desc}</p></div><DemoLabel/></div>
      <div className="table-wrap"><table><thead><tr>{configs.headers.map(h=><th key={h}>{h}</th>)}<th>Aksi</th></tr></thead><tbody>{paged.rows.map((row,i)=><tr key={i} onClick={()=>onAction(`Lihat ${type}: ${row[0]}`)}>{row.map((cell,j)=><td key={j}>{j===0?<div className="admin-primary-cell"><span>{cell.split(" ").map(x=>x[0]).slice(0,2).join("")}</span><b>{cell}</b></div>:j===row.length-1?<StatusBadge type={cell.toLowerCase().replace(" ","-")}>{cell}</StatusBadge>:cell}</td>)}<td><button className="table-view-button" onClick={event=>{event.stopPropagation();onAction(`Lihat ${type}: ${row[0]}`)}}><Icon name="eye" size={15}/> Lihat</button></td></tr>)}</tbody></table></div>
      <Pager {...paged}/>
    </section>
  </>;
}

const PAGE_SIZE=10;
function usePaged<T>(rows:T[],deps:unknown[]){
  const [page,setPage]=useState(1);
  useEffect(()=>setPage(1),deps);
  const pages=Math.max(1,Math.ceil(rows.length/PAGE_SIZE));
  const current=Math.min(page,pages);
  return {rows:rows.slice((current-1)*PAGE_SIZE,current*PAGE_SIZE),page:current,pages,setPage,total:rows.length};
}
function Pager({page,pages,setPage,total,suffix=""}:{page:number;pages:number;setPage:(n:number)=>void;total:number;suffix?:string}){
  const from=total===0?0:(page-1)*PAGE_SIZE+1, to=Math.min(total,page*PAGE_SIZE);
  const nums=Array.from({length:pages},(_,i)=>i+1).filter(n=>n===1||n===pages||Math.abs(n-page)<=1);
  return <div className="pagination"><span>Menampilkan {from}–{to} dari {total} data{suffix}</span><div>
    <button disabled={page<=1} onClick={()=>setPage(page-1)} aria-label="Halaman sebelumnya">‹</button>
    {nums.map((n,i)=><span key={n} style={{display:"contents"}}>{i>0&&n-nums[i-1]>1&&<em className="pager-gap">…</em>}<button className={n===page?"active":""} onClick={()=>setPage(n)}>{n}</button></span>)}
    <button disabled={page>=pages} onClick={()=>setPage(page+1)} aria-label="Halaman berikutnya">›</button></div></div>;
}

function BeneficiaryTable({ compact = false, onSelect, items }: { compact?: boolean; onSelect: (b: Person) => void; items?: Person[] }) {
  const all = useBeneficiaries();
  const list = items ?? all;
  const rows = compact ? list.slice(0, 4) : list;
  return <div className="table-wrap"><table><thead><tr><th>Mustahik</th><th>Program</th><th>Status Graduasi</th><th>Tren</th><th>Check-in Terakhir</th><th></th></tr></thead><tbody>{rows.map((b)=><tr key={b.id} onClick={()=>onSelect(b)}><td><div className="person-cell photo"><img src={b.image} alt={`Foto ${b.name}`}/><p><b>{b.name}</b><small>{b.id}</small></p></div></td><td>{b.program}</td><td><StatusBadge>{b.status}</StatusBadge></td><td><StatusBadge>{b.trend}</StatusBadge></td><td>{b.checkin}</td><td><button className="row-action"><Icon name="chevron" size={16}/></button></td></tr>)}</tbody></table></div>
}

function Beneficiaries({ openProfile }: { openProfile: (b: Person) => void }) {
  const [query,setQuery]=useState("");
  const [program,setProgram]=useState("Semua Program");
  const [status,setStatus]=useState("Semua Status");
  const [trend,setTrend]=useState("Semua Tren");
  const beneficiaries = useBeneficiaries();
  const filtered=beneficiaries.filter(item=>
    (item.name.toLowerCase().includes(query.toLowerCase())||item.id.toLowerCase().includes(query.toLowerCase()))&&
    (program==="Semua Program"||item.program===program)&&
    (status==="Semua Status"||item.status===status)&&
    (trend==="Semua Tren"||item.trend===trend)
  );
  const paged=usePaged(filtered,[query,program,status,trend]);
  return <>
    <div className="toolbar">
      <label className="search-box"><Icon name="search" size={18}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Cari nama atau ID mustahik..."/></label>
      <select className="filter-select" value={program} onChange={e=>setProgram(e.target.value)}><option>Semua Program</option>{[...new Set(beneficiaries.map(x=>x.program))].map(x=><option key={x}>{x}</option>)}</select>
      <select className="filter-select" value={status} onChange={e=>setStatus(e.target.value)}><option>Semua Status</option><option>Rentan</option><option>Berkembang</option><option>Mandiri</option><option>Muzaki</option></select>
      <select className="filter-select" value={trend} onChange={e=>setTrend(e.target.value)}><option>Semua Tren</option><option>Membaik</option><option>Stagnan</option><option>Menurun</option></select>
      <button className="primary-button"><Icon name="plus" size={17}/> Tambah Mustahik</button>
    </div>
    <section className="card data-card">
      <div className="section-heading"><div><h2>Direktori Mustahik</h2><p>{beneficiaries.length} penerima manfaat terdaftar</p></div><DemoLabel/></div>
      <BeneficiaryTable items={paged.rows} onSelect={openProfile}/>
      <Pager {...paged}/>
    </section>
  </>;
}

function Monitoring({ onAction }: { onAction: (label: string) => void }) {
  const { stats: s } = useData();
  const beneficiaries = useBeneficiaries();
  const today=todayIso();
  const due=(b:Person)=>{const d=b.lastCheckinIso?new Date(b.lastCheckinIso+"T00:00:00"):new Date();d.setDate(d.getDate()+30);return d;};
  const queue=[...beneficiaries].sort((a,b)=>String(a.lastCheckinIso||"").localeCompare(String(b.lastCheckinIso||""))).slice(0,6);
  const MON=["JAN","FEB","MAR","APR","MEI","JUN","JUL","AGU","SEP","OKT","NOV","DES"];
  return <div className="two-column">
    <section className="card data-card wide">
      <div className="section-heading"><div><h2>Jadwal Check-in</h2><p>Prioritas: check-in terakhir paling lama</p></div></div>
      <div className="schedule-list">
        {queue.map(b=>{const d=due(b);const late=d.toISOString().slice(0,10)<today;return <div className="schedule-item" key={b.id}><div className="date-tile"><b>{d.getDate()}</b><span>{MON[d.getMonth()]}</span></div><div className="schedule-person"><b>{b.name}</b><span>{b.program} · {b.id}</span></div><div className="officer"><span className="avatar small">{(b.officer||"-").split(" ").map(x=>x[0]).slice(0,2).join("")}</span><div><small>Petugas</small><b>{b.officer||"-"}</b></div></div><StatusBadge type={late?"terlambat":"terjadwal"}>{late?"Terlambat":"Terjadwal"}</StatusBadge><button className="outline-button" onClick={e=>{e.stopPropagation();onAction(`Check-in ${b.name}`)}}>Tinjau</button></div>})}
      </div>
    </section>
    <aside className="side-stack">
      <section className="card review-card"><span className="feature-icon"><Icon name="clipboard"/></span><h3>Antrean Review</h3><strong>{s?.pendingReviews??0}</strong><p>Check-in baru menunggu tinjauan manajer.</p><button className="primary-button full" onClick={e=>{e.stopPropagation();if(queue[0])onAction(`Check-in ${queue[0].name}`)}}>Mulai Review</button></section>
      <section className="card"><h3>Kelengkapan Data</h3><div className="quality-row"><span>Baseline</span><b>{s?.baselinePct??0}%</b></div><div className="progress"><span style={{width:`${s?.baselinePct??0}%`}}/></div><div className="quality-row"><span>Consent aktif</span><b>{s?.consentPct??0}%</b></div><div className="progress green"><span style={{width:`${s?.consentPct??0}%`}}/></div><div className="quality-row"><span>Check-in terkini</span><b>{s?.onTime??0}%</b></div><div className="progress orange"><span style={{width:`${s?.onTime??0}%`}}/></div></section>
    </aside>
  </div>;
}

function Graduation({ onReview }: { onReview: (label: string) => void }) {
  const { stats: gs } = useData();
  const cnt=(k:string)=>String(gs?.byStatus?.[k]??"–");
  const stages = [
    ["Rentan",cnt("Rentan"),"Kondisi masih memerlukan bantuan atau pemantauan.","#F59E0B"],
    ["Berkembang",cnt("Berkembang"),"Menunjukkan perkembangan, belum mencapai kemandirian.","#2E86EB"],
    ["Mandiri",cnt("Mandiri"),"Memenuhi kriteria kemandirian yang telah divalidasi.","#10B981"],
    ["Muzaki",cnt("Muzaki"),"Memenuhi kriteria tervalidasi sebagai pembayar zakat.","#0B2D5B"],
  ];
  return <>
    <div className="governance-banner"><Icon name="shield"/><div><b>Mesin status berbasis aturan, bukan keputusan AI</b><p>Formula IKB, had kifayah, nisab, bobot, dan ambang masih mengikuti konfigurasi lembaga yang tervalidasi.</p></div><StatusBadge type="menunggu-validasi">Menunggu Validasi</StatusBadge></div>
    <section className="card graduation-card">
      <div className="section-heading"><div><h2>Peta Status Graduasi</h2><p>Progres status seluruh program aktif</p></div><select className="filter-select"><option>Semua Program</option><option>UMKM Berdaya</option><option>Ternak Mandiri</option><option>Jahit Sejahtera</option></select></div>
      <div className="stage-track">{stages.map((s,i)=><div className="stage" key={s[0]}><div className="stage-top"><span style={{background:s[3]}}>{i+1}</span>{i<3&&<i/>}</div><h3>{s[0]}</h3><strong>{s[1]}</strong><small>Mustahik</small><p>{s[2]}</p></div>)}</div>
    </section>
    <section className="card data-card">
      <div className="section-heading"><div><h2>Rekomendasi untuk Ditinjau</h2><p>Usulan perubahan status berdasarkan aturan aktif</p></div><span className="count-pill">8 menunggu review</span></div>
      <BeneficiaryTable compact onSelect={(person)=>onReview(`Review rekomendasi ${person.name}`)}/>
    </section>
  </>;
}

function Warning({ assign }: { assign: (alert?: any) => void }) {
  const [selected,setSelected]=useState<any>(null);
  const { refresh } = useData();
  const [severity,setSeverity]=useState("Semua Tingkat");
  const [programFilter,setProgramFilter]=useState("Semua Program");
  const [rawAlerts]=useApi<any[]>("/api/alerts",[]);
  const alerts = rawAlerts.map(a=>({...a, icon: a.icon as IconName, image: programImages[a.program]||umkmImage}));
  const visibleAlerts=alerts.filter(item=>(severity==="Semua Tingkat"||item.severity===severity)&&(programFilter==="Semua Program"||item.program===programFilter));
  return <>
    <div className="warning-summary"><div><span className="critical"><Icon name="alert"/></span><p><strong>{alerts.filter(a=>a.severity==="Kritis").length}</strong><small>Prioritas tinggi</small></p></div><div><span className="warning"><Icon name="clock"/></span><p><strong>24</strong><small>Perlu ditinjau</small></p></div><div><span className="info"><Icon name="tasks"/></span><p><strong>11</strong><small>Dalam tindak lanjut</small></p></div><div className="human-note"><Icon name="shield"/><span><b>Wajib Ditinjau Manusia</b><small>Sistem hanya memberi peringatan. Keputusan tetap dibuat oleh petugas berwenang.</small></span></div></div>
    <section className="card data-card">
      <div className="section-heading"><div><h2>Daftar Early Warning</h2><p>{alerts.length} alert terbuka · diurutkan berdasarkan prioritas</p></div><div className="inline-actions"><select className="filter-select" value={severity} onChange={e=>setSeverity(e.target.value)}><option>Semua Tingkat</option><option>Kritis</option><option>Sedang</option><option>Rendah</option></select><select className="filter-select" value={programFilter} onChange={e=>setProgramFilter(e.target.value)}><option>Semua Program</option>{[...new Set(alerts.map(x=>x.program))].map(x=><option key={x}>{x}</option>)}</select></div></div>
      <div className="warning-list">{visibleAlerts.map(a=><div className="warning-row" key={a.id} onClick={()=>setSelected(a)}><span className={`alert-symbol ${a.severity==="Kritis"?"critical":"warning"}`}><Icon name={a.icon}/></span><div className="warning-main"><b>{a.reason}</b><p>{a.name} <span>·</span> {a.program}</p><small className="alert-trigger">{a.trigger}</small></div><div><small>Tanggal terdeteksi</small><b>{a.date}</b></div><div><small>Petugas</small><b>{a.officer}</b></div><StatusBadge type={a.severity.toLowerCase()}>{a.severity}</StatusBadge><div className="warning-actions"><button className="outline-button" onClick={event=>{event.stopPropagation();setSelected(a)}}><Icon name="eye" size={15}/> Detail</button><button className="primary-button" onClick={event=>{event.stopPropagation();assign(a)}}>Assign</button></div></div>)}</div>
    </section>
    {selected&&<div className="warning-detail-backdrop" onMouseDown={()=>setSelected(null)}><div className="warning-detail-modal" onMouseDown={e=>e.stopPropagation()}>
      <header><img src={selected.image} alt={`Dokumentasi ${selected.program}`}/><span className="warning-photo-overlay"/><div><StatusBadge type={selected.severity.toLowerCase()}>{selected.severity}</StatusBadge><h2>{selected.reason}</h2><p>{selected.name} · {selected.program}</p></div><button onClick={()=>setSelected(null)}><Icon name="close"/></button></header>
      <div className="warning-detail-body">
        <div className="case-identity"><div><small>ID MUSTAHIK</small><b>{selected.beneficiary_id||"Belum terdaftar"}</b></div><div><small>TERDETEKSI</small><b>{selected.date}</b></div><div><small>PETUGAS</small><b>{selected.officer}</b></div><div><small>STATUS REVIEW</small><StatusBadge type="menunggu-validasi">Belum Ditinjau</StatusBadge></div></div>
        <section className="warning-reason"><span><Icon name="alert"/></span><div><small>ALASAN PERINGATAN</small><h3>{selected.trigger}</h3><p>{selected.comparison}</p></div></section>
        <div className="warning-evidence"><section><h3>Catatan Kondisi Lapangan</h3><p>{selected.note}</p><div className="officer-sign"><span className="avatar">RA</span><div><b>Catatan petugas</b><small>Check-in terakhir · 12 Jun 2026</small></div></div></section><section><h3>Rekomendasi untuk Manajer</h3><p>{selected.recommendation}</p><div className="human-review-note"><Icon name="shield"/><span>Peringatan ini bukan keputusan otomatis. Manajer harus memeriksa bukti dan menentukan tindakan.</span></div></section></div>
      </div>
      <footer><button className="outline-button" onClick={()=>setSelected(null)}>Tutup</button><button className="outline-button" onClick={async()=>{try{await api(`/api/alerts/${selected.id}/review`,{method:"PATCH"});setSelected(null);refresh();}catch(e:any){window.alert(e.message)}}}><Icon name="check" size={16}/> Tandai Ditinjau</button><button className="primary-button" onClick={()=>{setSelected(null);assign(selected)}}><Icon name="tasks" size={16}/> Assign Follow-up</button></footer>
    </div></div>}
  </>;
}

function Reports() {
  const { stats: s, filters, setFilters, programs } = useData();
  const [busy,setBusy]=useState<""|"pdf"|"excel">("");
  const [error,setError]=useState("");
  const run=async(kind:"pdf"|"excel")=>{setBusy(kind);setError("");try{const params={program:filters.program};kind==="pdf"?await downloadPdf("report",params):await downloadExcel("report",params);}catch(e:any){setError(e.message)}finally{setBusy("")}};
  if (!s) return <LoadingCard/>;
  const share=(n:number)=>s.total?Math.round(n/s.total*100):0;
  return <>
    <div className="report-toolbar"><div className="filter-group"><select className="filter-select" value={filters.program} onChange={e=>setFilters({...filters,program:e.target.value})}><option>Semua Program</option>{programs.map(p=><option key={p}>{p}</option>)}</select><select className="filter-select" value={filters.months} onChange={e=>setFilters({...filters,months:Number(e.target.value)})}><option value={3}>3 bulan terakhir</option><option value={6}>6 bulan terakhir</option><option value={12}>12 bulan terakhir</option></select></div><div className="inline-actions"><button className="outline-button" disabled={!!busy} onClick={()=>run("excel")}><Icon name="download" size={16}/> {busy==="excel"?"Menyiapkan...":"Excel"}</button><button className="primary-button" disabled={!!busy} onClick={()=>run("pdf")}><Icon name="download" size={16}/> {busy==="pdf"?"Menyiapkan...":"Export PDF"}</button></div></div>
    {error&&<p role="alert" style={{color:"#DC2626",fontSize:13,fontWeight:600}}>{error}</p>}
    <div className="report-hero"><div><span>LAPORAN DAMPAK PROGRAM</span><h2>Perjalanan Menuju Kemandirian</h2><p>Ringkasan agregat outcome zakat produktif · {s.program} · {s.periodLabel}</p></div><div className="impact-number"><span>Mustahik dengan tren membaik</span><strong>{s.improvingPct}%</strong><small>{s.byTrend.Membaik} dari {s.total} penerima manfaat</small></div></div>
    <div className="report-grid">
      <section className="card report-status-card"><h3>Perubahan Status</h3><p className="muted">Distribusi saat ini (awal program dalam kurung)</p><div className="report-columns">{STATUSES.map(st=><div key={st} title={`Awal: ${s.initialByStatus[st]} · Kini: ${s.byStatus[st]}`}><strong>{share(s.byStatus[st])}%</strong><span><i style={{height:`${Math.max(4,share(s.byStatus[st]))}%`,background:STATUS_COLORS[st]}}/></span><b>{st} ({share(s.initialByStatus[st])}%)</b></div>)}</div></section>
      <section className="card"><h3>Outcome Utama</h3><p className="muted">Ringkasan capaian periode</p><div className="outcomes"><div><Icon name="trend"/><span><b>{s.byTrend.Membaik}</b><small>Tren kondisi membaik</small></span></div><div><Icon name="award"/><span><b>{s.independent}</b><small>Mandiri atau Muzaki</small></span></div><div><Icon name="clipboard"/><span><b>{s.onTime}%</b><small>Check-in tepat waktu</small></span></div></div></section>
      <section className="card privacy-report"><Icon name="shield"/><div><h3>Laporan aman untuk dibagikan</h3><p>Data ditampilkan secara agregat dan terdeidentifikasi. Setiap ekspor dicatat dalam audit log.</p></div></section>
    </div>
  </>;
}

function Followup({ onOpen }: { onOpen: (label: string) => void }) {
  const [items,loading]=useApi<any[]>("/api/followups",[]);
  const cols=["PENDING","IN PROGRESS","NEEDS REVIEW","COMPLETED"].map(name=>({name,list:items.filter(i=>i.status===name)}));
  const initialsOf=(n:string)=>n.split(" ").map(x=>x[0]).slice(0,2).join("");
  return <section className="card board-card">
    <div className="section-heading"><div><h2>Papan Tindak Lanjut</h2><p>{loading?"Memuat tugas...":"Kelola kasus dari penugasan hingga selesai"}</p></div><button className="primary-button"><Icon name="plus" size={17}/> Buat Tugas</button></div>
    <div className="kanban">
      {cols.map(col=><div className="kanban-col" key={col.name}><h4>{col.name} <span>{col.list.length}</span></h4>{col.list.map(t=><div className="task-card" key={t.id}><div><StatusBadge type={t.priority.toLowerCase()}>{t.priority}</StatusBadge><button className="task-open" onClick={event=>{event.stopPropagation();onOpen(`Follow-up: ${t.title}`)}}><Icon name="eye" size={15}/> Buka Detail</button></div><h3>{t.title}</h3><p>{t.beneficiary_name} · {t.program}</p><footer><span className="avatar small" title={t.officer}>{initialsOf(t.officer)}</span><span><Icon name="calendar" size={14}/> {t.dueLabel}</span></footer></div>)}</div>)}
    </div>
  </section>;
}

function PlaceholderInsight() {
  const { stats: s } = useData();
  if (!s) return <LoadingCard/>;
  const rows=s.programs.filter((p:any)=>p.count>0);
  const best=[...rows].sort((a:any,b:any)=>b.improving-a.improving)[0];
  const stuck=[...rows].sort((a:any,b:any)=>(b.stagnant+b.declining)-(a.stagnant+a.declining))[0];
  return <><section className="card vertical-insight"><div className="section-heading"><div><h2>Perbandingan Perkembangan Program</h2><p>Proporsi tren mustahik per program · data deskriptif</p></div></div><div className="vertical-chart"><div className="vertical-axis"><span>100%</span><span>75%</span><span>50%</span><span>25%</span><span>0%</span></div><div className="vertical-plots">{rows.map((r:any)=><div className="vertical-program" key={r.name} title={`${r.count} mustahik`}><div className="stacked-column"><i className="down" style={{height:`${r.declining}%`}}/><i className="flat" style={{height:`${r.stagnant}%`}}/><i className="good" style={{height:`${r.improving}%`}}/></div><strong>{r.improving}%</strong><b>{r.name}</b><small>{r.count} mustahik</small></div>)}</div></div><div className="chart-key"><span><i className="good"/>Membaik</span><span><i className="flat"/>Stagnan</span><span><i className="down"/>Menurun</span></div></section><div className="insight-bottom"><section className="card insight-callout horizontal"><span className="feature-icon"><Icon name="chart"/></span><div><h3>Insight periode ini</h3><p>{best?`${best.name} memiliki proporsi tren membaik tertinggi (${best.improving}%).`:"Belum ada data."}</p><small>Temuan ini merupakan asosiasi, bukan klaim sebab-akibat.</small></div></section><section className="card insight-callout horizontal"><span className="feature-icon green"><Icon name="trend"/></span><div><h3>Peluang tindak lanjut</h3><p>{stuck?`${stuck.name} memiliki proporsi stagnan/menurun tertinggi (${stuck.stagnant+stuck.declining}%) dan dapat diprioritaskan untuk review.`:"Belum ada data."}</p></div></section></div></>;
}

function ProfileDrawer({ person, close, onReview }: { person: Person; close: () => void; onReview: (label: string) => void }) {
  const [tab,setTab]=useState("Perjalanan");
  const [full,setFull]=useState(false);
  const [detail,loading]=useApi<any>(`/api/beneficiaries/${person.id}`,null);
  const tabs=full?["Informasi","Perjalanan","Baseline","Intervensi","Check-in"]:["Perjalanan","Baseline","Intervensi","Check-in"];
  const checkins:any[]=detail?.checkins||[];
  const interventions:any[]=detail?.interventions||[];
  const baseline=detail?.baseline;
  const latest=checkins[0];
  const officer=person.officer||"-";
  const change=(v?:string)=>!v?"stagnan":v.startsWith("Meningkat")||v.includes("berkembang")||v==="Terpenuhi"?"membaik":v.startsWith("Menurun")||v.includes("kendala")?"menurun":"stagnan";
  const label=(c:string)=>c==="membaik"?"Membaik":c==="menurun"?"Menurun":"Stabil";
  const timeline=[
    ...checkins.slice(0,3).map(c=>({date:c.date,sort:c.created_at,title:"Check-in berkala",text:`Pendapatan ${String(c.income_change||"-").toLowerCase()} · ${c.business_condition||""}`,icon:"check",go:"Check-in"})),
    ...interventions.map(i=>({date:i.date,sort:i.created_at,title:`Intervensi: ${i.type}`,text:i.description||"",icon:"trend",go:"Intervensi"})),
    ...(baseline?[{date:baseline.date,sort:baseline.created_at,title:"Baseline tersimpan",text:`${baseline.business||"Usaha"} · kebutuhan dasar ${String(baseline.basic_needs||"-").toLowerCase()}.`,icon:"clipboard",go:"Baseline"}]:[]),
    {date:person.registered||"-",sort:"0",title:"Terdaftar dalam program",text:`Mulai mengikuti program ${person.program}.`,icon:"users",go:"Informasi"},
  ].sort((a,b)=>String(b.sort).localeCompare(String(a.sort)));
  const open=(t:string)=>{if(t==="Informasi")setFull(true);setTab(t)};
  const empty=(text:string)=><p style={{padding:"18px 0",color:"#64748B",fontSize:14}}>{loading?"Memuat...":text}</p>;
  const phone=detail?.phone?`${detail.phone.slice(0,2)}•• •••• ${detail.phone.slice(-4)}`:"-";
  return <div className="drawer-overlay" onMouseDown={close}><aside className={`profile-drawer ${full?"full-profile":""}`} onMouseDown={e=>e.stopPropagation()}>
    <header><div className="person-cell large photo"><img src={person.image} alt={`Foto ${person.name}`}/><p><b>{person.name}</b><small>{person.id} · {person.program}</small></p></div><div className="profile-header-actions">{full&&<button className="outline-button" onClick={()=>setFull(false)}>Tampilan Ringkas</button>}<button className="icon-button" onClick={close}><Icon name="close"/></button></div></header>
    <div className="privacy-strip"><Icon name="shield" size={19}/> Data pribadi ditampilkan sesuai hak akses Anda dan seluruh akses dicatat.</div>
    <div className="profile-status"><div><small>Status saat ini</small><StatusBadge>{person.status}</StatusBadge></div><div><small>Tren perkembangan</small><StatusBadge>{person.trend}</StatusBadge></div><div><small>Petugas Pendamping</small><b>{officer}</b></div><div><small>Consent</small><StatusBadge type="aktif">{person.consentDate?"Aktif":"Belum"}</StatusBadge></div></div>
    <nav className="drawer-tabs">{tabs.map(t=><button className={tab===t?"active":""} onClick={()=>setTab(t)} key={t}>{t}</button>)}</nav>
    <div className="profile-scroll">
      {tab==="Informasi"&&<div className="complete-info">
        <section className="profile-photo-card"><img src={person.image} alt={`Dokumentasi ${person.program}`}/><div><span>PROFIL MUSTAHIK</span><h2>{person.name}</h2><p>{person.program} · Terdaftar sejak {person.registered||"-"}</p></div></section>
        <div className="info-grid">{[["ID Mustahik",person.id],["Nomor Telepon",phone],["Wilayah",detail?.address||"-"],["Jumlah Keluarga",detail?.familySize?`${detail.familySize} orang`:"-"],["Pendamping",officer],["Consent",person.consentDate?`Aktif · ${person.consentDate}`:"Belum"]].map(x=><div key={x[0]}><small>{x[0]}</small><b>{x[1]}</b></div>)}</div>
        <div className="profile-section"><h3><Icon name="shield" size={18}/> Batas Akses Data</h3><p>Alamat lengkap dan nomor kontak disamarkan. Data sensitif hanya dapat dibuka oleh petugas yang ditugaskan pada program ini.</p></div>
      </div>}
      {tab==="Perjalanan"&&<div className="timeline profile-section-content">
        <div className="content-heading"><div><span>HISTORI PROGRAM</span><h3>Perjalanan Mustahik</h3></div><button className="outline-button" onClick={()=>onReview(`Export perjalanan ${person.name}`)}><Icon name="download" size={16}/> Export</button></div>
        {timeline.map((x,i)=><div className="timeline-item" key={i}><span><Icon name={x.icon as IconName} size={18}/></span><div><small>{x.date}</small><b>{x.title}</b><p>{x.text}</p></div><button aria-label={`Buka ${x.title}`} onClick={()=>open(x.go)}><Icon name="chevron" size={17}/></button></div>)}
      </div>}
      {tab==="Baseline"&&<div className="baseline-detail profile-section-content">
        <div className="content-heading"><div><span>ASESMEN AWAL</span><h3>{baseline?`Baseline ${baseline.date}`:"Baseline"}</h3><p>Potret kondisi sebelum intervensi. Data ini tidak tertimpa check-in.</p></div>{baseline&&<StatusBadge type="aktif">Terverifikasi</StatusBadge>}</div>
        {!baseline?empty("Belum ada baseline tercatat untuk mustahik ini."):<>
        <div className="baseline-summary">{[["Usaha",baseline.business||"-","chart"],["Lama Usaha",baseline.business_age||"-","clock"],["Tanggungan",baseline.dependents?`${baseline.dependents} orang`:"-","users"],["Kebutuhan Dasar",baseline.basic_needs||"-","shield"]].map(x=><div key={x[0]}><span><Icon name={x[2] as IconName}/></span><small>{x[0]}</small><b>{x[1]}</b></div>)}</div>
        <div className="officer-observation"><Icon name="clipboard"/><div><b>Catatan asesmen awal</b><p>{baseline.note||"-"}</p><small>{baseline.officer} · Field Officer</small></div></div></>}
      </div>}
      {tab==="Intervensi"&&<div className="intervention-detail profile-section-content">
        <div className="content-heading"><div><span>RIWAYAT DUKUNGAN</span><h3>Intervensi Program</h3><p>Setiap bantuan tersimpan sebagai entri histori terpisah.</p></div><button className="primary-button" onClick={()=>onReview("Catat Intervensi")}><Icon name="plus" size={16}/> Catat Intervensi</button></div>
        {interventions.length===0&&empty("Belum ada intervensi tercatat.")}
        {interventions.map((iv,i)=>i===0?<article className="intervention-entry featured" key={iv.id}><img src={person.image} alt={`Dokumentasi intervensi ${person.program}`}/><div><div><StatusBadge type="aktif">{iv.type}</StatusBadge><span>{iv.date}</span></div><h4>{iv.type}</h4><p>{iv.description||"-"}</p><footer><span><Icon name="person" size={15}/> {iv.officer}</span></footer></div></article>
          :<article className="intervention-entry compact" key={iv.id}><span><Icon name="users"/></span><div><small>{iv.date}</small><h4>{iv.type}</h4><p>{iv.description||"-"}</p></div></article>)}
      </div>}
      {tab==="Check-in"&&<div className="checkin-detail profile-section-content">
        <div className="content-heading"><div><span>MONITORING BERKALA</span><h3>Check-in Terakhir</h3><p>{latest?`Diperbarui ${latest.date} oleh ${latest.officer} · total ${checkins.length} check-in.`:"Belum ada check-in."}</p></div><StatusBadge>{person.trend}</StatusBadge></div>
        {latest?<><div className="checkin-comparison"><header><span>Indikator</span><span>Baseline</span><span>Saat Ini</span><span>Perubahan</span></header>{[["Kondisi usaha","Aktif",latest.business_condition],["Pendapatan","Titik awal",latest.income_change],["Kebutuhan dasar",baseline?.basic_needs||"-",latest.basic_needs]].map(x=>{const c=change(x[2]);return <div key={x[0]}><b>{x[0]}</b><span>{x[1]}</span><span>{x[2]||"-"}</span><StatusBadge type={c}>{label(c)}</StatusBadge></div>})}</div>
        <div className="officer-observation"><Icon name="clipboard"/><div><b>Observasi petugas</b><p>{latest.note||"-"}</p><small>{latest.officer} · {latest.date}</small></div></div></>:empty("Belum ada check-in untuk mustahik ini.")}
      </div>}
    </div>
    <footer><button className="outline-button" onClick={()=>{setFull(true);setTab("Informasi")}}><Icon name="eye" size={17}/> {full?"Profil Lengkap Terbuka":"Lihat Profil Lengkap"}</button><button className="primary-button" onClick={()=>onReview(`Check-in ${person.name}`)}><Icon name="clipboard" size={17}/> Review Check-in</button></footer>
  </aside></div>;
}

function AssignModal({ alert, close }: { alert: any; close: () => void }) {
  const { refresh } = useData();
  const [officers]=useApi<string[]>("/api/officers",[]);
  const [saved,setSaved]=useState(false);
  const [officer,setOfficer]=useState("");
  const [due,setDue]=useState(new Date(Date.now()+3*864e5).toISOString().slice(0,10));
  const [instruction,setInstruction]=useState<string>(alert?.recommendation||"Lakukan kunjungan lapangan untuk memverifikasi perubahan kondisi ekonomi dan hambatan usaha.");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const chosen=officer||(alert?.officer&&officers.includes(alert.officer)?alert.officer:officers[0])||"";
  const submit=async()=>{setBusy(true);setError("");try{await api("/api/followups",{method:"POST",body:{alertId:alert?.id,officer:chosen,due,instruction,title:alert?undefined:"Tindak lanjut mustahik"}});setSaved(true);refresh();}catch(e:any){setError(e.message)}finally{setBusy(false)}};
  const severity=alert?.severity||"Sedang";
  return <div className="modal-overlay"><div className="modal">
    {!saved ? <><header><div><h2>Assign Follow-up</h2><p>Tetapkan petugas untuk meninjau kondisi mustahik.</p></div><button className="icon-button" onClick={close}><Icon name="close"/></button></header>
    <div className="case-summary"><span className={`alert-symbol ${severity==="Kritis"?"critical":"warning"}`}><Icon name={(alert?.icon||"trend") as IconName}/></span><div><b>{alert?.reason||"Tindak lanjut mustahik"}</b><p>{alert?`${alert.name} · ${alert.beneficiary_id||alert.program}`:"-"}</p></div><StatusBadge type={severity.toLowerCase()}>{severity}</StatusBadge></div>
    <div className="form-grid"><label>Petugas lapangan<select value={chosen} onChange={e=>setOfficer(e.target.value)}>{officers.map(o=><option key={o}>{o}</option>)}</select></label><label>Tenggat waktu<input type="date" value={due} onChange={e=>setDue(e.target.value)}/></label><label className="full-field">Rekomendasi tindakan<textarea value={instruction} onChange={e=>setInstruction(e.target.value)}/></label></div>
    <div className="human-confirm"><Icon name="shield" size={18}/><span>Keputusan follow-up dibuat oleh manajer dan akan tercatat dalam audit log.</span></div>
    {error&&<p role="alert" style={{color:"#DC2626",fontSize:13,fontWeight:600}}>{error}</p>}
    <footer><button className="outline-button" onClick={close}>Batal</button><button className="primary-button" disabled={busy||!chosen} onClick={submit}>{busy?"Menyimpan...":"Assign Tugas"}</button></footer></>
    : <div className="success-state"><span><Icon name="check" size={34}/></span><h2>Tugas berhasil ditetapkan</h2><p>{chosen} akan menerima tugas ini di aplikasi mobile.</p><button className="primary-button" onClick={close}>Selesai</button></div>}
  </div></div>;
}

type Notif={key:string;kind:"danger"|"warning"|"info"|"success";title:string;body:string;time:string|null;page:string;read:boolean};
function relTime(iso:string|null){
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
const NOTIF_ICON:Record<Notif["kind"],IconName>={danger:"alert",warning:"clock",info:"bell",success:"check"};
function NotificationBell({onNavigate,className="top-icon notification",size}:{onNavigate:(page:string)=>void;className?:string;size?:number}){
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
    </div>}
  </div>;
}

function MobileApp({ onExit, onDemoAction }: { onExit: () => void; onDemoAction: (label: string) => void }) {
  const [tab,setTab]=useState("home");
  const [register,setRegister]=useState(false);
  const [step,setStep]=useState(1);
  const [synced,setSynced]=useState(false);
  const [registrationPhoto,setRegistrationPhoto]=useState("");
  const { user, beneficiaries, refresh, logout } = useData();
  const [myTasks]=useApi<any[]>("/api/followups",[]);
  const mine=beneficiaries.filter(b=>b.officer===user?.name);
  const cutoff=new Date(Date.now()-30*864e5).toISOString().slice(0,10);
  const dueList=[...mine].filter(b=>!b.lastCheckinIso||b.lastCheckinIso<cutoff).sort((a,b)=>String(a.lastCheckinIso||"").localeCompare(String(b.lastCheckinIso||"")));
  const activeTasks=myTasks.filter(t=>t.status!=="COMPLETED");
  const [reg,setReg]=useState<Record<string,any>>({});
  const [regPhotoData,setRegPhotoData]=useState("");
  const [regError,setRegError]=useState("");
  const [regBusy,setRegBusy]=useState(false);
  const saveRegistration=async()=>{
    setRegBusy(true);setRegError("");
    try{
      await api("/api/beneficiaries",{method:"POST",body:{name:reg.name||"",phone:reg.phone||"",address:reg.address||"",familySize:parseInt(reg.familySize||"4"),program:String(reg.program||"UMKM Berdaya 2026").replace(/ 2026$/,""),officer:user?.name,consent:reg.consent!==false,consentDate:reg.consentDate||todayIso(),photo:regPhotoData||undefined}});
      setRegister(false);setReg({});setRegPhotoData("");setRegistrationPhoto("");setTab("people");refresh();
    }catch(e:any){setRegError(e.message)}finally{setRegBusy(false)}
  };
  const mobileNav: {id:string;label:string;icon:IconName}[] = [
    {id:"home",label:"Beranda",icon:"home"},{id:"people",label:"Mustahik",icon:"users"},{id:"checkin",label:"Check-in",icon:"clipboard"},{id:"tasks",label:"Tugas",icon:"tasks"},{id:"profile",label:"Profil",icon:"person"}
  ];
  const startRegistration=()=>{setRegister(true);setStep(1);setReg({});setRegError("")};
  return <div className="mobile-stage" onClick={(event)=>{
    const button=(event.target as HTMLElement).closest("button");
    if(!button || button.closest(".bottom-nav,.registration-flow,.notif-wrap") || button.classList.contains("round-add")) return;
    const label=button.textContent?.trim()||button.getAttribute("aria-label")||"Buka detail";
    const alreadyHandled=["Keluar","Tambah Mustahik","Sinkronkan","Selesai","Lihat semua","Kembali"];
    if(!alreadyHandled.some(x=>label.includes(x))) onDemoAction(label);
  }}>
    <header className="mobile-preview-bar"><button onClick={onExit}>{user?.role==="field"?<><Icon name="logout" size={16}/> Keluar</>:"← Kembali"}</button><div><Logo compact/><span><b>TUMBUH Field</b><small>Aplikasi Petugas Lapangan</small></span></div><span className="preview-live"><i/> Terhubung</span></header>
    <div className="phone-shell">
      <div className="phone-status"><span>09:41</span><span>● ◒ ▰</span></div>
      <div className="phone-screen">
      {!register ? <>
        {tab==="home"&&<div className="mobile-page home-page">
          <header className="mobile-header"><div><small>{new Date().getHours()<11?"Selamat pagi,":new Date().getHours()<15?"Selamat siang,":new Date().getHours()<18?"Selamat sore,":"Selamat malam,"}</small><h2>{user?.name}</h2></div><div><NotificationBell className="mobile-bell" size={20} onNavigate={(p)=>setTab(p)}/><span className="avatar">{user?.initials}</span></div></header>
          <div className="sync-banner"><span><Icon name={synced?"check":"sync"} size={17}/></span><div><b>{synced?"Data diperbarui":"Tersambung ke server"}</b><small>{synced?"Baru saja":"Data tersimpan langsung saat online"}</small></div><button onClick={()=>{refresh();setSynced(true)}}>{synced?"Selesai":"Sinkronkan"}</button></div>
          <section className="mobile-hero"><span>TUGAS HARI INI</span><div><strong>{activeTasks.length}</strong><p>Tugas aktif<br/><b>{activeTasks.filter(t=>t.priority==="Tinggi").length} prioritas tinggi</b></p><button onClick={()=>setTab("tasks")}><Icon name="chevron"/></button></div></section>
          <section className="quick-section"><div className="mobile-title"><h3>Aksi Cepat</h3></div><div className="quick-grid"><button onClick={startRegistration}><span><Icon name="users"/></span>Tambah Mustahik</button><button onClick={()=>setTab("checkin")}><span><Icon name="clipboard"/></span>Isi Baseline</button><button><span><Icon name="trend"/></span>Catat Intervensi</button><button onClick={()=>setTab("checkin")}><span><Icon name="check"/></span>Mulai Check-in</button></div></section>
          <section><div className="mobile-title"><h3>Kunjungan Mendatang</h3><button onClick={()=>setTab("tasks")}>Lihat semua</button></div>{dueList.length===0&&<p style={{color:"#64748B",fontSize:13,padding:"8px 2px"}}>Semua mustahik dampingan sudah check-in bulan ini.</p>}{dueList.slice(0,3).map(b=><div className="visit-card with-photo" key={b.id} onClick={e=>{e.stopPropagation();onDemoAction(`Check-in ${b.name}`)}}><img src={b.image} alt={`Dokumentasi ${b.program}`}/><div><b>{b.name}</b><p>Check-in {b.program}</p><span><Icon name="clock" size={13}/> Terakhir: {b.checkin}</span></div><button><Icon name="chevron"/></button></div>)}</section>
        </div>}
        {tab==="people"&&<div className="mobile-page"><MobileTop nav={setTab} title="Mustahik" action={<button className="round-add" onClick={startRegistration}><Icon name="plus"/></button>}/><label className="mobile-search"><Icon name="search"/><input placeholder="Cari nama atau ID..."/></label><div className="mobile-chips"><button className="active">Semua</button><button>UMKM</button><button>Rentan</button></div><div className="mobile-list">{beneficiaries.map(b=><div className="mobile-person" key={b.id}><img src={b.image} alt={`Foto ${b.name}`}/><div><b>{b.name}</b><small>{b.id} · {b.program}</small><StatusBadge>{b.status}</StatusBadge></div><Icon name="chevron" size={17}/></div>)}</div></div>}
        {tab==="checkin"&&<div className="mobile-page"><MobileTop nav={setTab} title="Check-in" /><div className="checkin-banner"><Icon name="clipboard"/><div><b>{mine.length} mustahik dampingan</b><span>{mine.length-dueList.length} sudah check-in · {dueList.length} perlu dikerjakan</span></div></div><h3 className="mobile-section-title">Perlu dikerjakan</h3>{dueList.slice(0,8).map((b,i)=><div className="checkin-card" key={b.id}><div><span className="avatar" style={{background:b.color,color:"#0B2D5B"}}>{b.initials}</span><span><b>{b.name}</b><small>{b.program}</small></span></div><p><Icon name="calendar" size={14}/> Check-in terakhir {b.checkin}{i<0?"":""}</p><button className="mobile-primary" onClick={e=>{e.stopPropagation();onDemoAction(`Check-in ${b.name}`)}}>Mulai Check-in</button></div>)}</div>}
        {tab==="tasks"&&<div className="mobile-page"><MobileTop nav={setTab} title="Tugas Saya"/><div className="mobile-chips"><button className="active">Aktif {activeTasks.length}</button><button>Selesai</button></div>{activeTasks.length===0&&<p style={{padding:"24px 4px",color:"#64748B"}}>Belum ada tugas aktif.</p>}{activeTasks.map(t=><div className="mobile-task" key={t.id} onClick={()=>onDemoAction(`Follow-up: ${t.title}`)}><div><StatusBadge type={t.priority.toLowerCase()}>{t.priority==="Tinggi"?"Prioritas Tinggi":t.priority}</StatusBadge><small>{t.dueLabel}</small></div><h3>{t.title}</h3><p>{t.beneficiary_name} · {t.program}</p><div className="progress"><span style={{width:t.status==="PENDING"?"25%":t.status==="IN PROGRESS"?"55%":"85%"}}/></div><footer><span>{t.status==="PENDING"?"Belum dimulai":t.status==="IN PROGRESS"?"Dalam proses":"Menunggu review"}</span><button><Icon name="chevron"/></button></footer></div>)}</div>}
        {tab==="profile"&&<div className="mobile-page profile-mobile"><MobileTop nav={setTab} title="Profil"/><div className="profile-hero"><span className="avatar large-avatar">{user?.initials}</span><h2>{user?.name}</h2><p>Field Officer · LAZ Tumbuh Bersama</p></div><div className="profile-menu"><button><Icon name="users"/><span><b>Program Saya</b><small>2 program aktif</small></span><Icon name="chevron"/></button><button onClick={()=>setSynced(true)}><Icon name="sync"/><span><b>Sinkronisasi Data</b><small>{synced?"Semua data tersinkron":"3 data menunggu"}</small></span><Icon name="chevron"/></button><button><Icon name="bell"/><span><b>Notifikasi</b><small>Aktif</small></span><Icon name="chevron"/></button><button><Icon name="shield"/><span><b>Privasi & Keamanan</b><small>Kelola akses aplikasi</small></span><Icon name="chevron"/></button><button className="mobile-logout" onClick={e=>{e.stopPropagation();logout()}}><Icon name="logout"/><span><b>Keluar</b><small>Kembali ke halaman login</small></span></button></div></div>}
        <nav className="bottom-nav">{mobileNav.map(n=><button className={tab===n.id?"active":""} onClick={()=>setTab(n.id)} key={n.id}><Icon name={n.icon}/><span>{n.label}</span>{n.id==="tasks"&&activeTasks.length>0&&<i>{activeTasks.length}</i>}</button>)}</nav>
      </> : <div className="registration-flow" onChange={e=>{const t=e.target as HTMLInputElement;if(t.name)setReg(f=>({...f,[t.name]:t.type==="checkbox"?t.checked:t.value}))}}>
        <header><button onClick={()=>step===1?setRegister(false):setStep(step-1)}>←</button><div><small>Tambah Mustahik</small><h3>{["Informasi Pribadi","Informasi Program","Persetujuan Data","Review Data"][step-1]}</h3></div><span>{step}/4</span></header>
        <div className="step-progress">{[1,2,3,4].map(i=><i className={i<=step?"active":""} key={i}/>)}</div>
        <div className="registration-content">
          {step===1&&<><FormIntro icon="person" title="Informasi dasar" text="Isi data minimum yang dibutuhkan untuk program."/><label className="mobile-photo-field">Foto profil opsional<input type="file" accept="image/*" onChange={e=>{const file=e.target.files?.[0];if(file){setRegistrationPhoto(URL.createObjectURL(file));if(file.size<=4*1024*1024){const r=new FileReader();r.onload=()=>setRegPhotoData(String(r.result));r.readAsDataURL(file);}}}}/></label>{registrationPhoto&&<div className="mobile-photo-preview"><img src={registrationPhoto} alt="Preview foto mustahik"/><span><Icon name="check" size={15}/> Foto siap disimpan</span></div>}<label>Nama lengkap<input name="name" defaultValue={reg.name} placeholder="Contoh: Aminah Putri"/></label><label>ID Mustahik<input value="Dibuat otomatis" readOnly/></label><label>Nomor telepon<input name="phone" defaultValue={reg.phone} placeholder="08xx xxxx xxxx"/></label><label>Alamat<textarea name="address" defaultValue={reg.address} placeholder="Alamat tempat tinggal saat ini"/></label><div className="two-input"><label>Jumlah anggota<select name="familySize" defaultValue={reg.familySize||"4"}>{[1,2,3,4,5,6,7,8].map(n=><option key={n} value={n}>{n} orang</option>)}</select></label><label>Wilayah<select><option>Yogyakarta</option></select></label></div></>}
          {step===2&&<><FormIntro icon="users" title="Penugasan program" text="Hubungkan mustahik dengan program dan petugas."/><label>Program<select name="program" defaultValue={reg.program}><option>UMKM Berdaya 2026</option><option>Ternak Mandiri 2026</option><option>Warung Tumbuh 2026</option><option>Jahit Sejahtera 2026</option></select></label><label>Tanggal pendaftaran<input type="date" defaultValue={todayIso()}/></label><label>Petugas lapangan<input value={user?.name||""} readOnly/></label><label>Kelompok asnaf<select><option>Pilih sesuai hasil verifikasi</option></select></label></>}
          {step===3&&<><FormIntro icon="shield" title="Persetujuan yang transparan" text="Pastikan calon penerima memahami tujuan pengolahan data."/><div className="consent-card"><Icon name="shield"/><p>Data digunakan untuk pemantauan perkembangan program, tindak lanjut, dan pelaporan agregat. Persetujuan tidak dianggap otomatis.</p></div><label className="check-label"><input type="checkbox" defaultChecked/><span>Informasi persetujuan telah dijelaskan dengan bahasa yang mudah dipahami.</span></label><label className="check-label"><input type="checkbox" name="consent" defaultChecked={reg.consent??true}/><span>Mustahik memberikan persetujuan untuk pemrosesan data.</span></label><label>Tanggal persetujuan<input name="consentDate" type="date" defaultValue={reg.consentDate??todayIso()}/></label><label>Metode persetujuan<select><option>Tertulis</option><option>Digital</option></select></label></>}
          {step===4&&<><FormIntro icon="check" title="Periksa kembali" text="Pastikan informasi benar sebelum menyimpan."/><div className="review-mobile"><div><span>Nama</span><b>{reg.name||"(belum diisi)"}</b></div><div><span>Program</span><b>{reg.program||"UMKM Berdaya 2026"}</b></div><div><span>Petugas</span><b>{user?.name}</b></div><div><span>Consent</span><StatusBadge type={reg.consent===false?"menunggu-validasi":"aktif"}>{reg.consent===false?"Belum":"Aktif"}</StatusBadge></div></div><div className="offline-note"><Icon name="sync"/><p>Data akan disimpan aman dan disinkronkan saat koneksi tersedia.</p></div></>}
        </div>
        {regError&&<p role="alert" style={{color:"#DC2626",fontSize:13,fontWeight:600,margin:"0 20px 8px"}}>{regError}</p>}<footer><button className="mobile-secondary" onClick={()=>setRegister(false)}>Simpan Draft</button><button className="mobile-primary" disabled={regBusy} onClick={()=>step<4?setStep(step+1):saveRegistration()}>{step<4?"Lanjut":regBusy?"Menyimpan...":"Simpan Mustahik"}</button></footer>
      </div>}
      </div>
    </div>
  </div>;
}

function FormIntro({icon,title,text}:{icon:IconName;title:string;text:string}) { return <div className="form-intro"><span><Icon name={icon}/></span><div><h3>{title}</h3><p>{text}</p></div></div> }
function MobileTop({title,action,nav}:{title:string;action?:React.ReactNode;nav:(p:string)=>void}) { return <header className="simple-mobile-header"><h2>{title}</h2>{action||<NotificationBell className="mobile-bell" size={20} onNavigate={nav}/>}</header> }

function BeneficiaryPortal({ onLogout, onDemoAction }: { onLogout: () => void; onDemoAction: (label: string) => void }) {
  const [tab, setTab] = useState("home");
  const { user } = useData();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(()=>{if(!menuOpen)return;const h=(e:MouseEvent)=>{if(menuRef.current&&!menuRef.current.contains(e.target as Node))setMenuOpen(false)};document.addEventListener("mousedown",h);return()=>document.removeEventListener("mousedown",h)},[menuOpen]);
  const myProgram = useBeneficiaries()[0]?.program || "UMKM Berdaya";
  const ini = user?.initials || "SR", fullName = user?.name || "Siti Rahma", benId = user?.beneficiaryId || "MST-24018";
  const go = (t:string)=>{setTab(t);setMenuOpen(false);window.scrollTo(0,0)};
  const [detail, setDetail] = useState<"consent" | "correction" | "help" | "intervention" | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [attachmentPreview, setAttachmentPreview] = useState("");
  const nav: {id:string;label:string;icon:IconName}[] = [
    {id:"home",label:"Beranda",icon:"home"},{id:"progress",label:"Perkembangan",icon:"trend"},{id:"history",label:"Riwayat",icon:"clipboard"},{id:"profile",label:"Profil",icon:"person"},{id:"settings",label:"Pengaturan",icon:"settings"},
  ];
  return <div className="beneficiary-shell" onClick={(event)=>{
    const button=(event.target as HTMLElement).closest("button");
    if(!button || button.closest("nav,.beneficiary-modal,.notif-wrap,.ben-menu-wrap,.settings-grid")) return;
    const label=button.textContent?.trim()||button.getAttribute("aria-label")||"Buka detail";
    const handled=["Lihat perkembangan saya","Hubungi pendamping","Lihat perkembangan","Riwayat bantuan","Persetujuan data","Ajukan koreksi","Pelajari lebih lanjut","Ada data yang kurang tepat","Ajukan perubahan","Pusat Bantuan","Keluar dari akun"];
    if(!handled.some(x=>label.includes(x))) onDemoAction(label);
  }}>
    <aside className="beneficiary-aside">
      <Logo/>
      <div className="beneficiary-identity"><span className="beneficiary-avatar">{ini}</span><div><small>Selamat datang,</small><b>{fullName}</b><em>{benId}</em></div></div>
      <nav>{nav.map(item=><button key={item.id} className={tab===item.id?"active":""} onClick={()=>setTab(item.id)}><Icon name={item.icon}/><span>{item.label}</span><Icon name="chevron" size={15}/></button>)}</nav>
      <div className="beneficiary-safety"><Icon name="shield"/><div><b>Data Anda adalah milik Anda</b><p>Anda dapat melihat, mengoreksi, dan mengatur persetujuan penggunaan data.</p></div></div>
      <button className="beneficiary-logout" onClick={onLogout}>Keluar dari akun</button>
    </aside>
    <main className="beneficiary-main">
      <header className="beneficiary-topbar"><div><span className="online-dot"/> Data terakhir diperbarui {new Date().toLocaleDateString("id-ID",{day:"numeric",month:"long",year:"numeric"})}</div><div><button onClick={()=>setDetail("help")}><Icon name="shield" size={17}/> Pusat Bantuan</button><NotificationBell className="beneficiary-bell" onNavigate={(p)=>setTab(p==="journey"?"history":p)}/><div className="ben-menu-wrap" ref={menuRef}><button className="ben-avatar-btn" aria-label="Menu akun" aria-expanded={menuOpen} onClick={()=>setMenuOpen(!menuOpen)}><span className="beneficiary-avatar small-b">{ini}</span><span className="ben-avatar-name"><b>{fullName}</b><small>{benId}</small></span><Icon name="chevron" size={15}/></button>
        {menuOpen&&<div className="top-profile-menu ben-menu" role="menu"><div className="menu-head"><b>{fullName}</b><small>{benId}</small></div>
          <button role="menuitem" onClick={()=>go("home")}><Icon name="home" size={17}/> Beranda</button>
          <button role="menuitem" onClick={()=>go("profile")}><Icon name="person" size={17}/> Profil & Privasi</button>
          <button role="menuitem" onClick={()=>go("settings")}><Icon name="settings" size={17}/> Pengaturan</button>
          <button role="menuitem" className="danger" onClick={onLogout}><Icon name="logout" size={17}/> Keluar</button></div>}</div></div></header>
      <div className="beneficiary-content">
        {tab==="home"&&<>
          <section className="beneficiary-hero"><div><span className="eyebrow">PERJALANAN ANDA</span><h1>Usaha Anda terus bertumbuh, {fullName.split(" ")[0]}.</h1><p>Terima kasih telah rutin mengikuti pendampingan. Lihat pencapaian dan agenda berikutnya di sini.</p><button onClick={()=>setTab("progress")}>Lihat perkembangan saya <span>→</span></button></div><div className="growth-illustration"><svg viewBox="0 0 240 170"><path d="M22 147h198" stroke="rgba(255,255,255,.25)" strokeWidth="2"/><path d="M55 145V97M106 145V72M158 145V43M204 145V22" stroke="#62E0B2" strokeWidth="17" strokeLinecap="round"/><path d="m187 38 18-18 17 18M205 22v40" stroke="white" strokeWidth="7" fill="none" strokeLinecap="round" strokeLinejoin="round"/><circle cx="44" cy="53" r="22" fill="rgba(255,255,255,.1)"/><path d="M33 55c8-15 22-15 29 0-10-5-19-5-29 0Z" fill="#62E0B2"/></svg></div></section>
          <div className="beneficiary-overview">
            <section className="white-panel progress-summary"><div className="beneficiary-section-title"><div><span>RINGKASAN PERKEMBANGAN</span><h2>Perjalanan Program Anda</h2></div><StatusBadge type="membaik">Berkembang Baik</StatusBadge></div><div className="friendly-journey">{[["Terdaftar","Jan 2026",true],["Mulai Usaha","Mar 2026",true],["Usaha Bertumbuh","Jun 2026",true],["Lebih Mandiri","Tujuan berikutnya",false]].map((x,i)=><div className={x[2]?"done":""} key={x[0] as string}><span>{x[2]?<Icon name="check" size={15}/>:i+1}</span><b>{x[0]}</b><small>{x[1]}</small></div>)}</div><div className="encouragement"><Icon name="trend"/><p><b>Yang berkembang baik</b><span>Pencatatan usaha lebih rutin dan pendapatan menunjukkan kemajuan dibanding awal program.</span></p></div></section>
            <aside className="white-panel next-agenda"><div className="beneficiary-section-title"><div><span>AGENDA BERIKUTNYA</span><h2>Check-in Bulanan</h2></div><span className="date-box"><b>18</b><small>JUN</small></span></div><p>Rina Amalia akan mengunjungi tempat usaha Anda.</p><div><Icon name="clock" size={16}/><span><b>10:00 WIB</b><small>Durasi sekitar 30 menit</small></span></div><button onClick={()=>setDetail("help")}>Hubungi pendamping</button></aside>
          </div>
          <section className="white-panel beneficiary-actions"><div className="beneficiary-section-title"><div><span>AKSES CEPAT</span><h2>Apa yang ingin Anda lakukan?</h2></div></div><div><button onClick={()=>setTab("progress")}><span className="blue"><Icon name="trend"/></span><b>Lihat perkembangan</b><small>Ringkasan perubahan kondisi Anda</small><Icon name="chevron"/></button><button onClick={()=>setTab("history")}><span className="green"><Icon name="clipboard"/></span><b>Riwayat bantuan</b><small>Lihat bantuan dan pendampingan</small><Icon name="chevron"/></button><button onClick={()=>setDetail("consent")}><span className="purple"><Icon name="shield"/></span><b>Persetujuan data</b><small>Kelola izin penggunaan data</small><Icon name="chevron"/></button><button onClick={()=>setDetail("correction")}><span className="orange"><Icon name="settings"/></span><b>Ajukan koreksi</b><small>Laporkan data yang perlu diperbaiki</small><Icon name="chevron"/></button></div></section>
        </>}
        {tab==="progress"&&<section className="beneficiary-detail-page"><header><span className="eyebrow">PERKEMBANGAN SAYA</span><h1>Kemajuan yang dapat Anda pahami</h1><p>Ringkasan ini menggunakan bahasa sederhana dan tidak menampilkan label risiko internal.</p></header><div className="progress-grid"><section className="white-panel income-card"><div className="beneficiary-section-title"><div><span>PERKEMBANGAN USAHA</span><h2>Ringkasan 6 bulan</h2></div><StatusBadge type="membaik">Meningkat</StatusBadge></div><div className="friendly-chart"><div className="chart-grid"/><svg viewBox="0 0 500 170" preserveAspectRatio="none"><defs><linearGradient id="friendlyArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#10B981" stopOpacity=".28"/><stop offset="1" stopColor="#10B981" stopOpacity="0"/></linearGradient></defs><path d="M5 145 C70 140,80 123,110 126 S165 105,205 110 S260 81,310 88 S380 48,495 32 L495 170 L5 170Z" fill="url(#friendlyArea)"/><path d="M5 145 C70 140,80 123,110 126 S165 105,205 110 S260 81,310 88 S380 48,495 32" fill="none" stroke="#10B981" strokeWidth="5" strokeLinecap="round"/></svg><div><span>Jan</span><span>Feb</span><span>Mar</span><span>Apr</span><span>Mei</span><span>Jun</span></div></div><div className="plain-note"><Icon name="trend"/><p><b>Apa artinya?</b><span>Kondisi usaha Anda bergerak lebih baik dibanding saat pertama bergabung.</span></p></div></section><section className="white-panel milestone-card"><div className="beneficiary-section-title"><div><span>PENCAPAIAN</span><h2>Yang sudah dicapai</h2></div></div>{[["Pencatatan usaha rutin","Konsisten selama 3 bulan"],["Pendapatan lebih stabil","Tercatat pada check-in terakhir"],["Mengikuti pelatihan","2 sesi telah diselesaikan"]].map(x=><div className="milestone" key={x[0]}><span><Icon name="check"/></span><p><b>{x[0]}</b><small>{x[1]}</small></p></div>)}</section></div><section className="white-panel understanding-panel"><Icon name="shield"/><div><h2>Bagaimana perkembangan ditentukan?</h2><p>Ringkasan berasal dari baseline dan check-in. Hasil ditinjau oleh petugas serta manajer, bukan diputuskan otomatis oleh AI.</p></div><button onClick={()=>setDetail("help")}>Pelajari lebih lanjut</button></section></section>}
        {tab==="history"&&<section className="beneficiary-detail-page"><header><span className="eyebrow">RIWAYAT PROGRAM</span><h1>Bantuan dan pendampingan</h1><p>Semua dukungan yang tercatat dalam program Anda.</p></header><div className="history-layout"><section className="white-panel beneficiary-timeline">{[["12 Jun 2026","Check-in bulanan","Kondisi usaha dan rumah tangga diperbarui.","check"],["22 Mei 2026","Pendampingan usaha","Belajar pencatatan pemasukan dan pengeluaran.","users"],["20 Mar 2026","Bantuan modal produktif","Dukungan modal untuk pengembangan warung.","trend"],["12 Jan 2026","Mulai mengikuti program","Baseline dan persetujuan data tercatat.","clipboard"]].map(x=><button onClick={()=>setDetail("intervention")} key={x[0]}><span><Icon name={x[3] as IconName}/></span><div><small>{x[0]}</small><b>{x[1]}</b><p>{x[2]}</p></div><Icon name="chevron"/></button>)}</section><aside className="white-panel record-note"><Icon name="shield"/><h2>Catatan Anda tersimpan</h2><p>Riwayat baru tidak menimpa catatan sebelumnya, sehingga perjalanan program tetap dapat ditelusuri.</p><button onClick={()=>setDetail("correction")}>Ada data yang kurang tepat?</button></aside></div></section>}
        {tab==="settings"&&<section className="beneficiary-detail-page"><header><span className="eyebrow">PENGATURAN</span><h1>Pengaturan akun</h1><p>Ganti kata sandi dan kelola sesi masuk Anda.</p></header><SettingsPage beneficiary/></section>}
        {tab==="profile"&&<section className="beneficiary-detail-page"><header><span className="eyebrow">PROFIL & PRIVASI</span><h1>Kelola informasi Anda</h1><p>Kontrol data pribadi dan akses bantuan dalam satu tempat.</p></header><div className="profile-beneficiary-card"><span className="beneficiary-avatar large-b">{ini}</span><div><h2>{fullName}</h2><p>{benId} · Program {myProgram}</p><StatusBadge type="aktif">Akun Terverifikasi</StatusBadge></div><button onClick={()=>setDetail("correction")}>Ajukan perubahan</button></div><div className="profile-option-grid"><button onClick={()=>setDetail("consent")}><Icon name="shield"/><span><b>Persetujuan & Privasi</b><small>Lihat tujuan dan status persetujuan</small></span><Icon name="chevron"/></button><button onClick={()=>setDetail("correction")}><Icon name="settings"/><span><b>Koreksi Data</b><small>Ajukan perbaikan informasi</small></span><Icon name="chevron"/></button><button onClick={()=>setDetail("help")}><Icon name="users"/><span><b>Pendamping Saya</b><small>Rina Amalia · Field Officer</small></span><Icon name="chevron"/></button><button onClick={()=>setDetail("help")}><Icon name="alert"/><span><b>Ajukan Keberatan</b><small>Sampaikan keberatan atas data atau proses</small></span><Icon name="chevron"/></button></div></section>}
      </div>
    </main>
    <nav className="beneficiary-mobile-nav">{nav.map(item=><button key={item.id} className={tab===item.id?"active":""} onClick={()=>setTab(item.id)}><Icon name={item.icon}/><span>{item.label}</span></button>)}</nav>
    {detail&&<div className="beneficiary-modal-backdrop" onMouseDown={()=>{setDetail(null);setSubmitted(false)}}><div className="beneficiary-modal" onMouseDown={e=>e.stopPropagation()}>{!submitted?<><header><span className="detail-icon"><Icon name={detail==="consent"?"shield":detail==="correction"?"settings":detail==="help"?"users":"clipboard"}/></span><div><small>{detail==="consent"?"PRIVASI DATA":detail==="correction"?"KOREKSI DATA":detail==="help"?"PUSAT BANTUAN":"DETAIL RIWAYAT"}</small><h2>{detail==="consent"?"Persetujuan penggunaan data":detail==="correction"?"Ajukan perbaikan data":detail==="help"?"Kami siap membantu":"Bantuan modal produktif"}</h2></div><button onClick={()=>setDetail(null)}><Icon name="close"/></button></header>
      {detail==="consent"&&<div className="modal-body"><div className="consent-status"><Icon name="check"/><p><b>Persetujuan aktif</b><span>Diberikan pada 12 Januari 2026 secara tertulis.</span></p></div><h3>Data digunakan untuk:</h3><ul><li>Memantau perkembangan program Anda.</li><li>Menentukan pendampingan melalui tinjauan manusia.</li><li>Membuat laporan agregat tanpa identitas pribadi.</li></ul><p className="privacy-warning">Mengubah persetujuan tidak otomatis memengaruhi hak menerima bantuan. Petugas akan menjelaskan dampaknya terlebih dahulu.</p></div>}
      {detail==="correction"&&<div className="modal-body form-modal"><label>Data yang ingin diperbaiki<select><option>Informasi profil</option><option>Riwayat bantuan</option><option>Hasil check-in</option></select></label><label>Jelaskan data yang benar<textarea placeholder="Tuliskan informasi yang perlu diperbaiki..."/></label><label>Lampiran pendukung<input type="file" accept="image/*,.pdf" onChange={e=>{const file=e.target.files?.[0];if(file&&file.type.startsWith("image/"))setAttachmentPreview(URL.createObjectURL(file))}}/></label>{attachmentPreview&&<div className="attachment-preview"><img src={attachmentPreview} alt="Preview lampiran"/><span><Icon name="check" size={15}/> Lampiran siap dikirim</span></div>}<label>Nomor yang dapat dihubungi<input defaultValue="0812 3456 7890"/></label></div>}
      {detail==="help"&&<div className="modal-body"><div className="officer-contact"><span className="beneficiary-avatar">RA</span><p><b>Rina Amalia</b><span>Pendamping Program</span></p></div><button className="contact-option" onClick={()=>setSubmitted(true)}><Icon name="person"/><span><b>Hubungi melalui telepon</b><small>Senin–Jumat, 08.00–16.00</small></span><Icon name="chevron"/></button><button className="contact-option" onClick={()=>setSubmitted(true)}><Icon name="clipboard"/><span><b>Kirim permintaan bantuan</b><small>Respons maksimal 2 hari kerja</small></span><Icon name="chevron"/></button></div>}
      {detail==="intervention"&&<div className="modal-body"><div className="detail-rows"><div><span>Tanggal</span><b>20 Maret 2026</b></div><div><span>Jenis bantuan</span><b>Modal usaha produktif</b></div><div><span>Program</span><b>UMKM Berdaya</b></div><div><span>Pendamping</span><b>Rina Amalia</b></div></div><p className="privacy-warning">Detail sensitif hanya dapat dilihat oleh Anda dan petugas berwenang.</p></div>}
      <footer><button className="outline-button" onClick={()=>setDetail(null)}>Tutup</button>{detail==="correction"&&<button className="primary-button" onClick={()=>setSubmitted(true)}>Kirim Pengajuan</button>}</footer></>:<div className="beneficiary-success"><span><Icon name="check" size={32}/></span><h2>Permintaan berhasil dikirim</h2><p>Tim program akan meninjau dan menghubungi Anda. Nomor tiket: <b>TMB-260618-08</b></p><button className="primary-button" onClick={()=>{setDetail(null);setSubmitted(false)}}>Selesai</button></div>}</div></div>}
  </div>;
}

function DemoActionModal({ action, close }: { action: string; close: () => void }) {
  const [step,setStep]=useState(1);
  const [done,setDone]=useState(false);
  const [photoName,setPhotoName]=useState("");
  const [photoPreview,setPhotoPreview]=useState("");
  const { user, beneficiaries, refresh, filters, setFilters, programs } = useData();
  const [format,setFormat]=useState<"pdf"|"excel">("pdf");
  const [photoData,setPhotoData]=useState("");
  const [form,setForm]=useState<Record<string,any>>({});
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [followups]=useApi<any[]>(action.startsWith("Follow-up: ")?"/api/followups":null,[]);
  const fu=followups.find(x=>x.title===action.replace("Follow-up: ",""));
  const today=todayIso();
  const selectFile=(file?: File)=>{
    if(!file)return;
    setPhotoName(file.name);
    setPhotoPreview(file.type.startsWith("image/")?URL.createObjectURL(file):"");
    if(file.type.startsWith("image/")&&file.size<=4*1024*1024){const r=new FileReader();r.onload=()=>setPhotoData(String(r.result));r.readAsDataURL(file);}
  };
  const key=action.toLowerCase();
  const type=key.includes("follow-up")?"followup":key.includes("tambah mustahik")?"beneficiary":key.includes("indikator")?"indicator":key.includes("sinkronisasi")||key.includes("sinkronkan")?"sync":key.includes("program saya")?"program":key.includes("check-in")||key.includes("review")||key.includes("tinjau")?"checkin":key.includes("baseline")?"baseline":key.includes("intervensi")||key.includes("bantuan")?"intervention":key.includes("export")||key.includes("excel")||key.includes("pdf")?"export":key.includes("filter")||key.includes("semua")||key.includes("periode")?"filter":key.includes("tambah")||key.includes("buat")?"create":"detail";
  const reviewPerson: Person=beneficiaries.find(person=>key.includes(person.name.toLowerCase()))||beneficiaries[1]||beneficiaries[0]||{id:"-",name:"-",initials:"-",program:"-",status:"-",trend:"Stagnan",checkin:"-",color:"#DBEAFE",image:umkmImage};
  const meta={
    followup:["Detail Follow-up","Tinjau alasan, instruksi manajer, dan hasil tindakan lapangan.","tasks" as IconName],
    beneficiary:["Tambah Mustahik","Daftarkan penerima manfaat dan catat persetujuan dengan jelas.","users" as IconName],
    indicator:["Tambah Indikator","Buat indikator yang dapat dikonfigurasi dan divalidasi.","settings" as IconName],
    sync:["Sinkronisasi Data","Pastikan semua data lapangan tersimpan di server.","sync" as IconName],
    program:["Program Saya","Lihat cakupan penugasan dan progres program.","chart" as IconName],
    checkin:["Review & Check-in Mustahik","Tinjau perubahan kondisi sebelum mengirim hasil.","clipboard" as IconName],
    baseline:["Baseline Assessment","Catat kondisi awal sebagai titik pembanding.","report" as IconName],
    intervention:["Catat Intervensi","Simpan bantuan dan pendampingan sebagai histori baru.","trend" as IconName],
    export:["Siapkan Dokumen","Pilih format dan cakupan data yang aman.","download" as IconName],
    filter:["Filter Data","Sesuaikan data yang ingin ditampilkan.","search" as IconName],
    create:[action,"Lengkapi informasi untuk membuat catatan baru.","plus" as IconName],
    detail:[action||"Detail Informasi","Pelajari informasi dan tindakan yang tersedia.","eye" as IconName],
  }[type];
  const val=(k:string,d:any)=>form[k]??d;
  const finish=async()=>{
    setBusy(true);setError("");
    try{
      const post=(path:string,body:any)=>api(path,{method:"POST",body});
      if(user?.role==="beneficiary") await post("/api/activity",{action:meta[0],target:action});
      else if(type==="checkin") await post("/api/checkins",{beneficiaryId:reviewPerson.id,businessCondition:val("businessCondition","Usaha aktif dengan kendala"),incomeChange:val("incomeChange","Menurun dibanding bulan lalu"),basicNeeds:val("basicNeeds","Terpenuhi sebagian"),note:val("note","Usaha tetap berjalan, tetapi terdapat kendala pada biaya pakan dan penjualan.")});
      else if(type==="beneficiary") await post("/api/beneficiaries",{name:val("name",""),phone:val("phone",""),familySize:val("familySize",4),address:val("address",""),program:String(val("program","UMKM Berdaya 2026")).replace(/ 2026$/,""),officer:val("officer","Rina Amalia"),consent:val("consent",true),consentDate:val("consentDate",today),photo:photoData||undefined});
      else if(type==="indicator") await post("/api/indicators",{name:val("name",""),category:val("category","Ekonomi rumah tangga"),unit:val("unit",""),frequency:val("frequency","Bulanan"),description:val("description",""),status:val("status","Menunggu Validasi")});
      else if(type==="intervention") await post("/api/interventions",{beneficiaryId:val("beneficiaryId",beneficiaries[0]?.id),date:val("date",today),type:val("type","Modal produktif"),description:val("description","Pendampingan pencatatan pemasukan dan pengeluaran usaha.")});
      else if(type==="baseline") await post("/api/baselines",{business:val("business","Warung kebutuhan harian"),businessAge:val("businessAge","8 bulan"),dependents:val("dependents",3),basicNeeds:val("basicNeeds","Terpenuhi sebagian"),note:val("note","")});
      else if(type==="export"){
        const kind:ExportKind=key.includes("log")||key.includes("audit")?"audit":key.includes("perjalanan")?"journey":key.includes("mustahik")?"beneficiaries":"report";
        const params={program:filters.program,id:kind==="journey"?reviewPerson.id:undefined};
        format==="pdf"?await downloadPdf(kind,params):await downloadExcel(kind,params);
      }
      else if(type==="filter"){ setFilters({...filters,program:val("program",filters.program)}); }
      else if(type==="followup"&&fu){const decision=String(val("decision","Lanjutkan pendampingan"));await api(`/api/followups/${fu.id}`,{method:"PATCH",body:{result:val("result",""),decision,status:decision.startsWith("Tutup")?"COMPLETED":"NEEDS REVIEW"}});}
      else await post("/api/activity",{action:meta[0],target:action});
      refresh();
      setDone(true);
    }catch(e:any){setError(e.message)}finally{setBusy(false)}
  };
  return <div className="demo-action-backdrop" onMouseDown={close}><div className="demo-action-modal" onMouseDown={e=>e.stopPropagation()} onChange={e=>{const t=e.target as HTMLInputElement;if(t.name)setForm(f=>({...f,[t.name]:t.type==="checkbox"?t.checked:t.value}))}}>
    {!done?<>
      <header><span><Icon name={meta[2] as IconName}/></span><div><small>ALUR OPERASIONAL</small><h2>{meta[0]}</h2><p>{meta[1]}</p></div><button onClick={close}><Icon name="close"/></button></header>
      {type==="checkin"&&<div className="demo-flow">
        <div className="demo-stepper">{["Ringkasan","Kondisi Terkini","Review"].map((x,i)=><div className={step>=i+1?"active":""} key={x}><span>{step>i+1?<Icon name="check" size={13}/>:i+1}</span><b>{x}</b></div>)}</div>
        {step===1&&<div className="demo-person-summary"><div className="person-cell large photo"><img src={reviewPerson.image} alt={`Foto ${reviewPerson.name}`}/><p><b>{reviewPerson.name}</b><small>{reviewPerson.id} · {reviewPerson.program}</small></p></div><div className="comparison"><div><small>Check-in terakhir</small><b>{reviewPerson.checkin}</b></div><div><small>Status data</small><StatusBadge type={reviewPerson.trend.toLowerCase()}>{reviewPerson.trend}</StatusBadge></div></div><div className={`demo-note ${reviewPerson.name==="Ahmad Hidayat"?"":"blue"}`}><Icon name={reviewPerson.name==="Ahmad Hidayat"?"alert":"clipboard"}/><p><b>Perhatian petugas · Rina Amalia</b><span>{reviewPerson.name==="Ahmad Hidayat"?"Pendapatan usaha menurun selama dua periode. Verifikasi biaya pakan, kondisi ternak, dan kebutuhan rumah tangga.":"Perkembangan usaha membaik. Tinjau konsistensi pencatatan dan kestabilan pendapatan sebelum menyetujui hasil check-in."}</span></p></div></div>}
        {step===2&&<div className="demo-form"><label>Kondisi usaha saat ini<select name="businessCondition" defaultValue={form.businessCondition}><option>Usaha aktif dengan kendala</option><option>Usaha aktif dan berkembang</option><option>Usaha berhenti sementara</option></select></label><label>Perubahan pendapatan<select name="incomeChange" defaultValue={form.incomeChange}><option>Menurun dibanding bulan lalu</option><option>Relatif sama</option><option>Meningkat</option></select></label><label>Kebutuhan dasar rumah tangga<select name="basicNeeds" defaultValue={form.basicNeeds}><option>Terpenuhi sebagian</option><option>Terpenuhi</option><option>Memerlukan tindak lanjut</option></select></label><label>Catatan observasi<textarea name="note" defaultValue={form.note??"Usaha tetap berjalan, tetapi terdapat kendala pada biaya pakan dan penjualan."}/></label><label className="upload-field"><input type="file" accept="image/*,.pdf" onChange={e=>selectFile(e.target.files?.[0])}/><Icon name={photoName?"check":"plus"}/><span><b>{photoName||"Tambahkan foto atau dokumen"}</b><small>{photoName?"File siap diunggah":"JPG, PNG, atau PDF · maksimal 5 MB"}</small></span></label>{photoPreview&&<div className="demo-photo-preview"><img src={photoPreview} alt="Preview dokumentasi check-in"/><div><span><Icon name="check" size={15}/> Preview foto lapangan</span><button onClick={()=>{setPhotoPreview("");setPhotoName("")}}>Hapus</button></div></div>}</div>}
        {step===3&&<div className="demo-review"><div className="review-banner"><Icon name="shield"/><p><b>Siap dikirim untuk tinjauan manusia</b><span>Sistem tidak akan menetapkan kelayakan atau status akhir secara otomatis.</span></p></div>{[["Kondisi usaha",val("businessCondition","Usaha aktif dengan kendala")],["Pendapatan",val("incomeChange","Menurun dibanding bulan lalu")],["Kebutuhan dasar",val("basicNeeds","Terpenuhi sebagian")],["Petugas",user?.name||"-"]].map(x=><div key={x[0]}><span>{x[0]}</span><b>{x[1]}</b></div>)}</div>}
      </div>}
      {type==="baseline"&&<div className="demo-form"><div className="demo-note blue"><Icon name="shield"/><p><b>Baseline tidak akan tertimpa</b><span>Check-in berikutnya akan disimpan sebagai histori baru.</span></p></div><label>Informasi usaha<select name="business"><option>Warung kebutuhan harian</option><option>Usaha makanan</option><option>Peternakan</option></select></label><div className="two-demo-fields"><label>Lama usaha<input name="businessAge" defaultValue="8 bulan"/></label><label>Jumlah tanggungan<input name="dependents" type="number" defaultValue="3"/></label></div><label>Kondisi kebutuhan dasar<select name="basicNeeds"><option>Terpenuhi sebagian</option><option>Terpenuhi</option></select></label><label>Catatan asesmen awal<textarea name="note" placeholder="Catatan kondisi awal mustahik..."/></label></div>}
      {type==="intervention"&&<div className="demo-form"><label>Mustahik<select name="beneficiaryId">{beneficiaries.map(b=><option key={b.id} value={b.id}>{b.name} · {b.id}</option>)}</select></label><div className="two-demo-fields"><label>Tanggal intervensi<input name="date" type="date" defaultValue={today}/></label><label>Jenis bantuan<select name="type"><option>Modal produktif</option><option>Pelatihan</option><option>Pendampingan</option></select></label></div><label>Deskripsi<textarea name="description" defaultValue="Pendampingan pencatatan pemasukan dan pengeluaran usaha."/></label><label className="upload-field"><input type="file" accept="image/*,.pdf" onChange={e=>selectFile(e.target.files?.[0])}/><Icon name={photoName?"check":"plus"}/><span><b>{photoName||"Unggah dokumentasi"}</b><small>{photoName?"File siap diunggah":"Bukti hanya dapat diakses petugas berwenang"}</small></span></label>{photoPreview&&<div className="demo-photo-preview"><img src={photoPreview} alt="Preview dokumentasi intervensi"/><div><span><Icon name="check" size={15}/> Dokumentasi siap disimpan</span><button onClick={()=>{setPhotoPreview("");setPhotoName("")}}>Hapus</button></div></div>}</div>}
      {type==="beneficiary"&&<div className="demo-flow"><div className="demo-stepper">{["Data Pribadi","Program & Consent","Review"].map((x,i)=><div className={step>=i+1?"active":""} key={x}><span>{step>i+1?<Icon name="check" size={13}/>:i+1}</span><b>{x}</b></div>)}</div>{step===1&&<div className="demo-form"><div className="profile-photo-upload"><label><input type="file" accept="image/*" onChange={e=>selectFile(e.target.files?.[0])}/><span>{photoName?<Icon name="check"/>:<Icon name="plus"/>}</span><b>{photoName?"Ganti foto":"Tambah foto"}</b></label><p>Foto bersifat opsional dan hanya diambil dengan izin.</p></div>{photoPreview&&<div className="profile-image-preview"><img src={photoPreview} alt="Preview foto profil mustahik"/><span><Icon name="check" size={15}/> Foto profil siap digunakan</span></div>}<label>Nama lengkap<input name="name" defaultValue={form.name} placeholder="Masukkan nama lengkap"/></label><div className="two-demo-fields"><label>Nomor telepon<input name="phone" defaultValue={form.phone} placeholder="08xx xxxx xxxx"/></label><label>Jumlah anggota keluarga<input name="familySize" type="number" defaultValue={form.familySize??4}/></label></div><label>Alamat tempat tinggal<textarea name="address" defaultValue={form.address} placeholder="Masukkan alamat saat ini"/></label></div>}{step===2&&<div className="demo-form"><label>Program<select name="program" defaultValue={form.program}><option>UMKM Berdaya 2026</option><option>Ternak Mandiri 2026</option><option>Warung Tumbuh 2026</option><option>Jahit Sejahtera 2026</option></select></label><label>Petugas pendamping<select name="officer" defaultValue={form.officer}><option>Rina Amalia</option><option>Dedi Pratama</option></select></label><div className="consent-confirm"><input type="checkbox" name="consent" defaultChecked={form.consent??true}/><span><b>Persetujuan telah dijelaskan</b><small>Mustahik memahami tujuan pengolahan data dan memberikan persetujuan.</small></span></div><label>Tanggal persetujuan<input name="consentDate" type="date" defaultValue={form.consentDate??today}/></label></div>}{step===3&&<div className="demo-review">{photoPreview&&<div className="review-photo"><img src={photoPreview} alt="Foto profil untuk direview"/></div>}<div className="review-banner"><Icon name="shield"/><p><b>Siap didaftarkan</b><span>ID mustahik akan dibuat otomatis dan aktivitas dicatat dalam audit log.</span></p></div>{[["Nama",form.name||"(belum diisi)"],["Program",val("program","UMKM Berdaya 2026")],["Pendamping",val("officer","Rina Amalia")],["Consent",form.consent===false?"Belum diberikan":"Aktif"]].map(x=><div key={x[0]}><span>{x[0]}</span><b>{x[1]}</b></div>)}</div>}</div>}
      {type==="indicator"&&<div className="demo-form"><div className="demo-note blue"><Icon name="shield"/><p><b>Nilai belum otomatis digunakan</b><span>Formula, bobot, dan ambang harus divalidasi sebelum indikator diaktifkan.</span></p></div><label>Nama indikator<input name="name" placeholder="Contoh: Pendapatan rumah tangga"/></label><label>Kategori<select name="category"><option>Ekonomi rumah tangga</option><option>Ekonomi usaha</option><option>Ketahanan dasar</option></select></label><div className="two-demo-fields"><label>Satuan<input name="unit" placeholder="Rupiah / pilihan / indeks"/></label><label>Frekuensi<select name="frequency"><option>Bulanan</option><option>Triwulanan</option></select></label></div><label>Deskripsi<textarea name="description" placeholder="Jelaskan tujuan dan metode pengukuran..."/></label><label>Status awal<select name="status"><option>Menunggu Validasi</option><option>Draft</option></select></label></div>}
      {type==="sync"&&<div className="sync-demo"><div className="sync-animation"><Icon name="sync" size={32}/><span><i style={{width:"78%"}}/></span><b>78%</b></div><h3>Menyinkronkan 3 catatan</h3>{[["Check-in Ahmad Hidayat","Berhasil"],["Intervensi Siti Rahma","Berhasil"],["Draft baseline Aminah","Mengunggah..."]].map(x=><div className="sync-row" key={x[0]}><span><Icon name={x[1]==="Berhasil"?"check":"sync"} size={15}/>{x[0]}</span><b>{x[1]}</b></div>)}<p><Icon name="shield" size={15}/> Data lokal terenkripsi dan hanya disimpan selama diperlukan.</p></div>}
      {type==="program"&&<div className="program-demo">{[["UMKM Berdaya 2026","128 mustahik","82% check-in selesai"],["Warung Tumbuh","74 mustahik","76% check-in selesai"]].map((x,i)=><button key={x[0]}><span className="program-logo" style={{background:i?"#10B981":"#2E86EB"}}>{i?"WT":"UB"}</span><div><b>{x[0]}</b><small>{x[1]} · {x[2]}</small><span className="progress"><i style={{width:i?"76%":"82%"}}/></span></div><Icon name="chevron"/></button>)}</div>}
      {type==="followup"&&<div className="followup-demo-detail"><section className="followup-case-head"><img src={key.includes("ternak")?ternakImage:umkmImage} alt="Dokumentasi kasus follow-up"/><div><StatusBadge type="tinggi">Prioritas Tinggi</StatusBadge><h3>{action.replace("Follow-up: ","")}</h3><p>{fu?`${fu.beneficiary_name} · ${fu.program}`:"Memuat..."}</p></div></section><div className="followup-reason"><Icon name="alert"/><div><small>ALASAN TINDAK LANJUT</small><b>Penurunan pendapatan usaha pada dua periode check-in</b><p>Biaya pakan meningkat dan margin usaha menurun. Kondisi perlu diverifikasi langsung sebelum keputusan dibuat.</p></div></div><div className="followup-fields"><div><small>Petugas</small><b>{fu?.officer||"-"}</b></div><div><small>Tenggat</small><b>{fu?.dueLabel||"-"}</b></div><div><small>Status</small><StatusBadge type="sedang">Dalam Proses</StatusBadge></div></div><div className="demo-form"><label>Hasil kunjungan<textarea name="result" placeholder="Catat kondisi yang ditemukan di lapangan..."/></label><label>Keputusan tindak lanjut<select name="decision"><option>Lanjutkan pendampingan</option><option>Ajukan dukungan tambahan</option><option>Tutup kasus dengan alasan</option></select></label></div></div>}
      {type==="export"&&<div className="export-options"><button className={format==="pdf"?"selected":""} onClick={()=>setFormat("pdf")}><Icon name="report"/><span><b>PDF Ringkasan</b><small>Siap untuk presentasi stakeholder</small></span>{format==="pdf"&&<Icon name="check"/>}</button><button className={format==="excel"?"selected":""} onClick={()=>setFormat("excel")}><Icon name="chart"/><span><b>Excel (.xlsx)</b><small>Data tabel untuk diolah lebih lanjut</small></span>{format==="excel"&&<Icon name="check"/>}</button><div className="demo-note blue"><Icon name="shield"/><p><b>Aman untuk dibagikan</b><span>Laporan eksternal menggunakan data agregat dan terdeidentifikasi.</span></p></div></div>}
      {type==="filter"&&<div className="demo-form"><label>Program<select name="program" defaultValue={filters.program}><option>Semua Program</option>{programs.map(p=><option key={p}>{p}</option>)}</select></label><label>Status<select><option>Semua Status</option><option>Rentan</option><option>Berkembang</option><option>Mandiri</option></select></label><div className="two-demo-fields"><label>Dari tanggal<input type="date" defaultValue="2026-01-01"/></label><label>Sampai tanggal<input type="date" defaultValue="2026-06-30"/></label></div></div>}
      {(type==="create"||type==="detail")&&<div className="demo-detail-content"><div className="feature-icon"><Icon name={meta[2] as IconName}/></div><h3>{action}</h3><p>Lengkapi tindakan berikut untuk melanjutkan proses. Sistem akan memeriksa hak akses, menyimpan perubahan, dan mencatat aktivitas.</p><div className="detail-checklist"><span><Icon name="check"/> Hak akses diverifikasi</span><span><Icon name="check"/> Perubahan dicatat di audit log</span><span><Icon name="check"/> Data sensitif tetap terlindungi</span></div></div>}
      {error&&<p role="alert" style={{color:"#DC2626",fontSize:13,fontWeight:600,margin:"0 24px 12px"}}>{error}</p>}<footer><button className="outline-button" onClick={close}>Batal</button>{(type==="checkin"||type==="beneficiary")&&step>1&&<button className="outline-button" onClick={()=>setStep(step-1)}>Kembali</button>}<button className="primary-button" disabled={busy} onClick={()=>((type==="checkin"||type==="beneficiary")&&step<3)?setStep(step+1):finish()}>{(type==="checkin"||type==="beneficiary")&&step<3?"Lanjut":type==="export"?(busy?"Menyiapkan...":"Buat & Unduh"):type==="filter"?"Terapkan Filter":type==="sync"?"Selesaikan Sinkronisasi":"Simpan & Lanjutkan"}</button></footer>
    </>:<div className="demo-action-success"><span><Icon name="check" size={34}/></span><small>AKSI BERHASIL</small><h2>{type==="export"?"Dokumen berhasil diunduh":type==="filter"?"Filter berhasil diterapkan":type==="checkin"?"Check-in berhasil dikirim":"Data berhasil disimpan"}</h2><p>Perubahan berhasil disimpan dan telah dicatat dalam audit log.</p><div><b>ID Aktivitas</b><span>TMB-ACT-{String(Date.now()).slice(-6)}</span></div><button className="primary-button" onClick={close}>Kembali ke Aplikasi</button></div>}
  </div></div>;
}

export default function App() {
  const [authenticated,setAuthenticatedRaw]=useState(false);
  const [user,setUser]=useState<SessionUser|null>(null);
  const [checking,setChecking]=useState(!!getToken());
  const [people,setPeople]=useState<Person[]>([]);
  const [version,setVersion]=useState(0);
  const [stats,setStats]=useState<any>(null);
  const [programs,setPrograms]=useState<string[]>([]);
  const [filters,setFilters]=useState<Filters>(loadPrefs());
  const [profileMenu,setProfileMenu]=useState(false);
  const [searchQuery,setSearchQuery]=useState("");
  const [searchResults,setSearchResults]=useState<any>(null);
  const refresh=()=>setVersion(v=>v+1);
  const setAuthenticated=(value:boolean)=>{
    if(!value){ api("/api/auth/logout",{method:"POST"}).catch(()=>{}).finally(()=>setToken(null)); setUser(null); setPeople([]); setStats(null); setMobile(false); setProfileMenu(false); setPage("dashboard"); }
    setAuthenticatedRaw(value);
  };
  const [role,setRole]=useState<"manager" | "admin" | "field" | "beneficiary">("manager");
  const [page,setPage]=useState("dashboard");
  const [mobile,setMobile]=useState(false);
  const [profile,setProfile]=useState<Person | null>(null);
  const [assign,setAssign]=useState<any>(false);
  const [searchOpen,setSearchOpen]=useState(false);
  const [demoAction,setDemoAction]=useState<string | null>(null);
  const meta=useMemo(()=>pageMeta[page]||pageMeta.dashboard,[page]);
  const enter=(u:SessionUser)=>{
    setDemoAction(null);
    setUser(u);
    setRole(u.role);
    setAuthenticatedRaw(true);
    if (u.role === "field") setMobile(true);
    else setPage(u.role === "admin" ? "admin-dashboard" : "dashboard");
  };
  useEffect(()=>{
    if(!getToken()) return;
    api<{user:SessionUser}>("/api/auth/me").then(({user})=>enter(user)).catch(()=>setToken(null)).finally(()=>setChecking(false));
  },[]);
  useEffect(()=>{
    if(!authenticated) return;
    api<any[]>("/api/beneficiaries").then(rows=>setPeople(rows.map(toPerson))).catch(()=>{});
    api<{name:string}[]>("/api/programs").then(rows=>setPrograms(rows.map(r=>r.name))).catch(()=>{});
  },[authenticated,version]);
  useEffect(()=>{
    if(!authenticated||!user||!["manager","admin"].includes(user.role)) return;
    api(`/api/stats?program=${encodeURIComponent(filters.program)}&months=${filters.months}`).then(setStats).catch(()=>{});
  },[authenticated,user,version,filters]);
  useEffect(()=>{
    const q=searchQuery.trim();
    if(q.length<2){setSearchResults(null);return;}
    const t=setTimeout(()=>api(`/api/search?q=${encodeURIComponent(q)}`).then(setSearchResults).catch(()=>{}),250);
    return ()=>clearTimeout(t);
  },[searchQuery]);
  const logout=()=>{setDemoAction(null);setAuthenticated(false)};
  const wrap=(node:React.ReactNode)=><DataContext.Provider value={{user,beneficiaries:people,version,refresh,stats,filters,setFilters,programs,logout,setUser}}>{node}</DataContext.Provider>;

  if (checking) return null;
  if (!authenticated) return <LoginScreen onLogin={enter}/>;

  if (role === "beneficiary") return wrap(<><BeneficiaryPortal onDemoAction={setDemoAction} onLogout={()=>{setDemoAction(null);setAuthenticated(false)}}/>{demoAction&&<DemoActionModal action={demoAction} close={()=>setDemoAction(null)}/>}</>);

  if (mobile) return wrap(<><MobileApp onDemoAction={setDemoAction} onExit={()=>{
    setDemoAction(null);
    if (role === "field") { setAuthenticated(false); setMobile(false); }
    else setMobile(false);
  }}/>{demoAction&&<DemoActionModal action={demoAction} close={()=>setDemoAction(null)}/>}</>);

  const renderPage=()=>{
    if(page==="dashboard") return <Dashboard goTo={setPage}/>;
    if(page==="admin-dashboard") return <AdminDashboard goTo={setPage}/>;
    if(["programs","users","indicators","audit"].includes(page)) return <AdminDataPage type={page as "programs" | "users" | "indicators" | "audit"} onAction={setDemoAction}/>;
    if(page==="beneficiaries") return <Beneficiaries openProfile={setProfile}/>;
    if(page==="monitoring") return <Monitoring onAction={setDemoAction}/>;
    if(page==="graduation") return <Graduation onReview={setDemoAction}/>;
    if(page==="warning") return <Warning assign={(a)=>setAssign(a||true)}/>;
    if(page==="followup") return <Followup onOpen={setDemoAction}/>;
    if(page==="reports") return <Reports/>;
    if(page==="settings") return <SettingsPage/>;
    return <PlaceholderInsight/>;
  };

  return wrap(
    <>
    <div className="app-shell" onClick={(event)=>{
      const button=(event.target as HTMLElement).closest("button");
      if(!button || button.closest(".notif-wrap,.side-nav,.side-bottom,.settings-grid,.command-hero,.story-card,.drawer-overlay,.modal-overlay,.warning-detail-backdrop")) return;
      const label=button.textContent?.trim()||button.getAttribute("aria-label")||"Buka detail";
      const handled=["Semua aktivitas","Lihat semua mustahik","Kelola program","Audit log","Buat Program Baru","Assign Follow-up","Mobile Field App","Pencarian","Export PDF","Excel","Notifikasi","Keluar","Profil","Lihat semua program","Lihat detail","Menyiapkan"];
      if(button.closest(".top-actions,.global-search-wrap,.report-toolbar,.page-controls,.sidebar-user")) return;
      if(!handled.some(x=>label.includes(x))) setDemoAction(label);
    }}>
      <aside className="sidebar">
        <Logo/>
        <div className="workspace"><span className="workspace-mark">LT</span><div><small>INSTITUSI</small><b>LAZ Tumbuh Bersama</b></div><Icon name="chevron" size={15}/></div>
        <nav className="side-nav"><span className="nav-label">{role==="admin"?"INSTITUTION ADMIN":"MONITORING PROGRAM"}</span>{(role==="admin"?adminNavItems:navItems).map(item=><button key={item.id} className={page===item.id?"active":""} onClick={()=>setPage(item.id)}><Icon name={item.icon}/><span>{item.label}</span>{item.id==="warning"&&(stats?.alerts.open??0)>0&&<i>{stats.alerts.open}</i>}</button>)}</nav>
        <div className="side-bottom"><button className={page==="settings"?"active":""} onClick={()=>setPage("settings")}><Icon name="settings"/><span>Pengaturan</span></button><div className="sidebar-help"><span><Icon name="shield"/></span><b>Data Anda terlindungi</b><p>Akses dibatasi berdasarkan peran dan program.</p></div><div className="sidebar-user"><span className="avatar">{user?.initials}</span><div><b>{user?.name}</b><small>{user?.title}</small></div><button className="sidebar-logout" aria-label="Keluar" title="Keluar" onClick={logout}><Icon name="logout" size={18}/></button></div></div>
      </aside>
      <main className="main">
        <header className="topbar">
          <div className="breadcrumb"><button className="breadcrumb-home" onClick={()=>setPage(role==="admin"?"admin-dashboard":"dashboard")} title="Kembali ke Dashboard">TUMBUH</button><Icon name="chevron" size={14}/><b>{meta[0]}</b></div>
          <div className="top-actions">
            <button className="mode-switch" onClick={()=>setMobile(true)}><span className="phone-mini">▯</span> Mobile Field App</button>
            <button className="top-icon" aria-label="Pencarian" onClick={()=>setSearchOpen(!searchOpen)}><Icon name="search"/></button>
            <NotificationBell onNavigate={(p)=>setPage(p)}/>
            <span className="top-divider"/>
            <div className="top-profile-wrap"><button className="top-profile" aria-label="Profil" aria-expanded={profileMenu} onClick={()=>setProfileMenu(!profileMenu)}><span className="avatar">{user?.initials}</span><div><b>{user?.name}</b><small>{user?.title}</small></div><Icon name="chevron" size={15}/></button>
            {profileMenu&&<div className="top-profile-menu" role="menu"><div className="menu-head"><b>{user?.name}</b><small>{user?.email}</small></div><button role="menuitem" onClick={()=>{setProfileMenu(false);setPage(role==="admin"?"admin-dashboard":"dashboard")}}><Icon name="grid" size={17}/> Dashboard</button><button role="menuitem" onClick={()=>{setProfileMenu(false);setPage("settings")}}><Icon name="settings" size={17}/> Pengaturan</button><button role="menuitem" className="danger" onClick={logout}><Icon name="logout" size={17}/> Keluar</button></div>}</div>
          </div>
          {searchOpen&&<div className="global-search-wrap"><label className="global-search"><Icon name="search"/><input autoFocus value={searchQuery} onChange={e=>setSearchQuery(e.target.value)} placeholder="Cari mustahik, program, atau tugas..."/><button onClick={()=>{setSearchOpen(false);setSearchQuery("")}}><Icon name="close" size={16}/></button></label>
            {searchResults&&<div className="search-results">{[...searchResults.beneficiaries.map((b:any)=>({k:"b"+b.id,t:b.name,s:`${b.id} · ${b.program} · ${b.status}`,go:()=>{const p=people.find(x=>x.id===b.id);if(p)setProfile(p);}})),...searchResults.programs.map((p:any)=>({k:"p"+p.name,t:p.name,s:`Program · ${p.status}`,go:()=>{setFilters({...filters,program:p.name});setPage(role==="admin"?"programs":"dashboard")}})),...searchResults.followups.map((f:any)=>({k:"f"+f.id,t:f.title,s:`Follow-up · ${f.beneficiary_name}`,go:()=>setPage("followup")}))].map(r=><button key={r.k} onClick={()=>{r.go();setSearchOpen(false);setSearchQuery("")}}><b>{r.t}</b><small>{r.s}</small></button>)}
              {searchResults.beneficiaries.length+searchResults.programs.length+searchResults.followups.length===0&&<p>Tidak ada hasil untuk "{searchQuery}".</p>}</div>}</div>}
        </header>
        <div className="content">
          <header className="page-header"><div><div className="title-row"><h1>{meta[0]}</h1></div><p>{meta[1]}</p></div>{page!=="settings"&&<div className="page-controls"><select className="filter-select" aria-label="Periode" value={filters.months} onChange={e=>setFilters({...filters,months:Number(e.target.value)})}><option value={3}>3 bulan terakhir</option><option value={6}>6 bulan terakhir</option><option value={12}>12 bulan terakhir</option></select><select className="program-select" aria-label="Program" value={filters.program} onChange={e=>setFilters({...filters,program:e.target.value})}><option>Semua Program</option>{programs.map(p=><option key={p}>{p}</option>)}</select></div>}</header>
          {renderPage()}
        </div>
      </main>
      {profile&&<ProfileDrawer person={profile} close={()=>setProfile(null)} onReview={setDemoAction}/>}
      {assign&&<AssignModal alert={assign===true?null:assign} close={()=>setAssign(false)}/>}
    </div>
    {demoAction&&<DemoActionModal action={demoAction} close={()=>setDemoAction(null)}/>}
    </>
  );
}
