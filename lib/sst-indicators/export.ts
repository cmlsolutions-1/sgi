import { definitions } from "./catalog"
import { displayValue, officialItems, type Indicator } from "./model"
export async function exportIndicatorConsultation(items: Indicator[], companyName: string) {
  const included = officialItems(items)
  if (!included.some(item => item.value !== null && item.status === "CALCULATED")) throw new Error("No hay resultados reales calculados para esta descarga.")
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")])
  const doc = new jsPDF(), margin = 14
  doc.setFontSize(17); doc.setTextColor(19, 50, 94); doc.text("SafeCloud | Indicadores SST", margin, 20)
  doc.setFontSize(10); doc.setTextColor(50)
  doc.text(doc.splitTextToSize(companyName, 180), margin, 29)
  doc.text("Consulta de fuentes disponibles; no sustituye un informe normativo validado.", margin, 42)
  doc.text(`Datos de demostracion excluidos: ${items.length - included.length}`, margin, 49)
  autoTable(doc, { startY: 55, head: [["Indicador", "Periodo", "Resultado", "Estado / origen"]], body: included.map(item => { const def = definitions.find(d => d.code === item.code)!; return [`${def.code}. ${def.name}`, `${item.period.start} a ${item.period.end}`, displayValue(item, def), `${item.status} / ${item.origin}${item.missing.length ? `\n${item.missing.join(" ")}` : ""}`] }), styles: { font: "helvetica", fontSize: 8, cellPadding: 3, overflow: "linebreak" }, headStyles: { fillColor: [19, 50, 94] }, margin: { top: 15, bottom: 18, left: margin, right: margin } })
  if (included.length === 1) {
    const item = included[0], def = definitions.find(d => d.code === item.code)!
    doc.addPage()
    autoTable(doc, { startY: 20, head: [["Ficha del indicador", def.name]], body: [["Definicion", def.description], ["Metodo", def.formula], [def.numerator, String(item.numerator ?? "No disponible")], [def.denominator ?? "Denominador", String(item.denominator ?? "No aplica / no disponible")], ["Factor", String(def.factor)], ["Meta", def.target === null ? "Sin configurar" : `${def.target} ${def.unit}`], ["Direccion", def.direction], ["Calculado", item.updatedAt], ["Version del adaptador", "sst-frontend-v1 (consulta, no snapshot oficial)"]], styles: { fontSize: 9, cellPadding: 3, overflow: "linebreak" }, headStyles: { fillColor: [19, 50, 94] }, margin: { top: 15, bottom: 18, left: margin, right: margin } })
  }
  const pageCount = doc.internal.pages.length - 1
  for (let i = 1; i <= pageCount; i++) { doc.setPage(i); doc.setFontSize(8); doc.setTextColor(100); doc.text(`Consulta generada ${new Date().toISOString()} | Pagina ${i} de ${pageCount}`, margin, 288) }
  doc.save(`indicadores-sst-consulta-${items[0]?.period.start ?? "actual"}.pdf`)
}
