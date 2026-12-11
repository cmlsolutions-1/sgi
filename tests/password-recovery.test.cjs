const assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript')
let calls = [], cleared = 0, clearedStorage = 0, response, session = 'access-token'
function load(file) {
  const module = { exports: {} }
  new Function('require', 'module', 'exports', ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(name => name === '@/lib/apiClient' ? { ensureFreshAccessToken: async () => session } : name === '@/store/auth.store' ? { useAuthStore: { getState: () => ({ clear: () => cleared++ }), persist: { clearStorage: async () => clearedStorage++ } } } : require(name), module, module.exports)
  return module.exports
}
const model = load('lib/auth/password.ts'), api = load('services/passwordService.ts')
global.fetch = async (url, options) => { calls.push({ url, ...options }); return response(url, options) }
async function main() {
  assert.equal(model.passwordError('NewPassword123*', 'NewPassword123*'), null)
  for (const value of ['short1', '12345678', 'abcdefgh', 'a1' + 'x'.repeat(71)]) assert.ok(model.passwordError(value, value))
  assert.match(model.passwordError('Password123', 'Different123'), /no coinciden/)
  response = () => Response.json({ ok: true, data: {} })
  await api.forgotPassword(' USER@EXAMPLE.COM ', 'company-id')
  assert.deepEqual(JSON.parse(calls.at(-1).body), { email: 'user@example.com', companyId: 'company-id' })
  assert.equal(calls.at(-1).credentials, 'omit'); assert.equal(calls.at(-1).headers.Authorization, undefined)
  await api.resetPassword('opaque-reset-token', 'NewPassword123*')
  assert.equal(calls.at(-1).method, 'POST'); assert.equal(calls.at(-1).url, '/api/auth/reset-password')
  assert.deepEqual(JSON.parse(calls.at(-1).body), { token: 'opaque-reset-token', newPassword: 'NewPassword123*' })
  await api.changePassword('Current123', 'NewPassword123*')
  assert.equal(calls.at(-1).method, 'PUT'); assert.equal(calls.at(-1).headers.Authorization, 'Bearer access-token')
  response = () => Response.json({ ok: false, message: 'La contraseña actual no es válida' }, { status: 401 })
  calls = []
  await assert.rejects(() => api.changePassword('Wrong123', 'NewPassword123*'), /no es válida/)
  assert.equal(calls.length, 1, 'Wrong password is not retried as an expired session'); assert.equal(cleared, 0)
  response = () => Response.json({ ok: false }, { status: 429 })
  await assert.rejects(() => api.forgotPassword('user@example.com', 'company'), /Espera unos minutos/)
  response = () => Response.json({ companies: [{ id: 'company', name: 'Empresa' }] })
  assert.equal((await api.recoveryCompanies('user@example.com'))[0].id, 'company')
  response = () => Response.json({ companies: [] })
  assert.deepEqual(await api.recoveryCompanies('unknown@example.com'), [])
  response = () => Response.json({ message: 'Token requerido' }, { status: 401 })
  await api.clearPasswordSession(); assert.equal(cleared, 1); assert.equal(clearedStorage, 1)
  assert.equal(calls.at(-1).url, '/api/auth/logout'); assert.equal(calls.at(-1).headers, undefined)
  response = () => { throw Error('Network unavailable') }
  await assert.rejects(() => api.clearPasswordSession(), /Network/)
  assert.equal(cleared, 2); assert.equal(clearedStorage, 2)
  session = null; calls = []
  await assert.rejects(() => api.changePassword('Current123', 'NewPassword123*'), /expiró/)
  assert.equal(calls.length, 0)
  console.log('Password checks passed: rules, confirmation, public requests, Bearer change, no 401 retry, rate limits, company lookup and session cleanup')
}
main().catch(error => { console.error(error); process.exitCode = 1 })
