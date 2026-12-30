# Mamadon

App web progresiva de entrenamiento de fuerza en casa: ocho semanas, cinco sesiones por semana. HTML, CSS y JavaScript sin dependencias ni compilación.

- `js/plan.js`: rutina base. `js/logica.js`: reglas y cálculos. `js/store.js`: registros y validación de copias. `js/app.js`: pantallas.
- Los registros se guardan solo en el dispositivo, bajo la clave `mamadon:datos`. No cambies esa clave.
- Para publicar una versión, cambia `VERSION` en `sw.js` y en `js/plan.js`, y sube los cambios a `main`. GitHub Pages publica desde esa rama.
