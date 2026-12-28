"use client"

import type jsPDF from "jspdf"
import { PDFDocument, StandardFonts, rgb, type PDFEmbeddedPage, type PDFImage, type PDFFont, type PDFPage } from "pdf-lib"
import { toast } from "sonner"
import { getCompanyById } from "@/services/companyService"
import { useAuthStore } from "@/store/auth.store"
import { documentBodyGeometry, PDF_BODY_LAYOUT_ID, PDF_DOCUMENT_STANDARD } from "./document-standard"

export type CorporatePdfMetadata = {
  documentName: string
  code?: string
  version?: string
  date?: string
  companyName?: string
  nit?: string
}

type CompanyIdentity = { name: string; nit: string }
type PageBox = { x: number; y: number; width: number; height: number }

const DEFAULT_IDENTITY: CompanyIdentity = {
  name: "Empresa no identificada",
  nit: "NIT no disponible",
}

const LETTER_PORTRAIT: [number, number] = [612, 792]
const LETTER_LANDSCAPE: [number, number] = [792, 612]
const DOCUMENT_MARGIN = PDF_DOCUMENT_STANDARD.marginPt
const SOURCE_CROP = PDF_DOCUMENT_STANDARD.sourceInsetPt

let logoBytesPromise: Promise<ArrayBuffer> | null = null
let companyIdentityCache: { sessionKey: string; expiresAt: number; promise: Promise<CompanyIdentity> } | null = null

function pdfSessionKey() {
  const { accessToken, company } = useAuthStore.getState()
  return JSON.stringify([company?.id ?? null, accessToken])
}

function assertPdfSession(sessionKey: string) {
  if (pdfSessionKey() !== sessionKey) throw new Error("La sesión o empresa cambió. Genera nuevamente el documento.")
}

async function resolveCompanyIdentity(metadata: CorporatePdfMetadata): Promise<CompanyIdentity> {
  // Draft designations retain the pending-identity warning shown in their body.
  if (metadata.version === "BORRADOR" && metadata.companyName?.trim() && metadata.nit?.trim()) {
    return { name: metadata.companyName.trim(), nit: metadata.nit.trim() }
  }

  const { company: sessionCompany, setCompany } = useAuthStore.getState()
  const sessionKey = pdfSessionKey()
  if (!sessionCompany?.id) throw new Error("Selecciona una empresa antes de generar el documento.")
  if (companyIdentityCache?.sessionKey === sessionKey && companyIdentityCache.expiresAt > Date.now()) return companyIdentityCache.promise

  const promise = (async () => {
    let resolved = { name: sessionCompany.name?.trim() || "", nit: sessionCompany.nit?.trim() || "" }
    try {
      const company = await getCompanyById(sessionCompany.id)
      assertPdfSession(sessionKey)
      if (company.id !== sessionCompany.id) throw new Error("La empresa recibida no corresponde a la sesión.")
      resolved = { name: company.name?.trim() || resolved.name, nit: company.nit?.trim() || "" }
      setCompany({ id: company.id, name: resolved.name, nit: company.nit })
    } catch (error) {
      assertPdfSession(sessionKey)
      console.warn("No se pudo consultar la identidad de la empresa para el PDF:", error)
    }
    return { name: resolved.name || DEFAULT_IDENTITY.name, nit: resolved.nit || DEFAULT_IDENTITY.nit }
  })()

  companyIdentityCache = { sessionKey, expiresAt: Date.now() + 60_000, promise }
  const clearCache = () => { if (companyIdentityCache?.promise === promise) companyIdentityCache = null }
  void promise.then(identity => {
    if (identity.name === DEFAULT_IDENTITY.name || identity.nit === DEFAULT_IDENTITY.nit) clearCache()
  }, clearCache)
  return promise
}

async function loadLogoBytes() {
  if (!logoBytesPromise) {
    logoBytesPromise = fetch("/logoCompletoSinfondo.png").then(async response => {
      if (!response.ok) throw new Error("No se pudo cargar el logo de SafeCloud")
      return response.arrayBuffer()
    })
  }
  return logoBytesPromise
}

function formatDate(date?: string) {
  const parsed = date ? new Date(date) : new Date()
  const safeDate = Number.isNaN(parsed.getTime()) ? new Date() : parsed
  return new Intl.DateTimeFormat("es-CO", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Bogota" }).format(safeDate)
}

function textWidth(text: string, font: PDFFont, size: number) {
  // Standard PDF text uses character advances without pair-kerning adjustments.
  return Array.from(text).reduce((width, character) => width + font.widthOfTextAtSize(character, size), 0)
}

function fitText(text: string, font: PDFFont, maxWidth: number, preferredSize: number, minimumSize = 6.5) {
  let size = preferredSize
  while (size > minimumSize && textWidth(text, font, size) > maxWidth) size -= 0.25
  return size
}

type CellText = { lines: string[]; size: number; lineHeight: number }

function wrapText(value: string, font: PDFFont, size: number, maxWidth: number) {
  const lines: string[] = []
  let current = ""
  for (const word of value.trim().split(/\s+/).filter(Boolean)) {
    if (textWidth(current ? `${current} ${word}` : word, font, size) <= maxWidth) {
      current = current ? `${current} ${word}` : word
      continue
    }
    if (current) { lines.push(current); current = "" }
    for (const character of word) {
      if (current && textWidth(current + character, font, size) > maxWidth) { lines.push(current); current = "" }
      current += character
    }
  }
  if (current) lines.push(current)
  return lines.length ? lines : ["-"]
}

function fitCellText(value: string, font: PDFFont, preferredSize: number, width: number, preferredLines: number): CellText {
  let size = preferredSize
  let lines = wrapText(value || "-", font, size, width)
  while (size > 6.5 && lines.length > preferredLines) {
    size = Math.max(6.5, size - 0.25)
    lines = wrapText(value || "-", font, size, width)
  }
  return { lines, size, lineHeight: size * 1.18 }
}

function drawCellText(page: PDFPage, cell: CellText, font: PDFFont, box: PageBox, color: ReturnType<typeof rgb>) {
  if (cell.lines.length * cell.lineHeight > box.height) throw new Error("El texto del encabezado no cabe. Revisa el nombre, título o código del documento.")
  const baseline = box.y + (box.height + (cell.lines.length - 1) * cell.lineHeight) / 2 - cell.size * 0.35
  cell.lines.forEach((line, index) => {
    const lineWidth = textWidth(line, font, cell.size)
    page.drawText(line, { x: box.x + (box.width - lineWidth) / 2, y: baseline - index * cell.lineHeight, size: cell.size, font, color })
  })
}

function drawCenteredText(page: PDFPage, value: string, font: PDFFont, size: number, box: PageBox, color = rgb(0.08, 0.2, 0.36), preferredLines = 1) {
  const cell = fitCellText(value, font, size, box.width - 10, preferredLines)
  drawCellText(page, cell, font, box, color)
}

function documentLayout(width: number, height: number, isPortrait: boolean, headerHeight: number) {
  const headerTop = isPortrait ? height - 50 : height - 62
  const headerBottom = headerTop - headerHeight
  const contentTop = Math.min(headerBottom - 14, height - PDF_DOCUMENT_STANDARD.headerReservePt)
  return {
    headerTop,
    headerBottom,
    footerLineY: 35,
    body: {
      x: DOCUMENT_MARGIN,
      y: DOCUMENT_MARGIN,
      width: width - DOCUMENT_MARGIN * 2,
      height: contentTop - DOCUMENT_MARGIN,
    } satisfies PageBox,
  }
}

function drawHeaderAndFooter({
  page,
  logo,
  regular,
  bold,
  identity,
  metadata,
  pageNumber,
  pageCount,
  isPortrait,
}: {
  page: PDFPage
  logo: PDFImage | null
  regular: PDFFont
  bold: PDFFont
  identity: CompanyIdentity
  metadata: CorporatePdfMetadata
  pageNumber: number
  pageCount: number
  isPortrait: boolean
}) {
  const { width, height } = page.getSize()
  const navy = rgb(0.07, 0.24, 0.42)
  const cyan = rgb(0.03, 0.67, 0.75)
  const blue = rgb(0.23, 0.48, 0.76)
  const gray = rgb(0.38, 0.43, 0.5)
  const border = rgb(0.08, 0.08, 0.08)
  const tableX = DOCUMENT_MARGIN
  const tableWidth = width - tableX * 2
  const companyWidth = tableWidth * 0.33
  const documentWidth = tableWidth * 0.34
  const controlX = tableX + companyWidth + documentWidth
  const controlWidth = tableWidth - companyWidth - documentWidth
  const labelWidth = controlWidth * 0.5
  const companyName = fitCellText(identity.name, bold, 8.5, companyWidth - 10, 3)
  const companyNit = fitCellText(identity.nit === DEFAULT_IDENTITY.nit ? identity.nit : `NIT: ${identity.nit}`, regular, 7.5, companyWidth - 10, 2)
  const documentTitle = fitCellText(metadata.documentName, bold, 8.5, documentWidth - 10, 4)
  const controlRows = [
    ["Código:", metadata.code?.trim() || "-"],
    [metadata.date ? "Fecha:" : "Generado:", formatDate(metadata.date)],
    ["Versión:", metadata.version?.trim() || "-"],
    ["Página:", `${pageNumber} de ${pageCount}`],
  ].map(([label, value]) => ({ label: fitCellText(label, bold, 7.1, labelWidth - 10, 1), value: fitCellText(value, regular, 7.1, controlWidth - labelWidth - 10, 2) }))
  const rowHeights = controlRows.map(row => Math.max(row.label.lines.length * row.label.lineHeight, row.value.lines.length * row.value.lineHeight) + 6)
  const controlsHeight = rowHeights.reduce((sum, value) => sum + value, 0)
  const nitHeight = companyNit.lines.length * companyNit.lineHeight
  const headerHeight = Math.max(controlsHeight, companyName.lines.length * companyName.lineHeight + nitHeight + 14, documentTitle.lines.length * documentTitle.lineHeight + 12)
  const layout = documentLayout(width, height, isPortrait, headerHeight)
  if (layout.body.height < 144) throw new Error("El encabezado es demasiado extenso. Revisa los datos del documento antes de descargarlo.")

  page.drawRectangle({ x: 0, y: height - 132, width, height: 132, color: rgb(1, 1, 1) })
  page.drawRectangle({ x: 0, y: 0, width, height: 48, color: rgb(1, 1, 1) })
  if (logo) {
    const logoHeight = isPortrait ? 34 : 28
    page.drawImage(logo, { x: tableX, y: height - 48, width: logoHeight * (logo.width / logo.height), height: logoHeight })
  } else {
    page.drawText("SafeCloud", { x: tableX, y: height - 38, size: 16, font: bold, color: navy })
  }
  const systemTitle = "SISTEMA DE GESTIÓN INTEGRAL"
  const systemSize = fitText(systemTitle, bold, width * 0.36, 11)
  page.drawText(systemTitle, { x: width - tableX - textWidth(systemTitle, bold, systemSize), y: height - 34, size: systemSize, font: bold, color: navy })
  page.drawLine({ start: { x: tableX, y: height - 55 }, end: { x: width - tableX, y: height - 55 }, thickness: 1.4, color: blue })

  const tableTop = layout.headerTop
  const tableBottom = layout.headerBottom

  page.drawRectangle({ x: tableX, y: tableBottom, width: tableWidth, height: tableTop - tableBottom, color: rgb(1, 1, 1), borderColor: border, borderWidth: 0.8 })
  page.drawLine({ start: { x: tableX + companyWidth, y: tableBottom }, end: { x: tableX + companyWidth, y: tableTop }, thickness: 0.8, color: border })
  page.drawLine({ start: { x: controlX, y: tableBottom }, end: { x: controlX, y: tableTop }, thickness: 0.8, color: border })
  page.drawLine({ start: { x: controlX + labelWidth, y: tableBottom }, end: { x: controlX + labelWidth, y: tableTop }, thickness: 0.8, color: border })
  drawCellText(page, companyName, bold, { x: tableX, y: tableBottom + nitHeight + 8, width: companyWidth, height: headerHeight - nitHeight - 10 }, navy)
  drawCellText(page, companyNit, regular, { x: tableX, y: tableBottom + 2, width: companyWidth, height: nitHeight + 4 }, gray)
  drawCellText(page, documentTitle, bold, { x: tableX + companyWidth, y: tableBottom + 4, width: documentWidth, height: headerHeight - 8 }, navy)
  let rowTop = tableTop
  controlRows.forEach((row, index) => {
    const rowHeight = rowHeights[index] + (headerHeight - controlsHeight) / controlRows.length
    const rowY = rowTop - rowHeight
    if (index) page.drawLine({ start: { x: controlX, y: rowTop }, end: { x: tableX + tableWidth, y: rowTop }, thickness: 0.8, color: border })
    drawCellText(page, row.label, bold, { x: controlX, y: rowY, width: labelWidth, height: rowHeight }, navy)
    drawCellText(page, row.value, regular, { x: controlX + labelWidth, y: rowY, width: controlWidth - labelWidth, height: rowHeight }, navy)
    rowTop = rowY
  })

  page.drawLine({ start: { x: tableX, y: layout.footerLineY }, end: { x: width - tableX, y: layout.footerLineY }, thickness: 1.2, color: cyan })
  drawCenteredText(page, "Plataforma SafeCloud  |  Desarrollado por CML Solutions", regular, 7.2, { x: tableX, y: 17, width: tableWidth, height: 15 }, gray)
  drawCenteredText(page, "cmlsolutions.co · WhatsApp +57 321 890 0642", regular, 7.2, { x: tableX, y: 5, width: tableWidth, height: 14 }, cyan)
  return layout
}

function sourceCropBox(width: number, height: number) {
  const cropX = Math.min(SOURCE_CROP, width * 0.06)
  const cropY = Math.min(SOURCE_CROP, height / 4)
  return { left: cropX, bottom: cropY, right: width - cropX, top: height - cropY }
}

function placeContent(page: PDFPage, embedded: PDFEmbeddedPage, body: PageBox) {
  const scale = Math.min(body.width / embedded.width, body.height / embedded.height)
  const width = embedded.width * scale
  const height = embedded.height * scale
  page.drawPage(embedded, {
    x: body.x + (body.width - width) / 2,
    y: body.y + (body.height - height) / 2,
    width,
    height,
  })
}

export async function applySafeCloudCorporateTemplate(source: Blob | ArrayBuffer, metadata: CorporatePdfMetadata) {
  const sessionKey = pdfSessionKey()
  const sourceBytes = source instanceof Blob ? await source.arrayBuffer() : source
  const [sourcePdf, identity] = await Promise.all([PDFDocument.load(sourceBytes), resolveCompanyIdentity(metadata)])
  const outputPdf = await PDFDocument.create()
  const [regular, bold] = await Promise.all([
    outputPdf.embedFont(StandardFonts.Helvetica),
    outputPdf.embedFont(StandardFonts.HelveticaBold),
  ])

  let logo: PDFImage | null = null
  try {
    logo = await outputPdf.embedPng(await loadLogoBytes())
  } catch (error) {
    console.warn("No se pudo incorporar el logo al PDF:", error)
  }

  const sourcePages = sourcePdf.getPages()
  for (let index = 0; index < sourcePages.length; index += 1) {
    const sourcePage = sourcePages[index]
    const sourceSize = sourcePage.getSize()
    const isPortrait = sourceSize.height >= sourceSize.width
    const [width, height] = isPortrait ? LETTER_PORTRAIT : LETTER_LANDSCAPE
    const page = outputPdf.addPage([width, height])
    const geometry = documentBodyGeometry(!isPortrait)
    const bodyOnly = sourcePdf.getKeywords()?.split(/[,;\s]+/).includes(PDF_BODY_LAYOUT_ID)
      && Math.abs(sourceSize.width - geometry.sourceWidth) < 0.1 && Math.abs(sourceSize.height - geometry.sourceHeight) < 0.1
    const layout = drawHeaderAndFooter({ page, logo, regular, bold, identity, metadata, pageNumber: index + 1, pageCount: sourcePages.length, isPortrait })
    const embedded = await outputPdf.embedPage(sourcePage, bodyOnly ? sourceCropBox(sourceSize.width, sourceSize.height) : undefined)
    placeContent(page, embedded, layout.body)
  }

  outputPdf.setTitle(metadata.documentName)
  outputPdf.setAuthor("SafeCloud - Sistema de Gestión Integral")
  outputPdf.setSubject(`Documento generado por SafeCloud: ${metadata.documentName}`)
  outputPdf.setCreator("SafeCloud")
  outputPdf.setProducer("SafeCloud")
  outputPdf.setCreationDate(new Date())
  outputPdf.setModificationDate(new Date())
  const bytes = await outputPdf.save()
  assertPdfSession(sessionKey)
  const arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
  return new Blob([arrayBuffer], { type: "application/pdf" })
}

export function triggerPdfDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const anchor = window.document.createElement("a")
  anchor.href = url
  anchor.download = filename
  window.document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

export async function downloadCorporatePdfBlob(blob: Blob, metadata: CorporatePdfMetadata, filename: string) {
  const sessionKey = pdfSessionKey()
  try {
    const prepared = await applySafeCloudCorporateTemplate(blob, metadata)
    assertPdfSession(sessionKey)
    triggerPdfDownload(prepared, filename)
    return true
  } catch (error) {
    console.error("No se pudo aplicar la plantilla corporativa al PDF:", error)
    toast.error(error instanceof Error ? error.message : "No se pudo preparar el documento PDF. Intenta nuevamente.")
    return false
  }
}

export async function saveCorporatePdf(doc: jsPDF, metadata: CorporatePdfMetadata, filename: string) {
  return downloadCorporatePdfBlob(doc.output("blob"), metadata, filename)
}
