// Firebase ejecuta esto antes de desplegar. Siempre falla: este proyecto solo funciona en local,
// y publicar firestore.p4.rules borraría las reglas que usan las otras apps del mismo proyecto.
console.error('This project runs only in the local emulators. Nothing is deployed.');
process.exit(1);
