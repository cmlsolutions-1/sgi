"use client"

import { useState, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import { KeyRound } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { PasswordField } from "./password-field"
import { passwordError } from "@/lib/auth/password"
import { changePassword, clearPasswordSession } from "@/services/passwordService"

export function ChangePasswordDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter()
  const [current, setCurrent] = useState(""), [password, setPassword] = useState(""), [confirmation, setConfirmation] = useState("")
  const [busy, setBusy] = useState(false), [changed, setChanged] = useState(false), [error, setError] = useState("")
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy || changed) return
    const validation = passwordError(password, confirmation)
    if (validation) { setError(validation); return }
    if (password === current) { setError("La nueva contraseña debe ser diferente de la actual."); return }
    setBusy(true); setError("")
    try {
      await changePassword(current, password)
      setCurrent(""); setPassword(""); setConfirmation(""); setChanged(true)
      await clearPasswordSession()
      router.replace("/login"); router.refresh()
    } catch (error) { setError(error instanceof Error ? error.message : "No se pudo cambiar la contraseña.") }
    finally { setBusy(false) }
  }
  return <Dialog open onOpenChange={open => !open && !busy && onClose()}><DialogContent className="flex max-h-[90dvh] flex-col overflow-hidden sm:max-w-md"><DialogHeader className="pr-6"><DialogTitle className="flex items-center gap-2"><KeyRound className="h-5 w-5 text-primary" />Cambiar contraseña</DialogTitle><DialogDescription>Por seguridad, al guardar tendrás que iniciar sesión nuevamente.</DialogDescription></DialogHeader>{changed ? <div role="status" className="space-y-4"><p className="text-sm">Tu contraseña se actualizó.</p>{error && <p className="text-sm text-amber-800">{error}</p>}<Button asChild className="w-full"><a href="/login">Ir a iniciar sesión</a></Button></div> : <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col gap-4"><div className="min-h-0 space-y-4 overflow-y-auto px-1 py-1"><PasswordField label="Contraseña actual" value={current} onChange={setCurrent} current disabled={busy} /><PasswordField label="Nueva contraseña" value={password} onChange={setPassword} disabled={busy} /><p className="text-xs text-muted-foreground">Entre 8 y 72 caracteres, con al menos una letra y un número.</p><PasswordField label="Confirmar nueva contraseña" value={confirmation} onChange={setConfirmation} disabled={busy} />{error && <p role="alert" className="text-sm text-destructive">{error}</p>}</div><DialogFooter className="shrink-0 border-t pt-3"><Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancelar</Button><Button type="submit" disabled={busy}>{busy ? "Guardando..." : "Guardar contraseña"}</Button></DialogFooter></form>}</DialogContent></Dialog>
}
