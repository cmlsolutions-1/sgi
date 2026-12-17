import { apiFetch } from "@/lib/apiClient"
import { categories, definitions, type Category, type Definition } from "./catalog"
import { validPeriod, type Indicator, type Period, type Point, type Status } from "./model"

export type ApiDefinition = { code: string; name: string; category: Category; unit: string; factor: number; direction: "UP" | "DOWN"; temporalRule: "PERIOD" | "MONTH" | "YEAR" | "CUTOFF"; formula: string; numerator: string | null; denominator: string | null; target: number | null; formulaVersion: string }
export type ApiIndicator = Omit<Indicator, "companyId" | "period" | "updatedAt"> & { company: { id: string; name: string }; category: Category; requestedPeriod: Period; calculatedAt: string; factor: number; direction: "UP" | "DOWN"; target: number | null; unit: string; definition?: ApiDefinition }
export type Comparison = { code: string; current: ApiIndicator; previous: ApiIndicator; comparable: boolean; difference: number | null; reason: string | null }
const base = "/api/sst-indicators/analytics"
const numeric = (value: unknown) => value === null || typeof value === "number" && Number.isFinite(value)
export function analyticsQuery(period: Period) {
  if (!validPeriod(period) || Number(period.start.slice(0, 4)) < 2000 || Number(period.end.slice(0, 4)) > 2100) throw new Error("Selecciona un período válido entre 2000 y 2100.")
  return new URLSearchParams({ period: "CUSTOM", startDate: period.start, endDate: period.end })
}
async function request<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await apiFetch(path, { cache: "no-store", signal })
  const body = await response.json().catch(() => null)
  if (!response.ok || body?.ok !== true) throw Object.assign(new Error(body?.message || "No fue posible consultar los indicadores SST."), { status: response.status })
  if (body.data == null) throw new Error("El backend no devolvió los indicadores solicitados.")
  return body.data as T
}
export function mapDefinitions(remote: ApiDefinition[]): Definition[] {
  if (!Array.isArray(remote) || remote.length !== 28 || new Set(remote.map(d => d.code)).size !== 28) throw new Error("El catálogo del backend debe incluir las 28 fichas sin duplicados.")
  return definitions.map(local => {
    const d = remote.find(d => d.code === local.code), frequency = { PERIOD: "PERIOD", MONTH: "MONTHLY", YEAR: "ANNUAL", CUTOFF: "CUTOFF" } as const
    if (!d || d.category !== local.category || d.factor !== local.factor || d.direction !== local.direction || frequency[d.temporalRule] !== local.frequency || typeof d.formula !== "string" || !d.formula || !d.formulaVersion || !numeric(d.target)) throw new Error(`El contrato de la ficha ${local.code} no coincide con su categoría, factor, dirección o periodicidad.`)
    return { ...local, name: d.name, description: `${d.name}: ${d.formula}.`, formula: d.formula, numerator: d.numerator ?? "No aplica", denominator: d.denominator, factor: d.factor, unit: d.unit, frequency: frequency[d.temporalRule], direction: d.direction, target: d.target, missing: "" }
  })
}
export async function getAnalyticsDefinitions(signal?: AbortSignal) {
  const data = await request<{ definitions: ApiDefinition[]; counts: Record<Category, number> }>(`${base}/definitions`, signal)
  for (const key of Object.keys(categories) as Category[]) if (data.counts?.[key] !== categories[key].count) throw new Error("La distribución de fichas del backend no coincide con 9/9/10.")
  return { raw: data.definitions, definitions: mapDefinitions(data.definitions) }
}
export function mapIndicator(row: ApiIndicator, companyId: string, catalog: ApiDefinition[], expectedPeriod?: Period): Indicator {
  const definition = catalog.find(d => d.code === row.code)
  if (!definition || row.company?.id !== companyId) throw new Error("No fue posible validar la empresa o ficha del resultado recibido.")
  if (!validPeriod(row.requestedPeriod) || (expectedPeriod && (expectedPeriod.start !== row.requestedPeriod.start || expectedPeriod.end !== row.requestedPeriod.end))) throw new Error("El resultado recibido no corresponde al período solicitado.")
  if (row.category !== definition.category || row.factor !== definition.factor || row.formulaVersion !== definition.formulaVersion || row.unit !== definition.unit || row.direction !== definition.direction || !numeric(row.target)) throw new Error(`La metodología del resultado ${row.code} no coincide con su ficha.`)
  if (!["CALCULATED", "NO_RECORDS", "INSUFFICIENT", "NOT_APPLICABLE", "PENDING_CONFIGURATION", "ERROR", "FORBIDDEN"].includes(row.status) || !["API", "DERIVED", "NONE"].includes(row.origin) || ![row.value, row.numerator, row.denominator].every(numeric) || !Array.isArray(row.missing) || row.missing.some(v => typeof v !== "string")) throw new Error("El resultado de indicadores contiene valores o estados no válidos.")
  if (row.status === "CALCULATED" ? row.value === null || row.origin === "NONE" : row.value !== null) throw new Error("El valor del indicador no es consistente con su disponibilidad.")
  if (row.effectivePeriod !== null && !validPeriod(row.effectivePeriod)) throw new Error("El período efectivo del indicador no es válido.")
  if (!Array.isArray(row.supplements) || row.supplements.some(s => !numeric(s.value))) throw new Error("Los complementos del indicador no son válidos.")
  return { code: row.code, companyId, period: row.requestedPeriod, effectivePeriod: row.effectivePeriod, value: row.value, numerator: row.numerator, denominator: row.denominator, origin: row.origin, status: row.status, missing: row.missing, updatedAt: row.calculatedAt, formulaVersion: row.formulaVersion, sourceCompleteness: row.sourceCompleteness, sourceCutoff: row.sourceCutoff, supplements: row.supplements }
}
export async function getAnalyticsResults(companyId: string, period: Period, catalog: ApiDefinition[], category?: Category | null, signal?: AbortSignal) {
  const data = await request<{ company: { id: string }; requestedPeriod: Period; indicators: ApiIndicator[] }>(`${base}/${category ? `categories/${category}` : "summary"}?${analyticsQuery(period)}`, signal)
  if (data.company?.id !== companyId || !Array.isArray(data.indicators)) throw new Error("El resumen no corresponde a la empresa de la sesión.")
  const expected = catalog.filter(d => !category || d.category === category)
  if (data.indicators.length !== expected.length || new Set(data.indicators.map(i => i.code)).size !== expected.length || data.indicators.some(i => !expected.some(d => d.code === i.code))) throw new Error("El resumen de indicadores está incompleto o contiene fichas repetidas.")
  return data.indicators.map(row => mapIndicator(row, companyId, catalog, period))
}
export async function getAnalyticsDetail(code: string, companyId: string, period: Period, catalog: ApiDefinition[], signal?: AbortSignal) {
  const data = await request<ApiIndicator>(`${base}/indicators/${encodeURIComponent(code)}?${analyticsQuery(period)}`, signal)
  if (data.code !== code || !data.definition || data.definition.code !== code || data.definition.formulaVersion !== data.formulaVersion) throw new Error("La respuesta no contiene la ficha solicitada o su versión metodológica.")
  const mapped = mapIndicator(data, companyId, catalog, period)
  const local = definitions.find(d => d.code === code)!
  const def = mapDefinitions(catalog.map(d => d.code === code ? data.definition! : d)).find(d => d.code === code) ?? local
  return { item: mapped, definition: { ...def, target: data.target, direction: data.direction } }
}
export async function getAnalyticsHistory(code: string, companyId: string, period: Period, catalog: ApiDefinition[], signal?: AbortSignal): Promise<Point[]> {
  const data = await request<{ code: string; requestedPeriod: Period; points: { start: string; end: string; value: number | null; numerator: number | null; denominator: number | null; status: Status; origin: Indicator["origin"]; formulaVersion: string }[] }>(`${base}/indicators/${encodeURIComponent(code)}/history?${analyticsQuery(period)}`, signal)
  if (data.code !== code || data.requestedPeriod?.start !== period.start || data.requestedPeriod?.end !== period.end || !Array.isArray(data.points)) throw new Error("El histórico no corresponde a la consulta solicitada.")
  const def = catalog.find(d => d.code === code)!, keys = new Set<string>()
  return data.points.map(p => {
    const key = `${p.start}/${p.end}`
    if (!validPeriod(p) || p.start < period.start || p.end > period.end || keys.has(key) || p.formulaVersion !== def.formulaVersion) throw new Error("El histórico contiene períodos o versiones incompatibles.")
    keys.add(key)
    return { ...mapIndicator({ ...p, code, company: { id: companyId, name: "" }, category: def.category, requestedPeriod: p, effectivePeriod: p, unit: def.unit, factor: def.factor, direction: def.direction, target: def.target, missing: [], calculatedAt: "", sourceCompleteness: "UNKNOWN", sourceCutoff: "", supplements: [] }, companyId, catalog), label: `${p.start} a ${p.end}` }
  }).sort((a, b) => a.period.start.localeCompare(b.period.start))
}
export async function getAnalyticsComparison(code: string, companyId: string, current: Period, previous: Period, catalog: ApiDefinition[], signal?: AbortSignal) {
  const query = analyticsQuery(current)
  analyticsQuery(previous); query.set("previousPeriod", "CUSTOM"); query.set("previousStartDate", previous.start); query.set("previousEndDate", previous.end)
  const data = await request<Comparison>(`${base}/indicators/${encodeURIComponent(code)}/comparison?${query}`, signal)
  if (data.code !== code) throw new Error("La comparación no corresponde a la ficha solicitada.")
  mapIndicator(data.current, companyId, catalog, current); mapIndicator(data.previous, companyId, catalog, previous)
  if (!numeric(data.difference) || typeof data.comparable !== "boolean" || (data.comparable && (data.difference === null || data.current.value === null || data.previous.value === null))) throw new Error("La comparación no tiene resultados válidos.")
  return data
}
export async function exportAnalytics(period: Period, scope?: { code?: string; category?: Category | null }) {
  const path = scope?.code ? `indicators/${encodeURIComponent(scope.code)}/export` : scope?.category ? `categories/${scope.category}/export` : "export"
  const response = await apiFetch(`${base}/${path}?${analyticsQuery(period)}`, { cache: "no-store" })
  if (!response.ok) { const body = await response.json().catch(() => null); throw new Error(body?.message || "No se pudo descargar el PDF.") }
  if (!response.headers.get("content-type")?.includes("application/pdf")) throw new Error("El servidor no devolvió un archivo PDF.")
  return response.blob()
}
export async function readAll(url: string, signal?: AbortSignal): Promise<Record<string, unknown>[]> {
  const items: Record<string, unknown>[] = [], seen = new Set<string>()
  for (let page = 1; page <= 1000; page++) {
    const data = await request<{ items: Record<string, unknown>[]; total: number }>(`${url}?page=${page}&limit=100`, signal)
    if (!Array.isArray(data.items) || !Number.isInteger(data.total) || data.total < 0) throw new Error("El listado de informes no tiene paginación válida.")
    for (const row of data.items) { if (typeof row.id !== "string" || seen.has(row.id)) throw new Error("El listado de informes repite registros."); seen.add(row.id); items.push(row) }
    if (items.length >= data.total) return items
    if (!data.items.length) throw new Error("No se pudo completar el listado de informes.")
  }
  throw new Error("El listado de informes supera el límite de paginación.")
}
