import { apiFetch } from "@/lib/apiClient"
import type { CompanyConsumption, Plan, PlanId, Quantities, StorageUsage, Subscription, SubscriptionCompany, SubscriptionHistory } from "@/lib/subscriptions/model"

const base = "/api/admin/subscriptions"
async function request<T>(url: string, method = "GET", body?: unknown): Promise<T> {
  const response = await apiFetch(url, { method, cache: "no-store", ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }) })
  const result = await response.json().catch(() => null)
  if (!response.ok || result?.ok !== true) {
    const error = new Error(result?.message || "No se pudo consultar la suscripción") as Error & { status: number }
    error.status = response.status; throw error
  }
  if (result.data == null) throw new Error("El servidor no devolvió los datos de suscripción")
  return result.data as T
}
async function list<T>(url: string): Promise<T[]> {
  const items: T[] = []
  for (let page = 1; ; page++) {
    const result = await request<{ items: T[]; total: number }>(`${url}?page=${page}&limit=100`)
    if (!Array.isArray(result.items) || !Number.isSafeInteger(result.total) || result.total < 0) throw new Error("El listado de suscripciones no tiene una paginación válida")
    items.push(...result.items)
    if (items.length >= result.total) return items
    if (!result.items.length) throw new Error("El servidor devolvió una página vacía antes de completar el listado")
  }
}
function validateStorage(usage: StorageUsage) {
  if (!usage || [usage.includedBytes, usage.extraStorageBytes, usage.capacityBytes, usage.usedBytes, usage.availableBytes, usage.excessBytes].some(n => !Number.isSafeInteger(n) || n < 0)
    || (usage.percentage !== null && (!Number.isFinite(usage.percentage) || usage.percentage < 0))
    || ![null, 0, 80, 90, 100].includes(usage.threshold)
    || !["READY", "RECONCILING", "ERROR"].includes(usage.calculationStatus)
    || !["NORMAL", "WARNING", "CRITICAL", "CAPACITY_REACHED", "UNCONFIGURED"].includes(usage.storageStatus)
    || !Number.isFinite(new Date(usage.calculatedAt).getTime())) throw new Error("El servidor devolvió una lectura de almacenamiento no válida")
  if ((usage.capacityBytes === 0) !== (usage.percentage === null)) throw new Error("El porcentaje de consumo no corresponde a la capacidad configurada")
}
export async function listSubscriptionPlans() {
  const plans = await request<Plan[]>(`${base}/plans`)
  if (!Array.isArray(plans) || !["PLAN_1", "PLAN_2", "PLAN_3"].every(code => plans.some(plan => plan.code === code))) throw new Error("El catálogo de planes está incompleto")
  return plans
}
export const listSubscriptions = () => list<Subscription>(base)
export async function getSubscription(id: string) {
  const data = await request<Subscription>(`${base}/${encodeURIComponent(id)}`)
  validateStorage(data.summary)
  return data
}
export const listSubscriptionCompanies = (id: string) => list<SubscriptionCompany>(`${base}/${encodeURIComponent(id)}/companies`)
export const listSubscriptionHistory = (id: string) => list<SubscriptionHistory>(`${base}/${encodeURIComponent(id)}/history`)
export const createSubscription = (body: { ownerUserId: string; quantities: Quantities; extraStorageBytes: number }) => request<Subscription>(base, "POST", body)
export const updateSubscription = (id: string, body: { quantities: Quantities; extraStorageBytes: number; version: number }) => request<Subscription>(`${base}/${encodeURIComponent(id)}`, "PUT", body)
export const updateSubscriptionCompanyPlan = (id: string, company: SubscriptionCompany, planCode: PlanId | null) => request<SubscriptionCompany>(`${base}/${encodeURIComponent(id)}/companies/${encodeURIComponent(company.companyId)}/plan`, "PUT", { planCode, version: company.assignmentVersion })
export async function getCompanyConsumption(companyId: string) {
  const data = await request<CompanyConsumption>("/api/subscriptions/me/consumption")
  if (data.company?.id !== companyId) throw new Error("El consumo recibido no corresponde a la empresa de la sesión")
  if (data.enforcement !== "INFORMATIONAL") throw new Error("El backend devolvió una modalidad de suscripción no compatible")
  if (data.storage && (data.storage.scope !== "SUBSCRIPTION" || data.storage.unit !== "BYTE" || data.storage.bytesPerGB !== 1_000_000_000)) throw new Error("La unidad de almacenamiento del servidor no coincide con el contrato")
  if (data.storage) validateStorage(data.storage)
  if ([data.company.activeEmployees, data.company.inactiveEmployees, data.company.employeeExcess].some(n => !Number.isSafeInteger(n) || n < 0)
    || (data.company.employeeLimit !== null && (!Number.isSafeInteger(data.company.employeeLimit) || data.company.employeeLimit < 0))) throw new Error("El servidor devolvió un conteo de empleados no válido")
  return data
}
