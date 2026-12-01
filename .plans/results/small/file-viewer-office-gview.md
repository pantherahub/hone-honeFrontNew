# Visor de documentos: fin de las descargas "gview" (Google → Office)

## 0. Origen
Prompt directo del usuario (sin archivo de plan). Mismo problema investigado en `hone-hone-solutions` (`uploads/viewuploads`).

## 1. Qué se pidió, qué se hizo y por qué (explicado simple)
Al abrir un documento (ojo) a veces el navegador descargaba archivos llamados `gview`. Causa: `ngx-doc-viewer` usaba por defecto el visor de Google, que a veces responde vacío (204), y la librería (más el reintento propio del componente, cada 5 s) recargaba el iframe varias veces; cada respuesta no renderizable se descargaba como `gview`. El aviso de consola `Permissions policy violation: unload` es de Google dentro del iframe y es inofensivo.

Ahora: PDF y blob/data URL se muestran con el visor directo del navegador (`url`); el resto (Word, Excel, etc.) con Office Online. Las imágenes siguen con `<img>`.

## 2. Archivos
- `src/app/shared/overlays/modals/file-viewer/file-viewer.component.ts`: nuevo `viewerType: 'office' | 'url'` calculado en `ngOnInit`; `getExtension` ahora recorta `?query`/`#hash` antes de leer la extensión.
- `src/app/shared/overlays/modals/file-viewer/file-viewer.component.html`: `[viewer]="viewerType"`; `[disableContent]` es `'none'` con visor directo y `'popout-hide'` con Office; `googleCheckInterval` 8000 y `googleMaxChecks` 2 (antes 1500 x 15; solo aplican al visor de Google).

## 3. Comportamiento relevante
- Antes todo iba al visor por defecto (Google), incluidos los PDF.
- `googleCheckInterval`/`googleMaxChecks` y el reintento de la librería solo actúan con `viewer="google"`.
- El reintento propio del componente (`startRetryTimer`, cada 5 s, 3 veces, agrega `nocache=`) se dejó intacto por pedido del usuario; se detiene con `(loaded)`. Con Office también corre, hasta que el iframe emita `loaded`.

## 4. Verificación
- NO se compiló ni se probó en el navegador desde aquí. En `hone-hone-solutions` el usuario confirmó que el PDF ya abre bien.

## 5. Pendientes y riesgos
- La propia librería comenta que Office "parece no funcionar con SAS token". Probar un Word/Excel con URL firmada de Azure.
- Office exige URL pública; si falla muestra "Archivo no encontrado".

## 6. Notas técnicas para la IA
- Continuar desde: probar docx/xlsx y PDF en el modal; si Office falla con SAS, considerar `mammoth` para `.docx` o convertir a PDF en backend.

## Actualización: reintento propio desactivado
En `file-viewer.component.ts` se comentó la llamada `this.startRetryTimer()` en `ngOnInit` (con un comentario que explica que era para el visor de Google, por sus respuestas 204). `startRetryTimer`, `refreshDocument` y `maxRetries` se conservan por si se vuelve a usar Google. El loader (`loadingPdf`) y `(loaded)` siguen activos. Sin compilar ni probar en navegador.

## Actualización: PDF antiguos que se descargaban en vez de mostrarse
Causa verificada con `curl -I`: algunos PDF viejos están en Azure con `Content-Type: application/octet-stream` (los nuevos con `application/pdf`). En un iframe el navegador descarga ese tipo y el modal queda en blanco. El contenedor devuelve `Access-Control-Allow-Origin: *`.
Cambio: para PDF remotos se hace `fetch`, se re-tipa como `application/pdf` en un blob local y ese blob se pasa al visor (`viewerUrl`); si el fetch falla se usa la URL original. Se revoca el blob en `ngOnDestroy`. Como el iframe con blob es mismo origen y la librería no emite `(loaded)`, se apaga `loadingPdf` al tener el blob. "Abrir documento" sigue usando la URL original.
Mismo cambio en `hone-hone-solutions` (`viewuploads.component.ts/html`). Sin compilar ni probar en navegador.
Pendiente: el .docx de REPS tarda ~35 s en Office (lado de Microsoft). Alternativas: visor `mammoth` para .docx o solo ofrecer "Abrir documento".
Mejor arreglo de raíz: que el backend suba los blobs con el Content-Type correcto (y corregir los existentes).

## Pendiente en `hone-lissom-v2` (NO hecho; para cuando se aplique)
Lo único adicional que debe hacerse allí en este mismo ajuste: `src/components/FilePreviewModal.vue` muestra el PDF en un `<iframe>` con la URL cruda de Azure, así que un PDF antiguo con `Content-Type: application/octet-stream` se descarga en vez de mostrarse (modal en blanco). Aplicar el mismo patrón de `loadPdfAsBlob` de este componente: para `kind === 'pdf'` y URL que no sea `blob:`/`data:`, `fetch` + `new Blob([buffer], { type: 'application/pdf' })` + `URL.createObjectURL`, con fallback a la URL original si falla y `URL.revokeObjectURL` al cerrar/cambiar de archivo. Ya existe `loadTextPreview` (misma idea con `fetch`) y el fallback de descarga. Lissom no tiene problema de extensión ni reintentos (ya usa Office y recorta `?query`).
