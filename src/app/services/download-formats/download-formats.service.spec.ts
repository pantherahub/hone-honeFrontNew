import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { DownloadFormatsService } from './download-formats.service';

describe('DownloadFormatsService', () => {
  let service: DownloadFormatsService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule] });
    service = TestBed.inject(DownloadFormatsService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  it('devuelve lista vacía cuando el backend responde 404', (done) => {
    service.getAllByClient(8, 1).subscribe(groups => {
      expect(groups).toEqual([]);
      done();
    });
    httpMock.expectOne(req => req.url.endsWith('DownloadFormats/GetAllByClient/8/1'))
      .flush({ data: [] }, { status: 404, statusText: 'Not Found' });
  });

  it('relanza errores distintos de 404', (done) => {
    service.getAllByClient(8, 1).subscribe({
      error: (err) => {
        expect(err.status).toBe(500);
        done();
      }
    });
    httpMock.expectOne(req => req.url.endsWith('GetAllByClient/8/1'))
      .flush({}, { status: 500, statusText: 'Server Error' });
  });
});
