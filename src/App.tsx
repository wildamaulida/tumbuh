import { useEffect, useMemo, useRef, useState } from "react";
import { api, getToken, setToken, type SessionUser } from "./api";
import { downloadExcel, downloadPdf, type ExportKind } from "./exporters";
import Dashboard2, { ActivitiesPage } from "./pages/Dashboard";
import { BeneficiaryList, BeneficiaryDetail } from "./pages/Beneficiaries";
import Monitoring2, { FollowupModal, BaselineModal } from "./pages/Monitoring";
import CheckinWizard from "./pages/CheckinWizard";
import FieldApp from "./pages/FieldApp";
import BeneficiaryPortal from "./pages/Portal";
import GraduationPage from "./pages/Graduation";
import WarningsPage from "./pages/Warnings";
import FollowupsPage from "./pages/Followups";
import { NavContext, type Nav, type FollowupPreset, type BenFilters, DEFAULT_BEN_FILTERS, Toaster, Avatar } from "./core";
import { Icon, Logo, type IconName, type Person, toPerson, programImages, todayIso, STATUSES, STATUS_COLORS, type Filters, DataContext, useData, useBeneficiaries, useApi, StatusBadge, LoadingCard, usePaged, Pager, NotificationBell, umkmImage, ternakImage } from "./core";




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
        <div className="health-ring" style={{background:`conic-gradient(#10B981 0 ${s.onTime}%,#e7eef7 ${s.onTime}%)`}}><div><strong>{s.onTime}%</strong><span>Check-in<br/>tepat waktu</span></div></div>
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

function PlaceholderInsight() {
  const { stats: s } = useData();
  if (!s) return <LoadingCard/>;
  const rows=s.programs.filter((p:any)=>p.count>0);
  const best=[...rows].sort((a:any,b:any)=>b.improving-a.improving)[0];
  const stuck=[...rows].sort((a:any,b:any)=>(b.stagnant+b.declining)-(a.stagnant+a.declining))[0];
  return <><section className="card vertical-insight"><div className="section-heading"><div><h2>Perbandingan Perkembangan Program</h2><p>Proporsi tren mustahik per program · data deskriptif</p></div></div><div className="vertical-chart"><div className="vertical-axis"><span>100%</span><span>75%</span><span>50%</span><span>25%</span><span>0%</span></div><div className="vertical-plots">{rows.map((r:any)=><div className="vertical-program" key={r.name} title={`${r.count} mustahik`}><div className="stacked-column"><i className="down" style={{height:`${r.declining}%`}}/><i className="flat" style={{height:`${r.stagnant}%`}}/><i className="good" style={{height:`${r.improving}%`}}/></div><strong>{r.improving}%</strong><b>{r.name}</b><small>{r.count} mustahik</small></div>)}</div></div><div className="chart-key"><span><i className="good"/>Membaik</span><span><i className="flat"/>Stagnan</span><span><i className="down"/>Menurun</span></div></section><div className="insight-bottom"><section className="card insight-callout horizontal"><span className="feature-icon"><Icon name="chart"/></span><div><h3>Insight periode ini</h3><p>{best?`${best.name} memiliki proporsi tren membaik tertinggi (${best.improving}%).`:"Belum ada data."}</p><small>Temuan ini merupakan asosiasi, bukan klaim sebab-akibat.</small></div></section><section className="card insight-callout horizontal"><span className="feature-icon green"><Icon name="trend"/></span><div><h3>Peluang tindak lanjut</h3><p>{stuck?`${stuck.name} memiliki proporsi stagnan/menurun tertinggi (${stuck.stagnant+stuck.declining}%) dan dapat diprioritaskan untuk review.`:"Belum ada data."}</p></div></section></div></>;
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

type NavItem = { id: string; label: string; icon: IconName };
const NAV_GROUPS: Record<"manager" | "admin", { label: string; items: NavItem[] }[]> = {
  manager: [
    { label: "Overview", items: [{ id: "dashboard", label: "Dashboard", icon: "grid" }] },
    { label: "Beneficiary Management", items: [
      { id: "beneficiaries", label: "Data Mustahik", icon: "users" }, { id: "monitoring", label: "Monitoring & Check-in", icon: "clipboard" },
      { id: "graduation", label: "Graduation Status", icon: "award" }, { id: "warning", label: "Early Warning", icon: "alert" }, { id: "followup", label: "Follow-up Management", icon: "tasks" }] },
    { label: "Program Management", items: [{ id: "programs", label: "Program Management", icon: "chart" }] },
    { label: "Analytics & Reporting", items: [{ id: "insight", label: "Program Insight", icon: "trend" }, { id: "reports", label: "Impact Reports", icon: "report" }] },
    { label: "System Management", items: [{ id: "settings", label: "Settings", icon: "settings" }] },
  ],
  admin: [
    { label: "Overview", items: [{ id: "admin-dashboard", label: "Dashboard", icon: "grid" }] },
    { label: "Beneficiary Management", items: [{ id: "beneficiaries", label: "Data Mustahik", icon: "users" }] },
    { label: "Program Management", items: [{ id: "programs", label: "Program Management", icon: "chart" }, { id: "indicators", label: "Indicator Settings", icon: "settings" }] },
    { label: "Analytics & Reporting", items: [{ id: "insight", label: "Program Insight", icon: "trend" }, { id: "reports", label: "Impact Reports", icon: "report" }] },
    { label: "System Management", items: [{ id: "users", label: "User Management", icon: "person" }, { id: "audit", label: "Audit Log", icon: "shield" }, { id: "settings", label: "Settings", icon: "settings" }] },
  ],
};
const PAGE_TITLES: Record<string, string> = { activities: "Semua Aktivitas", monitoring: "Monitoring & Check-in", beneficiaries: "Data Mustahik" };
const pageFromHash = () => decodeURIComponent(location.hash.replace(/^#\/?/, "")) || "";
const BEN_KEY = "tumbuh_ben_filters";
const loadBenFilters = (): BenFilters => { try { return { ...DEFAULT_BEN_FILTERS, ...JSON.parse(sessionStorage.getItem(BEN_KEY) || "{}") }; } catch { return { ...DEFAULT_BEN_FILTERS }; } };

function GlobalSearch({ onBen, onGo }: { onBen: (id: string) => void; onGo: (page: string, program?: string) => void }) {
  const [q, setQ] = useState("");
  const [res, setRes] = useState<any>(null);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "/" && !/input|textarea|select/i.test((e.target as HTMLElement).tagName)) { e.preventDefault(); ref.current?.focus(); } }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, []);
  useEffect(() => { const h = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); }; document.addEventListener("mousedown", h); return () => document.removeEventListener("mousedown", h); }, []);
  useEffect(() => { const t = q.trim(); if (t.length < 2) { setRes(null); return; } const h = setTimeout(() => api("/api/search?q=" + encodeURIComponent(t)).then(setRes).catch(() => {}), 220); return () => clearTimeout(h); }, [q]);
  const pick = (fn: () => void) => { fn(); setOpen(false); setQ(""); };
  const none = res && !res.beneficiaries.length && !res.programs.length && !res.followups.length;
  return <div className="t-search" ref={box}>
    <label><Icon name="search" size={17} /><input ref={ref} value={q} onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onKeyDown={(e) => e.key === "Escape" && (setOpen(false), ref.current?.blur())} placeholder="Cari mustahik, ID, program, atau tugas..." aria-label="Pencarian global" /><kbd>/</kbd></label>
    {open && res && <div className="t-search-pop" role="listbox">
      {none && <p>Tidak ada hasil untuk "{q}".</p>}
      {res.beneficiaries.length > 0 && <><h6>Mustahik</h6>{res.beneficiaries.map((b: any) => <button key={b.id} onClick={() => pick(() => onBen(b.id))}><b>{b.name}</b><small>{b.id} · {b.program} · {b.stage || b.status}{b.officer ? " · " + b.officer : ""}</small></button>)}</>}
      {res.programs.length > 0 && <><h6>Program</h6>{res.programs.map((p: any) => <button key={p.name} onClick={() => pick(() => onGo("beneficiaries", p.name))}><b>{p.name}</b><small>Program · {p.status}</small></button>)}</>}
      {res.followups.length > 0 && <><h6>Tindak lanjut</h6>{res.followups.map((f: any) => <button key={f.id} onClick={() => pick(() => onGo("followup"))}><b>{f.title}</b><small>Follow-up · {f.beneficiary_name}</small></button>)}</>}
    </div>}
  </div>;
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
  const [navOpen,setNavOpen]=useState(false);
  const [benFilters,setBenFiltersRaw]=useState<BenFilters>(loadBenFilters());
  const setBenFilters=(f:BenFilters)=>{setBenFiltersRaw(f);sessionStorage.setItem(BEN_KEY,JSON.stringify(f));};
  const refresh=()=>setVersion(v=>v+1);
  const [role,setRole]=useState<"manager" | "admin" | "field" | "beneficiary">("manager");
  const [page,setPageRaw]=useState("dashboard");
  const [mobile,setMobile]=useState(false);
  const [checkinFor,setCheckinFor]=useState<string|null|false>(false);
  const [followupFor,setFollowupFor]=useState<{id?:string;preset?:FollowupPreset}|false>(false);
  const [baselineFor,setBaselineFor]=useState<string|null|false>(false);
  const [demoAction,setDemoAction]=useState<string | null>(null);
  const home=(r:string)=>r==="admin"?"admin-dashboard":"dashboard";
  const setPage=(p:string)=>{setPageRaw(p);setNavOpen(false);setProfileMenu(false);if(pageFromHash()!==p)history.pushState(null,"","#/"+p);window.scrollTo(0,0);};
  useEffect(()=>{const h=()=>{const p=pageFromHash();if(p)setPageRaw(p);};window.addEventListener("popstate",h);return()=>window.removeEventListener("popstate",h);},[]);
  const setAuthenticated=(value:boolean)=>{
    if(!value){ api("/api/auth/logout",{method:"POST"}).catch(()=>{}).finally(()=>setToken(null)); setUser(null); setPeople([]); setStats(null); setMobile(false); setProfileMenu(false); setPageRaw("dashboard"); history.replaceState(null,"",location.pathname); }
    setAuthenticatedRaw(value);
  };
  const enter=(u:SessionUser)=>{
    setDemoAction(null); setUser(u); setRole(u.role); setAuthenticatedRaw(true);
    if (u.role === "field") setMobile(true);
    else { const p=pageFromHash(); const allowed=u.role==="admin"?["admin-dashboard","programs","indicators","users","audit","beneficiaries","insight","reports","settings"]:["dashboard","beneficiaries","monitoring","graduation","warning","followup","programs","insight","reports","settings","activities"]; setPageRaw(p&&(allowed.includes(p)||p.startsWith("ben/"))?p:home(u.role)); }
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
  const logout=()=>{setDemoAction(null);setAuthenticated(false)};
  const [warnCount,setWarnCount]=useState(0);
  useEffect(()=>{
    if(!authenticated||role!=="manager") return;
    api<any>("/api/warnings").then(w=>setWarnCount(w.summary.newCritical)).catch(()=>{});
  },[authenticated,role,version]);
  const nav:Nav={
    go:setPage,
    openBen:(id)=>setPage("ben/"+id),
    listBen:(f={})=>{setBenFilters({...DEFAULT_BEN_FILTERS,program:filters.program,...f});setPage("beneficiaries");},
    checkin:(id)=>setCheckinFor(id||null),
    followup:(id,preset)=>setFollowupFor({id,preset}),
    baseline:(id)=>setBaselineFor(id||null),
    action:(label)=>setDemoAction(label),
  };
  const wrap=(node:React.ReactNode)=><DataContext.Provider value={{user,beneficiaries:people,version,refresh,stats,filters,setFilters,programs,logout,setUser}}><NavContext.Provider value={nav}>{node}<Toaster/>
    {checkinFor!==false&&<CheckinWizard beneficiaryId={checkinFor||undefined} mobile={mobile} onClose={()=>setCheckinFor(false)}/>}
    {followupFor!==false&&<FollowupModal beneficiaryId={followupFor.id} preset={followupFor.preset} close={()=>setFollowupFor(false)}/>}
    {baselineFor!==false&&<BaselineModal beneficiaryId={baselineFor||undefined} close={()=>setBaselineFor(false)}/>}
  </NavContext.Provider></DataContext.Provider>;
  if (checking) return null;
  if (!authenticated) return <LoginScreen onLogin={enter}/>;
  if (role === "beneficiary") return wrap(<BeneficiaryPortal settings={<SettingsPage beneficiary/>} onLogout={()=>{setDemoAction(null);setAuthenticated(false)}}/>);
  if (mobile) return wrap(<><FieldApp onExit={()=>{ setDemoAction(null); if (role === "field") { setAuthenticated(false); setMobile(false); } else setMobile(false); }} onAction={setDemoAction}/>{demoAction&&<DemoActionModal action={demoAction} close={()=>setDemoAction(null)}/>}</>);

  const groups=NAV_GROUPS[role==="admin"?"admin":"manager"];
  const benId=page.startsWith("ben/")?page.slice(4):null;
  const current=benId?"beneficiaries":page;
  const label=benId?(people.find(p=>p.id===benId)?.name||benId):(groups.flatMap(g=>g.items).find(i=>i.id===page)?.label||PAGE_TITLES[page]||pageMeta[page]?.[0]||"Dashboard");
  const legacy=["insight","reports","settings","admin-dashboard","programs","users","indicators","audit"].includes(page);
  const renderPage=()=>{
    if(benId) return <BeneficiaryDetail id={benId}/>;
    if(page==="dashboard") return <Dashboard2/>;
    if(page==="activities") return <ActivitiesPage/>;
    if(page==="beneficiaries") return <BeneficiaryList filters={benFilters} setFilters={setBenFilters}/>;
    if(page==="monitoring") return <Monitoring2/>;
    if(page==="admin-dashboard") return <AdminDashboard goTo={setPage}/>;
    if(["programs","users","indicators","audit"].includes(page)) return <AdminDataPage type={page as "programs" | "users" | "indicators" | "audit"} onAction={setDemoAction}/>;
    if(page==="graduation") return <GraduationPage/>;
    if(page==="warning") return <WarningsPage/>;
    if(page==="followup") return <FollowupsPage/>;
    if(page==="reports") return <Reports/>;
    if(page==="settings") return <SettingsPage/>;
    return <PlaceholderInsight/>;
  };
  const meta=pageMeta[page]||[label,""];
  return wrap(<>
    <div className={"t-shell"+(navOpen?" nav-open":"")}>
      <aside className="t-side" aria-label="Navigasi utama">
        <Logo/>
        <div className="t-org"><span>LT</span><div><small>INSTITUSI</small><b>LAZ Tumbuh Bersama</b></div></div>
        <nav className="t-nav">{groups.map(g=><div key={g.label}><div className="t-nav-label">{g.label}</div>{g.items.map(item=><button key={item.id} className={current===item.id?"active":""} aria-current={current===item.id?"page":undefined} onClick={()=>setPage(item.id)}><Icon name={item.icon} size={18}/><span>{item.label}</span>{item.id==="warning"&&warnCount>0&&<i title="Peringatan kritis belum ditangani">{warnCount}</i>}</button>)}</div>)}</nav>
        <div className="t-side-foot"><Avatar name={user?.name||"-"} size={34}/><div><b>{user?.name}</b><small>{user?.title}</small></div><button aria-label="Keluar" title="Keluar" onClick={logout}><Icon name="logout" size={17}/></button></div>
      </aside>
      <main className="t-main">
        <header className="t-top">
          <button className="t-icon-btn t-menu-toggle" aria-label="Buka menu" onClick={()=>setNavOpen(!navOpen)}><Icon name="tasks" size={18}/></button>
          <nav className="t-crumbs" aria-label="Breadcrumb"><button onClick={()=>setPage(home(role))}>TUMBUH</button><Icon name="chevron" size={13}/>{benId&&<><button onClick={()=>setPage("beneficiaries")}>Data Mustahik</button><Icon name="chevron" size={13}/></>}<b>{label}</b></nav>
          <GlobalSearch onBen={(id)=>setPage("ben/"+id)} onGo={(p,program)=>{if(program)nav.listBen({program});else setPage(p);}}/>
          <div className="t-top-actions">
            <span className="t-chip-btn" title="Konteks program aktif" style={{cursor:"default"}}><Icon name="chart" size={15}/><span className="lbl">{filters.program}</span></span>
            {role==="manager"&&<button className="t-chip-btn" onClick={()=>setMobile(true)} title="Pratinjau aplikasi petugas lapangan"><Icon name="clipboard" size={15}/><span className="lbl">Field App</span></button>}
            <NotificationBell onNavigate={(p)=>setPage(p)}/>
            <div className="t-profile"><button aria-label="Menu profil" aria-expanded={profileMenu} onClick={()=>setProfileMenu(!profileMenu)}><Avatar name={user?.name||"-"} size={32}/><div><b>{user?.name}</b><small>{user?.title}</small></div><Icon name="chevron" size={14}/></button>
              {profileMenu&&<div className="t-menu" role="menu"><div className="head"><b>{user?.name}</b><small>{user?.email}</small></div><button role="menuitem" onClick={()=>setPage(home(role))}><Icon name="grid" size={16}/> Dashboard</button><button role="menuitem" onClick={()=>setPage("settings")}><Icon name="settings" size={16}/> Pengaturan</button><button role="menuitem" className="danger" onClick={logout}><Icon name="logout" size={16}/> Keluar</button></div>}</div>
          </div>
        </header>
        <div className="t-content">
          {legacy&&<div className="t-page-head"><div><h1>{meta[0]}</h1><p>{meta[1]}</p></div>{!["settings","users","audit","indicators"].includes(page)&&<div className="t-actions"><select className="t-select" aria-label="Program" value={filters.program} onChange={e=>setFilters({...filters,program:e.target.value})}><option>Semua Program</option>{programs.map(p=><option key={p}>{p}</option>)}</select><select className="t-select" aria-label="Periode" value={filters.months} onChange={e=>setFilters({...filters,months:Number(e.target.value)})}><option value={3}>3 bulan terakhir</option><option value={6}>6 bulan terakhir</option><option value={12}>12 bulan terakhir</option></select></div>}</div>}
          {legacy?<div className="app-shell legacy-page" onClick={(event)=>{
            const button=(event.target as HTMLElement).closest("button");
            if(!button || button.closest(".notif-wrap,.settings-grid,.drawer-overlay,.modal-overlay,.warning-detail-backdrop,.report-toolbar")) return;
            const lbl=button.textContent?.trim()||button.getAttribute("aria-label")||"Buka detail";
            const handled=["Semua aktivitas","Lihat semua mustahik","Kelola program","Audit log","Buat Program Baru","Assign Follow-up","Export PDF","Excel","Keluar","Lihat semua program","Lihat detail","Menyiapkan","Detail","Assign","Tandai Ditinjau","Tutup"];
            if(!handled.some(x=>lbl.includes(x))) setDemoAction(lbl);
          }}>{renderPage()}</div>:renderPage()}
        </div>
      </main>
    </div>
    {demoAction&&<DemoActionModal action={demoAction} close={()=>setDemoAction(null)}/>}
  </>);
}
