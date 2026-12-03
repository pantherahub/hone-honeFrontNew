import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { PipesModule } from 'src/app/pipes/pipes.module';
import { ButtonComponent } from 'src/app/shared/ui/buttons/button/button.component';
import { CheckboxComponent } from 'src/app/shared/ui/forms/checkbox/checkbox.component';
import { AlertComponent } from 'src/app/shared/ui/feedback/alert/alert.component';
import { ModalComponent } from 'src/app/shared/ui/overlays/modal/modal.component';
import { DownloadFormat, DownloadFormatGroup } from 'src/app/interfaces/download-format.interface';
import { DownloadFormatsService } from 'src/app/services/download-formats/download-formats.service';
import { DownloadService } from 'src/app/services/download/download.service';
import { EventManagerService } from 'src/app/services/events-manager/event-manager.service';
import { ToastService } from 'src/app/services/toast/toast.service';

@Component({
  selector: 'app-modal-download-formats',
  standalone: true,
  imports: [CommonModule, PipesModule, ButtonComponent, CheckboxComponent, AlertComponent],
  templateUrl: './modal-download-formats.component.html',
  styleUrl: './modal-download-formats.component.scss'
})
export class ModalDownloadFormatsComponent implements OnInit {

  clientSelected: any = this.eventManager.clientSelected();

  groups: DownloadFormatGroup[] = [];
  loading: boolean = false;
  loadError: boolean = false;
  // Formato que se está descargando por su botón de fila, o 'selected' / 'all' para los del footer
  downloadingKey: number | 'selected' | 'all' | null = null;

  private selectedIds = new Set<number>();

  constructor(
    private eventManager: EventManagerService,
    private downloadFormatsService: DownloadFormatsService,
    private downloadService: DownloadService,
    private toastService: ToastService,
    private modalRef: ModalComponent,
  ) { }

  ngOnInit(): void {
    this.loadFormats();
  }

  // Se consulta al abrir (y no se reutiliza la lista de la página) porque las URLs firmadas vencen.
  loadFormats(): void {
    const { idClientHoneSolutions, idProvider } = this.clientSelected;
    this.loading = true;
    this.loadError = false;
    this.selectedIds.clear();

    this.downloadFormatsService.getAllByClient(idClientHoneSolutions, idProvider).subscribe({
      next: (groups) => {
        this.groups = groups;
        this.loading = false;
      },
      error: () => {
        this.loadError = true;
        this.loading = false;
      }
    });
  }

  get allFormats(): DownloadFormat[] {
    return this.groups.flatMap(group => group.formats);
  }

  get selectedCount(): number {
    return this.selectedIds.size;
  }

  get isDownloading(): boolean {
    return this.downloadingKey !== null;
  }

  isSelected(format: DownloadFormat): boolean {
    return this.selectedIds.has(format.idDownloadFormat);
  }

  toggleSelection(format: DownloadFormat): void {
    if (!this.selectedIds.delete(format.idDownloadFormat)) {
      this.selectedIds.add(format.idDownloadFormat);
    }
  }

  isPdf(mimeType: string): boolean {
    return mimeType === 'application/pdf';
  }

  downloadOne(format: DownloadFormat): void {
    this.download([format], format.idDownloadFormat, format.displayName);
  }

  downloadSelected(): void {
    this.download(this.allFormats.filter(f => this.isSelected(f)), 'selected');
  }

  downloadAll(): void {
    this.download(this.allFormats, 'all');
  }

  closeModal(): void {
    this.modalRef.close();
  }

  private async download(
    formats: DownloadFormat[],
    key: number | 'selected' | 'all',
    zipName: string = `Formatos ${this.clientSelected?.clientHoneSolutions ?? ''}`.trim(),
  ): Promise<void> {
    if (this.isDownloading || !formats.length) return;

    const files = formats
      .flatMap(format => format.files)
      .map(file => ({ url: file.url, name: file.nameOriginal, size: file.size }));

    // No se descarga nada solo: varias descargas automáticas seguidas suelen ser bloqueadas por el navegador
    if (this.downloadService.exceedsZipLimit(files)) {
      this.toastService.warning('Los archivos son muy pesados para un ZIP. Descárgalos uno por uno con el botón de cada fila.');
      return;
    }

    this.downloadingKey = key;
    const success = await this.downloadService.downloadFiles(files, zipName);
    this.downloadingKey = null;

    if (!success) {
      this.toastService.error('No pudimos descargar los archivos. Intenta de nuevo.');
    }
  }
}
