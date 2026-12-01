import { Component, Input, OnDestroy, OnInit } from '@angular/core';
import { NgxDocViewerModule } from 'ngx-doc-viewer';
import { CommonModule } from '@angular/common';
import { PipesModule } from 'src/app/pipes/pipes.module';
import { ButtonComponent } from '../../../ui/buttons/button/button.component';
import { LoaderComponent } from '../../../ui/feedback/loader/loader.component';
import { ModalComponent } from '../../../ui/overlays/modal/modal.component';

@Component({
  selector: 'app-file-viewer',
  standalone: true,
  imports: [CommonModule, NgxDocViewerModule, PipesModule, ButtonComponent, LoaderComponent],
  templateUrl: './file-viewer.component.html',
  styleUrl: './file-viewer.component.scss'
})
export class FileViewerComponent implements OnInit, OnDestroy {
  @Input() title: string = 'Documento';
  @Input() url: string = '';

  isImage: boolean = false;
  previewFile: string = '';
  loadingPdf: boolean = false;
  refreshDocTimer: any = null;
  retryAttempts: number = 0;
  maxRetries: number = 3;
  /** pdf/blob van directo al navegador ('url'); Word/Excel/etc. por Office Online (Google gview daba respuestas 204 y descargas "gview"). */
  viewerType: 'office' | 'url' = 'office';
  /** URL que realmente recibe el visor: la original, o un blob local para PDF (ver `loadPdfAsBlob`). */
  viewerUrl: string = '';
  private pdfBlobUrl: string = '';
  private destroyed = false;
  typeImageExtension = ['jpg', 'jpeg', 'webp', 'gif', 'tiff', 'tif', 'bmp', 'raw', 'png', 'jfif'];

  constructor(
    private modalRef: ModalComponent,
  ) { }

  ngOnInit(): void {
    this.retryAttempts = 0;
    this.previewFile = this.url || '';
    const extension = this.getExtension(this.previewFile);
    this.isImage = this.typeImageExtension.includes(extension);
    const isBlob = this.previewFile.startsWith('blob:') || this.previewFile.startsWith('data:');
    this.viewerType = isBlob || extension === 'pdf' ? 'url' : 'office';
    this.viewerUrl = this.previewFile;
    if (extension === 'pdf' && !isBlob) this.loadPdfAsBlob(this.previewFile);
    if (!this.isImage) {
      this.loadingPdf = true;
      // Reintento DESACTIVADO. Solo tenía sentido con el visor de Google (gview): a veces responde
      // vacío (204) y deja el iframe en blanco, así que se recargaba el documento (con `nocache`)
      // cada 5 s, hasta `maxRetries` veces, hasta que `(loaded)` avisara. Junto con el reintento
      // propio de ngx-doc-viewer provocaba recargas en cadena y descargas de archivos "gview".
      // Ahora se usa Office (o el visor directo para PDF/blob), que no necesita este reintento.
      // Si se vuelve a usar el visor de Google, descomentar la línea siguiente.
      // this.startRetryTimer();
    }
  }

  /**
   * Algunos PDF antiguos quedaron en Azure con `Content-Type: application/octet-stream`; dentro de un
   * iframe el navegador los DESCARGA en vez de mostrarlos (el modal queda en blanco). Se descargan con
   * fetch (el contenedor permite CORS) y se re-tipan como `application/pdf` en un blob local, que el
   * navegador sí renderiza. Si el fetch falla se usa la URL original como antes.
   */
  private loadPdfAsBlob(url: string) {
    // Mientras llega el blob no se asigna URL al visor, para que no dispare la descarga con la URL cruda.
    this.viewerUrl = '';
    fetch(url)
      .then(resp => {
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        return resp.arrayBuffer();
      })
      .then(buffer => {
        if (this.destroyed) return;
        this.pdfBlobUrl = URL.createObjectURL(new Blob([buffer], { type: 'application/pdf' }));
        this.viewerUrl = this.pdfBlobUrl;
        // Un iframe con blob es del mismo origen y ngx-doc-viewer no emite `(loaded)` en ese caso.
        this.loadingPdf = false;
      })
      .catch(() => {
        if (!this.destroyed) this.viewerUrl = url;
      });
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.stopDocTimer();
    if (this.pdfBlobUrl) URL.revokeObjectURL(this.pdfBlobUrl);
  }

  getExtension(url: string): string {
    // Se recorta ?query/#hash: la URL puede venir firmada (SAS) y sin esto la "extensión" sería el token.
    return url.split('?')[0].split('#')[0].split('.').pop()?.toLowerCase() || '';
  }

  closeModal() {
    this.loadingPdf = false;
    this.stopDocTimer();
    this.retryAttempts = 0;
    this.modalRef.close();
  }

  startRetryTimer() {
    this.stopDocTimer();

    if (this.retryAttempts >= this.maxRetries) {
      // console.error('No se pudo cargar el documento después de varios intentos.');
      // this.loadingPdf = false;
      return;
    }
    this.retryAttempts++;
    this.refreshDocTimer = setTimeout(() => {
      this.refreshDocument()
    }, 5000);
  }

  refreshDocument() {
    console.warn(`Reintentando cargar el documento... (Intento ${this.retryAttempts}/${this.maxRetries})`);
    const uniqueParam = `nocache=${Date.now()}`;
    this.previewFile = this.previewFile.includes('?')
      ? `${this.previewFile}&${uniqueParam}`
      : `${this.previewFile}?${uniqueParam}`;
    this.startRetryTimer();
  }

  onDocumentLoaded() {
    this.loadingPdf = false;
    this.stopDocTimer();
  }

  stopDocTimer() {
    if (this.refreshDocTimer) {
      clearTimeout(this.refreshDocTimer);
      this.refreshDocTimer = null;
    }
  }

  openDoc() {
    window.open(this.previewFile, '_blank');
  }

}
