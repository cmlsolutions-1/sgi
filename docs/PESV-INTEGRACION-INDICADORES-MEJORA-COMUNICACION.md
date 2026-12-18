# PESV: Indicadores, Mejora continua y Comunicacion

Revision: 17 de diciembre de 2026. Cambios exclusivamente en frontend.

## Integracion

- `PESV_IMPROVEMENT`: CRUD en `/api/pesv/improvement/acpm`, catalogos, detalle con entradas e historial, documentos y exportacion. Los formularios y acciones existentes se conservan. El consecutivo que genera el formulario se envia al crear, como exige el DTO; al editar se envia `version`.
- `PESV_COMMUNICATIONS`: mecanismos, comunicaciones trimestrales y participacion/respuestas en `/api/pesv/communications/{mechanisms|communications|feedback}`. Catalogos reales, trimestre numerico, control de version y evidencias despues de crear. Las entradas se leen del detalle: el servidor no publica GET `/entries` para estos recursos.
- Ambos dejan de leer o escribir los registros mock del navegador. No se migran ejemplos locales a la empresa ni se usan ante errores de API. Los helpers antiguos compartidos no se ejecutan para estos modulos.
- Navegacion y vista general PESV incluyen estos dos codigos solo si los entrega el backend a la sesion. El inventario documental remoto usa los nuevos recursos.
- Se conservan etiquetas y reglas visibles de documentacion: Formato generado/con soporte, Documentado/Pendiente de evidencia y estados de respuesta. No se reemplazan por estados genericos con otro significado.

## Indicadores y autogestion

La conexion ya existia. Esta entrega adapta las correcciones del contrato final:

- Fichas con `workActivityIds: []`, sin inventar relaciones.
- Reportes DRAFT con pasos sin evaluar y observaciones vacias. Las demas validaciones del formulario se mantienen.
- Prioridad para snapshots nativos de objetivos/programas del reporte, incluidos los del siguiente ano y presupuestos de actividades. Lectura compatible de `RELATED_RECORDS` cuando no existe snapshot nativo.
- Lectura de finalidad documental mediante `purpose` o prefijo `SafeCloud:purpose:` delimitado, aunque el servidor agregue identificador de reporte, version y corte.
- Descarga anual mediante `/api/pesv/indicators/annual-reports/{id}/export`: conserva el corte que el backend exige al recibir la firma. El boton no cambia; no se sustituye por un PDF local de otro corte.
- Al cargar radicacion, se consulta la version y se solicita CLOSED si sigue DRAFT. Solo se envia el archivo si el cierre es aceptado. Esto conserva la secuencia visible de firma, radicacion y presentacion, sin agregar botones. Si el archivo falla despues del cierre, el usuario puede reintentar su carga en CLOSED.
- `SIGNED` requiere PDF; no se inventan ni se insertan huellas en archivos firmados para superar una validacion.

## Anomalia pendiente del backend: firma escaneada

En `PesvIndicatorService.uploadDocument`, el backend busca literalmente el hash del corte dentro de `file.buffer.toString('latin1')` para aceptar un documento SIGNED.

Un documento impreso, firmado y escaneado puede conservar visualmente todo el contenido y el identificador del corte, pero no tener ese texto en los bytes del PDF. Tambien un PDF valido con texto comprimido/codificado puede no contenerlo literalmente. La entrega del frontend no puede garantizar ese caso con la validacion actual.

Solicitar al backend un mecanismo de vinculacion verificable entre documento firmado, reporte, version y corte que admita el flujo de firma fisica, sin depender de buscar texto crudo en los bytes. Mantener autenticacion, aislamiento, confirmacion y auditoria. No aceptar como prueba unica un hash declarado por el cliente ni alterar la evidencia para hacerla pasar.

No se modifico ni se desactivo esta validacion. La descarga usa el PDF oficial y los rechazos del servidor se conservan.

## Verificacion y alcance

- Swagger local consultado en solo lectura: existen las rutas y DTO nuevos de los tres modulos; confirmados `version`, tipos documentales y permisos.
- `tests/pesv-api.test.cjs`: rutas, paginacion, payloads, entradas embebidas, documentos, finalidades, snapshots historicos, cierre previo a radicacion, rechazo y permisos.
- Pruebas de dominio de Indicadores, Aseguramiento y Operaciones.
- Navegador: alta, edicion, evidencia, detalle y recarga de Mejora/Comunicacion; protocolo e informes de Indicadores; escritorio y movil; errores sin fallback local. Solicitudes interceptadas: no se escribio en la base real.
- No se certifica una transaccion autenticada completa contra datos reales ni el despliegue/migraciones de produccion. La prueba real de firma escaneada queda condicionada al punto anterior.
- TypeScript mantiene dos errores previos ajenos a esta entrega: exportaciones `JobsManager` y `WorkAreasManager` desde paginas de Next. No se omitio la validacion ni se modificaron esas paginas.

Este documento actualiza, para estos tres modulos, los pendientes historicos descritos en `PESV-INTEGRACION-FASE-FINAL.md`.

## Presentacion para usuarios y documentos

- El historial de Indicadores se presenta como una linea de tiempo: actividad traducida, tipo de registro, nombre, vigencia, version de informe cuando existe y fecha local. No se imprimen snapshots JSON, UUID ni nombres internos de campos. El backend conserva el historial completo sin alteraciones.
- ACPM y Comunicacion generan el cuerpo del PDF en frontend con datos remotos, despues de comprobar el permiso mediante la exportacion del backend. El alcance reproduce los filtros visibles o el registro individual; una denegacion no habilita una descarga alternativa.
- Fichas, actas CSV y resultados de indicadores usan la misma composicion documental. Se conservan encabezados y pies corporativos, datos reales, tablas numeradas, titulos en cursiva, tipografia serif legible, separacion de secciones, paginacion y espacios de firma. Los graficos de cantidades solo se incluyen cuando aportan informacion y no se presentan como porcentajes de cumplimiento.
- Criterios APA adaptados al documento corporativo, no certificacion de cumplimiento academico completo: [tablas](https://apastyle.apa.org/style-grammar-guidelines/tables-figures/tables) y [tipografia](https://apastyle.apa.org/style-grammar-guidelines/paper-format/font).
- El reporte anual oficial de autogestion mantiene la exportacion del servidor para no alterar el archivo ligado a su validacion de firma y corte. Su cuerpo no se reemplaza por el generador de presentacion del frontend.
- Pruebas adicionales: `tests/pesv-presentation.test.cjs`, descargas individuales/listados en navegador, extraccion y renderizado de PDF de prueba para inspeccionar margenes, tablas, firmas y ausencia de JSON tecnico.
