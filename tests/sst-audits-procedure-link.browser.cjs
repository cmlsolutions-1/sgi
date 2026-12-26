const assert = require('node:assert/strict'), crypto = require('node:crypto'), path = require('node:path')
const { chromium } = require(process.env.PLAYWRIGHT_PATH || '/Users/cristiancortes/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')
require('@next/env').loadEnvConfig(path.resolve(__dirname, '..'), true, { info() {}, error() {} })
if (!process.env.SESSION_JWT_SECRET || process.env.SESSION_JWT_ALGORITHM !== 'HS256') throw Error('Local HS256 configuration required')
const header = Buffer.from(JSON.stringify({ alg: 'HS256' })).toString('base64url')
const payload = Buffer.from(JSON.stringify({ sub: 'isolated-browser-test', role: 'ADMIN_COMPANY', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')
const token = `${header}.${payload}.${crypto.createHmac('sha256', process.env.SESSION_JWT_SECRET).update(`${header}.${payload}`).digest('base64url')}`
const modules = [{ id: 'sst', code: 'SG_SST', name: 'Gestión del SG-SST', parentId: null, index: 1, children: [{ id: 'audit', code: 'SST_AUDITS', name: 'Auditorías SST', parentId: 'sst', index: 1 }] }]
let browser
async function run() {
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true })
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } }), origin = 'http://localhost:3001'
  await context.addCookies([{ name: 'sgc_session', value: token, url: origin }])
  await context.addInitScript(({ token, modules }) => localStorage.setItem('sgc_auth', JSON.stringify({ state: { accessToken: token, modules, company: { id: 'company', name: 'Empresa de prueba' } }, version: 0 })), { token, modules })
  const page = await context.newPage(), errors = [], writes = []
  page.setDefaultTimeout(15000)
  page.on('pageerror', e => errors.push(e.message))
  let documents = []
  await page.route('**/api/**', async route => {
    const req = route.request(), p = new URL(req.url()).pathname
    if (req.method() !== 'GET') writes.push(p)
    let data = []
    if (p === '/api/modules/me') data = modules
    else if (p === '/api/sst-audits') data = { items: [], total: 0, page: 1, limit: 100 }
    else if (p === '/api/document-management') data = documents
    else if (p.endsWith('/unread-count')) data = { count: 0 }
    else if (p === '/api/notifications') data = { items: [], total: 0 }
    await route.fulfill({ json: { ok: true, data, message: 'OK' } })
  })
  await page.goto(origin + '/dashboard/audits')
  await page.getByRole('button', { name: 'Nueva auditoría', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Nueva auditoría SST', exact: true })
  await dialog.getByText('No hay procedimientos disponibles.', { exact: true }).waitFor()
  const link = dialog.getByRole('link', { name: 'Crear procedimiento', exact: true })
  assert.equal(await link.getAttribute('href'), '/dashboard/documents')
  assert.equal(await link.getAttribute('target'), '_blank')
  assert.match(await link.getAttribute('rel'), /noopener/)
  await dialog.getByLabel('Nombre de la auditoría', { exact: true }).fill('Auditoría en curso')
  documents = [{ id: 'procedure-new', code: 'PR-001', name: 'Procedimiento de auditoría', type: 'PROCEDURE', version: '1.0', status: 'ACTIVE' }]
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  const procedure = dialog.getByRole('button').filter({ hasText: 'Procedimiento de auditoría' })
  await procedure.waitFor()
  await procedure.click()
  assert.equal(await dialog.getByLabel('Nombre de la auditoría', { exact: true }).inputValue(), 'Auditoría en curso')
  await link.waitFor()
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 844 })
    await link.scrollIntoViewIfNeeded()
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    const box = await link.boundingBox()
    assert.ok(box.x >= 0 && box.x + box.width <= width)
    await page.screenshot({ path: `/tmp/sst-audit-procedure-${width}.png` })
  }
  assert.deepEqual(errors, [])
  assert.deepEqual(writes, [])
  console.log('SST audit procedure link passed: empty/populated list, new-tab destination, focus refresh, retained draft, desktop/mobile; isolated APIs')
}
run().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => { await browser?.close() })
