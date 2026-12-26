# Responsable SG-SST: identidad de empresa con el endpoint existente

## Aclaracion vigente

Se utiliza **GET /api/company/{id}**, compartido por el backend. Su respuesta ya incluye `id`, `name` y `nit`. No se requiere crear `/api/company/me` para esta integracion; esta aclaracion sustituye la propuesta anterior.

El frontend solicita exclusivamente el ID de la empresa activa en la sesion, valida el ID recibido y coloca nombre y NIT en la designacion y en el encabezado del PDF. No consulta todas las empresas ni utiliza una empresa encontrada por nombre.

## Lo que debe verificar el backend

1. La ruta debe devolver el NIT real de la empresa, como texto y conservando su formato.
2. Confirmar que el usuario autorizado a Responsable SG-SST pueda consultar la identidad basica de su empresa. Si actualmente recibe 403 por no tener `companies.view`, revisar una autorizacion limitada a la propia empresa; no conceder acceso global a empresas ni permisos de edicion.
3. La pertenencia y el alcance se validan en servidor con el JWT verificado. Cambiar el ID de la URL no debe permitir consultar empresas ajenas. La verificacion del frontend no sustituye ese control.
4. Mantener las reglas existentes para empresa inactiva y sesiones revocadas.
5. Si no existe NIT registrado, devolver `nit: null`; no inventar un identificador.

## Respuesta existente utilizada

```json
{
  "ok": true,
  "message": "OK",
  "data": {
    "id": "uuid-empresa-activa",
    "name": "Empresa S.A.S.",
    "nit": "901234567-8"
  },
  "errors": null
}
```

Los demas campos de la respuesta actual se conservan. No se solicita ampliar su visibilidad a usuarios sin autorizacion. Si la consulta de identidad requiere una proyeccion reducida por seguridad, coordinarla con frontend sin exponer datos administrativos o de terceros.

## Comportamiento del frontend

- Empresa predefinida desde la sesion, no editable en la designacion.
- Consulta directa a `/api/company/{id}`; no depende de `/api/company/me`.
- PDF completo cuando hay nombre y NIT disponibles.
- Si la consulta falla o el NIT esta vacio, se permite descargar un BORRADOR marcado expresamente como no definitivo.
- Los documentos firmados existentes se descargan originales, sin modificar sus bytes.
- Se recomienda incluir tambien `nit` en `company` del login/seleccion de empresa para evitar consultas innecesarias. Es un cambio opcional, no un requisito nuevo de esta integracion.

## Aceptacion

- Con sesion valida y acceso a la empresa: el PDF incluye el NIT real.
- Si se rechaza la consulta: el frontend informa la ausencia y no inventa datos; solo descarga un borrador.
- Cambio de empresa: no se reutilizan respuestas de la sesion anterior.
- Sin JWT: 401; empresa no autorizada: respuesta denegada sin exponer informacion.
- Un usuario de varias empresas conserva el alcance de la empresa activa.
- No se realizan cambios al backend desde este proyecto.
