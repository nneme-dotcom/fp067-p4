// FCM no tiene emulador. Este fichero se carga antes que las funciones y cambia el envío real
// por uno falso que apunta cada mensaje en un fichero. Los tokens "expired..." fallan como si
// la app estuviera desinstalada, y los "broken...", por un problema del servidor.
import { appendFileSync } from 'node:fs';
import { Messaging } from 'firebase-admin/messaging';

Messaging.prototype.sendEachForMulticast = async (message) => {
  appendFileSync(process.env.SENT_FILE, JSON.stringify(message) + '\n');
  const responses = message.tokens.map((token) =>
    token.startsWith('expired')
      ? { success: false, error: { code: 'messaging/registration-token-not-registered' } }
      : token.startsWith('broken')
        ? { success: false, error: { code: 'messaging/internal-error', message: 'fake error' } }
        : { success: true, messageId: 'fake' },
  );
  const successCount = responses.filter((r) => r.success).length;
  return { responses, successCount, failureCount: responses.length - successCount };
};
