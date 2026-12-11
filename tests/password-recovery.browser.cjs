const assert = require('node:assert/strict'), path = require('node:path'), crypto = require('node:crypto')
const { chromium } = require(process.env.PLAYWRIGHT_PATH || '/Users/cristiancortes/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')
require('@next/env').loadEnvConfig(path.resolve(__dirname, '..'), true, { info() {}, error() {} })
if (!process.env.SESSION_JWT_SECRET || process.env.SESSION_JWT_ALGORITHM !== 'HS256') throw Error('Local HS256 configuration required')
const h = Buffer.from(JSON.stringify({ alg: 'HS256' })).toString('base64url'), p = Buffer.from(JSON.stringify({ sub: 'test-user', role: 'ADMIN_COMPANY', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')
const jwt = `${h}.${p}.${crypto.createHmac('sha256', process.env.SESSION_JWT_SECRET).update(`${h}.${p}`).digest('base64url')}`
const origin = process.env.TEST_ORIGIN || 'http://localhost:3001'
let browser
async function run() {
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true })
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } }), writes = [], errors = []
  let companies = [{ id: '11111111-1111-4111-8111-111111111111', name: 'Empresa Uno' }, { id: '22222222-2222-4222-8222-222222222222', name: 'Empresa Dos' }], resetStatus = 200, changeStatus = 401
  await context.route('**/api/**', async route => {
    const request = route.request(), url = new URL(request.url()), method = request.method()
    let data = [], status = 200, message = 'OK', headers = {}
    if (method !== 'GET') writes.push({ url: url.pathname, body: request.postData() ? request.postDataJSON() : null, auth: request.headers().authorization })
    if (url.pathname === '/api/auth/lookup') { await route.fulfill({ json: { companies } }); return }
    if (url.pathname === '/api/auth/reset-password') { status = resetStatus; message = status === 400 ? 'El enlace de recuperación es inválido o ha expirado' : 'OK' }
    if (url.pathname === '/api/auth/change-password') { status = changeStatus; message = status === 401 ? 'La contraseña actual no es válida' : 'OK' }
    if (url.pathname === '/api/auth/logout') { status = 401; headers = { 'set-cookie': 'sgc_session=; Path=/; Max-Age=0' } }
    if (url.pathname === '/api/company/me') data = { id: companies[0].id, name: 'Empresa Uno' }
    if (url.pathname.startsWith('/api/user/')) data = { id: 'test-user', name: 'Prueba', email: 'test@example.com' }
    if (url.pathname === '/api/notifications/unread-count') data = { count: 0 }
    if (url.pathname === '/api/notifications') data = { items: [], total: 0 }
    if (url.pathname === '/api/subscriptions/me/consumption') { status = 403; message = 'Sin configuración' }
    await route.fulfill({ status, headers, contentType: 'application/json', body: JSON.stringify({ ok: status === 200, message, data }) })
  })
  const page = await context.newPage()
  page.on('pageerror', e => errors.push(e.message))
  await page.goto(origin + '/login')
  await page.getByRole('button', { name: '¿Olvidaste tu contraseña?', exact: true }).click()
  await page.getByLabel('Correo electrónico', { exact: true }).fill('user@example.com')
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()
  await page.getByLabel('Empresa', { exact: true }).selectOption(companies[1].id)
  await page.getByRole('button', { name: 'Enviar enlace', exact: true }).click()
  await page.getByRole('status').filter({ hasText: 'Si el correo' }).waitFor()
  assert.deepEqual(writes.find(w => w.url.endsWith('/forgot-password')).body, { email: 'user@example.com', companyId: companies[1].id })
  assert.equal(writes.find(w => w.url.endsWith('/forgot-password')).auth, undefined)
  await page.screenshot({ path: '/tmp/password-recovery-sent.png' })
  await page.getByRole('button', { name: 'Volver al inicio de sesión', exact: true }).click()
  const originalCompanies = companies; companies = []
  await page.getByRole('button', { name: '¿Olvidaste tu contraseña?', exact: true }).click()
  await page.getByLabel('Correo electrónico', { exact: true }).fill('unknown@example.com')
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()
  await page.getByRole('status').filter({ hasText: 'Si el correo' }).waitFor()
  assert.equal(writes.filter(w => w.url.endsWith('/forgot-password')).length, 1)
  companies = originalCompanies
  await page.goto(origin + '/reset-password')
  await page.getByRole('alert').filter({ hasText: 'no es válido' }).waitFor()
  await page.goto(origin + '/reset-password?token=one-time-test-token')
  await page.getByLabel('Nueva contraseña', { exact: true }).waitFor()
  assert.equal(new URL(page.url()).searchParams.has('token'), false)
  assert.equal(await page.locator('script[src*="/va/"]').count(), 0)
  assert.equal(await page.evaluate(() => Object.values(localStorage).some(v => v.includes('one-time-test-token'))), false)
  await page.getByLabel('Nueva contraseña', { exact: true }).fill('NewPassword123*')
  await page.getByLabel('Confirmar nueva contraseña', { exact: true }).fill('Different123*')
  await page.getByRole('button', { name: 'Guardar nueva contraseña', exact: true }).click()
  await page.getByRole('alert').filter({ hasText: 'no coinciden' }).waitFor()
  assert.equal(writes.filter(w => w.url.endsWith('/reset-password')).length, 0)
  await page.getByLabel('Confirmar nueva contraseña', { exact: true }).fill('NewPassword123*')
  resetStatus = 400
  await page.getByRole('button', { name: 'Guardar nueva contraseña', exact: true }).click()
  await page.getByRole('alert').filter({ hasText: 'ha expirado' }).waitFor()
  assert.equal(await page.getByRole('button', { name: 'Guardar nueva contraseña', exact: true }).count(), 0)
  resetStatus = 200
  await page.goto(origin + '/reset-password?token=valid-one-time-test-token')
  await page.getByLabel('Nueva contraseña', { exact: true }).fill('NewPassword123*')
  await page.getByLabel('Confirmar nueva contraseña', { exact: true }).fill('NewPassword123*')
  await page.setViewportSize({ width: 390, height: 844 })
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  await page.screenshot({ path: '/tmp/password-reset-mobile.png', fullPage: true })
  await page.getByRole('button', { name: 'Guardar nueva contraseña', exact: true }).click()
  await page.getByRole('status').filter({ hasText: 'Tu contraseña se restableció' }).waitFor()
  assert.equal(await page.getByLabel('Nueva contraseña', { exact: true }).count(), 0)
  await context.addCookies([{ name: 'sgc_session', value: jwt, url: origin }])
  await page.evaluate(({ jwt, company }) => localStorage.setItem('sgc_auth', JSON.stringify({ state: { accessToken: jwt, refreshToken: 'test-refresh', modules: [], company }, version: 0 })), { jwt, company: companies[0] })
  await page.goto(origin + '/dashboard/settings')
  await page.getByRole('button', { name: 'Cambiar contraseña', exact: true }).click()
  await page.getByLabel('Contraseña actual', { exact: true }).fill('WrongPassword123*')
  await page.getByLabel('Nueva contraseña', { exact: true }).fill('UpdatedPassword123*')
  await page.getByLabel('Confirmar nueva contraseña', { exact: true }).fill('UpdatedPassword123*')
  await page.getByRole('button', { name: 'Guardar contraseña', exact: true }).click()
  await page.getByRole('alert').filter({ hasText: 'contraseña actual no es válida' }).waitFor()
  assert.equal(writes.filter(w => w.url.endsWith('/change-password')).length, 1)
  assert.equal(writes.filter(w => w.url.endsWith('/refresh')).length, 0)
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('sgc_auth')).state.accessToken !== null), true)
  await page.screenshot({ path: '/tmp/password-change-mobile.png' })
  await page.getByLabel('Contraseña actual', { exact: true }).fill('CurrentPassword123*')
  changeStatus = 200
  await page.getByRole('button', { name: 'Guardar contraseña', exact: true }).click()
  await page.waitForURL('**/login')
  assert.equal(await page.evaluate(() => localStorage.getItem('sgc_auth')), null)
  assert.equal((await context.cookies()).some(c => c.name === 'sgc_session'), false)
  assert.equal(writes.filter(w => w.url.endsWith('/change-password')).at(-1).auth, `Bearer ${jwt}`)
  assert.deepEqual(errors, [])
  console.log('Password browser checks passed: multi-company recovery, neutral confirmation, invalid/expired token, URL cleanup/no analytics, matching passwords, mobile, 401 without refresh/logout, Bearer change and session cleanup')
}
run().catch(error => { console.error(error); process.exitCode = 1 }).finally(async () => { await browser?.close() })
