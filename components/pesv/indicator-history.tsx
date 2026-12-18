import { Clock3, FileCheck2 } from "lucide-react"

export function IndicatorActivityHistory({ entries }: { entries: { at: string; event: string; details: string }[] }) {
  if (!entries.length) return <p className="text-sm text-muted-foreground">Aún no hay actividad registrada.</p>
  return <ol aria-label="Historial de actividad" className="space-y-0">
    {entries.slice().reverse().map((entry, index) => <li key={`${entry.at}-${index}`} className="relative ml-4 border-l border-blue-200 pb-6 pl-7 last:border-transparent last:pb-0">
      <span className="absolute -left-4 top-0 flex h-8 w-8 items-center justify-center rounded-full border border-blue-100 bg-blue-50 text-blue-700"><FileCheck2 className="h-4 w-4" /></span>
      <p className="pt-1 text-sm font-medium">{entry.event}</p>
      <p className="mt-1 break-words text-sm text-muted-foreground">{entry.details}</p>
      <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground"><Clock3 className="h-3 w-3" /><time dateTime={entry.at}>{Number.isNaN(Date.parse(entry.at)) ? "" : new Date(entry.at).toLocaleString("es-CO", { timeZone: "America/Bogota", dateStyle: "medium", timeStyle: "short" })}</time></p>
    </li>)}
  </ol>
}
