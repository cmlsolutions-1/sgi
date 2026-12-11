import { ensureFreshAccessToken } from "@/lib/apiClient"
import { useAuthStore } from "@/store/auth.store"

async function passwordRequest(path: string, body: unknown, authenticated = false) {
  const options: RequestInit = { method: authenticated ? "PUT" : "POST", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
  const token = authenticated ? await ensureFreshAccessToken() : null
  if (authenticated && !token) throw new Error("Tu sesión expiró. Inicia sesión nuevamente.")
  // This endpoint also returns 401 for a wrong current password; do not retry it or revoke the local session automatically.
  const response = await fetch(path, { ...options, credentials: authenticated ? "same-origin" : "omit", referrerPolicy: "no-referrer", headers: { ...options.headers, ...(token ? { Authorization: `Bearer ${token}` } : {}) } })
  const result = await response.json().catch(() => null)
  if (!response.ok || result?.ok !== true) throw Object.assign(new Error(response.status === 429 ? "Demasiados intentos. Espera unos minutos antes de volver a intentarlo." : result?.message || "No se pudo procesar la solicitud. Intenta nuevamente."), { status: response.status })
}
export async function recoveryCompanies(email: string): Promise<{ id: string; name: string }[]> {
  const response = await fetch("/api/auth/lookup", { method: "POST", cache: "no-store", credentials: "omit", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: email.trim().toLowerCase() }) })
  const body = await response.json().catch(() => null)
  if (!response.ok || !Array.isArray(body?.companies)) throw new Error("No se pudo consultar la empresa. Intenta nuevamente.")
  if (body.companies.some((c: { id?: unknown; name?: unknown }) => typeof c.id !== "string" || typeof c.name !== "string")) throw new Error("La consulta de empresas devolvió una respuesta no válida.")
  return body.companies
}
export const forgotPassword = (email: string, companyId: string) => passwordRequest("/api/auth/forgot-password", { email: email.trim().toLowerCase(), companyId })
export const resetPassword = (token: string, newPassword: string) => passwordRequest("/api/auth/reset-password", { token, newPassword })
export const changePassword = (currentPassword: string, newPassword: string) => passwordRequest("/api/auth/change-password", { currentPassword, newPassword }, true)

export async function clearPasswordSession() {
  // The backend already revoked sessions. Clear the HttpOnly frontend cookie without retrying the revoked JWT.
  try {
    const response = await fetch("/api/auth/logout", { method: "POST", cache: "no-store" })
    if (![200, 401, 500].includes(response.status)) throw new Error("La contraseña cambió, pero no se pudo cerrar la sesión local. Recarga e inicia sesión nuevamente.")
  } finally {
    useAuthStore.getState().clear()
    await useAuthStore.persist.clearStorage()
  }
}
