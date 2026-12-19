// Firebase ejecuta esto antes de publicar las reglas de Firestore.
// El proyecto del P2 y el P3 lo usan también otras apps, con sus propias reglas: publicar ahí las
// de este repo las borraría. En cualquier otro proyecto se puede publicar.
const SHARED_PROJECT = 'fp451-9b6d0';

if (process.env.GCLOUD_PROJECT === SHARED_PROJECT) {
  console.error(`The Firestore rules of ${SHARED_PROJECT} are shared with other apps. They are not deployed from here.`);
  process.exit(1);
}
