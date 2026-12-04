const assert = require('node:assert/strict'), crypto = require('node:crypto'), path = require('node:path')
const { chromium } = require(process.env.PLAYWRIGHT_PATH || '/Users/cristiancortes/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')
// The local signing key is used only to exercise the existing development server; it is never logged or sent to mocked APIs.
require('@next/env').loadEnvConfig(path.resolve(__dirname, '..'), true, { info() {}, error() {} })
const secret = process.env.SESSION_JWT_SECRET
if (!secret || process.env.SESSION_JWT_ALGORITHM !== 'HS256') throw Error('This browser test requires the existing local HS256 development configuration')
const h = Buffer.from(JSON.stringify({ alg: 'HS256' })).toString('base64url')
const p = Buffer.from(JSON.stringify({ sub: 'isolated-browser-test', role: 'ADMIN_COMPANY', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')
const token = `${h}.${p}.${crypto.createHmac('sha256', secret).update(`${h}.${p}`).digest('base64url')}`
const modules = [{ id: 'sst', code: 'SG_SST', name: 'Gestión del SG-SST', route: '/sg-sst', parentId: null, index: 1, children: ['SST_INDICATORS', 'SST_OBJECTIVES', 'INITIAL_EVALUATION'].map(code => ({ id: code, code, name: code, parentId: 'sst', index: 1 })) }, { id: 'risks', code: 'RISKS', name: 'Riesgos', parentId: null, index: 2, children: ['INSPECTIONS', 'ENVIRONMENTAL_MEASUREMENTS'].map(code => ({ id: code, code, name: code, parentId: 'risks', index: 1 })) }]
let browser
async function run() {
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true })
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
  const origin = 'http://localhost:3001', writes = [], errors = []
  await context.addCookies([{ name: 'sgc_session', value: token, url: origin }])
  await context.addInitScript(({ token, modules }) => localStorage.setItem('sgc_auth', JSON.stringify({ state: { accessToken: token, refreshToken: 'test', modules, company: { id: 'company', name: 'Empresa de prueba' } }, version: 0 })), { token, modules })
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  let inspectionsError = false
  await page.route('**/api/**', async route => {
    const request = route.request(), pathname = new URL(request.url()).pathname
    if (request.method() !== 'GET') writes.push(pathname)
    let data = [], status = 200
    if (pathname === '/api/modules/me') data = modules
    if (pathname === '/api/company/me') data = { id: 'company', name: 'Empresa de prueba' }
    if (pathname.startsWith('/api/user/')) data = { id: 'isolated-browser-test', name: 'Prueba' }
    if (pathname === '/api/notifications/unread-count') data = { count: 0 }
    if (pathname === '/api/notifications') data = { items: [], total: 0 }
    if (pathname === '/api/inspections') { status = inspectionsError ? 500 : 200; data = { items: [{ id: 'inspection', companyId: 'company', date: '2026-01-10', action: 'INSPECTION', copasstParticipated: false, result: 'DOES_NOT_COMPLY' }], total: 1 } }
    if (pathname === '/api/environmental-measurements') data = { items: [{ id: 'measurement', companyId: 'company', kind: 'MEASUREMENT', measurementDate: '2026-01-15', result: 'COMPLIES' }], total: 1 }
    if (pathname === '/api/sst-objectives') data = { items: [{ id: 'objective', companyId: 'company', year: 2026, policyId: 'policy', goal: 'Meta', expectedValue: '100' }], total: 1 }
    if (pathname === '/api/initial-evaluations') data = { items: [], total: 0 }
    await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ ok: status === 200, data, message: status === 200 ? 'OK' : 'Source unavailable' }) })
  })
  await page.goto(origin + '/dashboard/sst-indicators')
  await page.getByRole('button', { name: 'Ver 10 indicadores', exact: true }).waitFor()
  assert.equal(await page.locator('article li').count(), 28)
  await page.screenshot({ path: '/tmp/sst-indicators-summary.png' })
  await page.getByRole('button', { name: 'Ver 9 indicadores', exact: true }).nth(1).click()
  const processView = page.getByRole('region', { name: 'Indicadores de proceso', exact: true })
  assert.equal(await processView.locator('article').count(), 9)
  await page.screenshot({ path: '/tmp/sst-indicators-category.png' })
  await processView.locator('article').filter({ has: page.getByRole('heading', { name: 'Participación COPASST en inspecciones', exact: true }) }).getByRole('button', { name: 'Ver detalle', exact: true }).click()
  const detail = page.getByRole('region', { name: 'Detalle de Participación COPASST en inspecciones', exact: true })
  await detail.getByText('Derivado de registros reales', { exact: true }).waitFor()
  assert.ok((await detail.innerText()).includes('0 %'))
  await page.screenshot({ path: '/tmp/sst-indicators-detail-desktop.png' })
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Descargar PDF', exact: true }).click()
  const file = await download; await file.saveAs('/tmp/sst-indicators-real.pdf')
  await page.getByRole('button', { name: 'Volver a proceso', exact: true }).click()
  await page.getByRole('button', { name: 'Volver al resumen', exact: true }).click()
  await page.getByRole('button', { name: 'R1 Frecuencia de accidentalidad', exact: true }).click()
  const frequency = page.getByRole('region', { name: 'Detalle de Frecuencia de accidentalidad', exact: true })
  await frequency.getByText('Sin resultado disponible', { exact: true }).waitFor()
  await page.getByRole('switch', { name: 'Activar datos de demostración', exact: true }).click()
  await frequency.getByText('Simulación independiente; no es un resultado oficial', { exact: true }).waitFor()
  assert.equal(await page.getByRole('button', { name: 'Descargar PDF', exact: true }).isDisabled(), true)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(250)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  await page.screenshot({ path: '/tmp/sst-indicators-detail-mobile.png', fullPage: true })
  await page.getByRole('switch', { name: 'Activar datos de demostración', exact: true }).click()
  await frequency.getByText('Sin resultado disponible', { exact: true }).waitFor()
  await page.getByRole('button', { name: 'Volver a resultado', exact: true }).click()
  inspectionsError = true
  await page.getByRole('button', { name: 'Actualizar', exact: true }).click()
  await page.getByText('Error de consulta', { exact: true }).waitFor()
  assert.deepEqual(writes, [], 'All source and UI checks are read-only')
  assert.deepEqual(errors, [])
  console.log('SST browser checks passed: 28 entries, category/detail, real zero, PDF, demo toggle and exclusion, mobile overflow, source error and no backend writes')
}
run().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => { await browser?.close() })
