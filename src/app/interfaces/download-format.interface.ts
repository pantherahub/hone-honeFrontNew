// Respuesta de GET DownloadFormats/GetAllByClient/{idClientHoneSolutions}/{idProvider}
export interface DownloadFormatFile {
  idFile: number;
  nameOriginal: string;
  /** MIME type del archivo */
  format: string;
  /** Tamaño en bytes */
  size: number;
  /** URL firmada (SAS) con vencimiento */
  url: string;
}

export interface DownloadFormat {
  idDownloadFormat: number;
  displayName: string;
  files: DownloadFormatFile[];
}

export interface DownloadFormatGroup {
  idTypeDownloadFormat: number;
  name: string;
  formats: DownloadFormat[];
}
