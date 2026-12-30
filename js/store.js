// Registros del usuario. Todo queda en este dispositivo, bajo una clave propia de esta app.
// La clave no debe cambiar entre versiones: el sitio comparte origen con otras apps de GitHub Pages.
import { DIAS, DESCANSOS, SEMANAS, ejercicioPorId, diaPorId } from './plan.js';

export const CLAVE = 'mamadon:datos';
export const CLAVE_DANADA = 'mamadon:datos-ilegibles';
export const ESQUEMA = 1;

export const nuevoCiclo = n => ({ n, creado: new Date().toISOString(), inicio: null, ancla: null, intentos: {}, mover: {}, cerrado: null });
export const vacio = () => ({
  app: 'mamadon', esquema: ESQUEMA,
  ajustes: { descanso: { basico: DESCANSOS.basico.base, ligero: DESCANSOS.ligero.base, encogimiento: DESCANSOS.encogimiento.base }, primerLado: 'izq' },
  referencias: { dominadas: '', curl: '', nota: '' },
  ciclo: 1, ciclos: [nuevoCiclo(1)], sesiones: {}, medidas: {}, descansoActivo: null
});

export class ErrorCopia extends Error {}

// ---------- Validación ----------
const falla = m => { throw new ErrorCopia(m); };
const esObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const obj = (v, n) => esObj(v) ? v : falla(`«${n}» no tiene el formato esperado.`);
const texto = (v, max = 2000) => v == null ? '' : typeof v === 'string' ? v.slice(0, max) : falla('Hay un texto con formato incorrecto.');
const num = (v, n, a, b, nulo = false) => (v == null && nulo) ? null : (typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b) ? v : falla(`Hay un valor de ${n} fuera de rango.`);
const ent = (v, n, a, b, nulo = false) => { const x = num(v, n, a, b, nulo); return x === null || Number.isInteger(x) ? x : falla(`Hay un valor de ${n} que debe ser entero.`); };
const uno = (v, n, op) => op.includes(v) ? v : falla(`Hay un valor de ${n} que esta app no reconoce.`);
export const esFecha = v => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const [a, m, d] = v.split('-').map(Number), f = new Date(a, m - 1, d, 12);
  return f.getFullYear() === a && f.getMonth() === m - 1 && f.getDate() === d;
};
const fecha = (v, nulo = false) => (v == null && nulo) ? null : esFecha(v) ? v : falla('Hay una fecha incorrecta.');
const instante = (v, nulo = false) => (v == null && nulo) ? null : (typeof v === 'string' && !Number.isNaN(Date.parse(v))) ? v : falla('Hay una hora incorrecta.');

const medida = (v) => { obj(v, 'dato'); return { kg: num(v.kg, 'carga', 0, 1000, true), reps: ent(v.reps, 'repeticiones', 1, 999) }; };

function limpiarSerie(s, ej) {
  obj(s, 'serie');
  const r = {
    id: texto(s.id, 60) || idUnico(), hora: instante(s.hora),
    rir: ent(s.rir, 'RIR', 0, 10, true), nota: texto(s.nota),
    ritmo: ej.bajada ? uno(s.ritmo, 'bajada', [3, 4]) : null,
    agarre: ej.agarre ? uno(s.agarre, 'agarre', ['prono', 'neutro']) : null
  };
  if (ej.lado) { obj(s.lados, 'lados'); r.lados = { izq: medida(s.lados.izq), der: medida(s.lados.der) }; }
  else Object.assign(r, medida(s));
  return r;
}

const mapaEj = (o, fn) => {
  const r = {};
  for (const [k, v] of Object.entries(o == null ? {} : obj(o, 'ejercicios'))) {
    const ej = ejercicioPorId(k);
    if (!ej || ej.tipo !== 'series') falla('La copia nombra un ejercicio que no está en el plan.');
    r[k] = fn(v, ej);
  }
  return r;
};

export const idSesion = (ciclo, semana, intento, dia) => `c${ciclo}-s${semana}-i${intento}-${dia}`;

function limpiarSesion(s, clave) {
  obj(s, 'sesión');
  const dia = uno(s.dia, 'día', DIAS.map(d => d.id));
  const r = {
    ciclo: ent(s.ciclo, 'ciclo', 1, 999), semana: ent(s.semana, 'semana', 1, SEMANAS), intento: ent(s.intento, 'intento', 1, 999), dia,
    estado: uno(s.estado, 'estado', ['curso', 'terminada']),
    fecha: fecha(s.fecha), inicio: instante(s.inicio), fin: instante(s.fin, true), tocada: instante(s.tocada),
    duracion: num(s.duracion, 'duración', 0, 1e7, true),
    pos: ent(s.pos, 'posición', 1, diaPorId(dia).ejercicios.length),
    abdomen: s.abdomen === true, extraPantorrilla: s.extraPantorrilla === true, nota: texto(s.nota),
    ritmos: mapaEj(s.ritmos, v => uno(v, 'bajada', [3, 4])),
    agarres: mapaEj(s.agarres, v => uno(v, 'agarre', ['prono', 'neutro'])),
    menos: mapaEj(s.menos, v => ent(v, 'series quitadas', 0, 3)),
    fatiga: mapaEj(s.fatiga, v => v === true),
    metas: mapaEj(s.metas, v => { obj(v, 'meta'); if (!Array.isArray(v.reps)) falla('Hay una meta incorrecta.'); return { kg: num(v.kg, 'carga', 0, 1000, true), reps: v.reps.slice(0, 6).map(x => ent(x, 'repeticiones', 1, 999)), ritmo: v.ritmo == null ? null : uno(v.ritmo, 'bajada', [3, 4]), texto: texto(v.texto, 300) }; }),
    borradores: mapaEj(s.borradores, v => { obj(v, 'borrador'); const b = {}; for (const c of ['kg', 'reps', 'kg_izq', 'reps_izq', 'kg_der', 'reps_der', 'rir', 'nota']) if (v[c] != null) b[c] = texto(v[c]); return b; }),
    series: mapaEj(s.series, (v, ej) => { if (!Array.isArray(v) || v.length > 3) falla('Hay más series de las que admite el plan.'); return v.map(x => limpiarSerie(x, ej)); }),
    omitido: Array.isArray(s.omitido) ? s.omitido.slice(0, 10).map(x => texto(x, 200)) : []
  };
  r.id = idSesion(r.ciclo, r.semana, r.intento, r.dia);
  if (clave !== r.id) falla('El identificador de una sesión no coincide con su contenido.');
  for (const k of ['series', 'ritmos', 'agarres', 'menos', 'fatiga', 'metas', 'borradores'])
    for (const id of Object.keys(r[k])) if (!id.startsWith(dia)) falla('Hay un ejercicio guardado en un día que no le corresponde.');
  if (r.estado === 'terminada' && !r.fin) falla('Hay una sesión terminada sin hora de cierre.');
  return r;
}

// Devuelve datos limpios o lanza ErrorCopia. Nunca toca lo guardado.
export function validar(d) {
  if (!esObj(d) || d.app !== 'mamadon') falla('Este archivo no es una copia de Mamadon.');
  if (d.esquema !== ESQUEMA) falla('La copia viene de una versión que esta app no puede leer. Actualiza la app e inténtalo de nuevo.');
  const r = vacio();
  const aj = obj(d.ajustes, 'ajustes'), des = obj(aj.descanso, 'descansos');
  for (const k of Object.keys(DESCANSOS)) r.ajustes.descanso[k] = ent(des[k], 'descanso', DESCANSOS[k].min, DESCANSOS[k].max);
  r.ajustes.primerLado = uno(aj.primerLado, 'lado', ['izq', 'der']);
  const ref = d.referencias == null ? {} : obj(d.referencias, 'referencias');
  for (const k of Object.keys(r.referencias)) r.referencias[k] = texto(ref[k]);
  if (!Array.isArray(d.ciclos) || !d.ciclos.length) falla('La copia no contiene ciclos.');
  r.ciclos = d.ciclos.map((c, i) => {
    obj(c, 'ciclo');
    if (c.n !== i + 1) falla('Los ciclos de la copia no están en orden.');
    const o = { n: c.n, creado: instante(c.creado), inicio: fecha(c.inicio, true), ancla: null, intentos: {}, mover: {}, cerrado: instante(c.cerrado, true) };
    if (c.ancla != null) { obj(c.ancla, 'semana actual'); o.ancla = { semana: ent(c.ancla.semana, 'semana', 1, SEMANAS), lunes: fecha(c.ancla.lunes) }; }
    for (const [k, v] of Object.entries(obj(c.intentos, 'intentos'))) { ent(Number(k), 'semana', 1, SEMANAS); o.intentos[k] = ent(v, 'intento', 1, 999); }
    for (const [k, v] of Object.entries(obj(c.mover, 'fechas'))) { if (!/^[1-8]-\d{1,3}-(lun|mar|mie|jue|vie)$/.test(k)) falla('Hay una sesión reprogramada incorrecta.'); o.mover[k] = fecha(v); }
    return o;
  });
  r.ciclo = ent(d.ciclo, 'ciclo actual', 1, r.ciclos.length);
  for (const [k, v] of Object.entries(obj(d.sesiones, 'sesiones'))) {
    const s = limpiarSesion(v, k);
    if (s.ciclo > r.ciclos.length || s.intento > (r.ciclos[s.ciclo - 1].intentos[s.semana] || 1)) falla('Hay una sesión de un ciclo o intento que no existe.');
    r.sesiones[k] = s;
  }
  for (const [k, v] of Object.entries(obj(d.medidas, 'medidas'))) {
    fecha(k); obj(v, 'medida');
    r.medidas[k] = { peso: num(v.peso, 'peso', 20, 400, true), cintura: num(v.cintura, 'cintura', 30, 300, true), nota: texto(v.nota) };
  }
  const t = d.descansoActivo;
  if (esObj(t) && r.sesiones[t.sesion] && ejercicioPorId(t.ejercicio) && Number.isFinite(t.total) && (Number.isFinite(t.termina) || Number.isFinite(t.pausa)))
    r.descansoActivo = { sesion: t.sesion, ejercicio: t.ejercicio, total: t.total, termina: Number.isFinite(t.termina) ? t.termina : null, pausa: Number.isFinite(t.pausa) ? t.pausa : null, mini: t.mini === true };
  return r;
}

export function leerCopia(textoJson) {
  let d;
  try { d = JSON.parse(String(textoJson).replace(/^\uFEFF/, '')); } catch { falla('El archivo no contiene un JSON válido.'); }
  return validar(d);
}

export const idUnico = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// ---------- Persistencia ----------
export const estado = { datos: vacio(), error: null };

export function cargar() {
  let bruto = null;
  try { bruto = localStorage.getItem(CLAVE); }
  catch { estado.error = 'Este navegador no permite guardar datos. Lo que registres se perderá al cerrar.'; return; }
  if (bruto === null) { estado.datos = vacio(); return; }
  try { estado.datos = leerCopia(bruto); }
  catch {
    // Conserva el contenido ilegible antes de que un nuevo registro lo reemplace.
    estado.datos = vacio();
    estado.ilegible = bruto;
    try { localStorage.setItem(CLAVE_DANADA, bruto); estado.error = 'No se pudieron leer los registros guardados. Descarga el archivo original antes de seguir.'; }
    catch { estado.error = 'No se pudieron leer los registros guardados. Descarga el archivo original ahora.'; }
  }
}

export function guardar() {
  try {
    const t = JSON.stringify(estado.datos);
    localStorage.setItem(CLAVE, t);
    if (localStorage.getItem(CLAVE) !== t) throw new Error('sin confirmar');
    if (!estado.ilegible) estado.error = null;
    return true;
  } catch {
    estado.error = 'No se pudo guardar en este dispositivo. Descarga una copia ahora para no perder tus registros.';
    return false;
  }
}
export const cambiar = fn => { const r = fn(estado.datos); guardar(); return r; };
export const reemplazar = d => { const antes = estado.datos; estado.datos = d; if (!guardar()) { estado.datos = antes; return false; } estado.ilegible = null; estado.error = null; return true; };
