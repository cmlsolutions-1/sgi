import { apiFetch } from "@/lib/apiClient"
import type { Sources, Source } from "./model"

export const sourceConfig = {
  policies: { path: "/api/sst-policies", href: "/dashboard/occupational" },
  objectives: { path: "/api/sst-objectives", href: "/dashboard/sst-objectives" },
  work: { path: "/api/work-plan", href: "/dashboard/work-plan" },
  committees: { path: "/api/committee-management", href: "/dashboard/committee-management" },
  emergencies: { path: "/api/emergency-management", href: "/dashboard/emergency-management" },
  custody: { path: "/api/custody", href: "/dashboard/custody" },
  evaluations: { path: "/api/initial-evaluations", href: "/dashboard/initial-evaluation" },
  training: { path: "/api/training", href: "/dashboard/trainingPlan" },
  acpm: { path: "/api/acpm", href: "/dashboard/acpm" },
  inspections: { path: "/api/inspections", href: "/dashboard/inspections" },
  environment: { path: "/api/environmental-measurements", href: "/dashboard/environmental-measurements" },
} as const

async function request(url: string, signal?: AbortSignal): Promise<unknown> {
  const response = await apiFetch(url, { cache: "no-store", signal })
  const body = await response.json().catch(() => null)
  if (!response.ok || body?.ok === false || !body || !("data" in body)) throw Object.assign(new Error(body?.message || "No fue posible consultar los registros."), { status: response.status })
  return body.data
}
export async function readAll(url: string, signal?: AbortSignal): Promise<Record<string, unknown>[]> {
  const collected: Record<string, unknown>[] = [], seen = new Set<string>()
  for (let page = 1; page <= 1000; page++) {
    const result = await request(`${url}${url.includes("?") ? "&" : "?"}page=${page}&limit=100`, signal)
    const payload = result as { items: Record<string, unknown>[]; total: number }
    const batch = Array.isArray(result) ? result : payload?.items
    if (!Array.isArray(batch) || batch.some(row => !row || typeof row !== "object")) throw new Error("La fuente no devolvió un listado válido.")
    for (const row of batch) { if (typeof row.id === "string") { if (seen.has(row.id)) throw new Error("La fuente repitió registros durante la paginación. Actualiza la consulta."); seen.add(row.id) } collected.push(row) }
    if (Array.isArray(result)) return collected
    if (!Number.isInteger(payload.total) || payload.total < 0) throw new Error("La fuente no indica el total de registros.")
    if (collected.length >= payload.total) return collected
    if (!batch.length) throw new Error("La fuente no permitió completar la consulta.")
  }
  throw new Error("La consulta supera el límite de paginación. Se requiere un agregado de backend.")
}
function failed(error: unknown): Source {
  if (error instanceof Error && error.name === "AbortError") throw error
  const forbidden = (error as { status?: number })?.status === 403
  return { state: forbidden ? "FORBIDDEN" : "ERROR", records: [], message: forbidden ? "No tienes autorización para consultar esta fuente." : "No se pudo consultar la fuente. Actualiza o contacta al administrador." }
}
export async function loadSources(canAccess: (href: string) => boolean, signal?: AbortSignal): Promise<Sources> {
  const result: Sources = {}
  await Promise.all(Object.entries(sourceConfig).map(async ([key, config]) => {
    if (!canAccess(config.href)) { result[key] = { state: "FORBIDDEN", records: [], message: "Esta fuente no está habilitada para tu usuario." }; return }
    try { result[key] = { state: "READY", records: await readAll(config.path, signal) } } catch (error) { result[key] = failed(error) }
  }))
  const training = result.training
  if (training.state !== "READY") result.attendance = training
  else {
    try {
      const records = []
      // Bound concurrency for per-event attendance; no personal fields leave this adapter.
      for (const trainingItem of training.records.filter(r => !["CANCELADA", "INACTIVE"].includes(String(r.status)))) {
        const attendance = await readAll(`/api/training/${encodeURIComponent(String(trainingItem.id))}/attendees`, signal)
        records.push({ ...trainingItem, attendance: attendance.map(row => ({ status: row.status })) })
      }
      result.attendance = { state: "READY", records }
    } catch (error) { result.attendance = failed(error) }
  }
  return result
}
