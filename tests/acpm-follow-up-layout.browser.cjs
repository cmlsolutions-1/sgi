const assert = require('node:assert/strict'), crypto = require('node:crypto'), path = require('node:path')
const { chromium } = require(process.env.PLAYWRIGHT_PATH || '/Users/cristiancortes/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')
require('@next/env').loadEnvConfig(path.resolve(__dirname, '..'), true, { info() {}, error() {} })
if (!process.env.SESSION_JWT_SECRET || process.env.SESSION_JWT_ALGORITHM !== 'HS256') throw Error('Local HS256 configuration required')
const header = Buffer.from(JSON.stringify({ alg: 'HS256' })).toString('base64url')
const payload = Buffer.from(JSON.stringify({ sub: 'isolated-browser-test', role: 'ADMIN_COMPANY', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')
const token = `${header}.${payload}.${crypto.createHmac('sha256', process.env.SESSION_JWT_SECRET).update(`${header}.${payload}`).digest('base64url')}`
const modules = [{ id: 'sst', code: 'SG_SST', name: 'Gestión del SG-SST', parentId: null, index: 1, children: [{ id: 'acpm', code: 'ACPM', name: 'ACPM', parentId: 'sst', index: 1 }] }]
let browser
async function run() {
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true })
  const context = await browser.newContext(), origin = 'http://localhost:3001', errors = [], writes = []
  await context.addCookies([{ name: 'sgc_session', value: token, url: origin }])
  await context.addInitScript(({ token, modules }) => localStorage.setItem('sgc_auth', JSON.stringify({ state: { accessToken: token, modules, company: { id: 'company', name: 'Empresa de prueba' } }, version: 0 })), { token, modules })
  const page = await context.newPage()
  page.setDefaultTimeout(15000)
  page.on('pageerror', e => errors.push(e.message))
  await page.route('**/api/**', async route => {
    const req = route.request(), p = new URL(req.url()).pathname
    if (req.method() !== 'GET') writes.push(p)
    let data = []
    if (p === '/api/modules/me') data = modules
    else if (p.endsWith('/unread-count')) data = { count: 0 }
    else if (p === '/api/notifications') data = { items: [], total: 0 }
    else if (p === '/api/acpm') data = { items: [{ id: 'acpm-test', companyId: 'company', name: 'ACPM de prueba', description: 'Seguimiento', year: 2026, type: 'CORRECTIVE', origin: 'INSPECTION', dueDate: '2026-12-31', detectionDate: '2026-01-01', responsibleEmployeeId: 'employee', responsibleEmployee: { id: 'employee', name: 'Responsable', lastName: 'Prueba' }, currentCompletionPercentage: 20, status: 'ACTIVE' }], total: 1, page: 1, limit: 10 }
    await route.fulfill({ json: { ok: true, data, message: 'OK' } })
  })
  await page.goto(origin + '/dashboard/acpm')
  await page.getByRole('button', { name: 'Abrir acciones', exact: true }).first().click()
  await page.getByRole('menuitem', { name: 'Agregar seguimiento', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Agregar seguimiento', exact: true })
  await dialog.waitFor()
  for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 600 }]) {
    await page.setViewportSize(viewport)
    await page.waitForTimeout(350)
    const bounds = await dialog.boundingBox()
    for (const input of await dialog.locator('input, textarea').all()) {
      const box = await input.boundingBox()
      assert.ok(box.x - bounds.x >= 15, 'Fields have left padding')
      assert.ok(bounds.x + bounds.width - box.x - box.width >= 15, 'Fields have right padding')
    }
    const save = dialog.getByRole('button', { name: 'Guardar seguimiento', exact: true })
    const footer = await save.boundingBox()
    assert.ok(footer.y >= 0 && footer.y + footer.height <= viewport.height, 'Save remains visible')
    await dialog.locator('#acpm-follow-up-observations').fill('Observaciones conservadas')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    await page.screenshot({ path: `/tmp/acpm-follow-up-${viewport.width}.png` })
  }
  assert.deepEqual(writes, [])
  assert.deepEqual(errors, [])
  console.log('ACPM follow-up layout passed: desktop/mobile padding, visible footer, editable fields; isolated APIs')
}
run().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => { await browser?.close() })
