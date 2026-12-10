const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), ts = require('typescript')
let calls = [], respond
function load(file) {
  const module = { exports: {} }
  const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  new Function('require', 'module', 'exports', source)(name => name === '@/lib/apiClient' ? { apiFetch: async (url, options) => { calls.push({ url, ...options }); return respond(url, options) } } : require(name), module, module.exports)
  return module.exports
}
const model = load('lib/subscriptions/model.ts'), api = load('services/subscriptionService.ts')
const response = data => Response.json({ ok: true, data })
const storage = { includedBytes: 66e9, extraStorageBytes: 0, capacityBytes: 66e9, usedBytes: 54.12e9, availableBytes: 11.88e9, excessBytes: 0, percentage: 82, threshold: 80, storageStatus: 'WARNING', calculationStatus: 'READY', calculatedAt: '2026-12-09T12:00:00Z', scope: 'SUBSCRIPTION', unit: 'BYTE', bytesPerGB: 1e9 }
const consumption = { configurationStatus: 'CONFIGURED', company: { id: 'company', activeEmployees: 52, inactiveEmployees: 8, employeeExcess: 2, employeeLimit: 50 }, storage, currentAlert: null, enforcement: 'INFORMATIONAL' }
async function main() {
  const draft = { quantities: { PLAN_1: 2, PLAN_2: 0, PLAN_3: 4 }, extraStorageGB: '10' }
  assert.deepEqual(model.commercialPayload(draft), { quantities: draft.quantities, extraStorageBytes: 10e9 })
  assert.equal(model.commercialPayload({ ...draft, extraStorageGB: '0.000000001' }).extraStorageBytes, 1)
  assert.equal(model.commercialPayload({ ...draft, extraStorageGB: '9007199.254740991' }).extraStorageBytes, Number.MAX_SAFE_INTEGER)
  for (const bytes of [0, 1, 10e9, 12345678901, Number.MAX_SAFE_INTEGER]) assert.equal(model.commercialPayload({ ...draft, extraStorageGB: model.storageGBInput(bytes) }).extraStorageBytes, bytes)
  for (const extraStorageGB of ['', '-1', 'Infinity', '1e9', '0.0000000001', '9007199.254740992']) assert.throws(() => model.commercialPayload({ ...draft, extraStorageGB }))
  assert.throws(() => model.commercialPayload({ ...draft, quantities: { ...draft.quantities, PLAN_1: 1.5 } }))
  respond = () => response(consumption)
  assert.equal((await api.getCompanyConsumption('company')).company.activeEmployees, 52)
  assert.equal(calls.at(-1).url, '/api/subscriptions/me/consumption')
  assert.equal(calls.at(-1).cache, 'no-store')
  await assert.rejects(() => api.getCompanyConsumption('another-company'), /no corresponde/)
  respond = () => response({ ...consumption, storage: { ...storage, percentage: Infinity } })
  await assert.rejects(() => api.getCompanyConsumption('company'), /porcentaje/)
  respond = () => response({ ...consumption, storage: { ...storage, usedBytes: -1 } })
  await assert.rejects(() => api.getCompanyConsumption('company'), /no válida/)
  respond = () => response({ ...consumption, configurationStatus: 'SUBSCRIPTION_MISSING', company: { ...consumption.company, employeeLimit: null }, storage: null })
  assert.equal((await api.getCompanyConsumption('company')).storage, null)
  respond = () => response({ ...consumption, storage: { ...storage, capacityBytes: 0, percentage: null, threshold: null, storageStatus: 'UNCONFIGURED' } })
  assert.equal((await api.getCompanyConsumption('company')).storage.percentage, null)
  calls = []; respond = url => response({ items: [{ id: url.includes('page=1') ? 'one' : 'two' }], total: 2 })
  assert.equal((await api.listSubscriptions()).length, 2)
  assert.equal(calls.length, 2)
  respond = () => response({ items: [], total: 1 })
  await assert.rejects(() => api.listSubscriptions(), /página vacía/)
  respond = () => response({ id: 'sub' }); calls = []
  await api.createSubscription({ ownerUserId: 'owner', ...model.commercialPayload(draft) })
  assert.equal(calls[0].method, 'POST'); assert.equal(JSON.parse(calls[0].body).ownerUserId, 'owner')
  await api.updateSubscription('sub', { ...model.commercialPayload(draft), version: 7 })
  assert.equal(calls.at(-1).method, 'PUT'); assert.equal(JSON.parse(calls.at(-1).body).version, 7)
  await api.updateSubscriptionCompanyPlan('sub', { companyId: 'company', assignmentVersion: 0 }, null)
  assert.deepEqual(JSON.parse(calls.at(-1).body), { planCode: null, version: 0 })
  assert.equal(calls.at(-1).url, '/api/admin/subscriptions/sub/companies/company/plan')
  respond = () => Response.json({ ok: false, message: 'Versión obsoleta' }, { status: 409 })
  await assert.rejects(() => api.updateSubscription('sub', { ...model.commercialPayload(draft), version: 1 }), error => error.status === 409 && /obsoleta/.test(error.message))
  respond = () => { throw Error('Backend unavailable') }
  await assert.rejects(() => api.getCompanyConsumption('company'), /unavailable/)
  for (const file of ['lib/subscriptions/model.ts', 'components/subscriptions/consumption.tsx', 'components/subscriptions/subscription-manager.tsx', 'hooks/useSubscriptionConsumption.ts']) assert.ok(!/localStorage|createDemoState|companyPreview|subscription-demo/.test(fs.readFileSync(file, 'utf8')), file)
  assert.equal(fs.existsSync('hooks/useSubscriptionDemo.ts'), false)
  console.log('Subscription API checks passed: exact bytes, commercial payloads/versions, pagination, tenant isolation, missing configuration, null capacity, invalid data, API failures and no mock fallback')
}
main().catch(error => { console.error(error); process.exitCode = 1 })
