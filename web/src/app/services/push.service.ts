import { EnvironmentInjector, Injectable, inject, runInInjectionContext, signal } from '@angular/core';
import { Firestore, doc, serverTimestamp, setDoc } from '@angular/fire/firestore';
import { Messaging, deleteToken, getToken, isSupported, onMessage } from '@angular/fire/messaging';
import { Router } from '@angular/router';
import pushConfig from '../push.config.json';
import { TimeoutError, withTimeout } from '../timeout';
import { NoticeService } from './notice.service';

/** Cómo están los avisos en este navegador. */
export type PushStatus = 'checking' | 'off' | 'working' | 'on' | 'blocked' | 'unsupported' | 'missingKey' | 'failed';

/** Qué se le dice al entrenador cuando no se pueden activar. */
const PROBLEMS: Partial<Record<PushStatus, string>> = {
  blocked: 'Notifications are blocked. Allow them for this site in the browser settings and reload the page.',
  unsupported: 'This browser does not support push notifications.',
  missingKey:
    'Notifications are not set up yet: add the public VAPID key from the Firebase console to src/app/push.config.json.',
};

// Solo mostramos la etapa y el código. Los mensajes completos pueden incluir datos del dispositivo.
const STEPS = {
  permission: 'The browser could not request notification permission. Check the permissions for this site.',
  worker: 'The notification service could not start. Reload the page and try again.',
  subscription: 'This browser could not subscribe to push notifications. Try a regular window in another browser.',
  registration: 'Firebase could not register this browser for push notifications. Try again.',
  save: 'The app could not save this browser in Firestore. Check your coach sign-in and connection.',
};

/** La página del entrenamiento o del partido del que habla un aviso. */
function pageOf(data: Record<string, string> = {}): string | undefined {
  if (data['trainingId']) return `/trainings/${data['trainingId']}`;
  if (data['matchId']) return `/matches/${data['matchId']}`;
  return undefined; // los mensajes de prueba de la consola de Firebase no llevan ninguno
}

/** Todo lo de los avisos push: el permiso, el token y los mensajes que llegan. */
@Injectable({ providedIn: 'root' })
export class PushService {
  private readonly firestore = inject(Firestore);
  private readonly injector = inject(EnvironmentInjector);
  private readonly router = inject(Router);
  private readonly notices = inject(NoticeService);
  private listening = false;

  readonly status = signal<PushStatus>('checking');

  /** Se llama al entrar el entrenador: solo él recibe avisos en la web. No pide ningún permiso. */
  async start(): Promise<void> {
    if (!(await this.run(() => isSupported()))) {
      this.status.set('unsupported');
      return;
    }

    this.listen();

    if (pushConfig.vapidKey.startsWith('YOUR_')) {
      this.status.set('missingKey');
    } else if (Notification.permission === 'denied') {
      this.status.set('blocked');
    } else if (Notification.permission === 'granted') {
      // Ya se dio permiso otro día: se guarda el token otra vez, por si ha cambiado
      await this.connect();
    } else {
      this.status.set('off');
    }
  }

  /** El botón de la cabecera: pide permiso y registra este navegador. */
  async enable(): Promise<void> {
    const status = this.status();

    if (status === 'off' || status === 'failed') {
      this.status.set('working');
      let permission = Notification.permission;
      if (permission === 'default') {
        try {
          permission = await Notification.requestPermission();
        } catch (err) {
          this.fail('permission', err);
          return;
        }
      }

      if (permission === 'granted') {
        await this.connect();
      } else {
        // "default" es que ha cerrado la pregunta sin contestar: puede volver a intentarlo
        this.status.set(permission === 'denied' ? 'blocked' : 'off');
      }
    }

    const problem = PROBLEMS[this.status()];
    if (problem) this.notices.show({ kind: 'danger', text: problem });
  }

  /** Al cerrar sesión: el token deja de valer y este navegador ya no recibe avisos. */
  async stop(): Promise<void> {
    if (this.status() === 'on') {
      await this.run(() => deleteToken(this.injector.get(Messaging))).catch((err) =>
        console.error('Could not turn off the notifications:', err),
      );
    }
    this.status.set('checking');
  }

  /** Pide el token a Firebase Cloud Messaging y lo guarda en `devices`. */
  private async connect(): Promise<void> {
    this.status.set('working');
    let step: keyof typeof STEPS = 'worker';
    try {
      await navigator.serviceWorker.register('/firebase-messaging-sw.js');
      // La primera vez tarda un momento en activarse, y sin él activo no hay token
      const serviceWorkerRegistration = await withTimeout(navigator.serviceWorker.ready);
      step = 'subscription';
      const token = await this.run(() =>
        getToken(this.injector.get(Messaging), { vapidKey: pushConfig.vapidKey, serviceWorkerRegistration }),
      );

      step = 'save';
      // El id del documento es el token: si se repite, no se crea otro dispositivo
      await withTimeout(
        this.run(() =>
          setDoc(doc(this.firestore, 'devices', token), {
            platform: 'web',
            role: 'coach',
            playerId: null,
            updatedAt: serverTimestamp(),
          }),
        ),
      );
      this.status.set('on');
    } catch (err) {
      this.fail(step, err);
    }
  }

  private fail(step: keyof typeof STEPS, err: unknown): void {
    let code = err instanceof Error ? err.name : 'Error';
    if (err instanceof TimeoutError) code = 'timeout';
    if (err && typeof err === 'object' && 'code' in err && typeof err.code === 'string') {
      if (/^[a-z-]+(\/[a-z-]+)?$/.test(err.code)) code = err.code;
    }
    if (step === 'subscription' && /^(messaging|installations)\//.test(code)) step = 'registration';
    this.status.set('failed');
    this.notices.show({ kind: 'danger', text: `${STEPS[step]} (${code})` });
  }

  private listen(): void {
    if (this.listening) return; // ya se hizo en una sesión anterior
    this.listening = true;

    // Con la app a la vista, el navegador no enseña el aviso: lo enseñamos nosotros
    this.run(() =>
      onMessage(this.injector.get(Messaging), (message) =>
        this.notices.show({
          kind: 'push',
          title: message.notification?.title,
          text: message.notification?.body ?? '',
          page: pageOf(message.data),
        }),
      ),
    );

    // Al tocar un aviso del sistema, el service worker nos pasa los datos del aviso
    navigator.serviceWorker.addEventListener('message', (event) => {
      const page = event.data?.type === 'open-notice' ? pageOf(event.data.notice) : undefined;
      if (page) this.router.navigateByUrl(page);
    });
  }

  /** AngularFire pide llamar a Firebase dentro del contexto de inyección de Angular. */
  private run<T>(call: () => T): T {
    return runInInjectionContext(this.injector, call);
  }
}
