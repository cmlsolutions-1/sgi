"use client"

import { useId, useState } from "react"
import { Eye, EyeOff } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export function PasswordField({ label, value, onChange, current = false, disabled = false }: { label: string; value: string; onChange: (value: string) => void; current?: boolean; disabled?: boolean }) {
  const id = useId(), [visible, setVisible] = useState(false)
  return <div className="space-y-2"><Label htmlFor={id}>{label}</Label><div className="relative"><Input id={id} type={visible ? "text" : "password"} value={value} onChange={e => onChange(e.target.value)} required maxLength={current ? 200 : 144} autoComplete={current ? "current-password" : "new-password"} disabled={disabled} className="pr-12" /><Button type="button" variant="ghost" size="icon" disabled={disabled} className="absolute right-1 top-1 h-8 w-8" aria-label={`${visible ? "Ocultar" : "Mostrar"} ${label.toLowerCase()}`} title={visible ? "Ocultar contraseña" : "Mostrar contraseña"} aria-pressed={visible} onClick={() => setVisible(v => !v)}>{visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button></div></div>
}
