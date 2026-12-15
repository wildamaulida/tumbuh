import { useState } from "react";
import { Icon, type IconName, useApi, useData, useNav, Skeleton, ErrorNote } from "../core";

type Item = { key: string; tone: "danger" | "warning" | "info" | "success"; count: number; title: string; explanation: string; source: string; period: string;
  action: string; link: { page: string; label: string }; ids: string[]; program: string };
const TONE_ICON: Record<Item["tone"], IconName> = { danger: "alert", warning: "clock", info: "award", success: "trend" };

/** Panel TUMBUH Intelligence: daftar temuan ringkas; penjelasan, sumber, dan daftar mustahik muncul saat baris dibuka. */
export default function IntelligencePanel({ limit = 5 }: { limit?: number }) {
  const { filters, beneficiaries } = useData();
  const nav = useNav();
  const [d, , error] = useApi<{ generated: string; items: Item[] } | null>(`/api/intelligence?program=${encodeURIComponent(filters.program)}`, null);
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const names = new Map(beneficiaries.map((b) => [b.id, b.name]));
  const items = d ? (all ? d.items : d.items.slice(0, limit)) : [];

  return <section className="t-card t-section t-intel">
    <div className="t-card-head"><div><h2><Icon name="chart" size={18} /> Intelligence</h2></div>
      {d && d.items.length > limit && <button className="t-btn t-btn-ghost t-btn-sm" onClick={() => setAll(!all)}>{all ? "Ringkas" : `Semua (${d.items.length})`}</button>}</div>
    {error && <ErrorNote text={error} />}
    {!d ? <Skeleton rows={4} height={32} /> : d.items.length === 0 ? <p className="t-muted">Tidak ada temuan saat ini.</p>
      : <div className="t-intel-list">{items.map((it) => { const isOpen = open === it.key; return <div key={it.key} className={"t-intel-row " + it.tone + (isOpen ? " open" : "")}>
        <button className="t-intel-btn" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : it.key)}>
          <span className="ico"><Icon name={TONE_ICON[it.tone]} size={16} /></span>
          <span className="txt"><b>{it.title}</b></span>
          <span className="num">{it.count}</span>
          <span className="chev"><Icon name="chevron" size={16} /></span>
        </button>
        {isOpen && <div className="more">
          <p>{it.explanation}</p>
          <p className="t-muted">{it.source} · {it.period}</p>
          {it.ids.length > 0 && <div className="t-intel-ids">{it.ids.slice(0, 12).map((id) => <button key={id} onClick={() => nav.openBen(id)}>{names.get(id) || id}</button>)}{it.ids.length > 12 && <span className="t-muted">+{it.ids.length - 12}</span>}</div>}
          <button className="t-btn t-btn-sm t-btn-primary" onClick={() => nav.go(it.link.page)}>{it.action.length < 40 ? it.action : it.link.label} <Icon name="chevron" size={14} /></button>
        </div>}
      </div>; })}</div>}
  </section>;
}
