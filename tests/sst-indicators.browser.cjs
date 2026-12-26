const assert = require('node:assert/strict'), crypto = require('node:crypto'), path = require('node:path')
const { definitions, indicator } = require('./sst-indicators.fixtures.cjs')
const { PDFDocument } = require('pdf-lib')
const { chromium } = require(process.env.PLAYWRIGHT_PATH || '/Users/cristiancortes/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')
require('@next/env').loadEnvConfig(path.resolve(__dirname, '..'), true, { info() {}, error() {} })
if (!process.env.SESSION_JWT_SECRET || process.env.SESSION_JWT_ALGORITHM !== 'HS256') throw Error('Local HS256 configuration required')
const h = Buffer.from(JSON.stringify({ alg: 'HS256' })).toString('base64url'), p = Buffer.from(JSON.stringify({ sub: 'isolated-browser-test', role: 'ADMIN_COMPANY', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')
const token = `${h}.${p}.${crypto.createHmac('sha256', process.env.SESSION_JWT_SECRET).update(`${h}.${p}`).digest('base64url')}`
const modules = [{ id: 'sst', code: 'SG_SST', name: 'Gestión del SG-SST', parentId: null, index: 1, children: [{ id: 'indicators', code: 'SST_INDICATORS', name: 'Indicadores SST', parentId: 'sst', index: 1 }] }]
const structureResults = { E1: { value: 1, target: 1 }, E2: { value: 50, target: 100 }, E3: { value: 100, target: 100 }, E4: { value: 1, target: null } }
for (const def of definitions) if (structureResults[def.code]) def.target = structureResults[def.code].target
let browser
async function run() {
  const pdf = await PDFDocument.create(); pdf.addPage().drawText('SafeCloud | API indicator export test'); const pdfBytes = Buffer.from(await pdf.save())
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true })
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } }), origin = 'http://localhost:3001', writes = [], errors = [], requests = []
  await context.addCookies([{ name: 'sgc_session', value: token, url: origin }])
  await context.addInitScript(({ token, modules }) => localStorage.setItem('sgc_auth', JSON.stringify({ state: { accessToken: token, modules, company: { id: 'company', name: 'Empresa de prueba', nit: '900123456' } }, version: 0 })), { token, modules })
  const page = await context.newPage()
  page.on('pageerror', e => errors.push(e.message))
  let fail = false, foreign = false, downloadForbidden = false
  const result = (code, period) => indicator(code, period, structureResults[code] ? { ...structureResults[code], effectivePeriod: period, status: 'CALCULATED', origin: 'DERIVED', sourceCompleteness: 'COMPLETE', missing: [] } : code === 'P7' ? { value: 0, numerator: 0, denominator: 3, effectivePeriod: period, status: 'CALCULATED', origin: 'DERIVED', sourceCompleteness: 'COMPLETE', missing: [] } : {})
  await page.route('**/api/**', async route => {
    const request = route.request(), url = new URL(request.url()), pathname = url.pathname
    requests.push(pathname)
    if (request.method() !== 'GET') writes.push(pathname)
    let data = [], status = 200
    const period = { start: url.searchParams.get('startDate'), end: url.searchParams.get('endDate') }
    if (pathname === '/api/modules/me') data = modules
    else if (pathname === '/api/company/me' || pathname === '/api/company/company') data = { id: 'company', name: 'Empresa de prueba', nit: '900123456' }
    else if (pathname.startsWith('/api/user/')) data = { id: 'isolated-browser-test', name: 'Prueba' }
    else if (pathname.endsWith('/unread-count')) data = { count: 0 }
    else if (pathname === '/api/notifications') data = { items: [], total: 0 }
    else if (pathname === '/api/sst-indicators') data = { items: [], total: 0 }
    else if (pathname.endsWith('/definitions')) data = { definitions, counts: { structure: 9, process: 9, result: 10 } }
    else if (pathname.endsWith('/export')) { if (downloadForbidden) { await route.fulfill({ status: 403, json: { ok: false, message: 'Sin permiso de descarga' } }); return } await route.fulfill({ contentType: 'application/pdf', body: pdfBytes }); return }
    else if (pathname.endsWith('/summary') || pathname.includes('/categories/')) {
      const category = pathname.includes('/categories/') ? pathname.split('/').at(-1) : null
      data = { company: { id: foreign ? 'foreign-company' : 'company' }, requestedPeriod: period, indicators: definitions.filter(d => !category || d.category === category).map(d => result(d.code, period)) }
      if (fail) status = 503
    } else if (pathname.endsWith('/history')) {
      const code = pathname.split('/').at(-2), y = period.start.slice(0, 4), d = definitions.find(d => d.code === code)
      data = { code, requestedPeriod: period, points: [{ start: `${y}-01-01`, end: `${y}-01-31`, value: code === 'P7' ? 0 : null, numerator: code === 'P7' ? 0 : null, denominator: code === 'P7' ? 3 : null, status: code === 'P7' ? 'CALCULATED' : 'INSUFFICIENT', origin: code === 'P7' ? 'DERIVED' : 'NONE', formulaVersion: d.formulaVersion }, { start: `${y}-02-01`, end: `${y}-02-28`, value: null, numerator: null, denominator: null, status: 'INSUFFICIENT', origin: 'NONE', formulaVersion: d.formulaVersion }] }
    } else if (pathname.endsWith('/comparison')) {
      const code = pathname.split('/').at(-2), current = result(code, period), previous = result(code, { start: url.searchParams.get('previousStartDate'), end: url.searchParams.get('previousEndDate') })
      if (code === 'P7') previous.value = 100
      data = { code, current, previous, comparable: code === 'P7', difference: code === 'P7' ? -100 : null, reason: code === 'P7' ? null : 'Faltan observaciones comparables' }
    } else if (pathname.includes('/analytics/indicators/')) {
      const code = pathname.split('/').at(-1); data = { ...result(code, period), definition: definitions.find(d => d.code === code) }
    }
    await route.fulfill({ status, json: { ok: status === 200, data, message: status === 200 ? 'OK' : 'Servidor de indicadores no disponible' } })
  })
  await page.goto(origin + '/dashboard/sst-indicators')
  await page.getByRole('button', { name: 'Ver 10 indicadores', exact: true }).waitFor()
  assert.equal(await page.locator('article li').count(), 28)
  assert.equal(await page.getByRole('switch').count(), 0)
  const structure = page.locator('article').filter({ has: page.getByRole('heading', { name: 'Estructura', exact: true }) })
  await structure.getByText('4 de 9', { exact: true }).waitFor()
  await structure.getByText('2 cumplen meta', { exact: true }).waitFor()
  await structure.getByText('5 sin resultado', { exact: true }).waitFor()
  for (const [code, label] of [['E1', 'Cumple meta'], ['E2', 'No cumple meta'], ['E3', 'Cumple meta'], ['E4', 'Con resultado · Sin meta'], ['E5', 'Por configurar']]) {
    await structure.locator(`[data-indicator-code="${code}"]`).getByText(label, { exact: true }).waitFor()
  }
  for (const name of ['Estructura', 'Proceso', 'Resultado']) {
    const card = page.locator('article').filter({ has: page.getByRole('heading', { name, exact: true }) })
    assert.equal(await card.locator('li').count(), name === 'Resultado' ? 10 : 9)
    assert.equal(await card.locator('[id^="sst-summary-state-"]').count(), name === 'Resultado' ? 10 : 9)
  }
  const processCard = page.locator('article').filter({ has: page.getByRole('heading', { name: 'Proceso', exact: true }) })
  assert.deepEqual(await processCard.locator('li').evaluateAll(rows => rows.map(row => row.dataset.indicatorCode)), ['P7', 'P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P8', 'P9'], 'Indicators with results appear first; remaining codes retain numeric order')
  await page.screenshot({ path: '/tmp/sst-indicators-api-summary.png' })
  await page.setViewportSize({ width: 390, height: 844 })
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  await page.screenshot({ path: '/tmp/sst-indicators-summary-mobile.png', fullPage: true })
  await page.setViewportSize({ width: 1440, height: 1000 })
  const selector = page.getByLabel('Seleccionar indicador', { exact: true })
  assert.equal(await selector.locator('optgroup').count(), 3)
  assert.equal(await selector.locator('option').count(), 29)
  await selector.selectOption('P7')
  await page.getByRole('region', { name: 'Detalle de Participación COPASST en inspecciones', exact: true }).getByText('Calculado · Sin meta definida', { exact: true }).first().waitFor()
  await selector.selectOption('')
  await page.getByRole('button', { name: 'Ver 10 indicadores', exact: true }).waitFor()
  const downloadGeneral = page.waitForEvent('download'); await page.getByRole('button', { name: 'Descargar PDF', exact: true }).click(); await (await downloadGeneral).saveAs('/tmp/sst-gerencial-general.pdf')
  await page.getByRole('button', { name: 'Ver 9 indicadores', exact: true }).nth(1).click()
  const category = page.getByRole('region', { name: 'Indicadores de proceso', exact: true })
  await category.locator('article').first().waitFor(); assert.equal(await category.locator('article').count(), 9)
  const downloadCategory = page.waitForEvent('download'); await page.getByRole('button', { name: 'Descargar PDF', exact: true }).click(); await (await downloadCategory).saveAs('/tmp/sst-gerencial-categoria.pdf')
  await category.locator('article').filter({ has: page.getByRole('heading', { name: 'Participación COPASST en inspecciones', exact: true }) }).getByRole('button', { name: 'Ver detalle', exact: true }).click()
  const detail = page.getByRole('region', { name: 'Detalle de Participación COPASST en inspecciones', exact: true })
  await detail.getByText('Agregado del backend a partir de registros reales', { exact: true }).waitFor()
  assert.ok((await detail.innerText()).includes('0 %'))
  assert.ok((await detail.innerText()).includes('-100 %'))
  assert.ok((await detail.innerText()).includes('sst-p7-v1'))
  const downloadDetail = page.waitForEvent('download'); await page.getByRole('button', { name: 'Descargar PDF', exact: true }).click(); await (await downloadDetail).saveAs('/tmp/sst-gerencial-detalle.pdf')
  await page.getByRole('button', { name: 'Descargar PDF', exact: true }).waitFor({ state: 'visible' })
  downloadForbidden = true
  await page.getByRole('button', { name: 'Descargar PDF', exact: true }).click()
  await page.getByText('Sin permiso de descarga', { exact: true }).waitFor()
  downloadForbidden = false
  await page.screenshot({ path: '/tmp/sst-indicators-api-detail.png', fullPage: true })
  await page.getByRole('button', { name: 'Volver a proceso', exact: true }).click()
  await page.getByRole('button', { name: 'Volver al resumen', exact: true }).click()
  await page.getByRole('button', { name: 'R1 Frecuencia de accidentalidad', exact: true }).click()
  const frequency = page.getByRole('region', { name: 'Detalle de Frecuencia de accidentalidad', exact: true })
  await frequency.getByText('Sin resultado disponible', { exact: true }).waitFor()
  await frequency.getByText('Falta la fuente histórica de esta ficha.', { exact: true }).waitFor()
  assert.equal(await page.getByRole('button', { name: 'Descargar PDF', exact: true }).isDisabled(), true)
  await page.setViewportSize({ width: 390, height: 844 })
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  await page.screenshot({ path: '/tmp/sst-indicators-api-mobile.png', fullPage: true })
  await page.getByRole('button', { name: 'Volver a resultado', exact: true }).click()
  fail = true; await page.getByRole('button', { name: 'Actualizar', exact: true }).click()
  await page.getByRole('alert').filter({ hasText: 'Servidor de indicadores no disponible' }).waitFor()
  assert.equal(await page.getByRole('button', { name: 'Ver detalle', exact: true }).count(), 0)
  fail = false; foreign = true; await page.getByRole('button', { name: 'Actualizar', exact: true }).click()
  await page.getByRole('alert').filter({ hasText: 'empresa de la sesión' }).waitFor()
  assert.ok(!requests.some(p => ['/api/employee', '/api/training', '/api/inspections', '/api/sst-objectives'].includes(p)), 'No direct source queries or client calculations')
  for (const suffix of ['/analytics/export', '/categories/process', '/categories/process/export', '/indicators/P7', '/indicators/P7/history', '/indicators/P7/comparison', '/indicators/P7/export']) assert.ok(requests.some(p => p.endsWith(suffix)), suffix)
  assert.deepEqual(writes, []); assert.deepEqual(errors, [])
  console.log('SST analytics browser passed: 28 fichas, category/detail, real zero/null, server history/comparison, three PDF routes, mobile, failures/tenant isolation, no demos/source queries/writes')
}
run().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => { await browser?.close() })
