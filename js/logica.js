// Reglas del plan y cálculos. Funciones puras: reciben los datos y no tocan la pantalla.
import { DIAS, TABLA, SEMANAS, diaPorId, ejercicioPorId } from './plan.js';
import { idSesion } from './store.js';

// ---------- Fechas locales ----------
const dos = n => String(n).padStart(2, '0');
export const iso = d => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
export const deIso = s => { const [a, m, d] = s.split('-').map(Number); return new Date(a, m - 1, d, 12); };
export const hoy = () => iso(new Date());
export const sumarDias = (s, n) => { const d = deIso(s); d.setDate(d.getDate() + n); return iso(d); };
export const diaSemana = s => (deIso(s).getDay() + 6) % 7; // 0 = lunes
export const lunesDe = s => sumarDias(s, -diaSemana(s));
export const semanasEntre = (a, b) => Math.round((deIso(b) - deIso(a)) / 6048e5);
export const fechaLarga = s => deIso(s).toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' });
export const fechaCorta = s => deIso(s).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' }).replace(/\./g, '').replace(' de ', ' ');
export const fechaConAnio = s => deIso(s).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' }).replace(/\./g, '').replace(/ de /g, ' ');

// ---------- Números ----------
export const nKg = n => Number(n).toLocaleString('es-CO', { maximumFractionDigits: 2, useGrouping: false });
export const leerDecimal = t => {
  const s = String(t ?? '').trim().replace(',', '.');
  if (s === '') return null;
  return /^\d{1,4}(\.\d{0,2})?$|^\.\d{1,2}$/.test(s) ? Number(s) : NaN;
};
export const leerEntero = t => { const s = String(t ?? '').trim(); return s === '' ? null : /^\d{1,3}$/.test(s) ? Number(s) : NaN; };
export const reloj = seg => { const s = Math.max(0, Math.ceil(seg)); return `${Math.floor(s / 60)}:${dos(s % 60)}`; };
export const duracionTexto = seg => { const m = Math.round(seg / 60); return m < 1 ? 'menos de 1 min' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
export const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

// ---------- Plan ----------
export const deSeries = dia => diaPorId(dia).ejercicios.filter(x => x.tipo === 'series');
export function seriesPlan(ej, semana, sesion) {
  if (ej.tipo !== 'series') return 0;
  let n = TABLA[semana].series[ej.pos - 1];
  if (ej.pantorrilla && semana >= 5 && sesion?.extraPantorrilla) n = 3;
  return Math.max(0, n - (sesion?.menos[ej.id] || 0));
}
export const totalSeries = (dia, semana, sesion) => deSeries(dia).reduce((t, x) => t + seriesPlan(x, semana, sesion), 0);
export const rango = ej => `${ej.min} a ${ej.max}${ej.lado ? ` por ${ej.lado}` : ''}${ej.unidad === 'recorridos' ? ' recorridos' : ''}`;
export const hechas = (s, id) => s?.series[id]?.length || 0;
export const seriesHechas = s => Object.values(s.series).reduce((t, x) => t + x.length, 0);

export function ritmoDe(datos, s, ej) {
  if (!ej.bajada) return null;
  return s.semana < 3 ? 3 : (s.ritmos[ej.id] || ritmoPreferido(datos, ej, s) || 4);
}
// Recuerda la última elección hecha desde la semana 3 para el mismo ejercicio.
function ritmoPreferido(datos, ej, actual) {
  const l = Object.values(datos.sesiones).filter(x => x.id !== actual.id && x.semana >= 3 && x.ritmos[ej.id] && x.inicio < actual.inicio);
  return l.sort((a, b) => (a.inicio < b.inicio ? 1 : -1))[0]?.ritmos[ej.id];
}
export const ritmoSugerido = (datos, semana, ej) => ej.bajada ? ritmoDe(datos, { id: '', semana, inicio: '9999', ritmos: {} }, ej) : null;
export const fraseBajada = (ej, r) => `1 s hasta la mitad y ${r - 1} s para ${ej.fin}`;
export function agarreDe(datos, s, ej) {
  if (!ej.agarre) return null;
  if (!ej.eligeAgarre) return ej.agarre;
  if (s.agarres[ej.id]) return s.agarres[ej.id];
  const l = Object.values(datos.sesiones).filter(x => x.agarres[ej.id] && x.inicio < s.inicio).sort((a, b) => (a.inicio < b.inicio ? 1 : -1));
  return l[0]?.agarres[ej.id] || ej.agarre;
}

export const completo = (s, ej) => ej.tipo === 'abdomen' ? s.abdomen : hechas(s, ej.id) >= seriesPlan(ej, s.semana, s);
export const pendientes = s => diaPorId(s.dia).ejercicios.filter(x => !completo(s, x));
export function siguientePos(s, desde) {
  const l = diaPorId(s.dia).ejercicios, orden = [...l.slice(desde), ...l.slice(0, desde)];
  return orden.find(x => !completo(s, x))?.pos || null;
}
export const textoOmitido = s => pendientes(s).map(x => {
  if (x.tipo === 'abdomen') return 'Abdomen · bloque sin marcar';
  const f = seriesPlan(x, s.semana, s) - hechas(s, x.id);
  return `${x.nombre} · ${plural(f, 'serie', 'series')}`;
});

// ---------- Calendario ----------
export const cicloActual = d => d.ciclos[d.ciclo - 1];
export const intentoDe = (c, semana) => c.intentos[semana] || 1;
export function sesionDe(d, c, semana, dia, intento = intentoDe(c, semana)) { return d.sesiones[idSesion(c.n, semana, intento, dia)]; }
export const claveMover = (c, semana, dia) => `${semana}-${intentoDe(c, semana)}-${dia}`;

export function semanaActual(c, f = hoy()) {
  if (!c.ancla) return { semana: 1, estado: 'sin-inicio' };
  const n = semanasEntre(c.ancla.lunes, lunesDe(f)), w = c.ancla.semana + n;
  if (n < 0 || (c.inicio && f < c.inicio)) return { semana: c.ancla.semana, estado: 'antes' };
  if (w > SEMANAS) return { semana: SEMANAS, estado: 'fuera' };
  return { semana: w, estado: 'dentro' };
}
// Fecha prevista. Las semanas anteriores al ancla ya no tienen fecha en el calendario.
export function fechaPrevista(c, semana, dia) {
  const m = c.mover[claveMover(c, semana, dia)];
  if (m) return m;
  if (!c.ancla || semana < c.ancla.semana) return null;
  return sumarDias(c.ancla.lunes, 7 * (semana - c.ancla.semana) + diaPorId(dia).indice);
}
export const terminadasSemana = (d, c, semana, intento) => DIAS.filter(x => sesionDe(d, c, semana, x.id, intento)?.estado === 'terminada').length;
export const terminadasCiclo = (d, c) => { let t = 0; for (let w = 1; w <= SEMANAS; w++) t += terminadasSemana(d, c, w); return t; };

export function agendaDe(d, f = hoy()) {
  const c = cicloActual(d), sem = semanaActual(c, f), r = { ciclo: c, ...sem, principal: null, pendientes: [], motivo: '' };
  const vigente = s => s.estado === 'curso' && s.ciclo === c.n && s.intento === intentoDe(c, s.semana);
  const curso = Object.values(d.sesiones).filter(vigente).sort((a, b) => (a.tocada < b.tocada ? 1 : -1))[0];
  const libre = (w, dia) => sesionDe(d, c, w, dia)?.estado !== 'terminada';
  for (const x of DIAS) {
    if (!libre(sem.semana, x.id)) continue;
    const p = fechaPrevista(c, sem.semana, x.id);
    if (sem.estado === 'fuera' || (sem.estado === 'dentro' && p && p < f)) r.pendientes.push({ semana: sem.semana, dia: x.id });
  }
  const pon = (semana, dia, motivo) => { r.principal = { semana, dia }; r.motivo = motivo; return r; };
  if (curso) return pon(curso.semana, curso.dia, 'curso');
  const cambio = Object.entries(c.mover).filter(([, v]) => v === f).map(([k]) => k.split('-'))
    .find(([w, i, dia]) => Number(i) === intentoDe(c, w) && libre(Number(w), dia));
  if (cambio) return pon(Number(cambio[0]), cambio[2], 'movida');
  const i = diaSemana(f);
  if (terminadasCiclo(d, c) === SEMANAS * DIAS.length) { r.motivo = 'completo'; return r; }
  if (sem.estado === 'sin-inicio') return pon(1, DIAS[i]?.id || 'lun', 'primera');
  if (sem.estado === 'antes') {
    const abiertas = DIAS.filter(y => libre(sem.semana, y.id)), ini = c.inicio > f ? c.inicio : c.ancla.lunes;
    const x = abiertas.find(y => c.mover[claveMover(c, sem.semana, y.id)] === ini) || abiertas.find(y => fechaPrevista(c, sem.semana, y.id) >= ini) || abiertas[0];
    r.empieza = x && fechaPrevista(c, sem.semana, x.id);
    return x ? pon(sem.semana, x.id, 'antes') : r;
  }
  if (sem.estado === 'fuera') { r.motivo = 'fuera'; return r; }
  if (i > 4) { r.motivo = 'descanso'; return r; }
  const dia = DIAS[i].id, p = fechaPrevista(c, sem.semana, dia);
  if (!libre(sem.semana, dia)) { r.motivo = 'hecha'; r.hecha = { semana: sem.semana, dia }; return r; }
  if (p !== f) { r.motivo = 'aplazada'; r.aplazada = { dia, fecha: p }; return r; }
  return pon(sem.semana, dia, 'hoy');
}

export function crearSesion(d, semana, dia, ahora = new Date()) {
  const c = cicloActual(d), intento = intentoDe(c, semana), id = idSesion(c.n, semana, intento, dia);
  if (d.sesiones[id]) return d.sesiones[id];
  const f = iso(ahora), t = ahora.toISOString();
  if (!c.ancla) {
    // Si empieza en fin de semana, la semana del plan arranca el lunes siguiente.
    const finde = diaSemana(f) > 4;
    c.ancla = { semana, lunes: finde ? sumarDias(lunesDe(f), 7) : lunesDe(f) };
    c.inicio = f;
  } else if (c.inicio && f < c.inicio) {
    c.inicio = f;
    if (lunesDe(f) < c.ancla.lunes && diaSemana(f) < 5) c.ancla = { semana, lunes: lunesDe(f) };
  }
  d.sesiones[id] = {
    id, ciclo: c.n, semana, intento, dia, estado: 'curso', fecha: f, inicio: t, fin: null, tocada: t, duracion: null, pos: 1,
    abdomen: false, extraPantorrilla: false, nota: '', ritmos: {}, agarres: {}, menos: {}, fatiga: {}, metas: {}, borradores: {}, series: {}, omitido: []
  };
  return d.sesiones[id];
}

// Tiempo activo: ignora pausas largas, por si la sesión se retoma otro día.
export function calcularDuracion(s, fin) {
  const h = [s.inicio, ...Object.values(s.series).flat().map(x => x.hora), fin].map(Date.parse).sort((a, b) => a - b);
  let t = 0;
  for (let i = 1; i < h.length; i++) t += Math.min(h[i] - h[i - 1], 30 * 60e3);
  return Math.round(t / 1000);
}
export function terminar(d, id, ahora = new Date()) {
  const s = d.sesiones[id];
  if (s.estado === 'terminada') return s;
  s.fin = ahora.toISOString(); s.estado = 'terminada'; s.tocada = s.fin;
  s.duracion = calcularDuracion(s, s.fin); s.omitido = textoOmitido(s); s.borradores = {};
  if (d.descansoActivo?.sesion === id) d.descansoActivo = null;
  return s;
}
export function repetirSemana(d, semana, lunes) {
  const c = cicloActual(d);
  c.intentos[semana] = intentoDe(c, semana) + 1;
  c.ancla = { semana, lunes };
  if (!c.inicio) c.inicio = lunes;
}

// ---------- Resultados ----------
export const repsDe = x => x.lados ? Math.min(x.lados.izq.reps, x.lados.der.reps) : x.reps;
export const kgDe = x => { if (!x.lados) return x.kg; const v = [x.lados.izq.kg, x.lados.der.kg].filter(k => k != null); return v.length ? Math.min(...v) : null; };
const kgTexto = k => k == null ? '' : `${nKg(k)} kg × `;
export function serieTexto(x, ej) {
  const u = ej?.unidad === 'recorridos' ? (x.reps === 1 ? ' recorrido' : ' recorridos') : '';
  if (!x.lados) return kgTexto(x.kg) + x.reps + u;
  const { izq, der } = x.lados;
  if (izq.kg === der.kg && izq.reps === der.reps) return `${kgTexto(izq.kg)}${izq.reps} por lado`;
  return `Izq. ${kgTexto(izq.kg)}${izq.reps} / Der. ${kgTexto(der.kg)}${der.reps}`;
}
export const resumenSeries = (l, ej) => {
  if (!l.length) return '';
  const k = kgDe(l[0]);
  if (l.every(x => (!x.lados || (x.lados.izq.kg === x.lados.der.kg && x.lados.izq.reps === x.lados.der.reps)) && kgDe(x) === k))
    return `${kgTexto(k)}${l.map(repsDe).join(', ')}${ej.lado ? ' por lado' : ''}${ej.unidad === 'recorridos' ? ' recorridos' : ''}`;
  return l.map(x => serieTexto(x, ej)).join(' · ');
};

// Resultados comparables del mismo ejercicio y día. Las series se separan por ritmo y agarre.
export function historial(d, ejId, { antesDe = null, ritmo = null, agarre = null, ciclo = null } = {}) {
  const r = [];
  for (const s of Object.values(d.sesiones)) {
    if (antesDe && (s.id === antesDe.id || s.inicio >= antesDe.inicio)) continue;
    if (ciclo && s.ciclo !== ciclo) continue;
    const grupos = new Map();
    for (const x of s.series[ejId] || []) {
      if ((ritmo && x.ritmo !== ritmo) || (agarre && x.agarre !== agarre)) continue;
      const k = `${x.ritmo}|${x.agarre}`;
      if (!grupos.has(k)) grupos.set(k, []);
      grupos.get(k).push(x);
    }
    for (const series of grupos.values()) r.push({ sesion: s, series, ritmo: series[0].ritmo, agarre: series[0].agarre, hora: series[series.length - 1].hora });
  }
  return r.sort((a, b) => (a.sesion.inicio === b.sesion.inicio ? (a.hora < b.hora ? -1 : 1) : a.sesion.inicio < b.sesion.inicio ? -1 : 1));
}

// Meta sugerida. Nunca se aplica sola: la pantalla pide confirmación.
export function sugerir(d, s, ej) {
  const ritmo = ritmoDe(d, s, ej), agarre = agarreDe(d, s, ej), n = seriesPlan(ej, s.semana, s);
  const todas = historial(d, ej.id, { antesDe: s, agarre }), ultimo = todas[todas.length - 1];
  const u = ej.unidad === 'recorridos' ? 'recorridos' : 'repeticiones';
  if (!ultimo) return { tipo: 'sin-datos', texto: `Sin registro previo${ej.eligeAgarre ? ' con este agarre' : ''}. ${ej.propio ? 'Haz las que controles' : 'Elige una carga que controles'} y deja ${TABLA[s.semana].rir} en reserva.` };
  const iguales = ritmo ? todas.filter(x => x.ritmo === ritmo) : todas, ref = iguales[iguales.length - 1];
  if (!ref) return { tipo: 'ritmo', ultimo, texto: `La última vez bajaste en ${ultimo.ritmo} s. Registra primero un resultado a ${ritmo} s antes de subir carga o ${u}. Reduce la carga si hace falta.` };
  const reps = ref.series.map(repsDe), kg = kgDe(ref.series[0]), minimo = Math.min(...reps);
  const base = Array.from({ length: Math.max(1, n) }, (_, i) => Math.min(ej.max, reps[i] ?? minimo));
  const meta = (tipo, texto, r = base, k = kg) => ({ tipo, ultimo: ref, texto, meta: { kg: k, reps: r, ritmo }, mantener: { kg, reps: base, ritmo } });
  const lista = r => `${k0(kg)}${r.join(', ')} ${u}`;
  function k0(k) { return k == null ? '' : `${nKg(k)} kg × `; }
  if (ref.sesion.fatiga[ej.id]) return meta('mantener', `La fatiga afectó la técnica. Mantén ${lista(base)} hasta recuperar el control.`);
  if (minimo < ej.min) return meta('mantener', `Quedaste por debajo del rango. Repite la carga o bájala un poco hasta llegar a ${ej.min}.`);
  const rirs = ref.series.map(x => x.rir), previsto = TABLA[ref.sesion.semana].rirMin;
  if (rirs.some(x => x != null && x < previsto)) return meta('mantener', `Tuviste menos margen del previsto. Repite ${lista(base)} con más reserva.`);
  const cond = rirs.every(x => x != null) ? 'Si mantuviste la técnica' : 'Si mantuviste la técnica y el margen';
  const planeadas = seriesPlan(ej, ref.sesion.semana, ref.sesion);
  if (reps.every(x => x >= ej.max)) {
    if (ref.series.length < planeadas) return meta('mantener', `Completa todas las series en ${ej.max} antes de subir.`);
    if (ej.propio === 'flexion') return meta('variante', `${cond}, prueba a elevar los pies en un escalón firme.`, base.map(() => ej.min));
    if (ej.propio) return meta('mantener', `Llegaste al máximo del rango. Mantén ${lista(base)} con buen control.`);
    return { ...meta('carga', `${cond}, sube un poco la carga si dispones de ella y vuelve a ${ej.min} ${u}.${ej.tope ? ' ' + ej.tope : ''}`, base.map(() => ej.min)), pideCarga: true };
  }
  const i = base.indexOf(Math.min(...base)), sube = base.map((x, j) => (j === i ? Math.min(ej.max, x + 1) : x));
  return meta('repeticion', `${cond}, busca una ${u === 'recorridos' ? 'más: un recorrido adicional' : 'repetición más'}. ${lista(sube)}.`.replace('una más: un recorrido adicional', 'un recorrido más'), sube);
}

// Compara el resultado más reciente con el anterior del mismo día, ritmo y agarre.
export function comparar(lista) {
  const b = lista[lista.length - 1];
  if (!b) return null;
  const a = lista.slice(0, -1).filter(x => x.ritmo === b.ritmo && x.agarre === b.agarre).pop();
  if (!a) return { b };
  const n = Math.min(a.series.length, b.series.length), suma = l => l.slice(0, n).reduce((t, x) => t + repsDe(x), 0);
  const ka = kgDe(a.series[0]), kb = kgDe(b.series[0]);
  return { a, b, n, reps: suma(b.series) - suma(a.series), kg: ka == null || kb == null ? null : Math.round((kb - ka) * 100) / 100 };
}

export function dominadas(d, ciclo) {
  const r = { prono: { total: 0, puntos: [] }, neutro: { total: 0, puntos: [] } };
  for (const id of ['mie-1', 'vie-1'])
    for (const h of historial(d, id, { ciclo })) {
      const t = h.series.reduce((a, x) => a + x.reps, 0), g = r[h.agarre];
      g.total += t;
      const ya = g.puntos.find(p => p.sesion === h.sesion.id);
      if (ya) ya.valor += t; else g.puntos.push({ sesion: h.sesion.id, fecha: h.sesion.fecha, inicio: h.sesion.inicio, valor: t });
    }
  for (const g of Object.values(r)) g.puntos.sort((a, b) => (a.inicio < b.inicio ? -1 : 1));
  return r;
}

const prom = l => l.reduce((a, b) => a + b, 0) / l.length;
export const redondear = n => Math.round(n * 10) / 10;
export const medidaDe = (series, que, lado) => {
  const v = series.map(x => (lado ? x.lados[lado][que] : que === 'kg' ? kgDe(x) : repsDe(x))).filter(x => x != null);
  return v.length ? (que === 'kg' ? Math.max(...v) : redondear(prom(v))) : null;
};

// ---------- CSV ----------
export function csv(d) {
  const celda = v => {
    let t = v == null ? '' : typeof v === 'number' ? String(v).replace('.', ',') : String(v);
    if (typeof v === 'string' && /^[=+\-@\t\r]/.test(t)) t = `'${t}`;
    return /[";\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const f = [['fecha', 'ciclo', 'semana', 'intento', 'dia', 'ejercicio', 'agarre', 'serie', 'lado', 'carga_kg', 'cantidad', 'unidad', 'rir', 'bajada_s', 'nota']];
  for (const s of Object.values(d.sesiones).sort((a, b) => (a.inicio < b.inicio ? -1 : 1)))
    for (const ej of deSeries(s.dia))
      (s.series[ej.id] || []).forEach((x, i) => {
        for (const [lado, m] of x.lados ? [['izquierdo', x.lados.izq], ['derecho', x.lados.der]] : [['', x]])
          f.push([s.fecha, s.ciclo, s.semana, s.intento, diaPorId(s.dia).dia, ej.nombre, x.agarre || '', i + 1, lado, m.kg, m.reps, ej.unidad, x.rir, x.ritmo, x.nota]);
      });
  return '\uFEFF' + f.map(l => l.map(celda).join(';')).join('\r\n');
}
export { ejercicioPorId };
