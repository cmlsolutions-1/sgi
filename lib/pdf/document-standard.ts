// Administrative reports use APA presentation criteria, not an academic-paper certification.
export const PDF_BODY_LAYOUT_ID = "safecloud-body-v2"
export const PDF_DOCUMENT_STANDARD = {
  marginPt: 72,
  headerReservePt: 142,
  sourceInsetPt: 22,
  bodyFont: "times",
  bodySizePt: 12,
  bodyLeadingPt: 24,
  firstLineIndentPt: 36,
  tableSizePt: 10.5,
  captionSizePt: 10,
} as const

export function documentBodyGeometry(landscape = false) {
  const pageWidth = landscape ? 792 : 612
  const pageHeight = landscape ? 612 : 792
  const width = pageWidth - PDF_DOCUMENT_STANDARD.marginPt * 2
  const height = pageHeight - PDF_DOCUMENT_STANDARD.headerReservePt - PDF_DOCUMENT_STANDARD.marginPt
  return { width, height, sourceWidth: width + 44, sourceHeight: height + 44 }
}
