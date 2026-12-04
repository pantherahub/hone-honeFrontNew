# Plan: "Descargar documentos" consume la API (modal de formatos con descarga individual, múltiple y ZIP)

## Context
El botón "Descargar documentos" de `modules/private/documents` descarga archivos quemados en `downloadConfigs` (claves `cliente-tipoPrestador` → zips en S3). El backend ya movió eso a `GET /api/DownloadFormats/GetAllByClient/{idClientHoneSolutions}/{idProvider}`: la API resuelve por cliente + tipo/subtipo del prestador qué formatos le aplican. Ahora el botón debe abrir un modal que liste los formatos agrupados por categoría (**Manuales** / **Documentos para diligenciar**), con descarga por fila, selección múltiple y "Descargar todos", empaquetando en ZIP en el navegador cuando son varios archivos.

## Hallazgos clave (verificados)
- **Respuesta API** (`{ data, message }`): `data` = grupos `{ idTypeDownloadFormat, name, formats: [{ idDownloadFormat, displayName, files: [{ idFile, nameOriginal, format(MIME), size(bytes), url(SAS) }] }] }`. Ya vienen ordenados (grupo por nombre, formato por displayName) y deduplicados por archivo. Sin sufijo `extension`: se deriva de `nameOriginal`/`format`.
- **Sin formatos** → HTTP **404** con `data: []` (no es un error real). Cliente/prestador inexistente → 404 con `data: null`. Hay que tratar ambos 404 como lista vacía.
- Sin auth especial; las categorías se muestran por `group.name` (no hardcodear ids, varían por ambiente).
- **ZIP viable:** verifiqué con `curl` que `honesolutions.blob.core.windows.net` responde `Access-Control-Allow-Origin` y preflight OK → `fetch` + zip en el navegador funciona.
- Las URLs son SAS con vencimiento impredecible (bug en `File.Services.ts:48` del backend) → se refresca la lista al abrir el modal.
- No hay `jszip`/`file-saver`/`fflate` instalados. Hay que agregar `fflate`.
- Los seeds del backend ya no usan zips: los `.zip` de `s3AssetsHost` quedan sin uso (no se borran del S3; solo se elimina el código).

## Decisiones tomadas con el usuario
- Librería ZIP: **fflate** (`zipSync`, nivel 0 porque PDF/XLSX ya van comprimidos).
- Lista inicial al **entrar a Documentos** (decide visibilidad del botón + popover/alert recordatorio).
- Al **abrir el modal se vuelve a consultar** (URLs frescas).

## Cambios

### 1. Dependencia
- `npm i fflate`.

### 2. Interfaz — `src/app/interfaces/download-format.interface.ts` (nuevo)
`DownloadFormatFile`, `DownloadFormat`, `DownloadFormatGroup` con el shape anterior (comentario de una línea citando el endpoint, como `document-rules.interface.ts`).

### 3. Servicio HTTP — `src/app/services/download-formats/download-formats.service.ts` (nuevo)
- `getAllByClient(idClient, idProvider): Observable<DownloadFormatGroup[]>` con `http.get<{ data: DownloadFormatGroup[] }>(\`${environment.url}DownloadFormats/GetAllByClient/...\`)`, `map(r => r.data ?? [])`.
- `catchError`: status 404 → `of([])`; otros errores se relanzan (el llamador decide). JSDoc corto explicando por qué 404 = vacío (gotcha del backend). Patrón de referencia: `services/documents/document-rules.service.ts`.

### 4. Descarga múltiple/ZIP — `src/app/services/download/download.service.ts` (editar)
- Extraer del `saveFile` actual el helper privado que hace blob → `<a download>` → `revokeObjectURL` para reutilizarlo.
- Nuevo `downloadFiles(files: {url, name}[], zipName, onComplete?)`: 1 archivo → `saveFile`; >1 → `fetch` en paralelo (`Promise.all` + `blob.arrayBuffer()`), `zipSync` de fflate con `level: 0`, y descarga `zipName.zip`. Nombres duplicados dentro del ZIP se desambiguan (`nombre (2).ext`). Si un fetch falla, error → callback/ toast del llamador (hoy `saveFile` solo hace `console.error`; el modal necesita saber el fallo, por eso `downloadFiles` devuelve `Promise<boolean>` o `Observable` en vez de solo callback).
- Eliminar `DocumentConfig` (ya sin uso) si nadie más lo importa.

### 5. Modal — `src/app/modules/private/documents/modal-download-formats/` (nuevo; `.ts/.html/.scss/.spec.ts` como los demás)
Vive junto al módulo (solo se usa ahí, como `modal-edit-document`). Se abre con `modalService.open(ModalDownloadFormatsComponent, { title: 'Formatos e instructivos', customSize: 'max-w-[640px]' })`, sin inputs; lee `clientSelected` de `EventManagerService` (igual que `ModalEditDocumentComponent`) y cierra con `ModalComponent.close()`.
- Estados (patrón de `ModalEditDocument`): cargando (`app-loader [fullscreen]="false" [overlay]="false"`), error (`app-alert variant="danger"` + botón "Reintentar"), lista.
- Lista: por grupo, título `group.name` + `<hr>`; por formato una fila `bg-gray-100 rounded-xl p-4`: `app-checkbox` (`[checked]`/`(onClick)`, sin forms), ícono `files-folders.svg#file-pdf|file-lines` según MIME, `displayName`, tamaño con pipe `formatFileBytes` (+ nombres de archivo si el formato trae más de uno), y a la derecha un `app-button` `ghost sm` con ícono `general.svg#download` (descarga del formato; spinner con `[loading]`). Estilos de texto: `text-sm text-main-blue1h leading-4`, secundario `text-gray-600`.
- Selección: `Set<number>` de `idDownloadFormat`; getters para archivos seleccionados.
- Footer: "Cerrar" (gray soft), "Descargar seleccionados (n)" (soft, disabled si n=0) y "Descargar todos" (primary solid). Todas llaman a `downloadService.downloadFiles(...)` con nombre de ZIP `Formatos {clientHoneSolutions}`; 1 solo archivo → descarga directa.
- Errores con `ToastService.error`.
- No se crean componentes en `shared/` (sin badge/lista reutilizable necesario; se reutilizan `app-button`, `app-checkbox`, `app-alert`, `app-loader`, pipe `formatFileBytes`, sprites existentes).

### 6. `documents.component.ts/.html` (editar)
- Quitar: `downloadConfigs`, `getCurrentDownloadConfig`, `downloadClientDocs`, `loadManualDownload`, imports `DocumentConfig`, `DownloadService`, `environment`.
- Agregar: `hasDownloadFormats` (boolean) llenado por `getDownloadFormats$()` (usa `DownloadFormatsService`, error → `of([])`) incluido en el `forkJoin` de `ngOnInit` para que esté listo antes de `startInitialModalsFlow`.
- `showFormatsBtnPopover()` y los `@if (getCurrentDownloadConfig())` del header y del alert recordatorio pasan a `hasDownloadFormats`.
- El botón `(onClick)` → `openDownloadFormatsModal()` (cierra el popover y abre el modal). El `app-popover` "Entendido" y el alert recordatorio se conservan.
- Sin cambios en `environment` (`s3AssetsHost` puede usarse en otro lugar).

## Reglas del proyecto a respetar
Angular 17 standalone + `@if/@for`; textos en español; colores Tailwind del proyecto; sprites existentes; respuestas tipadas; comentarios solo del "por qué" (`metodos-comentarios-claros.mdc`); cambios acotados.

## Reporte (obligatorio, `changes-report-rules.mdc`)
Al implementar: copiar este plan a `.plans/context/descarga-formatos-api/plan.md`, y al terminar moverlo a `.plans/context/complete/descarga-formatos-api/` y escribir el reporte en `.plans/results/descarga-formatos-api/reporte.md` (secciones 0–6 de la regla). Decir en el texto final dónde quedó.

## Verificación
1. `npm run build` sin errores.
2. La API ya está corriendo en `localhost:7000` (no hay que levantarla); solo levantar el front con `preview_start`; entrar a Documentos con prestadores de: AXA (general + subtipo), Colsanitas (IPS), Sura (natural) y uno sin formatos → botón oculto.
3. Modal: carga, grupos Manuales / Documentos para diligenciar, descarga individual (PDF y XLSX), seleccionar 2+ → ZIP con nombres correctos y abribles, "Descargar todos", error de red (cortar red/URL inválida → toast), reintento.
4. Revisar consola/red: sin errores CORS; 404 de lista vacía no rompe el flujo ni los modales iniciales (feedback/disclaimer/alert).
5. Responsive móvil (375px) del modal.
6. Spec mínimo: `DownloadFormatsService` (404 → `[]`) y desambiguación de nombres en el ZIP; sin más tests.

## Riesgos / pendientes
- Vencimiento de URLs SAS: mitigado refrescando al abrir; el bug de expiración es del backend (avisar al equipo).
- Producción: CORS verificado contra `*` en el blob; si cambian las reglas de la cuenta de Azure, el ZIP fallaría (la descarga individual seguiría funcionando como fallback con `<a>` si se desea).
- ZIPs grandes (>100 MB) cargan todo en memoria; los formatos actuales pesan ≤ ~9 MB.
