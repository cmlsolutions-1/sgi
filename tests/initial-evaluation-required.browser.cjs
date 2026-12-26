const assert = require('node:assert/strict'), crypto = require('node:crypto'), path = require('node:path')
const { chromium } = require(process.env.PLAYWRIGHT_PATH || '/Users/cristiancortes/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')
require('@next/env').loadEnvConfig(path.resolve(__dirname, '..'), true, { info() {}, error() {} })
if (!process.env.SESSION_JWT_SECRET || process.env.SESSION_JWT_ALGORITHM !== 'HS256') throw Error('Local HS256 configuration required')
const h = Buffer.from(JSON.stringify({ alg: 'HS256' })).toString('base64url')
const p = Buffer.from(JSON.stringify({ sub: 'isolated-browser-test', role: 'ADMIN_COMPANY', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')
const token = `${h}.${p}.${crypto.createHmac('sha256', process.env.SESSION_JWT_SECRET).update(`${h}.${p}`).digest('base64url')}`
const modules = [{ id: 'sst', code: 'SG_SST', name: 'Gestión del SG-SST', parentId: null, index: 1, children: [{ id: 'initial', code: 'INITIAL_EVALUATION', name: 'Evaluación Inicial', parentId: 'sst', index: 1 }] }]
let browser
async function run() {
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true })
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } }), origin = 'http://localhost:3001'
  await context.addCookies([{ name: 'sgc_session', value: token, url: origin }])
  await context.addInitScript(({ token, modules }) => localStorage.setItem('sgc_auth', JSON.stringify({ state: { accessToken: token, modules, company: { id: 'company', name: 'Empresa de prueba' } }, version: 0 })), { token, modules })
  const page = await context.newPage(), writes = [], errors = []
  page.setDefaultTimeout(15000)
  page.on('pageerror', e => errors.push(e.message))
  const items = [1, 2, 3].map(n => ({ id: `item-${n}`, code: `1.1.${n}`, cycle: 'PLANEAR', standard: 'Recursos', standardItem: `Estándar ${n}`, value: 1, percentageWeight: 1, possibleScore: 1, action: 'Revisar', appliesModule: 'Empleados', order: n, status: 'ACTIVE' }))
  await page.route('**/api/**', async route => {
    const req = route.request(), url = new URL(req.url()), pathname = url.pathname
    let data = []
    if (pathname === '/api/modules/me') data = modules
    else if (pathname.endsWith('/unread-count')) data = { count: 0 }
    else if (pathname === '/api/notifications') data = { items: [], total: 0 }
    else if (pathname.endsWith('/catalogs/standard-items')) data = items
    else if (pathname === '/api/initial-evaluations/summary') data = { evaluations: 0, latestScore: 0, latestTotalPossible: 0, latestCompliancePercentage: 0, latestFindings: 0, byCycle: [] }
    else if (pathname === '/api/initial-evaluations') {
      if (req.method() === 'POST') { writes.push(req.postDataJSON()); data = { id: 'created' } }
      else data = { items: [], total: 0, page: 1, limit: 100 }
    }
    await route.fulfill({ json: { ok: true, data, message: 'OK' } })
  })
  await page.goto(origin + '/dashboard/initial-evaluation')
  await page.getByRole('button', { name: 'Nueva evaluación', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Crear evaluación inicial', exact: true })
  for (const select of await dialog.locator('select').all()) assert.equal(await select.inputValue(), '')
  const create = dialog.getByRole('button', { name: 'Crear evaluación', exact: true })
  assert.equal(await create.isDisabled(), true)
  await dialog.getByText('0 de 3 filas diligenciadas · 3 pendientes', { exact: true }).waitFor()
  await dialog.getByLabel('Nombre *', { exact: true }).fill('Evaluación explícita')
  await dialog.getByLabel('Responsable *', { exact: true }).fill('Responsable de prueba')
  await dialog.getByLabel('Observación 1.1.1', { exact: true }).fill('Observación sin calificar')
  assert.equal(await dialog.getByLabel('Calificación 1.1.1', { exact: true }).inputValue(), '')
  const search = dialog.getByPlaceholder('Buscar ítem, ciclo o módulo', { exact: true })
  await search.fill('1.1.1')
  await dialog.getByLabel('Calificación 1.1.1', { exact: true }).selectOption('COMPLIES')
  assert.equal(await create.isDisabled(), true, 'Hidden unanswered rows still block submission')
  await dialog.locator('form').evaluate(form => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })))
  await page.getByText('Debes calificar todas las filas. Faltan 2 por diligenciar.', { exact: true }).waitFor()
  assert.equal(writes.length, 0)
  await search.fill('')
  await dialog.getByLabel('Calificación 1.1.2', { exact: true }).selectOption('DOES_NOT_COMPLY')
  await dialog.getByLabel('Calificación 1.1.3', { exact: true }).selectOption('NOT_APPLICABLE')
  await dialog.getByText('3 de 3 filas diligenciadas', { exact: true }).waitFor()
  assert.equal(await create.isDisabled(), false)
  await page.screenshot({ path: '/tmp/initial-evaluation-required-desktop.png' })
  await create.click()
  await dialog.waitFor({ state: 'hidden' })
  assert.equal(writes.length, 1)
  assert.deepEqual(writes[0].answers.map(a => a.compliance), ['COMPLIES', 'DOES_NOT_COMPLY', 'NOT_APPLICABLE'])
  await page.getByRole('button', { name: 'Nueva evaluación', exact: true }).click()
  for (const select of await dialog.locator('select').all()) assert.equal(await select.inputValue(), '')
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(350)
  const box = await create.boundingBox()
  assert.ok(box.y >= 0 && box.y + box.height <= 844)
  await page.screenshot({ path: '/tmp/initial-evaluation-required-mobile.png' })
  assert.deepEqual(errors, [])
  console.log('Initial evaluation required answers passed: empty defaults, observations do not answer, hidden rows counted, submit guard, explicit payload, reset, mobile footer; isolated APIs')
}
run().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => { await browser?.close() })
