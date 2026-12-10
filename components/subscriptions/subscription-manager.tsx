"use client"

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react"
import { History, Pencil, Plus, RefreshCw, Save, WalletCards } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { useAuthStore } from "@/store/auth.store"
import { commercialPayload, formatCalculatedAt, formatStorage, planIds, storageGBInput, type CommercialDraft, type Plan, type PlanId, type Subscription, type SubscriptionCompany, type SubscriptionHistory } from "@/lib/subscriptions/model"
import { createSubscription, getSubscription, listSubscriptionCompanies, listSubscriptionHistory, listSubscriptionPlans, listSubscriptions, updateSubscription, updateSubscriptionCompanyPlan } from "@/services/subscriptionService"
import { getCompanyAdmin } from "@/services/userService"
import { StorageConsumption } from "./consumption"

const selectClass = "h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm"
type Editor = CommercialDraft & { id?: string; version?: number; ownerUserId: string; ownerName?: string }
export function SubscriptionManager({ company }: { company: { id: string; name: string } | null }) {
  const token = useAuthStore(s => s.accessToken)
  const [index, setIndex] = useState<{ token: string | null; items: Subscription[]; plans: Plan[]; error?: string }>({ token: null, items: [], plans: [] })
  const [selected, setSelected] = useState("")
  const [details, setDetails] = useState<{ id: string; token: string | null; subscription: Subscription; companies: SubscriptionCompany[]; history: SubscriptionHistory[]; historyError?: string } | null>(null)
  const [detailError, setDetailError] = useState("")
  const [draft, setDraft] = useState<Editor | null>(null)
  const [planDraft, setPlanDraft] = useState<{ company: SubscriptionCompany; planCode: PlanId | null; subscriptionId: string } | null>(null)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [loadingOwner, setLoadingOwner] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const listRequest = useRef(0), detailRequest = useRef(0)
  const loadIndex = useCallback(async () => {
    const request = ++listRequest.current
    try {
      const plans = await listSubscriptionPlans()
      const items = await listSubscriptions()
      if (request !== listRequest.current || token !== useAuthStore.getState().accessToken) return
      setIndex({ token, items, plans }); setSelected(current => items.some(s => s.id === current) ? current : items[0]?.id ?? "")
    } catch (error) {
      if (request === listRequest.current) setIndex({ token, items: [], plans: [], error: error instanceof Error ? error.message : "No se pudieron consultar las suscripciones" })
    }
  }, [token])
  const loadDetail = useCallback(async (id: string) => {
    const request = ++detailRequest.current
    setDetailError("")
    try {
      const subscription = await getSubscription(id)
      const companies = await listSubscriptionCompanies(id)
      let history: SubscriptionHistory[] = [], historyError: string | undefined
      try { history = await listSubscriptionHistory(id) } catch (error) { historyError = error instanceof Error ? error.message : "No se pudo consultar el historial" }
      if (request === detailRequest.current && token === useAuthStore.getState().accessToken) setDetails({ id, token, subscription, companies, history, historyError })
    } catch (error) {
      if (request === detailRequest.current) { setDetails(null); setDetailError(error instanceof Error ? error.message : "No se pudo consultar la suscripción") }
    }
  }, [token])
  useEffect(() => { void loadIndex(); return () => { listRequest.current++; detailRequest.current++ } }, [loadIndex])
  useEffect(() => { setDraft(null); setPlanDraft(null); setDetails(null); setHistoryOpen(false); setDetailError(""); if (selected) void loadDetail(selected); return () => { detailRequest.current++ } }, [selected, loadDetail])
  const currentIndex = index.token === token ? index : null
  const current = details?.token === token && details.id === selected ? details : null
  const subscription = current?.subscription
  async function refresh() {
    setRefreshing(true)
    try { await loadIndex(); if (selected) await loadDetail(selected) } finally { setRefreshing(false) }
  }
  async function afterSave(id: string) {
    setDetails(null)
    await loadIndex(); setSelected(id); await loadDetail(id)
  }
  async function save(event: FormEvent) {
    event.preventDefault()
    if (!draft || busy) return
    let payload: ReturnType<typeof commercialPayload>
    try { payload = commercialPayload(draft) } catch (error) { toast.error((error as Error).message); return }
    setBusy(true)
    try {
      const result = draft.id
        ? await updateSubscription(draft.id, { ...payload, version: draft.version! })
        : await createSubscription({ ...payload, ownerUserId: draft.ownerUserId.trim() })
      setDraft(null); toast.success("Información comercial guardada"); await afterSave(result.id)
    } catch (error) { toast.error(error instanceof Error ? error.message : "No se pudo guardar la suscripción") }
    finally { setBusy(false) }
  }
  async function savePlan(event: FormEvent) {
    event.preventDefault()
    if (!planDraft || busy) return
    setBusy(true)
    try {
      await updateSubscriptionCompanyPlan(planDraft.subscriptionId, planDraft.company, planDraft.planCode)
      const id = planDraft.subscriptionId; setPlanDraft(null); toast.success("Plan informativo actualizado"); await afterSave(id)
    } catch (error) { toast.error(error instanceof Error ? error.message : "No se pudo asignar el plan") }
    finally { setBusy(false) }
  }
  async function chooseCompanyAdmin() {
    if (!company) return
    setLoadingOwner(true)
    try {
      const admin = await getCompanyAdmin(company.id)
      setDraft(current => current && !current.id ? { ...current, ownerUserId: admin.id, ownerName: `${admin.name} · ${admin.email}` } : current)
    } catch (error) { toast.error(error instanceof Error ? error.message : "No se pudo consultar el administrador") }
    finally { setLoadingOwner(false) }
  }
  const planName = (code: PlanId) => currentIndex?.plans.find(p => p.code === code)?.name ?? code
  return <section aria-labelledby="subscription-manager-title" className="mb-8 min-w-0 space-y-5 border-y border-border py-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="subscription-manager-title" className="flex items-center gap-2 text-lg font-semibold"><WalletCards className="h-5 w-5 text-blue-600" />Suscripciones y consumo</h2><div className="flex flex-wrap gap-2"><Button variant="outline" size="icon" title="Actualizar suscripciones" aria-label="Actualizar suscripciones" disabled={refreshing || busy} onClick={() => void refresh()}><RefreshCw className="h-4 w-4" /></Button><Button variant="outline" size="sm" disabled={!subscription || busy} onClick={() => setHistoryOpen(true)}><History className="mr-2 h-4 w-4" />Historial</Button><Button size="sm" variant="outline" disabled={!subscription || busy} onClick={() => subscription && setDraft({ id: subscription.id, version: subscription.version, ownerUserId: subscription.owner.id, ownerName: `${subscription.owner.name} · ${subscription.owner.email}`, quantities: { ...subscription.quantities }, extraStorageGB: storageGBInput(subscription.extraStorageBytes) })}><Pencil className="mr-2 h-4 w-4" />Editar suscripción</Button><Button size="sm" disabled={!currentIndex || !!currentIndex.error || busy} onClick={() => setDraft({ ownerUserId: "", quantities: { PLAN_1: 0, PLAN_2: 0, PLAN_3: 0 }, extraStorageGB: "0" })}><Plus className="mr-2 h-4 w-4" />Registrar suscripción</Button></div></div>
    {!currentIndex && <p className="text-sm text-muted-foreground">Consultando suscripciones...</p>}
    {currentIndex?.error && <p role="alert" className="text-sm text-destructive">{currentIndex.error}</p>}
    {currentIndex && !currentIndex.error && <><div className="space-y-2"><Label htmlFor="subscription-client">Cliente / suscripción</Label><select id="subscription-client" className={selectClass} disabled={!currentIndex.items.length || busy} value={selected} onChange={e => setSelected(e.target.value)}>{!currentIndex.items.length && <option value="">Sin suscripciones registradas</option>}{currentIndex.items.map(item => <option key={item.id} value={item.id}>{item.owner.name} · {item.owner.email}</option>)}</select></div>
      {detailError && <p role="alert" className="text-sm text-destructive">{detailError}</p>}
      {selected && !current && !detailError && <p className="text-sm text-muted-foreground">Consultando empresas y consumo...</p>}
      {subscription && current && <><div className="grid gap-6 lg:grid-cols-2"><div className="space-y-4"><p className="break-all text-xs text-muted-foreground">Usuario titular: {subscription.owner.id}</p><div className="flex flex-wrap gap-x-6 gap-y-2 text-sm"><span>Empresas contratadas: <strong>{subscription.summary.contractedCompanies}</strong></span><span>Registradas: <strong>{subscription.summary.registeredCompanies}</strong></span></div><div className="flex flex-wrap gap-2">{currentIndex.plans.map(plan => <Badge key={plan.code} variant="secondary">{plan.name}: {subscription.quantities[plan.code]} · {plan.employeeLimit} empleados/empresa</Badge>)}</div></div><StorageConsumption usage={subscription.summary} /></div>
        {subscription.warnings.length > 0 && <ul role="status" className="space-y-1 border-l-2 border-amber-500 pl-3 text-sm text-amber-800">{subscription.warnings.map((warning, i) => <li key={`${warning.code}-${i}`}>{warning.message}</li>)}</ul>}
        <div className="overflow-x-auto"><table className="w-full text-left text-sm"><caption className="sr-only">Consumo por empresa de la suscripción</caption><thead className="border-y bg-secondary text-xs text-muted-foreground"><tr>{["Empresa", "Plan / estándares", "Empleados activos", "Inactivos", "Almacenamiento", ""].map((label, i) => <th key={i} className="whitespace-nowrap px-3 py-2 font-medium">{label}</th>)}</tr></thead><tbody>{current.companies.map(item => <tr key={item.companyId} className="border-b"><td className="min-w-44 px-3 py-3 font-medium">{item.name}<p className="text-xs font-normal text-muted-foreground">{item.status === "ACTIVE" ? "Activa" : "Inactiva"}</p></td><td className="whitespace-nowrap px-3 py-3">{item.planCode ? `${planName(item.planCode)} · ${item.standards ?? "—"}` : "Sin plan asociado"}</td><td className={`px-3 py-3 font-semibold ${item.employeeExcess > 0 ? "text-red-700" : "text-green-700"}`}>{item.activeEmployees}{item.employeeLimit !== null && ` / ${item.employeeLimit}`}</td><td className="px-3 py-3 text-muted-foreground">{item.inactiveEmployees}</td><td className="whitespace-nowrap px-3 py-3">{formatStorage(item.usedBytes)}</td><td className="px-3 py-3"><Button variant="ghost" size="icon" aria-label={`Asignar plan a ${item.name}`} title="Asignar plan" disabled={busy} onClick={() => setPlanDraft({ company: item, planCode: item.planCode, subscriptionId: subscription.id })}><Pencil className="h-4 w-4" /></Button></td></tr>)}</tbody></table>{!current.companies.length && <p className="py-5 text-center text-sm text-muted-foreground">No hay empresas vinculadas a este titular.</p>}</div>
      </>}
      <p className="text-xs text-muted-foreground">Límites informativos. No modifican empresas, módulos, permisos ni bloquean operaciones.</p>
    </>}
    <Dialog open={!!draft} onOpenChange={open => !busy && !open && setDraft(null)}><DialogContent className="flex max-h-[90dvh] flex-col overflow-hidden sm:max-w-3xl"><DialogHeader className="shrink-0 pr-6"><DialogTitle>{draft?.id ? "Editar suscripción" : "Registrar suscripción"}</DialogTitle><DialogDescription>Información comercial del titular. Los empleados y el consumo se calculan desde los registros de la empresa.</DialogDescription></DialogHeader>{draft && <form onSubmit={save} className="flex min-h-0 flex-1 flex-col gap-4"><div className="min-h-0 space-y-5 overflow-y-auto px-1 pb-2"><div className="space-y-2"><Label htmlFor="subscription-owner">Usuario titular</Label><Input id="subscription-owner" required readOnly={!!draft.id} value={draft.ownerUserId} placeholder="ID del usuario titular" onChange={e => setDraft({ ...draft, ownerUserId: e.target.value, ownerName: undefined })} /><p className="break-words text-sm text-muted-foreground">{draft.ownerName}</p>{!draft.id && company && <Button variant="outline" type="button" disabled={loadingOwner} className="h-auto whitespace-normal text-left" onClick={() => void chooseCompanyAdmin()}>Usar administrador de {company.name} como titular</Button>}</div><fieldset disabled={busy}><legend className="mb-3 text-sm font-semibold">Cantidades contratadas</legend><div className="grid gap-3 sm:grid-cols-4">{planIds.map(id => <div key={id} className="space-y-2"><Label htmlFor={`quantity-${id}`}>{planName(id)}</Label><Input id={`quantity-${id}`} type="number" min={0} step={1} required value={Number.isNaN(draft.quantities[id]) ? "" : draft.quantities[id]} onChange={e => setDraft({ ...draft, quantities: { ...draft.quantities, [id]: e.target.value === "" ? NaN : Number(e.target.value) } })} /></div>)}<div className="space-y-2"><Label htmlFor="extra-storage">Adicional (GB)</Label><Input id="extra-storage" type="number" min={0} step="any" required value={draft.extraStorageGB} onChange={e => setDraft({ ...draft, extraStorageGB: e.target.value })} /></div></div></fieldset></div><DialogFooter className="shrink-0 border-t pt-3"><Button type="button" variant="outline" disabled={busy} onClick={() => setDraft(null)}>Cancelar</Button><Button type="submit" disabled={busy || loadingOwner}><Save className="mr-2 h-4 w-4" />{busy ? "Guardando..." : "Guardar suscripción"}</Button></DialogFooter></form>}</DialogContent></Dialog>
    <Dialog open={!!planDraft} onOpenChange={open => !busy && !open && setPlanDraft(null)}><DialogContent><DialogHeader><DialogTitle>Plan de la empresa</DialogTitle><DialogDescription>{planDraft?.company.name}</DialogDescription></DialogHeader>{planDraft && <form onSubmit={savePlan} className="space-y-4"><Label htmlFor="company-plan">Plan informativo</Label><select id="company-plan" className={selectClass} value={planDraft.planCode ?? ""} disabled={busy} onChange={e => setPlanDraft({ ...planDraft, planCode: e.target.value ? e.target.value as PlanId : null })}><option value="">Sin plan asociado</option>{currentIndex?.plans.map(plan => <option key={plan.code} value={plan.code}>{plan.name} · {plan.employeeLimit} empleados</option>)}</select><DialogFooter><Button variant="outline" type="button" disabled={busy} onClick={() => setPlanDraft(null)}>Cancelar</Button><Button type="submit" disabled={busy}>Guardar plan</Button></DialogFooter></form>}</DialogContent></Dialog>
    <Dialog open={historyOpen} onOpenChange={setHistoryOpen}><DialogContent className="flex max-h-[90dvh] flex-col overflow-hidden sm:max-w-3xl"><DialogHeader><DialogTitle>Historial comercial</DialogTitle><DialogDescription>{subscription?.owner.name}</DialogDescription></DialogHeader><div className="min-h-0 space-y-4 overflow-y-auto">{current?.historyError ? <p role="alert" className="text-sm text-destructive">{current.historyError}</p> : current?.history.map(entry => <article key={entry.id} className="space-y-2 border-b pb-3 text-sm"><p className="font-medium">{entry.event === "CREATED" ? "Registro de suscripción" : entry.event === "UPDATED" ? "Actualización comercial" : entry.event === "PLAN_ASSIGNED" ? "Asignación de plan" : entry.event}</p><p className="text-xs text-muted-foreground">{formatCalculatedAt(entry.createdAt)} · Usuario: {entry.actorId}</p><dl className="grid gap-3 sm:grid-cols-2"><div><dt className="font-medium">Anterior</dt><dd className="break-words whitespace-pre-wrap text-xs">{JSON.stringify(entry.previousValue, null, 2) ?? "Sin valor previo"}</dd></div><div><dt className="font-medium">Actual</dt><dd className="break-words whitespace-pre-wrap text-xs">{JSON.stringify(entry.newValue, null, 2)}</dd></div></dl></article>)}{!current?.history.length && !current?.historyError && <p className="text-sm text-muted-foreground">Sin cambios registrados.</p>}</div></DialogContent></Dialog>
  </section>
}
