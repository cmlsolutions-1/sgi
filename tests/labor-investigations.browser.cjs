const assert = require('node:assert/strict'), crypto = require('node:crypto'), path = require('node:path')
const { chromium } = require(process.env.PLAYWRIGHT_PATH || '/Users/cristiancortes/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')
require('@next/env').loadEnvConfig(path.resolve(__dirname, '..'), true, { info() {}, error() {} })
if (!process.env.SESSION_JWT_SECRET || process.env.SESSION_JWT_ALGORITHM !== 'HS256') throw Error('Local HS256 configuration required')
const header = Buffer.from(JSON.stringify({ alg: 'HS256' })).toString('base64url'), payload = Buffer.from(JSON.stringify({ sub: 'isolated-browser-test', role: 'ADMIN_COMPANY', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')
const token = `${header}.${payload}.${crypto.createHmac('sha256', process.env.SESSION_JWT_SECRET).update(`${header}.${payload}`).digest('base64url')}`
const modules = [{ id: 'employees', code: 'EMPLOYEE', name: 'Empleados', index: 1, parentId: null, children: ['INCIDENTS', 'INVESTIGATIONS'].map(code => ({ id: code, code, name: code, parentId: 'employees', index: 1 })) }]
const people = ['Ana', 'Bruno', 'Clara'].map((name, i) => ({ id: 'person-' + i, name, lastName: 'Prueba', jobId: 'job', job: { id: 'job', name: 'Cargo' }, workAreaId: 'area', workArea: { id: 'area', name: 'Operaciones' } }))
const incidents = people.slice(0, 2).map((employee, i) => ({ id: 'incident-' + i, employeeId: employee.id, employee, consecutive: 'INC-' + (i + 1), date: '2026-01-01', description: 'Caso de prueba', type: 'INCIDENTE', status: 'ACTIVE' }))
let browser
async function run() {
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true })
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } }), origin = 'http://localhost:3001'
  await context.addCookies([{ name: 'sgc_session', value: token, url: origin }])
  await context.addInitScript(({ token, modules }) => localStorage.setItem('sgc_auth', JSON.stringify({ state: { accessToken: token, modules, company: { id: 'test-company', name: 'Empresa de prueba' } }, version: 0 })), { token, modules })
  const page = await context.newPage(), errors = [], writes = []
  page.setDefaultTimeout(10000)
  page.on('pageerror', error => errors.push(error.message))
  let acpms = [], documents = []
  await page.route('**/api/**', async route => {
    const request = route.request(), p = new URL(request.url()).pathname
    let data = []
    if (request.method() !== 'GET') { writes.push(request.postDataJSON()); data = { ...request.postDataJSON(), id: 'saved', consecutive: 'INV-1', status: 'ACTIVE', efficacyStatus: 'REPORTADO', incident: incidents[1], responsibleEmployee: people[2], createdAt: new Date().toISOString() } }
    else if (p === '/api/modules/me') data = modules
    else if (p.endsWith('/unread-count')) data = { count: 0 }
    else if (p === '/api/notifications') data = { items: [], total: 0 }
    else if (p === '/api/investigations') data = { items: [], total: 0 }
    else if (p === '/api/investigations/summary') data = { total: 0, reported: 0, pendingVerification: 0, closedEffective: 0 }
    else if (p === '/api/employee') data = people
    else if (p === '/api/incidents') data = incidents
    else if (p === '/api/acpm') data = { items: acpms, total: acpms.length }
    else if (p === '/api/document-management') data = documents
    await route.fulfill({ json: { ok: true, message: 'OK', data } })
  })
  await page.goto(origin + '/dashboard/investigations')
  await page.getByRole('button', { name: 'Nueva investigación', exact: true }).waitFor()
  for (const width of [1440, 1280, 1024, 768, 390]) {
    await page.setViewportSize({ width, height: 1000 })
    await page.getByLabel('Eficacia', { exact: true }).selectOption('REPORTADO')
    const search = await page.getByPlaceholder('Consecutivo, novedad, responsable o referencia').boundingBox(), efficacy = await page.getByLabel('Eficacia', { exact: true }).boundingBox()
    assert.ok(search.x + search.width <= efficacy.x + 1 || search.y + search.height <= efficacy.y + 1 || efficacy.y + efficacy.height <= search.y + 1, 'No filter overlap at ' + width)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  }
  await page.setViewportSize({ width: 1280, height: 1000 }); await page.screenshot({ path: '/tmp/investigation-filters-fixed.png', fullPage: true })
  await page.getByRole('button', { name: 'Nueva investigación', exact: true }).click()
  const select = async (label, option) => { await page.getByRole('combobox', { name: label, exact: true }).click(); await page.getByRole('option', { name: option, exact: true }).click() }
  await select('Novedad laboral', 'INC-1 - Incidente - Ana Prueba')
  await select('Funcionario responsable', 'Ana Prueba - Cargo')
  await page.getByRole('combobox', { name: 'Funcionario investigador 1', exact: true }).click()
  assert.equal(await page.getByRole('option', { name: 'Ana Prueba - Cargo', exact: true }).count(), 0)
  await page.getByRole('option', { name: 'Bruno Prueba - Cargo', exact: true }).click()
  await select('Funcionario responsable', 'Bruno Prueba - Cargo')
  assert.match(await page.getByRole('combobox', { name: 'Funcionario investigador 1', exact: true }).innerText(), /Selecciona funcionario/)
  await select('Funcionario investigador 1', 'Ana Prueba - Cargo')
  await select('Novedad laboral', 'INC-2 - Incidente - Bruno Prueba')
  assert.match(await page.getByRole('combobox', { name: 'Funcionario responsable', exact: true }).innerText(), /Bruno/)
  assert.match(await page.getByRole('combobox', { name: 'Funcionario investigador 1', exact: true }).innerText(), /Ana/)
  await select('Funcionario responsable', 'Clara Prueba - Cargo')
  await page.getByRole('combobox', { name: 'Funcionario investigador 1', exact: true }).click()
  assert.equal(await page.getByRole('option', { name: 'Clara Prueba - Cargo', exact: true }).count(), 0)
  await page.getByRole('option', { name: 'Ana Prueba - Cargo', exact: true }).click()
  await page.getByLabel('Análisis de causas', { exact: true }).fill('Análisis que debe conservarse al regresar de crear una referencia')
  await page.getByText('No hay ACPM disponibles.', { exact: true }).waitFor()
  const acpmLink = page.getByRole('link', { name: 'Crear ACPM', exact: true })
  assert.equal(await acpmLink.getAttribute('href'), '/dashboard/acpm'); assert.equal(await acpmLink.getAttribute('target'), '_blank')
  acpms = [{ id: 'new-acpm', name: 'Nueva acción', year: 2026 }]
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await select('ACPM relacionada', '2026 - Nueva acción')
  assert.ok((await page.getByRole('dialog').locator('textarea').first().inputValue()).includes('conservarse'))
  await select('Origen ACPM', 'Gestión documental')
  await page.getByText('No hay documentos disponibles.', { exact: true }).waitFor()
  assert.equal(await page.getByRole('link', { name: 'Crear documento', exact: true }).getAttribute('href'), '/dashboard/documents')
  documents = [{ id: 'new-document', code: 'DOC-1', name: 'Documento relacionado' }]
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await select('Documento relacionado', 'DOC-1 - Documento relacionado')
  await page.getByRole('button', { name: 'Crear investigación', exact: true }).click()
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  assert.equal(writes.length, 1); assert.equal(writes[0].responsibleEmployeeId, people[2].id); assert.equal(writes[0].reviewers[0].employeeId, people[0].id)
  await page.goto(origin + '/dashboard/incidents')
  await page.getByRole('button', { name: 'Nueva novedad', exact: true }).click()
  const date = page.locator('#incident-date'), today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date())
  assert.equal(await date.getAttribute('max'), today)
  await date.fill('2099-12-31'); assert.equal(await date.evaluate(el => el.validity.rangeOverflow), true)
  await date.fill(today); assert.equal(await date.evaluate(el => el.validity.rangeOverflow), false)
  assert.equal(writes.length, 1, 'Future-date checks do not write any incidents')
  assert.deepEqual(errors, [])
  console.log('Labor/investigation browser passed: responsive filters, impartial team and reset, empty/populated references, links/draft preservation, date maximum; isolated API only')
}
run().catch(async error => {
  const page = browser?.contexts()[0]?.pages()[0]
  if (page) { await page.screenshot({ path: '/tmp/investigation-test-failure.png', fullPage: true }); console.error((await page.locator('body').innerText()).slice(-2500)) }
  console.error(error); process.exitCode = 1
}).finally(async () => { await browser?.close() })
