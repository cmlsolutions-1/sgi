const assert = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path'), ts = require('typescript')
const { PDFDocument } = require('pdf-lib')
require('jspdf')
const root = path.resolve(__dirname, '..'), notices = [], requests = [], downloads = []
let state = { accessToken: 'session-a', company: { id: 'company-a', name: 'Nombre antiguo', nit: 'NIT-ANTIGUO' } }
const store = { getState: () => ({ ...state, setCompany: company => { state = { ...state, company } } }) }
let companyLookup = async id => { requests.push(id); return { id, name: 'Empresa Alfa SAS', nit: '901234567-8' } }
const mocks = {
  '@/store/auth.store': { useAuthStore: store },
  '@/services/companyService': { getCompanyById: id => companyLookup(id) },
  sonner: { toast: { error: message => notices.push(message) } },
}
function load(file, additions = '') {
  const mod = { exports: {} }
  const source = ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  new Function('require', 'module', 'exports', source + additions)(name => mocks[name] ?? require(name), mod, mod.exports)
  return mod.exports
}
const originalFetch = global.fetch
mocks['./document-standard'] = load('lib/pdf/document-standard.ts')
global.fetch = async url => {
  assert.equal(url, '/logoCompletoSinfondo.png', 'No unmocked network requests')
  return new Response(fs.readFileSync(path.join(root, 'public/logoCompletoSinfondo.png')))
}
const anchor = () => ({ click() {}, remove() {}, set href(value) {}, set download(value) {} })
global.window = { location: { origin: 'http://localhost:3001' }, document: { createElement: anchor, body: { appendChild() {} } } }
global.document = global.window.document
const originalObjectUrl = URL.createObjectURL, originalRevoke = URL.revokeObjectURL
URL.createObjectURL = blob => { downloads.push(blob); return 'blob:isolated-test' }
URL.revokeObjectURL = () => {}
async function run() {
  const pdf = await PDFDocument.create()
  pdf.addPage([612, 792]).drawText('Registro de prueba - pagina vertical', { x: 80, y: 600 })
  pdf.addPage([792, 612]).drawText('Registro de prueba - pagina horizontal', { x: 80, y: 400 })
  const sourceBytes = Buffer.from(await pdf.save()), source = new Blob([sourceBytes], { type: 'application/pdf' })
  const corporate = load('lib/pdf/safecloud-corporate-pdf.ts', '\nexports.resolveIdentityForTest = resolveCompanyIdentity;')
  const metadata = { documentName: 'Informe corporativo', companyName: 'Empresa incorrecta', nit: 'NIT-INCORRECTO' }
  const output = await corporate.applySafeCloudCorporateTemplate(source, metadata)
  assert.deepEqual(requests, ['company-a'], 'Active company-by-ID is authoritative even with old session/metadata')
  assert.equal(state.company.nit, '901234567-8')
  assert.equal((await PDFDocument.load(await output.arrayBuffer())).getPageCount(), 2)
  fs.writeFileSync('/tmp/corporate-identity-company-a.pdf', Buffer.from(await output.arrayBuffer()))
  await corporate.applySafeCloudCorporateTemplate(source, metadata)
  assert.equal(requests.length, 1, 'Complete identity is reused only within the current session')

  state = { accessToken: 'session-b', company: { id: 'company-b', name: 'Empresa Beta SAS' } }
  companyLookup = async id => { requests.push(id); return { id, name: 'Empresa Beta SAS', nit: '900987654-3' } }
  const beta = await corporate.applySafeCloudCorporateTemplate(source, metadata)
  assert.equal(requests.at(-1), 'company-b')
  fs.writeFileSync('/tmp/corporate-identity-company-b.pdf', Buffer.from(await beta.arrayBuffer()))

  state = { accessToken: 'session-c', company: { id: 'company-c', name: 'Empresa sin permiso' } }
  companyLookup = async () => { throw Error('403 isolated test') }
  const missing = await corporate.resolveIdentityForTest(metadata)
  assert.equal(missing.name, 'Empresa sin permiso')
  assert.equal(missing.nit, 'NIT no disponible')
  companyLookup = async id => ({ id, name: 'Empresa recuperada', nit: '901111111-1' })
  assert.equal((await corporate.resolveIdentityForTest(metadata)).nit, '901111111-1', 'Incomplete identity is retried')

  state = { accessToken: 'session-d', company: { id: 'company-d', name: 'Empresa Delta' } }
  companyLookup = async () => ({ id: 'foreign', name: 'EMPRESA AJENA', nit: 'NIT-AJENO' })
  const wrong = await corporate.resolveIdentityForTest(metadata)
  assert.equal(wrong.name, 'Empresa Delta')
  assert.equal(wrong.nit, 'NIT no disponible')
  assert.equal(state.company.id, 'company-d')

  state = { accessToken: 'session-e', company: { id: 'company-e', name: 'Empresa E' } }
  companyLookup = async id => { state = { accessToken: 'session-f', company: { id: 'company-f', name: 'Empresa F' } }; return { id, name: 'Empresa E', nit: '901222222-2' } }
  const count = downloads.length
  assert.equal(await corporate.downloadCorporatePdfBlob(source, metadata, 'no-descargar.pdf'), false)
  assert.equal(downloads.length, count, 'Never download under another company after a session switch')
  assert.equal(state.company.id, 'company-f')
  assert.match(notices.at(-1), /sesión o empresa cambió/)
  companyLookup = async id => ({ id, name: 'Empresa F', nit: '901333333-3' })
  assert.equal(await corporate.downloadCorporatePdfBlob(new Blob(['not a pdf']), metadata, 'invalid.pdf'), false)
  assert.equal(downloads.length, count, 'Invalid PDFs do not fall back to an unbranded download')

  mocks['@/lib/pdf/safecloud-corporate-pdf'] = corporate
  mocks['@/lib/apiClient'] = { apiFetch: async () => new Response(sourceBytes, { headers: { 'content-type': 'application/pdf' } }) }
  const pesv = load('services/pesvService.ts')
  await pesv.downloadPesv('/api/pesv/committee/test/export', 'comite.pdf', 'Comité de Seguridad Vial')
  const generated = downloads.at(-1)
  assert.notDeepEqual(Buffer.from(await generated.arrayBuffer()), sourceBytes)
  fs.writeFileSync('/tmp/corporate-identity-pesv-export.pdf', Buffer.from(await generated.arrayBuffer()))
  await pesv.downloadPesv('/api/pesv/committee/test/documents/signed', 'acta-firmada.pdf')
  assert.deepEqual(Buffer.from(await downloads.at(-1).arrayBuffer()), sourceBytes, 'Uploaded/signed documents remain byte-for-byte identical')
  await pesv.downloadPesv('/api/pesv/responsible/designation.pdf', 'designacion.pdf', 'Designación del responsable PESV')
  fs.writeFileSync('/tmp/corporate-identity-pesv-designation.pdf', Buffer.from(await downloads.at(-1).arrayBuffer()))
  const { managementDocument } = load('lib/pdf/management-document.ts')
  const report = managementDocument('Prueba del formato documental', 'Contenido local a escala 1:1')
  report.heading('Texto y paginación')
  report.paragraph('INICIO_PROSA ' + 'Párrafo de prueba de contenido completo y legible. '.repeat(60) + ' FIN_PROSA')
  report.table('Tabla extensa de seguimiento', ['Registro', 'Observaciones'], Array.from({ length: 65 }, (_, i) => [String(i + 1), `FILA_${i + 1} ` + 'Observación de seguimiento. '.repeat(8)]), [1, 4])
  const logo = 'data:image/png;base64,' + fs.readFileSync(path.join(root, 'public/logoCompletoSinfondo.png')).toString('base64')
  report.newPage(); report.image(logo, 'PNG', 'Evidencia de prueba conservada en sus proporciones')
  report.heading('Firma del titular'); report.signatureImage(logo, 'PNG', 'Nombre de prueba', 'Firma de prueba, sin aprobación real')
  report.signatures([{ label: 'Responsable', detail: 'Nombre del responsable' }, { label: 'Revisor', detail: 'Nombre del revisor' }])
  const standardized = await corporate.applySafeCloudCorporateTemplate(report.blob(), { documentName: 'Formato documental' })
  fs.writeFileSync('/tmp/corporate-standard-portrait.pdf', Buffer.from(await standardized.arrayBuffer()))
  const wide = managementDocument('Plan de trabajo de prueba', 'Tabla horizontal', { landscape: true })
  wide.table('Actividades', ['No.', 'Actividad', 'Objetivo', 'Responsable', 'Presupuesto', 'Estado'], Array.from({ length: 24 }, (_, i) => [String(i + 1), 'ACTIVIDAD_' + i, 'Objetivo completo', 'Responsable', '$230.000', 'Pendiente']), [1, 3, 3, 2, 2, 2])
  const landscape = await corporate.applySafeCloudCorporateTemplate(wide.blob(), { documentName: 'Plan de trabajo' })
  fs.writeFileSync('/tmp/corporate-standard-landscape.pdf', Buffer.from(await landscape.arrayBuffer()))
  state = { accessToken: 'long-header-session', company: { id: 'long-company', name: 'Identidad por consultar' } }
  const longName = 'NOMBRE_INICIO ' + 'Empresa Internacional de Servicios y Prevención '.repeat(5) + ' NOMBRE_FIN'
  const longTitle = 'TITULO_INICIO ' + 'Informe detallado de seguimiento y verificación de actividades '.repeat(6) + ' TITULO_FIN'
  const longCode = 'CODIGO_INICIO' + '0123456789'.repeat(18) + 'CODIGO_FIN'
  companyLookup = async id => ({ id, name: longName, nit: '901999999-9' })
  const expanded = await corporate.applySafeCloudCorporateTemplate(wide.blob(), { documentName: longTitle, code: longCode, version: 'REVISION-DETALLADA-'.repeat(4) })
  fs.writeFileSync('/tmp/corporate-long-header.pdf', Buffer.from(await expanded.arrayBuffer()))
  const edgePdf = await PDFDocument.create()
  edgePdf.setKeywords(['safecloud-body-v2'])
  const edgePage = edgePdf.addPage([612, 792])
  for (const [text, x, y] of [['BORDE_SUPERIOR_IZQUIERDO', 1, 782], ['BORDE_SUPERIOR_DERECHO', 480, 782], ['BORDE_INFERIOR_IZQUIERDO', 1, 2], ['BORDE_INFERIOR_DERECHO', 480, 2]]) edgePage.drawText(text, { x, y, size: 7 })
  const edges = await corporate.applySafeCloudCorporateTemplate(await edgePdf.save(), { documentName: 'Conservación de todos los bordes' })
  fs.writeFileSync('/tmp/corporate-edge-content.pdf', Buffer.from(await edges.arrayBuffer()))
  const stress = managementDocument('Pruebas de contenido extenso', 'Conservación de información')
  stress.table('Fila multipágina', ['Dato', 'Observación'], [['Registro', 'FILA_LARGA_INICIO ' + 'Observación detallada de seguimiento. '.repeat(180) + ' FILA_LARGA_FIN']], [1, 4])
  stress.signatures([{ label: 'Revisor', detail: 'NOMBRE_FIRMA_INICIO ' + 'Nombre y cargo extendido '.repeat(30) + ' NOMBRE_FIRMA_FIN' }])
  stress.bars('Resultados', [{ label: 'ETIQUETA_INICIO ' + 'Descripción extensa del indicador '.repeat(30) + ' ETIQUETA_FIN', value: 25 }])
  stress.image(logo, 'PNG', 'TITULO_IMAGEN_INICIO ' + 'Descripción de la evidencia '.repeat(25) + ' TITULO_IMAGEN_FIN')
  const stressOutput = await corporate.applySafeCloudCorporateTemplate(stress.blob(), { documentName: 'Prueba de contenido multipágina' })
  fs.writeFileSync('/tmp/corporate-overflow-stress.pdf', Buffer.from(await stressOutput.arrayBuffer()))
  console.log('Corporate PDF checks passed: authoritative company/NIT, two orientations, scoped cache, denied/mismatched responses, retry, session switch, invalid PDF, PESV exports/designation, intact originals; no real network')
}
run().catch(error => { console.error(error); process.exitCode = 1 }).finally(() => { global.fetch = originalFetch; URL.createObjectURL = originalObjectUrl; URL.revokeObjectURL = originalRevoke })
