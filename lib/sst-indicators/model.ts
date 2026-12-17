import type { Definition } from "./catalog"
export type Period = { start: string; end: string }
export type Status = "CALCULATED" | "NO_RECORDS" | "INSUFFICIENT" | "NOT_APPLICABLE" | "PENDING_CONFIGURATION" | "ERROR" | "FORBIDDEN"
export type Indicator = { code: string; companyId: string; period: Period; effectivePeriod: Period | null; value: number | null; numerator: number | null; denominator: number | null; origin: "API" | "DERIVED" | "NONE"; status: Status; missing: string[]; updatedAt: string; formulaVersion: string; sourceCompleteness: string; sourceCutoff: string; supplements: { label: string; value: number | null; unit: string | null }[] }
export type Point = Indicator & { label: string }
export const hasRecordedResult = (item: Indicator) => item.status === "CALCULATED" && (item.origin === "API" || item.origin === "DERIVED") && typeof item.value === "number" && Number.isFinite(item.value)
export const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date())
export function periodRange(year: number, mode: string, index: number, start = "", end = ""): Period {
  if (mode === "CUSTOM") return { start, end }
  if (!Number.isInteger(year) || year < 2000 || year > 2100 || !Number.isInteger(index) || index < 1 || index > (mode === "MONTHLY" ? 12 : mode === "QUARTER" ? 4 : mode === "SEMESTER" ? 2 : mode === "BIMONTHLY" ? 6 : 1)) return { start: "", end: "" }
  const length = mode === "MONTHLY" ? 1 : mode === "QUARTER" ? 3 : mode === "SEMESTER" ? 6 : mode === "BIMONTHLY" ? 2 : 12
  const month = mode === "ANNUAL" ? 1 : (index - 1) * length + 1
  return { start: `${year}-${String(month).padStart(2, "0")}-01`, end: new Date(Date.UTC(year, month + length - 1, 0)).toISOString().slice(0, 10) }
}
export function validPeriod(p: Period) { return [p.start, p.end].every(date => /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date) && p.start <= p.end }
export function displayValue(item: Indicator, def: Definition) { return item.value === null ? "—" : /^Sí\s*\/?\s*No$/i.test(def.unit) ? item.value > 0 ? "Sí" : "No" : `${item.value.toLocaleString("es-CO", { maximumFractionDigits: 2 })} ${def.unit}` }
export function indicatorTone(item: Indicator, def: Definition): "green" | "amber" | "red" | "neutral" {
  if (item.status !== "CALCULATED" || item.value === null || def.target === null) return "neutral"
  return (def.direction === "UP" ? item.value >= def.target : item.value <= def.target) ? "green" : "amber"
}
export function previousPeriod(period: Period): Period {
  const start = new Date(`${period.start}T00:00:00Z`), end = new Date(`${period.end}T00:00:00Z`)
  if (period.start.endsWith("-01-01") && period.end === `${start.getUTCFullYear()}-12-31`) return periodRange(start.getUTCFullYear() - 1, "ANNUAL", 1)
  const lastDay = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).toISOString().slice(0, 10)
  if (period.start.endsWith("-01") && period.end === lastDay) return periodRange(start.getUTCMonth() === 0 ? start.getUTCFullYear() - 1 : start.getUTCFullYear(), "MONTHLY", start.getUTCMonth() === 0 ? 12 : start.getUTCMonth())
  const months = (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + end.getUTCMonth() - start.getUTCMonth() + 1
  if (period.start.endsWith("-01") && [3, 6].includes(months) && period.end === new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).toISOString().slice(0, 10)) return { start: new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() - months, 1)).toISOString().slice(0, 10), end: new Date(start.getTime() - 86400000).toISOString().slice(0, 10) }
  const duration = end.getTime() - start.getTime() + 86400000
  return { start: new Date(start.getTime() - duration).toISOString().slice(0, 10), end: new Date(start.getTime() - 86400000).toISOString().slice(0, 10) }
}
