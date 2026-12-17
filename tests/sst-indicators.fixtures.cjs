const fs = require('node:fs'), path = require('node:path'), ts = require('typescript')
const root = path.resolve(__dirname, '..')
function load(file, apiFetch) {
  const module = { exports: {} }, full = path.resolve(root, file)
  new Function('require', 'module', 'exports', ts.transpileModule(fs.readFileSync(full, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(name => name === '@/lib/apiClient' ? { apiFetch } : name.startsWith('.') ? load(path.relative(root, path.resolve(path.dirname(full), name + '.ts')), apiFetch) : require(name), module, module.exports)
  return module.exports
}
const local = load('lib/sst-indicators/catalog.ts').definitions
const definitions = local.map(d => ({ code: d.code, name: d.name, category: d.category, formula: d.formula, factor: d.factor, unit: d.unit, direction: d.direction, temporalRule: { MONTHLY: 'MONTH', ANNUAL: 'YEAR', CUTOFF: 'CUTOFF', PERIOD: 'PERIOD' }[d.frequency], target: null, numerator: d.numerator, denominator: d.denominator, formulaVersion: `sst-${d.code.toLowerCase()}-v1`, availability: 'DERIVED', missing: [], sources: [] }))
function indicator(code, period, patch = {}) {
  const d = definitions.find(d => d.code === code)
  return { code, name: d.name, category: d.category, company: { id: 'company', name: 'Empresa de prueba' }, requestedPeriod: period, effectivePeriod: null, value: null, numerator: null, denominator: null, factor: d.factor, unit: d.unit, target: null, direction: d.direction, formulaVersion: d.formulaVersion, origin: 'NONE', status: 'PENDING_CONFIGURATION', missing: ['Falta la fuente histórica de esta ficha.'], calculatedAt: '2026-12-16T15:00:00Z', sourceCutoff: '2026-12-16T15:00:00Z', sourceCompleteness: 'UNKNOWN', supplements: [], history: [], ...patch }
}
module.exports = { load, definitions, indicator }
