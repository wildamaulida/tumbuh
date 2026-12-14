import { useEffect, useMemo, useRef, useState } from "react";
import { getToken } from "../api";
import { Icon, useData, Badge, Avatar, rp, toast, ErrorNote } from "../core";

// ---------- Draft & antrean kirim (offline) ----------
const DRAFTS = "tumbuh_checkin_drafts";
const OUTBOX = "tumbuh_outbox";
type Form = Record<string, any>;
const readJson = (k: string) => { try { return JSON.parse(localStorage.getItem(k) || "{}"); } catch { return {}; } };
export const getDrafts = (): Record<string, { form: Form; step: number; savedAt: string; name?: string }> => readJson(DRAFTS);
const saveDraft = (id: string, form: Form, step: number, name?: string) => { const d = getDrafts(); d[id] = { form, step, savedAt: new Date().toISOString(), name }; localStorage.setItem(DRAFTS, JSON.stringify(d)); };
export const dropDraft = (id: string) => { const d = getDrafts(); delete d[id]; localStorage.setItem(DRAFTS, JSON.stringify(d)); };
export const getOutbox = (): Record<string, { body: Form; name: string; queuedAt: string }> => readJson(OUTBOX);
const setOutbox = (o: Record<string, any>) => localStorage.setItem(OUTBOX, JSON.stringify(o));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

type SendResult = { ok: true; data: any } | { ok: false; status: number; error: string; duplicate?: boolean; offline?: boolean };
async function send(body: Form): Promise<SendResult> {
  try {
    const res = await fetch("/api/checkins", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (res.ok) return { ok: true, data };
    return { ok: false, status: res.status, error: data.error || `Gagal (${res.status})`, duplicate: !!data.duplicate };
  } catch { return { ok: false, status: 0, error: "Tidak ada koneksi internet.", offline: true }; }
}

/** Kirim ulang check-in yang tertunda. client_id membuat pengiriman ulang tidak menggandakan data. */
export async function syncOutbox(): Promise<{ sent: number; left: number }> {
  const box = getOutbox(); let sent = 0;
  for (const [id, item] of Object.entries(box)) {
    let r = await send(item.body);
    if (!r.ok && r.duplicate) r = await send({ ...item.body, confirmDuplicate: true }); // catatan berbeda di hari yang sama
    if (r.ok || (!r.ok && !r.offline && r.status !== 0 && r.status < 500)) { delete box[id]; if (r.ok) sent++; }
    if (!r.ok && r.offline) break;
  }
  setOutbox(box);
  return { sent, left: Object.keys(box).length };
}

// ---------- Komponen form ----------
const STEPS = ["Mustahik", "Usaha", "Rumah Tangga", "Intervensi", "Bukti", "Review"];
const CONDITIONS = ["Usaha aktif dan berkembang", "Usaha aktif dengan kendala", "Usaha berhenti sementara", "Usaha tutup"];
const NEEDS = ["Terpenuhi", "Terpenuhi sebagian", "Belum terpenuhi"];
const CAPITAL = ["Digunakan sesuai rencana", "Digunakan sebagian", "Belum digunakan", "Tidak menerima modal"];
const PARTICIPATION = ["Mengikuti", "Tidak mengikuti", "Tidak ada jadwal"];
export const toNum = (v: any) => (v === "" || v === undefined || v === null ? null : Number(String(v).replace(/\D/g, "")));
const fmtInput = (v: any) => { const n = toNum(v); return n === null ? "" : n.toLocaleString("id-ID"); };

export function Money({ label, name, form, set, hint, required = false, error }: { label: string; name: string; form: Form; set: (k: string, v: any) => void; hint?: string; required?: boolean; error?: string }) {
  return <label className="t-field"><span>{label}{required && <span className="req"> *</span>}</span>
    <span className="t-money"><input className={"t-input" + (error ? " invalid" : "")} inputMode="numeric" value={fmtInput(form[name])} onChange={(e) => set(name, toNum(e.target.value))} placeholder="0" /></span>
    {error ? <small className="err">{error}</small> : hint && <small>{hint}</small>}</label>;
}
export function Choice({ options, value, onChange }: { options: string[]; value: string; onChange: (v: string) => void }) {
  return <div className="t-choice" role="radiogroup">{options.map((o) => <button type="button" role="radio" aria-checked={value === o} key={o} className={value === o ? "on" : ""} onClick={() => onChange(o)}>{o}</button>)}</div>;
}

async function compress(file: File): Promise<string> {
  const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
  const scale = Math.min(1, 1280 / Math.max(img.width, img.height));
  const c = document.createElement("canvas"); c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.72);
}

export default function CheckinWizard({ beneficiaryId, onClose, mobile = false }: { beneficiaryId?: string; onClose: () => void; mobile?: boolean }) {
  const { user, beneficiaries, refresh } = useData();
  const choices = useMemo(() => beneficiaries.filter((b) => b.stage !== "Graduated"), [beneficiaries]);
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<Form>(() => ({ beneficiaryId: beneficiaryId || "", visitDate: new Date().toISOString().slice(0, 10), clientId: uid() }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [prev, setPrev] = useState<any>(null);
  const [state, setState] = useState<"edit" | "sending" | "done" | "queued">("edit");
  const [result, setResult] = useState<any>(null);
  const [err, setErr] = useState("");
  const [dup, setDup] = useState(false);
  const [uploading, setUploading] = useState(0);
  const restored = useRef(false);
  const person = beneficiaries.find((b) => b.id === form.beneficiaryId);
  const set = (k: string, v: any) => { setForm((f) => ({ ...f, [k]: v })); setErrors((e) => ({ ...e, [k]: "" })); };

  // Pulihkan draft & ambil check-in sebelumnya sebagai pembanding
  useEffect(() => {
    if (!form.beneficiaryId) { setPrev(null); return; }
    const d = getDrafts()[form.beneficiaryId];
    if (d && !restored.current) { restored.current = true; setForm({ ...d.form, clientId: d.form.clientId || uid() }); setStep(Math.min(d.step, 4)); toast(`Draft ${d.name || ""} dipulihkan.`, "info"); }
    let alive = true;
    fetch(`/api/beneficiaries/${form.beneficiaryId}`, { headers: { Authorization: `Bearer ${getToken()}` } }).then((r) => r.ok ? r.json() : null).then((d) => alive && setPrev(d ? { last: d.checkins?.[0] || null, baseline: d.baseline } : null)).catch(() => {});
    return () => { alive = false; };
  }, [form.beneficiaryId]);

  const stopped = /berhenti|tutup/i.test(form.businessCondition || "");
  const net = form.revenue != null && form.expenses != null ? form.revenue - form.expenses : null;
  const last = prev?.last;
  const hint = (k: string) => (last?.[k] != null ? `Check-in terakhir: ${rp(last[k])}` : prev?.baseline?.[k] != null ? `Baseline: ${rp(prev.baseline[k])}` : undefined);

  const validate = (s: number) => {
    const e: Record<string, string> = {};
    if (s === 0) { if (!form.beneficiaryId) e.beneficiaryId = "Pilih mustahik."; if (!form.visitDate || form.visitDate > new Date().toISOString().slice(0, 10)) e.visitDate = "Tanggal tidak boleh di masa depan."; if (!form.programOk) e.programOk = "Konfirmasi program mustahik."; }
    if (s === 1) { if (!form.businessCondition) e.businessCondition = "Pilih kondisi usaha."; if (!stopped && form.revenue == null) e.revenue = "Omzet wajib diisi untuk usaha yang masih berjalan."; if (!stopped && form.expenses == null) e.expenses = "Biaya usaha wajib diisi."; if (stopped && !form.obstacles) e.obstacles = "Jelaskan alasan usaha berhenti."; }
    if (s === 2) { if (!form.basicNeeds) e.basicNeeds = "Pilih tingkat pemenuhan kebutuhan dasar."; if (form.householdIncome == null) e.householdIncome = "Pendapatan rumah tangga wajib diisi."; }
    if (s === 3) { if (form.needHelp === "Ya" && !form.assistanceNeeded) e.assistanceNeeded = "Tuliskan bantuan yang dibutuhkan."; }
    if (s === 4) { if (!form.note || form.note.trim().length < 15) e.note = "Tulis observasi minimal 15 karakter."; }
    setErrors(e); return Object.keys(e).length === 0;
  };
  const warnings = useMemo(() => {
    const w: string[] = [];
    if (form.revenue != null && form.expenses != null && form.expenses > form.revenue) w.push("Biaya usaha lebih besar dari omzet (usaha merugi). Pastikan angka benar.");
    if (form.householdIncome != null && form.householdExpenses != null && form.householdExpenses > form.householdIncome * 1.5) w.push("Pengeluaran rumah tangga jauh di atas pendapatan.");
    if (last?.revenue && form.revenue != null && Math.abs(form.revenue - last.revenue) / last.revenue > 0.5) w.push(`Omzet berubah lebih dari 50% dibanding check-in terakhir (${rp(last.revenue)}).`);
    if (form.revenue != null && form.revenue > 0 && form.revenue < 10000) w.push("Omzet sangat kecil — mungkin salah ketik satuan (gunakan rupiah penuh).");
    return w;
  }, [form, last]);
  const fields = ["revenue", "expenses", "customers", "assets", "householdIncome", "savings", "businessCondition", "basicNeeds", "note"];
  const complete = Math.round((fields.filter((k) => form[k] !== undefined && form[k] !== null && form[k] !== "").length / fields.length) * 100);

  const next = () => { if (validate(step)) { const s = Math.min(5, step + 1); setStep(s); if (form.beneficiaryId) saveDraft(form.beneficiaryId, form, s, person?.name); } };
  const draft = () => { if (!form.beneficiaryId) return toast("Pilih mustahik dulu sebelum menyimpan draft.", "error"); saveDraft(form.beneficiaryId, form, step, person?.name); toast("Draft disimpan di perangkat ini."); onClose(); };
  const body = (confirmDuplicate = false) => ({
    beneficiaryId: form.beneficiaryId, visitDate: form.visitDate, clientId: form.clientId, confirmDuplicate,
    revenue: form.revenue, expenses: form.expenses, netIncome: net, customers: form.customers, assets: form.assets,
    householdIncome: form.householdIncome, householdExpenses: form.householdExpenses, savings: form.savings, debt: form.debt,
    businessCondition: form.businessCondition, basicNeeds: form.basicNeeds, capitalUse: form.capitalUse, training: form.training, mentoring: form.mentoring,
    obstacles: form.obstacles, assistanceNeeded: form.needHelp === "Ya" ? form.assistanceNeeded : null, note: form.note, evidence: form.evidence,
  });
  const submit = async (confirmDuplicate = false) => {
    for (let s = 0; s < 5; s++) if (!validate(s)) { setStep(s); return; }
    setState("sending"); setErr(""); setDup(false);
    const r = await send(body(confirmDuplicate));
    if (r.ok) { dropDraft(form.beneficiaryId); setResult(r.data); setState("done"); refresh(); return; }
    if (r.offline || r.status >= 500) {
      const box = getOutbox(); box[form.clientId] = { body: body(confirmDuplicate), name: person?.name || form.beneficiaryId, queuedAt: new Date().toISOString() }; setOutbox(box);
      dropDraft(form.beneficiaryId); setState("queued"); return;
    }
    setState("edit");
    if (r.duplicate) setDup(true); else setErr(r.error);
  };
  const retry = async () => { setState("sending"); const r = await syncOutbox(); if (r.left === 0) { setResult({ completeness: complete }); setState("done"); refresh(); } else { setState("queued"); toast("Masih belum terhubung. Data tetap aman di perangkat.", "error"); } };

  const shell = (inner: React.ReactNode, footer?: React.ReactNode) => <div className={mobile ? "f-wizard" : "t-modal-back"} onMouseDown={mobile ? undefined : onClose}>
    <div className={mobile ? "f-wizard-inner" : "t-modal wide"} onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Check-in monitoring">
      <header><div><h2>Check-in Monitoring</h2><p>{person ? `${person.name} · ${person.id}` : "Langkah terpandu · data tidak menimpa riwayat sebelumnya"}</p></div><button className="t-icon-btn" onClick={onClose} aria-label="Tutup"><Icon name="close" size={18} /></button></header>
      <div className="t-modal-body">{inner}</div>{footer && <footer>{footer}</footer>}
    </div></div>;

  if (state === "done") return shell(<div className="t-success"><span><Icon name="check" size={30} /></span><h3>Check-in berhasil dikirim</h3>
    <p>{person?.name} · {new Date(form.visitDate).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}</p>
    <p>Dikirim {new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })} · kelengkapan data {result?.completeness ?? complete}%{result?.alreadySaved ? " · sudah tersimpan sebelumnya (tidak digandakan)" : ""}</p></div>,
    <button className="t-btn t-btn-primary" onClick={onClose}>Selesai</button>);
  if (state === "queued") return shell(<div className="t-success"><span style={{ background: "#FEF5E6", color: "#D97706" }}><Icon name="sync" size={30} /></span><h3>Tersimpan di perangkat</h3>
    <p>Koneksi ke server gagal. Check-in {person?.name} disimpan aman dan akan dikirim saat koneksi kembali — tanpa membuat data ganda.</p></div>,
    <><button className="t-btn" onClick={onClose}>Tutup</button><button className="t-btn t-btn-primary" onClick={retry}><Icon name="sync" size={16} /> Coba kirim lagi</button></>);

  return shell(<>
    <div className="t-steps" aria-label={`Langkah ${step + 1} dari 6`}>{STEPS.map((s, i) => <div key={s} className={i < step ? "done" : i === step ? "on" : ""}><i /><span>{i + 1}. {s}</span></div>)}</div>

    {step === 0 && <>
      <label className="t-field"><span>Mustahik <span className="req">*</span></span>
        <select className={"t-select" + (errors.beneficiaryId ? " invalid" : "")} value={form.beneficiaryId} onChange={(e) => { restored.current = false; set("beneficiaryId", e.target.value); set("programOk", false); }} disabled={!!beneficiaryId}>
          <option value="">Pilih mustahik dampingan...</option>{choices.map((b) => <option key={b.id} value={b.id}>{b.name} · {b.id}{getDrafts()[b.id] ? " (ada draft)" : ""}</option>)}</select>
        {errors.beneficiaryId && <small className="err">{errors.beneficiaryId}</small>}</label>
      {person && <div className="t-list-row" style={{ border: "1px solid var(--c-border)", borderRadius: 10, padding: 12 }}><Avatar name={person.name} photo={person.photo} color={person.color} /><div><b>{person.name}</b><p>{person.program} · {person.businessType || "-"} · tahap {person.stage}</p><p>Check-in terakhir: {person.checkin}</p></div><Badge tone={person.monitoring === "Terlambat" ? "red" : "green"} dot={false}>{person.monitoring}</Badge></div>}
      <div className="t-grid-2">
        <label className="t-field"><span>Tanggal kunjungan <span className="req">*</span></span><input type="date" className={"t-input" + (errors.visitDate ? " invalid" : "")} max={new Date().toISOString().slice(0, 10)} value={form.visitDate} onChange={(e) => set("visitDate", e.target.value)} />{errors.visitDate && <small className="err">{errors.visitDate}</small>}</label>
        <label className="t-field">Petugas lapangan<input className="t-input" value={user?.name || ""} readOnly /><small>Otomatis dari akun yang masuk</small></label>
      </div>
      {person && <label style={{ display: "flex", gap: 8, fontSize: 14, alignItems: "center" }}><input type="checkbox" checked={!!form.programOk} onChange={(e) => set("programOk", e.target.checked)} /><span>Program <b>{person.program}</b> sudah sesuai dengan kondisi di lapangan</span></label>}
      {errors.programOk && <small className="err" style={{ color: "#DC2626", fontSize: 12 }}>{errors.programOk}</small>}
    </>}

    {step === 1 && <>
      <div className="t-field"><span>Kondisi usaha saat ini <span className="req">*</span></span><Choice options={CONDITIONS} value={form.businessCondition} onChange={(v) => set("businessCondition", v)} />{errors.businessCondition && <small className="err">{errors.businessCondition}</small>}</div>
      {stopped ? <label className="t-field"><span>Alasan usaha berhenti <span className="req">*</span></span><textarea className={"t-textarea" + (errors.obstacles ? " invalid" : "")} value={form.obstacles || ""} onChange={(e) => set("obstacles", e.target.value)} />{errors.obstacles && <small className="err">{errors.obstacles}</small>}</label> : <>
        <div className="t-grid-2">
          <Money label="Omzet usaha bulan ini" name="revenue" form={form} set={set} hint={hint("revenue")} required error={errors.revenue} />
          <Money label="Biaya usaha bulan ini" name="expenses" form={form} set={set} required error={errors.expenses} />
        </div>
        <div className="t-info"><Icon name="chart" size={16} /><span>Perkiraan pendapatan bersih: <b>{net === null ? "—" : rp(net)}</b>{last?.net_income != null && net !== null && <> · check-in terakhir {rp(last.net_income)}</>}</span></div>
        <div className="t-grid-2">
          <label className="t-field">Jumlah pelanggan / bulan<input className="t-input" inputMode="numeric" value={form.customers ?? ""} onChange={(e) => set("customers", toNum(e.target.value))} placeholder="0" />{last?.customers != null && <small>Terakhir: {last.customers}</small>}</label>
          <Money label="Nilai aset usaha" name="assets" form={form} set={set} hint={hint("assets")} />
        </div>
      </>}
    </>}

    {step === 2 && <>
      <div className="t-grid-2">
        <Money label="Pendapatan rumah tangga / bulan" name="householdIncome" form={form} set={set} hint={hint("household_income")} required error={errors.householdIncome} />
        <Money label="Pengeluaran rumah tangga / bulan" name="householdExpenses" form={form} set={set} />
        <Money label="Tabungan saat ini" name="savings" form={form} set={set} hint={hint("savings")} />
        <Money label="Kewajiban utang" name="debt" form={form} set={set} hint={hint("debt")} />
      </div>
      <div className="t-field"><span>Pemenuhan kebutuhan dasar <span className="req">*</span></span><Choice options={NEEDS} value={form.basicNeeds} onChange={(v) => set("basicNeeds", v)} />{errors.basicNeeds && <small className="err">{errors.basicNeeds}</small>}</div>
    </>}

    {step === 3 && <>
      <div className="t-field">Pemanfaatan modal<Choice options={CAPITAL} value={form.capitalUse} onChange={(v) => set("capitalUse", v)} /></div>
      <div className="t-grid-2">
        <div className="t-field">Pelatihan<Choice options={PARTICIPATION} value={form.training} onChange={(v) => set("training", v)} /></div>
        <div className="t-field">Pendampingan<Choice options={PARTICIPATION} value={form.mentoring} onChange={(v) => set("mentoring", v)} /></div>
      </div>
      {!stopped && <label className="t-field">Hambatan saat ini<textarea className="t-textarea" value={form.obstacles || ""} onChange={(e) => set("obstacles", e.target.value)} placeholder="Contoh: harga bahan baku naik, pembeli berkurang..." /></label>}
      <div className="t-field">Butuh bantuan tambahan?<Choice options={["Tidak", "Ya"]} value={form.needHelp || "Tidak"} onChange={(v) => set("needHelp", v)} /></div>
      {form.needHelp === "Ya" && <label className="t-field"><span>Bantuan yang dibutuhkan <span className="req">*</span></span><textarea className={"t-textarea" + (errors.assistanceNeeded ? " invalid" : "")} value={form.assistanceNeeded || ""} onChange={(e) => set("assistanceNeeded", e.target.value)} />{errors.assistanceNeeded && <small className="err">{errors.assistanceNeeded}</small>}</label>}
    </>}

    {step === 4 && <>
      <label className="t-photo-drop">{form.evidence ? <img src={form.evidence} alt="Foto dokumentasi" /> : <Icon name="plus" size={22} />}
        <span><b style={{ display: "block", color: "var(--c-text)" }}>{form.evidence ? "Ganti foto dokumentasi" : "Tambah foto dokumentasi"}</b>{uploading ? `Memproses foto... ${uploading}%` : "Opsional · foto usaha atau kegiatan kunjungan (dikompres otomatis)"}</span>
        <input type="file" accept="image/*" capture="environment" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; setUploading(30); try { const data = await compress(f); setUploading(100); set("evidence", data); } catch { toast("Foto tidak dapat dibaca.", "error"); } finally { setTimeout(() => setUploading(0), 300); } }} /></label>
      {uploading > 0 && <div className="t-progress"><span style={{ width: `${uploading}%` }} /></div>}
      {form.evidence && <button type="button" className="t-btn t-btn-sm" style={{ width: "fit-content" }} onClick={() => set("evidence", null)}>Hapus foto</button>}
      <label className="t-field"><span>Observasi petugas <span className="req">*</span></span><textarea className={"t-textarea" + (errors.note ? " invalid" : "")} value={form.note || ""} onChange={(e) => set("note", e.target.value)} placeholder="Apa yang Anda lihat di lapangan? Kondisi usaha, keluarga, dan hal penting lainnya." />{errors.note ? <small className="err">{errors.note}</small> : <small>{(form.note || "").length} karakter</small>}</label>
    </>}

    {step === 5 && <>
      <div className="t-complete">Kelengkapan data<div className="t-progress"><span style={{ width: `${complete}%` }} /></div><b>{complete}%</b></div>
      {warnings.length > 0 && <div className="t-info warn"><Icon name="alert" size={16} /><span><b>Periksa kembali:</b><br />{warnings.map((w) => <span key={w}>• {w}<br /></span>)}</span></div>}
      <div className="t-review">
        <h4>Kunjungan</h4><div><span>Mustahik</span><b>{person?.name} · {form.beneficiaryId}</b></div><div><span>Tanggal</span><b>{form.visitDate}</b></div><div><span>Petugas</span><b>{user?.name}</b></div>
        <h4>Usaha</h4><div><span>Kondisi</span><b>{form.businessCondition}</b></div>
        {!stopped && <><div><span>Omzet</span><b>{rp(form.revenue)}</b></div><div><span>Biaya</span><b>{rp(form.expenses)}</b></div><div><span>Pendapatan bersih</span><b>{rp(net)}</b></div><div><span>Pelanggan</span><b>{form.customers ?? "—"}</b></div><div><span>Aset</span><b>{rp(form.assets)}</b></div></>}
        <h4>Rumah tangga</h4><div><span>Pendapatan</span><b>{rp(form.householdIncome)}</b></div><div><span>Pengeluaran</span><b>{rp(form.householdExpenses)}</b></div><div><span>Tabungan</span><b>{rp(form.savings)}</b></div><div><span>Utang</span><b>{rp(form.debt)}</b></div><div><span>Kebutuhan dasar</span><b>{form.basicNeeds}</b></div>
        <h4>Intervensi & bukti</h4><div><span>Modal</span><b>{form.capitalUse || "—"}</b></div><div><span>Pelatihan / pendampingan</span><b>{form.training || "—"} / {form.mentoring || "—"}</b></div><div><span>Foto</span><b>{form.evidence ? "1 foto" : "Tidak ada"}</b></div>
      </div>
      {dup && <div className="t-info warn"><Icon name="alert" size={16} /><span>Sudah ada check-in untuk mustahik ini pada tanggal {form.visitDate}. Kirim tetap sebagai catatan tambahan? <button className="t-btn t-btn-sm" style={{ marginLeft: 8 }} onClick={() => submit(true)}>Ya, kirim sebagai catatan baru</button></span></div>}
      {err && <ErrorNote text={err} />}
    </>}
  </>, <>
    <button className="t-btn" onClick={draft}>Simpan Draft</button>
    <span style={{ flex: 1 }} />
    {step > 0 && <button className="t-btn" onClick={() => setStep(step - 1)}>Kembali</button>}
    {step < 5 ? <button className="t-btn t-btn-primary" onClick={next}>Lanjut</button> : <button className="t-btn t-btn-primary" disabled={state === "sending"} onClick={() => submit(false)}>{state === "sending" ? "Mengirim..." : "Kirim Check-in"}</button>}
  </>);
}
