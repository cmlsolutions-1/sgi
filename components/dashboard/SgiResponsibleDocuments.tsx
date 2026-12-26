"use client"

import { useEffect, useState } from "react"
import { Download, Eye, FileCheck2, FileText, Loader2, RefreshCw, Trash2, Upload } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { deleteSgiResponsibleDocument, downloadEmployeeDocumentFile, listSgiResponsibleDocuments, uploadSgiResponsibleDocument } from "@/services/employeeService"
import type { EmployeeDocument } from "@/types/manager/employee"

export function SgiResponsibleDocuments() {
  const [documents, setDocuments] = useState<EmployeeDocument[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [file, setFile] = useState<File | null>(null)
  const [confirmed, setConfirmed] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [inputKey, setInputKey] = useState(0)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<EmployeeDocument | null>(null)
  const [preview, setPreview] = useState<{ name: string; url: string; mime: string } | null>(null)
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview.url) }, [preview])
  useEffect(() => {
    let active = true
    void listSgiResponsibleDocuments().then(rows => { if (active) setDocuments(rows) }).catch(e => { if (active) setError(e.message) }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  async function upload() {
    if (!file || busy) return
    setBusy("upload")
    try {
      await uploadSgiResponsibleDocument({ file, type: "SGI_RESPONSIBLE", isConfirmed: confirmed })
      setFile(null); setInputKey(key => key + 1)
      setDocuments(await listSgiResponsibleDocuments()); setError("")
      setUploadOpen(false)
      toast.success("Documento del responsable SG-SST cargado")
    } catch (e) { toast.error(e instanceof Error ? e.message : "No se pudo cargar el documento") }
    finally { setBusy(null) }
  }
  async function openDocument(document: EmployeeDocument, download: boolean) {
    if (busy || !document.downloadUrl) return
    setBusy(document.id)
    try {
      const blob = await downloadEmployeeDocumentFile(document.downloadUrl)
      const mime = blob.type && blob.type !== "application/octet-stream" ? blob.type : document.mimeType
      const url = URL.createObjectURL(blob.type === mime ? blob : blob.slice(0, blob.size, mime))
      if (download) {
        const link = window.document.createElement("a"); link.href = url; link.download = document.originalName || "documento"; link.click()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      } else setPreview({ name: document.originalName, url, mime })
    } catch (e) { toast.error(e instanceof Error ? e.message : "No se pudo abrir el documento") }
    finally { setBusy(null) }
  }
  async function remove(id: string) {
    if (busy) return
    setBusy(id)
    try { await deleteSgiResponsibleDocument(id); setDocuments(rows => rows.filter(row => row.id !== id)); setDeleteTarget(null); toast.success("Documento eliminado") }
    catch (e) { toast.error(e instanceof Error ? e.message : "No se pudo eliminar el documento") }
    finally { setBusy(null) }
  }
  return <section id="sgi-responsible-documents" aria-label="Documentos del responsable SG-SST" className="space-y-4 rounded-lg border border-border bg-card p-5 text-card-foreground sm:p-6">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
      <div><h2 className="flex items-center gap-2 text-base font-semibold"><FileText className="h-5 w-5 text-blue-600" />Designación y soportes{!loading && !error && <span className="ml-1 text-sm font-normal text-muted-foreground">({documents.length})</span>}</h2><p className="mt-1 text-xs text-muted-foreground">Documentación del responsable SG-SST</p></div>
      <Button variant="outline" disabled={!!busy} onClick={() => setUploadOpen(true)} className="gap-2"><Upload className="h-4 w-4" />Cargar documento</Button>
    </div>
    {loading ? <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Cargando documentos</p> : error ? <div role="alert" className="flex items-center gap-3 text-sm text-destructive">{error}<Button variant="ghost" size="icon" aria-label="Reintentar documentos" title="Reintentar" onClick={async () => { setLoading(true); try { setDocuments(await listSgiResponsibleDocuments()); setError("") } catch (e) { setError(e instanceof Error ? e.message : "No se pudieron consultar los documentos") } finally { setLoading(false) } }}><RefreshCw className="h-4 w-4" /></Button></div> : !documents.length ? <div className="flex items-center gap-4 border-b border-border py-8"><FileText className="h-8 w-8 shrink-0 text-muted-foreground" /><p className="text-sm text-muted-foreground">Sin documentos cargados.</p></div> : <ul className="divide-y divide-border">{documents.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(document => <li key={document.id} className="grid gap-3 py-4 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center">
      <div className="flex min-w-0 items-center gap-3"><span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-md ${document.isConfirmed ? "bg-emerald-50 text-emerald-700" : "bg-blue-50 text-blue-700"}`}><FileCheck2 className="h-5 w-5" /></span><div className="min-w-0"><p className="break-words text-sm font-medium">{document.originalName}</p><p className="mt-1 text-xs text-muted-foreground">{document.createdAt ? new Date(document.createdAt).toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Bogota" }) : ""}</p></div></div>
      <Badge variant="outline" className={`w-fit ${document.isConfirmed ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-amber-200 bg-amber-50 text-amber-800"}`}>{document.isConfirmed ? "Confirmado" : "Por confirmar"}</Badge>
      <div className="flex shrink-0 gap-2">
        <Button variant="ghost" size="icon" title="Ver documento" aria-label={`Ver ${document.originalName}`} disabled={!!busy || !document.downloadUrl} onClick={() => openDocument(document, false)}>{busy === document.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}</Button>
        <Button variant="outline" size="icon" title="Descargar documento original" aria-label={`Descargar ${document.originalName}`} disabled={!!busy || !document.downloadUrl} onClick={() => openDocument(document, true)}><Download className="h-4 w-4" /></Button>
        <Button variant="ghost" size="icon" title="Eliminar documento" aria-label={`Eliminar ${document.originalName}`} disabled={!!busy} onClick={() => setDeleteTarget(document)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
      </div>
    </li>)}</ul>}
    <Dialog open={uploadOpen} onOpenChange={open => !busy && setUploadOpen(open)}><DialogContent><DialogHeader><DialogTitle className="flex items-center gap-2"><Upload className="h-5 w-5 text-blue-600" />Cargar documento</DialogTitle></DialogHeader><form id="sgi-document-upload" className="space-y-5 py-3" onSubmit={e => { e.preventDefault(); void upload() }}><Input key={inputKey} aria-label="Seleccionar documento del responsable" type="file" required disabled={!!busy} onChange={e => setFile(e.target.files?.[0] ?? null)} /><label className="flex items-center gap-2 text-sm"><Checkbox checked={confirmed} disabled={!!busy} onCheckedChange={value => setConfirmed(value === true)} />Documento confirmado</label></form><DialogFooter><Button variant="outline" disabled={!!busy} onClick={() => setUploadOpen(false)}>Cancelar</Button><Button form="sgi-document-upload" type="submit" disabled={!file || !!busy} className="gap-2">{busy === "upload" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}Subir documento</Button></DialogFooter></DialogContent></Dialog>
    <Dialog open={!!deleteTarget} onOpenChange={open => !busy && !open && setDeleteTarget(null)}><DialogContent><DialogHeader><DialogTitle>Eliminar documento</DialogTitle></DialogHeader><p className="break-words text-sm">{deleteTarget?.originalName}</p><DialogFooter><Button variant="outline" disabled={!!busy} onClick={() => setDeleteTarget(null)}>Cancelar</Button><Button variant="destructive" disabled={!!busy} onClick={() => deleteTarget && remove(deleteTarget.id)}>Eliminar</Button></DialogFooter></DialogContent></Dialog>
    <Dialog open={!!preview} onOpenChange={open => !open && setPreview(null)}>
      <DialogContent className="flex max-h-[90dvh] w-[calc(100vw-2rem)] max-w-5xl flex-col">
        <DialogHeader><DialogTitle className="break-words">{preview?.name}</DialogTitle></DialogHeader>
        {preview && <div className="min-h-0 flex-1">{preview.mime.startsWith("image/") ? <img src={preview.url} alt={preview.name} className="mx-auto max-h-[65dvh] max-w-full object-contain" /> : preview.mime.startsWith("application/pdf") ? <iframe title={preview.name} src={preview.url} className="h-[65dvh] w-full border-0" /> : <p className="py-8 text-sm text-muted-foreground">Vista previa no disponible para este archivo.</p>}</div>}
        <DialogFooter>{preview && <Button asChild variant="outline"><a href={preview.url} download={preview.name}><Download className="mr-2 h-4 w-4" />Descargar</a></Button>}<Button onClick={() => setPreview(null)}>Cerrar</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </section>
}
