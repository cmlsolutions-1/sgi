const assert = require('node:assert/strict'), crypto = require('node:crypto'), path = require('node:path')
const { PDFDocument } = require('pdf-lib')
const { chromium } = require(process.env.PLAYWRIGHT_PATH || '/Users/cristiancortes/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')
require('@next/env').loadEnvConfig(path.resolve(__dirname, '..'), true, { info() {}, error() {} })
// The development signing key stays local; all browser API requests are intercepted.
if (!process.env.SESSION_JWT_SECRET || process.env.SESSION_JWT_ALGORITHM !== 'HS256') throw Error('Local HS256 configuration required')
const header = Buffer.from(JSON.stringify({ alg: 'HS256' })).toString('base64url')
const payload = Buffer.from(JSON.stringify({ sub: 'isolated-browser-test', role: 'ADMIN_COMPANY', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')
const token = `${header}.${payload}.${crypto.createHmac('sha256', process.env.SESSION_JWT_SECRET).update(`${header}.${payload}`).digest('base64url')}`
const modules = [{ id: 'pesv', code: 'PESV', name: 'PESV', parentId: null, index: 1, children: [{ id: 'indicators', code: 'PESV_INDICATORS', name: 'Indicadores y autogestión', parentId: 'pesv', index: 1 }] }]
const protocolId = '577ad074-f2df-4585-8974-f544f782ec2b'
const year = new Date().getFullYear()
const protocol = { id: protocolId, version: 3, level: 'Básico', rateConstant: 5000000, costMethod: 'SUM', measurementProtocol: JSON.stringify({ safecloudProtocol: 1, fields: { name: 'Protocolo del servidor' } }), history: [{ createdAt: `${year}-01-10T12:00:00Z`, event: 'CREATED', snapshot: { id: 'internal-history-id', name: 'Protocolo de medición', measurementProtocol: '{"internal":"never show"}' } }] }
const report = { id: 'report-api', year, reportVersion: 7, version: 2, status: 'DRAFT', level: 'Básico', createdAt: `${year}-01-10T12:00:00Z`, rows: [{ category: 'ORGANIZATION', label: 'companyName', value: 'Empresa API' }], steps: [], sourceSnapshot: { capturedAt: `${year}-01-10`, measurements: [], reviews: [], completeness: { complete: false, missing: ['CSV_REVIEW:Q1'] }, documents: [] } }
let browser
async function run() {
  const pdf = await PDFDocument.create(); pdf.addPage().drawText('Reporte de autogestion PESV - prueba aislada'); const exportBytes = Buffer.from(await pdf.save()), exports = []
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true })
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
  const origin = process.env.TEST_ORIGIN || 'http://localhost:3001', errors = [], writes = []
  await context.addCookies([{ name: 'sgc_session', value: token, url: origin }])
  await context.addInitScript(({ token, modules }) => localStorage.setItem('sgc_auth', JSON.stringify({ state: { accessToken: token, modules, company: { id: 'company-test', name: 'Empresa API' } }, version: 0 })), { token, modules })
  let uploaded = false, fail = false
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  await page.route('**/api/**', async route => {
    const request = route.request(), url = new URL(request.url()), pathname = url.pathname
    let data = [], status = 200
    if (request.method() !== 'GET') {
      writes.push({ pathname, body: request.postData() })
      assert.equal(pathname, `/api/pesv/indicators/protocol/${protocolId}/documents`)
      assert.match(request.postData(), /PESV_INDICATOR_EVIDENCE/)
      uploaded = true; data = { id: 'proof-api' }
    } else if (pathname.endsWith('/report-api/export')) { exports.push(pathname); await route.fulfill({ contentType: 'application/pdf', body: exportBytes }); return }
    else if (pathname === '/api/modules/me') data = modules
    else if (pathname === '/api/company/me') data = { id: 'company-test', name: 'Empresa API' }
    else if (pathname === '/api/company/company-test') data = { id: 'company-test', name: 'Empresa API', nit: '901555555-5' }
    else if (pathname.startsWith('/api/user/')) data = { id: 'isolated-browser-test', name: 'Prueba' }
    else if (pathname === '/api/notifications/unread-count') data = { count: 0 }
    else if (pathname === '/api/notifications') data = { items: [], total: 0 }
    else if (pathname.endsWith('/protocol')) data = protocol
    else if (pathname.endsWith('/documents')) data = uploaded ? [{ id: 'proof-api', originalName: 'soporte.png', mimeType: 'image/png', createdAt: `${year}-01-10` }] : []
    else if (pathname.endsWith('/annual-reports')) data = { items: [report], total: 1 }
    else if (pathname.endsWith('/report-api')) data = report
    else if (pathname.startsWith('/api/pesv/') && !pathname.endsWith('/definitions')) data = { items: [], total: 0 }
    if (fail && pathname.endsWith('/protocol')) { status = 500; data = null }
    await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ ok: status === 200, message: status === 200 ? 'OK' : 'Servidor no disponible', data }) })
  })
  await page.goto(origin + '/dashboard/pesv-indicators')
  await page.getByRole('tab', { name: 'Protocolo', exact: true }).click()
  await page.getByRole('heading', { name: 'Protocolo del servidor', exact: true }).waitFor()
  const history = page.getByRole('list', { name: 'Historial de actividad', exact: true })
  await history.getByText('Creación de protocolo de medición', { exact: true }).waitFor()
  assert.ok(!(await history.innerText()).includes('internal-history-id'))
  assert.ok(!(await history.innerText()).includes('CREATED'))
  assert.ok(!(await history.innerText()).includes('{'))
  await page.getByRole('button', { name: 'Cargar evidencia', exact: true }).click()
  await page.getByLabel('Seleccionar evidencia', { exact: true }).setInputFiles({ name: 'soporte.png', mimeType: 'image/png', buffer: Buffer.from('test-image') })
  await page.getByRole('dialog').getByRole('button', { name: 'Cargar evidencia', exact: true }).click()
  await page.getByText('soporte.png', { exact: true }).waitFor()
  await page.screenshot({ path: '/tmp/pesv-indicators-protocol.png', fullPage: true })
  await page.reload()
  await page.getByRole('tab', { name: 'Protocolo', exact: true }).click()
  await page.getByText('soporte.png', { exact: true }).waitFor()
  await page.getByRole('tab', { name: 'Autogestión anual', exact: true }).click()
  await page.getByText('Versión 7', { exact: true }).waitFor()
  await page.getByText('Borrador', { exact: true }).waitFor()
  await page.getByRole('button', { name: 'Acciones del reporte report-api', exact: true }).click()
  assert.equal(await page.getByRole('menuitem', { name: 'Registrar presentación', exact: true }).getAttribute('aria-disabled'), 'true')
  const download = page.waitForEvent('download')
  await page.getByRole('menuitem', { name: 'Descargar PDF', exact: true }).click()
  const downloaded = await download
  assert.equal(downloaded.suggestedFilename(), `pesv-autogestion-${year}.pdf`)
  await downloaded.saveAs('/tmp/pesv-autogestion-company-identity.pdf')
  assert.deepEqual(exports, ['/api/pesv/indicators/annual-reports/report-api/export'])
  await page.keyboard.press('Escape')
  await page.screenshot({ path: '/tmp/pesv-indicators-reports.png', fullPage: true })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: '/tmp/pesv-indicators-mobile.png', fullPage: true })
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  fail = true
  await page.reload()
  await page.getByRole('alert').filter({ hasText: 'Servidor no disponible' }).waitFor()
  assert.equal(await page.getByText('Empresa API', { exact: true }).count(), 0, 'No stale report on API failure')
  assert.equal(writes.length, 1)
  assert.deepEqual(errors, [])
  console.log('PESV browser checks passed: persisted protocol ID/type, upload/reload, server reportVersion/DRAFT, presentation guard, mobile and API failure without fallback')
}
run().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => { await browser?.close() })
