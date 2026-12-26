"use client"
import { useEffect, useMemo, useState } from "react"
import { ArrowLeft, BarChart3, Building2, CalendarDays, Download, FileText, Loader2, RefreshCw, Search } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useAuthStore } from "@/store/auth.store"
import { useModuleAccess } from "@/components/auth/ModuleAccessProvider"
import { isDashboardPathAllowed } from "@/components/dashboard/navigation"
import { ResultState, SstIndicatorDetail, monthName } from "@/components/dashboard/sst-indicator-detail"
import { IndicatorAvailability, IndicatorCategoryCards, IndicatorResultCard, categoryAppearance } from "@/components/dashboard/sst-indicator-visuals"
import { categories, type Category, type Definition } from "@/lib/sst-indicators/catalog"
import { hasRecordedResult, periodRange, previousPeriod, today, validPeriod, type Indicator, type Point } from "@/lib/sst-indicators/model"
import { exportAnalytics, getAnalyticsComparison, getAnalyticsDefinitions, getAnalyticsDetail, getAnalyticsHistory, getAnalyticsResults, readAll, type ApiDefinition } from "@/lib/sst-indicators/adapter"
import { exportSstIndicatorReport, generateSstIndicatorReport } from "@/services/sstIndicatorsService"
import { downloadCorporatePdfBlob } from "@/lib/pdf/safecloud-corporate-pdf"
import type { SstIndicatorReport, SstIndicatorPeriod } from "@/types/manager/sst-indicators"

const selectClass = "h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm"
export default function SstIndicatorsPage() {
  const company = useAuthStore(s => s.company), token = useAuthStore(s => s.accessToken)
  const { modules } = useModuleAccess(), currentYear = Number(today().slice(0, 4))
  const [year, setYear] = useState(currentYear), [mode, setMode] = useState("ANNUAL"), [index, setIndex] = useState(1)
  const [customStart, setCustomStart] = useState(`${currentYear}-01-01`), [customEnd, setCustomEnd] = useState(today())
  const [category, setCategory] = useState<Category | null>(null), [detail, setDetail] = useState<string | null>(null)
  const [detailYear, setDetailYear] = useState(currentYear), [month, setMonth] = useState(Number(today().slice(5, 7)))
  const [query, setQuery] = useState(""), [revision, setRevision] = useState(0), [exporting, setExporting] = useState(false)
  const [catalog, setCatalog] = useState<{ token: string; companyId: string; definitions: Definition[]; raw: ApiDefinition[] } | null>(null)
  const [loaded, setLoaded] = useState<{ key: string; items: Indicator[]; error: string } | null>(null)
  const [detailData, setDetailData] = useState<{ key: string; item?: Indicator; definition?: Definition; series: Point[]; comparison: string; error: string; historyError: string } | null>(null)
  const [reports, setReports] = useState<{ key: string; items: SstIndicatorReport[]; error: string } | null>(null)
  const [reportBusy, setReportBusy] = useState(false)
  const period = useMemo(() => periodRange(year, mode, index, customStart, customEnd), [year, mode, index, customStart, customEnd])
  const valid = year >= 2000 && year <= 2100 && validPeriod(period)
  const sessionKey = `${company?.id}:${token}`, listKey = `${sessionKey}:${period.start}:${period.end}:${category}:${revision}`
  const definitions = catalog?.token === token && catalog.companyId === company?.id ? catalog.definitions : []
  const raw = definitions.length ? catalog!.raw : null
  const selectedDef = definitions.find(d => d.code === detail)
  const effective = selectedDef?.frequency === "MONTHLY" ? periodRange(detailYear, "MONTHLY", month) : selectedDef?.frequency === "ANNUAL" ? periodRange(detailYear, "ANNUAL", 1) : period
  const detailKey = `${sessionKey}:${detail}:${effective.start}:${effective.end}:${detailYear}:${revision}`
  const busy = valid && loaded?.key !== listKey, failure = loaded?.key === listKey ? loaded.error : ""
  const items = loaded?.key === listKey ? loaded.items : []
  const selected = detailData?.key === detailKey ? detailData : null
  const authorized = (href: string) => isDashboardPathAllowed(href, modules)
  useEffect(() => { setDetailYear(year) }, [year])
  useEffect(() => { setCatalog(null); setLoaded(null); setDetailData(null); setDetail(null); setCategory(null) }, [sessionKey])
  useEffect(() => {
    const controller = new AbortController()
    if (!valid || !company || !token) return
    void (async () => {
      try {
        const remote = await getAnalyticsDefinitions(controller.signal)
        const result = await getAnalyticsResults(company.id, period, remote.raw, category, controller.signal)
        if (!controller.signal.aborted) { setCatalog({ token, companyId: company.id, ...remote }); setLoaded({ key: listKey, items: result, error: "" }) }
      } catch (error) { if (!controller.signal.aborted) setLoaded({ key: listKey, items: [], error: error instanceof Error ? error.message : "No se pudieron consultar los indicadores." }) }
    })()
    return () => controller.abort()
  }, [listKey, valid])
  useEffect(() => {
    const controller = new AbortController()
    if (!selectedDef || !raw || !company || !token || !valid) return
    if (!Number.isInteger(detailYear) || detailYear < 2000 || detailYear > 2100 || !validPeriod(effective)) {
      setDetailData({ key: detailKey, series: [], comparison: "", error: "Selecciona un año y período válidos para el detalle.", historyError: "" })
      return
    }
    void (async () => {
      try {
        const result = await getAnalyticsDetail(selectedDef.code, company.id, effective, raw, controller.signal)
        let series: Point[] = [], historyError = "", comparison = "Sin dos observaciones reales comparables"
        try {
          const historyPeriod = { start: `${selectedDef.frequency === "ANNUAL" ? Math.max(2000, detailYear - 2) : detailYear}-01-01`, end: `${detailYear}-12-31` }
          series = await getAnalyticsHistory(selectedDef.code, company.id, historyPeriod, raw, controller.signal)
        } catch (error) { historyError = error instanceof Error ? error.message : "No se pudo consultar el histórico." }
        const previous = previousPeriod(effective)
        if (previous.start >= "2000-01-01") {
          try {
            const compared = await getAnalyticsComparison(selectedDef.code, company.id, effective, previous, raw, controller.signal)
            comparison = compared.comparable ? `${compared.difference!.toLocaleString("es-CO", { maximumFractionDigits: 2 })} ${result.definition.unit} entre ${previous.start} a ${previous.end} y ${effective.start} a ${effective.end}` : compared.reason || comparison
          } catch (error) { comparison = `No se pudo consultar la comparación: ${error instanceof Error ? error.message : "Intenta nuevamente."}` }
        }
        if (!controller.signal.aborted) setDetailData({ key: detailKey, ...result, series, comparison, error: "", historyError })
      } catch (error) { if (!controller.signal.aborted) setDetailData({ key: detailKey, series: [], comparison: "", error: error instanceof Error ? error.message : "No se pudo consultar el detalle.", historyError: "" }) }
    })()
    return () => controller.abort()
  }, [detailKey, raw, valid])
  useEffect(() => {
    const controller = new AbortController()
    if (!company || !token) return
    void readAll("/api/sst-indicators", controller.signal).then(items => {
      if (items.some(i => i.companyId !== company.id)) throw new Error("Los informes no corresponden a la empresa de la sesión.")
      if (!controller.signal.aborted) setReports({ key: sessionKey, items: items as unknown as SstIndicatorReport[], error: "" })
    }).catch(error => { if (!controller.signal.aborted) setReports({ key: sessionKey, items: [], error: error.message }) })
    return () => controller.abort()
  }, [sessionKey])
  function openDetail(code: string) { setCategory(definitions.find(d => d.code === code)!.category); setDetail(code); setDetailYear(year); setMonth(mode === "MONTHLY" ? index : Number(today().slice(5, 7))) }
  const visible = items.filter(item => `${item.code} ${definitions.find(d => d.code === item.code)?.name}`.toLocaleLowerCase().includes(query.toLocaleLowerCase()))
  const hasExportResults = detail ? !!selected?.item && hasRecordedResult(selected.item) : items.some(hasRecordedResult)
  async function download() {
    if (!company || exporting || !hasExportResults) return
    const context = useAuthStore.getState(); setExporting(true)
    try {
      const requested = detail ? effective : period
      // Keep the server download permission check; custom layout must not bypass it.
      await exportAnalytics(requested, { code: detail ?? undefined, category })
      const remote = await getAnalyticsDefinitions()
      const { buildIndicatorReportPdf } = await import("@/lib/sst-indicators/report-pdf")
      let reportDefinitions = remote.definitions, reportItems: Indicator[], history: Point[] = [], comparison = ""
      if (detail) {
        const result = await getAnalyticsDetail(detail, company.id, requested, remote.raw)
        reportItems = [result.item]; reportDefinitions = remote.definitions.map(d => d.code === detail ? result.definition : d)
        const historyPeriod = { start: `${result.definition.frequency === "ANNUAL" ? Math.max(2000, detailYear - 2) : detailYear}-01-01`, end: `${detailYear}-12-31` }
        history = await getAnalyticsHistory(detail, company.id, historyPeriod, remote.raw)
        const previous = previousPeriod(requested)
        if (previous.start >= "2000-01-01") {
          const compared = await getAnalyticsComparison(detail, company.id, requested, previous, remote.raw)
          comparison = compared.comparable ? `${compared.difference!.toLocaleString("es-CO", { maximumFractionDigits: 2 })} ${result.definition.unit} entre ${previous.start} a ${previous.end} y ${requested.start} a ${requested.end}.` : ""
        }
      } else reportItems = await getAnalyticsResults(company.id, requested, remote.raw, category)
      const blob = await buildIndicatorReportPdf({ companyName: company.name, period: requested, definitions: reportDefinitions, items: reportItems, scope: detail ? "indicator" : category ? "category" : "general", history, comparison })
      if (context.company?.id !== useAuthStore.getState().company?.id || context.accessToken !== useAuthStore.getState().accessToken) return
      await downloadCorporatePdfBlob(blob, { documentName: "Indicadores SST", companyName: company.name, nit: company.nit ?? undefined }, `indicadores-sst-${detail ?? category ?? "general"}-${year}.pdf`)
    } catch (error) { toast.error((error as Error).message) } finally { setExporting(false) }
  }
  async function originalPdf(report: SstIndicatorReport) {
    const context = useAuthStore.getState(); setReportBusy(true)
    try { const blob = await exportSstIndicatorReport(report.id); if (context.company?.id === useAuthStore.getState().company?.id && context.accessToken === useAuthStore.getState().accessToken) await downloadCorporatePdfBlob(blob, { documentName: "Informe original de indicadores SST" }, `indicadores-sst-original-${report.year}-${report.id}.pdf`) } catch (error) { toast.error((error as Error).message) } finally { setReportBusy(false) }
  }
  async function generateOriginal() {
    if (!valid || !company || reportBusy) return
    const companyId = company.id, sessionToken = token; setReportBusy(true)
    const periodValue = mode === "CUSTOM" ? "CUSTOM" : mode === "ANNUAL" ? "YEAR" : mode === "MONTHLY" ? String(index).padStart(2, "0") : `${mode === "QUARTER" ? "Q" : "S"}${index}`
    try {
      const report = await generateSstIndicatorReport({ year, period: mode as SstIndicatorPeriod, periodValue, startDate: mode === "CUSTOM" ? customStart : null, endDate: mode === "CUSTOM" ? customEnd : null })
      if (report.companyId !== companyId) throw new Error("El informe generado no corresponde a la empresa de la sesión.")
      if (useAuthStore.getState().company?.id === companyId && useAuthStore.getState().accessToken === sessionToken) { setReports(current => ({ key: sessionKey, items: [report, ...(current?.key === sessionKey ? current.items : [])], error: "" })); toast.success("Informe original guardado con la metodología existente") }
    } catch (error) { toast.error((error as Error).message) } finally { setReportBusy(false) }
  }
  return <div className="mx-auto max-w-7xl space-y-5" aria-busy={busy}>
    <header className="flex flex-wrap items-start justify-between gap-3"><div><p className="mb-1 flex items-center gap-2 text-xs text-muted-foreground"><Building2 className="h-3.5 w-3.5" />{company?.name}</p><h1 className="flex items-center gap-2 text-2xl font-bold"><BarChart3 className="h-6 w-6 text-blue-600" />Indicadores SST</h1><p className="mt-1 text-sm text-muted-foreground">Estructura, proceso y resultado del SG-SST</p></div><div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => setRevision(r => r + 1)} disabled={busy}><RefreshCw className={`mr-2 h-4 w-4 ${busy ? "animate-spin" : ""}`} />Actualizar</Button><Button onClick={download} disabled={exporting || busy || !valid || !!failure || !hasExportResults || (detail ? !validPeriod(effective) : false)} title={!hasExportResults ? "No hay resultados registrados para exportar" : undefined}><Download className="mr-2 h-4 w-4" />{exporting ? "Descargando..." : "Descargar PDF"}</Button></div></header>
    <section aria-label="Filtros de indicadores" className="flex flex-wrap items-end gap-3 border-y py-4"><div className="w-28 space-y-1"><Label htmlFor="sst-year">Año</Label><Input id="sst-year" type="number" min={2000} max={2100} value={year || ""} onChange={e => setYear(Number(e.target.value))} /></div><div className="min-w-40 space-y-1"><Label htmlFor="sst-period">Período</Label><select id="sst-period" className={selectClass} value={mode} onChange={e => { setMode(e.target.value); setIndex(1) }}>{[["ANNUAL", "Anual"], ["SEMESTER", "Semestral"], ["QUARTER", "Trimestral"], ["MONTHLY", "Mensual"], ["CUSTOM", "Personalizado"]].map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></div>
      {mode !== "ANNUAL" && mode !== "CUSTOM" && <div className="min-w-40 space-y-1"><Label htmlFor="sst-period-index">Detalle del período</Label><select id="sst-period-index" className={selectClass} value={index} onChange={e => setIndex(Number(e.target.value))}>{Array.from({ length: mode === "MONTHLY" ? 12 : mode === "QUARTER" ? 4 : 2 }, (_, i) => <option key={i} value={i + 1}>{mode === "MONTHLY" ? monthName(i + 1) : `${mode === "QUARTER" ? "Trimestre" : "Semestre"} ${i + 1}`}</option>)}</select></div>}
      {mode === "CUSTOM" && <><div className="space-y-1"><Label htmlFor="sst-start">Desde</Label><Input id="sst-start" type="date" value={customStart} onChange={e => setCustomStart(e.target.value)} /></div><div className="space-y-1"><Label htmlFor="sst-end">Hasta</Label><Input id="sst-end" type="date" value={customEnd} onChange={e => setCustomEnd(e.target.value)} /></div></>}
      <div className="min-w-44 flex-1 space-y-1"><Label htmlFor="sst-search">Buscar indicador</Label><div className="relative"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input id="sst-search" className="pl-9" placeholder="Nombre o código" value={query} onChange={e => setQuery(e.target.value)} /></div></div>
    </section>
    <div className="min-w-0 space-y-1">
      <Label htmlFor="sst-indicator">Seleccionar indicador</Label>
      <select id="sst-indicator" className={selectClass} value={detail ?? ""} disabled={!definitions.length || !!failure} onChange={e => { if (e.target.value) openDetail(e.target.value); else { setDetail(null); setCategory(null) } }}>
        <option value="">Todos los indicadores</option>
        {(Object.keys(categories) as Category[]).map(key => <optgroup key={key} label={categories[key].name}>{definitions.filter(def => def.category === key).map(def => <option key={def.code} value={def.code}>{def.code} · {def.name}</option>)}</optgroup>)}
      </select>
    </div>
    {!valid && <p role="alert" className="text-sm text-destructive">Selecciona un año y un rango válidos.</p>}{failure && <p role="alert" className="text-sm text-destructive">{failure}</p>}
    {(category || detail) && <nav className="flex flex-wrap items-center gap-2 text-sm"><Button variant="ghost" size="sm" onClick={() => { if (detail) setDetail(null); else setCategory(null) }}><ArrowLeft className="mr-2 h-4 w-4" />{detail ? `Volver a ${categories[category!].name.toLowerCase()}` : "Volver al resumen"}</Button><span className="text-muted-foreground">Indicadores SST / {category && categories[category].name}{selectedDef && ` / ${selectedDef.name}`}</span></nav>}
    {valid && !failure && (busy ? <div role="status" className="flex items-center justify-center gap-2 py-12 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" />Consultando indicadores...</div> : !detail ? <>
      {!category && <><IndicatorAvailability items={items} /><IndicatorCategoryCards items={items} catalog={definitions} onSelect={setCategory} onDetail={openDetail} /></>}
      {category && <section aria-label={`Indicadores de ${categories[category].name.toLowerCase()}`} className="space-y-4"><div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3"><div className="flex items-center gap-3"><span aria-hidden="true" className={`h-8 w-1 rounded-full ${categoryAppearance[category].dot}`} /><div><h2 className="text-lg font-semibold">Indicadores de {categories[category].name.toLowerCase()}</h2><p className="text-xs text-muted-foreground">{visible.length} de {categories[category].count} indicadores</p></div></div><span className="flex items-center gap-2 text-xs text-muted-foreground"><CalendarDays className="h-4 w-4" />{period.start} a {period.end}</span></div><div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{visible.map(item => <IndicatorResultCard key={item.code} item={item} def={definitions.find(d => d.code === item.code)!} state={<ResultState item={item} def={definitions.find(d => d.code === item.code)!} />} onDetail={openDetail} />)}</div>{!visible.length && <p className="py-8 text-center text-muted-foreground">No hay indicadores que coincidan con la búsqueda.</p>}</section>}
    </> : !selected ? <p role="status" className="py-10 text-sm text-muted-foreground">Consultando detalle e histórico...</p> : selected.error ? <p role="alert" className="text-sm text-destructive">{selected.error}</p> : selected.item && selected.definition && <SstIndicatorDetail def={selected.definition} item={selected.item} year={detailYear} month={month} onYear={setDetailYear} onMonth={setMonth} canAccess={authorized(selected.definition.href)} series={selected.series} comparison={selected.comparison} busy={false} error={selected.historyError} />)}
    <details className="border-t pt-4"><summary className="cursor-pointer text-sm font-semibold">Informes históricos originales (metodología existente)</summary><div className="mt-4 space-y-3"><p className="text-sm text-muted-foreground">Estos documentos conservan los seis cálculos originales. No representan la validación de las 28 fichas.</p><Button variant="outline" size="sm" disabled={reportBusy || !valid} onClick={generateOriginal}><FileText className="mr-2 h-4 w-4" />Generar informe original</Button>{reports?.key === sessionKey && reports.error && <p role="alert" className="text-sm text-destructive">{reports.error}</p>}{reports?.key === sessionKey && reports.items.map(report => <div key={report.id} className="flex flex-wrap items-center justify-between gap-3 border-b py-3 text-sm"><span>{report.year} · {report.periodLabel} · {report.startDate} a {report.endDate}</span><Button variant="outline" size="sm" disabled={reportBusy} onClick={() => originalPdf(report)}><Download className="mr-2 h-4 w-4" />PDF original</Button></div>)}</div></details>
  </div>
}
