import { apiFetch } from "@/lib/apiClient"
import { listEmployees } from "@/services/employeeService"
import { downloadCorporatePdfBlob } from "@/lib/pdf/safecloud-corporate-pdf"
import { managementDocument } from "@/lib/pdf/management-document"
import type { Employee } from "@/types/manager/employee"
import type {
  DataAuthorizationStatus,
  DataConsentSummary,
  EmployeeDataConsent,
  PublicConsentVerification,
  PublicDataConsent,
} from "@/types/manager/data-processing"

export const dataAuthorizationStatusLabels: Record<DataAuthorizationStatus, string> = {
  PENDING: "Pendiente",
  SENT: "Autorización enviada",
  ACCEPTED: "Autorización aceptada",
  REJECTED: "Autorización rechazada",
  REVOKED: "Autorización revocada",
  REQUIRES_REACCEPTANCE: "Requiere nueva aceptación",
  EXPIRED: "Enlace vencido",
}

export const dataAuthorizationStatusOptions: Array<{ value: DataAuthorizationStatus | "ALL"; label: string }> = [
  { value: "ALL", label: "Todos" },
  { value: "PENDING", label: "Pendientes" },
  { value: "SENT", label: "Enviados" },
  { value: "ACCEPTED", label: "Aceptados" },
  { value: "REJECTED", label: "Rechazados" },
  { value: "REVOKED", label: "Revocados" },
  { value: "EXPIRED", label: "Vencidos" },
  { value: "REQUIRES_REACCEPTANCE", label: "Requieren nueva aceptación" },
]

type ApiErrorResponse = {
  ok?: boolean
  message?: string
  errors?: Array<{ message?: string }>
  data?: unknown
}

type ApiResponse<T> = {
  ok: boolean
  message: string
  data: T
  errors: null | Array<{ message?: string }>
}

type GenerateConsentLinkResponse = {
  employeeId: string
  linkId: string
  url: string
  expiresAt: string
  consentVersion: string
  status: "PENDING"
}

type EmployeeDataConsentStatusResponse = {
  employeeId: string
  status: "PENDING" | "ACCEPTED"
  acceptedAt: string | null
  authorizationId: string | null
  consentVersion: string | null
  evidenceHash: string | null
  certificateAvailable: boolean
}

type PublicConsentContextResponse = {
  employeeId: string
  companyName: string
  employeeFullName: string
  maskedDocumentNumber: string
  consentVersion: string
  consentTitle: string
  consentText: string
  linkExpiresAt: string
}

type VerifiedConsentIdentityResponse = PublicConsentContextResponse & {
  verificationToken: string
  verificationExpiresAt: string
}

type AcceptDataConsentResponse = {
  authorizationId: string
  employeeId: string
  status: "ACCEPTED"
  acceptedAt: string
  consentVersion: string
  evidenceHash: string
  certificateAvailable: boolean
}

export type ConsentEvidenceType = "SIGNATURE" | "CERTIFICATE"

function getErrorMessage(json: ApiErrorResponse | ApiResponse<unknown> | null, fallbackMsg: string) {
  const detail = json?.errors?.find((error) => error.message)?.message
  const message = detail ?? json?.message ?? fallbackMsg

  if (message.includes("DATA_CONSENT_TEXT")) {
    return "No se pudo generar el enlace porque el backend no tiene configurado el texto de autorización de tratamiento de datos. Configura DATA_CONSENT_TEXT y vuelve a intentarlo."
  }

  return message
}

async function parseJsonOrThrow<T>(res: Response, fallbackMsg: string): Promise<T> {
  const json = (await res.json().catch(() => null)) as ApiResponse<T> | ApiErrorResponse | null

  if (!res.ok || json?.ok === false || !json || !("data" in json)) {
    throw new Error(getErrorMessage(json, fallbackMsg))
  }

  return json.data as T
}

async function parseFileOrThrow(res: Response, fallbackMsg: string): Promise<{ blob: Blob; filename: string }> {
  if (!res.ok) {
    const json = (await res.json().catch(() => null)) as ApiErrorResponse | null
    throw new Error(getErrorMessage(json, fallbackMsg))
  }

  const disposition = res.headers.get("content-disposition") ?? ""
  const filename = disposition.match(/filename="?([^"]+)"?/i)?.[1]

  return {
    blob: await res.blob(),
    filename: filename ? decodeURIComponent(filename) : "constancia-tratamiento-datos.pdf",
  }
}

function maskDocument(documentNumber?: string | null) {
  const clean = String(documentNumber ?? "").replace(/\D/g, "")
  if (!clean) return "No registrado"
  if (clean.length <= 4) return "****"
  return `${"*".repeat(Math.max(clean.length - 4, 4))}${clean.slice(-4)}`
}

function getEmployeeConsentStatus(employee: Employee): DataAuthorizationStatus {
  const status = employee.dataConsentStatus ?? employee.dataAuthorizationStatus
  return status === "ACCEPTED" ? "ACCEPTED" : "PENDING"
}

function getEmployeeConsentAcceptedAt(employee: Employee) {
  return employee.dataConsentAcceptedAt ?? employee.dataAuthorizationAcceptedAt ?? null
}

function toEmployeeDataConsent(
  employee: Employee,
  statusDetail?: EmployeeDataConsentStatusResponse | null,
  link?: GenerateConsentLinkResponse | null,
): EmployeeDataConsent {
  const status = (statusDetail?.status ?? getEmployeeConsentStatus(employee)) as DataAuthorizationStatus
  const acceptedAt = statusDetail?.acceptedAt ?? getEmployeeConsentAcceptedAt(employee)
  const version = statusDetail?.consentVersion ?? link?.consentVersion ?? "Pendiente"

  return {
    id: statusDetail?.authorizationId ?? employee.id,
    companyId: employee.companyId,
    employeeId: employee.id,
    employee: {
      id: employee.id,
      companyId: employee.companyId,
      companyName: "Empresa actual",
      name: employee.name,
      lastName: employee.lastName,
      documentType: String(employee.documentType ?? ""),
      documentNumber: String(employee.documentNumber ?? ""),
      documentNumberMasked: maskDocument(employee.documentNumber),
      birthDate: employee.birthDate,
      email: employee.email,
      phone: employee.phone,
      dataAuthorizationStatus: status,
      dataAuthorizationAcceptedAt: acceptedAt,
    },
    templateId: version,
    template: {
      id: version,
      companyId: employee.companyId,
      title: "Autorización para el Tratamiento de Datos Personales",
      version,
      content: "El texto exacto aceptado queda custodiado por backend y se consulta desde el enlace público.",
      effectiveDate: "",
      status: "ACTIVE",
      createdAt: "",
      updatedAt: "",
    },
    templateVersion: version,
    status,
    token: null,
    publicUrl: link?.url ?? null,
    sentAt: link ? new Date().toISOString() : null,
    expiresAt: link?.expiresAt ?? null,
    acceptedAt,
    rejectedAt: null,
    revokedAt: null,
    verificationMethod: acceptedAt ? "DOCUMENT_AND_BIRTH_DATE" : null,
    signatureFileId: null,
    documentNumberMasked: maskDocument(employee.documentNumber),
    birthDateVerified: Boolean(acceptedAt),
    ipAddress: null,
    userAgent: null,
    browser: null,
    operatingSystem: null,
    deviceType: null,
    consentTextHash: null,
    evidenceHash: statusDetail?.evidenceHash ?? null,
    verificationCode: statusDetail?.authorizationId ?? null,
    attempts: 0,
    blockedUntil: null,
    auditLogs: [],
    createdAt: "",
    updatedAt: "",
  }
}

function toPublicConsent(data: PublicConsentContextResponse | VerifiedConsentIdentityResponse): PublicDataConsent {
  return {
    id: data.employeeId,
    companyName: data.companyName,
    employeeName: data.employeeFullName,
    documentType: "",
    documentNumberMasked: data.maskedDocumentNumber,
    templateTitle: data.consentTitle,
    templateVersion: data.consentVersion,
    templateContent: data.consentText,
    status: "PENDING",
    expiresAt: data.linkExpiresAt,
    verificationToken: "verificationToken" in data ? data.verificationToken : undefined,
    verificationExpiresAt: "verificationExpiresAt" in data ? data.verificationExpiresAt : undefined,
  }
}

async function getEmployeeConsentStatusDetail(employeeId: string) {
  const res = await apiFetch(`/api/employee-data-consents/${employeeId}`, { method: "GET" })
  return parseJsonOrThrow<EmployeeDataConsentStatusResponse>(res, "No se pudo consultar el estado de autorización")
}

export async function listDataConsentAuthorizations() {
  const employees = await listEmployees()

  return Promise.all(
    employees.map(async (employee) => {
      try {
        const statusDetail = await getEmployeeConsentStatusDetail(employee.id)
        return toEmployeeDataConsent(employee, statusDetail)
      } catch {
        return toEmployeeDataConsent(employee)
      }
    }),
  )
}

export async function getDataConsentSummary(): Promise<DataConsentSummary> {
  const consents = await listDataConsentAuthorizations()

  return {
    totalEmployees: consents.length,
    accepted: consents.filter((consent) => consent.status === "ACCEPTED").length,
    pending: consents.filter((consent) => consent.status === "PENDING" || consent.status === "SENT").length,
    expired: consents.filter((consent) => consent.status === "EXPIRED").length,
    requiresReacceptance: consents.filter((consent) => consent.status === "REQUIRES_REACCEPTANCE").length,
  }
}

export async function generateDataConsentLink(employeeId: string) {
  const res = await apiFetch(`/api/employee-data-consents/${employeeId}/link`, { method: "POST" })
  const link = await parseJsonOrThrow<GenerateConsentLinkResponse>(res, "No se pudo generar el enlace de autorización")
  const employee = (await listEmployees()).find((item) => item.id === employeeId)

  if (!employee) {
    return {
      publicUrl: link.url,
      employeeId: link.employeeId,
    } as EmployeeDataConsent
  }

  return toEmployeeDataConsent(employee, null, link)
}

export async function regenerateDataConsentLink(employeeId: string) {
  return generateDataConsentLink(employeeId)
}

export async function invalidateDataConsentLink() {
  throw new Error("El backend aún no expone endpoint para invalidar enlaces.")
}

export async function requestDataConsentReacceptance() {
  throw new Error("El backend aún no expone endpoint para solicitar nueva aceptación.")
}

export async function getPublicDataConsent(employeeId: string, token: string): Promise<PublicDataConsent | null> {
  if (!employeeId || !token) return null

  const res = await fetch(`/api/public/data-consents/${employeeId}?token=${encodeURIComponent(token)}`, {
    method: "GET",
    referrerPolicy: "no-referrer",
  })
  const data = await parseJsonOrThrow<PublicConsentContextResponse>(res, "Enlace no válido o vencido")
  return toPublicConsent(data)
}

export async function verifyDataConsentIdentity(employeeId: string, token: string, documentNumber: string, birthDate: string) {
  const res = await fetch(`/api/public/data-consents/${employeeId}/verify-identity?token=${encodeURIComponent(token)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    referrerPolicy: "no-referrer",
    body: JSON.stringify({ documentNumber, birthDate }),
  })

  if (!res.ok) {
    const json = (await res.json().catch(() => null)) as ApiErrorResponse | null
    return {
      ok: false,
      blocked: res.status === 410 || res.status === 429,
      message:
        res.status === 401
          ? "Los datos ingresados no coinciden con la información registrada. Verifica la información e intenta nuevamente."
          : getErrorMessage(json, "No se pudo validar la identidad"),
    }
  }

  const data = await parseJsonOrThrow<VerifiedConsentIdentityResponse>(res, "No se pudo validar la identidad")
  return {
    ok: true,
    blocked: false,
    publicConsent: toPublicConsent(data),
    verificationToken: data.verificationToken,
    verificationExpiresAt: data.verificationExpiresAt,
  }
}

async function canvasDataUrlToBlob(dataUrl: string): Promise<Blob> {
  const response = await fetch(dataUrl)
  return response.blob()
}

export async function acceptDataConsent(input: {
  employeeId: string
  token: string
  verificationToken: string
  consentVersion: string
  signatureDataUrl: string
}) {
  const signature = await canvasDataUrlToBlob(input.signatureDataUrl)
  const formData = new FormData()
  formData.append("signature", signature, "signature.png")
  formData.append("token", input.token)
  formData.append("verificationToken", input.verificationToken)
  formData.append("consentVersion", input.consentVersion)
  formData.append("accepted", "true")

  const res = await fetch(`/api/public/data-consents/${input.employeeId}/accept`, {
    method: "POST",
    body: formData,
    referrerPolicy: "no-referrer",
  })
  const data = await parseJsonOrThrow<AcceptDataConsentResponse>(res, "No se pudo registrar la autorización")

  return {
    id: data.authorizationId,
    companyId: "",
    employeeId: data.employeeId,
    employee: {
      id: data.employeeId,
      companyId: "",
      companyName: "",
      name: "",
      lastName: "",
      documentType: "",
      documentNumber: "",
      documentNumberMasked: "",
      birthDate: "",
      email: "",
      phone: "",
      dataAuthorizationStatus: "ACCEPTED",
      dataAuthorizationAcceptedAt: data.acceptedAt,
    },
    templateId: data.consentVersion,
    template: {
      id: data.consentVersion,
      title: "Autorización para el Tratamiento de Datos Personales",
      version: data.consentVersion,
      content: "",
      effectiveDate: "",
      status: "ACTIVE",
      createdAt: "",
      updatedAt: "",
    },
    templateVersion: data.consentVersion,
    status: data.status,
    acceptedAt: data.acceptedAt,
    evidenceHash: data.evidenceHash,
    certificateAvailable: data.certificateAvailable,
    verificationCode: data.authorizationId,
    documentNumberMasked: "",
    attempts: 0,
    auditLogs: [],
    createdAt: "",
    updatedAt: "",
  } satisfies EmployeeDataConsent & { certificateAvailable: boolean }
}

export async function downloadConsentEvidence(employeeId: string, evidenceType: ConsentEvidenceType) {
  const res = await apiFetch(`/api/employee-data-consents/${employeeId}/evidence/${evidenceType}`, { method: "GET" })
  return parseFileOrThrow(
    res,
    evidenceType === "CERTIFICATE" ? "No se pudo descargar la constancia" : "No se pudo descargar la firma",
  )
}

function formatCertificateDateTime(value?: string | null) {
  if (!value) return "No registrada"
  return new Date(value).toLocaleString("es-CO", {
    timeZone: "America/Bogota",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  })
}

function formatCertificateDate(value?: string | null) {
  if (!value) return "No registrada"
  return new Date(value).toLocaleDateString("es-CO", {
    timeZone: "America/Bogota",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error("No se pudo preparar la imagen para la constancia"))
    reader.readAsDataURL(blob)
  })
}

function certificateFilename(consent: EmployeeDataConsent) {
  const employeeName = `${consent.employee.name} ${consent.employee.lastName}`
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")

  return `constancia-tratamiento-datos-${employeeName || consent.employeeId}.pdf`
}

export async function downloadConsentCertificate(consent: EmployeeDataConsent) {
  const signatureEvidence = await downloadConsentEvidence(consent.employeeId, "SIGNATURE")
  const signatureDataUrl = await blobToDataUrl(signatureEvidence.blob)
  const fullName = `${consent.employee.name} ${consent.employee.lastName}`.trim() || "No registrado"
  const document = `${consent.employee.documentType || "Documento"} ${consent.documentNumberMasked || consent.employee.documentNumberMasked}`
  const report = managementDocument("Constancia de autorización para el tratamiento de datos personales", fullName)
  report.table("Datos básicos del titular", ["Campo", "Información"], [
    ["Titular", fullName], ["Documento", document], ["Fecha de nacimiento", formatCertificateDate(consent.employee.birthDate)],
    ["Empresa", consent.employee.companyName || "Empresa actual"], ["Correo electrónico", consent.employee.email || "No registrado"],
    ["Celular", consent.employee.phone || "No registrado"],
  ], [1, 2])
  report.table("Información de la autorización", ["Campo", "Información"], [
    ["Documento autorizado", consent.template.title], ["Versión aceptada", consent.templateVersion],
    ["Fecha y hora de aceptación", formatCertificateDateTime(consent.acceptedAt)], ["Método de validación", "Documento y fecha de nacimiento"],
    ["Identificador de autorización", consent.verificationCode || consent.id], ["Estado", dataAuthorizationStatusLabels[consent.status]],
  ], [1, 2])
  report.heading("Texto autorizado"); report.paragraph(consent.template.content)
  report.heading("Evidencia técnica")
  report.paragraph(`Hash de evidencia SHA-256: ${consent.evidenceHash || "No registrado"}`, "note")
  report.paragraph(`Archivo de firma: ${signatureEvidence.filename}`, "note")
  report.heading("Firma del titular")
  report.signatureImage(signatureDataUrl, signatureEvidence.blob.type.includes("jpeg") ? "JPEG" : "PNG", fullName, "Firma electrónica manuscrita del titular")
  const blob = report.blob()
  const filename = certificateFilename(consent)
  await downloadCorporatePdfBlob(blob, {
    documentName: "Constancia de autorización para el tratamiento de datos personales",
    version: consent.templateVersion,
    companyName: consent.employee.companyName,
  }, filename)
}

export async function downloadConsentSignature(consent: EmployeeDataConsent) {
  const { blob, filename } = await downloadConsentEvidence(consent.employeeId, "SIGNATURE")
  const url = URL.createObjectURL(blob)
  const anchor = window.document.createElement("a")
  anchor.href = url
  anchor.download = filename
  window.document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

export function buildPublicConsentUrl(publicUrl?: string | null) {
  return publicUrl ?? ""
}

export async function getPublicConsentVerification(_verificationCode?: string): Promise<PublicConsentVerification | null> {
  return null
}
