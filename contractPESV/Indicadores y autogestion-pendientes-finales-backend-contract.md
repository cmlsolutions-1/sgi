# Indicadores y autogestión PESV: pendientes finales del backend

Fecha de revisión: 9 de diciembre de 2026.
Módulo padre: `PESV`. Módulo hijo: `PESV_INDICATORS`.

## Propósito

Completar los pendientes encontrados después de integrar las correcciones del backend. Este documento es una entrega nueva y acotada; no solicita reconstruir el módulo ni cambiar sus formularios, botones o acciones.

Complementa [el contrato base](./Indicadores%20y%20autogesti%C3%B3n.md) y actualiza los pendientes de [la entrega anterior](./Indicadores%20y%20autogestion-ajustes-backend-contract.md). Para los puntos aquí tratados, esta revisión sustituye el diagnóstico de pendientes del 25 de noviembre. No modifica otros contratos PESV.

La revisión se realizó leyendo el código backend disponible y consultando las rutas del Swagger local. Las pruebas del frontend utilizaron respuestas aisladas, sin escribir en la base real. No se modificó el backend. La revisión no certifica migraciones ni el despliegue de producción.

## 1. Lo corregido: conservar

- Las 14 definiciones ya coinciden en fórmula, frecuencia, niveles y separación por pérdida con lo esperado por el frontend.
- Existen los endpoints documentales de `/api/pesv/indicators/protocol/{id}/documents` y el tipo `PESV_INDICATOR_EVIDENCE`.
- Se admiten múltiples versiones por empresa y año, con `reportVersion` independiente de `version` para concurrencia.
- Se admiten reportes `DRAFT`, incluido el año en curso. Un año en curso no puede cerrarse.
- Se entregan snapshots completos de fichas, definiciones, mediciones y revisiones, junto con información de completitud.

Estos puntos no deben volver a implementarse ni sustituirse por información simulada. Mantener sus rutas y compatibilidad.

## 2. Fichas sin actividad específica

### Hallazgo

`CreatePesvIndicatorSheetDto.workActivityIds` conserva `ArrayMinSize(1)`. El formulario permite no seleccionar una actividad específica; algunos indicadores usan fuentes agregadas de toda la organización.

### Cambio requerido

- Conservar `workActivityIds` como arreglo de UUID, pero admitir `[]`.
- Aplicar la misma regla en creación y actualización.
- Si existen IDs, validar pertenencia a la empresa y asociación válida con el año del registro.
- No crear actividades ficticias ni asignar automáticamente la primera actividad disponible.
- Devolver `[]` en listado, detalle y snapshot cuando no exista vínculo específico.
- No eliminar la obligatoriedad de fuente, confiabilidad, responsable, línea base ni meta.

Ejemplo válido para el campo:

```json
{
  "workActivityIds": []
}
```

**Aceptación:** crear y actualizar una ficha sin actividades funciona; un UUID de otra empresa sigue siendo rechazado.

## 3. Borradores realmente incompletos

### Hallazgo

Las observaciones de los pasos mantienen `IsNotEmpty` incluso para `DRAFT`; esto impide guardar un borrador con pasos todavía sin evaluar. Actualmente el frontend informa qué pasos están incompletos, sin inventar comentarios.

### Cambio requerido

- En POST y PUT, resolver el estado efectivo antes de aplicar validaciones de completitud.
- Para `DRAFT`, admitir pasos con estado `Sin evaluar` y `observations: ""`.
- Permitir que el resumen de pasos aún sea parcial o vacío mientras sea borrador; mantener número de paso válido, ausencia de duplicados y tipos correctos.
- No exigir mediciones o revisiones futuras para guardar un borrador del año en curso.
- Mantener las validaciones de seguridad, año, nivel, empresa, tamaños máximos y concurrencia.
- Devolver `sourceSnapshot.completeness` y faltantes descriptivos; nunca convertir ausencias en ceros o inventar soportes.
- Aplicar validaciones estrictas al cerrar/presentar, no al guardar un borrador.

Fragmento esperado:

```json
{
  "status": "DRAFT",
  "steps": [
    { "step": "1", "status": "Sin evaluar", "observations": "" }
  ]
}
```

**Aceptación:** se guarda y recupera un borrador incompleto sin textos de relleno. El mismo contenido no puede convertirse en reporte definitivo.

## 4. Cierre y presentación validados en servidor

### Hallazgo

`addPresentation` comprueba existencia, estado no archivado/sustituido, versión y fecha, pero no exige explícitamente `CLOSED`, los 24 pasos válidos ni todos los soportes y tampoco impide varias presentaciones del mismo reporte.

El frontend tiene controles, pero no son una frontera de seguridad. Las reglas deben cumplirse también ante solicitudes HTTP directas.

### Rutas existentes que se deben completar

- `PUT /api/pesv/indicators/annual-reports/{id}` con `status: CLOSED`.
- `POST /api/pesv/indicators/annual-reports/{id}/presentations`.

No se exige crear nuevas rutas para resolver estas validaciones.

### Al cerrar

- Exigir año finalizado según fecha calendario de `America/Bogota`.
- Exigir exactamente los 24 pasos, sin duplicados ni pendientes de evaluación, con observaciones; los `No aplica` requieren justificación coherente con el nivel.
- Validar los campos e inventarios del reporte; admitir filas explícitas con cantidad cero cuando realmente no existan casos.
- Validar objetivos y programas del año reportado y del siguiente, conforme al contrato base y su aplicabilidad. Una ausencia debe informarse, no sustituirse por datos ficticios.
- Validar todos los cortes y pérdidas aplicables, las revisiones trimestrales con soporte y el informe de auditoría interna.
- Comprobar estas condiciones sobre la versión/corte que se va a cerrar, no sobre datos de otra empresa o una versión distinta.

### Al registrar presentación

- Exigir reporte `CLOSED` y consistente con las validaciones de cierre.
- Exigir informe de auditoría, documento firmado y soporte de radicación asociados al reporte y versión correctos.
- Exigir fecha válida no futura, autoridad y referencia de radicación.
- Impedir una segunda presentación del mismo reporte mediante control transaccional. Una corrección usa una nueva versión del reporte, conservando la anterior.
- Validar `version` de concurrencia y devolver la nueva versión en la lectura posterior.
- Una operación rechazada no debe crear presentación, cambiar estado ni dejar registros parciales.

### Identificación de soportes

Actualmente el frontend identifica la finalidad en `description`, con `SafeCloud:purpose:AUDIT`, `SafeCloud:purpose:SIGNED` y `SafeCloud:purpose:RECEIPT`.

El backend debe interpretar esta compatibilidad mientras no se acuerde un campo formal. Propuesta aditiva: `purpose: AUDIT | SIGNED | RECEIPT` en metadatos de documento. No confundir estas finalidades con UUID de `targetId` ni con el tipo documental del recurso.

**Aceptación:** llamadas directas no pueden presentar un borrador, un reporte incompleto, uno sin soportes, uno de otra empresa o uno ya presentado. El cierre rechazado no permite continuar con presentación.

## 5. Preservar el contenido que se firma

### Riesgo adicional observado

La transición a `CLOSED` vuelve a generar `sourceSnapshot`. Si el PDF se descargó y firmó antes, cambios en las fuentes entre la descarga y el cierre pueden hacer que el reporte cerrado ya no corresponda al documento firmado.

### Resultado requerido

- La versión descargada para firma, el documento firmado, el snapshot definitivo y la presentación deben referirse al mismo contenido.
- No reemplazar silenciosamente un snapshot firmado por datos actuales durante el cierre o presentación.
- Conservar un identificador de corte o huella del contenido; no usar únicamente la versión de concurrencia, porque adjuntar documentos también puede modificarla.
- Si las fuentes cambian y se desea incorporarlas, generar una nueva versión/corte y exigir nuevamente su firma.
- Al detectar firma de otro corte, rechazar la presentación con una explicación clara.

El mecanismo concreto de huella es una propuesta a formalizar en Swagger. Debe resolverlo el backend sin exigir al cliente reconstruir historial desde datos vivos.

**Aceptación:** modificar una fuente después de descargar el reporte no cambia el contenido de esa versión ni permite presentar una firma asociada a otro corte.

## 6. Snapshots nativos de objetivos y programas

### Hallazgo

El reporte no entrega un snapshot nativo completo de objetivos/programas del año y del siguiente. El frontend conserva datos reales en `rows` de categoría `RELATED_RECORDS`, serializados como JSON. No son mocks, pero otros consumidores no disponen de un contrato estructurado para interpretarlos.

### Cambio requerido

Formalizar, de manera aditiva, estas colecciones dentro de `sourceSnapshot`:

```json
{
  "objectives": [],
  "nextObjectives": [],
  "programs": [],
  "nextPrograms": []
}
```

Cada registro debe conservar ID, año, versión, contenido necesario para el informe y asociaciones relevantes; incluir actividades, presupuestos y seguimiento cuando formen parte del reporte. Capturarlos desde fuentes reales de la empresa y mantenerlos estables para esa versión.

Mantener lectura de `RELATED_RECORDS` para reportes previos. No borrar esas filas ni retirar la compatibilidad hasta migrar y coordinar el cambio con frontend. Si una fuente no está disponible, devolver la ausencia y su motivo.

**Aceptación:** modificar o archivar un objetivo/programa después no modifica el reporte histórico, y su contenido puede recuperarse sin consultar el registro vivo.

## 7. Exportación PDF legible

### Hallazgo

`GET /api/pesv/indicators/annual-reports/{id}/export` imprime valores de `rows` literalmente, incluidos JSON internos. Por ello el frontend conserva su PDF legible generado a partir de datos remotos.

### Cambio requerido

- Interpretar las secciones y renderizar inventarios, objetivos, programas, mediciones, revisiones y los 24 pasos con títulos y tablas legibles.
- Incluir empresa, año, `reportVersion`, estado real, corte, pendientes si es borrador y sección de firma.
- Mantener paginación, saltos de página, encabezados de tabla y texto dentro de los márgenes.
- Incluir la relación de soportes sin revelar URLs públicas ni credenciales.
- Usar el snapshot de esa versión; nunca regenerar un informe histórico con fuentes actuales.
- No imprimir JSON crudo, `[object Object]` ni campos internos de implementación.
- Mantener descarga autenticada y aislamiento por empresa.

**Aceptación:** exportar un reporte con todas las secciones produce un PDF legible, completo y consistente con su corte. No sustituir el PDF actual del frontend hasta verificar esta equivalencia.

## 8. Catálogo y registros históricos

- Corregir el nombre de `RSVI`: aún dice "intervenidos", pero su descripción y fórmula representan la variación de riesgos identificados. No modificar la fórmula corregida para hacerla coincidir con el nombre anterior.
- Auditar mediciones persistidas antes de alinear las definiciones: identificar cuáles usaron otro significado, frecuencia, fórmula o pérdida.
- No recalcular silenciosamente esos registros ni asignarles una definición nueva como si hubiera sido la original.
- Conservar el historial y su definición capturada. Si se requiere corregir, utilizar rectificación/migración explícita con trazabilidad, sin inventar operandos faltantes.
- Entregar resultado de la migración: registros compatibles, pendientes y acciones necesarias para el usuario.

**Aceptación:** una medición histórica no cambia de significado tras actualizar el catálogo. Los registros que no puedan interpretarse se identifican expresamente.

## 9. Entrega esperada y pruebas

Todos los endpoints conservan JWT Bearer, permisos del módulo, aislamiento por empresa y el envelope estándar de SafeCloud. No confiar en permisos, snapshots o metadatos de documentos enviados por el cliente sin validarlos.

Entregar:

1. Swagger actualizado con DTO de borrador/cierre, colecciones históricas y finalidad documental acordada.
2. Ejemplos reales de ficha sin actividades, borrador incompleto, cierre válido y presentación válida.
3. Pruebas de rechazo de estado, soportes, empresa, duplicidad, fechas y concurrencia; códigos consistentes, por ejemplo 422 para incompletitud y 409 para conflictos.
4. Prueba transaccional de dos solicitudes simultáneas de presentación: solo una debe persistir.
5. PDF de prueba con todas las secciones y varias páginas.
6. Confirmación de migraciones y compatibilidad con reportes y mediciones anteriores.

El frontend ya está conectado sin fallback a mocks. Los ajustes aditivos de contrato deben notificarse antes de retirar compatibilidades para terminar su adaptación sin rediseñar la interfaz.
