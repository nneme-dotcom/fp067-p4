// FCM no tiene emulador. Este fichero se carga antes que las funciones y cambia el envío real
// por uno falso que apunta cada mensaje en un fichero. Los tokens "expired..." fallan como si
// la app estuviera desinstalada.
import { appendFileSync } from 'node:fs';
import { Messaging } from 'firebase-admin/messaging';

Messaging.prototype.sendEachForMulticast = async (message) => {
  appendFileSync(process.env.SENT_FILE, JSON.stringify(message) + '\n');
  const responses = message.tokens.map((token) =>
    token.startsWith('expired')
      ? { success: false, error: { code: 'messaging/registration-token-not-registered' } }
      : { success: true, messageId: 'fake' },
  );
  const successCount = responses.filter((r) => r.success).length;
  return { responses, successCount, failureCount: responses.length - successCount };
};
