import jsPDF from "jspdf"
import autoTable from "jspdf-autotable"
import { documentBodyGeometry, PDF_BODY_LAYOUT_ID, PDF_DOCUMENT_STANDARD as standard } from "./document-standard"

const navy: [number, number, number] = [18, 51, 94]
const muted: [number, number, number] = [85, 98, 111]
const clean = (value: unknown) => String(value ?? "").replace(/[\u00a0\u202f]/g, " ").replace(/[–—]/g, "-").replace(/→/g, "a").replace(/[^\x20-\xff\n]/g, "")
type ImageDocument = jsPDF & { getImageProperties: (data: string) => { width: number; height: number } }

/** Body size matches the corporate template crop, preserving readable point sizes. */
export function managementDocument(title: string, subtitle: string, options: { landscape?: boolean } = {}) {
  const geometry = documentBodyGeometry(options.landscape)
  const doc = new jsPDF({ unit: "pt", format: [geometry.sourceWidth, geometry.sourceHeight], orientation: options.landscape ? "landscape" : "portrait", compress: true })
  const margin = standard.sourceInsetPt, width = geometry.width, bottom = geometry.sourceHeight - margin
  let y: number = margin, tableCount = 0, figureCount = 0
  function newPage() { doc.addPage(); y = margin }
  function ensure(height: number) { if (y + height > bottom) newPage() }
  function paragraph(value: string, style: "body" | "title" | "heading" | "label" | "note" = "body") {
    if (!clean(value).trim()) return
    const size = { body: standard.bodySizePt, title: 18, heading: 14, label: 12, note: standard.captionSizePt }[style]
    const leading = style === "body" ? standard.bodyLeadingPt : size + 6
    doc.setFont("times", ["title", "heading", "label"].includes(style) ? "bold" : style === "note" ? "italic" : "normal"); doc.setFontSize(size)
    const indent = style === "body" ? standard.firstLineIndentPt : 0
    const lines = doc.splitTextToSize(clean(value), width - indent) as string[]
    if (style !== "body") ensure(Math.min(90, lines.length * leading + 25))
    for (const [index, line] of lines.entries()) {
      ensure(leading); doc.setTextColor(...(style === "title" || style === "heading" ? navy : style === "note" ? muted : [32, 41, 52] as [number, number, number]))
      doc.text(line, margin + (index === 0 ? indent : 0), y + size); y += leading
    }
    y += style === "heading" ? 8 : style === "body" ? 0 : 6
  }
  function heading(value: string) { ensure(90); paragraph(value, "heading") }
  function caption(kind: "Tabla" | "Figura", title: string) {
    paragraph(`${kind} ${kind === "Tabla" ? ++tableCount : ++figureCount}`, "label")
    paragraph(title, "note")
  }
  function table(title: string, headers: string[], rows: string[][], weights?: number[]) {
    if (!rows.length) return
    ensure(170); caption("Tabla", title)
    const total = weights?.reduce((a, b) => a + b, 0)
    autoTable(doc, {
      startY: y, head: [headers.map(clean)], body: rows.map(row => row.map(clean)), theme: "plain",
      margin: { left: margin, right: margin, top: margin, bottom: margin }, tableWidth: width,
      styles: { font: standard.bodyFont, fontSize: standard.tableSizePt, cellPadding: { top: 7, bottom: 7, left: 6, right: 6 }, overflow: "linebreak", textColor: [32, 41, 52], valign: "top" },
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
      ensure(65); paragraph(entry.label, "note"); ensure(30)
      doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(...muted)
      const value = String(entry.value), valueWidth = doc.getTextWidth(value), barWidth = Math.max(40, width - valueWidth - 16)
      doc.setFillColor(229, 236, 245); doc.rect(margin, y, barWidth, 13, "F")
      if (entry.value) { doc.setFillColor(37, 99, 185); doc.rect(margin, y, barWidth * entry.value / maximum, 13, "F") }
      doc.text(value, margin + width - valueWidth, y + 11); y += 30
    }
    paragraph("Nota. Cantidad de registros por estado; no representa un porcentaje de cumplimiento.", "note")
  }
  function signatures(fields?: { label: string; detail?: string; date?: string }[]) {
    if (fields?.length) {
      ensure(180)
      heading("Firmas")
      for (const field of fields) {
        ensure(125)
        paragraph(field.label, "label")
        if (field.detail) paragraph(field.detail, "note")
        ensure(70)
        y += 38
        doc.setDrawColor(...muted); doc.line(margin, y, margin + Math.min(300, width), y)
        y += 12; paragraph(`Fecha: ${field.date || "________________"}`, "note")
      }
      return
    }
    ensure(150); heading("Revisión y aprobación")
    for (const label of ["Nombre y cargo", "Firma", "Fecha"]) {
      doc.setFont("times", "normal"); doc.setFontSize(11); doc.setTextColor(...muted); doc.text(`${label}:`, margin, y + 12)
      doc.setDrawColor(160, 174, 190); doc.line(margin + 100, y + 15, margin + width, y + 15); y += 30
    }
  }
  function image(dataUrl: string, format: "PNG" | "JPEG", title: string) {
    const properties = (doc as ImageDocument).getImageProperties(dataUrl)
    ensure(160); caption("Figura", title)
    ensure(96)
    const scale = Math.min(width / properties.width, Math.max(20, bottom - y - 16) / properties.height)
    const imageWidth = properties.width * scale, imageHeight = properties.height * scale
    doc.addImage(dataUrl, format, margin + (width - imageWidth) / 2, y, imageWidth, imageHeight)
    y += imageHeight + 16
  }
  function signatureImage(dataUrl: string, format: "PNG" | "JPEG", name: string, role: string) {
    ensure(135)
    const properties = (doc as ImageDocument).getImageProperties(dataUrl)
    const scale = Math.min(240 / properties.width, 70 / properties.height)
    doc.addImage(dataUrl, format, margin, y, properties.width * scale, properties.height * scale)
    y += 80; paragraph(name, "label"); paragraph(role, "note")
  }
  paragraph(title, "title"); paragraph(subtitle, "note")
  doc.setProperties({ title, author: "SafeCloud", keywords: PDF_BODY_LAYOUT_ID })
  return { doc, newPage, paragraph, heading, table, bars, signatures, image, signatureImage, blob: () => doc.output("blob") }
}
