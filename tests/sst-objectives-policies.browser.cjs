const assert = require('node:assert/strict'), crypto = require('node:crypto'), path = require('node:path')
const { chromium } = require(process.env.PLAYWRIGHT_PATH || '/Users/cristiancortes/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')
require('@next/env').loadEnvConfig(path.resolve(__dirname, '..'), true, { info() {}, error() {} })
if (!process.env.SESSION_JWT_SECRET || process.env.SESSION_JWT_ALGORITHM !== 'HS256') throw Error('Local HS256 configuration required')
const header = Buffer.from(JSON.stringify({ alg: 'HS256' })).toString('base64url')
const payload = Buffer.from(JSON.stringify({ sub: 'isolated-browser-test', role: 'ADMIN_COMPANY', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')
const token = `${header}.${payload}.${crypto.createHmac('sha256', process.env.SESSION_JWT_SECRET).update(`${header}.${payload}`).digest('base64url')}`
const modules = [{ id: 'sst', code: 'SG_SST', name: 'Gestión del SG-SST', parentId: null, index: 1, children: [{ id: 'objectives', code: 'SST_OBJECTIVES', name: 'Objetivos SST', parentId: 'sst', index: 1 }] }]
let browser
async function run() {
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true })
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } }), origin = 'http://localhost:3001'
  await context.addCookies([{ name: 'sgc_session', value: token, url: origin }])
  await context.addInitScript(({ token, modules }) => localStorage.setItem('sgc_auth', JSON.stringify({ state: { accessToken: token, modules, company: { id: 'company', name: 'Empresa de prueba' } }, version: 0 })), { token, modules })
  const page = await context.newPage(), errors = [], writes = []
  page.setDefaultTimeout(15000)
  page.on('pageerror', e => errors.push(e.message))
  const description = Array.from({ length: 35 }, (_, i) => `Compromiso ${i + 1}: prevención de riesgos y mejora continua.`).join('\n')
  let policies = [{ id: 'active', companyId: 'company', name: 'Política de seguridad y salud', description, status: 'ACTIVE', createdAt: '2026-01-01T15:00:00Z', updatedAt: '2026-06-01T15:00:00Z' }, { id: 'inactive', companyId: 'company', name: 'Política anterior', description: 'Contenido histórico conservado.', status: 'INACTIVE', createdAt: '2025-01-01T15:00:00Z', updatedAt: '2025-06-01T15:00:00Z' }]
  await page.route('**/api/**', async route => {
    const req = route.request(), p = new URL(req.url()).pathname
    if (req.method() !== 'GET') writes.push(p)
    let data = []
    if (p === '/api/modules/me') data = modules
    else if (p === '/api/sst-objectives') data = { items: [], total: 0, page: 1, limit: 100 }
    else if (p === '/api/sst-objectives/summary') data = { policies: policies.length, total: 0, pending: 0, inProgress: 0, fulfilled: 0 }
    else if (p === '/api/sst-policies') data = { items: policies, total: policies.length, page: 1, limit: 100 }
    else if (p.endsWith('/unread-count')) data = { count: 0 }
    else if (p === '/api/notifications') data = { items: [], total: 0 }
    await route.fulfill({ json: { ok: true, data, message: 'OK' } })
  })
  await page.goto(origin + '/dashboard/sst-objectives')
  await page.getByRole('button', { name: 'Ver políticas', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Políticas SST', exact: true })
  const content = dialog.getByRole('region', { name: 'Contenido de la política', exact: true })
  await content.getByRole('heading', { name: 'Política de seguridad y salud', exact: true }).waitFor()
  assert.equal(await content.locator('p').innerText(), description)
  await content.getByText('Activa', { exact: true }).waitFor()
  await dialog.getByRole('button', { name: 'Política anterior Inactiva', exact: true }).click()
  await content.getByText('Contenido histórico conservado.', { exact: true }).waitFor()
  await content.getByText('Inactiva', { exact: true }).waitFor()
  await dialog.getByLabel('Buscar política SST', { exact: true }).fill('sin coincidencias')
  await dialog.getByText('No hay políticas que coincidan con la búsqueda.', { exact: true }).waitFor()
  await dialog.getByLabel('Buscar política SST', { exact: true }).fill('seguridad')
  await content.getByRole('heading', { name: 'Política de seguridad y salud', exact: true }).waitFor()
  for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 640 }]) {
    await page.setViewportSize(viewport)
    await page.waitForTimeout(350)
    const bounds = await dialog.boundingBox()
    assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= viewport.width, JSON.stringify({ viewport, bounds }))
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    const body = content.locator('..')
    assert.equal(await body.evaluate(el => el.scrollHeight > el.clientHeight), true, 'Long policies can scroll')
    await body.evaluate(el => { el.scrollTop = el.scrollHeight })
    const close = await dialog.getByRole('button', { name: 'Cerrar', exact: true }).boundingBox()
    assert.ok(close.y >= 0 && close.y + close.height <= viewport.height)
    await page.screenshot({ path: `/tmp/sst-policies-${viewport.width}.png` })
  }
  await dialog.getByRole('button', { name: 'Cerrar', exact: true }).click()
  await page.getByRole('button', { name: 'Crear política', exact: true }).click()
  await page.getByRole('dialog', { name: 'Crear política SST', exact: true }).waitFor()
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click()
  policies = []; await page.reload()
  await page.getByRole('button', { name: 'Ver políticas', exact: true }).click()
  await dialog.getByText('Aún no hay políticas registradas.', { exact: true }).waitFor()
  assert.deepEqual(errors, [])
  assert.deepEqual(writes, [])
  console.log('SST policy viewer passed: full descriptions, dates/status, switching/search/empty states, scrolling/visible footer, existing create action, desktop/mobile; isolated APIs')
}
run().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => { await browser?.close() })
