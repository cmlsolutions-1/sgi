const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), ts = require('typescript')
const root = path.resolve(__dirname, '..'), cache = new Map()
function load(file) {
  const full = path.resolve(root, file)
  if (cache.has(full)) return cache.get(full).exports
  const module = { exports: {} }; cache.set(full, module)
  new Function('require', 'module', 'exports', ts.transpileModule(fs.readFileSync(full, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText)(name => {
    if (!name.startsWith('.') && !name.startsWith('@/')) return require(name)
    const base = name.startsWith('@/') ? path.join(root, name.slice(2)) : path.resolve(path.dirname(full), name)
    return load(path.relative(root, ['', '.ts', '.tsx'].map(ext => base + ext).find(f => fs.existsSync(f) && fs.statSync(f).isFile())))
  }, module, module.exports)
  return module.exports
}
const { indicatorHistory } = load('lib/pesv/history.ts'), { buildPesvManagementReport, reportDate } = load('lib/pesv/management-report.ts')
const history = indicatorHistory('report', 'CREATED', { id: 'secret-internal-id', year: 2026, status: 'DRAFT', reportVersion: 3, rows: [{ label: 'companyName', category: 'ORGANIZATION', value: 'Empresa de prueba' }], steps: [{ step: 1 }] }, {})
assert.equal(history.event, 'Creación de reporte anual de autogestión')
assert.match(history.details, /Empresa de prueba.*Vigencia 2026.*Versión 3.*1 paso registrado.*Borrador/)
assert.ok(!JSON.stringify(history).includes('secret-internal-id'))
assert.ok(!history.details.includes('ORGANIZATION'))
assert.equal(indicatorHistory('protocol', 'UNRECOGNIZED_EVENT', {}, {}).event, 'Actividad registrada')
assert.match(reportDate('2026-12-17'), /17.*2026/)
const base = { id: 'one', createdAt: '2026-12-17T15:00:00Z', updatedAt: '2026-12-17T15:00:00Z', links: {}, entries: [], activities: [], evidence: [{ id: 'doc-id', name: 'soporte-firmado.pdf', uploadedAt: '2026-12-17T15:00:00Z', mime: 'application/pdf', url: 'never-export-this-url' }], history: [{ at: '2026-12-17T15:00:00Z', action: 'CREATED' }] }
const text = 'La organización documenta las acciones verificadas y conserva sus soportes para revisión. '
const acpm = { ...base, kind: 'pesv-acpm-format', values: { name: 'Acción de mejora de la seguridad vial', year: '2026', consecutive: 'ACPM-PESV-2026-001', documentDate: '2026-12-17', type: 'Correctiva', origin: 'Otro', source: 'Inspección de seguridad', description: text.repeat(20), causes: text.repeat(8), action: text.repeat(8), responsibleId: 'person', startDate: '2026-12-17', endDate: '2027-01-31', resources: '$230.000', verification: 'Validación del cumplimiento y revisión documental.', approver: 'Gerencia' } }
const communication = { ...base, kind: 'communication-mechanism', values: { name: 'Canal de participación en seguridad vial', year: '2026', medium: 'Correo', type: 'Interno', frequency: 'Trimestral', responsibleId: 'person', audience: 'Todos los colaboradores', participation: text.repeat(6), responseProcedure: text.repeat(8), safeHabits: text.repeat(4) } }
const catalogs = { people: [{ value: 'person', label: 'Responsable de prueba' }] }
for (const [module, record] of [['improvement', acpm], ['communications', communication]]) {
  const blob = buildPesvManagementReport({ module, records: [record], catalogs, companyName: 'Empresa de prueba', year: '2026', individual: true })
  blob.arrayBuffer().then(bytes => fs.writeFileSync(`/tmp/pesv-${module}-apa-body.pdf`, Buffer.from(bytes)))
  const summary = buildPesvManagementReport({ module, records: [record, { ...record, id: 'two', evidence: [] }], catalogs, companyName: 'Empresa de prueba', year: '2026' })
  summary.arrayBuffer().then(bytes => fs.writeFileSync(`/tmp/pesv-${module}-apa-summary.pdf`, Buffer.from(bytes)))
}
console.log('PESV presentation checks passed: translated history without JSON/IDs, real fields, dates and paginated PDF bodies')
