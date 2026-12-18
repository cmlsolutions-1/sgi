type Row = Record<string, unknown>
const object = (value: unknown): Row => value && typeof value === "object" && !Array.isArray(value) ? value as Row : {}
const readable = (value: unknown) => typeof value === "string" || typeof value === "number" ? String(value).trim() : ""
export const historyEventLabel = (event: string) => ({ CREATED: "Registro creado", UPDATED: "Registro actualizado", ARCHIVED: "Registro archivado", RECTIFIED: "Medición rectificada", PRESENTATION_CREATED: "Presentación registrada", DOCUMENT_UPLOADED: "Evidencia cargada", DOCUMENT_DOWNLOADED: "Evidencia descargada", DOCUMENT_REMOVED: "Evidencia retirada", PDF_EXPORTED: "Documento descargado", ENTRY_CREATED: "Seguimiento registrado", ENTRY_UPDATED: "Seguimiento actualizado", ENTRY_REMOVED: "Seguimiento retirado" } as Record<string, string>)[event] ?? (/^[A-Z_]+$/.test(event) ? "Actividad registrada" : event)

export function indicatorHistory(scope: "protocol" | "sheet" | "measurement" | "review" | "report", event: string, snapshot: unknown, record: Row) {
  const raw = object(snapshot), current = object(raw.after ?? raw.current ?? snapshot)
  const source = Object.keys(current).length ? current : record
  const names = { protocol: "Protocolo de medición", sheet: "Ficha del indicador", measurement: "Medición del indicador", review: "Revisión del Comité de Seguridad Vial", report: "Reporte anual de autogestión" }
  const actions: Record<string, string> = { CREATED: "Creación", UPDATED: "Actualización", ARCHIVED: "Archivo", RECTIFIED: "Rectificación" }
  const title = actions[event] ? `${actions[event]} de ${names[scope].toLowerCase()}` : historyEventLabel(event)
  const rows = Array.isArray(source.rows) ? source.rows.map(object) : []
  const company = rows.find(r => r.category === "ORGANIZATION" && r.label === "companyName")?.value
  const parts = [names[scope], readable(source.name) || readable(record.name) || readable(company)]
  const year = readable(source.year ?? record.year), version = readable(source.reportVersion)
  if (year) parts.push(`Vigencia ${year}`)
  if (scope === "report" && version) parts.push(`Versión ${version}`)
  if (source.quarter != null) parts.push(`Trimestre ${readable(source.quarter)}`)
  if (scope === "report" && Array.isArray(source.steps)) parts.push(`${source.steps.length} ${source.steps.length === 1 ? "paso registrado" : "pasos registrados"}`)
  const state = ({ DRAFT: "Borrador", CLOSED: "Cerrado", ACTIVE: "Activo", ARCHIVED: "Archivado" } as Record<string, string>)[readable(source.status)]
  if (state) parts.push(state)
  return { event: title, details: [...new Set(parts.filter(Boolean))].join(" · ") }
}
