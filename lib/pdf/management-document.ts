import jsPDF from "jspdf"
import autoTable from "jspdf-autotable"

const navy: [number, number, number] = [18, 51, 94]
const muted: [number, number, number] = [85, 98, 111]
const clean = (value: unknown) => String(value ?? "").replace(/[\u00a0\u202f]/g, " ").replace(/[–—]/g, "-").replace(/→/g, "a").replace(/[^\x20-\xff\n]/g, "")

/** Body size matches the corporate template crop, preserving readable point sizes. */
export function managementDocument(title: string, subtitle: string) {
  const doc = new jsPDF({ unit: "pt", format: [512, 644], compress: true })
  const margin = 22, width = 468, bottom = 622
  let y = 22, tableCount = 0, figureCount = 0
  function newPage() { doc.addPage(); y = 22 }
  function ensure(height: number) { if (y + height > bottom) newPage() }
  function paragraph(value: string, style: "body" | "title" | "heading" | "label" | "note" = "body") {
    if (!value.trim()) return
    const size = { body: 12, title: 21, heading: 15, label: 12, note: 10 }[style]
    const leading = style === "body" ? 21 : size + 6
    doc.setFont("times", ["title", "heading", "label"].includes(style) ? "bold" : style === "note" ? "italic" : "normal"); doc.setFontSize(size)
    const lines = doc.splitTextToSize(clean(value), width) as string[]
    if (style !== "body") ensure(Math.min(90, lines.length * leading + 25))
    for (const line of lines) {
      ensure(leading); doc.setTextColor(...(style === "title" || style === "heading" ? navy : style === "note" ? muted : [32, 41, 52] as [number, number, number]))
      doc.text(line, margin, y + size); y += leading
    }
    y += style === "heading" ? 10 : 7
  }
  function heading(value: string) { ensure(165); paragraph(value, "heading") }
  function caption(kind: "Tabla" | "Figura", title: string) {
    paragraph(`${kind} ${kind === "Tabla" ? ++tableCount : ++figureCount}`, "label")
    paragraph(title, "note")
  }
  function table(title: string, headers: string[], rows: string[][], weights?: number[]) {
    if (!rows.length) return
    ensure(110); caption("Tabla", title)
    const total = weights?.reduce((a, b) => a + b, 0)
    autoTable(doc, {
      startY: y, head: [headers.map(clean)], body: rows.map(row => row.map(clean)), theme: "plain",
      margin: { left: margin, right: margin, top: margin, bottom: margin }, tableWidth: width,
      styles: { font: "times", fontSize: 11, cellPadding: { top: 8, bottom: 8, left: 6, right: 6 }, overflow: "linebreak", textColor: [32, 41, 52], valign: "top" },
      headStyles: { fontStyle: "bold", textColor: navy, lineColor: navy, lineWidth: { top: .8, bottom: .6 } },
      columnStyles: weights && total ? Object.fromEntries(weights.map((weight, i) => [i, { cellWidth: width * weight / total }])) : {},
      rowPageBreak: "avoid", showHead: "everyPage",
      didDrawPage: data => { y = data.cursor?.y ?? y },
    })
    const last = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable
    y = (last?.finalY ?? y) + 16
    doc.setDrawColor(...navy); doc.setLineWidth(.6); doc.line(margin, y - 15, margin + width, y - 15)
  }
  function bars(title: string, entries: { label: string; value: number }[]) {
    if (!entries.length) return
    ensure(80 + entries.length * 35); caption("Figura", title)
    const maximum = Math.max(1, ...entries.map(e => e.value))
    for (const entry of entries) {
      ensure(40); doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(...muted)
      const labels = doc.splitTextToSize(clean(entry.label), 175) as string[]
      const height = Math.max(30, labels.length * 13 + 8); ensure(height)
      doc.text(labels, margin, y + 11)
      doc.setFillColor(229, 236, 245); doc.rect(margin + 184, y, 230, 13, "F")
      if (entry.value) { doc.setFillColor(37, 99, 185); doc.rect(margin + 184, y, 230 * entry.value / maximum, 13, "F") }
      doc.text(String(entry.value), margin + 426, y + 11); y += height
    }
    paragraph("Nota. Cantidad de registros por estado; no representa un porcentaje de cumplimiento.", "note")
  }
  function signatures() {
    ensure(150); heading("Revisión y aprobación")
    for (const label of ["Nombre y cargo", "Firma", "Fecha"]) {
      doc.setFont("times", "normal"); doc.setFontSize(11); doc.setTextColor(...muted); doc.text(`${label}:`, margin, y + 12)
      doc.setDrawColor(160, 174, 190); doc.line(margin + 100, y + 15, margin + width, y + 15); y += 30
    }
  }
  paragraph(title, "title"); paragraph(subtitle, "note")
  doc.setProperties({ title, author: "SafeCloud" })
  return { doc, newPage, paragraph, heading, table, bars, signatures, blob: () => doc.output("blob") }
}
