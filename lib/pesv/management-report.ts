import { managementDocument } from "@/lib/pdf/management-document"
import { configs, dateToday, ids, itemStatus, text, visibleFields, type Catalogs, type Field, type RecordItem } from "./planning"
import { historyEventLabel } from "./history"

export function reportDate(value: string) {
  if (!value) return ""
  const date = new Date(value.length === 10 ? `${value}T12:00:00Z` : value)
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("es-CO", { day: "2-digit", month: "long", year: "numeric", timeZone: "America/Bogota" })
}
function fieldValue(field: Field, item: RecordItem, catalogs: Catalogs) {
  if (field.reference) return ids(item.values[field.key]).map(id => catalogs[field.reference!].find(p => p.value === id)?.label ?? item.links[field.key]?.find(p => p.value === id)?.label).filter(Boolean).join("; ")
  const value = text(item.values[field.key])
  return field.type === "date" ? reportDate(value) : field.type === "money" && value !== "" ? new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(Number(value)) : value
}

export function buildPesvManagementReport(input: { module: "improvement" | "communications"; records: RecordItem[]; catalogs: Catalogs; companyName: string; year: string; individual?: boolean }) {
  if (!input.records.length) throw new Error("No hay registros para exportar")
  const config = configs[input.module], kind = config.kinds.find(k => k.id === input.records[0].kind)!
  const title = input.individual ? input.module === "improvement" ? "Acción correctiva, preventiva o de mejora PESV" : kind.singular === "comunicación recibida" ? "Participación y respuesta PESV" : kind.singular === "comunicación PESV" ? "Comunicación de seguridad vial" : "Mecanismo de comunicación PESV" : config.title
  const pdf = managementDocument(title, [input.companyName, input.year ? `Vigencia ${input.year}` : "", `Emisión: ${reportDate(dateToday())}`].filter(Boolean).join(" · "))
  if (!input.individual) {
    pdf.heading("Resumen de gestión")
    pdf.paragraph(`Se presentan ${input.records.length} registros de ${kind.title.toLowerCase()}, correspondientes a la selección consultada.`)
    const groups = [...new Set(input.records.map(itemStatus))].map(label => ({ label, value: input.records.filter(r => itemStatus(r) === label).length }))
    if (input.records.length > 1) pdf.bars("Distribución de registros por estado", groups)
    pdf.table("Relación de registros", ["Registro", "Responsable", "Estado"], input.records.map(item => [
      [text(item.values.consecutive), text(item.values.name)].filter(Boolean).join("\n"),
      fieldValue({ key: "responsibleId", label: "Responsable", reference: "people", section: "" }, item, input.catalogs), itemStatus(item),
    ]), [2.6, 1.6, 1.4])
  }
  for (const [index, item] of input.records.entries()) {
    if (!input.individual || index) pdf.newPage()
    pdf.heading(text(item.values.name))
    pdf.paragraph([text(item.values.consecutive), `Estado: ${itemStatus(item)}`].filter(Boolean).join(" · "), "note")
    const fields = visibleFields(config.kinds.find(k => k.id === item.kind)!, item.values).filter(f => f.key !== "name" && f.key !== "consecutive" && text(item.values[f.key]) !== "")
    for (const section of [...new Set(fields.map(f => f.section))]) {
      const selected = fields.filter(f => f.section === section)
      const facts = selected.filter(f => f.type !== "textarea").map(f => [f.label, fieldValue(f, item, input.catalogs)]).filter(([, value]) => !!value)
      const narrative = selected.filter(f => f.type === "textarea" && fieldValue(f, item, input.catalogs))
      if (!facts.length && !narrative.length) continue
      pdf.heading(section)
      if (facts.length) pdf.table(`Datos de ${section.toLowerCase()}`, ["Aspecto", "Información registrada"], facts, [1.6, 3])
      for (const field of narrative) { pdf.paragraph(field.label, "label"); pdf.paragraph(fieldValue(field, item, input.catalogs)) }
    }
    if (item.entries.length) {
      pdf.heading("Seguimiento y revisión")
      pdf.table("Registros de seguimiento", ["Fecha", "Actividad y resultado", "Observaciones"], item.entries.map(e => [reportDate(e.date), e.kind === "FOLLOW_UP" ? `Seguimiento${e.progress != null ? ` · ${e.progress}%` : ""}` : e.kind === "ANNUAL_REVIEW" ? `Revisión anual\n${e.conclusion ?? ""}` : `Divulgación\n${e.medium ?? ""} · ${e.audience ?? ""}`, e.observations]), [1.3, 1.8, 2.7])
    }
    if (item.evidence.length) {
      pdf.heading("Soportes documentales")
      pdf.table("Evidencias asociadas", ["Documento", "Fecha de carga", "Asociación"], item.evidence.map(e => [e.name, reportDate(e.uploadedAt), e.targetId === "RESPONSE" ? "Respuesta" : e.targetId ? "Seguimiento o revisión" : "Registro principal"]), [2.4, 1.6, 1.8])
    }
    if (item.history.length) {
      pdf.heading("Trazabilidad")
      pdf.table("Historial del registro", ["Fecha", "Actividad"], item.history.map(event => [reportDate(event.at), historyEventLabel(event.action)]), [1.4, 3.2])
    }
  }
  pdf.signatures()
  return pdf.blob()
}
