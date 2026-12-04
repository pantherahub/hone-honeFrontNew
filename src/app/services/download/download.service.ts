import { Injectable } from '@angular/core';
import { zipSync } from 'fflate';

export interface DownloadableFile {
  url: string;
  name: string;
  /** Bytes; se usa para decidir si el ZIP cabe en memoria */
  size?: number;
}

// El ZIP se arma en memoria del navegador (~3x el tamaño total); por encima de esto el llamador debe pedir descargar uno por uno
export const MAX_ZIP_BYTES = 100 * 1024 * 1024;

@Injectable({
  providedIn: 'root'
})
export class DownloadService {

  constructor() { }

  /**
   * Recibe la url de donde se toman los documentos locales y los descarga
   * @param url - ruta de los assets/container a descargar
   * @param name - nombre del archivo que se muestra en la descarga
   * @param onComplete - callback opcional para cuando se complete la descarga
   */
  saveFile(url: any, name: any, onComplete?: () => void) {
    if (url.startsWith('http')) {
      this.fetchBlob(url)
        .then(blob => this.triggerBlobDownload(blob, name))
        .catch(error => console.error('Error descargando el archivo:', error))
        .finally(() => {
          if (onComplete) onComplete();
        });
      return;
    }

    const link = document.createElement('a');
    link.setAttribute('type', 'hidden');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    if (onComplete) onComplete();
  }

  /**
   * Descarga un archivo directo, o varios empaquetados en un ZIP.
   * Devuelve false si alguna descarga falla para que quien llama avise al usuario.
   */
  async downloadFiles(files: DownloadableFile[], zipName: string): Promise<boolean> {
    try {
      if (files.length === 1) {
        const blob = await this.fetchBlob(files[0].url);
        this.triggerBlobDownload(blob, files[0].name);
        return true;
      }

      const buffers = await Promise.all(
        files.map(async file => new Uint8Array(await (await this.fetchBlob(file.url)).arrayBuffer()))
      );

      const entries: Record<string, Uint8Array> = {};
      const usedNames = new Set<string>();
      files.forEach((file, i) => {
        entries[this.getUniqueName(file.name, usedNames)] = buffers[i];
      });

      // Nivel 0: PDF y XLSX ya vienen comprimidos, comprimirlos de nuevo solo gasta tiempo
      const zipped = zipSync(entries, { level: 0 });
      this.triggerBlobDownload(new Blob([zipped], { type: 'application/zip' }), `${zipName}.zip`);
      return true;
    } catch (error) {
      console.error('Error descargando los archivos:', error);
      return false;
    }
  }

  exceedsZipLimit(files: DownloadableFile[]): boolean {
    return files.length > 1 && files.reduce((total, file) => total + (file.size ?? 0), 0) > MAX_ZIP_BYTES;
  }

  private async fetchBlob(url: string): Promise<Blob> {
    const response = await fetch(url);
    if (!response.ok) throw new Error('Error al descargar el archivo');
    return response.blob();
  }

  private triggerBlobDownload(blob: Blob, name: string): void {
    const blobUrl = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(blobUrl);
  }

  // Dos archivos con el mismo nombre se pisarían dentro del ZIP: se agrega " (2)", " (3)"...
  private getUniqueName(name: string, usedNames: Set<string>): string {
    const dotIndex = name.lastIndexOf('.');
    const base = dotIndex > 0 ? name.slice(0, dotIndex) : name;
    const ext = dotIndex > 0 ? name.slice(dotIndex) : '';

    let candidate = name;
    let counter = 2;
    while (usedNames.has(candidate)) {
      candidate = `${base} (${counter++})${ext}`;
    }
    usedNames.add(candidate);
    return candidate;
  }

}
