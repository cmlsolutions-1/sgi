"use client"

import { type FormEvent, useEffect, useMemo, useState } from "react"
import { AlertTriangle, CheckCircle2, ClipboardList, Download, ExternalLink, Eye, FileText, Loader2, MoreHorizontal, Plus, Search, Trash2, Upload } from "lucide-react"
import { toast } from "sonner"
import { downloadCorporatePdfBlob } from "@/lib/pdf/safecloud-corporate-pdf"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { KpiStrip } from "@/components/dashboard/kpi-strip"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { DetailDialogHeading } from "@/components/ui/form-dialog-visuals"
import { Textarea } from "@/components/ui/textarea"
import {
  createInitialEvaluation, deleteInitialEvaluationDocument, downloadInitialEvaluationDocument,
  downloadInitialEvaluationPdf, getInitialEvaluation, getInitialEvaluationSummary,
  listInitialEvaluationDocuments, listInitialEvaluationFindings, listInitialEvaluations,
  listInitialEvaluationStandardItems, updateInitialEvaluation, uploadInitialEvaluationDocument,
} from "@/services/initialEvaluationService"
import type {
  InitialEvaluation, InitialEvaluationCompliance as Compliance, InitialEvaluationDetail,
  InitialEvaluationDocument, InitialEvaluationFinding, InitialEvaluationStandardItem as StandardItem,
  InitialEvaluationSummary, UpsertInitialEvaluationDto,
} from "@/types/manager/initial-evaluation"

type Answer = { compliance: Compliance | ""; observation: string }
type EvaluationForm = { name: string; year: string; date: string; company: string; responsible: string; observations: string }
type Preview = { document: InitialEvaluationDocument; url: string; mimeType: string }
const currentYear = new Date().getFullYear()
const emptyForm: EvaluationForm = { name: "", year: String(currentYear), date: new Date().toISOString().slice(0, 10), company: "", responsible: "", observations: "" }
const emptySummary: InitialEvaluationSummary = { evaluations: 0, latestEvaluationId: null, latestScore: 0, latestTotalPossible: 0, latestCompliancePercentage: 0, latestFindings: 0, byCycle: [] }
const evaluationFieldClassName = "h-10 border-slate-300 bg-white shadow-sm transition-colors hover:border-slate-400 focus-visible:border-primary focus-visible:ring-primary/20"

const formatNumber = (value: number) => new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 }).format(value)
const formatDate = (value?: string | null) => value?.slice(0, 10) || "No registrada"
function fileSize(size: number) { return size < 1024 ? `${size} B` : size < 1048576 ? `${(size / 1024).toFixed(1)} KB` : `${(size / 1048576).toFixed(1)} MB` }
function statusLabel(status: InitialEvaluation["status"]) { return status === "COMPLETED" ? "Completada" : status === "SIGNED" ? "Firmada" : status === "INACTIVE" ? "Inactiva" : "Borrador" }
function isCompliance(value: unknown): value is Compliance { return value === "COMPLIES" || value === "DOES_NOT_COMPLY" || value === "NOT_APPLICABLE" }
function defaultAnswers(items: StandardItem[]): Record<string, Answer> { return Object.fromEntries(items.map((item) => [item.id, { compliance: "", observation: "" }])) }
function normalizeStandardItems(catalog: StandardItem[]): StandardItem[] {
  const seenIds = new Set<string>()
  const seenCodes = new Set<string>()

  return catalog
    .filter((item) => {
      if (!item.id || !item.code || seenIds.has(item.id) || seenCodes.has(item.code)) return false
      seenIds.add(item.id)
      seenCodes.add(item.code)
      return true
    })
    .sort((a, b) => a.order - b.order)
}
function answersFromDetail(detail: InitialEvaluationDetail, items: StandardItem[]) {
  const answers = defaultAnswers(items)
  detail.answers.forEach((answer) => { answers[answer.standardItemId] = { compliance: isCompliance(answer.compliance) ? answer.compliance : "", observation: answer.observation ?? "" } })
  return answers
}

function InfoBlock({ label, value }: { label: string; value: string }) {
  return <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3"><p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p><p className="mt-1 break-words text-sm font-medium">{value}</p></div>
}
function Metric({ label, value, tone = "" }: { label: string; value: string | number; tone?: string }) {
  const appearance = tone.includes("blue") ? "border-blue-200 bg-blue-50 text-blue-700" : tone.includes("emerald") ? "border-emerald-200 bg-emerald-50 text-emerald-700" : tone.includes("destructive") ? "border-red-200 bg-red-50 text-red-700" : "border-slate-200 bg-slate-50 text-slate-800"
  return <div className={`flex min-h-14 items-center gap-3 rounded-lg border px-3.5 py-2 ${appearance}`}><span className="text-xl font-bold leading-none">{value}</span><span className="text-xs font-medium text-slate-600">{label}</span></div>
}

function EvaluationDialog({ open, evaluation, items, companyName, onClose, onSave }: {
  open: boolean; evaluation: InitialEvaluationDetail | null; items: StandardItem[]; companyName: string; onClose: () => void
  onSave: (form: EvaluationForm, answers: Record<string, Answer>, id?: string) => Promise<void>
}) {
  const [form, setForm] = useState(emptyForm)
  const [answers, setAnswers] = useState<Record<string, Answer>>({})
  const [query, setQuery] = useState("")
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    if (!open) return
    setForm(evaluation ? { name: evaluation.name, year: String(evaluation.year), date: evaluation.date, company: evaluation.company.name, responsible: evaluation.responsible, observations: evaluation.observations ?? "" } : { ...emptyForm, company: companyName })
    setAnswers(evaluation ? answersFromDetail(evaluation, items) : defaultAnswers(items)); setQuery("")
  }, [companyName, evaluation, items, open])
  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase(); if (!term) return items
    return items.filter((item) => [item.code, item.cycle, item.standard, item.standardItem, item.appliesModule].some((value) => value.toLowerCase().includes(term)))
  }, [items, query])
  const pendingCount = items.filter(item => !isCompliance(answers[item.id]?.compliance)).length
  function patchAnswer(id: string, patch: Partial<Answer>) { setAnswers((current) => ({ ...current, [id]: { ...(current[id] ?? { compliance: "", observation: "" }), ...patch } })) }
  async function submit(event: FormEvent) {
    event.preventDefault(); const year = Number(form.year)
    if (!form.name.trim()) return toast.error("Ingresa el nombre de la evaluación")
    if (!Number.isInteger(year) || year < 2019) return toast.error("Ingresa una vigencia válida")
    if (!form.date) return toast.error("Selecciona la fecha")
    if (!form.responsible.trim()) return toast.error("Ingresa el responsable")
    if (!items.length) return toast.error("No se cargó el catálogo de estándares")
    if (pendingCount) return toast.error(`Debes calificar todas las filas. Faltan ${pendingCount} por diligenciar.`)
    try { setSaving(true); await onSave(form, answers, evaluation?.id); onClose() } catch {} finally { setSaving(false) }
  }
  return <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
    <DialogContent className="!top-0 !left-0 !flex !h-dvh !max-h-dvh !w-screen !max-w-none !translate-x-0 !translate-y-0 !flex-col !gap-0 !overflow-hidden !rounded-none !border-0 !p-0 sm:!max-w-none">
    <DialogHeader className="shrink-0 border-b border-slate-200 bg-white px-4 py-4 pr-12 sm:px-6"><div className="flex items-start gap-3 text-left"><div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><ClipboardList className="h-5 w-5" /></div><div><DialogTitle>{evaluation ? "Editar evaluación inicial" : "Crear evaluación inicial"}</DialogTitle><p className="mt-1 text-sm leading-relaxed text-muted-foreground">Diligencia los datos generales y califica los estándares mínimos del SG-SST.</p></div></div></DialogHeader>
    <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col"><div className="min-h-0 flex-1 space-y-5 overflow-y-auto bg-slate-50/40 px-3 py-4 sm:px-5 lg:px-6">
      <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"><div className="mb-4 flex items-start gap-3"><div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-700"><FileText className="h-4 w-4" /></div><div><h3 className="text-sm font-semibold">Datos de la evaluación</h3><p className="mt-0.5 text-xs text-muted-foreground">Identifica la evaluación, su vigencia y la persona responsable de diligenciarla.</p></div></div><div className="grid gap-4 sm:grid-cols-2">
        <Label className="grid gap-2"><span>Nombre <span className="text-destructive">*</span></span><Input className={evaluationFieldClassName} maxLength={250} value={form.name} onChange={(e) => setForm((x) => ({ ...x, name: e.target.value }))} /></Label>
        <Label className="grid gap-2"><span>Vigencia <span className="text-destructive">*</span></span><Input className={evaluationFieldClassName} type="number" min={2019} max={9999} value={form.year} onChange={(e) => setForm((x) => ({ ...x, year: e.target.value.replace(/\D/g, "").slice(0, 4) }))} /></Label>
        <Label className="grid gap-2"><span>Fecha <span className="text-destructive">*</span></span><Input className={evaluationFieldClassName} type="date" value={form.date} onChange={(e) => setForm((x) => ({ ...x, date: e.target.value }))} /></Label>
        <Label className="grid gap-2">Empresa<Input className="h-10 border-slate-200 bg-slate-100 text-slate-600 shadow-none" value={form.company || "Empresa de la sesión"} disabled /></Label>
      </div><div className="mt-4 grid gap-4"><Label className="grid gap-2"><span>Responsable <span className="text-destructive">*</span></span><Input className={evaluationFieldClassName} maxLength={250} value={form.responsible} onChange={(e) => setForm((x) => ({ ...x, responsible: e.target.value }))} /></Label><Label className="grid gap-2">Observaciones <span className="font-normal text-muted-foreground">(opcional)</span><Textarea className="border-slate-300 bg-white shadow-sm focus-visible:ring-primary/20" maxLength={4000} rows={2} value={form.observations} onChange={(e) => setForm((x) => ({ ...x, observations: e.target.value }))} /></Label></div></section>
      <section className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4"><div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between"><div className="flex items-start gap-3"><div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-cyan-50 text-cyan-700"><CheckCircle2 className="h-4 w-4" /></div><div><h3 className="text-sm font-semibold">Tabla de valores y calificación</h3><p className="mt-0.5 text-sm text-muted-foreground">Cumple totalmente o No aplica otorgan el puntaje posible; No cumple genera hallazgo.</p></div></div><div className="relative w-full lg:w-[360px]"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input className={`${evaluationFieldClassName} pl-9`} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar ítem, ciclo o módulo" /></div></div>
        <div className="max-h-[58dvh] min-h-96 overflow-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full min-w-[1360px] border-separate border-spacing-0 text-sm">
            <thead className="text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th scope="col" className="sticky top-0 z-30 w-24 min-w-24 border-b bg-slate-100 px-3 py-3 font-medium xl:left-0 xl:z-40">Ciclo</th>
                <th scope="col" className="sticky top-0 z-30 w-44 min-w-44 border-b bg-slate-100 px-3 py-3 font-medium xl:left-24 xl:z-40">Estándar</th>
                <th scope="col" className="sticky top-0 z-30 w-80 min-w-80 border-b bg-slate-100 px-3 py-3 font-medium xl:left-[17rem] xl:z-40 xl:shadow-[6px_0_8px_-8px_rgba(15,23,42,0.45)]">Ítem del estándar</th>
                <th scope="col" className="sticky top-0 z-30 min-w-24 border-b bg-slate-100 px-3 py-3 font-medium">Valor</th>
                <th scope="col" className="sticky top-0 z-30 min-w-32 border-b bg-slate-100 px-3 py-3 font-medium">Peso porcentual</th>
                <th scope="col" className="sticky top-0 z-30 min-w-32 border-b bg-slate-100 px-3 py-3 font-medium">Puntaje posible</th>
                <th scope="col" className="sticky top-0 z-30 w-44 min-w-44 border-b bg-slate-100 px-3 py-3 font-medium xl:right-56 xl:z-40 xl:shadow-[-6px_0_8px_-8px_rgba(15,23,42,0.45)]">Calificación</th>
                <th scope="col" className="sticky top-0 z-30 w-56 min-w-56 border-b bg-slate-100 px-3 py-3 font-medium xl:right-0 xl:z-40">Observación</th>
              </tr>
            </thead>
            <tbody>{filtered.map((item) => {
              const answer = answers[item.id] ?? { compliance: "", observation: "" }
              return <tr key={item.id} className="group align-top">
                <td className="w-24 min-w-24 border-b bg-white px-3 py-3 text-muted-foreground group-hover:bg-slate-50 xl:sticky xl:left-0 xl:z-10">{item.cycle}</td>
                <td className="w-44 min-w-44 border-b bg-white px-3 py-3 text-muted-foreground group-hover:bg-slate-50 xl:sticky xl:left-24 xl:z-10">{item.standard}</td>
                <td className="w-80 min-w-80 border-b bg-white px-3 py-3 group-hover:bg-slate-50 xl:sticky xl:left-[17rem] xl:z-10 xl:shadow-[6px_0_8px_-8px_rgba(15,23,42,0.45)]"><p className="font-medium">{item.code}</p><p className="mt-1 text-muted-foreground">{item.standardItem}</p></td>
                <td className="min-w-24 border-b px-3 py-3">{formatNumber(item.value)}</td>
                <td className="min-w-32 border-b px-3 py-3">{formatNumber(item.percentageWeight)}%</td>
                <td className="min-w-32 border-b px-3 py-3">{formatNumber(item.possibleScore)}</td>
                <td className="w-44 min-w-44 border-b bg-white px-3 py-3 group-hover:bg-slate-50 xl:sticky xl:right-56 xl:z-10 xl:shadow-[-6px_0_8px_-8px_rgba(15,23,42,0.45)]"><select aria-label={`Calificación ${item.code}`} required className={`h-10 w-full rounded-md border bg-white px-3 text-sm shadow-sm ${answer.compliance ? "border-slate-300" : "border-amber-400 text-amber-900"}`} value={answer.compliance} onChange={(e) => patchAnswer(item.id, { compliance: e.target.value as Compliance | "" })}><option value="" disabled>Por diligenciar</option><option value="COMPLIES">Cumple totalmente</option><option value="DOES_NOT_COMPLY">No cumple</option><option value="NOT_APPLICABLE">No aplica</option></select></td>
                <td className="w-56 min-w-56 border-b bg-white px-3 py-3 group-hover:bg-slate-50 xl:sticky xl:right-0 xl:z-20"><Input aria-label={`Observación ${item.code}`} maxLength={4000} value={answer.observation} onChange={(e) => patchAnswer(item.id, { observation: e.target.value })} placeholder="Opcional" /></td>
              </tr>
            })}</tbody>
          </table>
        </div>
      </section>
    </div><DialogFooter className="shrink-0 flex-col flex-wrap items-stretch border-t border-slate-200 bg-white px-4 py-3 sm:flex-row sm:items-center sm:px-6"><p role="status" className={`mr-auto text-sm ${pendingCount ? "text-amber-800" : "text-emerald-700"}`}>{items.length - pendingCount} de {items.length} filas diligenciadas{pendingCount > 0 && ` · ${pendingCount} pendientes`}</p><Button type="button" variant="outline" disabled={saving} onClick={onClose}>Cancelar</Button><Button type="submit" className="gap-2" disabled={saving || !items.length || pendingCount > 0}><ClipboardList className="h-4 w-4" />{saving ? "Guardando..." : evaluation ? "Guardar cambios" : "Crear evaluación"}</Button></DialogFooter></form>
    </DialogContent>
  </Dialog>
}

function DetailDialog({ evaluation, findings, documents, loadingId, onClose, onUpload, onPreview, onDownload, onDelete }: {
  evaluation: InitialEvaluationDetail | null; findings: InitialEvaluationFinding[]; documents: InitialEvaluationDocument[]; loadingId: string | null; onClose: () => void
  onUpload: (file: File, observation: string, description: string) => Promise<void>; onPreview: (doc: InitialEvaluationDocument) => void; onDownload: (doc: InitialEvaluationDocument) => void; onDelete: (doc: InitialEvaluationDocument) => void
}) {
  const [file, setFile] = useState<File | null>(null); const [observation, setObservation] = useState(""); const [description, setDescription] = useState(""); const [uploading, setUploading] = useState(false)
  if (!evaluation) return null
  async function submit(event: FormEvent) { event.preventDefault(); if (!file) return toast.error("Selecciona un archivo"); try { setUploading(true); await onUpload(file, observation, description); setFile(null); setObservation(""); setDescription("") } finally { setUploading(false) } }
  return <Dialog open onOpenChange={(next) => !next && onClose()}><DialogContent className="record-detail-dialog max-w-6xl sm:max-w-6xl"><DialogHeader><DetailDialogHeading icon="details" tone="amber" title="Hallazgos de la evaluación inicial" description="Ítems marcados como No cumple, acciones requeridas y soportes de la evaluación." badge={<Badge variant="outline" className={evaluation.findingsCount ? "border-red-200 bg-red-50 text-red-700" : "border-emerald-200 bg-emerald-50 text-emerald-700"}>{evaluation.findingsCount} hallazgos</Badge>} /></DialogHeader><div className="record-detail-body space-y-5">
    <div className="grid gap-4 md:grid-cols-4"><InfoBlock label="Evaluación" value={evaluation.name} /><InfoBlock label="Puntaje" value={`${formatNumber(evaluation.totalScore)} / ${formatNumber(evaluation.totalPossible)}`} /><InfoBlock label="Cumplimiento" value={`${formatNumber(evaluation.totalPercentage)}%`} /><InfoBlock label="Hallazgos" value={String(evaluation.findingsCount)} /></div>
    {!findings.length ? <Card><CardContent className="flex items-center gap-2 p-6 text-sm text-muted-foreground"><CheckCircle2 className="h-4 w-4 text-emerald-700" />No hay hallazgos registrados.</CardContent></Card> : <div className="overflow-x-auto rounded-md border"><table className="w-full min-w-[1100px] text-sm"><thead className="border-b bg-secondary text-left text-xs uppercase text-muted-foreground"><tr>{["Ciclo", "Ítem", "Valor perdido", "Acción requerida", "Módulo aplica", "Observación"].map((x) => <th key={x} className="px-4 py-3 font-medium">{x}</th>)}</tr></thead><tbody className="divide-y">{findings.map((item) => <tr key={item.standardItemId} className="align-top"><td className="px-4 py-3">{item.cycle}</td><td className="px-4 py-3"><p className="font-medium">{item.code}</p><p className="max-w-[340px] text-muted-foreground">{item.standardItem}</p></td><td className="px-4 py-3">{formatNumber(item.lostScore)}</td><td className="px-4 py-3">{item.action}</td><td className="px-4 py-3"><Badge variant="outline">{item.appliesModule}</Badge></td><td className="px-4 py-3">{item.observation || "Sin observación"}</td></tr>)}</tbody></table></div>}
    <section className="rounded-md border p-4"><div className="mb-4 flex items-center gap-2"><FileText className="h-4 w-4" /><h3 className="text-sm font-semibold">Soportes de la evaluación</h3></div><form onSubmit={submit} className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end"><Label className="grid gap-2">Archivo<Input type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></Label><Label className="grid gap-2">Descripción<Input value={description} onChange={(e) => setDescription(e.target.value)} /></Label><Label className="grid gap-2">Observación<Input value={observation} onChange={(e) => setObservation(e.target.value)} /></Label><Button type="submit" className="gap-2" disabled={uploading}>{uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}{uploading ? "Subiendo" : "Subir"}</Button></form><div className="mt-4 space-y-2">{!documents.length ? <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">Sin soportes cargados.</p> : documents.map((doc) => <div key={doc.id} className="flex flex-col gap-3 rounded-md border px-3 py-2 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><p className="truncate text-sm font-medium">{doc.originalName || "Soporte"}</p><p className="text-xs text-muted-foreground">{fileSize(doc.size)}{doc.description ? ` · ${doc.description}` : ""}</p></div><div className="flex flex-wrap gap-2"><Button type="button" variant="outline" size="sm" className="gap-2" disabled={loadingId === doc.id} onClick={() => onPreview(doc)}>{loadingId === doc.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}Ver</Button><Button type="button" variant="outline" size="sm" className="gap-2" onClick={() => onDownload(doc)}><Download className="h-4 w-4" />Descargar</Button><Button type="button" variant="destructive" size="sm" className="gap-2" onClick={() => onDelete(doc)}><Trash2 className="h-4 w-4" />Eliminar</Button></div></div>)}</div></section>
  </div><DialogFooter className="shrink-0 border-t px-6 py-4"><Button onClick={onClose}>Cerrar</Button></DialogFooter></DialogContent></Dialog>
}

export default function InitialEvaluationPage() {
  const [items, setItems] = useState<StandardItem[]>([]); const [evaluations, setEvaluations] = useState<InitialEvaluation[]>([]); const [summary, setSummary] = useState(emptySummary); const [search, setSearch] = useState(""); const [open, setOpen] = useState(false); const [editing, setEditing] = useState<InitialEvaluationDetail | null>(null); const [detail, setDetail] = useState<InitialEvaluationDetail | null>(null); const [findings, setFindings] = useState<InitialEvaluationFinding[]>([]); const [documents, setDocuments] = useState<InitialEvaluationDocument[]>([]); const [preview, setPreview] = useState<Preview | null>(null); const [previewLoadingId, setPreviewLoadingId] = useState<string | null>(null); const [loading, setLoading] = useState(true)
  async function loadData() { setLoading(true); try { const [catalog, list, totals] = await Promise.all([listInitialEvaluationStandardItems(), listInitialEvaluations({ limit: 100 }), getInitialEvaluationSummary()]); setItems(normalizeStandardItems(catalog)); setEvaluations(list.items); setSummary(totals) } catch (error) { toast.error(error instanceof Error ? error.message : "No se pudo cargar la evaluación inicial") } finally { setLoading(false) } }
  useEffect(() => { void loadData() }, []); useEffect(() => () => { if (preview?.url) URL.revokeObjectURL(preview.url) }, [preview?.url])
  const filtered = useMemo(() => { const q = search.trim().toLowerCase(); return evaluations.filter((evaluation) => !q || [evaluation.name, evaluation.company.name, evaluation.responsible, String(evaluation.year)].some((value) => value.toLowerCase().includes(q))) }, [evaluations, search])
  async function save(form: EvaluationForm, answers: Record<string, Answer>, id?: string) {
    try {
      if (!items.length) throw new Error("No se cargó el catálogo de estándares")
      const payload: UpsertInitialEvaluationDto = {
        name: form.name.trim(), year: Number(form.year), date: form.date,
        responsible: form.responsible.trim(), observations: form.observations.trim() || undefined,
        answers: items.map(item => {
          const answer = answers[item.id]
          if (!isCompliance(answer?.compliance)) throw new Error(`Diligencia la calificación del ítem ${item.code}`)
          return { standardItemId: item.id, compliance: answer.compliance, observation: answer.observation.trim() || undefined }
        }),
      }
      if (id) { await updateInitialEvaluation(id, payload); toast.success("Evaluación inicial actualizada") }
      else { await createInitialEvaluation(payload); toast.success("Evaluación inicial creada") }
      await loadData()
    } catch (error) { toast.error(error instanceof Error ? error.message : "No se pudo guardar la evaluación"); throw error }
  }
  async function openEdit(evaluation: InitialEvaluation) { try { setEditing(await getInitialEvaluation(evaluation.id)); setOpen(true) } catch (error) { toast.error(error instanceof Error ? error.message : "No se pudo cargar la evaluación") } }
  async function openDetail(evaluation: InitialEvaluation) { try { const [full, found, docs] = await Promise.all([getInitialEvaluation(evaluation.id), listInitialEvaluationFindings(evaluation.id), listInitialEvaluationDocuments(evaluation.id)]); setDetail(full); setFindings(found); setDocuments(docs) } catch (error) { toast.error(error instanceof Error ? error.message : "No se pudo cargar el detalle") } }
  async function downloadPdf(evaluation: InitialEvaluation) { try { const blob = await downloadInitialEvaluationPdf(evaluation.id); await downloadCorporatePdfBlob(blob, { documentName: "Evaluación Inicial SG-SST" }, `evaluacion-inicial-${evaluation.year}.pdf`) } catch (error) { toast.error(error instanceof Error ? error.message : "No se pudo descargar la evaluación") } }
  async function upload(file: File, observation: string, description: string) { if (!detail) return; try { await uploadInitialEvaluationDocument(detail.id, { file, isConfirmed: true, observation, description }); setDocuments(await listInitialEvaluationDocuments(detail.id)); toast.success("Soporte cargado") } catch (error) { toast.error(error instanceof Error ? error.message : "No se pudo cargar el soporte"); throw error } }
  async function getDocumentBlob(doc: InitialEvaluationDocument) { if (!doc.downloadUrl) throw new Error("El soporte no tiene archivo disponible"); return downloadInitialEvaluationDocument(doc.downloadUrl) }
  async function downloadDoc(doc: InitialEvaluationDocument) { try { const blob = await getDocumentBlob(doc); const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = doc.originalName || "soporte-evaluacion"; link.click(); URL.revokeObjectURL(url) } catch (error) { toast.error(error instanceof Error ? error.message : "No se pudo descargar el soporte") } }
  async function previewDoc(doc: InitialEvaluationDocument) { setPreviewLoadingId(doc.id); try { const blob = await getDocumentBlob(doc); const url = URL.createObjectURL(blob); setPreview((current) => { if (current?.url) URL.revokeObjectURL(current.url); return { document: doc, url, mimeType: blob.type || doc.mimeType || "application/octet-stream" } }) } catch (error) { toast.error(error instanceof Error ? error.message : "No se pudo previsualizar el soporte") } finally { setPreviewLoadingId(null) } }
  async function removeDoc(doc: InitialEvaluationDocument) { if (!detail || !window.confirm(`¿Eliminar ${doc.originalName}?`)) return; try { await deleteInitialEvaluationDocument(detail.id, doc.id); setDocuments((current) => current.filter((item) => item.id !== doc.id)); toast.success("Soporte eliminado") } catch (error) { toast.error(error instanceof Error ? error.message : "No se pudo eliminar el soporte") } }

  return <main className="space-y-6"><div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between"><div><h1 className="text-2xl font-bold">Evaluación Inicial</h1><p className="text-muted-foreground">Diligencia estándares mínimos SG-SST, calcula resultados por ciclo y visualiza solo hallazgos.</p></div><Button className="gap-2" disabled={loading || !items.length} onClick={() => { setEditing(null); setOpen(true) }}><Plus className="h-4 w-4" />Nueva evaluación</Button></div>
    <KpiStrip items={[
      { title: "Evaluaciones", value: summary.evaluations, description: "Evaluaciones registradas", icon: "total", tone: "slate" },
      { title: "Puntaje actual", value: formatNumber(summary.latestScore), description: "Última calificación", icon: "score", tone: "blue" },
      { title: "Cumplimiento", value: `${formatNumber(summary.latestCompliancePercentage)}%`, description: "Porcentaje alcanzado", icon: "progress", tone: "green" },
      { title: "Hallazgos", value: summary.latestFindings, description: "Requieren seguimiento", icon: "findings", tone: "red" },
    ]} />
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"><div className="mb-3"><h2 className="text-sm font-semibold">Buscar evaluaciones</h2><p className="text-xs text-muted-foreground">Consulta por nombre, empresa, responsable o vigencia.</p></div><div className="grid gap-3 md:grid-cols-[1fr_auto] md:items-end"><Label className="grid gap-2">Buscar<div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input className={`${evaluationFieldClassName} pl-9`} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Evaluación, empresa, responsable o vigencia" /></div></Label><Button variant="outline" className="gap-2" disabled={!evaluations.length} onClick={() => evaluations[0] && void downloadPdf(evaluations[0])}><Download className="h-4 w-4" />Descargar última evaluación</Button></div></section>
    {!!summary.byCycle.length && <section className="grid gap-4 md:grid-cols-4">{summary.byCycle.map((cycle) => <Card key={cycle.cycle}><CardContent className="p-4"><p className="text-sm font-semibold">{cycle.cycle}</p><p className="mt-2 text-2xl font-bold text-primary">{formatNumber(cycle.score)}</p><p className="text-xs text-muted-foreground">de {formatNumber(cycle.possible)} puntos</p><div className="mt-3 h-2 rounded-full bg-secondary"><div className="h-2 rounded-full bg-primary" style={{ width: `${Math.min(100, cycle.percentage)}%` }} /></div></CardContent></Card>)}</section>}
    <section className="space-y-4"><div><h2 className="text-lg font-semibold">Evaluaciones iniciales</h2><p className="text-sm text-muted-foreground">{filtered.length} registros encontrados</p></div><div className="overflow-x-auto rounded-md border bg-card"><table className="w-full min-w-[1100px] text-sm"><thead className="border-b bg-secondary text-left text-xs uppercase text-muted-foreground"><tr>{["Evaluación", "Empresa", "Fecha", "Responsable", "Puntaje", "Hallazgos", "Acciones"].map((x, i) => <th key={x} className={`px-4 py-3 font-medium ${i === 6 ? "text-right" : ""}`}>{x}</th>)}</tr></thead><tbody className="divide-y">{filtered.map((evaluation) => <tr key={evaluation.id}><td className="px-4 py-3"><p className="font-medium">{evaluation.name}</p><div className="mt-1 flex gap-2"><span className="text-muted-foreground">Vigencia {evaluation.year}</span><Badge variant="outline">{statusLabel(evaluation.status)}</Badge></div></td><td className="px-4 py-3">{evaluation.company.name}</td><td className="px-4 py-3">{formatDate(evaluation.date)}</td><td className="px-4 py-3">{evaluation.responsible}</td><td className="px-4 py-3"><p className="font-medium">{formatNumber(evaluation.totalScore)} / {formatNumber(evaluation.totalPossible)}</p><p className="text-muted-foreground">{formatNumber(evaluation.totalPercentage)}%</p></td><td className="px-4 py-3"><Badge variant="outline" className={evaluation.findingsCount ? "border-destructive bg-destructive/10 text-destructive" : "border-emerald-200 bg-emerald-50 text-emerald-700"}>{evaluation.findingsCount}</Badge></td><td className="px-4 py-3 text-right"><DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem onSelect={() => void openDetail(evaluation)}><Eye className="h-4 w-4" />Ver hallazgos y soportes</DropdownMenuItem><DropdownMenuItem onSelect={() => void openEdit(evaluation)}><ClipboardList className="h-4 w-4" />Diligenciar tabla</DropdownMenuItem><DropdownMenuItem onSelect={() => void downloadPdf(evaluation)}><Download className="h-4 w-4" />Descargar para firma</DropdownMenuItem></DropdownMenuContent></DropdownMenu></td></tr>)}{!loading && !filtered.length && <tr><td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">No hay evaluaciones iniciales para mostrar.</td></tr>}{loading && <tr><td colSpan={7} className="px-4 py-10"><Loader2 className="mx-auto h-5 w-5 animate-spin" /></td></tr>}</tbody></table></div></section>
    <section className="rounded-lg border bg-card p-4"><div className="flex gap-3"><AlertTriangle className="mt-0.5 h-5 w-5 text-amber-700" /><div><h3 className="text-sm font-semibold">Hallazgos visibles</h3><p className="text-sm text-muted-foreground">Se muestran únicamente los ítems marcados como No cumple, con la acción sugerida y el módulo aplicable.</p></div></div></section>
    <EvaluationDialog open={open} evaluation={editing} items={items} companyName={evaluations[0]?.company.name ?? ""} onClose={() => { setOpen(false); setEditing(null) }} onSave={save} />
    <DetailDialog evaluation={detail} findings={findings} documents={documents} loadingId={previewLoadingId} onClose={() => { setDetail(null); setFindings([]); setDocuments([]) }} onUpload={upload} onPreview={(doc) => void previewDoc(doc)} onDownload={(doc) => void downloadDoc(doc)} onDelete={(doc) => void removeDoc(doc)} />
    <Dialog open={Boolean(preview)} onOpenChange={(next) => !next && setPreview(null)}><DialogContent className="!flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-1rem)] max-w-5xl flex-col gap-0 overflow-hidden bg-card p-0 sm:max-w-5xl"><DialogHeader className="shrink-0 border-b px-6 py-4 pr-12"><DialogTitle className="truncate">{preview?.document.originalName || "Vista previa"}</DialogTitle></DialogHeader><div className="min-h-0 flex-1 overflow-auto bg-muted/30 p-4">{preview?.mimeType.startsWith("image/") ? <div className="flex min-h-[24rem] items-center justify-center rounded-md border bg-card p-3"><img src={preview.url} alt={preview.document.originalName} className="max-h-[70dvh] max-w-full object-contain" /></div> : preview?.mimeType.startsWith("application/pdf") ? <iframe src={preview.url} title={preview.document.originalName} className="h-[70dvh] min-h-[28rem] w-full rounded-md border bg-white" /> : preview ? <div className="flex min-h-[24rem] flex-col items-center justify-center rounded-md border border-dashed bg-card"><FileText className="h-12 w-12 text-muted-foreground" /><p className="mt-3 font-medium">Vista previa no disponible</p></div> : null}</div><DialogFooter className="border-t px-6 py-4">{preview && <><Button variant="outline" className="gap-2" onClick={() => window.open(preview.url, "_blank", "noopener,noreferrer")}><ExternalLink className="h-4 w-4" />Abrir</Button><Button className="gap-2" onClick={() => void downloadDoc(preview.document)}><Download className="h-4 w-4" />Descargar</Button></>}</DialogFooter></DialogContent></Dialog>
  </main>
}
