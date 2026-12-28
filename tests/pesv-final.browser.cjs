const assert = require('node:assert/strict'), crypto = require('node:crypto'), path = require('node:path')
const { PDFDocument } = require('pdf-lib')
const { chromium } = require(process.env.PLAYWRIGHT_PATH || '/Users/cristiancortes/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')
require('@next/env').loadEnvConfig(path.resolve(__dirname, '..'), true, { info() {}, error() {} })
if (!process.env.SESSION_JWT_SECRET || process.env.SESSION_JWT_ALGORITHM !== 'HS256') throw Error('Local HS256 configuration required')
const header = Buffer.from(JSON.stringify({ alg: 'HS256' })).toString('base64url')
const payload = Buffer.from(JSON.stringify({ sub: 'isolated-browser-test', role: 'ADMIN_COMPANY', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')
const token = `${header}.${payload}.${crypto.createHmac('sha256', process.env.SESSION_JWT_SECRET).update(`${header}.${payload}`).digest('base64url')}`
const modules = [{ id: 'pesv', code: 'PESV', name: 'PESV', index: 1, parentId: null, children: ['PESV_IMPROVEMENT', 'PESV_COMMUNICATIONS'].map((code, index) => ({ id: code, code, name: code, parentId: 'pesv', index })) }]
const person = { id: '3fa85f64-5717-4562-b3fc-2c963f66afa6', name: 'Persona de prueba' }
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date()), year = Number(today.slice(0, 4))
let browser
async function run() {
  const pdf = await PDFDocument.create(); pdf.addPage(); const exportBytes = Buffer.from(await pdf.save())
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true })
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } }), origin = 'http://localhost:3001'
  await context.addCookies([{ name: 'sgc_session', value: token, url: origin }])
  await context.addInitScript(({ token, modules }) => {
    localStorage.setItem('sgc_auth', JSON.stringify({ state: { accessToken: token, modules, company: { id: 'test-company', name: 'Empresa de prueba' } }, version: 0 }))
    for (const module of ['improvement', 'communications']) localStorage.setItem(`safecloud:pesv-${module}`, JSON.stringify([{ id: 'poisoned-demo', values: { name: 'NO MOSTRAR MOCK LOCAL' } }]))
  }, { token, modules })
  const records = new Map(), documents = new Map(), writes = [], errors = [], requests = []
  let fail = false
  const page = await context.newPage()
  page.on('pageerror', e => errors.push(e.message))
  await page.route('**/api/**', async route => {
    const req = route.request(), url = new URL(req.url()), p = url.pathname, method = req.method()
    requests.push(p)
    let data = [], status = 200
    if (p.includes('/pesv/') && fail) { await route.fulfill({ status: 503, json: { ok: false, message: 'Servicio PESV no disponible' } }); return }
    if (p === '/api/modules/me') data = modules
    else if (p === '/api/company/test-company') data = { id: 'test-company', name: 'Empresa de prueba', nit: '901444444-4' }
    else if (p.endsWith('/unread-count')) data = { count: 0 }
    else if (p === '/api/notifications') data = { items: [], total: 0 }
    else if (p.endsWith('/export')) { await route.fulfill({ contentType: 'application/pdf', body: exportBytes }); return }
    else if (p.endsWith('/catalogs')) data = { people: [person], communicationMechanisms: [...records.values()].filter(r => r.kind === 'communication-mechanism') }
    else if (p.endsWith('/documents')) {
      const base = p.slice(0, -10)
      if (method === 'POST') {
        writes.push({ p, body: req.postData() }); assert.match(req.postData(), /(?:ACPM_EVIDENCE|PESV_COMMUNICATION_EVIDENCE)/)
        documents.set(base, [{ id: 'proof', originalName: 'soporte.png', mimeType: 'image/png', createdAt: today }]); data = { id: 'proof' }
      } else data = documents.get(base) || []
    } else if (p.startsWith('/api/pesv/')) {
      if (method === 'POST') {
        const body = req.postDataJSON(); writes.push({ p, body })
        const kind = p.endsWith('/acpm') ? 'pesv-acpm-format' : 'communication-mechanism'
        if (kind === 'pesv-acpm-format') {
          assert.ok(!body.investigationId || body.origin === 'Investigación')
          assert.ok(!body.findingId || body.origin === 'Auditoría')
        }
        data = { ...body, id: crypto.randomUUID(), kind, version: 1, status: 'PENDING', createdAt: today + 'T12:00:00Z', updatedAt: today + 'T12:00:00Z', entries: [], history: [{ event: 'CREATED', createdAt: today + 'T12:00:00Z' }], links: {} }
        records.set(p + '/' + data.id, data)
      } else if (method === 'PUT') {
        const body = req.postDataJSON(); writes.push({ p, body }); assert.equal(body.version, records.get(p).version)
        data = { ...records.get(p), ...body, version: body.version + 1 }; records.set(p, data)
      } else if (records.has(p)) data = records.get(p)
      else if (p.endsWith('/entries')) throw Error('Unsupported GET entries requested')
      else { const items = [...records].filter(([key]) => key.slice(0, key.lastIndexOf('/')) === p).map(([, r]) => r); data = { items, total: items.length } }
    }
    await route.fulfill({ status, json: { ok: true, data } })
  })
  const select = async (label, option) => { await page.getByRole('combobox', { name: label, exact: true }).click(); await page.getByRole('option', { name: option, exact: true }).click() }
  const save = async () => { await page.getByRole('dialog').getByRole('button', { name: 'Guardar', exact: true }).click(); await page.getByRole('dialog').waitFor({ state: 'hidden' }) }
  for (const module of ['improvement', 'communications']) {
    await page.goto(origin + '/dashboard/pesv-' + module)
    const name = module === 'improvement' ? 'Formato API de prueba' : 'Mecanismo API de prueba'
    await page.getByRole('button', { name: module === 'improvement' ? 'Nuevo formato ACPM' : 'Nuevo mecanismo de comunicación', exact: true }).click()
    assert.equal(await page.getByText('NO MOSTRAR MOCK LOCAL').count(), 0)
    await page.getByRole('textbox', { name: 'Nombre', exact: true }).fill(name)
    await select('Responsable', person.name)
    if (module === 'improvement') {
      await select('Tipo de acción', 'Correctiva'); await select('Origen', 'Investigación')
      await page.getByRole('combobox', { name: 'Investigación relacionada', exact: true }).waitFor()
      assert.equal(await page.getByRole('combobox', { name: 'Hallazgo de auditoría relacionado', exact: true }).count(), 0)
      await select('Origen', 'Otro')
      assert.equal(await page.getByRole('combobox', { name: 'Investigación relacionada', exact: true }).count(), 0)
      for (const label of ['Fecha del documento', 'Inicio previsto', 'Fecha límite']) await page.getByLabel(label, { exact: true }).fill(today)
      for (const label of ['Documento / referencia de origen', 'No conformidad / situación que requiere mejora', 'Análisis de causas', 'Acción propuesta', 'Recursos y entregable esperado', 'Criterios para verificar cumplimiento y eficacia', 'Nombre / cargo de quien aprueba']) await page.getByLabel(label, { exact: true }).fill('Información verificada de prueba')
    } else {
      await select('Medio', 'Correo'); await select('Tipo', 'Interno'); await select('Frecuencia mínima', 'Trimestral')
      for (const label of ['Destinatarios y niveles de la organización', 'Cómo recibir propuestas y retroalimentación', 'Recepción, respuesta y responsables', 'Promoción de hábitos y comportamientos seguros']) await page.getByLabel(label, { exact: true }).fill('Información verificada de prueba')
    }
    await save()
    await page.getByRole('button', { name: 'Acciones de ' + name, exact: true }).click(); await page.getByRole('menuitem', { name: 'Editar', exact: true }).click()
    await page.getByRole('textbox', { name: 'Nombre', exact: true }).fill(name + ' editado'); await save()
    await page.getByRole('button', { name: 'Acciones de ' + name + ' editado', exact: true }).click();
    const download = page.waitForEvent('download'); await page.getByRole('menuitem', { name: 'Descargar documento', exact: true }).click()
    await (await download).saveAs('/tmp/pesv-' + module + '-apa-final.pdf')
    await page.getByRole('button', { name: 'Acciones de ' + name + ' editado', exact: true }).click(); await page.getByRole('menuitem', { name: 'Cargar evidencia', exact: true }).click()
    await page.getByLabel('Seleccionar evidencia', { exact: true }).setInputFiles({ name: 'soporte.png', mimeType: 'image/png', buffer: Buffer.from('isolated-test') })
    await page.getByRole('dialog').getByRole('button', { name: 'Cargar evidencia', exact: true }).click(); await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await page.reload()
    await page.getByText(module === 'improvement' ? 'Formato con soporte' : 'Documentado', { exact: true }).waitFor()
    const summary = page.waitForEvent('download'); await page.getByRole('button', { name: 'Descargar PDF', exact: true }).click()
    await (await summary).saveAs('/tmp/pesv-' + module + '-apa-final-summary.pdf')
    await page.getByRole('button', { name: 'Acciones de ' + name + ' editado', exact: true }).click(); await page.getByRole('menuitem', { name: 'Ver detalle y evidencias', exact: true }).click()
    await page.getByText('soporte.png', { exact: true }).waitFor()
    await page.screenshot({ path: '/tmp/pesv-' + module + '-api.png', fullPage: true })
    await page.setViewportSize({ width: 390, height: 844 })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    await page.setViewportSize({ width: 1440, height: 1000 })
  }
  fail = true; await page.reload(); await page.getByRole('alert').filter({ hasText: 'Servicio PESV no disponible' }).waitFor()
  assert.equal(await page.getByText('NO MOSTRAR MOCK LOCAL').count(), 0)
  assert.equal(writes.filter(w => /\/documents$/.test(w.p)).length, 2)
  assert.equal(writes.filter(w => w.body?.version === 1).length, 2)
  assert.equal(writes.length, 6)
  assert.ok(!requests.some(p => p.endsWith('/entries')))
  assert.deepEqual(errors, [])
  console.log('PESV final browser passed: API create/edit/upload/reload/detail, server versions, no local mocks, mobile and failures; no real backend writes')
}
run().catch(e => { console.error(e); process.exitCode = 1 }).finally(async () => { await browser?.close() })
