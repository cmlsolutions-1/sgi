const assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript')
const mod = { exports: {} }
new Function('module', 'exports', ts.transpileModule(fs.readFileSync('lib/labor-investigation-rules.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(mod, mod.exports)
const { laborDateToday, laborDateError, investigationTeamError } = mod.exports
assert.equal(laborDateToday(new Date('2026-12-18T02:00:00Z')), '2026-12-17')
assert.equal(laborDateError('2026-12-17', '2026-12-17'), null)
assert.equal(laborDateError('2025-01-01', '2026-12-17'), null)
assert.match(laborDateError('2026-12-18', '2026-12-17'), /no puede ser posterior/)
assert.match(investigationTeamError('responsible', [{ type: 'EMPLOYEE', employeeId: 'responsible' }]), /responsable no puede pertenecer/)
assert.equal(investigationTeamError('responsible', [{ type: 'EMPLOYEE', employeeId: 'other' }, { type: 'EXTERNAL' }]), null)
assert.equal(investigationTeamError('', [{ type: 'EMPLOYEE', employeeId: '' }]), null)
console.log('Labor rules passed: Bogota date boundary, today/past/future, responsible cannot review own investigation')
