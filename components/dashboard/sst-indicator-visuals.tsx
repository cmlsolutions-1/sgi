"use client"
import type { ReactNode } from "react"

import {
  Activity, Archive, ArrowRight, BadgeCheck, BarChart3, BookOpen, CalendarCheck,
  CalendarX2, CheckCircle2, ClipboardCheck, ClipboardList,
  FileCheck2, FlaskConical, GraduationCap, HeartPulse, Layers3, ListChecks,
  RefreshCw, SearchCheck, ShieldCheck, ShieldAlert, Siren, Stethoscope, Target,
  TrendingUp, TriangleAlert, UserCheck, Users, Wallet, Waves, type LucideIcon,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { categories, definitions, type Category } from "@/lib/sst-indicators/catalog"
import { displayValue, type Indicator } from "@/lib/sst-indicators/model"

const icons: Record<string, LucideIcon> = {
  E1: BookOpen, E2: Target, E3: ClipboardCheck, E4: UserCheck, E5: Users,
  E6: ShieldAlert, E7: Siren, E8: Archive, E9: Wallet,
  P1: ClipboardList, P2: ListChecks, P3: GraduationCap, P4: Users,
  P5: ShieldCheck, P6: TrendingUp, P7: ClipboardCheck, P8: SearchCheck, P9: RefreshCw,
  R1: Activity, R2: HeartPulse, R3: TriangleAlert, R4: Stethoscope, R5: FlaskConical,
  R6: CalendarX2, R7: Target, R8: BadgeCheck, R9: Waves, R10: FileCheck2,
}
export const categoryAppearance = {
  structure: { icon: Layers3, color: "text-blue-700", background: "bg-blue-50", border: "border-t-blue-500", dot: "bg-blue-500" },
  process: { icon: ListChecks, color: "text-emerald-700", background: "bg-emerald-50", border: "border-t-emerald-500", dot: "bg-emerald-500" },
  result: { icon: BarChart3, color: "text-rose-700", background: "bg-rose-50", border: "border-t-rose-400", dot: "bg-rose-500" },
} as const

export function IndicatorGlyph({ code, small = false }: { code: string; small?: boolean }) {
  const def = definitions.find(item => item.code === code)!, Icon = icons[code] ?? Activity
  const theme = categoryAppearance[def.category]
  return <span aria-hidden="true" className={`inline-flex shrink-0 items-center justify-center rounded-md ${theme.background} ${theme.color} ${small ? "h-8 w-8" : "h-11 w-11"}`}><Icon className={small ? "h-4 w-4" : "h-5 w-5"} strokeWidth={1.7} /></span>
}

export function IndicatorAvailability({ items }: { items: Indicator[] }) {
  const stats = [
    { icon: BarChart3, label: "Indicadores", value: 28, color: "text-blue-700" },
    { icon: CheckCircle2, label: "Resultados reales", value: items.filter(i => i.status === "CALCULATED" && i.origin !== "DEMO").length, color: "text-emerald-700" },
    { icon: CalendarCheck, label: "Por completar", value: items.filter(i => i.status !== "CALCULATED").length, color: "text-amber-700" },
    { icon: FlaskConical, label: "Demostración", value: items.filter(i => i.origin === "DEMO").length, color: "text-muted-foreground" },
  ]
  return <div className="grid grid-cols-2 gap-x-5 gap-y-4 py-2 sm:grid-cols-4" aria-label="Disponibilidad de indicadores">{stats.map(({ icon: Icon, label, value, color }) => <div key={label} className="flex min-w-0 items-center gap-3 sm:justify-center"><Icon aria-hidden="true" className={`h-5 w-5 shrink-0 ${color}`} strokeWidth={1.6} /><div><p className="text-xs text-muted-foreground">{label}</p><p className={`mt-0.5 text-xl font-semibold tabular-nums ${color}`}>{value}</p></div></div>)}</div>
}

export function IndicatorCategoryCards({ items, onSelect, onDetail }: { items: Indicator[]; onSelect: (key: Category) => void; onDetail: (code: string) => void }) {
  return <div className="grid gap-4 md:grid-cols-3">{(Object.keys(categories) as Category[]).map(key => {
    const theme = categoryAppearance[key], Icon = theme.icon
    const available = items.filter(item => definitions.find(def => def.code === item.code)?.category === key && item.status === "CALCULATED" && item.origin !== "DEMO").length
    return <article key={key} className={`flex min-w-0 flex-col overflow-hidden rounded-lg border border-t-[3px] bg-card ${theme.border}`}>
      <div className="flex items-start gap-3 px-4 pb-4 pt-5"><span aria-hidden="true" className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-md ${theme.background} ${theme.color}`}><Icon className="h-5 w-5" strokeWidth={1.7} /></span><div className="min-w-0 flex-1"><h2 className="text-lg font-semibold">{categories[key].name}</h2><p className="mt-0.5 text-xs leading-5 text-muted-foreground">{categories[key].description}</p></div><span className={`text-2xl font-semibold tabular-nums ${theme.color}`} aria-label={`${categories[key].count} indicadores`}>{categories[key].count}</span></div>
      <div className="mx-4 flex items-center justify-between border-y py-2 text-xs"><span className="flex items-center gap-1.5 text-muted-foreground"><span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${theme.dot}`} />Resultados reales</span><span className="font-medium tabular-nums">{available} / {categories[key].count}</span></div>
      <ul className="flex-1 px-2 py-2">{definitions.filter(def => def.category === key).map(def => <li key={def.code}><button className="group flex min-h-12 w-full items-center gap-2.5 rounded-md px-2 py-2 text-left transition-colors hover:bg-secondary/65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" onClick={() => onDetail(def.code)}><IndicatorGlyph code={def.code} small /><span className="w-6 shrink-0 text-[11px] font-medium text-muted-foreground">{def.code}</span><span className="min-w-0 flex-1 text-[13px] leading-5">{def.name}</span><ArrowRight aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" /></button></li>)}</ul>
      <div className="border-t px-4 py-3"><Button variant="outline" className="w-full justify-between" onClick={() => onSelect(key)}>Ver {categories[key].count} indicadores<ArrowRight aria-hidden="true" className="h-4 w-4" /></Button></div>
    </article>
  })}</div>
}

export function IndicatorResultCard({ item, state, onDetail }: { item: Indicator; state: ReactNode; onDetail: (code: string) => void }) {
  const def = definitions.find(d => d.code === item.code)!, theme = categoryAppearance[def.category]
  const frequency = def.frequency === "MONTHLY" ? "Mensual" : def.frequency === "ANNUAL" ? "Anual" : def.frequency === "CUTOFF" ? "Al corte" : "Por período"
  return <article className="flex min-w-0 flex-col rounded-lg border bg-card transition-shadow hover:shadow-sm">
    <div className="flex items-start gap-3 p-4"><IndicatorGlyph code={item.code} /><div className="min-w-0 flex-1"><span className={`text-[11px] font-semibold ${theme.color}`}>{item.code} <span className="ml-1 font-normal text-muted-foreground">/ {frequency}</span></span><h3 className="mt-1 text-sm font-semibold leading-5">{def.name}</h3></div></div>
    <div className="flex flex-1 flex-col gap-3 px-4 pb-4"><strong className={`text-2xl font-semibold tabular-nums ${item.value === null ? "text-muted-foreground" : "text-foreground"}`}>{displayValue(item, def)}</strong><div>{state}</div><p className="min-h-10 flex-1 text-xs leading-5 text-muted-foreground">{item.value === null ? item.missing.join(" ") : item.origin === "DEMO" ? "Ejemplo independiente del resultado oficial." : `${item.period.start} a ${item.period.end}`}</p></div>
    <div className="border-t px-4 py-2"><Button size="sm" variant="ghost" className="w-full justify-between px-0 text-primary hover:bg-transparent" onClick={() => onDetail(item.code)}>Ver detalle<ArrowRight aria-hidden="true" className="h-4 w-4" /></Button></div>
  </article>
}
