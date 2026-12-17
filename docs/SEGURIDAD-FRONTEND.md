# Hardening del frontend SafeCloud

## Antes de desplegar

Este cambio requiere configurar la verificacion JWT en el servidor Next. Sin
configuracion valida se rechaza el acceso a `/dashboard` y `/manager`. No hay
fallback a la decodificacion sin firma, tampoco en desarrollo.

Coordinar con backend/ciberseguridad el algoritmo y la clave del **access token**
que se guarda en `sgc_session`. No compartir claves por chat ni guardarlas en Git,
`next.config`, argumentos de build o variables `NEXT_PUBLIC_*`.

Opcion preferida, backend con firma asimetrica:

```dotenv
SESSION_JWT_ALGORITHM=RS256
SESSION_JWT_PUBLIC_KEY="-----BEGIN PUBLIC KEY-----\n...\n-----END PUBLIC KEY-----"
```

La clave publica debe estar en formato SPKI. La clave privada permanece solo en
backend. Si actualmente backend usa HS256, configurar **en su lugar**:

```dotenv
SESSION_JWT_ALGORITHM=HS256
SESSION_JWT_SECRET=<secreto-del-backend-de-al-menos-32-bytes>
```

No configurar simultaneamente secreto y clave publica. HS256 comparte capacidad
de firma con frontend: preferir migracion coordinada a RS256. No inventar un
secreto nuevo solo en Next: debe verificar lo que firma el backend. La rotacion
tras el incidente se coordina con backend y puede invalidar sesiones existentes.

Si backend emite `iss`/`aud`, exigir sus valores mediante
`SESSION_JWT_ISSUER` y `SESSION_JWT_AUDIENCE`. No habilitarlos con valores
inventados: rechazarian tokens legitimos. Son obligatorios `exp` numerico y firma
valida; se comprueban tambien `nbf` e `iat` si existen.

Las variables JWT se inyectan **al arrancar** el contenedor. No se necesitan
secretos para compilar. El middleware no concede permisos de API: backend debe
validar firma, expiracion, estado de usuario/empresa, tenant, modulos y permisos
en **cada endpoint**, incluyendo documentos. Un JWT revocado antes de expirar
solo puede ser rechazado inmediatamente por el backend con su control de sesion.

## Instalacion y dependencias

`package.json` contiene versiones exactas y `package-lock.json` es el lockfile
autoritativo. Usar exclusivamente `npm ci` en CI/despliegue; no `npm install`,
`npm update`, `--force` ni un lockfile alternativo durante el despliegue.
`.npmrc` usa `save-exact`; Docker exige el lockfile sin fallback.

Actualizar dependencias en un PR revisado, incluyendo lockfile, pruebas y auditoria.
Fijar versiones no demuestra que un paquete sea seguro ni reemplaza la revision
de avisos, scripts de instalacion y procedencia. Las actualizaciones de Next y
React de este cambio se fijaron explicitamente, no con etiquetas `latest`.

```sh
npm ci
npm run test:security
npm run typecheck
npm run build
npm audit --omit=dev
```

## CSP y documentos

`next.config.mjs` configura CSP, anti-clickjacking, `nosniff`, referrer policy,
permissions policy y HSTS en produccion. El middleware sustituye la CSP de paginas
por una con nonce aleatorio por respuesta y `strict-dynamic`. No se permite
`unsafe-inline` ni `unsafe-eval` para scripts en produccion. Solo estilos inline
se conservan por Radix/Recharts y controles de apariencia. El root layout usa
renderizado por solicitud: no cachear HTML con nonce entre usuarios ni en CDN.

Se conservan vistas PDF/imagenes via `blob:`/`data:`. Si documentos se descargan
desde un origen externo, permitir **solo** sus origenes conocidos:

```dotenv
CSP_DOCUMENT_ORIGINS=https://archivos.example.com,https://api.example.com
```

Sin rutas, comodines ni valores tomados del token/usuario. Esta variable debe
coincidir en build y runtime, porque Next genera cabeceras estaticas durante el
build; el middleware genera la CSP dinamica en runtime. No agrega permisos para
scripts externos. Mantener la API del navegador bajo el proxy `/api` del mismo
origen. HSTS requiere HTTPS en produccion. Revisar que Nginx/CDN no agregue otra
CSP contradictoria ni cachee HTML privado. Recursos descargados desde backend
deben tener sus propias cabeceras y autorizacion.

Docker admite `--build-arg API_URL=...` y `--build-arg CSP_DOCUMENT_ORIGINS=...`
para estos valores no secretos. `API_URL` debe definirse al construir la imagen
para que Next genere los rewrites; cambiarla solo al arrancar no reconstruye
los rewrites. Las variables `SESSION_JWT_*` se configuran solo en runtime.

## Docker

El runner usa Node 24 y `USER node`; solo `.next/cache` se hace escribible.
No contiene archivos `.env` del host. No montar Docker socket, no usar
`--privileged` ni `--user root`. En el VPS, aplicar limites de memoria/CPU/PIDs,
`cap_drop: ALL`, `no-new-privileges`, red/egress restringidos y filesystem
read-only con volumenes/tmpfs especificos si el runtime lo requiere. Estas son
medidas de despliegue: no se modifico el VPS desde esta tarea.

La imagen oficial `node:24-alpine` tambien esta fijada por digest SHA256 en el
Dockerfile. Revisar y actualizar ese digest junto con los parches de Node/Alpine;
no queda actualizado automaticamente al moverse el tag.

Verificar en staging login, refresh, roles ADMIN/ADMIN_COMPANY, descargas,
imagenes/PDF, rechazo de cookies manipuladas y ausencia de violaciones CSP.
Este hardening no certifica que la causa del incidente haya sido identificada.

## Recuperacion y cambio de contrasena

Integracion frontend del 10 de diciembre de 2026; backend consultado solo en lectura.

- El login ofrece recuperacion con correo y seleccion de empresa cuando existe mas de una. La consulta reutiliza `/api/auth/lookup`; el envio usa `POST /api/auth/forgot-password` sin JWT. La confirmacion no afirma que una cuenta exista ni que el correo haya sido entregado.
- El correo debe dirigir a `/reset-password?token=...`. El token se usa en `POST /api/auth/reset-password`, no se guarda en localStorage/sessionStorage, y se elimina de la URL tras capturarlo en memoria. Recargar esa pagina requiere reabrir el enlace del correo.
- La pagina de recuperacion no se indexa, usa `Referrer-Policy: no-referrer`, no carga Analytics y se excluye tambien del callback de envio de eventos de navegaciones anteriores. Mantener redaccion del parametro `token` en logs de proxy, CDN y monitorizacion; quitarlo del navegador no borra los registros de la peticion inicial.
- Clave nueva de 8 a 72 caracteres, con letra y numero, y confirmacion coincidente, de acuerdo con el DTO revisado. Las contrasenas no se recortan ni se persisten.
- Cambio autenticado desde Ajustes o menu de usuario: `PUT /api/auth/change-password` con Bearer, clave actual y nueva. Un 401 por clave actual incorrecta no activa el reintento automatico de refresh ni destruye una sesion valida.
- Tras reset/cambio exitoso, se limpia el estado local y la cookie HttpOnly mediante el endpoint local de logout; se requiere iniciar sesion de nuevo. No se reenvia un cambio ya exitoso si falla la limpieza local.

Configuracion que debe confirmar el equipo backend/despliegue:

1. `PASSWORD_RESET_URL=https://<dominio-frontend>/reset-password`, o `FRONTEND_URL` correcto como base. Son variables del backend, no secretos ni variables publicas nuevas del frontend.
2. Servicio de correo funcionando, remitente y entrega real; el frontend no envia correos directamente. Verificar expiracion, token de un solo uso, limites de solicitudes e invalidacion de sesiones en staging.
3. No registrar claves, JWT ni tokens de recuperacion; redactar query strings sensibles en infraestructura. Usar HTTPS en produccion y no publicar el enlace en herramientas de analitica.

Pruebas locales: validaciones y payloads, solicitudes publicas sin JWT, multiempresa, confirmacion neutra, token faltante/vencido, limpieza de URL, error de clave actual sin refresh, cambio Bearer, limpieza de sesion y vistas moviles. Las pruebas de navegador interceptan APIs: no enviaron correos ni modificaron contrasenas reales.

### Actualizacion de correo: Nodemailer (16 de diciembre de 2026)

El servicio backend revisado utiliza Nodemailer en lugar de Resend. Los tres endpoints de contrasena y el enlace `/reset-password?token=...` no cambiaron; no se requieren cambios del adaptador ni variables nuevas en el frontend.

Configuracion exclusiva del entorno backend para envio real:

```dotenv
SEND_EMAIL=true
MAILER_SERVICE=gmail
MAILER_EMAIL=cuenta-remitente@gmail.com
MAILER_SECRET_KEY=CONTRASENA_DE_APLICACION_DE_GOOGLE
PASSWORD_RESET_URL=http://localhost:3001/reset-password
PASSWORD_RESET_TOKEN_TTL_MINUTES=30
PASSWORD_RESET_RATE_LIMIT_WINDOW_MINUTES=15
PASSWORD_RESET_RATE_LIMIT_MAX_REQUESTS=3
```

- Los valores de remitente y clave del ejemplo son placeholders; configurarlos de forma privada, nunca en `NEXT_PUBLIC_*`, commits, capturas o chats.
- `SEND_EMAIL=false` solo simula el envio y no entrega correos. `MAILER_EMAIL` y `MAILER_SECRET_KEY` vacios no permiten autenticar el envio real.
- En la configuracion Gmail/password actual, utilizar una contrasena de aplicacion de la cuenta indicada en `MAILER_EMAIL`, no su contrasena habitual ni la API key de Resend. Google exige verificacion en dos pasos y que la cuenta permita contrasenas de aplicacion: https://support.google.com/accounts/answer/185833?hl=es . OAuth2 es una alternativa que requeriria configuracion backend adicional.
- Las variables anteriores `EMAIL_PROVIDER`, `EMAIL_API_URL`, `EMAIL_API_KEY` y `EMAIL_FROM` ya no son leidas por el servicio backend de correo revisado. No mezclar ambos esquemas como si siguieran activos.
- Reiniciar o recrear el proceso/contenedor backend al cambiar variables, ya que el transporte y la bandera se leen en el constructor del servicio.
- En produccion, sustituir localhost por el dominio HTTPS publico del frontend. El enlace localhost solo sirve desde el equipo que ejecuta ese frontend.
- La confirmacion generica de recuperacion no acredita entrega: el backend conserva esa respuesta aunque la cuenta no exista o falle el correo. Revisar logs SMTP sanitizados, carpeta de spam y entrega real con una cuenta de prueba autorizada. No registrar ni compartir el token/enlace completo.

Verificacion de esta actualizacion: lectura del servicio Nodemailer, del mailer de recuperacion y de los DTO/controlador; pruebas unitarias frontend de recuperacion aprobadas. No se modifico el backend, no se leyeron archivos `.env` ni se enviaron correos reales.
