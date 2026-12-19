// Lectura de la colección `drills` de Firestore.
// Los drills solo se leen: la biblioteca la mantiene el entrenador.
import { collection, doc, getDoc, getDocs } from 'firebase/firestore/lite';
import { db } from '../firebase';
import { Drill } from '../models/drill';

const COLLECTION = 'drills';

// Guardo la última lista leída para no volver a pedirla a Firebase
// al abrir un drill o su vídeo (las pantallas solo reciben el id).
let cache: Drill[] | null = null;

/** Lee todos los drills, sin los retirados (retired: true), ordenados por nombre. */
export async function getDrills(): Promise<Drill[]> {
  const snapshot = await getDocs(collection(db, COLLECTION));
  const drills = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }) as Drill).filter((drill) => !drill.retired);
  // Si a un documento le falta el nombre, se ordena como texto vacío en vez de romper la lista.
  cache = drills.sort((a, b) => (a.name ?? '').localeCompare(b.name ?? ''));
  return cache;
}

/**
 * Un drill por su id. Si ya está en la lista leída, no se pide nada a Firebase.
 * Si no (por ejemplo, al abrir directamente la dirección /drill/<id> en la web), se lee ese documento.
 * Devuelve null si no existe o está retirado.
 */
export async function getDrill(id: string): Promise<Drill | null> {
  const cached = cache?.find((drill) => drill.id === id);
  if (cached) return cached;

  const snapshot = await getDoc(doc(db, COLLECTION, id));
  if (!snapshot.exists()) return null;
  const drill = { id: snapshot.id, ...snapshot.data() } as Drill;
  return drill.retired ? null : drill;
}
