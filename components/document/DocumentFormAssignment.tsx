// components/document/DocumentFormAssgignment.tsx
"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { DocumentPreviewAssignment } from "@/components/document/DocumentPreviewAssignment"
import { ASSIGNMENT_RESPONSIBILITIES } from "@/lib/assignmentResponsibilities"
import { saveCorporatePdf } from "@/lib/pdf/safecloud-corporate-pdf"
import { managementDocument } from "@/lib/pdf/management-document"

interface DocumentField {
  id: string
  label: string
  placeholder: string
  type: "text" | "textarea" | "date" | "time"
  required: boolean
  section?: "main" | "signatures"
}

interface DocumentTemplate {
  id: string
  title: string
  description: string
  fields: DocumentField[]
  templateText: string
  signatureText: string
}

const SGSST_TEMPLATE: DocumentTemplate = {
  id: "acta-sgsst",
  title: "Acta de Asignación de Responsable SGSST",
  description: "Formulario para asignar responsable del Sistema de Gestión de Seguridad y Salud en el Trabajo",
  fields: [
    // Campos principales
    {
      id: "date",
      label: "Fecha",
      placeholder: "Seleccionar fecha",
      type: "date",
      required: true,
      section: "main"
    },
    {
      id: "time",
      label: "Hora",
      placeholder: "HH:MM",
      type: "time",
      required: true,
      section: "main"
    },
    {
      id: "company",
      label: "Nombre de la Empresa",
      placeholder: "Ingrese el nombre de la empresa",
      type: "text",
      required: true,
      section: "main"
    },
    {
      id: "location",
      label: "Lugar/Instalaciones",
      placeholder: "Ingrese las instalaciones",
      type: "text",
      required: true,
      section: "main"
    },
    {
      id: "responsible",
      label: "Nombre del Responsable",
      placeholder: "Ingrese el nombre del responsable",
      type: "text",
      required: true,
      section: "main"
    },
    {
      id: "position",
      label: "Cargo del Responsable",
      placeholder: "Ingrese el cargo del responsable",
      type: "text",
      required: true,
      section: "main"
    },
    {
      id: "additional_info",
      label: "Información Adicional (Responsabilidades)",
      placeholder: "Detalles adicionales del proceso...",
      type: "textarea",
      required: false,
      section: "main"
    },
    // Campos de firmas
    {
      id: "responsible_signature_name",
      label: "Nombre completo del Responsable",
      placeholder: "Nombre completo del responsable",
      type: "text",
      required: true,
      section: "signatures"
    },
    {
      id: "legal_representative_name",
      label: "Nombre completo del Representante Legal",
      placeholder: "Nombre completo del representante legal",
      type: "text",
      required: true,
      section: "signatures"
    },
    {
      id: "responsible_signature_date",
      label: "Fecha de Firma del Responsable",
      placeholder: "Fecha de firma",
      type: "date",
      required: true,
      section: "signatures"
    },
    {
      id: "legal_representative_date",
      label: "Fecha de Firma del Representante Legal",
      placeholder: "Fecha de firma",
      type: "date",
      required: true,
      section: "signatures"
    }
  ],
  templateText: `Siendo las {time} horas del día {date} en las instalaciones de la empresa {company} ubicada en {location}, se reunieron los representantes de la organización con el funcionario {responsible}, {position}, quien ha sido designado como responsable del proceso de Sistema de Gestión de Seguridad y Salud en el Trabajo (SGSST).

El responsable asume las siguientes responsabilidades:
{additional_info}

Se da fe de esta asignación y se invita al responsable a cumplir diligentemente con sus funciones en pro del bienestar de todos los trabajadores.`,
  signatureText: `\n\nFIRMAS:\n\n_________________________________                    _________________________________________\n{responsible_signature_name}                        {legal_representative_name}\nResponsable SGSST                                    Representante Legal\nFecha: {responsible_signature_date}                    Fecha: {legal_representative_date}`
}

export default function DocumentFormAssignment({
  documentId,
  onCreated,
  embedded = false,
}: {
  documentId: string
  onCreated?: () => void
  embedded?: boolean
}) {
  const [formData, setFormData] = useState<Record<string, string>>({})
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Cargar el texto predeterminado cuando el componente se monte
  useEffect(() => {
    setFormData(prev => ({
      ...prev,
      additional_info: ASSIGNMENT_RESPONSIBILITIES
    }))
  }, [])

  const handleChange = (fieldId: string, value: string) => {
    setFormData(prev => ({
      ...prev,
      [fieldId]: value
    }))
  }

  const generatePDF = () => {
    let fullContent = SGSST_TEMPLATE.templateText
    Object.entries(formData).forEach(([key, value]) => {
      if (value && !["responsible_signature_name", "legal_representative_name", "responsible_signature_date", "legal_representative_date"].includes(key)) {
        fullContent = fullContent.replace(new RegExp(`{${key}}`, "g"), value)
      }
    })
    const report = managementDocument(SGSST_TEMPLATE.title, "")
    for (const paragraph of fullContent.split(/\n\s*\n/)) report.paragraph(paragraph)
    report.signatures([
      { label: "Responsable SG-SST", detail: formData.responsible_signature_name, date: formData.responsible_signature_date },
      { label: "Representante legal", detail: formData.legal_representative_name, date: formData.legal_representative_date },
    ])
    const doc = report.doc
    void saveCorporatePdf(doc, { documentName: SGSST_TEMPLATE.title }, `${SGSST_TEMPLATE.title}.pdf`)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    generatePDF()
    onCreated?.()
    setIsSubmitting(false)
  } 

  const mainFields = SGSST_TEMPLATE.fields.filter(field => field.section === "main")
  const signatureFields = SGSST_TEMPLATE.fields.filter(field => field.section === "signatures")

  return (
    <div className={embedded ? "w-full" : "max-w-4xl mx-auto p-6"}>
      <div className="max-w-4xl mx-auto p-6">
        <Card className="bg-card border-border">
          <CardHeader>
            <CardTitle className="text-2xl font-bold">{SGSST_TEMPLATE.title}</CardTitle>
            <p className="text-muted-foreground">{SGSST_TEMPLATE.description}</p>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-8">
              {/* Campos principales */}
              <div className="space-y-6">
                <h3 className="text-lg font-semibold text-foreground">Información del Acta</h3>
                {mainFields.map((field) => (
                  <div key={field.id} className="space-y-2">
                    <label className="text-sm font-medium text-foreground">
                      {field.label} {field.required && <span className="text-destructive">*</span>}
                    </label>
                    {field.type === "textarea" ? (
                      <Textarea
                        value={formData[field.id] || ""}
                        onChange={(e) => handleChange(field.id, e.target.value)}
                        placeholder={field.placeholder}
                        required={field.required}
                        className="min-h-[150px]"
                      />
                    ) : (
                      <Input
                        type={field.type}
                        value={formData[field.id] || ""}
                        onChange={(e) => handleChange(field.id, e.target.value)}
                        placeholder={field.placeholder}
                        required={field.required}
                      />
                    )}
                  </div>
                ))}
              </div>

              {/* Campos de firmas */}
              <div className="space-y-6 border-t pt-6">
                <h3 className="text-lg font-semibold text-foreground">Información de Firmas</h3>
                {signatureFields.map((field) => (
                  <div key={field.id} className="space-y-2">
                    <label className="text-sm font-medium text-foreground">
                      {field.label} {field.required && <span className="text-destructive">*</span>}
                    </label>
                    <Input
                      type={field.type}
                      value={formData[field.id] || ""}
                      onChange={(e) => handleChange(field.id, e.target.value)}
                      placeholder={field.placeholder}
                      required={field.required}
                    />
                  </div>
                ))}
              </div>
              
              <div className="flex gap-4 pt-4">
                <Button type="submit" disabled={isSubmitting} className="bg-primary hover:bg-primary/90">
                  {isSubmitting ? "Generando PDF..." : "Descargar Acta"}
                </Button>
                <Button type="button" variant="outline" onClick={() => setFormData({})}>
                  Limpiar Formulario
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
        
        {/* Vista previa del documento */}
        {Object.keys(formData).some(key => formData[key]) && (
          <DocumentPreviewAssignment 
            templateText={SGSST_TEMPLATE.templateText + SGSST_TEMPLATE.signatureText}
            formData={formData} 
          />
        )}
      </div>
    </div>
  )
}
