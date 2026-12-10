const assert = require('node:assert/strict'), path = require('node:path'), crypto = require('node:crypto')
const { chromium } = require(process.env.PLAYWRIGHT_PATH || '/Users/cristiancortes/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')
require('@next/env').loadEnvConfig(path.resolve(__dirname, '..'), true, { info() {}, error() {} })
if (!process.env.SESSION_JWT_SECRET || process.env.SESSION_JWT_ALGORITHM !== 'HS256') throw Error('Local HS256 configuration required')
function token(role) {
  const h = Buffer.from(JSON.stringify({ alg: 'HS256' })).toString('base64url')
  const p = Buffer.from(JSON.stringify({ sub: 'test-user', role, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')
  return `${h}.${p}.${crypto.createHmac('sha256', process.env.SESSION_JWT_SECRET).update(`${h}.${p}`).digest('base64url')}`
}
const url = process.env.TEST_ORIGIN || 'http://localhost:3001'
const companies = [{ id: 'company-one', name: 'Empresa Uno', status: 'ACTIVE', nit: '123', activeModules: [], registrationDate: '2026-01-10' }, { id: 'company-two', name: 'Empresa Dos', status: 'ACTIVE', nit: '456', activeModules: [], registrationDate: '2026-01-10' }]
const plans = [{ code: 'PLAN_1', name: 'Plan 1', standards: 7, employeeLimit: 50, includedBytes: 3e9 }, { code: 'PLAN_2', name: 'Plan 2', standards: 21, employeeLimit: 100, includedBytes: 6e9 }, { code: 'PLAN_3', name: 'Plan 3', standards: 60, employeeLimit: 250, includedBytes: 15e9 }]
const summary = { contractedCompanies: 6, registeredCompanies: 2, activeCompanies: 2, includedBytes: 66e9, extraStorageBytes: 0, capacityBytes: 66e9, usedBytes: 54.12e9, availableBytes: 11.88e9, excessBytes: 0, percentage: 82, threshold: 80, storageStatus: 'WARNING', calculatedAt: '2026-12-09T12:00:00Z', calculationStatus: 'READY' }
const subscription = { id: 'sub-api', owner: { id: 'owner-api', name: 'Cliente Real API', email: 'cliente@example.com' }, quantities: { PLAN_1: 2, PLAN_2: 0, PLAN_3: 4 }, extraStorageBytes: 0, version: 1, summary, warnings: [] }
const companyRows = companies.map((c, i) => ({ companyId: c.id, name: c.name, status: 'ACTIVE', planCode: 'PLAN_1', assignmentVersion: 0, standards: 7, employeeLimit: 50, activeEmployees: i ? 52 : 38, inactiveEmployees: 8, employeeExcess: i ? 2 : 0, usedBytes: i ? 2.12e9 : 52e9, calculatedAt: summary.calculatedAt, calculationStatus: 'READY' }))
let browser, activeCompany = companies[0], reading = {}, fail = false, configured = true, staleCompany = false, subscriptions = []
async function run() {
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true })
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
  const adminToken = token('ADMIN'), companyToken = token('ADMIN_COMPANY'), errors = [], writes = []
  await context.addCookies([{ name: 'sgc_session', value: adminToken, url }])
  await context.addInitScript(({ adminToken, company }) => {
    if (!localStorage.getItem('sgc_auth')) localStorage.setItem('sgc_auth', JSON.stringify({ state: { accessToken: adminToken, modules: [], company }, version: 0 }))
    localStorage.setItem('safecloud:subscription-demo:v1', JSON.stringify({ subscriptions: [{ ownerName: 'NEVER DISPLAY OLD DEMO' }] }))
  }, { adminToken, company: activeCompany })
  const page = await context.newPage()
  page.on('pageerror', e => errors.push(e.message))
  await page.route('**/api/**', async route => {
    const request = route.request(), pathname = new URL(request.url()).pathname, method = request.method()
    let data = [], status = 200
    if (method !== 'GET') writes.push({ pathname, method, body: request.postDataJSON() })
    if (pathname === '/api/company') data = companies
    else if (pathname === '/api/company/me') data = activeCompany
    else if (pathname.includes('/company-admin')) data = { company: activeCompany, admin: { id: 'owner-api', name: 'Administrador', email: 'admin@example.com', phone: '3001234567' } }
    else if (pathname.startsWith('/api/user/')) data = { id: 'test-user', name: 'Administrador', email: 'test@example.com' }
    else if (pathname === '/api/notifications/unread-count') data = { count: 0 }
    else if (pathname === '/api/notifications') data = { items: [], total: 0 }
    else if (pathname.endsWith('/read')) { reading[activeCompany.id] = true; data = { id: 'alert', isRead: true } }
    else if (pathname === '/api/admin/subscriptions/plans') data = plans
    else if (pathname === '/api/admin/subscriptions') {
      if (method === 'POST') { subscriptions = [subscription]; data = subscription } else data = { items: subscriptions, total: subscriptions.length }
    } else if (pathname === '/api/admin/subscriptions/sub-api') {
      if (method === 'PUT') {
        const payload = request.postDataJSON(); assert.equal(payload.version, subscription.version)
        assert.deepEqual(Object.keys(payload).sort(), ['extraStorageBytes', 'quantities', 'version'])
        subscription.extraStorageBytes = payload.extraStorageBytes; subscription.version++
        const percentage = 54.12e9 / (66e9 + payload.extraStorageBytes) * 100
        Object.assign(summary, { extraStorageBytes: payload.extraStorageBytes, capacityBytes: 66e9 + payload.extraStorageBytes, availableBytes: 11.88e9 + payload.extraStorageBytes, percentage, threshold: percentage >= 80 ? 80 : 0, storageStatus: percentage >= 80 ? 'WARNING' : 'NORMAL' })
      }
      data = subscription
    } else if (pathname.endsWith('/companies')) data = { items: companyRows, total: companyRows.length }
    else if (pathname.endsWith('/plan')) {
      const payload = request.postDataJSON(); assert.deepEqual(payload, { planCode: 'PLAN_3', version: 0 })
      companyRows[0].planCode = 'PLAN_3'; companyRows[0].assignmentVersion = 1; companyRows[0].employeeLimit = 250; companyRows[0].standards = 60; data = companyRows[0]
    } else if (pathname.endsWith('/history')) data = { items: [{ id: 'history', event: 'COMMERCIAL_TERMS_UPDATED', actorId: 'super-admin', createdAt: summary.calculatedAt, previousValue: { extraStorageBytes: 0 }, newValue: { extraStorageBytes: subscription.extraStorageBytes } }], total: 1 }
    else if (pathname === '/api/subscriptions/me/consumption') {
      const current = companyRows.find(c => c.companyId === activeCompany.id)
      data = { configurationStatus: configured ? 'CONFIGURED' : 'SUBSCRIPTION_MISSING', company: { id: staleCompany ? 'foreign-company' : activeCompany.id, name: activeCompany.name, planCode: configured ? current.planCode : null, planName: configured ? plans.find(p => p.code === current.planCode).name : null, standards: configured ? current.standards : null, employeeLimit: configured ? current.employeeLimit : null, activeEmployees: current.activeEmployees, inactiveEmployees: 8, employeeExcess: configured ? current.employeeExcess : 0 }, storage: configured ? { ...summary, scope: 'SUBSCRIPTION', unit: 'BYTE', bytesPerGB: 1e9 } : null, currentAlert: configured ? { notificationId: 'alert-' + activeCompany.id, threshold: 80, message: 'Aviso de consumo del servidor', isRead: !!reading[activeCompany.id] } : null, enforcement: 'INFORMATIONAL' }
      if (fail) { status = 503; data = null }
    }
    await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ ok: status === 200, message: status === 200 ? 'OK' : 'Consumo no disponible', data }) })
  })
  await page.goto(url + '/manager')
  const panel = page.getByRole('region', { name: 'Suscripciones y consumo', exact: true })
  await panel.getByRole('button', { name: 'Registrar suscripción', exact: true }).click()
  await page.getByRole('button', { name: 'Usar administrador de Empresa Uno como titular', exact: true }).click()
  await page.waitForFunction(() => document.getElementById('subscription-owner')?.value === 'owner-api')
  await page.getByLabel('Plan 1', { exact: true }).fill('2')
  await page.getByLabel('Plan 3', { exact: true }).fill('4')
  await page.getByRole('button', { name: 'Guardar suscripción', exact: true }).click()
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  await panel.getByRole('progressbar').waitFor()
  assert.equal(await panel.getByRole('progressbar').getAttribute('aria-valuetext'), '54,12 GB de 66 GB')
  assert.ok(!(await panel.innerText()).includes('simulados'))
  await panel.getByRole('button', { name: 'Editar suscripción', exact: true }).click()
  assert.equal(await page.getByLabel('Usuario titular', { exact: true }).getAttribute('readonly'), '')
  assert.equal(await page.getByRole('dialog').getByLabel('Activos', { exact: true }).count(), 0)
  await page.getByLabel('Adicional (GB)', { exact: true }).fill('10')
  await page.setViewportSize({ width: 390, height: 844 })
  const footer = await page.getByRole('button', { name: 'Guardar suscripción', exact: true }).boundingBox()
  assert.ok(footer.y + footer.height <= 844)
  await page.screenshot({ path: '/tmp/subscription-editor-mobile.png' })
  await page.getByRole('button', { name: 'Guardar suscripción', exact: true }).click()
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  await panel.getByRole('progressbar').waitFor()
  assert.equal(await panel.getByRole('progressbar').getAttribute('aria-valuetext'), '54,12 GB de 76 GB')
  await page.reload(); await panel.getByRole('progressbar').waitFor()
  assert.equal(await panel.getByRole('progressbar').getAttribute('aria-valuetext'), '54,12 GB de 76 GB')
  await panel.getByRole('button', { name: 'Asignar plan a Empresa Uno', exact: true }).click()
  await page.getByLabel('Plan informativo', { exact: true }).selectOption('PLAN_3')
  await page.getByRole('button', { name: 'Guardar plan', exact: true }).click()
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  await panel.getByText('Plan 3 · 60', { exact: true }).waitFor()
  await panel.getByRole('button', { name: 'Historial', exact: true }).click()
  await page.getByRole('dialog').getByText('super-admin', { exact: false }).waitFor()
  await page.keyboard.press('Escape')
  await page.setViewportSize({ width: 1440, height: 1000 })
  await panel.scrollIntoViewIfNeeded()
  await page.screenshot({ path: '/tmp/subscription-manager-api.png', fullPage: true })
  // Simulate an external commercial update before opening the company settings.
  subscription.extraStorageBytes = 0
  Object.assign(summary, { extraStorageBytes: 0, capacityBytes: 66e9, availableBytes: 11.88e9, percentage: 82, threshold: 80, storageStatus: 'WARNING' })
  async function session(company) {
    activeCompany = company
    await context.addCookies([{ name: 'sgc_session', value: companyToken, url }])
    await page.evaluate(({ companyToken, company }) => localStorage.setItem('sgc_auth', JSON.stringify({ state: { accessToken: companyToken, modules: [], company }, version: 0 })), { companyToken, company })
    await page.goto(url + '/dashboard/settings')
  }
  await session(companies[0])
  const usage = page.getByRole('region', { name: 'Plan y consumo', exact: true })
  await usage.getByRole('progressbar').waitFor()
  assert.ok((await usage.innerText()).includes('38 de 250'))
  await usage.getByRole('button', { name: 'Marcar como leído', exact: true }).click()
  await page.reload(); await usage.getByRole('progressbar').waitFor()
  assert.equal(await usage.getByRole('button', { name: 'Marcar como leído', exact: true }).isDisabled(), true)
  await session(companies[1]); await usage.getByRole('progressbar').waitFor()
  assert.ok((await usage.innerText()).includes('52 de 50'))
  assert.equal(await usage.getByRole('progressbar').getAttribute('aria-valuetext'), '54,12 GB de 66 GB')
  assert.equal(await usage.getByRole('button', { name: 'Marcar como leído', exact: true }).isEnabled(), true)
  assert.ok(!(await usage.innerText()).includes('38 de'))
  await page.screenshot({ path: '/tmp/subscription-settings-api.png', fullPage: true })
  await page.setViewportSize({ width: 390, height: 844 })
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  await page.screenshot({ path: '/tmp/subscription-settings-mobile.png', fullPage: true })
  configured = false; await page.reload()
  await usage.getByText('Esta empresa aún no tiene información de suscripción registrada.', { exact: true }).waitFor()
  assert.equal(await usage.getByRole('progressbar').count(), 0)
  assert.ok((await usage.innerText()).includes('52'))
  configured = true; staleCompany = true; await page.reload()
  await usage.getByRole('alert').filter({ hasText: 'no corresponde' }).waitFor()
  assert.equal(await usage.getByRole('progressbar').count(), 0)
  staleCompany = false; fail = true; await page.reload()
  await usage.getByRole('alert').filter({ hasText: 'Consumo no disponible' }).waitFor()
  assert.equal(await usage.getByRole('progressbar').count(), 0)
  assert.ok(!(await page.innerText('body')).includes('NEVER DISPLAY OLD DEMO'))
  assert.deepEqual(writes.map(w => w.method), ['POST', 'PUT', 'PUT', 'PATCH'])
  assert.deepEqual(errors, [])
  console.log('Subscription browser checks passed: API edit/reload, assignment/concurrency, read-only counters, audit history, tenant counts/shared storage, persisted alert read, missing subscription, foreign response rejection, error without demo, mobile')
}
run().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => { await browser?.close() })
