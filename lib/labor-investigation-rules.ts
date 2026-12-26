type Reviewer = { type: string; employeeId?: string | null }

export function laborDateToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit" }).format(now)
}

export function laborDateError(date: string, today = laborDateToday()) {
  return date && date > today ? "La fecha de la novedad laboral no puede ser posterior a hoy." : null
}

export function investigationTeamError(responsibleId: string, reviewers: Reviewer[]) {
  if (responsibleId && reviewers.some(reviewer => reviewer.type === "EMPLOYEE" && reviewer.employeeId === responsibleId)) return "El funcionario responsable no puede pertenecer al equipo investigador. Selecciona otra persona investigadora."
  return null
}
