"use client"

import { useEffect, useMemo, useState } from "react"
import { AlertTriangle, Building2, Calendar, Loader2, Mail, ShieldCheck, UserCheck } from "lucide-react"
import { toast } from "sonner"

import { SgiResponsibleFormDialog } from "@/components/dashboard/SgiResponsibleFormDialog"
import { SgiResponsibleDocuments } from "@/components/dashboard/SgiResponsibleDocuments"
import { getCompanyById } from "@/services/companyService"
import { useAuthStore, type SessionCompany } from "@/store/auth.store"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  createSgiResponsible,
  getSgiResponsible,
  listEmployees,
  updateSgiResponsible,
} from "@/services/employeeService"
import type {
  Employee,
  EmployeeSgiResponsible,
  UpsertEmployeeSgiResponsibleDto,
} from "@/types/manager/employee"

function formatDate(value?: string | null) {
  if (!value) return "No registrada"
  const date = new Date(`${value.slice(0, 10)}T12:00:00Z`)
  return Number.isNaN(date.getTime()) ? "No registrada" : date.toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Bogota" })
}

function getEmployeeName(employee?: Pick<Employee, "name" | "lastName" | "email" | "id"> | null) {
  if (!employee) return "No asignado"
  return `${employee.name ?? ""} ${employee.lastName ?? ""}`.trim() || employee.email || employee.id
}

export function SgiResponsibleManager() {
  const [employees, setEmployees] = useState<Employee[]>([])
  const [responsible, setResponsible] = useState<EmployeeSgiResponsible | null>(null)
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const sessionCompany = useAuthStore(state => state.company)
  const token = useAuthStore(state => state.accessToken)
  const [companyDetails, setCompanyDetails] = useState<SessionCompany | null>(null)
  const [companyLoading, setCompanyLoading] = useState(false)
  const [companyError, setCompanyError] = useState("")
  const company = companyDetails?.id === sessionCompany?.id ? companyDetails : sessionCompany

  useEffect(() => {
    let active = true
    setCompanyDetails(null); setCompanyError("")
    if (!sessionCompany?.id) { setCompanyLoading(false); return }
    const companyId = sessionCompany.id
    setCompanyLoading(true)
    void getCompanyById(companyId).then(result => {
      if (!active) return
      if (result.id !== companyId) throw new Error("La empresa consultada no corresponde a la sesión")
      setCompanyDetails({ id: result.id, name: result.name || sessionCompany.name, nit: result.nit || sessionCompany.nit })
      if (!result.nit && !sessionCompany.nit) setCompanyError("NIT pendiente. La designación se emitirá como borrador.")
    }).catch(() => {
      if (active && !sessionCompany.nit) setCompanyError("No se pudo consultar el NIT de la empresa. La designación se emitirá como borrador.")
    }).finally(() => { if (active) setCompanyLoading(false) })
    return () => { active = false }
  }, [sessionCompany?.id, token])

  const responsibleEmployee = useMemo(
    () =>
      responsible?.employee ??
      (responsible?.employeeId ? employees.find((employee) => employee.id === responsible.employeeId) : null),
    [employees, responsible],
  )

  async function loadData() {
    const session = useAuthStore.getState()
    const isCurrent = () => session.company?.id === useAuthStore.getState().company?.id && session.accessToken === useAuthStore.getState().accessToken
    setLoading(true)
    try {
      const employeesData = await listEmployees()
      if (!isCurrent()) return
      setEmployees(employeesData)

      try {
        const responsibleData = await getSgiResponsible()
        if (isCurrent()) setResponsible(responsibleData)
      } catch {
        if (isCurrent()) setResponsible(null)
      }
    } catch (error) {
      if (isCurrent()) toast.error(error instanceof Error ? error.message : "No se pudo cargar el responsable SG-SST")
    } finally {
      if (isCurrent()) setLoading(false)
    }
  }

  useEffect(() => {
    setDialogOpen(false); setResponsible(null); setEmployees([])
    void loadData()
  }, [sessionCompany?.id, token])

  async function handleSave(data: UpsertEmployeeSgiResponsibleDto) {
    try {
      const saved = responsible ? await updateSgiResponsible(data) : await createSgiResponsible(data)
      const selectedEmployee = employees.find((employee) => employee.id === data.employeeId)

      setResponsible({
        ...saved,
        employeeId: data.employeeId,
        signatureDate: data.signatureDate,
        employee: selectedEmployee
          ? {
              id: selectedEmployee.id,
              name: selectedEmployee.name,
              lastName: selectedEmployee.lastName,
              email: selectedEmployee.email,
              phone: selectedEmployee.phone,
            }
          : saved.employee,
      })

      toast.success(responsible ? "Responsable SG-SST actualizado" : "Responsable SG-SST asignado")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo guardar el responsable SG-SST")
      throw error
    }
  }

  return (
    <div className="space-y-7">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-blue-100 text-blue-700"><ShieldCheck className="h-6 w-6" /></span>
          <div><p className="text-xs font-medium text-muted-foreground">Gestión del SG-SST</p><h1 className="text-2xl font-bold text-foreground">Responsable SG-SST</h1></div>
        </div>
        <Button className="gap-2" disabled={loading || employees.length === 0} onClick={() => setDialogOpen(true)}>
          <UserCheck className="h-4 w-4" />
          {responsible ? "Actualizar responsable" : "Asignar Responsable SG-SST"}
        </Button>
      </div>

      {loading ? (
        <div className="flex min-h-[260px] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <div className="space-y-5">
          <section aria-label="Designación actual" className="grid overflow-hidden rounded-lg border border-border bg-card text-card-foreground lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
            <div className="space-y-5 p-5 sm:p-6 lg:border-r lg:border-border">
              <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-semibold">Designación actual</h2><Badge variant="outline" className={responsible ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-amber-200 bg-amber-50 text-amber-800"}>{responsible ? "Responsable asignado" : "Sin asignar"}</Badge></div>
              <div className="flex min-w-0 items-center gap-4">
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600"><UserCheck className="h-7 w-7" /></span>
                <div className="min-w-0"><p className="break-words text-xl font-semibold">{getEmployeeName(responsibleEmployee)}</p><p className="mt-1 text-sm text-muted-foreground">{employees.find(employee => employee.id === responsible?.employeeId)?.job?.name || "Responsable del SG-SST"}</p></div>
              </div>
              <dl className="grid gap-4 text-sm sm:grid-cols-2"><div><dt className="mb-1 flex items-center gap-1.5 text-xs text-muted-foreground"><Calendar className="h-3.5 w-3.5" />Fecha de firma</dt><dd>{formatDate(responsible?.signatureDate)}</dd></div>{responsibleEmployee?.email && <div className="min-w-0"><dt className="mb-1 flex items-center gap-1.5 text-xs text-muted-foreground"><Mail className="h-3.5 w-3.5" />Correo</dt><dd className="break-all">{responsibleEmployee.email}</dd></div>}</dl>
            </div>
            <div className="space-y-4 border-t border-border p-5 sm:p-6 lg:border-t-0">
              <h2 className="flex items-center gap-2 text-sm font-semibold"><Building2 className="h-4 w-4 text-blue-600" />Empresa</h2>
              <p className="break-words text-lg font-semibold">{company?.name || "Empresa de la sesión"}</p>
              <div><p className="mb-1 text-xs text-muted-foreground">NIT</p>{company?.nit ? <p className="text-sm font-medium tabular-nums">{company.nit}</p> : <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-800">{companyLoading ? "Consultando" : "Pendiente de verificación"}</Badge>}</div>
              {!company?.nit && companyError && <p role="status" className="flex items-start gap-2 text-xs leading-relaxed text-amber-800"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{companyError}</p>}
            </div>
          </section>

          {responsible?.id && <SgiResponsibleDocuments key={`${sessionCompany?.id}:${responsible.id}:${responsible.employeeId}`} />}
        </div>
      )}

      <SgiResponsibleFormDialog
        employees={employees}
        open={dialogOpen}
        responsible={responsible}
        company={company}
        companyLoading={companyLoading}
        companyError={companyError}
        onOpenChange={setDialogOpen}
        onSave={handleSave}
      />
    </div>
  )
}
