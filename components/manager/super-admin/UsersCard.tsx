// components/manager/super-admin/UsersCard.tsx
"use client"

// Importar CreateCompanyAdminDto en lugar de CreateUserDto
import type { User, CreateCompanyAdminDto, UpdateCompanyAdminDto } from "@/types/manager/user"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { CreateUserDialog } from "@/components/manager/super-admin/dialogs/CreateUserDialog"
import { ChangeCompanyAdminPasswordDialog } from "@/components/manager/super-admin/dialogs/ChangeCompanyAdminPasswordDialog"
import { EditCompanyAdminDialog } from "@/components/manager/super-admin/dialogs/EditCompanyAdminDialog"
import { Loader2, RefreshCw, AlertTriangle, Settings, Copy } from "lucide-react"
import { toast } from "sonner"

type Props = {
  companyName?: string
  // Eliminar companyId
  hasCompanySelected: boolean
  hasActiveModules: boolean
  users: User[]
  loading: boolean
  //  Usar CreateCompanyAdminDto
  onCreateUser: (payload: CreateCompanyAdminDto) => Promise<User | null>
  onUpdateAdmin: (payload: UpdateCompanyAdminDto) => Promise<boolean>
  onChangeAdminPassword: (password: string) => Promise<boolean>
  onRefresh: () => Promise<void>
  onOpenModules: () => void
}

export function UsersCard({
  companyName,
  hasCompanySelected,
  hasActiveModules,
  users,
  loading,
  onCreateUser,
  onUpdateAdmin,
  onChangeAdminPassword,
  onRefresh,
  onOpenModules,
}: Props) {
  async function copyUserId(id: string) {
    try {
      await navigator.clipboard.writeText(id)
      toast.success("ID del usuario copiado")
    } catch {
      toast.error("No se pudo copiar el ID. Puedes seleccionarlo y copiarlo manualmente.")
    }
  }

  const getStatusBadge = (status: User["status"]) => {
    const isActive = status === "ACTIVE"
    return (
      <Badge
        variant={isActive ? "accentActivd" : "destructive"}
        className={
          isActive
            ? "bg-accentActivd text-accentActivd-foreground"
            : "bg-destructive text-white"
        }
      >
        {isActive ? "Activo" : "Inactivo"}
      </Badge>
    )
  }

  return (
    <Card className="bg-card border-border shadow-sm">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="text-foreground flex items-center gap-2">
            Usuarios {companyName ? `- ${companyName}` : ""}
            {loading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
          </CardTitle>
          <CardDescription className="text-muted-foreground">
            {hasCompanySelected
              ? "Gestiona los usuarios de esta empresa"
              : "Selecciona una empresa para ver y crear usuarios"}
          </CardDescription>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            onClick={onRefresh}
            disabled={!hasCompanySelected || loading}
            className="border-border"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
          <CreateUserDialog
            disabled={!hasCompanySelected || loading || !hasActiveModules}
            companyName={companyName}
            loading={loading}
            onCreate={onCreateUser}
          />
        </div>
      </CardHeader>

      <CardContent>
        {!hasCompanySelected ? (
          <div className="text-sm text-muted-foreground py-8 text-center">
            Selecciona una empresa para ver y crear usuarios.
          </div>
        ) : !hasActiveModules ? (
          <div className="py-8 text-center">
            <div className="flex justify-center mb-3">
              <div className="h-12 w-12 rounded-full bg-amber-100 flex items-center justify-center">
                <AlertTriangle className="h-6 w-6 text-amber-600" />
              </div>
            </div>
            <p className="text-sm text-foreground font-medium mb-2">
              No hay módulos activos en esta empresa
            </p>
            <p className="text-xs text-muted-foreground mb-4">
              Debes activar al menos un módulo antes de poder crear usuarios.
            </p>
            <Button
              onClick={onOpenModules}
              className="bg-primary text-primary-foreground hover:bg-primary/90"
            >
              <Settings className="h-4 w-4 mr-2" />
              Activar Módulos
            </Button>
          </div>
        ) : users.length === 0 ? (
          <div className="text-sm text-muted-foreground py-8 text-center">
            Esta empresa aún no tiene usuarios.
          </div>
        ) : (
          <div className="space-y-3">
            {users.map((u) => (
              <div
                key={u.id}
                className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-lg border border-border bg-white shadow-sm"
              >
                <div className="min-w-0 flex-1 basis-64">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="break-words font-semibold text-foreground">{u.name}</p>
                    {getStatusBadge(u.status)}
                  </div>
                  <p className="break-words text-sm text-muted-foreground">{u.email}</p>
                  <div className="mt-1 flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                    <span className="shrink-0">ID:</span>
                    <code className="min-w-0 select-all break-all">{u.id}</code>
                    <Button type="button" variant="ghost" size="icon" className="h-7 w-7 shrink-0" title="Copiar ID del usuario" aria-label={`Copiar ID de ${u.name}`} onClick={() => void copyUserId(u.id)}>
                      <Copy className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Teléfono: {u.phone} • Roles: {u.roles.map((r) => r.name).join(", ")}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <EditCompanyAdminDialog
                    disabled={loading}
                    companyName={companyName}
                    user={u}
                    onUpdateAdmin={onUpdateAdmin}
                  />
                  <ChangeCompanyAdminPasswordDialog
                    disabled={loading}
                    companyName={companyName}
                    user={u}
                    onChangePassword={onChangeAdminPassword}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
