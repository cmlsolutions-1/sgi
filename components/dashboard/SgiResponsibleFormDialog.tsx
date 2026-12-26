"use client"

import { useEffect, useState } from "react"
import { Download, FileText, ShieldCheck, UserCheck } from "lucide-react"
import type { SessionCompany } from "@/store/auth.store"
import { toast } from "sonner"
import { saveCorporatePdf } from "@/lib/pdf/safecloud-corporate-pdf"
import { createSafeCloudPdf } from "@/lib/pdf/safecloud-pdf-style"

import { Button } from "@/components/ui/button"
import {
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { SafeCloudFormDrawerAdapter } from "@/components/ui/safecloud-form-drawer"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type {
  Employee,
  EmployeeSgiResponsible,
  UpsertEmployeeSgiResponsibleDto,
} from "@/types/manager/employee"

interface SgiResponsibleFormDialogProps {
  employees: Employee[]
  open: boolean
  responsible?: EmployeeSgiResponsible | null
  onOpenChange: (open: boolean) => void
  onSave: (data: UpsertEmployeeSgiResponsibleDto) => Promise<void>
  company: SessionCompany | null
  companyLoading: boolean
  companyError: string
}

const SGI_RESPONSIBLE_RESPONSIBILITIES = [
  "Realizar el diseño y la planeación del SG-SST de acuerdo con la Resolución 0312 de 2019.",
  "Entregar los documentos diseñados a la empresa contratante.",
  "Realizar actividades de implementación del SG-SST.",
  "Realizar asesoría y acompañamiento en actividades de registro.",
  "Entrenar a los comités del SG-SST.",
]

const dayNames: Record<number, string> = {
  1: "uno",
  2: "dos",
  3: "tres",
  4: "cuatro",
  5: "cinco",
  6: "seis",
  7: "siete",
  8: "ocho",
  9: "nueve",
  10: "diez",
  11: "once",
  12: "doce",
  13: "trece",
  14: "catorce",
  15: "quince",
  16: "dieciseis",
  17: "diecisiete",
  18: "dieciocho",
  19: "diecinueve",
  20: "veinte",
  21: "veintiuno",
  22: "veintidos",
  23: "veintitres",
  24: "veinticuatro",
  25: "veinticinco",
  26: "veintiseis",
  27: "veintisiete",
  28: "veintiocho",
  29: "veintinueve",
  30: "treinta",
  31: "treinta y uno",
}

function formatSgiSignatureDate(value: string) {
  if (!value) return ""

  const [year, month, day] = value.split("-").map(Number)
  if (!year || !month || !day) return value

  const date = new Date(year, month - 1, day)
  const monthName = new Intl.DateTimeFormat("es-CO", { month: "long" }).format(date)
  return `${dayNames[day] ?? String(day)} (${String(day).padStart(2, "0")}) de ${monthName} de ${year}`
}

function getEmployeeFullName(employee?: Pick<Employee, "name" | "lastName" | "email"> | null) {
  return employee ? `${employee.name ?? ""} ${employee.lastName ?? ""}`.trim() || employee.email || "" : ""
}

function getEmployeePosition(employee?: Employee | null) {
  return employee?.job?.name || "ESPECIALISTA EN SST"
}

function safeFilename(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9-_]+/g, "_")
    .replace(/^_+|_+$/g, "")
}

export function SgiResponsibleFormDialog({
  employees,
  open,
  responsible,
  onOpenChange,
  onSave,
  company,
  companyLoading,
  companyError,
}: SgiResponsibleFormDialogProps) {
  const [employeeId, setEmployeeId] = useState("")
  const [signatureDate, setSignatureDate] = useState("")
  const companyName = company?.name ?? ""
  const [legalRepresentativeName, setLegalRepresentativeName] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)

  const selectedEmployee = employees.find((employee) => employee.id === employeeId)
  const responsibleName = getEmployeeFullName(selectedEmployee ?? responsible?.employee)

  useEffect(() => {
    if (!open) return
    setEmployeeId(responsible?.employeeId ?? "")
    setSignatureDate(responsible?.signatureDate ? responsible.signatureDate.slice(0, 10) : "")
    setLegalRepresentativeName(company?.id ? window.localStorage.getItem(`sgiResponsible:${company.id}:legalRepresentativeName`) ?? "" : "")
  }, [open, responsible, company?.id])

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()

    if (!employeeId || !signatureDate) {
      toast.error("Selecciona el responsable y la fecha de firma")
      return
    }

    setIsSubmitting(true)
    try {
      await onSave({ employeeId, signatureDate })
      onOpenChange(false)
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleDownloadDesignation() {
    if (!employeeId || !responsibleName || !signatureDate || !companyName.trim() || !legalRepresentativeName.trim()) {
      toast.error("Completa empresa, responsable, fecha de firma y representante legal")
      return
    }

    if (company?.id) window.localStorage.setItem(`sgiResponsible:${company.id}:legalRepresentativeName`, legalRepresentativeName.trim())
    const companyNit = company?.nit?.trim() || ""

    const doc = createSafeCloudPdf()
    const marginX = 22
    const pageWidth = doc.internal.pageSize.getWidth()
    const pageHeight = doc.internal.pageSize.getHeight()
    const contentWidth = pageWidth - marginX * 2
    let y = 24

    function addWrappedText(text: string, options?: { fontSize?: number; lineHeight?: number; align?: "left" | "center" }) {
      const fontSize = options?.fontSize ?? 11
      const lineHeight = options?.lineHeight ?? 6
      const align = options?.align ?? "left"
      doc.setFontSize(fontSize)
      const lines = doc.splitTextToSize(text, contentWidth)

      lines.forEach((line: string) => {
        if (y > pageHeight - 28) {
          doc.addPage()
          y = 24
        }
        doc.text(line, align === "center" ? pageWidth / 2 : marginX, y, { align })
        y += lineHeight
      })
    }

    doc.setFont("helvetica", "bold")
    addWrappedText("DESIGNACION DEL RESPONSABLE DEL SISTEMA DE GESTION DE LA SEGURIDAD Y SALUD EN EL TRABAJO", {
      fontSize: 13,
      lineHeight: 7,
      align: "center",
    })

    y += 10
    doc.setFont("helvetica", "normal")
    if (!companyNit) {
      doc.setTextColor(160, 85, 10)
      addWrappedText("BORRADOR - NIT de la empresa pendiente de verificacion. No corresponde a una designacion definitiva.", { fontSize: 10, lineHeight: 6 })
      doc.setTextColor(0, 0, 0)
      y += 6
    }
    addWrappedText(
      "El presente documento tiene como proposito oficializar el nombramiento del responsable del diseno y planeacion del Sistema de Gestion de Seguridad y Salud en el Trabajo al interior de la empresa como cumplimiento del Sistema de Gestion de Seguridad y Salud en el Trabajo bajo la normativa del Decreto 1072 del 2015 y la Resolucion 0312 de 2019.",
      { lineHeight: 6.5 },
    )

    y += 6
    addWrappedText(
      `El Representante Legal de ${companyName.trim()} designa responsable del Diseno y planeacion del SG-SST a ${responsibleName}, quien debera:`,
      { lineHeight: 6.5 },
    )

    y += 4
    SGI_RESPONSIBLE_RESPONSIBILITIES.forEach((responsibility) => {
      const lines = doc.splitTextToSize(responsibility, contentWidth - 8)
      lines.forEach((line: string, index: number) => {
        if (y > pageHeight - 28) {
          doc.addPage()
          y = 24
        }
        doc.text(index === 0 ? "-" : " ", marginX, y)
        doc.text(line, marginX + 6, y)
        y += 6
      })
    })

    y += 8
    addWrappedText(`Para constancia se firma el ${formatSgiSignatureDate(signatureDate)}.`, { lineHeight: 6.5 })

    if (y > pageHeight - 75) {
      doc.addPage()
      y = 34
    } else {
      y += 28
    }

    const leftX = marginX
    const rightX = pageWidth / 2 + 12
    const signatureWidth = 72

    doc.line(leftX, y, leftX + signatureWidth, y)
    doc.line(rightX, y, rightX + signatureWidth, y)

    y += 7
    doc.setFont("helvetica", "bold")
    doc.text(legalRepresentativeName.trim().toUpperCase(), leftX, y)
    doc.text(responsibleName.toUpperCase(), rightX, y)

    y += 6
    doc.setFont("helvetica", "normal")
    doc.text("REPRESENTANTE LEGAL", leftX, y)
    doc.text(getEmployeePosition(selectedEmployee).toUpperCase(), rightX, y)

    await saveCorporatePdf(doc, { documentName: "Designación de Responsable SG-SST", companyName, nit: companyNit || "Pendiente de verificación", ...(!companyNit ? { version: "BORRADOR" } : {}) }, `${!companyNit ? "borrador-" : ""}designacion-responsable-sgi-${safeFilename(responsibleName || "responsable")}.pdf`)
    toast.success(companyNit ? "Documento de designación generado" : "Borrador generado con NIT pendiente de verificación")
  }



  return (
    <>
      <SafeCloudFormDrawerAdapter open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-card border-border max-w-2xl max-h-[90vh] overflow-y-auto">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100 text-blue-700"><ShieldCheck className="h-5 w-5" /></div>
            <DialogTitle>{responsible ? "Actualizar Responsable SG-SST" : "Asignar Responsable SG-SST"}</DialogTitle>
            <p className="text-sm text-muted-foreground">{companyName}</p>
          </DialogHeader>

          <div className="grid gap-5 py-5">
            <h3 className="flex items-center gap-2 border-b border-border pb-3 text-sm font-semibold"><UserCheck className="h-4 w-4 text-blue-600" />Asignación</h3>
            <div className="grid gap-2">
              <Label>Funcionario responsable</Label>
              <Select value={employeeId} onValueChange={setEmployeeId}>
                <SelectTrigger aria-label="Funcionario responsable">
                  <SelectValue placeholder="Selecciona un funcionario" />
                </SelectTrigger>
                <SelectContent>
                  {employees.map((employee) => (
                    <SelectItem key={employee.id} value={employee.id}>
                      {`${employee.name ?? ""} ${employee.lastName ?? ""}`.trim() || employee.email || employee.id}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="sgi-signature-date">Fecha de firma</Label>
              <Input
                id="sgi-signature-date"
                type="date"
                value={signatureDate}
                onChange={(event) => setSignatureDate(event.target.value)}
                required
              />
            </div>

            <section className="space-y-4 border-t border-border pt-5">
                <h3 className="flex items-center gap-2 text-sm font-semibold">
                  <FileText className="h-4 w-4 text-blue-600" />
                  Documento de designación
                </h3>

              <div className="grid gap-3">
                <div className="grid gap-2">
                  <Label htmlFor="sgi-company-name">Nombre de la empresa</Label>
                  <Input
                    id="sgi-company-name"
                    value={companyName}
                    readOnly
                    placeholder="Empresa de la sesión"
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="sgi-company-nit">NIT</Label>
                  <Input id="sgi-company-nit" value={company?.nit ?? ""} readOnly placeholder={companyLoading ? "Consultando empresa..." : "NIT no disponible"} />
                  {companyError && <p role="status" className="text-xs text-amber-700">{companyError}</p>}
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="sgi-responsible-name">Nombre del responsable</Label>
                  <Input id="sgi-responsible-name" value={responsibleName} readOnly placeholder="Selecciona un funcionario" />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="sgi-legal-representative">Nombre del representante legal</Label>
                  <Input
                    id="sgi-legal-representative"
                    value={legalRepresentativeName}
                    onChange={(event) => setLegalRepresentativeName(event.target.value)}
                    placeholder="Nombre completo del representante legal"
                  />
                </div>

                <Button type="button" className="gap-2 justify-self-start" onClick={handleDownloadDesignation}>
                  <Download className="h-4 w-4" />
                  {company?.nit ? "Descargar documento para firma" : "Descargar borrador"}
                </Button>
              </div>
            </section>

          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Guardando..." : responsible ? "Actualizar" : "Guardar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>

      </SafeCloudFormDrawerAdapter>
    </>
  )
}
