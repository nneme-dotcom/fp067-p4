import { Component, ElementRef, input, signal, viewChild } from '@angular/core';

/** El reproductor de vídeo, con controles propios. */
@Component({
  selector: 'app-media',
  templateUrl: './media.component.html',
  styleUrl: './media.component.scss',
})
export class MediaComponent {
  /** La dirección del vídeo. */
  readonly src = input.required<string>();

  /** Describe el vídeo para los lectores de pantalla. */
  readonly label = input.required<string>();

  /** El elemento de vídeo de la página, para poder controlarlo. */
  private readonly videoRef = viewChild.required<ElementRef<HTMLVideoElement>>('video');

  /** El estado del reproductor, que cambia con el vídeo. */
  protected readonly isPlaying = signal(false);
  protected readonly currentTime = signal(0);
  protected readonly duration = signal(0);
  protected readonly volume = signal(0.8);
  protected readonly muted = signal(false);
  /** La forma del vídeo (ancho / alto). Hasta que carga, suponemos que es apaisado. */
  protected readonly aspectRatio = signal('16 / 9');
  /** Pasa a true si el vídeo no se puede reproducir. */
  protected readonly loadFailed = signal(false);

  private get video(): HTMLVideoElement {
    return this.videoRef().nativeElement;
  }

  // ---------- Lo que hacen los botones ----------

  protected play(): void {
    // A veces el navegador no deja reproducir: se apunta en la consola y seguimos
    this.video.play().catch((err) => console.warn('Video could not be played:', err));
  }

  protected pause(): void {
    this.video.pause();
  }

  /** El navegador no tiene botón de parar: pausamos y volvemos al principio. */
  protected stop(): void {
    this.video.pause();
    this.video.currentTime = 0;
  }

  protected togglePlay(): void {
    if (this.video.paused) {
      this.play();
    } else {
      this.pause();
    }
  }

  /** Al mover la barra, saltamos a ese punto del vídeo. */
  protected seek(event: Event): void {
    this.video.currentTime = Number((event.target as HTMLInputElement).value);
  }

  protected changeVolume(event: Event): void {
    const value = Number((event.target as HTMLInputElement).value);
    this.video.volume = value;
    this.video.muted = value === 0;
  }

  protected toggleMute(): void {
    this.video.muted = !this.video.muted;
    if (!this.video.muted && this.video.volume === 0) {
      this.video.volume = 0.5;
    }
  }

  // ---------- Lo que nos cuenta el vídeo (para tener la pantalla al día) ----------

  protected onLoadedMetadata(): void {
    this.loadFailed.set(false);
    this.duration.set(this.video.duration || 0);
    // El marco se ajusta a la forma del vídeo para que no haya barras negras
    if (this.video.videoWidth && this.video.videoHeight) {
      this.aspectRatio.set(`${this.video.videoWidth} / ${this.video.videoHeight}`);
    }
    this.currentTime.set(0);
    this.video.volume = this.volume();
  }

  protected onTimeUpdate(): void {
    this.currentTime.set(this.video.currentTime);
  }

  protected onPlayState(): void {
    this.isPlaying.set(!this.video.paused);
  }

  protected onVolumeChange(): void {
    this.volume.set(this.video.volume);
    this.muted.set(this.video.muted);
  }

  /** Pasa los segundos a minutos: 75 → "1:15" */
  protected formatTime(seconds: number): string {
    const s = Math.floor(seconds);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }
}
