const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), ts = require('typescript')
const { PDFDocument } = require('pdf-lib')
const root = path.resolve(__dirname, '..'), captured = []
function load(file) {
  const mod = { exports: {} }, absolute = path.join(root, file)
  const code = ts.transpileModule(fs.readFileSync(absolute, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText
  new Function('require', 'module', 'exports', code)(name => name.startsWith('.') ? load(path.relative(root, path.resolve(path.dirname(absolute), name + '.ts'))) : require(name), mod, mod.exports)
  return mod.exports
}
const { managementDocument } = load('lib/pdf/management-document.ts')
const common = {
  managementDocument,
  saveCorporatePdf: async (doc, metadata, filename) => { captured.push({ doc, metadata, filename }); return true },
  toast: { error: message => { throw Error(message) }, success() {} },
}
function generator(file, name, context = {}) {
  const source = ts.createSourceFile(file, fs.readFileSync(path.join(root, file), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  let fn
  function visit(node) {
    if (ts.isFunctionDeclaration(node) && node.name?.text === name) fn = node
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === name && node.initializer && (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer))) fn = node.initializer
    ts.forEachChild(node, visit)
  }
  visit(source); assert.ok(fn, `${file}: ${name}`)
  const functionText = fn.getText(source).replace(/^export\s+(?:default\s+)?/, '')
  const code = ts.transpileModule(`const entry = (${functionText}); return entry;`, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText
  const bindings = { ...common, ...context }
  return new Function(...Object.keys(bindings), code)(...Object.values(bindings))
}
async function run() {
  const employee = { id: 'employee', name: 'Ana', lastName: 'Prueba' }
  generator('components/employee/AbsenteeismTab.tsx', 'downloadRecordPDF', { employee, daysBetween: () => 3 })({ id: 'absence', type: 'Incapacidad', subType: 'Común', startDate: '2026-01-01', endDate: '2026-01-03', notes: 'OBSERVACION_AUSENCIA' })
  generator('components/employee/MedicalEvaluationTab.tsx', 'downloadEvaluation', { employee, getTypeLabel: () => 'Periódica' })({ id: 'evaluation', type: 'PERIODIC', date: '2026-01-01', result: 'apt', medicalProfessional: 'Médico de prueba', entity: 'IPS de prueba', observations: 'OBSERVACION_MEDICA' })
  const topicName = 'TEMA_DE_CAPACITACION', topicDescription = 'DESCRIPCION_COMPLETA_DEL_TEMA ' + 'Contenido del tema. '.repeat(20)
  generator('app/dashboard/trainingPlan/[id]/page.tsx', 'handleDownloadActa', {
    training: { topic: { name: topicName, description: topicDescription }, date: '2026-01-01', durationHours: 4, type: 'CAPACITACION', status: 'ACTIVE' },
    topics: [], employees: [], attendances: Array.from({ length: 36 }, (_, i) => ({ employee: { name: 'FUNCIONARIO_' + i, lastName: 'Prueba', email: 'funcionario' + i + '@example.com' }, status: 'PRESENT' })),
    formatDate: value => value, getTrainingTypeLabel: () => 'Capacitación', getTrainingStatusLabel: () => 'Activa', getEmployeeFullName: () => 'Responsable', getAttendanceStatusLabel: () => 'Presente',
  })()
  await generator('app/dashboard/work-plan/page.tsx', 'generatePdf', { yearFilter: '2026', currentYear: 2026, formatCurrency: value => '$' + value })(Array.from({ length: 12 }, (_, i) => ({ activity: 'ACTIVIDAD_' + i, objective: 'OBJETIVO_' + i, responsibleName: 'Responsable', budget: 230000, evidence: 'Evidencia relacionada' })))
  const acpm = { id: 'acpm', consecutive: 'ACPM-2026-123', name: 'ACPM_COMPLETO', year: 2026, detectionDate: '2026-01-01', dueDate: '2026-02-01', description: 'DESCRIPCION_ACPM', nonConformityDescription: 'NO_CONFORMIDAD', currentCompletionPercentage: 75, responsibleEmployee: employee }
  await generator('app/dashboard/acpm/page.tsx', 'generateDocument', {
    followUpsByAcpm: { acpm: [{ followUpDate: '2026-01-10', completionPercentage: 75, observations: 'SEGUIMIENTO_ACPM', evidence: 'EVIDENCIA_ACPM' }] },
    loadFollowUps: async () => [], closureEvidenceByAcpm: {}, formatDate: value => value, typeLabel: () => 'Correctiva', originLabel: () => 'Inspección', employeeName: () => 'Ana Prueba', getVisualStatus: () => 'En ejecución',
  })(acpm)
  generator('components/document/DocumentFormAssignment.tsx', 'generatePDF', {
    SGSST_TEMPLATE: { title: 'Acta de asignación', templateText: 'Empresa {company}\n\nCONTENIDO_DE_ASIGNACION' },
    formData: { company: 'Empresa', responsible_signature_name: 'Responsable', responsible_signature_date: '2026-01-01', legal_representative_name: 'Representante', legal_representative_date: '2026-01-01' },
  })()
  const signatureDataUrl = 'data:image/png;base64,' + fs.readFileSync(path.join(root, 'public/logoCompletoSinfondo.png')).toString('base64')
  const procedureDoc = await generator('components/document/DocumentFormPreventiveProcedure.tsx', 'generatePDF', {
    signatureDataUrl, formData: { documentName: 'Procedimiento preventivo', date: '2026-01-01', company: 'Empresa', department: 'Departamento', workArea: 'Área', objective: 'OBJETIVO_PROCEDIMIENTO', activities: 'PASOS_PROCEDIMIENTO', resources: 'RECURSOS_PROCEDIMIENTO', responsibleName: 'Responsable', responsibleRole: 'Cargo' },
  })()
  captured.push({ doc: procedureDoc, metadata: { documentName: 'Procedimiento' }, filename: 'procedimiento.pdf' })
  await generator('services/dataProcessingService.ts', 'downloadConsentCertificate', {
    downloadConsentEvidence: async () => ({ blob: new Blob(['signature'], { type: 'image/png' }), filename: 'firma-original.png' }), blobToDataUrl: async () => signatureDataUrl,
    formatCertificateDate: value => value, formatCertificateDateTime: value => value, dataAuthorizationStatusLabels: { ACCEPTED: 'Aceptada' }, certificateFilename: () => 'constancia.pdf',
    downloadCorporatePdfBlob: async (blob, metadata, filename) => { captured.push({ blob, metadata, filename }) },
  })({ employeeId: 'employee', employee: { ...employee, companyName: 'Empresa', birthDate: '1990-01-01', documentType: 'CC', documentNumberMasked: '***123', email: 'ana@example.com', phone: '3001234567' }, template: { title: 'Autorización', content: 'TEXTO_AUTORIZADO_COMPLETO' }, templateVersion: '2', acceptedAt: '2026-01-01T12:00:00Z', id: 'auth-id', verificationCode: 'VERIFICACION_REAL', status: 'ACCEPTED', evidenceHash: 'HASH_ORIGINAL' })
  for (const [i, output] of captured.entries()) {
    const bytes = output.blob ? Buffer.from(await output.blob.arrayBuffer()) : Buffer.from(output.doc.output('arraybuffer'))
    const pdf = await PDFDocument.load(bytes)
    assert.equal(pdf.getKeywords(), 'safecloud-body-v2', output.filename)
    assert.ok(pdf.getPages().every(p => (p.getWidth() === 512 && p.getHeight() === 622) || (p.getWidth() === 692 && p.getHeight() === 442)), output.filename)
    fs.writeFileSync(`/tmp/native-standard-${i}.pdf`, bytes)
  }
  assert.equal(captured.length, 8)
  console.log('Eight actual local generators passed: absence, medical evaluation, training, work plan, ACPM, assignment, preventive procedure and consent certificate; body dimensions/marker and full field fixtures')
}
run().catch(error => { console.error(error); process.exitCode = 1 })
