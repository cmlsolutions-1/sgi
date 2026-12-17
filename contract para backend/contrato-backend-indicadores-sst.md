# Indicadores SST: ampliación de 6 resultados a 28 fichas

Fecha: 3 de diciembre de 2026. Complementa `indicadores-sst-contract.md`; no lo elimina ni modifica sus reportes históricos.

**Actualizacion del 16 de diciembre de 2026:** las nueve rutas ampliadas ya estan publicadas en Swagger local e integradas en frontend. Se retiraron demostraciones y calculos locales. Las secciones originales siguientes conservan el diagnostico de entrega; el estado vigente y las limitaciones verificadas estan en la seccion 12.

## 1. Alcance y evidencias revisadas

Única entrada: **Gestión del SG-SST → Indicadores**, código `SST_INDICATORS`, ruta `/dashboard/sst-indicators`. Resumen, categorías y detalle son estados internos de esta misma página. No crear módulos, permisos de navegación, aplicaciones o dashboards adicionales.

Frontend implementado con 9 indicadores de estructura, 9 de proceso y 10 de resultado. Fuentes reales cuando la API expone insumos completos, demostraciones explícitas cuando falta una capacidad, estados nulos cuando no hay base de cálculo.

Referencias: `Manual_Indicadores_SST_SafeCloud.docx` (2 de diciembre de 2026), imágenes incorporadas al manual, prompt de adaptación y código local de frontend/backend. El proyecto encontrado en `../dashboard-sg-sst` corresponde a Centro Inteligente/acciones, no al piloto de los 28 indicadores. **No se pudo contrastar el código del piloto específico**; se usaron las siete últimas referencias visuales del manual y sus fichas.

Verificación de fuentes: servicios y tipos frontend, controladores/DTO y cálculo SST del backend local. No se usaron credenciales reales ni se crearon informes o registros en la base para probar esta entrega. La disponibilidad y respuesta del despliegue productivo queda por verificar con backend. No confundir verificación de código/contrato con comprobación de datos reales de producción.

## 2. Estado del cálculo oficial actual

`sst-indicator-calculation.service.ts` devuelve seis claves: FREQUENCY, SEVERITY, MORTALITY, PREVALENCE, INCIDENCE y ABSENTEEISM. No es un agregado oficial de las 28 fichas.

Problemas comprobados en ese código:

- FREQUENCY y SEVERITY usan cantidad de empleados activos actuales, no población del mes histórico.
- SEVERITY no incorpora días cargados aplicables.
- MORTALITY devuelve una cantidad, no accidentes mortales / accidentes de trabajo × 100.
- PREVALENCE e INCIDENCE usan factor 100, no 100.000, y no tienen reconocimiento/vigencia suficiente ni promedio histórico de trabajadores.
- ABSENTEEISM incorpora vacaciones, días remunerados/no remunerados y licencias no necesariamente médicas; su denominador es empleados activos × días calendario.
- El semáforo aplica los mismos límites 2/4 a métricas diferentes.
- Las series usan la población actual y, para prevalencia mensual, casos nuevos del mes; no constituyen snapshots históricos válidos.

El frontend conserva generación y descarga de estos **informes originales**, claramente identificados. No los renombra como resultados corregidos ni calcula R1–R6 con datos inventados. Backend debe conservar los originales, identificar su versión metodológica y no recalcularlos retroactivamente como si siempre hubieran usado la nueva fórmula.

## 3. Contrato de resultado ampliado

Categorías: `structure`, `process`, `result`. Códigos exactos E1..E9, P1..P9, R1..R10.

### Resultado de consulta

```json
{
  "code": "P7",
  "name": "Participación COPASST en inspecciones",
  "category": "process",
  "company": { "id": "3fa85f64-5717-4562-b3fc-2c963f66afa6", "name": "Empresa autorizada" },
  "requestedPeriod": { "start": "2026-01-01", "end": "2026-12-31", "type": "ANNUAL" },
  "effectivePeriod": { "start": "2026-01-01", "end": "2026-12-31", "type": "ANNUAL" },
  "value": 50,
  "unit": "%",
  "origin": "API",
  "status": "CALCULATED",
  "missing": [],
  "numerator": 1,
  "denominator": 2,
  "factor": 100,
  "formulaVersion": "sst-p7-v1",
  "target": null,
  "direction": "UP",
  "calculatedAt": "2026-12-03T15:00:00.000Z",
  "sourceCompleteness": "COMPLETE",
  "sourceCutoff": "2026-12-03T15:00:00.000Z",
  "supplements": [],
  "history": [
    { "start": "2026-01-01", "end": "2026-01-31", "value": 100, "numerator": 1, "denominator": 1, "status": "CALCULATED", "origin": "API", "formulaVersion": "sst-p7-v1" },
    { "start": "2026-02-01", "end": "2026-02-28", "value": 0, "numerator": 0, "denominator": 1, "status": "CALCULATED", "origin": "API", "formulaVersion": "sst-p7-v1" }
  ]
}
```

Los ejemplos son fixtures anonimizados para el contrato, no resultados reales del cliente. Las series deben devolver cada punto con sus propios operandos, estado, versión y origen. Nunca repetir el resultado actual en todos los meses.

Tipos y nulabilidad:

- `value`, `numerator`, `denominator`, `target`: `number | null`; no representar faltantes con 0 ni strings vacíos.
- `factor`: number; 1 para conteos/avance promedio, 100 para porcentajes y 100000 para R4/R5.
- `origin`: API (resultado oficial), DERIVED (adaptador con insumos reales) o DEMO (solo frontend autorizado). NONE mientras no existe resultado. Producción backend no devuelve fixtures como API.
- `status`: CALCULATED, NO_RECORDS, INSUFFICIENT, NOT_APPLICABLE, PENDING_CONFIGURATION, ERROR, FORBIDDEN.
- `missing`: lista de necesidades de negocio; se recomienda acompañar códigos de dato faltante y acceso autorizado a su origen.
- `direction`: UP o DOWN; meta y semáforo configurados por ficha. Sin meta, no inventar cumplimiento ni un semáforo global 2/4.
- `sourceCompleteness`: COMPLETE, PARTIAL, UNKNOWN. Una consulta truncada no permite un resultado oficial completo.
- Fechas calendario YYYY-MM-DD, eventos UTC, corte en America/Bogota.

El endpoint público devuelve agregados sin nombres, documentos de identidad, historias clínicas ni registros personales. Los enlaces a las fuentes se autorizan por sus permisos propios.

## 4. Matriz completa de fuentes y brechas

Estado **DERIVADO** significa que el adaptador actual puede obtener el resultado con GET existentes y paginación completa. **PARCIAL** significa que existen entidades útiles, pero no cumplen toda la ficha. **PENDIENTE** significa que falta la agregación/campo oficial. Ninguno afirma disponibilidad comprobada en producción.

En todas las filas, backend debe filtrar por empresa autenticada, eliminados y período; preservar fórmula e insumos en snapshots. Las frecuencias de corte no implican que estados actuales reconstruyan el pasado.

| Código | Fórmula / N / D | Unidad y frecuencia | API y campos revisados | Estado e integración actual | Brecha exacta / reemplazo |
|---|---|---|---|---|---|
| E1 | Existe política activa vigente; N=existencia; sin D | Sí/No, corte | GET /api/sst-policies: companyId, status, name, description, createdAt, updatedAt | PARCIAL; resultado demo opcional | No hay inicio/fin de vigencia, aprobación y snapshot al corte; ACTIVE actual no acredita vigencia histórica. |
| E2 | Conteo de objetivos de la vigencia con política y meta definida; sin D | Objetivos, anual | GET /api/sst-objectives: year, policyId, goal, expectedValue | DERIVADO; conteo real con datos completos | Agregado oficial y snapshot de metas/política al corte; no inferir cumplimiento desde existencia. |
| E3 | Aprobación formal del plan; complemento aprobadas/total | Sí/No, anual | GET /api/work-plan: year, status, approvedAt, signedEvidenceId | PARCIAL; cobertura real aparte, principal demo opcional | Falta entidad/versión de aprobación integral del plan; aprobación por actividad no es aprobación total. |
| E4 | Designación vigente con empleado y soporte; sin D | Sí/No, corte | GET /api/employee/sgi-responsible y /documents; employeeId, signatureDate | PARCIAL; no se consume como agregado completo | Falta consolidar vigencia temporal, empleado y documento; validar qué designación aplica al corte. |
| E5 | Existe COPAST ACTIVE con startDate<=corte<=endDate | Sí/No, corte | GET /api/committee-management: type, status, startDate, endDate | DERIVADO para corte actual; pasado insuficiente/demo | Snapshot histórico; no confundir convivencia con COPASST; el enum real es COPAST. |
| E6 | Existen riesgos identificados, valorados y vigentes | Sí/No, corte | GET /api/risks: riesgo, valoraciones y estado según tipos/servicio | PARCIAL; demo opcional | Criterio de vigencia, cobertura y versión de matriz. No basta que haya un riesgo. |
| E7 | Existe plan ACTIVE versionado con effectiveDate<=corte | Sí/No, corte | GET /api/emergency-management: status, version, effectiveDate | DERIVADO actual; pasado insuficiente/demo | Versiones efectivas históricas; falta caducidad si la organización la exige. |
| E8 | N=custodias completas con ambos soportes; D=PENDING_SUPPORTS+COMPLETE | %, corte | GET /api/custody: status, custodyEvidenceId, confidentialityEvidenceId | DERIVADO actual; pasado insuficiente/demo | Definir universo exigible documental total. Hoy solo mide custodia registrada, no todos los documentos SG-SST. |
| E9 | Presupuesto aprobado; complemento suma budget de actividades aprobadas | COP, anual | GET /api/work-plan: budget, status, approvedAt, signedEvidenceId | PARCIAL; complemento monetario real | Presupuesto integral aprobado y cobertura/objetivo presupuestal; no aplicar semáforo a una suma sin meta. |
| P1 | totalPercentage oficial; N=totalScore, D=totalPossible | %, período | GET /api/initial-evaluations: date, year, status, totalPercentage | API de origen; última COMPLETED/SIGNED, excluye DRAFT | Agregar por empresa/período y snapshot de la evaluación utilizada. |
| P2 | N=ejecutadas; D=aprobadas y programadas; ×100 | %, período | GET /api/work-plan: solo aprobación/budget, sin ejecución inequívoca | PENDIENTE; demo opcional | executionStatus, executedAt, evidencia y programación; nunca APPROVED=ejecutada. |
| P3 | N=FINALIZADA; D=programadas válidas; ×100 | %, período | GET /api/training: date, status; excluye CANCELADA/INACTIVE | DERIVADO de estados y fecha del evento | Agregado, fecha/historial de finalización para cierres históricos; confirmar inclusión de inducción/reinducción. |
| P4 | N=ATTENDED; D=asignaciones válidas; ×100 | %, evento/período | GET /api/training y /{id}/attendees: status, trainingId | DERIVADO; suma de asistencias/asignaciones, no media de porcentajes | Agregado sin descargar empleados por cada evento; definir exclusión de asignaciones anuladas y snapshots. |
| P5 | N=DONE del período; D=aplicables; ×100 | %, período | GET /api/preventive-measures: type, dueDate, doneDate, status | PARCIAL; demo opcional | Regla temporal para permanentes y versiones de cumplimiento. Fuente no consultada como agregado suficiente. |
| P6 | Promedio currentCompletionPercentage; conteos aparte | %, período | GET /api/acpm: status, dueDate, currentCompletionPercentage | DERIVADO actual de ACTIVE con vencimiento en rango | Avance al corte desde follow-ups, abiertas/cerradas/vencidas/total con evidencia de cierre; 100% no implica cierre. |
| P7 | N=inspecciones con copasstParticipated; D=realizadas; ×100 | %, período | GET /api/inspections: action=INSPECTION, date, copasstParticipated | DERIVADO, excluye MAINTENANCE | Agregado oficial y snapshot de participación. |
| P8 | N=investigaciones con seguimiento/eficacia; D=exigibles; ×100 | %, período | GET /api/investigations y traceability; estados/fechas | PARCIAL; demo opcional | requiresFollowUp, fecha de exigibilidad y evento verificable. No suponer que todas tienen igual obligación. |
| P9 | N=riesgos revisados en rango; D=riesgos revisables; ×100 | %, período | GET /api/risks y documentos | PARCIAL; demo opcional | Registro de revisión por riesgo/matriz, fecha, versión y cobertura exigible. updatedAt no prueba revisión. |
| R1 | N=accidentes laborales del mes; D=trabajadores mismo mes; ×100 | %, mensual | POST /api/sst-indicators/generate, FREQUENCY; código usa activos actuales | PENDIENTE; no se usa como resultado corregido | Población laboral mensual histórica y definición de accidentes laborales; agregado corregido. |
| R2 | N=días incapacidad+cargados aplicables; D=trabajadores mes; ×100 | %, mensual | SEVERITY actual omite días cargados y usa activos actuales | PENDIENTE; demo opcional | Días cargados, reglas de imputación temporal y población mensual. |
| R3 | N=accidentes mortales; D=accidentes de trabajo; ×100 | %, anual | MORTALITY actual es cantidad de isFatal | PENDIENTE; demo opcional | Corregir resultado oficial como proporción; fatalidad desconocida no equivale a false. |
| R4 | N=casos nuevos+antiguos aplicables; D=promedio trabajadores; ×100000 | Por 100.000, anual | PREVALENCE actual usa casos antes de corte/activos×100 | PENDIENTE; demo opcional | Reconocimiento, vigencia, deduplicación de casos, promedio histórico y factor correcto. |
| R5 | N=casos nuevos reconocidos; D=promedio trabajadores; ×100000 | Por 100.000, anual | INCIDENCE actual usa incident.date/activos×100 | PENDIENTE; demo opcional | recognizedAt, condición de caso nuevo, población promedio; fecha de captura no es reconocimiento. |
| R6 | N=días ausencia médica; D=días trabajo programados; ×100 | %, mensual | ABSENTEEISM incluye vacaciones/licencias y calendario | PENDIENTE; demo opcional | Clasificación médica, jornadas programadas, solapes y prorrateo mensual; excluir ausencias no médicas. |
| R7 | N=objetivos evaluables con meta alcanzada; D=evaluables; ×100 | %, período | GET /api/sst-objectives: goal, expectedValue, indicator, status; follow-up.progress | PARCIAL; demo opcional | Dirección, unidad, valor medido real y fecha comparable; progress/status declarado no equivale a meta alcanzada. |
| R8 | N=verificaciones EFICAZ; D=eficaces+no eficaces evaluables; ×100 | %, período | GET /api/investigations: efficacyStatus; traceability | PARCIAL; demo opcional | Historial normalizado de verificaciones NO_EFICAZ: el estado vuelve a REPORTADO; pendientes fuera del denominador. |
| R9 | N=mediciones COMPLIES; D=COMPLIES+DOES_NOT_COMPLY; ×100 | %, período | GET /api/environmental-measurements: kind, measurementDate, result | DERIVADO; excluye PROCEDURE, IN_EVALUATION aparte | Agregado oficial y snapshots de resultados/límites aplicados. |
| R10 | N=inspecciones COMPLIES; D=evaluadas incl. PARTIAL; ×100 | %, período | GET /api/inspections: action, date, result | DERIVADO; PARTIAL/DOES_NOT_COMPLY separados | Agregado oficial e historial de evaluación; no contar mantenimientos. |

### Reglas temporales adoptadas en el adaptador

- Período general: mes, trimestre, semestre, año o personalizado. Bimestres originales siguen conservados en informes históricos.
- R1/R2/R6 requieren mes y año en detalle; R3/R4/R5 requieren año. Un rango general incompatible devuelve NOT_APPLICABLE, no suma/promedia porcentajes.
- E2/E3/E9 usan vigencia anual. P1 usa fecha de evaluación y solo finalizadas/firmadas.
- P3/P4 usan fecha del evento y excluyen CANCELADA/INACTIVE; la fecha de evento no acredita cuándo fue finalizado: falta snapshot para reconstrucción histórica oficial.
- P6 define provisionalmente cohorte ACTIVE por `dueDate` dentro del rango; se muestra como avance registrado actual, no progreso oficial al cierre pasado. La definición de cohorte definitiva debe confirmarse con negocio.
- P7/R10 usan fecha de inspección y `action=INSPECTION`. R9 usa fecha de medición y `kind=MEASUREMENT`.
- E5/E7/E8 no reconstruyen estados históricos desde el estado actual. El pasado informa insuficiencia; un ejemplo independiente puede mostrar el flujo si demo está habilitada.
- Las consultas recorren toda la paginación; total desconocido, páginas incompletas o repetidas son error, no resultado parcial calculado.

## 5. Operaciones existentes que deben conservarse

| Método | Ruta | Situación |
|---|---|---|
| GET | /api/sst-indicators | Listado paginado de informes originales |
| GET | /api/sst-indicators/{id} | Detalle del snapshot original |
| POST | /api/sst-indicators/generate | Generación explícita de los seis indicadores originales |
| GET | /api/sst-indicators/{id}/export | PDF original, sin reinterpretar fórmula |

El frontend mantiene acceso a estos PDF y generación en una sección identificada como metodología existente. La vista ampliada consulta automáticamente fuentes con GET: abrir una pantalla no crea informes persistidos.

## 6. Operaciones ampliadas propuestas

Base `/api/sst-indicators/analytics`. Implementada por backend e integrada en frontend el 16 de diciembre de 2026. El controlador ampliado se registra antes de las rutas `/{id}` de informes originales.

| Método | Ruta | Parámetros / respuesta |
|---|---|---|
| GET | /analytics/definitions | Las 28 fichas, reglas, metas y permisos/fuentes disponibles |
| GET | /analytics/summary | Query de período; 28 resultados y conteos 9/9/10, sin promediar unidades distintas |
| GET | /analytics/categories/{category} | Misma query; resultados de categoría y disponibilidad |
| GET | /analytics/indicators/{code} | Resultado y ficha con período efectivo y suplementos |
| GET | /analytics/indicators/{code}/history | year o rango; cada punto con operandos/estado/fórmula |
| GET | /analytics/indicators/{code}/comparison | Períodos actual/anterior explícitos; solo observaciones comparables |
| GET | /analytics/export | PDF general; filtros, nulos y pendientes; sin mocks |
| GET | /analytics/categories/{category}/export | PDF de categoría |
| GET | /analytics/indicators/{code}/export | PDF individual con ficha, fórmula y serie |

Query común: `year` integer 2000..2100, `period` MONTHLY/QUARTER/SEMESTER/ANNUAL/CUSTOM, `periodValue` según período, `startDate/endDate` para CUSTOM, `asOf` opcional si existe soporte histórico. Un `asOf` no soportado no se ignora: informar INSUFFICIENT con el motivo. Rango inválido 422. No exigir al navegador numeradores o denominadores para obtener el resultado.

Categoría: enum structure/process/result. Código: enum del catálogo. Históricos: limitar/paginar períodos si el rango es grande. Comparaciones requieren misma empresa, unidad y versión metodológica; si cambian fórmula, cohortes o base no comparar como si fueran homogéneas.

Respuesta resumen: `{ company, requestedPeriod, calculatedAt, categories: [{ id, total, calculated, insufficient, noRecords, error }], indicators: IndicatorResult[] }`. No sumar los valores monetarios, conteos, tasas y porcentajes para crear un supuesto porcentaje global de cumplimiento.

Las descargas nuevas deben ser PDF legible con empresa, período solicitado/efectivo, origen, estado, fórmula, insumos, fecha, versión y faltantes. Un PDF de consulta no implica cierre/firma. Si se requiere persistir un informe de las 28 fichas, publicar una operación versionada separada, sin cambiar los originales y con transacción/snapshot completo.

El frontend actual ofrece PDF general, por categoría e individual **de consulta** con los valores reales disponibles; excluye DEMO y conserva los faltantes. Si no hay resultados reales, la descarga queda inhabilitada. El PDF backend completo con histórico queda pendiente de las rutas propuestas.

## 7. Datos adicionales prioritarios

| Dato | Fuente requerida y validación | Temporalidad / dependencias |
|---|---|---|
| Población mensual | Snapshot por empresa/mes; número trabajadores, criterio de inclusión, responsable y versión; >=0 | R1/R2; no usar activos actuales. Backfill sin evidencia queda faltante. |
| Promedio trabajadores | Serie mensual autorizada y fórmula del promedio versionada; cobertura completa del año | R4/R5; no promediar solo meses disponibles como si fuera año completo. |
| Días cargados | Evento laboral, días aplicables, regla/tabla versionada, fecha y trazabilidad | R2; no estimar por tipo de lesión sin fuente validada. |
| Días programados | Calendario/jornada efectiva por trabajador y mes, vínculos y días realmente programados | R6; no sustituir con días calendario o una constante 30. |
| Ausencias médicas | Clasificación clínica/administrativa autorizada, fechas y número de días; agregados sin historia clínica | R6; excluir no médicas, resolver solapes y ausencias que cruzan meses sin duplicar días. |
| Enfermedad reconocida | ID de caso, reconocimiento, condición nuevo/antiguo, inicio/fin de aplicabilidad y vínculo laboral | R4/R5; deduplicar, no usar creación del incidente como reconocimiento. |
| Ejecución de plan | Estado, fecha, programación, soporte y aprobación del universo | P2; evidencia de firma aprueba, no ejecuta. |
| Meta medible | Unidad, dirección, valor esperado, valor medido, fecha y validez de medición | R7; un porcentaje de avance digitado no es el resultado de la meta. |
| Versiones estructurales | Vigencias de política, designación, comité, plan emergencias y matriz | E1/E4/E5/E6/E7/P9; reconstruir corte desde eventos/snapshots, no updatedAt genérico. |
| Verificaciones | Evento, resultado EFICAZ/NO_EFICAZ, fecha, revisor y relación con la evidencia evaluada | P8/R8; conservar rondas fallidas aunque el estado vuelva a reportado. |
| Presupuesto/plan aprobados | Aprobación formal de versión y su documento; actividades incluidas y recursos | E3/E9; conservar aprobación parcial como complemento separado. |
| Avance ACPM al corte | Follow-ups fechados y evidencia de cierre; no inferir cerrada por 100% | P6 y distribución de estados; definir cohorte y vencimiento. |

Los cálculos normativos deben ser validados por backend/negocio con las fichas antes de considerarlos oficiales. Este contrato de integración no certifica cumplimiento jurídico.

## 8. Ejemplos de estados límite

### Cero real válido

```json
{ "code": "P7", "value": 0, "numerator": 0, "denominator": 2, "factor": 100, "origin": "DERIVED", "status": "CALCULATED", "missing": [] }
```

### Denominador cero

```json
{ "code": "P4", "value": null, "numerator": 0, "denominator": 0, "factor": 100, "origin": "NONE", "status": "INSUFFICIENT", "missing": ["No hay asignaciones válidas que permitan calcular asistencia."] }
```

### Fuente incompleta

```json
{ "code": "R1", "value": null, "numerator": null, "denominator": null, "factor": 100, "origin": "NONE", "status": "INSUFFICIENT", "missing": ["Falta población laboral histórica del mes seleccionado."] }
```

### Acceso denegado

```json
{ "ok": false, "message": "No tienes autorización para consultar estos indicadores.", "data": null, "errors": [{ "code": "FORBIDDEN", "message": "Acceso no autorizado." }], "meta": { "statusCode": 403 } }
```

Una fuente sin registros devuelve NO_RECORDS y null, no error ni demo. Existencia negativa puede devolver 0 solo cuando se ha podido evaluar un universo completo y definido. Un error 500/403 nunca activa fixtures.

## 9. Mocks y condiciones para retirarlos

Los fixtures están centralizados en `lib/sst-indicators/model.ts`, función `demoIndicator`, con el mismo modelo que consume la interfaz. Son deterministas según código/período; no mezclan numeradores oficiales con denominadores simulados. Una cifra principal simulada puede acompañarse de suplementos reales, pero su origen se identifica por separado.

- Habilitación explícita en desarrollo mediante el control Demostración, o en demo autorizada compilando con `NEXT_PUBLIC_SST_INDICATORS_DEMO=true`. Por defecto apagados; sin permiso de demo en producción no se muestra el control.
- Solo capacidades INSUFFICIENT/PENDING_CONFIGURATION; no NO_RECORDS, ERROR, FORBIDDEN, NOT_APPLICABLE, ni denominador cero.
- Se simulan los resultados principales de E1/E3/E4/E6/E9/P2/P5/P8/P9/R1..R8 cuando falta capacidad; E5/E7/E8 solo ante el faltante histórico. Si una fuente real de una ficha está vacía, no se simula.
- Una respuesta con campos incompletos puede mostrar insuficiencia; backend debe especificar qué campos son siempre obligatorios.
- Series calculadas al abrir detalle usan el origen por punto. Si son demo, se presentan en línea discontinua y etiqueta propia. Nunca rellenar huecos reales con una línea oficial.
- Excluir DEMO de conteos de resultados reales, agregados y PDF. No persistirlos en endpoints de informes.
- Retirar cada fixture cuando su indicador disponga del agregado oficial compatible y sus datos históricos sean suficientes. La matriz de sección 4 identifica el campo/cambio exacto y cada código afectado.
- No retirar la validación de fórmula solo porque el backend devuelva un número no nulo.

## 10. Seguridad, rendimiento y errores

- Conservar código de módulo, ruta y permisos SST existentes. El agregado backend debe autorizar consulta/descarga y empresa de sesión; no recibir una empresa arbitraria como autorización.
- El adaptador actual consulta solo fuentes cuyo módulo está autorizado, y el backend confirma permisos propios. Donde falta permiso muestra FORBIDDEN, no un ejemplo de la empresa.
- Todas las lecturas son privadas, sin caché compartida. Cancelar consultas y descartar datos de empresa/sesión anterior al cambiar contexto.
- Los GET nuevos no crean snapshots persistidos sin una acción explícita de generación.
- El agregado debe evitar descargar empleados/asistentes y N consultas por capacitación. Actualmente frontend proyecta solo estados de asistencia para calcular; la API futura debe devolver totales agregados.
- Preservar trazabilidad de fuentes/versiones sin exponer documentos sensibles en la respuesta de indicadores.
- Envoltorio existente `{ ok, message, data, errors, meta }`; 401 sesión, 403 permiso, 404 código/reporte no autorizado sin revelar tenant, 422 rango/regla inválida, 409 conflicto si hay generación persistida, 503 fuente indisponible.
- Si un resumen tiene una fuente fallida, puede devolver estado por ficha sin falsear el resto. No convertir errores en 0.

## 11. Verificación y entrega

- Conteo 9/9/10, navegación interna y retorno conservando período/filtros.
- Pruebas de proporciones reales P3/P4/P7/R9/R10, evaluación finalizada P1 y aprobación distinta de ejecución.
- Cero válido, null por denominador cero, sin registros, error y permiso denegado.
- Empresa cruzada rechazada, paginación completa y registros repetidos detectados.
- Mismo faltante con demo activa/inactiva, fixtures deterministas y exclusión de PDF.
- Histórico con operandos propios por período, huecos explícitos y sin promedio de porcentajes.
- Pruebas de escritorio/móvil y PDFs de consulta; preservar informes originales.

Backend debe entregar Swagger/DTO, ejemplos y pruebas para las rutas propuestas, migraciones/backfill de poblaciones/campos faltantes y versión metodológica. La interfaz se conectará desde el adaptador sin crear módulos ni reescribir las vistas.

Verificación realizada en esta entrega: pruebas de lógica, navegación y seguridad aprobadas; prueba de navegador con API interceptada aprobada (28 fichas, categorías/detalle, cero real, demo on/off, PDF, error de fuente y viewport móvil). PDF de consulta inspeccionado, sin fixtures. No se escribieron datos en el backend real.

Limitaciones del repositorio al verificar: `npm run lint` no puede ejecutarse porque ESLint no está instalado. `next build` con Turbopack falla por un puerto interno del compilador; con Webpack compila el código, pero el typecheck global falla por exportaciones de páginas ya existentes `JobsManager` y `WorkAreasManager` en Cargos/Áreas de trabajo, fuera del alcance de Indicadores. No se cambió esos módulos ni se desactivó el control de tipos.

Referencias de implementación: `lib/sst-indicators/{catalog,model,adapter,export}.ts`, `components/dashboard/sst-indicator-detail.tsx`, `app/dashboard/sst-indicators/page.tsx`, `services/sstIndicatorsService.ts` y `tests/sst-indicators.test.cjs`.

## 12. Integracion real del 16 de diciembre de 2026

### Conectado en frontend

- Catalogo remoto de 28 fichas y distribucion 9/9/10, con comprobacion de codigo, categoria, factor, direccion, periodicidad y version metodologica por resultado. Las metas nulas del servidor no se sustituyen por metas locales.
- Resumen y categorias desde los GET ampliados; detalle con ficha devuelta por backend, operandos, origen, faltantes, completitud y version.
- Historico desde `/history`, conservando cero real y valores nulos; no se rellenan huecos. Comparacion desde `/comparison` con periodos actual y anterior explicitos, sin restar observaciones localmente ni omitir periodos faltantes.
- PDF general, por categoria e individual: se conserva la autorizacion de los exportadores backend y los datos se vuelven a consultar en la API. El contenido gerencial se maqueta en frontend; el encabezado/pie corporativos se aplican sin modificar su plantilla compartida. El PDF de las 28 fichas no sustituye los informes originales de seis calculos.
- Informes originales: consulta, generacion explicita y descarga conservadas en su seccion previa. Abrir las vistas ampliadas no crea informes persistidos.
- Retirados control de demostracion, fixtures de ejecucion, consultas directas a fuentes y funciones de calculo/demostracion del navegador. `lib/sst-indicators/export.ts` se elimino al sustituirse por exportaciones remotas. Los fixtures de `tests/` solo sirven para pruebas aisladas.
- Cancelacion al cambiar filtros/empresa/sesion y descarte de respuestas anteriores. Respuestas de otra empresa, periodos incorrectos, catalogos incompletos, duplicados y versiones incompatibles se rechazan sin fallback.
- Las consultas se envian como `CUSTOM` con fechas calendario explicitas calculadas a partir del filtro elegido; el backend aplica la regla temporal real de cada ficha. No se envian companyId, operandos ni resultados como datos confiables.

### Limitaciones que siguen en el backend

El catalogo revisado clasifica las capacidades asi; esto no significa que todas produzcan resultado en todas las empresas o periodos:

| Disponibilidad | Codigos | Cantidad |
|---|---|---:|
| DERIVED | E2, E5, E7, E8, P1, P3, P4, P6, P7, R8, R9, R10 | 12 |
| PARTIAL | E1, E3, E4, E6, E9, P5, P8, P9, R7 | 9 |
| PENDING | P2, R1, R2, R3, R4, R5, R6 | 7 |

`PARTIAL` devuelve insuficiencia y, cuando existen, complementos reales. `PENDING` devuelve pendiente de configuracion/capacidad, no un resultado calculado. Para completar estas 16 fichas deben resolverse las fuentes, reglas y snapshots descritos en las secciones 4 y 7; no basta con publicar un endpoint ni cambiar la etiqueta de disponibilidad.

El servicio tambien indica que no puede reconstruir cortes `asOf` pasados sin snapshots, y mantiene restricciones temporales por mes/ano/corte. El frontend muestra el motivo en vez de inventar una serie. Todas las metas del catalogo revisado son null: no se muestra cumplimiento contra una meta inventada.

### Verificacion

- Nueve rutas ampliadas confirmadas en Swagger local y compatibilidad de las 28 definiciones contrastada con el codigo backend, solo en lectura.
- Pruebas unitarias del adaptador: catalogo, nulos/cero, empresa, periodos, metodologia, historicos, tres rutas de PDF y errores sin mocks.
- Navegador escritorio/movil con respuestas aisladas: 28 fichas, categorias, detalle, historico, comparacion, tres descargas PDF, errores y rechazo de empresa ajena. Sin consultas a fuentes personales ni escrituras en backend.
- TypeScript mantiene los dos errores preexistentes de exportaciones `JobsManager`/`WorkAreasManager`; no se desactivo el control de tipos.

No se modifico el backend, no se crearon datos reales y esta verificacion no certifica datos, PDFs ni disponibilidad del despliegue de produccion. Las pruebas de navegador utilizan fixtures exclusivos de tests, nunca un fallback en el aplicativo.

### Presentacion gerencial del PDF

- Contenido en `lib/sst-indicators/report-pdf.ts`: resumen ejecutivo, tablas por categoria y metodos de calculo con formulas, operandos y metas disponibles. Solo se exportan resultados CALCULATED finitos con origen API o DERIVED; cero es un resultado valido. Las fichas sin resultado se omiten y no se genera un PDF vacio.
- El documento no muestra estados pendientes, faltantes, etiquetas del backend, completitud, versiones de formula ni marcas temporales tecnicas. Los insumos, metas y complementos nulos se omiten. El aplicativo conserva estos estados para gestionarlos; no se altera la respuesta del servidor ni se inventan valores. Una nota delimita el alcance del informe a los indicadores reportados, sin afirmar cobertura completa del catalogo.
- Tipografia serif de 12 puntos para lectura, jerarquia de titulos, tablas sin cuadriculas verticales, tablas/figuras numeradas, titulos en cursiva y notas de fuente. Criterios de presentacion APA adaptados al documento corporativo, no certificacion de cumplimiento academico estricto. Referencias: https://apastyle.apa.org/style-grammar-guidelines/paper-format/font y https://apastyle.apa.org/style-grammar-guidelines/tables-figures .
- Figuras vectoriales: cantidad de indicadores reportados por categoria, barras de resultados con unidad porcentual e historico individual con huecos donde falten valores. Las tablas historicas omiten registros sin resultado. No se suman unidades distintas ni se confunde disponibilidad con cumplimiento. Los colores no atribuyen un semaforo sin meta configurada.
- Se reutiliza `applySafeCloudCorporateTemplate` mediante la descarga existente: no se editaron encabezados, pies, logos ni numeracion corporativa. El cuerpo fuente se dimensiona para mantener escala 1:1 dentro del area reservada.
- El endpoint de exportacion backend se consulta primero: si niega el permiso o falla, no se genera una alternativa que eluda la autorizacion. La generacion de contenido no persiste informes ni altera resultados.
- Pruebas de PDF con unidades mixtas, cero/nulos, historico interrumpido, texto extenso y saltos de pagina; revision de paginas renderizadas de las tres descargas. Las muestras utilizan datos exclusivos de pruebas, no cifras del cliente.
