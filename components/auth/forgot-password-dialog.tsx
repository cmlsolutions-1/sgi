"use client"

import { useState, type FormEvent } from "react"
import { ArrowLeft, CheckCircle2, Mail } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { recoveryConfirmation } from "@/lib/auth/password"
import { forgotPassword, recoveryCompanies } from "@/services/passwordService"

export function ForgotPasswordDialog({ initialEmail, onClose }: { initialEmail: string; onClose: () => void }) {
  const [email, setEmail] = useState(initialEmail), [companyId, setCompanyId] = useState("")
  const [companies, setCompanies] = useState<{ id: string; name: string }[]>([])
  const [step, setStep] = useState<"email" | "company" | "sent">("email"), [busy, setBusy] = useState(false), [error, setError] = useState("")
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true); setError("")
    try {
      if (step === "email") {
        const list = await recoveryCompanies(email)
        if (!list.length) { setStep("sent"); return }
        setCompanies(list)
        if (list.length > 1) { setCompanyId(""); setStep("company"); return }
        await forgotPassword(email, list[0].id)
      } else {
        if (!companies.some(c => c.id === companyId)) { setError("Selecciona la empresa de la cuenta que deseas recuperar."); return }
        await forgotPassword(email, companyId)
      }
      setStep("sent")
    } catch (error) { setError(error instanceof Error ? error.message : "No se pudo enviar la solicitud.") }
    finally { setBusy(false) }
  }
  return <Dialog open onOpenChange={open => !open && !busy && onClose()}><DialogContent className="flex max-h-[90dvh] flex-col overflow-hidden sm:max-w-md"><DialogHeader className="pr-6"><DialogTitle className="flex items-center gap-2"><Mail className="h-5 w-5 text-primary" />Recuperar contraseña</DialogTitle><DialogDescription>{step === "sent" ? "Solicitud procesada" : "Te enviaremos un enlace al correo de tu cuenta para crear una nueva contraseña."}</DialogDescription></DialogHeader>
    {step === "sent" ? <><div role="status" className="min-h-0 space-y-3 overflow-y-auto py-2"><CheckCircle2 className="h-9 w-9 text-green-700" /><p className="text-sm leading-relaxed">{recoveryConfirmation}</p></div><DialogFooter><Button onClick={onClose}>Volver al inicio de sesión</Button></DialogFooter></> : <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col gap-4"><div className="min-h-0 space-y-4 overflow-y-auto py-1"><div className="space-y-2"><Label htmlFor="recovery-email">Correo electrónico</Label><Input id="recovery-email" type="email" autoComplete="email" maxLength={240} required value={email} disabled={busy || step === "company"} onChange={e => setEmail(e.target.value)} /></div>{step === "company" && <div className="space-y-2"><Label htmlFor="recovery-company">Empresa</Label><select id="recovery-company" required disabled={busy} className="h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm" value={companyId} onChange={e => setCompanyId(e.target.value)}><option value="">Selecciona la empresa</option>{companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>}{error && <p role="alert" className="text-sm text-destructive">{error}</p>}</div><DialogFooter className="shrink-0 border-t pt-3">{step === "company" ? <Button type="button" variant="outline" disabled={busy} onClick={() => { setStep("email"); setError("") }}><ArrowLeft className="mr-2 h-4 w-4" />Cambiar correo</Button> : <Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancelar</Button>}<Button type="submit" disabled={busy || (step === "company" && !companyId)}>{busy ? "Procesando..." : step === "email" ? "Continuar" : "Enviar enlace"}</Button></DialogFooter></form>}
  </DialogContent></Dialog>
}
