import { definitions, type Definition } from "./catalog"
export type Period = { start: string; end: string }
export type Status = "CALCULATED" | "NO_RECORDS" | "INSUFFICIENT" | "NOT_APPLICABLE" | "PENDING_CONFIGURATION" | "ERROR" | "FORBIDDEN"
export type Source = { state: "READY" | "ERROR" | "FORBIDDEN"; records: Record<string, unknown>[]; message?: string }
export type Sources = Record<string, Source>
export type Indicator = { code: string; companyId: string; period: Period; value: number | null; numerator: number | null; denominator: number | null; origin: "API" | "DERIVED" | "DEMO" | "NONE"; status: Status; missing: string[]; updatedAt: string; supplements: { label: string; value: number; unit: string; origin: "DERIVED" | "DEMO" }[] }
export type Point = Indicator & { label: string }
export const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date())
export function periodRange(year: number, mode: string, index: number, start = "", end = ""): Period {
  if (mode === "CUSTOM") return { start, end }
  if (!Number.isInteger(year) || year < 2000 || year > 2100 || !Number.isInteger(index) || index < 1 || index > (mode === "MONTHLY" ? 12 : mode === "QUARTER" ? 4 : mode === "SEMESTER" ? 2 : mode === "BIMONTHLY" ? 6 : 1)) return { start: "", end: "" }
  const length = mode === "MONTHLY" ? 1 : mode === "QUARTER" ? 3 : mode === "SEMESTER" ? 6 : mode === "BIMONTHLY" ? 2 : 12
  const month = mode === "ANNUAL" ? 1 : (index - 1) * length + 1
  return { start: `${year}-${String(month).padStart(2, "0")}-01`, end: new Date(Date.UTC(year, month + length - 1, 0)).toISOString().slice(0, 10) }
}
export function validPeriod(p: Period) { return [p.start, p.end].every(date => /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date) && p.start <= p.end }
const within = (value: unknown, p: Period) => typeof value === "string" && value.slice(0, 10) >= p.start && value.slice(0, 10) <= p.end
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value)
export function evaluate(def: Definition, sources: Sources, period: Period, companyId: string, at = today()): Indicator {
  const result: Indicator = { code: def.code, companyId, period, value: null, numerator: null, denominator: null, origin: "NONE", status: "INSUFFICIENT", missing: [], updatedAt: new Date().toISOString(), supplements: [] }
  if (!validPeriod(period)) return { ...result, status: "ERROR", missing: ["Selecciona un período válido."] }
  if (period.start > at) return { ...result, status: "NOT_APPLICABLE", missing: ["El período aún no ha comenzado."] }
  if (def.frequency === "MONTHLY" && period.start.slice(0, 7) !== period.end.slice(0, 7)) return { ...result, status: "NOT_APPLICABLE", missing: ["Este indicador se consulta por mes. Selecciona año y mes en el detalle."] }
  if (def.frequency === "ANNUAL" && (!period.start.endsWith("01-01") || !period.end.endsWith("12-31") || period.start.slice(0, 4) !== period.end.slice(0, 4))) return { ...result, status: "NOT_APPLICABLE", missing: ["Este indicador requiere una vigencia anual. Selecciona el año en el detalle."] }
  const source = def.source ? sources[def.source] : null
  if (source && source.state !== "READY") return { ...result, status: source.state, missing: [source.message || "No fue posible consultar la fuente autorizada."] }
  if (def.source && !source) return { ...result, status: "PENDING_CONFIGURATION", missing: ["La fuente aún no está disponible para la consulta."] }
  const records = source?.records ?? []
  if (records.some(r => typeof r.companyId === "string" && r.companyId !== companyId)) return { ...result, status: "ERROR", missing: ["No fue posible validar la empresa de los registros recibidos."] }
  let selected = records
  if (["objectives", "work"].includes(def.source ?? "")) selected = records.filter(r => Number(r.year) === Number(period.start.slice(0, 4)))
  if (def.source === "evaluations") selected = records.filter(r => ["COMPLETED", "SIGNED"].includes(String(r.status)) && within(r.date, period))
  if (def.source === "inspections") selected = records.filter(r => r.action === "INSPECTION" && within(r.date, period))
  if (def.source === "environment") selected = records.filter(r => r.kind === "MEASUREMENT" && within(r.measurementDate, period))
  if (def.source === "training" || def.source === "attendance") selected = records.filter(r => within(r.date, period) && !["CANCELADA", "INACTIVE"].includes(String(r.status)))
  if (def.source === "acpm") selected = records.filter(r => r.status === "ACTIVE" && within(r.dueDate, period))
  if (def.source === "custody") selected = records.filter(r => ["PENDING_SUPPORTS", "COMPLETE"].includes(String(r.status)))
  // Empty real sources never become demonstration data, including a period without completed evaluations.
  if (source && !selected.length) return { ...result, origin: "DERIVED", status: "NO_RECORDS", missing: ["No hay registros aplicables al período seleccionado."] }
  if (def.code === "E3" || def.code === "E9") {
    const approved = selected.filter(r => r.status === "APPROVED" && r.signedEvidenceId && typeof r.approvedAt === "string" && r.approvedAt.slice(0, 10) <= period.end)
    result.supplements = [{ label: "Actividades aprobadas con soporte", value: approved.length, unit: "actividades", origin: "DERIVED" }]
    if (def.code === "E3") result.supplements.push({ label: "Cobertura de aprobación de actividades (no del plan integral)", value: approved.length / selected.length * 100, unit: "%", origin: "DERIVED" })
    if (def.code === "E9" && approved.every(r => finite(r.budget))) result.supplements.push({ label: "Presupuesto de actividades aprobadas", value: approved.reduce((n, r) => n + Number(r.budget), 0), unit: "COP", origin: "DERIVED" })
  }
  if (def.missing) return { ...result, missing: [def.missing] }
  if (["E5", "E7", "E8"].includes(def.code) && period.end < at) return { ...result, missing: ["La fuente expone el estado actual, no su vigencia histórica. Falta el snapshot del corte seleccionado."] }
  if (def.code === "E5" && selected.some(r => !r.type || !r.status || typeof r.startDate !== "string" || typeof r.endDate !== "string")) return { ...result, missing: ["Faltan tipo, estado o fechas de vigencia del comité."] }
  if (def.code === "E7" && selected.some(r => !r.status || !r.version || typeof r.effectiveDate !== "string")) return { ...result, missing: ["Faltan versión, estado o fecha efectiva del plan de emergencias."] }
  if (def.code === "P3" && selected.some(r => !["ACTIVE", "FINALIZADA"].includes(String(r.status)))) return { ...result, missing: ["Hay capacitaciones con estados que no permiten identificar ejecución válida."] }
  let n: number | null = null, denominator: number | null = null, value: number | null = null
  if (def.code === "E2") {
    if (selected.some(r => r.policyId == null || typeof r.goal !== "string" || typeof r.expectedValue !== "string")) return { ...result, missing: ["Faltan política y meta de algunos objetivos."] }
    n = selected.filter(r => r.policyId && String(r.goal).trim() && String(r.expectedValue ?? "").trim()).length; value = n
  }
  if (def.code === "E5") { n = selected.filter(r => r.type === "COPAST" && r.status === "ACTIVE" && String(r.startDate) <= (period.end < at ? period.end : at) && String(r.endDate) >= (period.end < at ? period.end : at)).length; value = n > 0 ? 1 : 0 }
  if (def.code === "E7") { n = selected.filter(r => r.status === "ACTIVE" && r.version && String(r.effectiveDate) <= (period.end < at ? period.end : at)).length; value = n > 0 ? 1 : 0 }
  if (def.code === "E8") { n = selected.filter(r => r.status === "COMPLETE" && r.custodyEvidenceId && r.confidentialityEvidenceId).length; denominator = selected.length }
  if (def.code === "P1") { const latest = [...selected].sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.updatedAt).localeCompare(String(b.updatedAt))).at(-1)!; if (finite(latest.totalPercentage)) { value = latest.totalPercentage; n = finite(latest.totalScore) ? latest.totalScore : null; denominator = finite(latest.totalPossible) ? latest.totalPossible : null } }
  if (def.code === "P3") { n = selected.filter(r => r.status === "FINALIZADA").length; denominator = selected.length }
  if (def.code === "P4") {
    if (selected.some(r => !Array.isArray(r.attendance) || (r.attendance as Record<string, unknown>[]).some(a => !["ASSIGNED", "ATTENDED", "ABSENT"].includes(String(a.status))))) return { ...result, missing: ["Faltan asignaciones o estados válidos de asistencia por capacitación."] }
    const attendance = selected.flatMap(r => r.attendance as Record<string, unknown>[]); n = attendance.filter(a => a.status === "ATTENDED").length; denominator = attendance.length
  }
  if (def.code === "P6") { if (selected.every(r => finite(r.currentCompletionPercentage) && r.currentCompletionPercentage >= 0 && r.currentCompletionPercentage <= 100)) { n = selected.reduce((sum, r) => sum + Number(r.currentCompletionPercentage), 0); denominator = selected.length; result.supplements = [{ label: "ACPM aplicables por vencimiento", value: selected.length, unit: "acciones", origin: "DERIVED" }]; result.missing = ["El avance es el registrado actualmente; los conteos de cierres y vencimientos históricos requieren agregado oficial con evidencia de cierre."] } }
  if (def.code === "P7") { if (selected.every(r => typeof r.copasstParticipated === "boolean")) { n = selected.filter(r => r.copasstParticipated).length; denominator = selected.length } }
  if (def.code === "R9") { const evaluated = selected.filter(r => ["COMPLIES", "DOES_NOT_COMPLY"].includes(String(r.result))); n = evaluated.filter(r => r.result === "COMPLIES").length; denominator = evaluated.length; result.supplements = [{ label: "En evaluación", value: selected.filter(r => r.result === "IN_EVALUATION").length, unit: "mediciones", origin: "DERIVED" }] }
  if (def.code === "R10") { const evaluated = selected.filter(r => ["COMPLIES", "PARTIAL", "DOES_NOT_COMPLY"].includes(String(r.result))); n = evaluated.filter(r => r.result === "COMPLIES").length; denominator = evaluated.length; result.supplements = ["PARTIAL", "DOES_NOT_COMPLY"].map(status => ({ label: status === "PARTIAL" ? "Cumplimiento parcial" : "No cumplen", value: evaluated.filter(r => r.result === status).length, unit: "inspecciones", origin: "DERIVED" })) }
  if (value === null && n !== null && denominator !== null && denominator > 0) value = n / denominator * def.factor
  if (value === null) return { ...result, numerator: n, denominator, missing: [denominator === 0 ? "No hay base de cálculo: el denominador es cero." : "Faltan datos completos y válidos para calcular el indicador."] }
  return { ...result, value, numerator: n, denominator, origin: def.code === "P1" ? "API" : "DERIVED", status: "CALCULATED" }
}
export function demoIndicator(base: Indicator, def: Definition, enabled: boolean): Indicator {
  if (!enabled || !["INSUFFICIENT", "PENDING_CONFIGURATION"].includes(base.status)) return base
  // Never replace a failed, unauthorized, empty or zero-denominator real query with a fixture.
  if (base.denominator === 0 || base.value !== null) return base
  const seed = [...def.code + base.period.start].reduce((n, c) => n + c.charCodeAt(0), 0)
  const denominator = def.denominator ? (def.factor === 100000 ? 120 : 20) : null
  const numerator = def.unit === "COP" ? 12000000 : def.unit === "Sí / No" ? 1 : def.code.startsWith("R") ? seed % 3 : 12 + seed % 7
  return { ...base, numerator, denominator, value: denominator ? numerator / denominator * def.factor : numerator, origin: "DEMO", status: "CALCULATED", missing: base.missing }
}
export function buildIndicators(sources: Sources, period: Period, companyId: string, demo: boolean) { return definitions.map(def => demoIndicator(evaluate(def, sources, period, companyId), def, demo)) }
export function displayValue(item: Indicator, def: Definition) { return item.value === null ? "—" : def.unit === "Sí / No" ? item.value > 0 ? "Sí" : "No" : `${item.value.toLocaleString("es-CO", { maximumFractionDigits: 2 })} ${def.unit}` }
export function indicatorTone(item: Indicator, def: Definition): "green" | "amber" | "red" | "neutral" {
  if (item.status !== "CALCULATED" || item.value === null || item.origin === "DEMO") return "neutral"
  if (def.target === null) return "neutral"
  return (def.direction === "UP" ? item.value >= def.target : item.value <= def.target) ? "green" : "amber"
}
export function officialItems(items: Indicator[]) { return items.filter(item => item.origin !== "DEMO") }
