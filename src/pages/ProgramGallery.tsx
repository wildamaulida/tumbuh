import { useApi, useNav, Skeleton, programPhoto } from "../core";

type Card = { id: number; name: string; status: string; total: number; graduated: number; positivePct: number | null; index: number | null; period: string };

/** Galeri foto program untuk dashboard: kartu besar untuk program terbesar, sisanya kartu kecil. */
export default function ProgramGallery() {
  const nav = useNav();
  const [programs] = useApi<Card[] | null>("/api/programs/manage", null);
  if (!programs) return <section className="t-gallery"><div className="t-gal-card big"><Skeleton rows={3} /></div></section>;
  const list = [...programs].sort((a, b) => b.total - a.total).slice(0, 5);
  if (!list.length) return null;
  return <section className="t-gallery" aria-label="Program">
    {list.map((p, i) => {
      const src = programPhoto(p.name, i === 0 ? 1200 : 700);
      return <button key={p.id} className={"t-gal-card" + (i === 0 ? " big" : "")} onClick={() => nav.go("program/" + p.id)}
        style={src ? { backgroundImage: `linear-gradient(180deg, rgba(6, 18, 44, 0) 30%, rgba(6, 18, 44, .88) 100%), url(${src})` } : undefined}>
        <span className={"t-gal-status" + (p.status === "Aktif" ? " on" : "")}>{p.status}</span>
        <div className="t-gal-body">
          <b>{p.name}</b>
          <div className="t-gal-stats">
            <span><strong>{p.total}</strong> mustahik</span>
            {p.positivePct != null && <span><strong>{p.positivePct}%</strong> pendapatan naik</span>}
            {i === 0 && p.index != null && <span><strong>{p.index}</strong> indeks</span>}
          </div>
        </div>
      </button>;
    })}
  </section>;
}
