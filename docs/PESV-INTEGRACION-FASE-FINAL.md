# PESV: integración de la fase final

Verificación: Swagger local y código backend disponible el 18 de noviembre de 2026. No se escribieron datos reales durante las pruebas.

## Recursos conectados

| Código | Recursos bajo /api/pesv |
|---|---|
| PESV_JOURNEYS | journeys/journey-procedures, journeys/journeys |
| PESV_VEHICLE_INSPECTIONS | vehicle-inspections/inspection-procedures, vehicle-profiles, vehicle-inspections, vehicle-maintenance |
| PESV_CHANGE_CONTRACTORS | change-contractors/change-procedures, changes, contractors, contractor-checks |
| PESV_DOCUMENT_RETENTION | document-retention/archive-procedures, archive-records, archive-reviews |
| PESV_STATISTICS | statistics/statistical-events, statistical-analyses, loss-matrices |
| PESV_AUDITS | audits/audit-procedures, audits, audit-findings |
| PESV_INDICATORS | indicators/protocol, sheets, measurements, csv-reviews, annual-reports |

Las pantallas y acciones existentes se conservan. No usan registros de demostración ni persistencia local. Cada hijo exige su código habilitado; no se habilitan los hijos por tener el padre PESV.

- CRUD con control de concurrencia: `recordVersion` en los módulos generales; `version` en las entidades de Indicadores. La versión documental visible sigue siendo independiente.
- Carga multipart posterior al alta, tipología específica de cada módulo, evidencia de registros hijos por `targetId`, preview y descarga autenticados.
- Se traducen las claves de las listas de chequeo sin cambiar los campos visibles. Por ejemplo, `check_registration` se envía como `check_transitLicense`.
- Los cálculos y snapshots de Estadísticas llegan del servidor; los campos calculados no se envían como datos editables.
- El inventario de Archivo consulta las fuentes remotas habilitadas. No incorpora archivos de mocks antiguos.

## Indicadores: reverificación e integración

Reverificado el 9 de diciembre de 2026 mediante lectura del código backend disponible y pruebas aisladas del frontend. El backend no se modificó ni se crearon datos reales. Esta verificación no certifica el despliegue ni la migración de la base de producción.

- Las **14 definiciones** son compatibles en fórmula, frecuencia, nivel y pérdida. Se comprueba también el significado mediante nombre y descripción. RSVI aún se titula "intervenidos", aunque su descripción y fórmula ya representan la diferencia de riesgos identificados; conviene corregir ese nombre en backend.
- Evidencias del protocolo conectadas a `/api/pesv/indicators/protocol/:id/documents`, usando el UUID persistido y el tipo `PESV_INDICATOR_EVIDENCE`. Sin protocolo guardado no se intenta cargar un archivo.
- Nuevos reportes enviados explícitamente como `DRAFT`. Se muestra `reportVersion` del servidor, separada de `version` para concurrencia. Cada nueva versión usa POST, no reemplaza la anterior.
- Se prefieren los snapshots completos de ficha/definición, mediciones y revisiones que entrega el servidor. Los reportes nuevos ya no duplican mediciones y revisiones en filas JSON `SNAPSHOT`; se conserva lectura de registros anteriores.
- Se muestran las fuentes/cortes pendientes identificados por el backend. Antes de presentar se consulta la versión vigente, se solicita el cierre si está en borrador y se presenta con la versión posterior al cierre. Si el cierre falla, no se envía la presentación.
- Las consultas y evidencias se recargan al cambiar de sesión/empresa; una respuesta de la sesión anterior no sustituye el estado actual.

**No se deben guardar mediciones con definiciones distintas a las que ve el usuario.** Se mantiene la validación de compatibilidad y no se reinterpretan registros históricos con fórmulas nuevas.

### Anomalías que debe revisar backend

1. **Fichas sin actividades específicas:** `workActivityIds` mantiene `ArrayMinSize(1)`. La pantalla permite no vincular actividades; confirmar si debe admitirse `[]`. El frontend informa la exigencia, sin inventar asociaciones.
2. **Borradores incompletos:** las observaciones de cada paso mantienen `IsNotEmpty`, también para `DRAFT`. El frontend informa exactamente qué pasos faltan antes de enviar. No completa comentarios ficticios para superar la validación.
3. **Presentación definitiva:** `addPresentation` no exige explícitamente estado `CLOSED`, los 24 pasos válidos ni los soportes de auditoría, firma y radicación, y no impide múltiples presentaciones. El frontend conserva sus controles, pero el backend debe hacerlos cumplir también; no es suficiente depender del navegador.
4. **PDF anual:** el exportador sigue imprimiendo `rows.value` literalmente, incluidos JSON. Se conserva el PDF legible del frontend, generado con datos remotos, no mocks. No sustituirlo por el exportador hasta interpretar estructuradamente las secciones.
5. **Objetivos y programas históricos:** no tienen snapshot nativo completo en el reporte. Se conserva su copia real en `RELATED_RECORDS` hasta formalizar esos campos. No son datos simulados.
6. **Registros previos:** verificar la migración de mediciones creadas con las definiciones antiguas. El frontend no las convierte automáticamente ni altera sus resultados históricos.

### Retiro de datos locales en Indicadores

- Se eliminaron el generador de mediciones de demostración, el protocolo precargado y los lectores locales de reportes e inventarios.
- Las sugerencias de variables requieren fuentes remotas explícitas; no existe alternativa que consulte datos guardados en el navegador.
- El reporte anual toma copias independientes de los registros remotos para conservar el corte histórico. El ID y la fecha de creación definitivos los devuelve el backend.
- Se conservaron las pantallas, botones, acciones, fórmulas y PDFs existentes. Las limitaciones documentadas no se suplen con registros ficticios ni archivos locales.

## Adaptaciones reversibles de datos existentes

Estas adaptaciones usan campos admitidos por los DTO; no crean almacenamiento local:

- `measurementProtocol` contiene JSON versionado `{ safecloudProtocol: 1, fields }` con los campos del formulario de protocolo. Un texto plano previo se presenta en Recolección sin perderlo.
- `sourceDetails` conserva su texto y una sección delimitada de snapshot de ficha para compatibilidad. Tiene prioridad la ficha histórica completa del backend. Si una medición antigua no tiene snapshot y la ficha cambió, se informa el problema en lugar de mostrar otra versión como si fuera la original.
- Las secciones nuevas del reporte anual se guardan en `rows`: ORGANIZATION, fleet, actors, contractors, fines y RELATED_RECORDS. Se mantiene lectura de SNAPSHOT para reportes anteriores. `value` contiene texto, números o JSON serializado según la sección; los 24 pasos se envían en `steps`.
- La finalidad de soportes AUDIT/SIGNED/RECEIPT se conserva en `description` con prefijo `SafeCloud:purpose:`. No se envían esas palabras como UUID en `targetId`.
- La evidencia de verificación de Auditoría usa un `targetId` de seguimiento real y `description` con la huella SHA-256 de seguimiento, resultado, evaluador, fecha y observaciones. No se reutiliza para verificar otro seguimiento o una conclusión modificada. Una nueva ejecución reinicia la verificación mediante la API y conserva el historial.
- El corte de inventario de Archivo se conserva como sección delimitada de `findings`, dado que el DTO no tiene `inventorySnapshot`.

Se recomienda formalizar estos snapshots y finalidades como propiedades del contrato backend para que otros clientes y el PDF del servidor los interpreten de igual forma.

## Verificación

- Contratos de los 19 tipos de registros generales: campos requeridos, nombres admitidos y versiones.
- Lectura de checklists anidados, asociaciones documentales y rechazo previo de definiciones de indicador incompatibles.
- Pruebas de navegación por permisos y ausencia de dependencia de mocks en Indicadores.
- Pruebas de escritorio/móvil con respuestas de API aisladas, sin altas en la base real.
