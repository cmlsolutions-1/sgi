# Estandar documental de PDF SafeCloud

## Alcance

Aplica a documentos generados por SafeCloud. No modifica evidencias, originales,
actas firmadas ni archivos cargados por terceros. Un formato visual no certifica
cumplimiento de ISO ni convierte un documento administrativo en un manuscrito APA.

Se toman criterios de presentacion de APA 7 y de identificacion y mantenimiento de
informacion documentada de ISO 10013:2021. La aprobacion, version vigente, permisos,
retencion y trazabilidad requieren datos y controles reales del sistema.

## Formato compartido

- Papel carta vertical u horizontal segun la tabla o registro.
- Margenes laterales e inferior de 72 pt (2,54 cm). El contenido comienza por
  debajo del encabezado corporativo, con una reserva superior minima de 142 pt.
  La reserva crece si nombre, titulo, codigo o version requieren mas lineas.
- Encabezado con nombre y NIT de la empresa activa, titulo, codigo y version cuando
  existen, fecha de generacion o fecha documental informada y pagina de total.
- No se inventan codigos, revisiones, firmas, aprobaciones ni referencias.
- Contenido local: Times de 12 pt, parrafos a doble espacio, alineacion izquierda
  y sangria inicial de 36 pt. Titulos jerarquizados y tablas y figuras numeradas.
- Tablas: Times 10,5 pt, espaciado compacto para lectura, texto ajustado a cada
  celda, encabezados repetidos y continuacion automatica en nuevas paginas.
- Imagenes y firmas incluidas sin deformar su proporcion. Firmas para diligenciar
  no se interpretan como aprobaciones ya realizadas.
- El pie corporativo identifica SafeCloud y se mantiene separado del contenido.

Es una adaptacion para registros administrativos: no incorpora portada academica,
resumen, bibliografia ni citas inexistentes. Las citas y referencias, si las hay,
deben provenir del documento o de su autor, no inferirse automaticamente.

## Implementacion del frontend

`lib/pdf/document-standard.ts` define medidas y tipografia.
`lib/pdf/management-document.ts` construye cuerpos paginados de documentos locales.
`lib/sst-indicators/report-pdf.ts` aplica las mismas medidas a informes analiticos.
`lib/pdf/safecloud-corporate-pdf.ts` compone el encabezado y pie finales.

Los cuerpos propios llevan la marca PDF `safecloud-body-v2`. Sus dimensiones son
512 x 622 pt en vertical y 692 x 442 pt en horizontal, con 22 pt de reserva tecnica
por lado. Esta reserva se elimina al componer el documento final: con un
encabezado normal el texto queda a escala 1:1. Si los metadatos requieren un
encabezado mas alto, el cuerpo se ajusta proporcionalmente al area restante sin
recortar informacion ni invadir encabezado o pie.

Los PDF sin esta marca se incorporan completos, conservando sus textos y tablas.
No se recortan sus bordes ni se reconstruye su contenido mediante extraccion de
texto. Las descargas generadas de PESV tambien pasan por la plantilla comun;
las rutas de documentos cargados conservan sus bytes originales.

## Formato opcional de origen

El frontend aplica pagina, margenes exteriores, encabezado y pie a todos los
documentos generados sin requerir cambios en el backend. El PDF original completo
se encaja debajo del encabezado, conservando su proporcion y contenido.

La tipografia o interlineado internos de un PDF ya terminado se conservan; estas
propiedades no se alteran mediante extraccion y reconstruccion de texto.

Opciones para quienes generan los PDF de origen, sin cambiar las acciones actuales:

1. Entregar el cuerpo PDF con las dimensiones y marca indicadas arriba, fuentes
   incorporadas, parrafos de 12 pt e interlineado de 24 pt. No incluir un segundo
   encabezado o pie corporativo dentro del cuerpo. El frontend agrega los comunes.
2. Conservar su PDF completo, asegurando tipografia y tablas legibles tras su
   encaje en el area util. Para uniformidad exacta, utilizar el cuerpo de la opcion 1.

Conservar todos los datos, secciones, anexos, valores, observaciones y evidencias.
La fecha original, codigo, revision, autor y aprobacion solo deben informarse si
estan persistidos. Las evidencias firmadas nunca se remarcan ni se remaquetan.

## Comprobaciones

Verificar textos largos, tablas multipagina, orientaciones vertical/horizontal,
firmas e imagenes, ausencia de solapamientos y legibilidad. Revisar que todas las
paginas mantengan la misma empresa y NIT, y que un cambio de sesion cancele una
descarga en curso. No se debe descargar silenciosamente un PDF sin plantilla si
falla su preparacion.

## Referencias

- APA Style, Paper format: https://apastyle.apa.org/style-grammar-guidelines/paper-format/
- APA Style, Student paper setup guide: https://apastyle.apa.org/instructional-aids/student-paper-setup-guide.pdf
- ISO 10013:2021, Guidance for documented information: https://www.iso.org/standard/10013
