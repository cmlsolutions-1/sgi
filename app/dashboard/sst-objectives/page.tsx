"use client"

import { type FormEvent, useEffect, useMemo, useState } from "react"
import {
  CalendarDays,
  Download,
  Edit,
  ExternalLink,
  Eye,
  FileText,
  LayoutGrid,
  List,
  Loader2,
  MoreHorizontal,
  Plus,
  Search,
  Target,
  Trash2,
  Upload,
} from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { KpiStrip } from "@/components/dashboard/kpi-strip"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { DetailDialogHeading } from "@/components/ui/form-dialog-visuals"
import { SafeCloudFormDrawer, SafeCloudFormDrawerFrame } from "@/components/ui/safecloud-form-drawer"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { createSstPolicy, listSstPolicies } from "@/services/sstPolicyService"
import {
  createSstObjective,
  createSstObjectiveDiffusion,
  createSstObjectiveFollowUp,
  deleteSstObjective,
  downloadSstObjectiveDocument,
  getSstObjective,
  getSstObjectiveSummary,
  listSstObjectiveDiffusionDocuments,
  listSstObjectiveFollowUpDocuments,
  listSstObjectives,
  updateSstObjective,
  uploadSstObjectiveDiffusionDocument,
  uploadSstObjectiveFollowUpDocument,
} from "@/services/sstObjectiveService"
import type {
  SstObjective as SstObjectiveApi,
  SstObjectiveDiffusion,
  SstObjectiveDocument,
  SstObjectiveFollowUp,
  SstObjectiveStatus,
  SstObjectiveSummary,
  SstObjectiveType,
  UpsertSstObjectiveDto,
} from "@/types/manager/sst-objective"
import type { SstPolicy } from "@/types/manager/sst-policy"

type ViewMode = "cards" | "list"
type ObjectiveType = SstObjectiveType
type ObjectiveStatus = SstObjectiveStatus

type Policy = SstPolicy

type FollowUp = Omit<SstObjectiveFollowUp, "evidences"> & { evidences: SstObjectiveDocument[] }
type Diffusion = Omit<SstObjectiveDiffusion, "evidences"> & { evidences: SstObjectiveDocument[] }
type SstObjective = Omit<SstObjectiveApi, "followUps" | "diffusions"> & {
  followUps: FollowUp[]
  diffusions: Diffusion[]
}

type EvidencePreview = {
  document: SstObjectiveDocument
  url: string
  mimeType: string
}

type ObjectiveForm = {
  name: string
  year: string
  description: string
  type: ObjectiveType
  customType: string
  goal: string
  indicator: string
  measurementUnit: string
  expectedValue: string
  policyId: string
  trackingResponsible: string
  startDate: string
  endDate: string
  observations: string
}

type PolicyForm = {
  name: string
  description: string
}

type FollowUpForm = {
  date: string
  progress: string
  observations: string
  evidenceFile: File | null
  evidenceFileName: string
  evidenceDescription: string
}

type DiffusionForm = {
  medium: string
  date: string
  evidenceFile: File | null
  evidenceFileName: string
  evidenceDescription: string
}

const currentYear = new Date().getFullYear()

const objectiveTypeOptions: Array<{ value: ObjectiveType; label: string }> = [
  { value: "ACCIDENTALITY", label: "Accidentalidad" },
  { value: "TRAINING", label: "Capacitacion" },
  { value: "RISKS", label: "Riesgos" },
  { value: "PREVENTIVE_MEDICINE", label: "Medicina Preventiva" },
  { value: "INSPECTIONS", label: "Inspecciones" },
  { value: "EMERGENCIES", label: "Emergencias" },
  { value: "COPASST", label: "COPASST" },
  { value: "PPE", label: "EPP" },
  { value: "OTHER", label: "Otro" },
]

const emptyPolicyForm: PolicyForm = {
  name: "",
  description: "",
}

const emptyObjectiveForm: ObjectiveForm = {
  name: "",
  year: String(currentYear),
  description: "",
  type: "ACCIDENTALITY",
  customType: "",
  goal: "",
  indicator: "",
  measurementUnit: "%",
  expectedValue: "",
  policyId: "",
  trackingResponsible: "",
  startDate: "",
  endDate: "",
  observations: "",
}

const emptyFollowUpForm: FollowUpForm = {
  date: new Date().toISOString().slice(0, 10),
  evidenceFile: null,
  progress: "",
  observations: "",
  evidenceFileName: "",
  evidenceDescription: "",
}

const emptyDiffusionForm: DiffusionForm = {
  medium: "",
  date: new Date().toISOString().slice(0, 10),
  evidenceFile: null,
  evidenceFileName: "",
  evidenceDescription: "",
}

const objectiveFieldClassName =
  "h-10 border-slate-300 bg-white shadow-sm transition-colors hover:border-slate-400 focus-visible:border-primary focus-visible:ring-primary/20"

function normalizeNumber(value: string) {
  return value.replace(/\D/g, "")
}

function formatDate(value?: string | null) {
  if (!value) return "No registrada"
  return value.slice(0, 10)
}

function formatDateTime(value?: string | null) {
  if (!value) return "No registrada"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value

  return new Intl.DateTimeFormat("es-CO", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date)
}

function typeLabel(objective: Pick<SstObjective, "type" | "customType">) {
  if (objective.type === "OTHER") return objective.customType?.trim() || "Otro"
  return objectiveTypeOptions.find((option) => option.value === objective.type)?.label ?? objective.type
}

function getStatus(objective: SstObjective): ObjectiveStatus {
  return objective.status
}

function statusLabel(status: ObjectiveStatus) {
  if (status === "FULFILLED") return "Cumplido"
  if (status === "IN_PROGRESS") return "En ejecucion"
  return "Pendiente"
}

function statusClassName(status: ObjectiveStatus) {
  if (status === "FULFILLED") return "bg-accentActivd text-accentActivd-foreground border-transparent"
  if (status === "IN_PROGRESS") return "bg-blue-600 text-white border-transparent"
  return "bg-warning/10 text-warning border-warning/20"
}

function policyName(policies: Policy[], policyId: string) {
  return policies.find((policy) => policy.id === policyId)?.name ?? "Politica no relacionada"
}

function latestFollowUp(objective: SstObjective) {
  return [...objective.followUps].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0]
}

function InfoBlock({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 break-words text-sm font-medium text-foreground">{value}</p>
    </div>
  )
}

function Metric({ label, value, tone = "default" }: { label: string; value: number; tone?: "default" | "blue" | "green" | "amber" }) {
  const toneClasses =
    tone === "blue"
      ? "border-blue-200 bg-blue-50 text-blue-700"
      : tone === "green"
        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
        : tone === "amber"
          ? "border-amber-200 bg-amber-50 text-amber-700"
          : "border-slate-200 bg-slate-50 text-slate-800"

  return (
    <div className={`flex min-h-14 items-center gap-3 rounded-lg border px-3.5 py-2 ${toneClasses}`}>
      <span className="text-xl font-bold leading-none">{value}</span>
      <span className="text-xs font-medium text-slate-600">{label}</span>
    </div>
  )
}

function PolicyViewerDialog({ open, policies, onClose }: { open: boolean; policies: Policy[]; onClose: () => void }) {
  const [query, setQuery] = useState("")
  const [selectedId, setSelectedId] = useState("")
  const filtered = policies.filter(policy => `${policy.name} ${policy.description}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
  const selected = filtered.find(policy => policy.id === selectedId) ?? filtered[0]

  return <Dialog open={open} onOpenChange={nextOpen => !nextOpen && onClose()}>
    <DialogContent className="!flex h-[min(88dvh,760px)] w-[calc(100vw-1rem)] max-w-4xl flex-col gap-0 overflow-hidden bg-card p-0 sm:max-w-4xl">
      <DialogHeader className="shrink-0 border-b px-5 py-4 pr-12 sm:px-6">
        <DialogTitle className="flex items-center gap-2"><FileText className="h-5 w-5 text-blue-600" />Políticas SST</DialogTitle>
      </DialogHeader>
      <div className="grid min-h-0 flex-1 grid-rows-[minmax(150px,35%)_1fr] overflow-hidden md:grid-cols-[260px_minmax(0,1fr)] md:grid-rows-1">
        <aside aria-label="Lista de políticas SST" className="flex min-h-0 min-w-0 flex-col border-b md:border-b-0 md:border-r">
          <div className="p-4"><Label htmlFor="sst-policy-search" className="sr-only">Buscar política SST</Label><div className="relative"><Search aria-hidden="true" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input id="sst-policy-search" className="pl-9" placeholder="Buscar política..." value={query} onChange={event => setQuery(event.target.value)} /></div></div>
          <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 pb-3">{filtered.map(policy => <li key={policy.id}><button type="button" aria-pressed={selected?.id === policy.id} className={`w-full break-words rounded-md px-3 py-2.5 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${selected?.id === policy.id ? "bg-blue-50 text-blue-800" : "hover:bg-secondary"}`} onClick={() => setSelectedId(policy.id)}><span className="block font-medium">{policy.name}</span><span className="mt-1 block text-xs text-muted-foreground">{policy.status === "ACTIVE" ? "Activa" : "Inactiva"}</span></button></li>)}</ul>
          {!filtered.length && <p className="px-4 pb-4 text-sm text-muted-foreground">{policies.length ? "No hay políticas que coincidan con la búsqueda." : "Aún no hay políticas registradas."}</p>}
        </aside>
        <div className="min-h-0 min-w-0 overflow-y-auto p-5 sm:p-6">
          {selected ? <section aria-label="Contenido de la política" className="space-y-5">
            <div className="space-y-3"><Badge variant="outline" className={selected.status === "ACTIVE" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "text-muted-foreground"}>{selected.status === "ACTIVE" ? "Activa" : "Inactiva"}</Badge><h2 className="break-words text-xl font-semibold">{selected.name}</h2></div>
            <dl className="grid grid-cols-1 gap-3 border-y py-3 text-xs sm:grid-cols-2"><div><dt className="text-muted-foreground">Fecha de creación</dt><dd className="mt-1 font-medium">{formatDateTime(selected.createdAt)}</dd></div><div><dt className="text-muted-foreground">Última actualización</dt><dd className="mt-1 font-medium">{formatDateTime(selected.updatedAt)}</dd></div></dl>
            <div><h3 className="mb-2 text-sm font-semibold">Descripción</h3><p className="whitespace-pre-wrap break-words text-sm leading-7 text-foreground">{selected.description || "Sin descripción registrada."}</p></div>
          </section> : <p className="text-sm text-muted-foreground">No hay una política para visualizar.</p>}
        </div>
      </div>
      <DialogFooter className="shrink-0 border-t px-5 py-3 sm:px-6"><Button type="button" variant="outline" onClick={onClose}>Cerrar</Button></DialogFooter>
    </DialogContent>
  </Dialog>
}

function PolicyDialog({
  open,
  onClose,
  onSave,
}: {
  open: boolean
  onClose: () => void
  onSave: (form: PolicyForm) => Promise<void>
}) {
  const [form, setForm] = useState<PolicyForm>(emptyPolicyForm)
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!form.name.trim()) return toast.error("Ingresa el nombre de la politica SST")
    if (!form.description.trim()) return toast.error("Ingresa la descripcion de la politica")

    try {
      setSaving(true)
      await onSave(form)
      setForm(emptyPolicyForm)
      onClose()
    } catch {
      // El contenedor muestra el mensaje del backend y conserva los datos diligenciados.
    } finally {
      setSaving(false)
    }
  }

  return (
    <SafeCloudFormDrawer
      open={open}
      onOpenChange={(nextOpen) => !nextOpen && onClose()}
      title="Crear política SST"
      description="Crea primero la politica para poder relacionarla en los objetivos SST."
      formProps={{ onSubmit: submit }}
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button type="submit" disabled={saving}>{saving ? "Creando..." : "Crear política"}</Button>
        </>
      }
    >
        <div className="space-y-4">
          <Label className="grid gap-2">
            Nombre de la política
            <Input
              value={form.name}
              onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
              placeholder="Ej. Politica de Seguridad y Salud en el Trabajo"
              className={objectiveFieldClassName}
            />
          </Label>
          <Label className="grid gap-2">
            Descripción
            <Textarea
              value={form.description}
              onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
              rows={4}
              className="border-slate-300 bg-white shadow-sm focus-visible:ring-primary/20"
            />
          </Label>
        </div>
    </SafeCloudFormDrawer>
  )
}

function ObjectiveDialog({
  open,
  objective,
  policies,
  onClose,
  onSave,
}: {
  open: boolean
  objective: SstObjective | null
  policies: Policy[]
  onClose: () => void
  onSave: (form: ObjectiveForm, objectiveId?: string) => Promise<void>
}) {
  const [form, setForm] = useState<ObjectiveForm>(emptyObjectiveForm)
  const editing = Boolean(objective)

  useEffect(() => {
    if (!open) return

    setForm(
      objective
        ? {
            name: objective.name,
            year: String(objective.year),
            description: objective.description,
            type: objective.type,
            customType: objective.customType ?? "",
            goal: objective.goal,
            indicator: String(objective.indicator),
            measurementUnit: objective.measurementUnit,
            expectedValue: objective.expectedValue,
            policyId: objective.policyId,
            trackingResponsible: objective.trackingResponsible,
            startDate: objective.startDate,
            endDate: objective.endDate,
            observations: objective.observations,
          }
        : { ...emptyObjectiveForm, policyId: policies[0]?.id ?? "" },
    )
  }, [objective, open, policies])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const indicator = Number(form.indicator)
    const year = Number(form.year)

    if (policies.length === 0) return toast.error("Primero crea una politica SST")
    if (!form.name.trim()) return toast.error("Ingresa el nombre del objetivo")
    if (!Number.isInteger(year) || year < currentYear) return toast.error(`El año debe ser ${currentYear} o posterior`)
    if (!form.description.trim()) return toast.error("Ingresa la descripcion")
    if (form.type === "OTHER" && !form.customType.trim()) return toast.error("Escribe el tipo de objetivo")
    if (!form.goal.trim()) return toast.error("Ingresa la meta")
    if (!Number.isInteger(indicator) || indicator < 0 || indicator > 100) {
      return toast.error("El indicador debe estar entre 0 y 100")
    }
    if (!form.measurementUnit.trim()) return toast.error("Ingresa la unidad de medida")
    if (!form.expectedValue.trim()) return toast.error("Ingresa el valor esperado")
    if (!form.policyId) return toast.error("Relaciona una politica SST")
    if (!form.trackingResponsible.trim()) return toast.error("Ingresa el responsable del seguimiento")
    if (!form.startDate) return toast.error("Selecciona la fecha de inicio")
    if (!form.endDate) return toast.error("Selecciona la fecha fin")
    if (form.endDate < form.startDate) return toast.error("La fecha fin no puede ser anterior al inicio")

    try {
      await onSave(form, objective?.id)
      onClose()
    } catch {
      // El contenedor conserva el formulario abierto y muestra el error del backend.
    }
  }

  return (
    <SafeCloudFormDrawerFrame open={open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
        <DialogHeader className="shrink-0 border-b border-slate-200 bg-slate-50/70 px-5 py-4 pr-12 sm:px-6">
          <div className="flex items-start gap-3 text-left">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Target className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle>{editing ? "Editar objetivo SST" : "Nuevo objetivo SST"}</DialogTitle>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                Define el propósito, la forma de medirlo y quién realizará su seguimiento.
              </p>
            </div>
          </div>
        </DialogHeader>
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto bg-slate-50/40 px-4 py-5 sm:px-6">
            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="mb-4 flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-700">
                  <FileText className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-foreground">Información general</h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">Identifica el objetivo y explica claramente qué se desea alcanzar.</p>
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Label className="grid gap-2 sm:col-span-2">
                  <span>Nombre del objetivo <span className="text-destructive">*</span></span>
                  <Input
                    value={form.name}
                    onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                    placeholder="Ej. Reducir la accidentalidad laboral"
                    className={objectiveFieldClassName}
                  />
                </Label>
                <Label className="grid gap-2">
                  <span>Año o vigencia <span className="text-destructive">*</span></span>
                  <Input
                    type="number"
                    min={currentYear}
                    value={form.year}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, year: normalizeNumber(event.target.value).slice(0, 4) }))
                    }
                    className={objectiveFieldClassName}
                  />
                </Label>
                <div className="block">
                  <span className="mb-2 block text-sm font-medium text-foreground">Tipo <span className="text-destructive">*</span></span>
                  <Select
                    value={form.type}
                    onValueChange={(value) =>
                      setForm((current) => ({
                        ...current,
                        type: value as ObjectiveType,
                        customType: value === "OTHER" ? current.customType : "",
                      }))
                    }
                  >
                    <SelectTrigger className="h-10 w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                    {objectiveTypeOptions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                    ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              {form.type === "OTHER" && (
                <Label className="mt-4 grid gap-2">
                  Otro tipo
                  <Input
                    value={form.customType}
                    onChange={(event) => setForm((current) => ({ ...current, customType: event.target.value }))}
                    placeholder="Escribe el tipo de objetivo"
                    className={objectiveFieldClassName}
                  />
                </Label>
              )}
              <Label className="mt-4 grid gap-2">
                <span>Descripción <span className="text-destructive">*</span></span>
                <Textarea
                  value={form.description}
                  onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
                  rows={3}
                  className="border-slate-300 bg-white shadow-sm focus-visible:ring-primary/20"
                />
              </Label>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="mb-4 flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-cyan-50 text-cyan-700">
                  <Target className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-foreground">Meta e indicador</h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">Establece cómo se medirá el avance y cuál es el resultado esperado.</p>
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Label className="grid gap-2 sm:col-span-2">
                  Meta
                  <Input
                    value={form.goal}
                    onChange={(event) => setForm((current) => ({ ...current, goal: event.target.value }))}
                    placeholder="Ej. Alcanzar cumplimiento minimo del 90%"
                    className={objectiveFieldClassName}
                  />
                </Label>
                <Label className="grid gap-2">
                  Indicador (%)
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    value={form.indicator}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, indicator: normalizeNumber(event.target.value).slice(0, 3) }))
                    }
                    placeholder="0"
                    className={objectiveFieldClassName}
                  />
                </Label>
                <Label className="grid gap-2">
                  Unidad de medida
                  <Input
                    value={form.measurementUnit}
                    onChange={(event) => setForm((current) => ({ ...current, measurementUnit: event.target.value }))}
                    placeholder="%"
                    className={objectiveFieldClassName}
                  />
                </Label>
                <Label className="grid gap-2">
                  Valor esperado
                  <Input
                    value={form.expectedValue}
                    onChange={(event) => setForm((current) => ({ ...current, expectedValue: event.target.value }))}
                    placeholder="90%"
                    className={objectiveFieldClassName}
                  />
                </Label>
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="mb-4 flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                  <CalendarDays className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-foreground">Política y seguimiento</h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">Relaciona la política, asigna un responsable y define el periodo de ejecución.</p>
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="block sm:col-span-2">
                  <span className="mb-2 block text-sm font-medium text-foreground">Política SST relacionada</span>
                  <Select value={form.policyId} onValueChange={(value) => setForm((current) => ({ ...current, policyId: value }))}>
                    <SelectTrigger className="h-10 w-full"><SelectValue placeholder="Selecciona política" /></SelectTrigger>
                    <SelectContent>
                    {policies.map((policy) => (
                      <SelectItem key={policy.id} value={policy.id}>{policy.name}</SelectItem>
                    ))}
                    </SelectContent>
                  </Select>
                </div>
                <Label className="grid gap-2 sm:col-span-2">
                  Responsable del seguimiento
                  <Input
                    value={form.trackingResponsible}
                    onChange={(event) => setForm((current) => ({ ...current, trackingResponsible: event.target.value }))}
                    placeholder="Nombre o cargo responsable"
                    className={objectiveFieldClassName}
                  />
                </Label>
                <Label className="grid gap-2">
                  Fecha inicio
                  <Input
                    type="date"
                    value={form.startDate}
                    onChange={(event) => setForm((current) => ({ ...current, startDate: event.target.value }))}
                    className={objectiveFieldClassName}
                  />
                </Label>
                <Label className="grid gap-2">
                  Fecha fin
                  <Input
                    type="date"
                    min={form.startDate || undefined}
                    value={form.endDate}
                    onChange={(event) => setForm((current) => ({ ...current, endDate: event.target.value }))}
                    className={objectiveFieldClassName}
                  />
                </Label>
              </div>
              <Label className="mt-4 grid gap-2">
                Observaciones
                <Textarea
                  value={form.observations}
                  onChange={(event) => setForm((current) => ({ ...current, observations: event.target.value }))}
                  rows={3}
                  className="border-slate-300 bg-white shadow-sm focus-visible:ring-primary/20"
                />
              </Label>
            </section>
          </div>

          <DialogFooter className="shrink-0 border-t border-slate-200 bg-white px-4 py-4 sm:px-6">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" className="gap-2">
              <Target className="h-4 w-4" />
              {editing ? "Guardar cambios" : "Crear objetivo"}
            </Button>
          </DialogFooter>
        </form>
    </SafeCloudFormDrawerFrame>
  )
}

function FollowUpDialog({
  objective,
  lastProgress,
  onClose,
  onSave,
}: {
  objective: SstObjective | null
  lastProgress: number
  onClose: () => void
  onSave: (objective: SstObjective, form: FollowUpForm) => Promise<void>
}) {
  const [form, setForm] = useState<FollowUpForm>(emptyFollowUpForm)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!objective) return
    const progress = Number(form.progress)

    if (!form.date) return toast.error("Selecciona la fecha del seguimiento")
    if (!Number.isInteger(progress) || progress < 0 || progress > 100) return toast.error("El avance debe estar entre 0 y 100")
    if (progress < lastProgress) return toast.error("El avance no puede disminuir frente al seguimiento anterior")
    if (!form.observations.trim()) return toast.error("Ingresa las observaciones")

    try {
      await onSave(objective, form)
      setForm(emptyFollowUpForm)
      onClose()
    } catch {
      // El contenedor conserva el formulario abierto y muestra el error del backend.
    }
  }

  return (
    <SafeCloudFormDrawer
      open={Boolean(objective)}
      onOpenChange={(nextOpen) => !nextOpen && onClose()}
      title="Registrar seguimiento"
      description="Agrega avance, observaciones y evidencia hasta cumplir el objetivo."
      formProps={{ onSubmit: submit }}
      footer={<><Button type="button" variant="outline" onClick={onClose}>Cancelar</Button><Button type="submit">Guardar seguimiento</Button></>}
    >
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Label className="grid gap-2">
              Fecha
              <Input
                type="date"
                value={form.date}
                onChange={(event) => setForm((current) => ({ ...current, date: event.target.value }))}
              />
            </Label>
            <Label className="grid gap-2">
              Avance (%)
              <Input
                type="number"
                min={lastProgress}
                max={100}
                value={form.progress}
                onChange={(event) => setForm((current) => ({ ...current, progress: normalizeNumber(event.target.value).slice(0, 3) }))}
              />
            </Label>
          </div>
          <Label className="grid gap-2">
            Observaciones
            <Textarea
              value={form.observations}
              onChange={(event) => setForm((current) => ({ ...current, observations: event.target.value }))}
              rows={3}
            />
          </Label>
          <div className="grid gap-4 md:grid-cols-2">
            <Label className="grid gap-2">
              Evidencia
              <Input
                type="file"
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null
                  setForm((current) => ({ ...current, evidenceFile: file, evidenceFileName: file?.name ?? "" }))
                }}
              />
            </Label>
            <Label className="grid gap-2">
              Nombre evidencia
              <Input
                value={form.evidenceFileName}
                onChange={(event) => setForm((current) => ({ ...current, evidenceFileName: event.target.value }))}
                placeholder="Opcional"
              />
            </Label>
          </div>
          <Label className="grid gap-2">
            Descripción evidencia
            <Input
              value={form.evidenceDescription}
              onChange={(event) => setForm((current) => ({ ...current, evidenceDescription: event.target.value }))}
              placeholder="Opcional"
            />
          </Label>
        </div>
    </SafeCloudFormDrawer>
  )
}

function DiffusionDialog({
  objective,
  onClose,
  onSave,
}: {
  objective: SstObjective | null
  onClose: () => void
  onSave: (objective: SstObjective, form: DiffusionForm) => Promise<void>
}) {
  const [form, setForm] = useState<DiffusionForm>(emptyDiffusionForm)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!objective) return
    if (!form.medium.trim()) return toast.error("Ingresa el medio de difusión")
    if (!form.date) return toast.error("Selecciona la fecha de difusión")

    try {
      await onSave(objective, form)
      setForm(emptyDiffusionForm)
      onClose()
    } catch {
      // El contenedor conserva el formulario abierto y muestra el error del backend.
    }
  }

  return (
    <SafeCloudFormDrawer
      open={Boolean(objective)}
      onOpenChange={(nextOpen) => !nextOpen && onClose()}
      title="Registrar difusión"
      description="Registra cómo se difundió la política u objetivo SST."
      formProps={{ onSubmit: submit }}
      footer={<><Button type="button" variant="outline" onClick={onClose}>Cancelar</Button><Button type="submit">Guardar difusión</Button></>}
    >
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Label className="grid gap-2">
              Medio de difusión
              <Input
                value={form.medium}
                onChange={(event) => setForm((current) => ({ ...current, medium: event.target.value }))}
                placeholder="Correo, cartelera, induccion, reunion"
              />
            </Label>
            <Label className="grid gap-2">
              Fecha
              <Input
                type="date"
                value={form.date}
                onChange={(event) => setForm((current) => ({ ...current, date: event.target.value }))}
              />
            </Label>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <Label className="grid gap-2">
              Evidencia
              <Input
                type="file"
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null
                  setForm((current) => ({ ...current, evidenceFile: file, evidenceFileName: file?.name ?? "" }))
                }}
              />
            </Label>
            <Label className="grid gap-2">
              Nombre evidencia
              <Input
                value={form.evidenceFileName}
                onChange={(event) => setForm((current) => ({ ...current, evidenceFileName: event.target.value }))}
                placeholder="Opcional"
              />
            </Label>
          </div>
          <Label className="grid gap-2">
            Descripción evidencia
            <Input
              value={form.evidenceDescription}
              onChange={(event) => setForm((current) => ({ ...current, evidenceDescription: event.target.value }))}
              placeholder="Opcional"
            />
          </Label>
        </div>
    </SafeCloudFormDrawer>
  )
}

function DetailDialog({
  objective,
  policies,
  onClose,
  onPreviewEvidence,
  onDownloadEvidence,
  previewLoadingId,
}: {
  objective: SstObjective | null
  policies: Policy[]
  onClose: () => void
  onPreviewEvidence: (evidence: SstObjectiveDocument) => void
  onDownloadEvidence: (evidence: SstObjectiveDocument) => void
  previewLoadingId: string | null
}) {
  if (!objective) return null
  const status = getStatus(objective)

  return (
    <Dialog open={Boolean(objective)} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <DialogContent className="record-detail-dialog max-w-6xl sm:max-w-6xl">
        <DialogHeader className="shrink-0 border-b border-border px-6 py-4 pr-12">
          <DetailDialogHeading icon="details" tone="blue" title="Detalle del objetivo SST" description="Consulta política relacionada, seguimiento, difusión y evidencias." badge={<Badge variant="outline" className={statusClassName(status)}>{statusLabel(status)}</Badge>} />
        </DialogHeader>
        <div className="record-detail-body space-y-5">
          <div className="grid gap-4 md:grid-cols-4">
            <InfoBlock label="Objetivo" value={objective.name} />
            <InfoBlock label="Vigencia" value={String(objective.year)} />
            <InfoBlock label="Tipo" value={typeLabel(objective)} />
            <div className="rounded-md bg-secondary p-3">
              <p className="text-xs font-medium uppercase text-muted-foreground">Estado</p>
              <Badge variant="outline" className={`mt-2 ${statusClassName(status)}`}>
                {statusLabel(status)}
              </Badge>
            </div>
          </div>

          <section className="rounded-md border border-border p-4">
            <h3 className="mb-2 text-sm font-semibold text-foreground">Descripción</h3>
            <p className="text-sm text-muted-foreground">{objective.description}</p>
            <p className="mt-3 text-sm text-muted-foreground">
              Política SST relacionada: <span className="font-medium text-foreground">{policyName(policies, objective.policyId)}</span>
            </p>
          </section>

          <section className="rounded-md border border-border p-4">
            <h3 className="mb-3 text-sm font-semibold text-foreground">Meta e indicador</h3>
            <div className="grid gap-4 md:grid-cols-4">
              <InfoBlock label="Meta" value={objective.goal} />
              <InfoBlock label="Indicador" value={`${objective.indicator}%`} />
              <InfoBlock label="Unidad" value={objective.measurementUnit} />
              <InfoBlock label="Valor esperado" value={objective.expectedValue} />
            </div>
          </section>

          <section className="rounded-md border border-border p-4">
            <h3 className="mb-3 text-sm font-semibold text-foreground">Seguimiento</h3>
            {objective.followUps.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aun no hay seguimientos registrados.</p>
            ) : (
              <div className="space-y-3">
                {objective.followUps.map((followUp) => (
                  <div key={followUp.id} className="rounded-md bg-secondary p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium text-foreground">{formatDate(followUp.date)}</p>
                      <Badge variant="outline">{followUp.progress}%</Badge>
                    </div>
                    <p className="mt-2 text-sm text-muted-foreground">{followUp.observations}</p>
                    {followUp.evidences.map((evidence) => (
                      <div
                        key={evidence.id}
                        className="mt-3 flex flex-col gap-3 rounded-md border border-border bg-card px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <FileText className="h-4 w-4 shrink-0 text-primary" />
                          <span className="truncate text-sm font-medium text-foreground">{evidence.originalName}</span>
                        </div>
                        <div className="flex shrink-0 flex-wrap gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="gap-2"
                            disabled={previewLoadingId === evidence.id}
                            onClick={() => onPreviewEvidence(evidence)}
                          >
                            {previewLoadingId === evidence.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Eye className="h-4 w-4" />
                            )}
                            {previewLoadingId === evidence.id ? "Cargando" : "Ver"}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="gap-2"
                            onClick={() => onDownloadEvidence(evidence)}
                          >
                            <Download className="h-4 w-4" />
                            Descargar
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-md border border-border p-4">
            <h3 className="mb-3 text-sm font-semibold text-foreground">Difusión</h3>
            {objective.diffusions.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aun no hay difusiones registradas.</p>
            ) : (
              <div className="space-y-3">
                {objective.diffusions.map((diffusion) => (
                  <div key={diffusion.id} className="rounded-md bg-secondary p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium text-foreground">{diffusion.medium}</p>
                      <p className="text-sm text-muted-foreground">{formatDate(diffusion.date)}</p>
                    </div>
                    {diffusion.evidences.map((evidence) => (
                      <div
                        key={evidence.id}
                        className="mt-3 flex flex-col gap-3 rounded-md border border-border bg-card px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <FileText className="h-4 w-4 shrink-0 text-primary" />
                          <span className="truncate text-sm font-medium text-foreground">{evidence.originalName}</span>
                        </div>
                        <div className="flex shrink-0 flex-wrap gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="gap-2"
                            disabled={previewLoadingId === evidence.id}
                            onClick={() => onPreviewEvidence(evidence)}
                          >
                            {previewLoadingId === evidence.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Eye className="h-4 w-4" />
                            )}
                            {previewLoadingId === evidence.id ? "Cargando" : "Ver"}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="gap-2"
                            onClick={() => onDownloadEvidence(evidence)}
                          >
                            <Download className="h-4 w-4" />
                            Descargar
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
        <DialogFooter className="shrink-0 border-t border-border bg-card px-6 py-4">
          <Button type="button" onClick={onClose}>
            Cerrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default function SstObjectivesPage() {
  const [policies, setPolicies] = useState<Policy[]>([])
  const [objectives, setObjectives] = useState<SstObjective[]>([])
  const [summary, setSummary] = useState<SstObjectiveSummary>({
    policies: 0,
    total: 0,
    pending: 0,
    inProgress: 0,
    fulfilled: 0,
  })
  const [search, setSearch] = useState("")
  const [typeFilter, setTypeFilter] = useState<ObjectiveType | "all">("all")
  const [statusFilter, setStatusFilter] = useState<ObjectiveStatus | "all">("all")
  const [viewMode, setViewMode] = useState<ViewMode>("list")
  const [policyOpen, setPolicyOpen] = useState(false)
  const [policiesViewOpen, setPoliciesViewOpen] = useState(false)
  const [objectiveOpen, setObjectiveOpen] = useState(false)
  const [editingObjective, setEditingObjective] = useState<SstObjective | null>(null)
  const [followUpObjective, setFollowUpObjective] = useState<SstObjective | null>(null)
  const [diffusionObjective, setDiffusionObjective] = useState<SstObjective | null>(null)
  const [detailObjective, setDetailObjective] = useState<SstObjective | null>(null)
  const [evidencePreview, setEvidencePreview] = useState<EvidencePreview | null>(null)
  const [previewLoadingId, setPreviewLoadingId] = useState<string | null>(null)

  function normalizeObjective(objective: SstObjectiveApi): SstObjective {
    return {
      ...objective,
      followUps: (objective.followUps ?? []).map((followUp) => ({ ...followUp, evidences: followUp.evidences ?? [] })),
      diffusions: (objective.diffusions ?? []).map((diffusion) => ({ ...diffusion, evidences: diffusion.evidences ?? [] })),
    }
  }

  async function loadData() {
    try {
      const [objectiveData, summaryData, policyData] = await Promise.all([
        listSstObjectives({ limit: 100 }),
        getSstObjectiveSummary(),
        listSstPolicies({ limit: 100 }),
      ])
      setObjectives(objectiveData.items.map(normalizeObjective))
      setSummary(summaryData)
      setPolicies(policyData.items)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudieron cargar los objetivos SST")
    }
  }

  useEffect(() => {
    void loadData()
  }, [])

  useEffect(() => {
    return () => {
      if (evidencePreview?.url) URL.revokeObjectURL(evidencePreview.url)
    }
  }, [evidencePreview?.url])

  const filteredObjectives = useMemo(() => {
    const query = search.trim().toLowerCase()

    return objectives.filter((objective) => {
      const status = getStatus(objective)
      const matchesSearch =
        !query ||
        objective.name.toLowerCase().includes(query) ||
        objective.description.toLowerCase().includes(query) ||
        typeLabel(objective).toLowerCase().includes(query) ||
        policyName(policies, objective.policyId).toLowerCase().includes(query) ||
        objective.trackingResponsible.toLowerCase().includes(query)
      const matchesType = typeFilter === "all" || objective.type === typeFilter
      const matchesStatus = statusFilter === "all" || status === statusFilter

      return matchesSearch && matchesType && matchesStatus
    })
  }, [objectives, policies, search, statusFilter, typeFilter])

  async function savePolicy(form: PolicyForm) {
    try {
      await createSstPolicy({
        name: form.name.trim(),
        description: form.description.trim(),
      })
      toast.success("Politica SST creada")
      await loadData()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo crear la politica SST")
      throw error
    }
  }

  async function saveObjective(form: ObjectiveForm, objectiveId?: string) {
    const payload: UpsertSstObjectiveDto = {
      name: form.name.trim(),
      year: Number(form.year),
      description: form.description.trim(),
      type: form.type,
      customType: form.type === "OTHER" ? form.customType.trim() : undefined,
      goal: form.goal.trim(),
      indicator: Number(form.indicator),
      measurementUnit: form.measurementUnit.trim(),
      expectedValue: form.expectedValue.trim(),
      policyId: form.policyId,
      trackingResponsible: form.trackingResponsible.trim(),
      startDate: form.startDate,
      endDate: form.endDate,
      observations: form.observations.trim(),
    }

    try {
      if (objectiveId) {
        await updateSstObjective(objectiveId, payload)
        toast.success("Objetivo SST actualizado")
      } else {
        await createSstObjective(payload)
        toast.success("Objetivo SST creado")
      }
      await loadData()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo guardar el objetivo SST")
      throw error
    }
  }

  async function openDetail(objective: SstObjective) {
    setDetailObjective(objective)
    try {
      const detail = normalizeObjective(await getSstObjective(objective.id))
      const followUps = await Promise.all(
        detail.followUps.map(async (followUp) => ({
          ...followUp,
          evidences: await listSstObjectiveFollowUpDocuments(detail.id, followUp.id),
        })),
      )
      const diffusions = await Promise.all(
        detail.diffusions.map(async (diffusion) => ({
          ...diffusion,
          evidences: await listSstObjectiveDiffusionDocuments(detail.id, diffusion.id),
        })),
      )
      setDetailObjective({ ...detail, followUps, diffusions })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo cargar el detalle del objetivo")
    }
  }

  async function saveFollowUp(objective: SstObjective, form: FollowUpForm) {
    try {
      const followUp = await createSstObjectiveFollowUp(objective.id, {
        date: form.date,
        progress: Number(form.progress),
        observations: form.observations.trim(),
      })
      if (form.evidenceFile) {
        await uploadSstObjectiveFollowUpDocument(objective.id, followUp.id, {
          file: form.evidenceFile,
          isConfirmed: true,
          description: form.evidenceDescription,
        })
      }
      await loadData()
      if (detailObjective?.id === objective.id) await openDetail(objective)
      toast.success(followUp.progress >= 100 ? "Objetivo cumplido" : "Seguimiento registrado")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo registrar el seguimiento")
      throw error
    }
  }

  async function saveDiffusion(objective: SstObjective, form: DiffusionForm) {
    try {
      const diffusion = await createSstObjectiveDiffusion(objective.id, {
        medium: form.medium.trim(),
        date: form.date,
      })
      if (form.evidenceFile) {
        await uploadSstObjectiveDiffusionDocument(objective.id, diffusion.id, {
          file: form.evidenceFile,
          isConfirmed: true,
          description: form.evidenceDescription,
        })
      }
      await loadData()
      if (detailObjective?.id === objective.id) await openDetail(objective)
      toast.success("Difusion registrada")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo registrar la difusion")
      throw error
    }
  }

  async function downloadEvidence(evidence: SstObjectiveDocument) {
    try {
      const blob = await downloadSstObjectiveDocument(evidence.downloadUrl)
      const url = URL.createObjectURL(blob)
      const link = document.createElement("a")
      link.href = url
      link.download = evidence.originalName || "evidencia-objetivo-sst"
      link.click()
      URL.revokeObjectURL(url)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo descargar la evidencia")
    }
  }

  async function previewEvidence(evidence: SstObjectiveDocument) {
    if (!evidence.downloadUrl) return toast.error("La evidencia no tiene un archivo disponible")

    setPreviewLoadingId(evidence.id)
    try {
      const blob = await downloadSstObjectiveDocument(evidence.downloadUrl)
      const url = URL.createObjectURL(blob)
      setEvidencePreview((current) => {
        if (current?.url) URL.revokeObjectURL(current.url)
        return {
          document: evidence,
          url,
          mimeType: blob.type || evidence.mimeType || "application/octet-stream",
        }
      })
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo previsualizar la evidencia")
    } finally {
      setPreviewLoadingId(null)
    }
  }

  function closeEvidencePreview() {
    setEvidencePreview((current) => {
      if (current?.url) URL.revokeObjectURL(current.url)
      return null
    })
  }

  async function removeObjective(objective: SstObjective) {
    if (!window.confirm(`¿Eliminar el objetivo ${objective.name}?`)) return
    try {
      await deleteSstObjective(objective.id)
      await loadData()
      toast.success("Objetivo SST eliminado")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo eliminar el objetivo SST")
    }
  }

  return (
    <main className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Objetivos SST</h1>
          <p className="text-muted-foreground">
            Crea politicas, relaciona objetivos y registra seguimientos hasta su cumplimiento.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" className="gap-2" onClick={() => setPoliciesViewOpen(true)}>
            <Eye className="h-4 w-4" />Ver políticas
          </Button>
          <Button type="button" variant="outline" className="gap-2" onClick={() => setPolicyOpen(true)}>
            <Plus className="h-4 w-4" />
            Crear política
          </Button>
          <Button
            type="button"
            className="gap-2"
            onClick={() => {
              if (!policies.some((policy) => policy.status === "ACTIVE")) {
                toast.error("Primero crea una politica SST")
                return
              }
              setEditingObjective(null)
              setObjectiveOpen(true)
            }}
          >
            <Target className="h-4 w-4" />
            Nuevo objetivo
          </Button>
        </div>
      </div>

      <KpiStrip items={[
        { title: "Políticas", value: summary.policies, description: "Políticas SST registradas", icon: "document", tone: "slate" },
        { title: "Objetivos", value: summary.total, description: "Objetivos definidos", icon: "objective", tone: "blue" },
        { title: "Pendientes", value: summary.pending, description: "Aún sin iniciar", icon: "pending", tone: "amber" },
        { title: "En ejecución", value: summary.inProgress, description: "Con seguimiento activo", icon: "progress", tone: "cyan" },
        { title: "Cumplidos", value: summary.fulfilled, description: "Objetivos alcanzados", icon: "completed", tone: "green" },
      ]} />

      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-foreground">Buscar y filtrar</h2>
            <p className="text-xs text-muted-foreground">Consulta objetivos por nombre, política, responsable, tipo o estado.</p>
          </div>
          <div className="grid gap-3 lg:grid-cols-[minmax(220px,1fr)_220px_190px]">
          <Label className="grid gap-2">
            Buscar
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className={`${objectiveFieldClassName} pl-9`}
                placeholder="Objetivo, política, responsable o tipo"
              />
            </div>
          </Label>
          <label className="block">
            <span className="mb-2 block text-sm font-medium text-foreground">Tipo</span>
            <select
              value={typeFilter}
              onChange={(event) => setTypeFilter(event.target.value as ObjectiveType | "all")}
              className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm transition-colors hover:border-slate-400 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              <option value="all">Todos</option>
              {objectiveTypeOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-2 block text-sm font-medium text-foreground">Estado</span>
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as ObjectiveStatus | "all")}
              className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm transition-colors hover:border-slate-400 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              <option value="all">Todos</option>
              <option value="PENDING">Pendiente</option>
              <option value="IN_PROGRESS">En ejecución</option>
              <option value="FULFILLED">Cumplido</option>
            </select>
          </label>
          </div>
      </section>

      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-foreground">Lista de objetivos SST</h2>
            <p className="text-sm text-muted-foreground">{filteredObjectives.length} registros encontrados</p>
          </div>
          <div className="inline-flex w-fit rounded-md border border-border bg-secondary p-1">
            <Button
              type="button"
              size="sm"
              variant={viewMode === "cards" ? "default" : "ghost"}
              className="h-8 gap-2"
              onClick={() => setViewMode("cards")}
            >
              <LayoutGrid className="h-4 w-4" />
              Tarjetas
            </Button>
            <Button
              type="button"
              size="sm"
              variant={viewMode === "list" ? "default" : "ghost"}
              className="h-8 gap-2"
              onClick={() => setViewMode("list")}
            >
              <List className="h-4 w-4" />
              Lista
            </Button>
          </div>
        </div>

        {filteredObjectives.length === 0 ? (
          <Card>
            <CardContent className="p-6 text-sm text-muted-foreground">
              No hay objetivos SST que coincidan con los filtros actuales.
            </CardContent>
          </Card>
        ) : viewMode === "cards" ? (
          <div className="grid gap-4 xl:grid-cols-2">
            {filteredObjectives.map((objective) => {
              const status = getStatus(objective)

              return (
                <Card key={objective.id} className="border-border bg-card">
                  <CardContent className="space-y-4 p-5">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold text-foreground">{objective.name}</h3>
                          <Badge variant="outline" className={statusClassName(status)}>
                            {statusLabel(status)}
                          </Badge>
                        </div>
                        <p className="mt-1 text-sm text-muted-foreground">{typeLabel(objective)} · {objective.year}</p>
                      </div>
                      <Button type="button" variant="outline" size="sm" className="gap-2" onClick={() => void openDetail(objective)}>
                        <Eye className="h-4 w-4" />
                        Ver
                      </Button>
                    </div>
                    <p className="line-clamp-2 text-sm text-muted-foreground">{objective.description}</p>
                    <div className="grid gap-2 text-sm text-muted-foreground md:grid-cols-2">
                      <p className="flex items-center gap-2"><Target className="h-4 w-4" />Indicador: {objective.indicator}%</p>
                      <p className="flex items-center gap-2"><CalendarDays className="h-4 w-4" />Fin: {formatDate(objective.endDate)}</p>
                      <p className="flex items-center gap-2"><FileText className="h-4 w-4" />{objective.followUpsCount} seguimientos</p>
                      <p className="flex items-center gap-2"><Upload className="h-4 w-4" />{objective.diffusionsCount} difusiones</p>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-md border border-border bg-card">
            <table className="w-full min-w-[1320px] text-sm">
              <thead className="border-b border-border bg-secondary text-left text-xs font-medium uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Objetivo</th>
                  <th className="px-4 py-3 font-medium">Vigencia</th>
                  <th className="px-4 py-3 font-medium">Tipo</th>
                  <th className="px-4 py-3 font-medium">Indicador</th>
                  <th className="px-4 py-3 font-medium">Valor esperado</th>
                  <th className="px-4 py-3 font-medium">Política</th>
                  <th className="px-4 py-3 font-medium">Responsable</th>
                  <th className="px-4 py-3 font-medium">Fechas</th>
                  <th className="px-4 py-3 font-medium">Estado</th>
                  <th className="px-4 py-3 text-right font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredObjectives.map((objective) => {
                  const status = getStatus(objective)
                  const last = latestFollowUp(objective)

                  return (
                    <tr key={objective.id} className="align-middle">
                      <td className="px-4 py-3">
                        <p className="max-w-[260px] truncate font-medium text-foreground">{objective.name}</p>
                        <p className="max-w-[260px] truncate text-muted-foreground">{objective.goal}</p>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{objective.year}</td>
                      <td className="px-4 py-3 text-muted-foreground">{typeLabel(objective)}</td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-foreground">{objective.indicator}%</p>
                        <p className="text-muted-foreground">Ultimo: {last ? formatDate(last.date) : "Sin seguimiento"}</p>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{objective.expectedValue}</td>
                      <td className="px-4 py-3">
                        <p className="max-w-[210px] truncate text-muted-foreground">{policyName(policies, objective.policyId)}</p>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{objective.trackingResponsible}</td>
                      <td className="px-4 py-3 text-muted-foreground">
                        <p>Inicio: {formatDate(objective.startDate)}</p>
                        <p>Fin: {formatDate(objective.endDate)}</p>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="outline" className={statusClassName(status)}>
                          {statusLabel(status)}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button type="button" variant="ghost" size="icon" aria-label="Abrir acciones">
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-56">
                            <DropdownMenuItem onSelect={() => void openDetail(objective)}>
                              <Eye className="h-4 w-4" />
                              Ver detalle
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onSelect={() => {
                                setEditingObjective(objective)
                                setObjectiveOpen(true)
                              }}
                            >
                              <Edit className="h-4 w-4" />
                              Editar
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => setFollowUpObjective(objective)}>
                              <Plus className="h-4 w-4" />
                              Registrar seguimiento
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => setDiffusionObjective(objective)}>
                              <Upload className="h-4 w-4" />
                              Registrar difusión
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => void removeObjective(objective)}>
                              <Trash2 className="h-4 w-4" />
                              Eliminar
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ObjectiveDialog
        open={objectiveOpen}
        objective={editingObjective}
        policies={policies.filter((policy) => policy.status === "ACTIVE")}
        onClose={() => {
          setObjectiveOpen(false)
          setEditingObjective(null)
        }}
        onSave={saveObjective}
      />
      <PolicyViewerDialog open={policiesViewOpen} policies={policies} onClose={() => setPoliciesViewOpen(false)} />
      <PolicyDialog
        open={policyOpen}
        onClose={() => setPolicyOpen(false)}
        onSave={savePolicy}
      />
      <FollowUpDialog
        objective={followUpObjective}
        lastProgress={followUpObjective?.indicator ?? 0}
        onClose={() => setFollowUpObjective(null)}
        onSave={saveFollowUp}
      />
      <DiffusionDialog
        objective={diffusionObjective}
        onClose={() => setDiffusionObjective(null)}
        onSave={saveDiffusion}
      />
      <DetailDialog
        objective={detailObjective}
        policies={policies}
        onClose={() => setDetailObjective(null)}
        onPreviewEvidence={(evidence) => void previewEvidence(evidence)}
        onDownloadEvidence={downloadEvidence}
        previewLoadingId={previewLoadingId}
      />
      <Dialog open={Boolean(evidencePreview)} onOpenChange={(open) => !open && closeEvidencePreview()}>
        <DialogContent className="!flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-1rem)] max-w-5xl flex-col gap-0 overflow-hidden bg-card p-0 sm:max-w-5xl">
          <DialogHeader className="shrink-0 border-b border-border px-6 py-4 pr-12">
            <DialogTitle className="truncate">
              {evidencePreview?.document.originalName || "Vista previa de evidencia"}
            </DialogTitle>
            <p className="text-sm text-muted-foreground">
              Evidencia registrada en el seguimiento o la difusión del objetivo SST.
            </p>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-auto bg-muted/30 p-4">
            {evidencePreview?.mimeType.startsWith("image/") ? (
              <div className="flex min-h-[24rem] items-center justify-center rounded-md border border-border bg-card p-3">
                <img
                  src={evidencePreview.url}
                  alt={evidencePreview.document.originalName || "Evidencia del objetivo SST"}
                  className="max-h-[70dvh] max-w-full object-contain"
                />
              </div>
            ) : evidencePreview?.mimeType.startsWith("application/pdf") ? (
              <iframe
                src={evidencePreview.url}
                title={evidencePreview.document.originalName || "Evidencia del objetivo SST"}
                className="h-[70dvh] min-h-[28rem] w-full rounded-md border border-border bg-white"
              />
            ) : evidencePreview ? (
              <div className="flex min-h-[24rem] flex-col items-center justify-center rounded-md border border-dashed border-border bg-card p-6 text-center">
                <FileText className="h-12 w-12 text-muted-foreground" />
                <p className="mt-3 text-sm font-medium text-foreground">Vista previa no disponible</p>
                <p className="mt-1 max-w-md text-sm text-muted-foreground">
                  Este formato no puede mostrarse dentro del aplicativo. Puedes abrirlo en una pestaña nueva o descargarlo.
                </p>
              </div>
            ) : null}
          </div>
          <DialogFooter className="shrink-0 border-t border-border bg-card px-6 py-4">
            {evidencePreview ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  className="gap-2"
                  onClick={() => window.open(evidencePreview.url, "_blank", "noopener,noreferrer")}
                >
                  <ExternalLink className="h-4 w-4" />
                  Abrir en pestaña
                </Button>
                <Button
                  type="button"
                  className="gap-2"
                  onClick={() => void downloadEvidence(evidencePreview.document)}
                >
                  <Download className="h-4 w-4" />
                  Descargar
                </Button>
              </>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  )
}
