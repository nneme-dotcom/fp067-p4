import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { logger } from 'firebase-functions';
import type { Device, Notice } from './models.js';
import { tokensFor } from './notices.js';

// FCM admite como mucho 500 dispositivos en cada envío
const MAX_DEVICES = 500;
const NOT_REGISTERED = 'messaging/registration-token-not-registered';

export async function loadDevices(): Promise<Device[]> {
  const snapshot = await getFirestore().collection('devices').limit(MAX_DEVICES).get();
  return snapshot.docs.map((doc) => ({ ...doc.data(), token: doc.id }) as Device);
}

// Envía cada aviso a sus dispositivos. `data` viaja dentro del mensaje para que la app sepa qué abrir.
export async function sendNotices(
  notices: Notice[],
  devices: Device[],
  data: Record<string, string>,
): Promise<void> {
  for (const notice of notices) {
    const tokens = tokensFor(notice.to, devices);
    if (tokens.length > 0) await sendToTokens(tokens, notice, data);
  }
}

async function sendToTokens(tokens: string[], notice: Notice, data: Record<string, string>): Promise<void> {
  const result = await getMessaging().sendEachForMulticast({
    tokens,
    notification: { title: notice.title, body: notice.body },
    data,
    android: { priority: 'high', notification: { channelId: 'trainings' } },
  });
  // Sin el título del aviso, porque puede llevar el nombre de una jugadora
  logger.info(`${data.type} ${data.trainingId ?? data.matchId}: ${result.successCount} sent, ${result.failureCount} failed`);

  // Las respuestas vienen en el mismo orden que los tokens
  for (const [i, response] of result.responses.entries()) {
    if (response.success) continue;
    if (response.error?.code === NOT_REGISTERED) {
      // App desinstalada o permiso retirado: ese token ya no sirve
      await getFirestore().collection('devices').doc(tokens[i]).delete();
    } else {
      logger.warn('Push not sent', { code: response.error?.code, message: response.error?.message });
    }
  }
}
