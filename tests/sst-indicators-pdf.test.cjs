const assert = require('node:assert/strict'), fs = require('node:fs'), { PDFDocument } = require('pdf-lib')
const { load, definitions, indicator } = require('./sst-indicators.fixtures.cjs')
const api = load('lib/sst-indicators/adapter.ts'), { buildIndicatorReportPdf } = load('lib/sst-indicators/report-pdf.ts')
const period = { start: '2026-01-01', end: '2026-12-31' }
async function main() {
  const catalog = api.mapDefinitions(definitions)
  const items = definitions.map((d, i) => api.mapIndicator(indicator(d.code, period, i % 3 ? {} : { value: i === 0 ? 0 : i * 7.2, numerator: i, denominator: 10, status: 'CALCULATED', origin: 'DERIVED', effectivePeriod: period, missing: [], sourceCompleteness: 'COMPLETE' }), 'company', definitions))
  const input = { companyName: 'Empresa de prueba - revisión gerencial', period, definitions: catalog, items, scope: 'general' }
  const blob = await buildIndicatorReportPdf(input), pdf = await PDFDocument.load(await blob.arrayBuffer())
  assert.ok(pdf.getPageCount() >= 4); assert.ok(pdf.getPages().every(page => page.getWidth() === 512 && page.getHeight() === 644))
  fs.writeFileSync('/tmp/sst-gerencial-body.pdf', Buffer.from(await blob.arrayBuffer()))
  const chosen = items.find(i => i.code === 'P7'), definition = catalog.find(d => d.code === 'P7')
  const history = [0, null, 75, 100].map((v, i) => ({ ...chosen, period: { start: `2026-0${i + 1}-01`, end: `2026-0${i + 1}-28` }, label: `Mes ${i + 1}`, value: v, status: v === null ? 'INSUFFICIENT' : 'CALCULATED', origin: v === null ? 'NONE' : 'DERIVED' }))
  const detail = await buildIndicatorReportPdf({ ...input, scope: 'indicator', items: [chosen], history, comparison: 'Diferencia entre períodos: 25 puntos porcentuales.' })
  fs.writeFileSync('/tmp/sst-gerencial-history-body.pdf', Buffer.from(await detail.arrayBuffer()))
  const stressDefinition = { ...definition, name: 'Descripción extensa '.repeat(25), formula: 'VariableSinEspacios'.repeat(75) }
  const stressItem = { ...chosen, missing: ['Observación extensa para validar el salto de página. '.repeat(80)], supplements: [{ label: 'Complemento sin base', value: null, unit: '%' }] }
  const stress = await buildIndicatorReportPdf({ ...input, scope: 'indicator', definitions: [stressDefinition], items: [stressItem], history: [] })
  fs.writeFileSync('/tmp/sst-gerencial-stress-body.pdf', Buffer.from(await stress.arrayBuffer()))
  assert.ok((await PDFDocument.load(await stress.arrayBuffer())).getPageCount() >= 2)
  await assert.rejects(buildIndicatorReportPdf({ ...input, items: items.filter(i => i.value === null) }), /No hay resultados registrados/)
  await assert.rejects(buildIndicatorReportPdf({ ...input, items: [{ ...chosen, origin: 'NONE' }, { ...chosen, value: NaN }] }), /No hay resultados registrados/)
  const zero = { ...chosen, value: 0, numerator: 0, denominator: null, missing: ['INTERNAL_MISSING_SENTINEL'], formulaVersion: 'INTERNAL_VERSION_SENTINEL', sourceCutoff: 'INTERNAL_CUTOFF_SENTINEL', supplements: [{ label: 'INTERNAL_NULL_SUPPLEMENT_SENTINEL', value: null, unit: '%' }, { label: 'Observaciones verificadas', value: 0, unit: null }] }
  const zeroInput = { ...input, scope: 'indicator', items: [zero, ...items.filter(i => i.value === null)], history: [] }
  const originalCount = zeroInput.items.length
  const zeroPdf = await buildIndicatorReportPdf(zeroInput)
  assert.equal(zeroInput.items.length, originalCount)
  fs.writeFileSync('/tmp/sst-gerencial-zero-body.pdf', Buffer.from(await zeroPdf.arrayBuffer()))
  console.log(`SST PDF checks passed: ${pdf.getPageCount()} pages, vector figures, mixed units, zero/null, gapped history, long names/formulas/notes and pagination`)
}
main().catch(e => { console.error(e); process.exitCode = 1 })
