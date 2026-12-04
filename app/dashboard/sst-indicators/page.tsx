"use client"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { ArrowLeft, BarChart3, Building2, CalendarDays, Download, FileText, FlaskConical, Loader2, RefreshCw, Search } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { useAuthStore } from "@/store/auth.store"
import { useModuleAccess } from "@/components/auth/ModuleAccessProvider"
import { isDashboardPathAllowed } from "@/components/dashboard/navigation"
import { ResultState, SstIndicatorDetail, monthName } from "@/components/dashboard/sst-indicator-detail"
import { IndicatorAvailability, IndicatorCategoryCards, IndicatorResultCard, categoryAppearance } from "@/components/dashboard/sst-indicator-visuals"
import { categories, definitions, type Category } from "@/lib/sst-indicators/catalog"
import { buildIndicators, demoIndicator, evaluate, periodRange, today, validPeriod, type Point, type Sources } from "@/lib/sst-indicators/model"
import { loadSources, readAll } from "@/lib/sst-indicators/adapter"
import { exportIndicatorConsultation } from "@/lib/sst-indicators/export"
import { exportSstIndicatorReport, generateSstIndicatorReport } from "@/services/sstIndicatorsService"
import { downloadCorporatePdfBlob } from "@/lib/pdf/safecloud-corporate-pdf"
import type { SstIndicatorReport, SstIndicatorPeriod } from "@/types/manager/sst-indicators"

const selectClass = "h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm"
const demoAvailable = process.env.NODE_ENV === "development" || process.env.NEXT_PUBLIC_SST_INDICATORS_DEMO === "true"
export default function SstIndicatorsPage() {
  const company = useAuthStore(state => state.company), token = useAuthStore(state => state.accessToken)
  const { modules } = useModuleAccess(), grants = JSON.stringify(modules), currentYear = Number(today().slice(0, 4))
  const [year, setYear] = useState(currentYear), [mode, setMode] = useState("ANNUAL"), [index, setIndex] = useState(1)
  const [customStart, setCustomStart] = useState(`${currentYear}-01-01`), [customEnd, setCustomEnd] = useState(today())
  const [category, setCategory] = useState<Category | null>(null), [detail, setDetail] = useState<string | null>(null)
  const [detailYear, setDetailYear] = useState(currentYear), [month, setMonth] = useState(Number(today().slice(5, 7)))
  const [demo, setDemo] = useState(false), [query, setQuery] = useState("")
  const [loaded, setLoaded] = useState<{ companyId: string; token: string; sources: Sources } | null>(null)
  const [busy, setBusy] = useState(false), [failure, setFailure] = useState("")
  const [series, setSeries] = useState<Point[]>([]), [historyBusy, setHistoryBusy] = useState(false), [historyError, setHistoryError] = useState("")
  const [reports, setReports] = useState<{ companyId: string; items: SstIndicatorReport[] }>({ companyId: "", items: [] })
  const [reportError, setReportError] = useState(""), [reportBusy, setReportBusy] = useState(false), [exporting, setExporting] = useState(false)
  const sequence = useRef(0)
  const period = useMemo(() => periodRange(year, mode, index, customStart, customEnd), [year, mode, index, customStart, customEnd])
  const valid = year >= 2000 && year <= 2100 && validPeriod(period)
  useEffect(() => { setDetailYear(year) }, [year])
  const authorized = useCallback((href: string) => isDashboardPathAllowed(href, JSON.parse(grants)), [grants])
  const refresh = useCallback(async (signal?: AbortSignal) => {
    if (!company?.id || !token) return
    const request = ++sequence.current; setBusy(true); setFailure("")
    try { const sources = await loadSources(authorized, signal); if (request === sequence.current && !signal?.aborted) setLoaded({ companyId: company.id, token, sources }) }
    catch (error) { if (!signal?.aborted && request === sequence.current) setFailure(error instanceof Error ? error.message : "No se pudo cargar la información.") }
    finally { if (request === sequence.current && !signal?.aborted) setBusy(false) }
  }, [company?.id, token, authorized])
  useEffect(() => { const controller = new AbortController(); if (valid) void refresh(controller.signal); return () => { controller.abort(); sequence.current++ } }, [refresh, valid, period.start, period.end])
  useEffect(() => {
    const controller = new AbortController(); setReportError(""); setReports({ companyId: "", items: [] })
    if (company?.id) void readAll("/api/sst-indicators", controller.signal).then(items => { if (items.some(item => item.companyId && item.companyId !== company.id)) throw new Error("Empresa no autorizada"); if (!controller.signal.aborted) setReports({ companyId: company.id, items: items as unknown as SstIndicatorReport[] }) }).catch(() => { if (!controller.signal.aborted) setReportError("No se pudieron consultar los informes originales.") })
    return () => controller.abort()
  }, [company?.id, token])
  const sources = loaded?.companyId === company?.id && loaded?.token === token ? loaded.sources : null
  const items = sources && company && valid ? buildIndicators(sources, period, company.id, demo && demoAvailable) : []
  const selectedDef = definitions.find(d => d.code === detail)
  const effective = selectedDef?.frequency === "MONTHLY" ? periodRange(detailYear || currentYear, "MONTHLY", month) : selectedDef?.frequency === "ANNUAL" ? periodRange(detailYear || currentYear, "ANNUAL", 1) : period
  const selectedItem = selectedDef && sources && company ? demoIndicator(evaluate(selectedDef, sources, effective, company.id), selectedDef, demo && demoAvailable) : null
  useEffect(() => {
    const controller = new AbortController(); setSeries([]); setHistoryError("")
    if (!selectedDef || !company || !token || !valid || detailYear < 2000 || detailYear > 2100) return
    const def = selectedDef, companyId = company.id; setHistoryBusy(true)
    void loadSources(authorized, controller.signal).then(fresh => {
      if (controller.signal.aborted) return
      const periods = def.frequency === "ANNUAL" || def.frequency === "CUTOFF" ? [detailYear - 2, detailYear - 1, detailYear].map(y => ({ label: String(y), period: periodRange(y, "ANNUAL", 1) })) : Array.from({ length: 12 }, (_, i) => ({ label: monthName(i + 1), period: periodRange(detailYear, "MONTHLY", i + 1) }))
      setSeries(periods.map(p => ({ ...demoIndicator(evaluate(def, fresh, p.period, companyId), def, demo && demoAvailable), label: p.label })))
    }).catch(() => { if (!controller.signal.aborted) setHistoryError("No fue posible consultar el histórico.") }).finally(() => { if (!controller.signal.aborted) setHistoryBusy(false) })
    return () => controller.abort()
  }, [detail, detailYear, company?.id, token, authorized, demo, valid])
  function openDetail(code: string) { setCategory(definitions.find(d => d.code === code)!.category); setDetail(code); setDetailYear(year); setMonth(mode === "MONTHLY" ? index : Number(today().slice(5, 7))) }
  const visible = items.filter(item => (!category || definitions.find(d => d.code === item.code)?.category === category) && `${item.code} ${definitions.find(d => d.code === item.code)?.name}`.toLocaleLowerCase().includes(query.toLocaleLowerCase()))
  const scope = selectedItem ? [selectedItem] : visible
  async function download() { if (!company) return; setExporting(true); try { await exportIndicatorConsultation(scope, company.name) } catch (error) { toast.error((error as Error).message) } finally { setExporting(false) } }
  async function originalPdf(report: SstIndicatorReport) { setReportBusy(true); try { const blob = await exportSstIndicatorReport(report.id); await downloadCorporatePdfBlob(blob, { documentName: "Informe original de indicadores SST" }, `indicadores-sst-original-${report.year}-${report.id}.pdf`) } catch (error) { toast.error((error as Error).message) } finally { setReportBusy(false) } }
  async function generateOriginal() {
    if (!valid) return
    const companyId = company?.id; setReportBusy(true)
    const periodValue = mode === "CUSTOM" ? "CUSTOM" : mode === "ANNUAL" ? "YEAR" : mode === "MONTHLY" ? String(index).padStart(2, "0") : `${mode === "QUARTER" ? "Q" : "S"}${index}`
    try { const report = await generateSstIndicatorReport({ year, period: mode as SstIndicatorPeriod, periodValue, startDate: mode === "CUSTOM" ? customStart : null, endDate: mode === "CUSTOM" ? customEnd : null }); if (useAuthStore.getState().company?.id === companyId) setReports(current => ({ companyId: companyId!, items: [report, ...current.items] })); toast.success("Informe original guardado con la metodología existente") } catch (error) { toast.error((error as Error).message) } finally { setReportBusy(false) }
  }
  return <div className="mx-auto max-w-7xl space-y-5" aria-busy={busy}>
    <header className="flex flex-wrap items-start justify-between gap-3"><div><p className="mb-1 flex items-center gap-2 text-xs text-muted-foreground"><Building2 className="h-3.5 w-3.5" />{company?.name}</p><h1 className="flex items-center gap-2 text-2xl font-bold"><BarChart3 className="h-6 w-6 text-blue-600" />Indicadores SST</h1><p className="mt-1 text-sm text-muted-foreground">Estructura, proceso y resultado del SG-SST</p></div><div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => void refresh()} disabled={busy}><RefreshCw className={`mr-2 h-4 w-4 ${busy ? "animate-spin" : ""}`} />Actualizar</Button><Button onClick={download} disabled={exporting || busy || !valid || !scope.some(item => item.value !== null && item.origin !== "DEMO")} title="Descarga resultados reales disponibles; excluye demostraciones"><Download className="mr-2 h-4 w-4" />{exporting ? "Descargando..." : "Descargar PDF"}</Button></div></header>
    <section aria-label="Filtros de indicadores" className="flex flex-wrap items-end gap-3 border-y py-4"><div className="w-28 space-y-1"><Label htmlFor="sst-year">Año</Label><Input id="sst-year" type="number" min={2000} max={2100} value={year || ""} onChange={e => setYear(Number(e.target.value))} /></div><div className="min-w-40 space-y-1"><Label htmlFor="sst-period">Período</Label><select id="sst-period" className={selectClass} value={mode} onChange={e => { setMode(e.target.value); setIndex(1) }}>{[["ANNUAL", "Anual"], ["SEMESTER", "Semestral"], ["QUARTER", "Trimestral"], ["MONTHLY", "Mensual"], ["CUSTOM", "Personalizado"]].map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></div>
      {mode !== "ANNUAL" && mode !== "CUSTOM" && <div className="min-w-40 space-y-1"><Label htmlFor="sst-period-index">Detalle del período</Label><select id="sst-period-index" className={selectClass} value={index} onChange={e => setIndex(Number(e.target.value))}>{Array.from({ length: mode === "MONTHLY" ? 12 : mode === "QUARTER" ? 4 : 2 }, (_, i) => <option key={i} value={i + 1}>{mode === "MONTHLY" ? monthName(i + 1) : `${mode === "QUARTER" ? "Trimestre" : "Semestre"} ${i + 1}`}</option>)}</select></div>}
      {mode === "CUSTOM" && <><div className="space-y-1"><Label htmlFor="sst-start">Desde</Label><Input id="sst-start" type="date" value={customStart} onChange={e => setCustomStart(e.target.value)} /></div><div className="space-y-1"><Label htmlFor="sst-end">Hasta</Label><Input id="sst-end" type="date" value={customEnd} onChange={e => setCustomEnd(e.target.value)} /></div></>}
      <div className="min-w-44 flex-1 space-y-1"><Label htmlFor="sst-search">Buscar indicador</Label><div className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input id="sst-search" className="pl-9" placeholder="Nombre o código" value={query} onChange={e => setQuery(e.target.value)} /></div></div>{demoAvailable && <label className="flex h-10 items-center gap-2 text-sm"><FlaskConical className="h-4 w-4 text-amber-700" />Demostración<Switch aria-label="Activar datos de demostración" checked={demo} onCheckedChange={setDemo} /></label>}
    </section>
    {!valid && <p role="alert" className="text-sm text-destructive">Selecciona un año y un rango válidos.</p>}{failure && <p role="alert" className="text-sm text-destructive">{failure}</p>}{demo && <p role="status" className="border-l-2 border-amber-500 bg-amber-50 p-3 text-sm text-amber-950">Datos de demostración habilitados para capacidades pendientes. No se incluyen en descargas ni conteos de resultados reales.</p>}
    {(category || detail) && <nav className="flex flex-wrap items-center gap-2 text-sm"><Button variant="ghost" size="sm" onClick={() => { if (detail) setDetail(null); else setCategory(null) }}><ArrowLeft className="mr-2 h-4 w-4" />{detail ? `Volver a ${categories[category!].name.toLowerCase()}` : "Volver al resumen"}</Button><span className="text-muted-foreground">Indicadores SST / {category && categories[category].name}{selectedDef && ` / ${selectedDef.name}`}</span></nav>}
    {busy || !sources ? <div role="status" className="flex items-center justify-center gap-2 py-12 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" />Consultando fuentes autorizadas...</div> : !detail ? <>
      {!category && <><IndicatorAvailability items={items} /><IndicatorCategoryCards items={items} onSelect={setCategory} onDetail={openDetail} /></>}
      {category && <section aria-label={`Indicadores de ${categories[category].name.toLowerCase()}`} className="space-y-4"><div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3"><div className="flex items-center gap-3"><span aria-hidden="true" className={`h-8 w-1 rounded-full ${categoryAppearance[category].dot}`} /><div><h2 className="text-lg font-semibold">Indicadores de {categories[category].name.toLowerCase()}</h2><p className="text-xs text-muted-foreground">{visible.length} de {categories[category].count} indicadores</p></div></div><span className="flex items-center gap-2 text-xs text-muted-foreground"><CalendarDays aria-hidden="true" className="h-4 w-4" />{period.start} a {period.end}</span></div><div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{visible.map(item => <IndicatorResultCard key={item.code} item={item} state={<ResultState item={item} def={definitions.find(d => d.code === item.code)!} />} onDetail={openDetail} />)}</div>{!visible.length && <p className="py-8 text-center text-muted-foreground">No hay indicadores que coincidan con la búsqueda.</p>}</section>}
    </> : selectedDef && selectedItem && <SstIndicatorDetail def={selectedDef} item={selectedItem} year={detailYear} month={month} onYear={setDetailYear} onMonth={setMonth} canAccess={authorized(selectedDef.href)} series={series} busy={historyBusy} error={historyError} />}
    <details className="border-t pt-4"><summary className="cursor-pointer text-sm font-semibold">Informes históricos originales (metodología existente)</summary><div className="mt-4 space-y-3"><p className="text-sm text-muted-foreground">Estos documentos conservan los seis cálculos originales. No representan la validación de las 28 fichas ni incluyen datos de demostración.</p><Button variant="outline" size="sm" disabled={reportBusy || !valid} onClick={generateOriginal}><FileText className="mr-2 h-4 w-4" />Generar informe original</Button>{reportError && <p role="alert" className="text-sm text-destructive">{reportError}</p>}{reports.companyId === company?.id && reports.items.map(report => <div key={report.id} className="flex flex-wrap items-center justify-between gap-3 border-b py-3 text-sm"><span>{report.year} · {report.periodLabel} · {report.startDate} a {report.endDate}</span><Button variant="outline" size="sm" disabled={reportBusy} onClick={() => originalPdf(report)}><Download className="mr-2 h-4 w-4" />PDF original</Button></div>)}</div></details>
  </div>
}
