import { api, getToken } from "./api";

export type ExportKind = "report" | "insight" | "beneficiaries" | "audit" | "journey";
type ExportData = {
  title: string;
  subtitle: string;
  sheets: { name: string; headers: string[]; rows: (string | number)[][] }[];
  stats?: any;
  cards?: [string, string][];
  notes?: string[];
};

const query = (params: Record<string, string | undefined>) =>
  Object.entries(params).filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v!)}`).join("&");

const slug = (s: string) => s.replace(/[^\w]+/g, "-").replace(/^-|-$/g, "");

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadExcel(kind: ExportKind, params: Record<string, string | undefined> = {}) {
  const res = await fetch(`/api/export/${kind}?${query({ ...params, format: "xlsx" })}`, {
    headers: { Authorization: `Bearer ${getToken()}` },
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Gagal membuat file Excel.");
  const name = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") || "")?.[1] || `TUMBUH-${kind}.xlsx`;
  saveBlob(await res.blob(), name);
}

export async function downloadPdf(kind: ExportKind, params: Record<string, string | undefined> = {}) {
  const [data, inst] = await Promise.all([
    api<ExportData>(`/api/export/${kind}?${query({ ...params, format: "json" })}`),
    api<{ institution: string; reportFooter: string; address: string }>("/api/settings").catch(() => null),
  ]);
  const [{ jsPDF }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF();
  const navy: [number, number, number] = [11, 45, 91];

  // Kop laporan
  doc.setFillColor(...navy);
  doc.rect(0, 0, 210, 36, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text("TUMBUH", 16, 16);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`Graduation Intelligence · ${inst?.institution || "LAZ Tumbuh Bersama"}`, 16, 25);
  doc.setTextColor(23, 43, 77);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text(data.title, 16, 50);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(data.subtitle, 16, 57);
  let y = 66;

  // Kartu angka utama
  if (data.cards?.length) {
    const w = (178 - (data.cards.length - 1) * 4) / data.cards.length;
    data.cards.forEach((m, i) => {
      const x = 16 + i * (w + 4);
      doc.setFillColor(244, 248, 255);
      doc.roundedRect(x, y, w, 22, 2, 2, "F");
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(doc.splitTextToSize(m[0], w - 6)[0], x + 3, y + 7);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.setTextColor(...navy);
      doc.text(m[1], x + 3, y + 17);
      doc.setFont("helvetica", "normal");
    });
    y += 32;
  }

  for (const sheet of data.sheets) {
    if (y > 250) { doc.addPage(); y = 20; }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(23, 43, 77);
    doc.text(sheet.name, 16, y);
    autoTable(doc, {
      startY: y + 3,
      head: [sheet.headers],
      body: sheet.rows.length ? sheet.rows.map((r) => r.map(String)) : [[{ content: "Belum ada data", colSpan: sheet.headers.length }]],
      margin: { left: 16, right: 16 },
      styles: { fontSize: 8.5, cellPadding: 2.4, textColor: [23, 43, 77] },
      headStyles: { fillColor: navy, textColor: 255, fontStyle: "bold" },
      alternateRowStyles: { fillColor: [246, 249, 253] },
    });
    y = (doc as any).lastAutoTable.finalY + 12;
  }

  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(doc.splitTextToSize(inst?.reportFooter || "Data agregat dan terdeidentifikasi kecuali dinyatakan lain. Keputusan status tetap melalui tinjauan manusia.", 150)[0], 16, 289);
    doc.text(`Halaman ${p} dari ${pages}`, 194, 289, { align: "right" });
  }
  doc.save(`TUMBUH-${slug(data.title)}.pdf`);
}
