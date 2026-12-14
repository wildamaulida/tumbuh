import { useState } from "react";
import { Icon, type IconName, useApi, useData, useNav, Skeleton, ErrorNote } from "../core";

type Item = { key: string; tone: "danger" | "warning" | "info" | "success"; count: number; title: string; explanation: string; source: string; period: string;
  action: string; link: { page: string; label: string }; ids: string[]; program: string };
const TONE: Record<Item["tone"], [IconName, string]> = { danger: ["alert", "Prioritas"], warning: ["clock", "Perlu perhatian"], info: ["award", "Peluang"], success: ["trend", "Perkembangan baik"] };

/** Panel TUMBUH Intelligence: temuan berbasis aturan dengan sumber, periode, jumlah, penjelasan, saran, dan tautan ke data. */
export default function IntelligencePanel({ limit = 6 }: { limit?: number }) {
  const { filters, beneficiaries } = useData();
  const nav = useNav();
  const [d, , error] = useApi<{ generated: string; items: Item[] } | null>(`/api/intelligence?program=${encodeURIComponent(filters.program)}`, null);
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const names = new Map(beneficiaries.map((b) => [b.id, b.name]));
  const items = d ? (all ? d.items : d.items.slice(0, limit)) : [];

  return <section className="t-card t-section t-intel">
    <div className="t-card-head"><div><h2><Icon name="chart" size={18} /> TUMBUH Intelligence</h2><p>Temuan otomatis dari data monitoring · berbasis aturan transparan, bukan prediksi AI · {filters.program}</p></div>
      {d && d.items.length > limit && <button className="t-btn t-btn-sm" onClick={() => setAll(!all)}>{all ? "Ringkas" : `Semua ${d.items.length} temuan`}</button>}</div>
    {error && <ErrorNote text={error} />}
    {!d ? <Skeleton rows={4} height={40} /> : d.items.length === 0 ? <p className="t-meta">Tidak ada temuan yang perlu ditindaklanjuti saat ini.</p>
      : <div className="t-intel-grid">{items.map((it) => <article key={it.key} className={"t-intel-card " + it.tone}>
        <header><span className="ico"><Icon name={TONE[it.tone][0]} size={16} /></span><small>{TONE[it.tone][1]}</small><b className="num">{it.count}</b></header>
        <h3>{it.title}</h3>
        <p>{it.explanation}</p>
        <div className="t-intel-action"><Icon name="arrow" size={14} /><span>{it.action}</span></div>
        <dl><div><dt>Sumber</dt><dd>{it.source}</dd></div><div><dt>Periode</dt><dd>{it.period}</dd></div></dl>
        <footer>
          <button className="t-btn t-btn-sm t-btn-primary" onClick={() => nav.go(it.link.page)}>{it.link.label}</button>
          {it.ids.length > 0 && <button className="t-btn t-btn-sm" aria-expanded={open === it.key} onClick={() => setOpen(open === it.key ? null : it.key)}>{open === it.key ? "Tutup" : `Lihat ${it.ids.length} mustahik`}</button>}
        </footer>
        {open === it.key && <div className="t-intel-ids">{it.ids.map((id) => <button key={id} onClick={() => nav.openBen(id)}>{names.get(id) || id}<small>{id}</small></button>)}</div>}
      </article>)}</div>}
  </section>;
}
