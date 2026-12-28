import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib"
import { categories, type Definition } from "./catalog"
import { displayValue, hasRecordedResult, type Indicator, type Period, type Point } from "./model"
import { documentBodyGeometry, PDF_BODY_LAYOUT_ID, PDF_DOCUMENT_STANDARD } from "../pdf/document-standard"

export type IndicatorReportInput = {
  companyName: string; period: Period; definitions: Definition[]; items: Indicator[]
  scope: "general" | "category" | "indicator"; history?: Point[]; comparison?: string
}
const colors = { ink: rgb(.12, .16, .21), navy: rgb(.07, .20, .37), blue: rgb(.14, .43, .76), green: rgb(.12, .48, .34), amber: rgb(.68, .40, .08), red: rgb(.66, .19, .22), gray: rgb(.40, .44, .49), light: rgb(.90, .93, .96), line: rgb(.75, .79, .83) }
const clean = (value: unknown) => String(value ?? "").replace(/[\u00a0\u202f]/g, " ").replace(/[–—]/g, "-").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/≥/g, ">=").replace(/≤/g, "<=").replace(/→/g, "->").replace(/[^\x20-\xff\n]/g, "?")
const number = (value: number | null) => value === null ? "" : value.toLocaleString("es-CO", { maximumFractionDigits: 2 })
const date = (value: string) => new Date(value + "T12:00:00Z").toLocaleDateString("es-CO", { day: "2-digit", month: "long", year: "numeric", timeZone: "America/Bogota" })

/** Source body matches the existing corporate crop at 1:1; header/footer are applied unchanged afterwards. */
export async function buildIndicatorReportPdf(input: IndicatorReportInput): Promise<Blob> {
  input = { ...input, items: input.items.filter(hasRecordedResult) }
  if (!input.items.length) throw new Error("No hay resultados registrados para exportar en el período seleccionado.")
  if (input.items.some(item => !input.definitions.some(d => d.code === item.code))) throw new Error("No hay fichas completas para generar el informe.")
  const pdf = await PDFDocument.create()
  pdf.setKeywords([PDF_BODY_LAYOUT_ID])
  const body = await pdf.embedFont(StandardFonts.TimesRoman), bold = await pdf.embedFont(StandardFonts.TimesRomanBold), italic = await pdf.embedFont(StandardFonts.TimesRomanItalic)
  const chartFont = await pdf.embedFont(StandardFonts.Helvetica), chartBold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const geometry = documentBodyGeometry()
  const left = 22, right = geometry.sourceWidth - 22, top = geometry.sourceHeight - 22, bottom = 22, width = right - left
  let page: PDFPage = pdf.addPage([geometry.sourceWidth, geometry.sourceHeight]), y = top, tableNumber = 0, figureNumber = 0
  const addPage = () => { page = pdf.addPage([geometry.sourceWidth, geometry.sourceHeight]); y = top }
  function ensure(height: number) { if (y - height < bottom) addPage() }
  function lines(value: unknown, font: PDFFont, size: number, maxWidth = width): string[] {
    const result: string[] = []
    for (const paragraph of clean(value).split("\n")) {
      let current = ""
      for (const word of paragraph.split(/\s+/).filter(Boolean)) {
        const candidate = current ? `${current} ${word}` : word
        if (font.widthOfTextAtSize(candidate, size) <= maxWidth) { current = candidate; continue }
        if (current) result.push(current)
        current = ""
        for (const char of word) {
          if (font.widthOfTextAtSize(current + char, size) > maxWidth) { result.push(current); current = "" }
          current += char
        }
      }
      result.push(current)
    }
    return result
  }
  function draw(value: unknown, x: number, baseline: number, font = body, size = 12, color = colors.ink) { page.drawText(clean(value), { x, y: baseline, font, size, color }) }
  function paragraph(value: string, options: { font?: PDFFont; size?: number; leading?: number; color?: ReturnType<typeof rgb> } = {}) {
    const font = options.font ?? body, size = options.size ?? 12, leading = options.leading ?? PDF_DOCUMENT_STANDARD.bodyLeadingPt
    for (const line of lines(value, font, size)) { ensure(leading); draw(line, left, y - size, font, size, options.color); y -= leading }
    y -= 6
  }
  function heading(title: string) { ensure(60); y -= 6; paragraph(title, { font: bold, size: 15, leading: 20, color: colors.navy }) }
  function caption(kind: "Tabla" | "Figura", title: string) {
    ensure(70)
    paragraph(`${kind} ${kind === "Tabla" ? ++tableNumber : ++figureNumber}`, { font: bold, size: 11, leading: 14 })
    paragraph(title, { font: italic, size: 12, leading: 16 })
  }
  function note(text: string) { paragraph(`Nota. ${text}`, { font: italic, size: 10, leading: 14, color: colors.gray }) }
  function table(title: string, headers: string[], rows: string[][], weights: number[]) {
    const sum = weights.reduce((n, v) => n + v, 0), widths = weights.map(v => width * v / sum), size = 10.5, leading = 14
    const headLines = headers.map((h, i) => lines(h, bold, size, widths[i] - 12)), headHeight = Math.max(...headLines.map(l => l.length)) * leading + 14
    const firstRowHeight = rows.length ? Math.max(...headers.map((_, i) => lines(rows[0][i] ?? "", body, size, widths[i] - 12).length)) * leading + 12 : 0
    ensure(Math.min(top - bottom, 50 + headHeight + firstRowHeight))
    caption("Tabla", title)
    function header(continuation = false) {
      ensure(headHeight + 35)
      if (continuation) { paragraph(`${title} (continuación)`, { font: italic, size: 10, leading: 14 }) }
      page.drawLine({ start: { x: left, y }, end: { x: right, y }, thickness: 1, color: colors.navy })
      let x = left
      headLines.forEach((column, i) => { column.forEach((line, j) => draw(line, x + 6, y - 15 - j * leading, bold, size, colors.navy)); x += widths[i] })
      y -= headHeight
      page.drawLine({ start: { x: left, y }, end: { x: right, y }, thickness: .65, color: colors.navy })
    }
    header()
    for (const row of rows) {
      const columns = headers.map((_, i) => lines(row[i] ?? "", body, size, widths[i] - 12)), count = Math.max(...columns.map(l => l.length))
      const rowHeight = count * leading + 12
      if (rowHeight > y - bottom && rowHeight <= top - bottom - headHeight - 35) { addPage(); header(true) }
      let offset = 0
      while (offset < count) {
        if (y - 30 < bottom) { addPage(); header(true) }
        const remaining = Math.max(1, Math.floor((y - bottom - 12) / leading)), chunk = Math.min(count - offset, remaining)
        let x = left
        columns.forEach((column, i) => { column.slice(offset, offset + chunk).forEach((line, j) => draw(line, x + 6, y - 15 - j * leading, body, size)); x += widths[i] })
        y -= chunk * leading + 12; offset += chunk
        page.drawLine({ start: { x: left, y }, end: { x: right, y }, thickness: .3, color: colors.line })
        if (offset < count) { addPage(); header(true) }
      }
    }
    y -= 13
  }
  const available = input.items
  const title = input.scope === "indicator" ? `Ficha gerencial | ${input.items[0].code}` : input.scope === "category" ? `Indicadores de ${categories[input.definitions.find(d => d.code === input.items[0].code)!.category].name.toLowerCase()}` : "Informe gerencial de indicadores SST"
  paragraph(title, { font: bold, size: 21, leading: 26, color: colors.navy })
  paragraph(input.companyName, { font: bold, size: 13, leading: 19 })
  paragraph(`Período de consulta: ${date(input.period.start)} a ${date(input.period.end)}.`, { size: 11, leading: 17, color: colors.gray })
  note("El informe presenta exclusivamente los indicadores con resultados registrados para el período consultado.")
  heading("Resumen ejecutivo")
  paragraph(`Se presentan ${input.items.length} indicadores con sus resultados, unidades de medida y métodos de cálculo. La información se organiza por categoría para facilitar su análisis y seguimiento.`)
  const presentCategories = (Object.keys(categories) as (keyof typeof categories)[]).filter(key => input.items.some(i => input.definitions.find(d => d.code === i.code)?.category === key))
  table("Indicadores reportados por categoría", ["Categoría", "Indicadores reportados"], presentCategories.map(key => [categories[key].name, String(input.items.filter(i => input.definitions.find(d => d.code === i.code)?.category === key).length)]), [3, 2])
  ensure(180)
  caption("Figura", "Distribución de los indicadores reportados")
  const chartX = left + 92, chartWidth = width - 140
  const maxCount = Math.max(...presentCategories.map(key => input.items.filter(i => input.definitions.find(d => d.code === i.code)?.category === key).length))
  for (const key of presentCategories) {
    const list = input.items.filter(i => input.definitions.find(d => d.code === i.code)?.category === key), count = list.filter(i => i.status === "CALCULATED").length
    draw(categories[key].name, left, y - 12, chartFont, 10)
    page.drawRectangle({ x: chartX, y: y - 17, width: chartWidth, height: 14, color: colors.light })
    if (count) page.drawRectangle({ x: chartX, y: y - 17, width: chartWidth * count / maxCount, height: 14, color: colors.blue })
    draw(String(count), chartX + chartWidth + 9, y - 13, chartBold, 10); y -= 30
  }
  note("Las barras representan el número de indicadores incluidos en cada categoría, no un porcentaje global de cumplimiento.")
  function percentChart(list: Indicator[]) {
    if (!list.length) return
    ensure(180 + list.length * 25)
    caption("Figura", "Resultados porcentuales por indicador")
    const x = left + 40, plotWidth = width - 96, maximum = Math.max(100, ...list.map(i => i.value!)), graphTop = y
    for (const tick of [0, maximum / 2, maximum]) {
      const px = x + tick / maximum * plotWidth
      page.drawLine({ start: { x: px, y: graphTop }, end: { x: px, y: graphTop - list.length * 25 }, thickness: .35, color: colors.line })
    }
    for (const item of list) {
      draw(item.code, left, y - 13, chartBold, 10)
      if (item.value! > 0) page.drawRectangle({ x, y: y - 17, width: item.value! / maximum * plotWidth, height: 12, color: colors.blue })
      else page.drawCircle({ x, y: y - 11, size: 2, color: colors.blue })
      draw(`${number(item.value)}%`, x + item.value! / maximum * plotWidth + 7, y - 13, chartFont, 9); y -= 25
    }
    y -= 5; draw("0", x, y - 9, chartFont, 9, colors.gray); draw(`${number(maximum / 2)}%`, x + plotWidth / 2 - 12, y - 9, chartFont, 9, colors.gray); draw(`${number(maximum)}%`, x + plotWidth - 15, y - 9, chartFont, 9, colors.gray); y -= 27
    note("Cada indicador mide un aspecto diferente del SG-SST. Los porcentajes se interpretan según su fórmula y meta; no deben sumarse ni promediarse entre sí.")
  }
  if (input.scope !== "indicator") {
    const percentage = available.filter(i => input.definitions.find(d => d.code === i.code)?.unit === "%")
    if (percentage.length) { addPage(); heading("Lectura visual de resultados"); for (let i = 0; i < percentage.length; i += 12) percentChart(percentage.slice(i, i + 12)) }
    for (const [index, key] of presentCategories.entries()) {
      if (index > 0 || !percentage.length) addPage()
      heading(`Indicadores de ${categories[key].name.toLowerCase()}`)
      const list = input.items.filter(i => input.definitions.find(d => d.code === i.code)?.category === key)
      const hasTargets = list.some(i => input.definitions.find(d => d.code === i.code)!.target !== null)
      table(`Resultados de ${categories[key].name.toLowerCase()}`, ["Código", "Indicador", "Resultado", ...(hasTargets ? ["Meta"] : [])], list.map(i => { const def = input.definitions.find(d => d.code === i.code)!; return [i.code, def.name, displayValue(i, def), ...(hasTargets ? [def.target === null ? "" : `${number(def.target)} ${def.unit}`] : [])] }), hasTargets ? [.8, 3.4, 1.4, 1.4] : [.8, 4, 1.8])
      note(`Fuente: registros del SG-SST de ${input.companyName}.`)
    }
  }
  if (input.scope !== "indicator") {
    addPage(); heading("Métodos de cálculo e insumos")
    paragraph("Se relacionan las fórmulas y los datos utilizados para los indicadores presentados en el informe.", { size: 11, leading: 18 })
    for (const key of presentCategories) {
      const list = input.items.filter(i => input.definitions.find(d => d.code === i.code)?.category === key)
      table(`Métodos de ${categories[key].name.toLowerCase()}`, ["Indicador y resultado", "Fórmula e insumos"], list.map(item => {
        const def = input.definitions.find(d => d.code === item.code)!
        const details = [def.formula, ...(item.numerator !== null ? [`${def.numerator}: ${number(item.numerator)}`] : []), ...(def.denominator && item.denominator !== null ? [`${def.denominator}: ${number(item.denominator)}`] : []), ...(def.target !== null ? [`Meta: ${number(def.target)} ${def.unit}`] : []), ...(item.effectivePeriod ? [`Período: ${item.effectivePeriod.start} a ${item.effectivePeriod.end}`] : [])]
        return [`${item.code}. ${def.name}\n${displayValue(item, def)}`, details.join("\n")]
      }), [2, 4])
      for (const item of list) for (const s of item.supplements) if (s.value !== null) paragraph(`${item.code} - ${s.label}: ${number(s.value)} ${s.unit ?? ""}.`, { size: 11, leading: 17 })
    }
    note(`Fuente: registros del SG-SST de ${input.companyName}.`)
  }
  for (const item of input.scope === "indicator" ? input.items : []) {
    const def = input.definitions.find(d => d.code === item.code)!
    addPage(); heading(`${item.code}. ${def.name}`)
    paragraph(`Resultado: ${displayValue(item, def)}.`, { font: bold, size: 14, leading: 20, color: colors.navy })
    table("Método de cálculo y datos del indicador", ["Elemento", "Descripción"], [
      ["Método de cálculo", def.formula], ...(item.numerator !== null ? [[def.numerator, number(item.numerator)]] : []), ...(def.denominator && item.denominator !== null ? [[def.denominator, number(item.denominator)]] : []),
      ["Unidad", def.unit], ...(def.target !== null ? [["Meta", `${number(def.target)} ${def.unit}`]] : []),
      ...(item.effectivePeriod ? [["Período del resultado", `${date(item.effectivePeriod.start)} a ${date(item.effectivePeriod.end)}`]] : []),
    ], [2, 4])
    for (const s of item.supplements) if (s.value !== null) paragraph(`${s.label}: ${number(s.value)} ${s.unit ?? ""}.`, { size: 11, leading: 17 })
    note(`Fuente: registros del SG-SST de ${input.companyName}.`)
  }
  if (input.scope === "indicator") {
    const def = input.definitions.find(d => d.code === input.items[0].code)!, history = input.history ?? []
    const real = history.filter(hasRecordedResult)
    if (real.length || input.comparison) { addPage(); heading("Evolución y comparación") }
    if (real.length) {
        ensure(230); caption("Figura", `Evolución de ${def.code} (${def.unit})`)
        const x = left + 45, plotWidth = width - 65, chartHeight = 135, high = Math.max(1, ...real.map(p => p.value!)), low = Math.min(0, ...real.map(p => p.value!))
        const base = y - chartHeight, pointX = (index: number) => x + (history.length === 1 ? plotWidth / 2 : index / (history.length - 1) * plotWidth), pointY = (value: number) => base + (value - low) / (high - low) * chartHeight
        for (const tick of [low, (low + high) / 2, high]) { const py = pointY(tick); page.drawLine({ start: { x, y: py }, end: { x: x + plotWidth, y: py }, thickness: .4, color: colors.line }); draw(number(tick), left, py - 3, chartFont, 9) }
        history.forEach((p, i) => {
          if (!hasRecordedResult(p)) return
          const previous = history[i - 1]
          if (i > 0 && hasRecordedResult(previous) && previous.formulaVersion === p.formulaVersion) page.drawLine({ start: { x: pointX(i - 1), y: pointY(previous.value!) }, end: { x: pointX(i), y: pointY(p.value!) }, thickness: 1.7, color: colors.blue })
          page.drawCircle({ x: pointX(i), y: pointY(p.value!), size: 3, color: colors.blue })
        })
        for (const i of [...new Set([0, Math.floor((history.length - 1) / 2), history.length - 1])]) draw(history[i].period.start.slice(0, 7), Math.min(right - 46, Math.max(left, pointX(i) - 18)), base - 19, chartFont, 9)
        y = base - 34
        note("La figura representa los resultados registrados. Las líneas se interrumpen cuando no existen observaciones comparables.")
      const hasInputs = real.some(p => p.numerator !== null || p.denominator !== null)
      table("Resultados históricos del indicador", ["Período", "Resultado", ...(hasInputs ? ["Datos de cálculo"] : [])], real.map(p => [`${p.period.start}\na ${p.period.end}`, displayValue(p, def), ...(hasInputs ? [[...(p.numerator !== null ? [`${def.numerator}: ${number(p.numerator)}`] : []), ...(def.denominator && p.denominator !== null ? [`${def.denominator}: ${number(p.denominator)}`] : [])].join("\n")] : [])]), hasInputs ? [2, 1.2, 3.2] : [3, 2])
    }
    if (input.comparison) { heading("Comparación entre períodos"); paragraph(input.comparison) }
  }
  pdf.setTitle(title); pdf.setAuthor("SafeCloud"); pdf.setSubject("Indicadores SST - consulta de datos reales")
  const bytes = await pdf.save()
  return new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], { type: "application/pdf" })
}
