const assert = require('node:assert/strict'), crypto = require('node:crypto'), path = require('node:path'), fs = require('node:fs')
const { PDFDocument } = require('pdf-lib')
const { chromium } = require(process.env.PLAYWRIGHT_PATH || '/Users/cristiancortes/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')
require('@next/env').loadEnvConfig(path.resolve(__dirname, '..'), true, { info() {}, error() {} })
if (!process.env.SESSION_JWT_SECRET || process.env.SESSION_JWT_ALGORITHM !== 'HS256') throw Error('Local HS256 configuration required')
const header = Buffer.from(JSON.stringify({ alg: 'HS256' })).toString('base64url'), payload = Buffer.from(JSON.stringify({ sub: 'isolated-browser-test', role: 'ADMIN_COMPANY', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')
const token = `${header}.${payload}.${crypto.createHmac('sha256', process.env.SESSION_JWT_SECRET).update(`${header}.${payload}`).digest('base64url')}`
const company = { id: '3fa85f64-5717-4562-b3fc-2c963f66afa6', name: 'Empresa actual de prueba', nit: '901234567-8' }
const modules = [{ id: 'sgsst', code: 'SG_SST', name: 'Gestión del SG-SST', index: 1, parentId: null, children: [{ id: 'responsible', code: 'SGI_RESPONSIBLE', name: 'Responsable SG-SST', parentId: 'sgsst', index: 1 }] }]
let browser
async function run() {
  const pdf = await PDFDocument.create(); pdf.addPage().drawText('Original signed document - isolated test'); const signedBytes = Buffer.from(await pdf.save())
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true })
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } }), origin = 'http://localhost:3001'
  await context.addCookies([{ name: 'sgc_session', value: token, url: origin }])
  await context.addInitScript(({ token, modules, company }) => {
    if (window.top !== window) return
    localStorage.setItem('sgc_auth', JSON.stringify({ state: { accessToken: token, modules, company: { id: company.id, name: company.name } }, version: 0 }))
    localStorage.setItem('sgiResponsibleCompanyName', 'Empresa anterior que no debe utilizarse')
    localStorage.setItem('sgiResponsibleLegalRepresentativeName', 'Representante de otra empresa')
  }, { token, modules, company })
  const employee = { id: 'employee', name: 'Responsable', lastName: 'Prueba', email: 'test@example.com', job: { id: 'job', name: 'Profesional SST' } }
  const responsible = { id: 'responsible-id', employeeId: employee.id, companyId: company.id, signatureDate: '2026-12-17', employee }
  let assigned = true, denyNit = false
  const companyRequests = []
  let documents = [{ id: 'signed', type: 'SGI_RESPONSIBLE', originalName: 'designacion-firmada.pdf', mimeType: 'application/pdf', isConfirmed: true, downloadUrl: '/api/test-signed-document', createdAt: '2026-12-17T15:00:00Z' }]
  const page = await context.newPage(), errors = [], writes = []
  page.setDefaultTimeout(15000); page.on('pageerror', e => errors.push(e.message))
  await page.route('**/api/**', async route => {
    const req = route.request(), p = new URL(req.url()).pathname
    if (p.startsWith('/api/company/')) companyRequests.push(p)
    let data = [], status = 200
    if (p === '/api/test-signed-document') { await route.fulfill({ contentType: 'application/octet-stream', body: signedBytes }); return }
    if (p === '/api/modules/me') data = modules
    else if (p.endsWith('/unread-count')) data = { count: 0 }
    else if (p === '/api/notifications') data = { items: [], total: 0 }
    else if (p === '/api/employee') data = [employee]
    else if (p === '/api/company/' + company.id) { data = company; if (denyNit) { status = 403; data = null } }
    else if (p === '/api/employee/sgi-responsible') { data = responsible; if (!assigned) { status = 404; data = null } }
    else if (p === '/api/employee/sgi-responsible/documents') {
      if (req.method() === 'POST') { writes.push({ p, body: req.postData() }); assert.match(req.postData(), /SGI_RESPONSIBLE/); documents = [...documents, { ...documents[0], id: 'uploaded', originalName: 'nuevo-soporte.pdf' }]; data = documents[1] }
      else data = documents
    }
    await route.fulfill({ status, json: { ok: status === 200, data, message: status === 200 ? 'OK' : 'Sin acceso a la empresa' } })
  })
  await page.goto(origin + '/dashboard/sgi-responsible')
  const section = page.getByRole('region', { name: 'Documentos del responsable SG-SST', exact: true })
  await section.getByText('designacion-firmada.pdf', { exact: true }).waitFor()
  const designationSection = page.getByRole('region', { name: 'Designación actual', exact: true })
  for (const panel of [designationSection, section]) {
    assert.equal(await panel.evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(254, 255, 255)', 'Information panels use the application white surface')
  }
  assert.equal(await page.getByRole('dialog').count(), 0)
  const original = page.waitForEvent('download'); await section.getByRole('button', { name: 'Descargar designacion-firmada.pdf', exact: true }).click()
  await (await original).saveAs('/tmp/sgi-signed-original.pdf')
  assert.deepEqual(fs.readFileSync('/tmp/sgi-signed-original.pdf'), signedBytes, 'A signed document is downloaded unchanged')
  await section.getByRole('button', { name: 'Ver designacion-firmada.pdf', exact: true }).click()
  await page.getByRole('dialog').locator('iframe').waitFor(); await page.getByRole('dialog').getByRole('button', { name: 'Cerrar', exact: true }).click()
  await section.getByRole('button', { name: 'Cargar documento', exact: true }).click()
  await page.getByLabel('Seleccionar documento del responsable').setInputFiles({ name: 'nuevo-soporte.pdf', mimeType: 'application/pdf', buffer: signedBytes })
  await page.getByRole('button', { name: 'Subir documento', exact: true }).click(); await section.getByText('nuevo-soporte.pdf', { exact: true }).waitFor()
  assert.equal(writes.length, 1, 'File upload does not require updating the responsible')
  await page.screenshot({ path: '/tmp/sgi-main-documents.png', fullPage: true })
  await page.getByRole('button', { name: 'Actualizar responsable', exact: true }).click()
  assert.equal(await page.getByLabel('Nombre de la empresa', { exact: true }).inputValue(), company.name)
  assert.equal(await page.getByLabel('Nombre de la empresa', { exact: true }).getAttribute('readonly'), '')
  assert.equal(await page.getByLabel('NIT', { exact: true }).inputValue(), company.nit)
  assert.equal(await page.getByLabel('Nombre del representante legal', { exact: true }).inputValue(), '')
  await page.getByLabel('Nombre del representante legal', { exact: true }).fill('Representante actual')
  assert.equal(await page.getByRole('dialog').locator('input[type=file]').count(), 0)
  const designation = page.waitForEvent('download'); await page.getByRole('button', { name: 'Descargar documento para firma', exact: true }).click()
  await (await designation).saveAs('/tmp/sgi-designation-company.pdf')
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click()
  await page.setViewportSize({ width: 390, height: 844 }); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  await page.screenshot({ path: '/tmp/sgi-main-documents-mobile.png', fullPage: true })
  assigned = false; await page.reload(); await page.getByRole('button', { name: 'Asignar Responsable SG-SST', exact: true }).click()
  assert.equal(await page.getByLabel('Nombre de la empresa', { exact: true }).inputValue(), company.name)
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click()
  denyNit = true; await page.reload(); await page.getByRole('button', { name: 'Asignar Responsable SG-SST', exact: true }).click()
  await page.getByLabel('Funcionario responsable', { exact: true }).click(); await page.getByRole('option', { name: 'Responsable Prueba', exact: true }).click()
  await page.getByLabel('Fecha de firma', { exact: true }).fill('2026-12-17')
  const draft = page.waitForEvent('download'); await page.getByRole('button', { name: 'Descargar borrador', exact: true }).click()
  const draftFile = await draft; assert.ok(draftFile.suggestedFilename().startsWith('borrador-')); await draftFile.saveAs('/tmp/sgi-designation-draft.pdf')
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click()
  denyNit = false; await page.reload(); await page.getByRole('button', { name: 'Asignar Responsable SG-SST', exact: true }).click()
  await page.getByRole('button', { name: 'Descargar documento para firma', exact: true }).waitFor()
  assert.equal(await page.getByLabel('NIT', { exact: true }).inputValue(), company.nit, 'The supplied company-by-ID endpoint provides the NIT')
  assert.ok(companyRequests.length > 0)
  assert.ok(companyRequests.every(p => p === '/api/company/' + company.id), 'Only the active company is requested; no /me dependency')
  assert.deepEqual(errors, [])
  console.log('SG-SST responsible browser passed: session company/NIT, unchanged signed download, preview/upload outside update, scoped representative, mobile, assignment and denied-NIT guard; isolated APIs')
}
run().catch(async error => { const page = browser?.contexts()[0]?.pages()[0]; if (page) await page.screenshot({ path: '/tmp/sgi-test-failure.png', fullPage: true }); console.error(error); process.exitCode = 1 }).finally(async () => { await browser?.close() })
