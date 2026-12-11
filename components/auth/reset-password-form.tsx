"use client"

import { useEffect, useRef, useState, type FormEvent } from "react"
import Link from "next/link"
import Image from "next/image"
import { CheckCircle2, KeyRound, ShieldAlert } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PasswordField } from "./password-field"
import { passwordError } from "@/lib/auth/password"
import { clearPasswordSession, resetPassword } from "@/services/passwordService"

export function ResetPasswordForm() {
  const captured = useRef(false)
  const [token, setToken] = useState(""), [ready, setReady] = useState(false)
  const [password, setPassword] = useState(""), [confirmation, setConfirmation] = useState("")
  const [busy, setBusy] = useState(false), [success, setSuccess] = useState(false), [error, setError] = useState(""), [invalid, setInvalid] = useState(false)
  useEffect(() => {
    if (captured.current) return
    captured.current = true
    const url = new URL(window.location.href), value = url.searchParams.get("token") ?? ""
    setToken(value.length <= 200 ? value : ""); setReady(true)
    url.searchParams.delete("token")
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`)
  }, [])
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy || !token || success) return
    const validation = passwordError(password, confirmation)
    if (validation) { setError(validation); return }
    setBusy(true); setError("")
    try {
      await resetPassword(token, password)
      setToken(""); setPassword(""); setConfirmation(""); setSuccess(true)
      try { await clearPasswordSession() } catch { setError("Tu contraseña se restableció. Cierra cualquier sesión anterior e inicia sesión con la nueva contraseña.") }
    } catch (error) {
      const status = (error as { status?: number }).status
      if (status === 400 || status === 410) { setInvalid(true); setToken("") }
      setError(error instanceof Error ? error.message : "No se pudo restablecer la contraseña.")
    } finally { setBusy(false) }
  }
  return <main className="h-svh overflow-y-auto bg-[#f7f9fd] px-4 py-10 text-[#08213f]"><div className="mx-auto flex min-h-full w-full max-w-md flex-col justify-center gap-7"><Image src="/logoCompletoSinfondo.png" alt="SafeCloud" width={300} height={96} priority className="mx-auto h-auto w-64 max-w-full" /><div className="space-y-5"><div className="space-y-2"><KeyRound className="h-7 w-7 text-blue-700" /><h1 className="text-2xl font-semibold">Restablecer contraseña</h1><p className="text-sm text-muted-foreground">Crea una nueva contraseña para tu cuenta de SafeCloud.</p></div>
    {!ready ? <p role="status" className="text-sm">Preparando recuperación...</p> : success ? <div className="space-y-4"><div role="status" className="flex items-start gap-3 rounded-md border border-green-200 bg-green-50 p-4 text-green-900"><CheckCircle2 className="h-5 w-5 shrink-0" /><p className="text-sm">Tu contraseña se restableció. Inicia sesión nuevamente con tu nueva contraseña.</p></div>{error && <p role="status" className="text-sm text-amber-800">{error}</p>}<Button asChild className="w-full"><Link href="/login">Ir a iniciar sesión</Link></Button></div> : !token || invalid ? <div className="space-y-4"><div role="alert" className="flex items-start gap-3 rounded-md border border-amber-200 bg-amber-50 p-4 text-amber-950"><ShieldAlert className="h-5 w-5 shrink-0" /><p className="text-sm">{error || "El enlace de recuperación no es válido. Abre el enlace completo del correo o solicita uno nuevo desde el inicio de sesión."}</p></div><Button asChild className="w-full"><Link href="/login">Volver al inicio de sesión</Link></Button></div> : <form onSubmit={submit} className="space-y-5"><PasswordField label="Nueva contraseña" value={password} onChange={setPassword} disabled={busy} /><p className="text-xs text-muted-foreground">Entre 8 y 72 caracteres, con al menos una letra y un número.</p><PasswordField label="Confirmar nueva contraseña" value={confirmation} onChange={setConfirmation} disabled={busy} />{error && <p role="alert" className="text-sm text-destructive">{error}</p>}<Button type="submit" className="w-full" disabled={busy}>{busy ? "Restableciendo..." : "Guardar nueva contraseña"}</Button><Link href="/login" className="block text-center text-sm text-blue-700 underline underline-offset-4">Volver al inicio de sesión</Link></form>}
    </div></div></main>
}
