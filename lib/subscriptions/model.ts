export const GB = 1_000_000_000
export const planIds = ["PLAN_1", "PLAN_2", "PLAN_3"] as const
export type PlanId = typeof planIds[number]
export type Plan = { code: PlanId; name: string; standards: number; employeeLimit: number; includedBytes: number }
export type Quantities = Record<PlanId, number>
export type StorageUsage = {
  includedBytes: number; extraStorageBytes: number; capacityBytes: number; usedBytes: number
  availableBytes: number; excessBytes: number; percentage: number | null; threshold: number | null
  storageStatus: "NORMAL" | "WARNING" | "CRITICAL" | "CAPACITY_REACHED" | "UNCONFIGURED"
  calculatedAt: string; calculationStatus: "READY" | "RECONCILING" | "ERROR"
}
export type Subscription = {
  id: string; owner: { id: string; name: string; email: string }; quantities: Quantities
  extraStorageBytes: number; version: number; createdAt: string; updatedAt: string
  summary: StorageUsage & { contractedCompanies: number; registeredCompanies: number; activeCompanies: number }
  warnings: { code: string; message: string; references?: Record<string, unknown> }[]
}
export type SubscriptionCompany = {
  companyId: string; name: string; status: string; planCode: PlanId | null; assignmentVersion: number
  standards: number | null; employeeLimit: number | null; activeEmployees: number; inactiveEmployees: number
  employeeExcess: number; usedBytes: number; calculatedAt: string; calculationStatus: StorageUsage["calculationStatus"]
}
export type SubscriptionHistory = {
  id: string; entityType: string; entityId: string; event: string; previousValue: Record<string, unknown> | null
  newValue: Record<string, unknown>; actorId: string; createdAt: string
}
export type CompanyConsumption = {
  configurationStatus: "CONFIGURED" | "COMPANY_PLAN_MISSING" | "SUBSCRIPTION_MISSING"
  company: { id: string; name: string; planCode: PlanId | null; planName: string | null; standards: number | null; activeEmployees: number; inactiveEmployees: number; employeeLimit: number | null; employeeExcess: number }
  storage: (StorageUsage & { scope: "SUBSCRIPTION"; unit: "BYTE"; bytesPerGB: number }) | null
  currentAlert: { notificationId: string; threshold: number; message: string; isRead: boolean } | null
  enforcement: "INFORMATIONAL"
}
export type CommercialDraft = { quantities: Quantities; extraStorageGB: string }
export function commercialPayload(draft: CommercialDraft) {
  if (planIds.some(id => !Number.isSafeInteger(draft.quantities[id]) || draft.quantities[id] < 0)) throw new Error("Las cantidades contratadas deben ser enteros no negativos.")
  const gb = draft.extraStorageGB.trim()
  if (!/^\d+(?:\.\d{1,9})?$/.test(gb)) throw new Error("Revisa el almacenamiento adicional en GB (máximo 9 decimales).")
  const [whole, decimal = ""] = gb.split(".")
  const bytes = BigInt(whole) * BigInt(GB) + BigInt(decimal.padEnd(9, "0"))
  if (bytes > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error("La capacidad adicional supera el rango admitido.")
  return { quantities: Object.fromEntries(planIds.map(id => [id, draft.quantities[id]])) as Quantities, extraStorageBytes: Number(bytes) }
}
export function storageGBInput(bytes: number) { return `${Math.trunc(bytes / GB)}.${String(bytes % GB).padStart(9, "0")}`.replace(/\.?0+$/, "") || "0" }
export function formatStorage(bytes: number) { return `${(bytes / GB).toLocaleString("es-CO", { maximumFractionDigits: 2 })} GB` }
export function formatCalculatedAt(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? "Fecha no disponible" : date.toLocaleString("es-CO", { timeZone: "America/Bogota" })
}
