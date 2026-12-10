"use client"

import { useState } from "react"
import { AlertTriangle, Bell, CheckCheck, HardDrive, MessageCircle, RefreshCw, Users } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { useAuthStore } from "@/store/auth.store"
import { tokenHasRole } from "@/lib/jwt"
import { useSubscriptionConsumption } from "@/hooks/useSubscriptionConsumption"
import { formatCalculatedAt, formatStorage, type StorageUsage } from "@/lib/subscriptions/model"
import { markNotificationAsRead } from "@/services/notificationService"

export function StorageConsumption({ usage }: { usage: StorageUsage }) {
  const threshold = usage.threshold ?? 0
  const color = threshold >= 100 ? "bg-red-600" : threshold >= 80 ? "bg-amber-500" : "bg-blue-600"
  const percentage = usage.percentage
  return <div className="min-w-0 space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="flex items-center gap-2 text-sm font-medium"><HardDrive className="h-4 w-4 text-blue-600" />Almacenamiento compartido</h3><strong className={threshold >= 100 ? "text-red-700" : "text-foreground"}>{percentage === null ? "Sin capacidad configurada" : `${percentage.toLocaleString("es-CO", { maximumFractionDigits: 1 })}%`}</strong></div>
    {percentage !== null && <div role="progressbar" aria-label="Almacenamiento utilizado" aria-valuenow={Math.min(100, percentage)} aria-valuemin={0} aria-valuemax={100} aria-valuetext={`${formatStorage(usage.usedBytes)} de ${formatStorage(usage.capacityBytes)}`} className="h-2 overflow-hidden rounded-full bg-secondary"><div className={`h-full ${color}`} style={{ width: `${Math.max(0, Math.min(100, percentage))}%` }} /></div>}
    <div className="flex flex-wrap justify-between gap-2 text-sm"><span><strong>{formatStorage(usage.usedBytes)}</strong> utilizados de {formatStorage(usage.capacityBytes)}</span><span className="text-muted-foreground">{formatStorage(usage.availableBytes)} disponibles</span></div>
    <p className="text-xs text-muted-foreground">Incluidos: {formatStorage(usage.includedBytes)} · Adicionales: {formatStorage(usage.extraStorageBytes)}</p>
    <p className="text-xs text-muted-foreground">Actualizado: {formatCalculatedAt(usage.calculatedAt)}</p>
    {usage.calculationStatus !== "READY" && <p role="status" className="text-sm text-amber-800">{usage.calculationStatus === "RECONCILING" ? "Consumo en conciliación; se muestra la última lectura disponible." : "No se pudo actualizar el cálculo; se muestra la última lectura disponible."}</p>}
    {(threshold > 0 || usage.storageStatus === "UNCONFIGURED") && <p role="status" className={`flex items-start gap-2 text-sm ${threshold >= 100 ? "text-red-700" : "text-amber-700"}`}><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{usage.storageStatus === "UNCONFIGURED" ? "La capacidad contratada está pendiente de configuración." : usage.excessBytes > 0 ? `Consumo excedido en ${formatStorage(usage.excessBytes)}.` : threshold === 100 ? "Capacidad contratada alcanzada." : "El espacio compartido está próximo a agotarse."}</p>}
  </div>
}

export function CompanySubscriptionConsumption() {
  const company = useAuthStore(s => s.company), token = useAuthStore(s => s.accessToken)
  const allowed = !!company && tokenHasRole(token, "ADMIN_COMPANY")
  const { data, ready, error, refresh } = useSubscriptionConsumption(allowed)
  const [reading, setReading] = useState(false)
  if (!allowed) return null
  async function acknowledge() {
    if (!data?.currentAlert || reading) return
    const session = useAuthStore.getState()
    setReading(true)
    try {
      await markNotificationAsRead(data.currentAlert.notificationId)
      if (session.company?.id === useAuthStore.getState().company?.id && session.accessToken === useAuthStore.getState().accessToken) await refresh()
    } catch (error) { toast.error(error instanceof Error ? error.message : "No se pudo marcar el aviso como leído") }
    finally { setReading(false) }
  }
  return <section aria-labelledby="subscription-title" className="space-y-5 border-y border-border py-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="subscription-title" className="text-lg font-semibold">Plan y consumo</h2><Button variant="outline" size="icon" title="Actualizar consumo" aria-label="Actualizar consumo" onClick={() => void refresh()}><RefreshCw className="h-4 w-4" /></Button></div>
    {!ready && <p className="text-sm text-muted-foreground">Consultando consumo...</p>}
    {error && <p role="alert" className="text-sm text-destructive">{error}{data ? ". La información mostrada corresponde a la última consulta válida." : ""}</p>}
    {data && <>
      {data.configurationStatus !== "CONFIGURED" && <p className="text-sm text-amber-800">{data.configurationStatus === "SUBSCRIPTION_MISSING" ? "Esta empresa aún no tiene información de suscripción registrada." : "El plan de esta empresa está pendiente de asignación."}</p>}
      <div className="grid min-w-0 gap-6 md:grid-cols-2"><div className="space-y-3 md:border-r md:pr-6"><h3 className="break-words font-medium">{data.company.name}</h3><div className="flex flex-wrap items-center gap-2"><Badge variant="secondary">{data.company.planName ?? "Plan pendiente de registrar"}</Badge>{data.company.standards !== null && <span className="text-xs text-muted-foreground">{data.company.standards} estándares</span>}</div>
        <p className="flex flex-wrap items-center gap-2 text-sm"><Users className="h-4 w-4 text-blue-600" />Empleados activos: <strong className={data.company.employeeExcess > 0 ? "text-red-700" : "text-green-700"}>{data.company.activeEmployees}{data.company.employeeLimit !== null && ` de ${data.company.employeeLimit}`}</strong></p>
        <p className="text-xs text-muted-foreground">{data.company.inactiveEmployees} inactivos conservados en el histórico; no cuentan en el límite.</p>{data.company.employeeExcess > 0 && <p className="text-sm text-red-700">La empresa supera la cantidad de empleados contratada.</p>}
      </div>{data.storage ? <StorageConsumption usage={data.storage} /> : <p className="text-sm text-muted-foreground">Almacenamiento pendiente de configuración; no hay una lectura disponible.</p>}</div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4"><span className="text-xs text-muted-foreground">Bolsa común de la suscripción · Límites informativos · 1 GB = 1.000.000.000 bytes</span><Button asChild variant="outline" className="gap-2"><a href={`https://wa.me/573218900642?text=${encodeURIComponent(`Hola, quisiera ampliar el almacenamiento de SafeCloud para ${data.company.name}.`)}`} target="_blank" rel="noopener noreferrer"><MessageCircle className="h-4 w-4" />Solicitar más almacenamiento</a></Button></div>
      {data.currentAlert && <div className="flex flex-wrap items-center justify-between gap-3 border-l-2 border-amber-500 bg-amber-50 p-3 text-sm text-amber-950" role="status"><span className="flex min-w-0 items-start gap-2"><Bell className="mt-0.5 h-4 w-4 shrink-0" />{data.currentAlert.message}{data.currentAlert.isRead ? " · Leído" : " · Nuevo"}</span><Button size="sm" variant="ghost" disabled={data.currentAlert.isRead || reading} onClick={() => void acknowledge()}><CheckCheck className="mr-2 h-4 w-4" />Marcar como leído</Button></div>}
    </>}
  </section>
}
