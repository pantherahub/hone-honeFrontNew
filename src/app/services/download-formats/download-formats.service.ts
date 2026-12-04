import { Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { catchError, map, Observable, of, throwError } from 'rxjs';
import { environment } from 'src/environments/environment';
import { DownloadFormatGroup } from 'src/app/interfaces/download-format.interface';

@Injectable({
  providedIn: 'root'
})
export class DownloadFormatsService {

  private url = environment.url;

  constructor(private http: HttpClient) { }

  /**
   * Formatos descargables que aplican al prestador, agrupados por categoría.
   * El backend responde 404 cuando no hay formatos, por eso se trata como lista vacía.
   */
  getAllByClient(idClientHoneSolutions: number, idProvider: number): Observable<DownloadFormatGroup[]> {
    return this.http
      .get<{ data: DownloadFormatGroup[] }>(
        `${this.url}DownloadFormats/GetAllByClient/${idClientHoneSolutions}/${idProvider}`
      )
      .pipe(
        map(resp => resp.data ?? []),
        catchError((error: HttpErrorResponse) =>
          error.status === 404 ? of([]) : throwError(() => error)
        )
      );
  }
}
