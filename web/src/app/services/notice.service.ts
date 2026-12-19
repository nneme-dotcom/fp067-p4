import { Injectable, signal } from '@angular/core';

/** Un mensaje que sale arriba de la página. */
export interface Notice {
  kind: 'success' | 'danger' | 'push';
  text: string;
  title?: string;
  /** Si lo tiene, el mensaje lleva un botón para abrir ese entrenamiento. */
  trainingId?: string;
}

@Injectable({ providedIn: 'root' })
export class NoticeService {
  readonly notice = signal<Notice | null>(null);
  private timer?: ReturnType<typeof setTimeout>;

  show(notice: Notice): void {
    clearTimeout(this.timer);
    this.notice.set(notice);
    // Los de "guardado" se van solos; los errores y los avisos push se quedan hasta cerrarlos
    if (notice.kind === 'success') {
      this.timer = setTimeout(() => this.notice.set(null), 5000);
    }
  }

  dismiss(): void {
    clearTimeout(this.timer);
    this.notice.set(null);
  }
}
