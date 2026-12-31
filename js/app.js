import { DIAS, TABLA, SEMANAS, DESCANSOS, GUIA, VERSION, diaPorId, ejercicioPorId } from './plan.js';
import * as almacen from './store.js';
import * as L from './logica.js';
import { grafica, activarGraficas } from './graficas.js';

const { estado, cambiar } = almacen;
const $ = s => document.querySelector(s);
const vista = $('#vista'), pie = $('#pie'), hoja = $('#hoja'), mensaje = $('#mensaje');
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const mayus = t => t.charAt(0).toUpperCase() + t.slice(1);
const D = () => estado.datos;
const ui = { edicion: null, filtro: { ejercicio: 'mie-1', ritmo: '', ciclo: '', que: 'reps', pierna: 'izq', agarre: 'prono', medida: 'peso', semana: '' }, cicloVer: null, abiertas: null, instalar: null, sw: null, aplicando: false, ruta: '', ocupado: 0, copia: null, deshacer: null };
const ESTADOS = { curso: ['◐', 'En curso'], terminada: ['✓', 'Terminada'], pendiente: ['○', 'Pendiente'] };
const UNIDAD = ej => (ej.unidad === 'recorridos' ? 'Recorridos' : 'Repeticiones');
const LADOS = { izq: 'Izquierda', der: 'Derecha' };
const nombreLado = (ej, l) => (ej.lado === 'pierna' ? `Pierna ${LADOS[l].toLowerCase()}` : ej.lado === 'brazo' ? `Brazo ${l === 'izq' ? 'izquierdo' : 'derecho'}` : `Lado ${l === 'izq' ? 'izquierdo' : 'derecho'}`);
const boton = (acto, texto, extra = '') => `<button type="button" class="texto" data-acto="${acto}" ${extra}>${texto}</button>`;
const principal = (acto, texto, extra = '') => `<button type="button" class="principal" data-acto="${acto}" ${extra}>${texto}</button>`;
const enlace = (href, texto) => `<a class="texto" href="${href}">${texto}</a>`;
const linea = (a, b, apagada) => `<div class="linea ${apagada ? 'apagada' : ''}" aria-hidden="true"><i style="width:${b ? Math.min(100, a / b * 100) : 0}%"></i></div>`;
const independiente = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const esIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

function idPartes(id) {
  const m = /^c(\d+)-s([1-8])-i(\d+)-(lun|mar|mie|jue|vie)$/.exec(id || '');
  if (!m) return null;
  const [, c, s, i, dia] = m, ciclo = D().ciclos[c - 1];
  if (!ciclo || Number(i) > L.intentoDe(ciclo, Number(s))) return null;
  return { id, ciclo, semana: Number(s), intento: Number(i), dia, sesion: D().sesiones[id], vigente: ciclo.n === D().ciclo && Number(i) === L.intentoDe(ciclo, Number(s)) };
}
const idDe = (c, semana, dia, intento) => almacen.idSesion(c.n, semana, intento || L.intentoDe(c, semana), dia);

// ---------- Mensajes y hojas ----------
let relojMensaje;
function avisar(texto, accion, fn) {
  clearTimeout(relojMensaje);
  if (!texto) { mensaje.textContent = ''; return; }
  ui.deshacer = fn || null;
  mensaje.innerHTML = `<span>${esc(texto)}</span>${accion ? boton('accion-mensaje', accion) : ''}`;
  relojMensaje = setTimeout(() => { mensaje.textContent = ''; }, accion ? 9000 : 4500);
}
function abrir(titulo, html) {
  hoja.innerHTML = `<h2 id="hoja-titulo" tabindex="-1">${titulo}</h2>${html}`;
  if (!hoja.open) hoja.showModal();
  hoja.scrollTop = 0; $('#hoja-titulo').focus();
}
const cerrar = () => { if (hoja.open) hoja.close(); };
const cancelar = (t = 'Cancelar') => `<div>${boton('cerrar', t)}</div>`;

// ---------- Descargas ----------
async function entregar(nombre, contenido, tipo) {
  const archivo = new File([contenido], nombre, { type: tipo });
  if (esIos() && independiente() && navigator.canShare?.({ files: [archivo] })) {
    try { await navigator.share({ files: [archivo] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'), u = URL.createObjectURL(archivo);
  a.href = u; a.download = nombre; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 60e3);
  avisar(`Archivo listo: ${nombre}`);
}
const exportar = () => entregar(`mamadon-copia-${L.hoy()}.json`, JSON.stringify({ ...D(), exportado: new Date().toISOString() }, null, 2), 'application/json');

// ---------- Avisos fijos ----------
function pintarAvisos() {
  let h = '';
  if (estado.error) h += `<div class="aviso" role="alert"><p>! ${esc(estado.error)}</p>${estado.ilegible ? boton('bajar-ilegible', 'Descargar original') : boton('exportar', 'Descargar copia')}</div>`;
  if (ui.sw?.waiting && !ui.ruta.startsWith('entrenar')) {
    const curso = Object.values(D().sesiones).some(s => s.estado === 'curso');
    h += `<div class="aviso"><p>Hay una nueva versión. ${curso ? 'Podrás aplicarla al terminar la sesión.' : 'Tus registros se conservan.'}</p>${curso ? '' : boton('actualizar', 'Actualizar ahora')}</div>`;
  }
  const c = $('#avisos'); if (c.innerHTML !== h) c.innerHTML = h;
}

// ---------- Piezas ----------
function bloqueBajada(ej, r) {
  return `<div class="bajada"><p><b>Bajada · ${r} s</b> <span class="gris tnum">(1 + ${r - 1})</span></p><p>${L.fraseBajada(ej, r)}.</p>${ej.pausa ? `<p class="gris">${ej.pausa}.</p>` : ''}</div>`;
}
const lineaEjercicio = (ej, semana, s) => ej.tipo === 'abdomen' ? ej.nombre : `${ej.nombre}<small>${L.plural(L.seriesPlan(ej, semana, s), 'serie', 'series')} · ${L.rango(ej)}</small>`;
function estadoTexto(s, c, semana, dia, vigente = true) {
  const [sim, t] = ESTADOS[s?.estado || 'pendiente'];
  if (s?.estado === 'terminada') return `${sim} ${t}<small>${L.fechaCorta(s.fecha)}${L.pendientes(s).length ? ', incompleta' : ''}</small>`;
  if (s) return `${sim} ${t}`;
  if (!vigente) return '– Sin hacer';
  const f = L.fechaPrevista(c, semana, dia), movida = c.mover[L.claveMover(c, semana, dia)];
  return `${sim} ${t}${f ? `<small>${movida ? 'Reprogramada, ' : ''}${L.fechaCorta(f)}</small>` : ''}`;
}
const irASesion = (id, s) => s?.estado === 'curso' ? `#/entrenar/${id}` : `#/previa/${id}`;

// ---------- Hoy ----------
function verHoy() {
  const d = D(), a = L.agendaDe(d), c = a.ciclo, p = a.principal, semana = p ? p.semana : a.semana, hecho = L.terminadasSemana(d, c, a.semana);
  const pend = a.pendientes[0], nombre = x => diaPorId(x.dia).nombre;
  let titulo, sub = '', accion = '', cuerpo = '';
  if (p) {
    const dia = diaPorId(p.dia), id = idDe(c, p.semana, p.dia), s = d.sesiones[id];
    titulo = dia.nombre;
    sub = `${dia.dia} · ${dia.foco}`;
    if (a.motivo === 'curso') { const e = dia.ejercicios[s.pos - 1]; sub = `En curso · ${e.pos} de ${dia.ejercicios.length}, ${e.tipo === 'abdomen' ? 'Abdomen' : e.nombre}`; }
    if (a.motivo === 'antes' && a.empieza) sub = `Empieza el ${L.fechaLarga(a.empieza)}`;
    accion = `<a class="principal" href="${irASesion(id, s)}">${s ? 'Continuar' : a.motivo === 'antes' ? 'Empezar hoy' : 'Empezar'}</a>`;
    cuerpo = `<ul class="lista">${dia.ejercicios.map(e => `<li><div class="fila"><span>${lineaEjercicio(e, p.semana, s)}</span>${s && L.completo(s, e) ? '<span>✓ Hecho</span>' : ''}</div></li>`).join('')}</ul>`;
  } else if (a.motivo === 'completo') {
    titulo = 'Ocho semanas terminadas'; sub = 'Completaste las 40 sesiones del plan.';
    accion = `<a class="principal" href="#/ciclo/${c.n}">Ver resumen</a>`;
  } else if (a.motivo === 'fuera') {
    titulo = 'Terminó la semana 8'; sub = `${L.terminadasCiclo(d, c)} de 40 sesiones terminadas. Puedes recuperar las que faltan desde Plan.`;
    accion = `<a class="principal" href="#/ciclo/${c.n}">Ver resumen</a>`;
  } else {
    const rec = () => {
      if (pend) { accion = `<a class="principal" href="${irASesion(idDe(c, pend.semana, pend.dia))}">Recuperar ${diaPorId(pend.dia).dia.toLowerCase()}</a>`; sub += ` Tienes pendiente ${nombre(pend)}.`; }
      else accion = '<a class="principal" href="#/plan">Ver el plan</a>';
    };
    if (a.motivo === 'descanso') { titulo = 'Día de descanso'; sub = 'La siguiente sesión llega el lunes.'; }
    else if (a.motivo === 'hecha') { titulo = 'Sesión terminada'; sub = `✓ ${nombre(a.hecha)}.`; }
    else { titulo = 'Sin sesión hoy'; sub = `${nombre(a.aplazada)} quedó para el ${L.fechaLarga(a.aplazada.fecha)}.`; }
    rec();
  }
  const activo = p && p.semana === a.semana ? p.dia : null;
  const atras = c.ancla && a.semana > c.ancla.semana ? DIAS.length - L.terminadasSemana(d, c, a.semana - 1) : 0;
  vista.innerHTML = `<div class="barra"><span>Semana ${semana} de ${SEMANAS}${d.ciclos.length > 1 ? ` · Ciclo ${c.n}` : ''}</span>${enlace('#/ajustes', 'Ajustes')}</div>
    <h1 tabindex="-1">${titulo}</h1><p class="gris" style="margin-top:8px">${sub}</p>
    <div class="sube"><span>${hecho} de 5</span> <span class="gris">sesiones de la semana ${a.semana}</span>${linea(hecho, 5)}</div>
    <div class="dias" aria-label="Días de la semana ${a.semana}">${DIAS.map(x => { const id = idDe(c, a.semana, x.id), e = ESTADOS[d.sesiones[id]?.estado || 'pendiente']; return `<a href="#/sesion/${id}" ${activo === x.id ? 'aria-current="date"' : ''} aria-label="${x.dia}, ${x.nombre}. ${e[1]}"><span>${x.letra}</span><span aria-hidden="true">${e[0]}</span></a>`; }).join('')}</div>
    ${cuerpo}
    <div class="columna sube">
      ${a.motivo === 'primera' ? boton('elegir-inicio', 'Elegir fecha de inicio y sesión') : a.motivo === 'completo' ? '' : boton('cambiar-hoy', 'Cambiar la sesión de hoy')}
      ${p && a.motivo !== 'curso' && a.motivo !== 'primera' ? boton('reprogramar', 'Reprogramar esta sesión', `data-id="${idDe(c, p.semana, p.dia)}"`) : ''}
      ${atras ? enlace('#/plan', `Semana ${a.semana - 1}: ${L.plural(atras, 'sesión pendiente', 'sesiones pendientes')}`) : ''}
      ${independiente() ? '' : boton('instalar', 'Agregar a inicio')}
    </div>`;
  return { pie: accion, nav: 'hoy' };
}

// ---------- Plan ----------
function verPlan() {
  const d = D(), n = ui.cicloVer && d.ciclos[ui.cicloVer - 1] ? ui.cicloVer : d.ciclo, c = d.ciclos[n - 1], vig = n === d.ciclo, act = L.semanaActual(c).semana;
  if (!ui.abiertas) ui.abiertas = new Set([`${n}-${act}`]);
  const semanas = Array.from({ length: SEMANAS }, (_, i) => i + 1).map(w => {
    const k = L.intentoDe(c, w), t = L.terminadasSemana(d, c, w), clave = `${n}-${w}`;
    const filas = i => DIAS.map(x => { const id = idDe(c, w, x.id, i), s = d.sesiones[id]; return `<li><a class="fila" href="#/sesion/${id}"><span>${x.nombre}<small>${x.dia}</small></span><span>${estadoTexto(s, c, w, x.id, vig && i === k)}</span></a>${['lun', 'mie'].includes(x.id) ? `<p class="abd">Abdomen · 5 ejercicios a tu elección${s?.abdomen ? ' ✓' : ''}</p>` : ''}</li>`; }).join('');
    const viejos = Array.from({ length: k - 1 }, (_, i) => k - 1 - i).map(i => `<p class="gris sube">Intento ${i} · ${L.terminadasSemana(d, c, w, i)} de 5</p><ul class="lista">${filas(i)}</ul>`).join('');
    return `<details data-abierta="${clave}" ${ui.abiertas.has(clave) ? 'open' : ''}><summary><span>Semana ${w}${vig && w === act ? ' · actual' : ''}${k > 1 ? ` · intento ${k}` : ''}<small class="gris" style="display:block;font-size:16px">RIR ${TABLA[w].rir}</small></span><span class="gris">${t === 5 ? '✓ ' : ''}${t} de 5</span></summary>
      <ul class="lista">${filas(k)}</ul>${vig ? `<div class="acciones">${w !== act || !c.ancla ? boton('usar-semana', 'Usar como semana actual', `data-semana="${w}"`) : ''}${DIAS.some(x => L.sesionDe(d, c, w, x.id)) ? boton('repetir', 'Repetir semana', `data-semana="${w}"`) : ''}</div>` : ''}${viejos}</details>`;
  }).join('');
  const total = L.terminadasCiclo(d, c);
  vista.innerHTML = `<div class="barra"><span>${total} de 40 sesiones</span>${enlace('#/ajustes', 'Ajustes')}</div><h1 tabindex="-1">Plan de ocho semanas</h1>${linea(total, 40)}
    ${d.ciclos.length > 1 ? `<div class="campo"><label for="ciclo-ver">Ciclo</label><select id="ciclo-ver" data-cambio="ciclo-ver">${d.ciclos.map(x => `<option value="${x.n}" ${x.n === n ? 'selected' : ''}>Ciclo ${x.n}${x.n === d.ciclo ? ' (actual)' : ''}</option>`).join('')}</select></div>` : ''}
    <div class="sube">${semanas}</div><div class="columna sube">${enlace(`#/ciclo/${n}`, 'Resumen del ciclo')}</div>`;
  return { nav: 'plan' };
}

// ---------- Sesión: consulta ----------
function resultados(s, ej) {
  const l = s?.series[ej.id] || [];
  if (!l.length) return '';
  return `<ul>${l.map((x, i) => `<li>Serie ${i + 1} · ${L.serieTexto(x, ej)}${x.rir != null ? ` · RIR ${x.rir}` : ''}${x.ritmo ? ` · bajada ${x.ritmo} s` : ''}${ej.eligeAgarre ? ` · agarre ${x.agarre}` : ''}${x.nota ? `<br><span class="gris">${esc(x.nota)}</span>` : ''}</li>`).join('')}</ul>`;
}
function verSesion(id) {
  const q = idPartes(id); if (!q) return perdido();
  const d = D(), dia = diaPorId(q.dia), s = q.sesion, w = q.semana;
  const items = dia.ejercicios.map(ej => {
    if (ej.tipo === 'abdomen') return `<li><div class="fila"><span>${ej.nombre}</span>${s ? `<span>${s.abdomen ? '✓ Hecho' : '○ Sin marcar'}</span>` : ''}</div></li>`;
    const r = s ? L.ritmoDe(d, s, ej) : L.ritmoSugerido(d, w, ej);
    return `<li style="padding:14px 0"><div>${ej.pos}. ${ej.nombre}</div><div class="gris chico">${L.plural(L.seriesPlan(ej, w, s), 'serie', 'series')} · ${L.rango(ej)} · RIR ${TABLA[w].rir}</div>${r ? bloqueBajada(ej, r) : ''}${resultados(s, ej)}
      <details style="border:0"><summary class="gris">Técnica</summary><p>${ej.tecnica}</p>${ej.bajada ? `<p>${ej.bajada}</p>` : ''}</details></li>`;
  }).join('');
  let accion = '';
  if (s) accion = s.estado === 'curso' && q.vigente ? `<a class="principal" href="#/entrenar/${id}">Continuar</a>` : `<a class="principal" href="#/entrenar/${id}">Corregir registro</a>`;
  else if (q.vigente) accion = `<a class="principal" href="#/previa/${id}">Empezar</a>`;
  const om = s ? L.textoOmitido(s) : [];
  vista.innerHTML = `<div class="barra"><button type="button" class="texto gris" data-acto="volver">‹ Volver</button></div>
    <p class="gris">Semana ${w} · ${dia.dia}${q.intento > 1 || L.intentoDe(q.ciclo, w) > 1 ? ` · intento ${q.intento}` : ''}</p><h1 tabindex="-1">${dia.nombre}</h1><p class="gris" style="margin-top:8px">${dia.foco} · ${L.plural(L.totalSeries(q.dia, w, s), 'serie', 'series')}</p>
    <p>${s ? `${ESTADOS[s.estado].join(' ')} · ${L.fechaConAnio(s.fecha)}${s.duracion != null ? ` · ${L.duracionTexto(s.duracion)}` : ''}` : q.vigente ? `○ Pendiente${L.fechaPrevista(q.ciclo, w, q.dia) ? ` · ${L.fechaLarga(L.fechaPrevista(q.ciclo, w, q.dia))}` : ''}` : '– Sin hacer en este intento'}</p>
    ${s?.estado === 'terminada' && om.length ? `<p class="gris">Quedó pendiente: ${om.map(esc).join('; ')}.</p>` : ''}${s?.nota ? `<p>${esc(s.nota)}</p>` : ''}
    <p>${dia.inicio}</p><ul class="lista">${items}</ul><p class="sube">${dia.cierre}</p>
    <div class="columna">${!s && q.vigente ? boton('reprogramar', 'Reprogramar', `data-id="${id}"`) : ''}${s?.estado === 'curso' ? boton('descartar', 'Descartar esta sesión', `data-id="${id}"`) : ''}</div>`;
  return { pie: accion };
}
function perdido() {
  vista.innerHTML = `<div class="barra"></div><h1 tabindex="-1">Esta vista no existe</h1><p class="sube gris">Vuelve a Hoy para seguir con el plan.</p>`;
  return { pie: '<a class="principal" href="#/hoy">Ir a Hoy</a>', nav: '' };
}
function verPrevia(id) {
  const q = idPartes(id); if (!q || (!q.vigente && !q.sesion)) return perdido();
  if (q.sesion) { location.replace(q.sesion.estado === 'curso' ? `#/entrenar/${id}` : `#/sesion/${id}`); return {}; }
  const dia = diaPorId(q.dia), e = dia.ejercicios[0];
  vista.innerHTML = `<div class="barra"><button type="button" class="texto gris" data-acto="volver">‹ Volver</button></div>
    <p class="gris">Semana ${q.semana} · ${dia.nombre}</p><h1 tabindex="-1">Antes de entrenar</h1>
    <ol class="lista sube"><li class="fila">Revisa la barra y las tuercas.</li><li class="fila">Calienta de 5 a 10 minutos.</li><li class="fila">Ensaya ${e.nombre.toLowerCase()} con poca carga.</li></ol>
    <p class="sube">Si hay dolor o se mueve el equipo, detén el ejercicio.</p><p class="gris">${dia.inicio}</p>
    <div>${enlace('#/ajustes', 'Ajustar descansos')}</div>`;
  return { pie: principal('iniciar', 'Empezar sesión', `data-id="${id}"`) };
}

// ---------- Entrenamiento ----------
const formVacio = (ej) => ({ kg: '', reps: '', kg_izq: '', reps_izq: '', kg_der: '', reps_der: '', rir: '', nota: '' });
const actual = () => { const q = idPartes(ui.ruta.split('/')[1]); return q?.sesion ? { ...q, s: q.sesion, ej: diaPorId(q.dia).ejercicios[q.sesion.pos - 1] } : null; };
const num = v => (v == null ? '' : L.nKg(v));
const formDe = x => x.lados ? { kg_izq: num(x.lados.izq.kg), reps_izq: String(x.lados.izq.reps), kg_der: num(x.lados.der.kg), reps_der: String(x.lados.der.reps), rir: x.rir == null ? '' : String(x.rir), nota: x.nota } : { kg: num(x.kg), reps: String(x.reps), rir: x.rir == null ? '' : String(x.rir), nota: x.nota };
const editando = (s, ej) => ui.edicion && ui.edicion.sesion === s.id && ui.edicion.ej === ej.id ? ui.edicion : null;
const valores = (s, ej) => editando(s, ej)?.v || { ...formVacio(ej), ...s.borradores[ej.id] };

function campos(ej, v, suf = '') {
  const u = UNIDAD(ej), op = ej.carga === 'opcional', de = suf ? ` · ${nombreLado(ej, suf)}` : '', k = suf ? `_${suf}` : '';
  const kgNombre = ej.propio ? 'kg extra' : ej.carga === 'opcional' ? 'kg' : ej.lado === 'pierna' || !ej.lado ? 'kg por pesa' : 'kg';
  return `<div class="par"><div><label for="kg${k}">${kgNombre}${op ? ' (opcional)' : ''}<span class="sr">${de}</span></label><input class="grande" id="kg${k}" data-campo="kg${k}" inputmode="decimal" autocomplete="off" maxlength="7" enterkeyhint="next" value="${esc(v['kg' + k])}"></div>
    <div><label for="reps${k}">${u}<span class="sr">${de}</span></label><input class="grande" id="reps${k}" data-campo="reps${k}" inputmode="numeric" autocomplete="off" maxlength="3" enterkeyhint="done" value="${esc(v['reps' + k])}"></div></div>`;
}
function verEntrenar(id, sub) {
  const q = idPartes(id); if (!q) return perdido();
  if (!q.sesion) { location.replace(`#/sesion/${id}`); return {}; }
  const d = D(), s = q.sesion, dia = diaPorId(q.dia), total = dia.ejercicios.length, w = s.semana, fin = s.estado === 'terminada';
  if (sub === 'lista') return verLista(q, s, dia);
  const t = d.descansoActivo?.sesion === id ? d.descansoActivo : null;
  if (t && !t.mini) return verDescanso(s, dia, t);
  const ej = dia.ejercicios[s.pos - 1], hechosEj = dia.ejercicios.filter(x => L.completo(s, x)).length;
  const barra = `<div class="barra">${enlace(fin ? `#/sesion/${id}` : '#/hoy', fin ? '‹ Volver' : '‹ Salir')}<span>${s.pos} de ${total}</span>${enlace(`#/entrenar/${id}/lista`, 'Ejercicios')}</div>${linea(hechosEj, total)}`;
  const mini = t ? `<div class="mini"><button type="button" class="fila" data-acto="ver-descanso"><span data-estado-descanso>${t.fin ? 'Descanso terminado' : t.pausa != null ? 'Descanso en pausa' : 'Descanso'}</span><span class="tnum" data-reloj>${L.reloj(restante(t))}</span></button></div>` : '';
  const aviso = fin ? '<p class="gris">Corriges una sesión terminada. Se guarda al instante.</p>' : '';
  const sig = L.siguientePos(s, s.pos), sigEj = sig && dia.ejercicios[sig - 1];
  const avance = fin ? principal('listo-correccion', 'Listo', `data-id="${id}"`) : sigEj ? principal('ir', `Siguiente: ${sigEj.tipo === 'abdomen' ? 'Abdomen' : sigEj.nombre}`, `data-pos="${sig}"`) : principal('terminar', 'Terminar sesión');
  if (ej.tipo === 'abdomen') {
    vista.innerHTML = `${barra}${mini}${aviso}<div class="sube"></div><h1 tabindex="-1">Abdomen · 5 ejercicios a tu elección</h1>
      <label class="casilla"><input type="checkbox" id="abdomen" data-cambio="abdomen" ${s.abdomen ? 'checked' : ''}><span>Bloque de abdomen hecho</span></label>`;
    const otra = sigEj && sig !== s.pos ? avance : sigEj && s.pos < total ? principal('ir', `Siguiente: ${dia.ejercicios[s.pos].nombre}`, `data-pos="${s.pos + 1}"`) : fin ? avance : principal('terminar', 'Terminar sesión');
    return { pie: otra };
  }
  const ed = editando(s, ej), lista = s.series[ej.id] || [], n = L.seriesPlan(ej, w, s), v = valores(s, ej), listo = lista.length >= n && !ed;
  const r = ed?.ritmo || L.ritmoDe(d, s, ej), agarre = ed?.agarre || L.agarreDe(d, s, ej), num1 = ed ? ed.i + 1 : lista.length + 1;
  const sug = L.sugerir(d, s, ej), meta = s.metas[ej.id], orden = d.ajustes.primerLado === 'der' ? ['der', 'izq'] : ['izq', 'der'];
  const previa = !ed && lista.length ? lista[lista.length - 1] : null;
  const objetivo = `${L.rango(ej)} · RIR ${TABLA[w].rir}`;
  const metaVale = meta && meta.ritmo === r;
  const textoMeta = metaVale ? `${meta.kg != null ? L.nKg(meta.kg) + ' kg × ' : ''}${meta.reps.slice(0, Math.max(1, n)).join(', ')}${ej.unidad === 'recorridos' ? ' recorridos' : ''}` : '';
  const ultimo = sug.ultimo, vez = ultimo ? `${L.resumenSeries(ultimo.series, ej)}${ultimo.ritmo && ultimo.ritmo !== r ? ` · bajada ${ultimo.ritmo} s` : ''}` : '';
  const formulario = listo ? '' : `<p class="serie">${ed ? 'Corriges la serie' : 'Serie'} ${num1} de ${Math.max(n, num1)}</p><p class="gris" style="margin-bottom:4px">${objetivo}</p>${!ed && vez ? `<p style="margin-bottom:4px"><span class="gris">Última vez</span> ${vez}</p>` : ''}${!ed && metaVale ? `<p style="margin-bottom:4px"><span class="gris">Meta</span> ${textoMeta}${meta.texto ? `. ${esc(meta.texto)}` : ''}</p>` : ''}
    ${ej.lado ? orden.map((l, i) => `<div class="lado-nombre" id="lado-${l}"><span>${nombreLado(ej, l)}</span>${i ? boton('copiar', `Copiar ${LADOS[orden[0]].toLowerCase()}`, `data-de="${orden[0]}" data-a="${l}"`) : ''}</div>${campos(ej, v, l)}`).join('') : `<div class="campo">${campos(ej, v)}</div>`}
    <p class="error" id="error" role="alert"></p>
    ${previa ? boton('repetir-serie', `Usar lo de la serie ${lista.length}: ${L.serieTexto(previa, ej)}`) : ''}
    <fieldset><legend>RIR ${ej.lado ? 'del lado con menos margen ' : ''}(opcional)</legend><div class="opciones">${[0, 1, 2, 3, 4, 5].map(x => `<button type="button" data-acto="rir" data-v="${x}" aria-pressed="${v.rir === String(x)}">${x}${x === 5 ? '+' : ''}</button>`).join('')}</div></fieldset>
    <details class="sube" ${v.nota ? 'open' : ''}><summary>Nota</summary><label class="sr" for="nota">Nota de la serie</label><textarea id="nota" data-campo="nota" maxlength="1000">${esc(v.nota)}</textarea></details>`;
  const extra = ej.pantorrilla && w >= 5 && !fin && !ed && !(s.menos[ej.id]) ? (s.extraPantorrilla ? (lista.length < 3 ? boton('extra', 'Quitar la tercera serie', 'data-v="0"') : '') : boton('extra', 'Me recupero bien: agregar tercera serie', 'data-v="1"')) : '';
  vista.innerHTML = `${barra}${mini}${aviso}
    <h1 tabindex="-1" style="margin-top:16px">${ej.nombre}</h1>
    ${r ? `${bloqueBajada(ej, r)}${w >= 3 ? `<div class="opciones" role="group" aria-label="Duración de la bajada">${[3, 4].map(x => `<button type="button" data-acto="ritmo" data-v="${x}" aria-pressed="${r === x}">${x} segundos</button>`).join('')}</div>` : ''}` : ''}
    ${ej.eligeAgarre ? `<div class="opciones" role="group" aria-label="Agarre">${[['neutro', 'Agarre neutro'], ['prono', 'Agarre prono']].map(([k, t2]) => `<button type="button" data-acto="agarre" data-v="${k}" aria-pressed="${agarre === k}">${t2}</button>`).join('')}</div>` : ''}
    ${listo ? `<p class="serie">✓ ${L.plural(lista.length, 'serie hecha', 'series hechas')}</p>` : formulario}
    ${lista.length ? `<ul class="lista sube">${lista.map((x, i) => `<li><button type="button" class="fila" data-acto="editar" data-i="${i}" ${ed?.i === i ? 'aria-current="true"' : ''}><span>Serie ${i + 1} · ${L.serieTexto(x, ej)}<small>${[x.rir != null ? `RIR ${x.rir}${x.rir === 5 ? ' o más' : ''}` : '', x.ritmo ? `bajada ${x.ritmo} s` : '', x.nota ? 'con nota' : ''].filter(Boolean).join(' · ')}</small></span><span style="text-decoration:underline;text-underline-offset:5px">Corregir</span></button></li>`).join('')}</ul>` : ''}
    ${ed ? '' : `<div class="sube">
      ${ultimo && !listo ? '' : `<p><span class="gris">Última vez</span><br>${ultimo ? `${L.fechaCorta(ultimo.sesion.fecha)} · ${vez}` : 'Sin registro'}</p>`}
      ${listo ? '' : metaVale ? `${boton('meta', 'Cambiar meta')}` : `<p><span class="gris">Meta sugerida</span><br>${sug.texto}</p>${sug.meta ? boton('meta', 'Confirmar meta') : ''}`}</div>`}
    <details class="sube"><summary>Técnica</summary><p>${ej.tecnica}</p>${ej.id === 'mie-4' && d.referencias.curl ? `<p>Tu referencia: ${esc(d.referencias.curl)}</p>` : ''}${ej.bajada ? `<p>${ej.bajada}</p><p>Baja de forma continua, sin detenerte ni rebotar. Sube fluido y sin impulso.</p><p>Calcula el RIR con este mismo ritmo y recorrido. Si pierdes el control, para la serie y guarda las repeticiones reales.</p>${w >= 3 ? '<p>Pasa a 4 s si mantienes la técnica, el margen y una buena recuperación. Si no, conserva 3 s.</p>' : ''}` : ''}</details>
    ${extra}${fin || ed ? '' : boton('fatiga', 'La fatiga afecta mi técnica')}
    ${ej.lado && !listo ? boton('lado', `Empezar por ${LADOS[orden[1]].toLowerCase()}`) : ''}`;
  if (ed) return { pie: `${principal('guardar', 'Guardar cambios')}<div class="acciones" style="justify-content:space-between">${boton('cancelar-edicion', 'Cancelar')}${boton('deshacer-serie', 'Deshacer serie')}</div>` };
  return { pie: listo ? avance : principal('guardar', 'Guardar serie') };
}
function verLista(q, s, dia) {
  const falta = L.pendientes(s), id = s.id;
  vista.innerHTML = `<div class="barra">${enlace(`#/entrenar/${id}`, '‹ Volver')}<span>${dia.nombre}</span></div><h1 tabindex="-1">${falta.length ? `${L.plural(falta.length, 'ejercicio pendiente', 'ejercicios pendientes')}` : 'Todo hecho'}</h1>
    <ul class="lista sube">${dia.ejercicios.map(e => `<li><button type="button" class="fila" data-acto="ir" data-pos="${e.pos}" ${s.pos === e.pos ? 'aria-current="true"' : ''}><span>${e.tipo === 'abdomen' ? e.nombre : `${e.pos}. ${e.nombre}<small>${L.hechas(s, e.id)} de ${L.plural(L.seriesPlan(e, s.semana, s), 'serie', 'series')}</small>`}</span><span>${L.completo(s, e) ? '✓ Hecho' : '○ Falta'}</span></button></li>`).join('')}</ul>
    <p class="gris sube">Si hay dolor o se mueve el equipo, detén el ejercicio.</p><div class="columna">${s.estado === 'curso' ? boton('terminar', 'Terminar sesión') + boton('descartar', 'Descartar esta sesión', `data-id="${id}"`) : ''}</div>`;
  return { pie: `<a class="principal" href="#/entrenar/${id}">Volver al ejercicio</a>` };
}
function verDescanso(s, dia, t) {
  const pos = L.completo(s, dia.ejercicios[s.pos - 1]) ? L.siguientePos(s, s.pos) : s.pos, e = pos && dia.ejercicios[pos - 1];
  const sig = !e ? 'Terminar la sesión' : e.tipo === 'abdomen' ? e.nombre : `${e.nombre}<br><span class="gris">Serie ${L.hechas(s, e.id) + 1} de ${L.seriesPlan(e, s.semana, s)}</span>`;
  const queda = restante(t), fin = queda <= 0;
  vista.innerHTML = `<div class="descanso"><div class="barra">${enlace('#/hoy', '‹ Salir')}${boton('ajustar-descanso', 'Ajustar')}</div>
    <div class="centro"><h1 tabindex="-1" class="${fin ? '' : 'gris'}" style="${fin ? '' : 'font-size:22px'}">${fin ? '✓ Descanso terminado' : t.pausa != null ? 'Descanso en pausa' : 'Descanso'}</h1>
    <div class="tiempo" role="timer" aria-live="off" data-reloj>${L.reloj(queda)}</div><div class="linea" aria-hidden="true"><i data-barra style="width:${fin ? 100 : 100 - queda / t.total * 100}%"></i></div>
    <p class="sube"><span class="gris">Sigue</span><br>${sig}</p></div>
    <div>${boton('corregir-ultima', 'Corregir la última serie')}</div></div>`;
  return { pie: fin ? principal('seguir', 'Seguir') : `<div class="acciones" style="justify-content:space-between">${boton('sumar', '+15 s')}${boton('omitir', 'Omitir')}</div>${principal(t.pausa != null ? 'reanudar' : 'pausar', t.pausa != null ? 'Reanudar' : 'Pausar')}` };
}
function verResumen(id) {
  const q = idPartes(id); if (!q?.sesion || q.sesion.estado !== 'terminada') return perdido();
  const s = q.sesion, dia = diaPorId(q.dia), om = L.textoOmitido(s), abd = dia.ejercicios.some(x => x.tipo === 'abdomen');
  const hecho = L.terminadasSemana(D(), q.ciclo, q.semana);
  vista.innerHTML = `<div class="barra"><span>Semana ${q.semana} · ${dia.dia}</span></div><h1 tabindex="-1">✓ ${dia.nombre}, terminada</h1>
    <ul class="lista sube"><li class="fila"><span>Fecha</span><span>${L.fechaConAnio(s.fecha)}</span></li><li class="fila"><span>Duración</span><span>${L.duracionTexto(s.duracion)}</span></li><li class="fila"><span>Series</span><span>${L.seriesHechas(s)} de ${L.totalSeries(s.dia, s.semana, s)}</span></li>${abd ? `<li class="fila"><span>Abdomen</span><span>${s.abdomen ? '✓ Hecho' : '○ Sin marcar'}</span></li>` : ''}</ul>
    ${om.length ? `<h2>Quedó pendiente</h2><ul>${om.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    <h2>Resultados</h2><ul class="lista">${L.deSeries(s.dia).filter(e => L.hechas(s, e.id)).map(e => `<li style="padding:12px 0">${e.nombre}<br><span class="gris">${L.resumenSeries(s.series[e.id], e)}</span></li>`).join('') || '<li class="fila gris">Sin series registradas</li>'}</ul>
    <div class="campo"><label for="nota-sesion">Nota de la sesión (opcional)</label><textarea id="nota-sesion" data-nota-sesion="${id}" maxlength="1500">${esc(s.nota)}</textarea></div>
    <p class="sube">${dia.cierre}</p><p class="gris">${hecho} de 5 sesiones en la semana ${q.semana}.</p>${enlace(`#/entrenar/${id}`, 'Corregir registro')}`;
  return { pie: '<a class="principal" href="#/hoy">Listo</a>' };
}
function verCiclo(n) {
  const d = D(), c = d.ciclos[n - 1]; if (!c) return perdido();
  const ss = Object.values(d.sesiones).filter(s => s.ciclo === c.n), t = L.terminadasCiclo(d, c), dom = L.dominadas(d, c.n);
  const seg = ss.reduce((a, s) => a + (s.duracion || 0), 0);
  vista.innerHTML = `<div class="barra"><button type="button" class="texto gris" data-acto="volver">‹ Volver</button></div><p class="gris">Ciclo ${c.n}${c.inicio ? ` · desde el ${L.fechaConAnio(c.inicio)}` : ''}</p><h1 tabindex="-1">${t} de 40 sesiones</h1>${linea(t, 40)}
    <ul class="lista sube"><li class="fila"><span>Series registradas</span><span>${ss.reduce((a, s) => a + L.seriesHechas(s), 0)}</span></li><li class="fila"><span>Tiempo de entrenamiento</span><span>${seg ? L.duracionTexto(seg) : 'Sin registro'}</span></li><li class="fila"><span>Dominadas pronas</span><span>${dom.prono.puntos.length ? dom.prono.total : 'Sin registro'}</span></li><li class="fila"><span>Dominadas neutras</span><span>${dom.neutro.puntos.length ? dom.neutro.total : 'Sin registro'}</span></li></ul>
    <h2>Sesiones por semana</h2>${tablaSemanas(d, c)}
    <h2>De la primera a la última vez</h2><ul class="lista">${DIAS.flatMap(x => L.deSeries(x.id)).map(e => { const h = L.historial(d, e.id, { ciclo: c.n }); if (!h.length) return ''; const a = h[0], b = h[h.length - 1]; return `<li style="padding:12px 0">${e.nombre} · ${diaPorId(e.diaId).dia.toLowerCase()}<br><span class="gris">${L.resumenSeries(a.series, e)}${a.ritmo ? ` · ${a.ritmo} s` : ''}${h.length > 1 ? `<br>${L.resumenSeries(b.series, e)}${b.ritmo ? ` · ${b.ritmo} s` : ''}` : ''}</span></li>`; }).join('') || '<li class="fila gris">Aún no hay series registradas</li>'}</ul>`;
  return { pie: c.n === d.ciclo && c.ancla ? (t === 40 || L.semanaActual(c).estado === 'fuera' ? principal('nuevo-ciclo', 'Iniciar otro ciclo') : '') : '', nav: 'plan' };
}

// ---------- Progreso ----------
function tablaSemanas(d, c) {
  const act = L.semanaActual(c).semana;
  return `<ul class="lista">${Array.from({ length: SEMANAS }, (_, i) => i + 1).flatMap(w => Array.from({ length: L.intentoDe(c, w) }, (_, j) => L.intentoDe(c, w) - j).map(i => {
    const algo = DIAS.some(x => L.sesionDe(d, c, w, x.id, i)), t = L.terminadasSemana(d, c, w, i), vig = i === L.intentoDe(c, w);
    return `<li style="padding:10px 0"><div style="display:flex;justify-content:space-between" class="${vig ? '' : 'gris'}"><span>Semana ${w}${L.intentoDe(c, w) > 1 ? ` · intento ${i}` : ''}</span><span class="${algo ? '' : 'gris'}">${algo ? `${t} de 5` : 'Sin registro'}</span></div>${algo ? linea(t, 5, !(vig && w === act)) : ''}</li>`;
  })).join('')}</ul>`;
}
const VISTAS = [['semanas', 'Semanas'], ['ejercicios', 'Ejercicios'], ['dominadas', 'Dominadas'], ['bulgaras', 'Búlgaras'], ['medidas', 'Medidas'], ['guia', 'Alimentación']];
const elegir = (clave, ops, rotulo) => `<div class="opciones" role="group" aria-label="${rotulo}">${ops.map(([k, t]) => `<button type="button" data-acto="filtro" data-k="${clave}" data-v="${k}" aria-pressed="${ui.filtro[clave] === k}">${t}</button>`).join('')}</div>`;
const selector = (clave, rotulo, ops) => `<div class="campo"><label for="f-${clave}">${rotulo}</label><select id="f-${clave}" data-cambio="filtro" data-k="${clave}">${ops}</select></div>`;
const opcion = (v, t, sel) => `<option value="${v}" ${String(v) === String(sel) ? 'selected' : ''}>${t}</option>`;
const selCiclo = () => D().ciclos.length > 1 ? selector('ciclo', 'Ciclo', opcion('', 'Todos los ciclos', ui.filtro.ciclo) + D().ciclos.map(c => opcion(c.n, `Ciclo ${c.n}`, ui.filtro.ciclo)).join('')) : '';
const cicloF = () => Number(ui.filtro.ciclo) || null;
function textoComparacion(lista, ej) {
  const x = L.comparar(lista); if (!x) return '';
  const con = `${x.b.ritmo ? `, bajada de ${x.b.ritmo} s` : ''}${ej.eligeAgarre ? `, agarre ${x.b.agarre}` : ''}`;
  if (!x.a) return `<p>Falta otra sesión equivalente (mismo día${con}) para comparar.</p>`;
  const signo = n => (n > 0 ? `+${L.nKg(n)}` : n < 0 ? `−${L.nKg(-n)}` : 'sin cambio');
  const u = ej.unidad === 'recorridos' ? 'recorridos' : 'repeticiones';
  return `<p><span class="gris">${L.fechaCorta(x.b.sesion.fecha)} frente a ${L.fechaCorta(x.a.sesion.fecha)}${con}</span><br>${mayus(u)}: ${signo(x.reps)}${x.reps ? ` en ${L.plural(x.n, 'serie', 'series')}` : ''}${x.kg != null ? `<br>Carga: ${signo(x.kg)}${x.kg ? ' kg' : ''}` : ''}</p>`;
}
function verProgreso(que = 'semanas') {
  if (!VISTAS.some(v => v[0] === que)) que = 'semanas';
  const d = D(), F = ui.filtro; let h = '';
  if (que === 'semanas') {
    const n = cicloF() || d.ciclo, c = d.ciclos[n - 1], act = L.semanaActual(c).semana, algo = Object.values(d.sesiones).some(s => s.ciclo === n);
    h = `${d.ciclos.length > 1 ? selector('ciclo', 'Ciclo', d.ciclos.map(x => opcion(x.n, `Ciclo ${x.n}`, n)).join('')) : ''}<p class="gris">Semana ${act}</p><p class="dato">${algo ? `${L.terminadasSemana(d, c, act)} de 5` : 'Sin registro'}</p><p class="gris">${algo ? 'sesiones terminadas' : 'Termina una sesión para ver tu avance.'}</p>${tablaSemanas(d, c)}`;
  }
  if (que === 'ejercicios') {
    const ej = ejercicioPorId(F.ejercicio), todos = L.historial(d, ej.id, { ciclo: cicloF() }), ritmos = ej.bajada ? [3, 4] : [];
    const sel = ej.bajada ? Number(F.ritmo) || todos[todos.length - 1]?.ritmo || 3 : null;
    const hist = sel ? todos.filter(x => x.ritmo === sel) : todos;
    const punto = x => ({ clave: x.sesion.id, fecha: x.sesion.fecha, valor: L.medidaDe(x.series, F.que) });
    const armar = l => l.map(punto).filter(p => p.valor != null);
    const unir = l => [...new Map(l.map(p => [p.clave, p])).values()];
    const series = sel ? ritmos.map(r => ({ nombre: `Bajada ${r} s`, activa: r === sel, puntos: unir(armar(todos.filter(x => x.ritmo === r))) })) : [{ nombre: ej.nombre, activa: true, puntos: armar(hist) }];
    h = selector('ejercicio', 'Ejercicio', DIAS.map(x => `<optgroup label="${x.dia}">${L.deSeries(x.id).map(e => opcion(e.id, `${e.nombre} · ${x.dia.toLowerCase()}`, ej.id)).join('')}</optgroup>`).join(''))
      + (ej.bajada ? selector('ritmo', 'Ritmo de bajada', opcion('', 'El más reciente', F.ritmo) + ritmos.map(r => opcion(r, `${r} segundos`, F.ritmo)).join('')) : '') + selCiclo()
      + `<div class="sube">${textoComparacion(hist, ej)}</div>${elegir('que', [['reps', UNIDAD(ej)], ['kg', 'Carga']], 'Dato')}`
      + grafica({ titulo: F.que === 'kg' ? 'Carga máxima, kg' : `${UNIDAD(ej)} por serie, promedio`, unidad: F.que === 'kg' ? 'kg' : ej.unidad === 'recorridos' ? 'recorridos' : 'rep.', series, vacio: F.que === 'kg' ? 'Registra la carga de este ejercicio al guardar una serie.' : `Guarda una serie de ${ej.nombre.toLowerCase()} el ${diaPorId(ej.diaId).dia.toLowerCase()} para empezar la gráfica.` })
      + (hist.length ? `<h2>Historial</h2><ul class="lista">${[...hist].reverse().map(x => `<li><a class="fila" href="#/sesion/${x.sesion.id}"><span>${L.resumenSeries(x.series, ej)}<small>Semana ${x.sesion.semana}${x.sesion.intento > 1 ? `, intento ${x.sesion.intento}` : ''}${x.ritmo ? ` · bajada ${x.ritmo} s` : ''}${ej.eligeAgarre ? ` · ${x.agarre}` : ''}</small></span><span>${L.fechaCorta(x.sesion.fecha)}</span></a></li>`).join('')}</ul>` : '');
  }
  if (que === 'dominadas') {
    const x = L.dominadas(d, cicloF()), nom = { prono: 'Pronas', neutro: 'Neutras' }, g = x[F.agarre];
    h = `${selCiclo()}${elegir('agarre', [['prono', 'Pronas'], ['neutro', 'Neutras']], 'Agarre')}<p class="dato sube">${g.puntos.length ? g.total : 'Sin registro'}</p><p class="gris">dominadas estrictas ${nom[F.agarre].toLowerCase()}</p>
      ${grafica({ titulo: 'Dominadas por sesión', unidad: 'rep.', series: ['prono', 'neutro'].map(k => ({ nombre: nom[k], activa: k === F.agarre, puntos: x[k].puntos.map(p => ({ clave: p.sesion, fecha: p.fecha, valor: p.valor })) })), vacio: 'Guarda tus dominadas del miércoles o del viernes para empezar la gráfica.' })}`;
  }
  if (que === 'bulgaras') {
    const ej = ejercicioPorId('lun-1'), l = L.historial(d, 'lun-1', { ciclo: cicloF() });
    const series = ['izq', 'der'].map(k => ({ nombre: `Pierna ${LADOS[k].toLowerCase()}`, activa: k === F.pierna, puntos: l.map(x => ({ clave: x.sesion.id, fecha: x.sesion.fecha, valor: L.medidaDe(x.series, F.que, k) })).filter(p => p.valor != null) }));
    h = `${selCiclo()}${elegir('pierna', [['izq', 'Izquierda'], ['der', 'Derecha']], 'Pierna')}${elegir('que', [['reps', 'Repeticiones'], ['kg', 'Carga']], 'Dato')}
      ${grafica({ titulo: F.que === 'kg' ? 'Carga máxima, kg' : 'Repeticiones por serie, promedio', unidad: F.que === 'kg' ? 'kg' : 'rep.', series, vacio: F.que === 'kg' ? 'Registra la carga de cada pierna en las búlgaras del lunes. Con el propio peso, mira las repeticiones.' : 'Guarda las búlgaras del lunes con el dato de cada pierna.' })}<div class="sube">${textoComparacion(l, ej)}</div>`;
  }
  if (que === 'medidas') {
    const sem = F.semana || L.lunesDe(L.hoy()), m = d.medidas[sem] || {}, claves = Object.keys(d.medidas).sort();
    const v = ui.medidas?.sem === sem ? ui.medidas.v : { peso: num(m.peso), cintura: num(m.cintura), nota: m.nota || '' };
    h = `<div class="campo"><label for="m-semana">Semana que incluye el</label><input type="date" id="m-semana" data-cambio="semana-medida" value="${sem}" max="${L.hoy()}"></div><p class="gris chico" style="margin-top:6px">Del ${L.fechaCorta(sem)} al ${L.fechaCorta(L.sumarDias(sem, 6))}</p>
      <div class="par campo"><div><label for="m-peso">Peso medio, kg</label><input id="m-peso" data-medida="peso" inputmode="decimal" autocomplete="off" value="${esc(v.peso)}"></div><div><label for="m-cintura">Cintura, cm</label><input id="m-cintura" data-medida="cintura" inputmode="decimal" autocomplete="off" value="${esc(v.cintura)}"></div></div>
      <div class="campo"><label for="m-nota">¿Cómo te recuperaste?</label><textarea id="m-nota" data-medida="nota" maxlength="1500">${esc(v.nota)}</textarea></div><p class="error" id="error" role="alert"></p>
      <p class="gris chico campo">El peso medio sale de tres o cuatro mañanas en condiciones similares. La cintura se mide una vez por semana.</p>
      <div class="sube">${elegir('medida', [['peso', 'Peso'], ['cintura', 'Cintura']], 'Medida')}</div>
      ${grafica({ titulo: F.medida === 'peso' ? 'Peso medio, kg' : 'Cintura, cm', unidad: F.medida === 'peso' ? 'kg' : 'cm', series: [{ nombre: F.medida, activa: true, puntos: claves.filter(k => d.medidas[k][F.medida] != null).map(k => ({ clave: k, fecha: k, valor: d.medidas[k][F.medida] })) }], vacio: F.medida === 'peso' ? 'Registra tu peso medio de la semana.' : 'Registra tu cintura una vez por semana.' })}
      ${claves.length ? `<h2>Semanas registradas</h2><ul class="lista">${[...claves].reverse().map(k => { const y = d.medidas[k]; return `<li><button type="button" class="fila" data-acto="abrir-medida" data-v="${k}"><span>${[y.peso != null ? `${L.nKg(y.peso)} kg` : '', y.cintura != null ? `${L.nKg(y.cintura)} cm` : ''].filter(Boolean).join(' · ') || 'Solo nota'}${y.nota ? `<small>${esc(y.nota)}</small>` : ''}</span><span>${L.fechaCorta(k)}</span></button></li>`; }).join('')}</ul>` : ''}`;
  }
  if (que === 'guia') h = `<p class="gris">Referencia opcional del plan. La app no ajusta tu alimentación.</p><ul class="lista">${GUIA.map(([t, x]) => `<li style="padding:14px 0"><span class="gris">${t}</span><br>${x}</li>`).join('')}</ul>`;
  vista.innerHTML = `<div class="barra"><span>Progreso</span>${enlace('#/ajustes', 'Ajustes')}</div><h1 tabindex="-1">${{ semanas: 'Sesiones por semana', ejercicios: 'Por ejercicio', dominadas: 'Dominadas', bulgaras: 'Sentadilla búlgara', medidas: 'Peso y cintura', guia: 'Alimentación' }[que]}</h1>
    <div class="vistas">${VISTAS.map(([k, t]) => `<a href="#/progreso/${k}" ${k === que ? 'aria-current="page"' : ''}>${t}</a>`).join('')}</div>${h}`;
  return { nav: 'progreso', pie: que === 'medidas' ? principal('guardar-medidas', 'Guardar semana') : '' };
}

// ---------- Ajustes y ayuda ----------
const PASOS_IOS = ['Abre esta página en Safari.', 'Toca Compartir (el cuadro con la flecha hacia arriba). Si no lo ves, está en el menú de tres puntos.', 'Elige «Agregar a Inicio».', 'Toca «Agregar» y abre Mamadon desde el ícono.'];
const PASOS_ANDROID = ['Abre esta página en Chrome.', 'Toca el menú de tres puntos.', 'Elige «Agregar a la pantalla principal» o «Instalar app».', 'Confirma y abre Mamadon desde el ícono.'];
const pasos = l => `<ol class="lista">${l.map((x, i) => `<li style="padding:12px 0">${i + 1}. ${x}</li>`).join('')}</ol>`;
const NOTA_IOS = '<p class="gris campo">En iPhone, Safari y el ícono pueden guardar los datos por separado. Agrega el ícono antes de registrar. Si ya registraste en Safari, exporta una copia y restáurala desde el ícono.</p>';
function verAjustes() {
  const d = D();
  vista.innerHTML = `<div class="barra"><button type="button" class="texto gris" data-acto="volver">‹ Volver</button></div><h1 tabindex="-1">Ajustes y ayuda</h1>
    <h2>Descansos</h2>${Object.entries(DESCANSOS).map(([k, x]) => `<div class="campo"><label for="des-${k}">${x.nombre}</label><select id="des-${k}" data-cambio="descanso" data-k="${k}">${Array.from({ length: (x.max - x.min) / 15 + 1 }, (_, i) => x.min + i * 15).map(v => opcion(v, `${L.reloj(v)} min`, d.ajustes.descanso[k])).join('')}</select></div>`).join('')}
    <h2>Lado que empieza</h2><div class="opciones" role="group" aria-label="Lado que empieza">${['izq', 'der'].map(k => `<button type="button" data-acto="primer-lado" data-v="${k}" aria-pressed="${d.ajustes.primerLado === k}">${LADOS[k]}</button>`).join('')}</div>
    <h2>Copia de tus registros</h2><p class="gris">Todo se guarda solo en este dispositivo. Exporta una copia de vez en cuando, y antes de cambiar de celular o borrar los datos del navegador.</p>
    <ul class="lista"><li><button type="button" class="fila" data-acto="exportar">Exportar copia (JSON)</button></li><li><button type="button" class="fila" data-acto="importar">Restaurar una copia (JSON)</button></li><li><button type="button" class="fila" data-acto="csv">Exportar series (CSV)</button></li></ul><input type="file" id="archivo" accept=".json,application/json" hidden>
    <h2>Ayuda</h2><details><summary>Agregar a inicio en iPhone</summary><div>${pasos(PASOS_IOS)}${NOTA_IOS}</div></details><details><summary>Agregar a inicio en Android</summary><div>${pasos(PASOS_ANDROID)}</div></details>
    <details><summary>Pasar los registros a otro dispositivo</summary><div>${pasos(['En este dispositivo, toca «Exportar copia (JSON)» y guarda el archivo.', 'Envíatelo por el medio que prefieras.', 'En el otro dispositivo, abre Mamadon, entra a Ajustes y toca «Restaurar una copia (JSON)».', 'Elige el archivo y confirma. La copia reemplaza lo que haya en ese dispositivo.'])}</div></details>
    <h2>Referencias personales</h2><p class="gris">Opcionales. Se quedan en este dispositivo y no cambian el plan.</p>
    <div class="campo"><label for="r-dom">Dominadas estrictas</label><input id="r-dom" data-ref="dominadas" maxlength="60" autocomplete="off" value="${esc(d.referencias.dominadas)}"></div><div class="campo"><label for="r-curl">Curl por brazo</label><input id="r-curl" data-ref="curl" maxlength="60" autocomplete="off" value="${esc(d.referencias.curl)}"></div><div class="campo"><label for="r-nota">Otras notas</label><textarea id="r-nota" data-ref="nota" maxlength="1500">${esc(d.referencias.nota)}</textarea></div>
    <p class="gris sube">Versión ${VERSION}<br>Uso sin conexión: ${ui.sw?.active ? '✓ listo' : '○ todavía no. Abre la app con internet y espera unos segundos'}</p>`;
  return { nav: '' };
}

// ---------- Descanso ----------
const restante = t => (t.pausa != null ? t.pausa : (t.termina - Date.now()) / 1000);
function iniciarDescanso(s, ej) {
  const total = D().ajustes.descanso[ej.descanso];
  D().descansoActivo = { sesion: s.id, ejercicio: ej.id, total, termina: Date.now() + total * 1000, pausa: null, mini: false };
}
let terminado = null;
function latido() {
  const t = D().descansoActivo;
  if (!t) { document.body.classList.remove('senal'); return; }
  const q = restante(t);
  // Un descanso que acabó hace rato ya no aporta nada al retomar.
  if (q < -900) { cambiar(d => { d.descansoActivo = null; }); if (ui.ruta.startsWith('entrenar')) pintar(); return; }
  if (!ui.ruta.startsWith(`entrenar/${t.sesion}`)) return;
  document.querySelectorAll('[data-reloj]').forEach(e => { const x = L.reloj(q); if (e.textContent !== x) e.textContent = x; });
  const b = $('[data-barra]'); if (b) b.style.width = `${Math.max(0, Math.min(100, 100 - q / t.total * 100))}%`;
  if (q <= 0 && terminado !== t.termina) {
    terminado = t.termina;
    if (t.mini) { const e = $('[data-estado-descanso]'); if (e) e.textContent = '✓ Descanso terminado'; } else pintar();
    if (q > -3) {
      document.body.classList.add('senal'); setTimeout(() => document.body.classList.remove('senal'), 3000);
      navigator.vibrate?.([200, 100, 200]);
    }
  }
}
setInterval(latido, 250);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { latido(); ui.sw?.update().catch(() => {}); } });
function quitarDescanso() {
  cambiar(d => { d.descansoActivo = null; const a = actual(); if (a && a.s.estado === 'curso' && L.completo(a.s, a.ej)) { const p = L.siguientePos(a.s, a.s.pos); if (p) a.s.pos = p; } });
  pintar(true);
}

// ---------- Guardar series ----------
function leerMedida(ej, v, k = '') {
  const kg = L.leerDecimal(v['kg' + k]), reps = L.leerEntero(v['reps' + k]), que = ej.unidad === 'recorridos' ? 'los recorridos' : 'las repeticiones';
  if (Number.isNaN(kg) || kg > 1000) return { campo: 'kg' + k, error: 'Escribe la carga en kg, por ejemplo 8,5.' };
  if (kg === null && ej.carga === 'si') return { campo: 'kg' + k, error: 'Escribe la carga en kg.' };
  if (reps === null) return { campo: 'reps' + k, error: `Escribe ${que} que hiciste.` };
  if (Number.isNaN(reps) || reps < 1) return { campo: 'reps' + k, error: `Escribe ${que} con un número entero desde 1.` };
  return { m: { kg, reps } };
}
function mostrarError(campo, texto) {
  vista.querySelectorAll('[aria-invalid]').forEach(e => e.removeAttribute('aria-invalid'));
  $('#error').textContent = texto; const e = document.getElementById(campo);
  if (e) { e.setAttribute('aria-invalid', 'true'); e.setAttribute('aria-describedby', 'error'); e.focus(); }
}
function guardarSerie() {
  const a = actual(); if (!a || Date.now() - ui.ocupado < 500) return;
  const { s, ej } = a, v = valores(s, ej), ed = editando(s, ej), nueva = { rir: v.rir === '' || v.rir == null ? null : Number(v.rir), nota: (v.nota || '').trim() };
  if (!ed && L.hechas(s, ej.id) >= L.seriesPlan(ej, s.semana, s)) return;
  if (ej.lado) {
    nueva.lados = {};
    const orden = D().ajustes.primerLado === 'der' ? ['der', 'izq'] : ['izq', 'der'];
    for (const l of orden) {
      const r = leerMedida(ej, v, '_' + l);
      if (r.error) return mostrarError(r.campo, `${nombreLado(ej, l)}: ${r.error.charAt(0).toLowerCase() + r.error.slice(1)}${l === orden[1] ? ' La serie cuenta cuando completas ambos lados.' : ''}`);
      nueva.lados[l] = r.m;
    }
  } else { const r = leerMedida(ej, v); if (r.error) return mostrarError(r.campo, r.error); Object.assign(nueva, r.m); }
  ui.ocupado = Date.now();
  document.activeElement?.blur();
  const bajo = L.repsDe(nueva) < ej.min;
  if (ed) {
    cambiar(() => { const x = s.series[ej.id][ed.i]; s.series[ej.id][ed.i] = { id: x.id, hora: x.hora, ...nueva, ritmo: ed.ritmo, agarre: ed.agarre }; if (s.estado === 'curso') s.tocada = new Date().toISOString(); else s.omitido = L.textoOmitido(s); });
    ui.edicion = null; avisar('Cambios guardados'); return pintar(true);
  }
  cambiar(d => {
    const ritmo = L.ritmoDe(d, s, ej), agarre = L.agarreDe(d, s, ej);
    (s.series[ej.id] ||= []).push({ id: almacen.idUnico(), hora: new Date().toISOString(), ...nueva, ritmo, agarre });
    if (ritmo && s.semana >= 3) s.ritmos[ej.id] = ritmo;
    if (ej.eligeAgarre) s.agarres[ej.id] = agarre;
    delete s.borradores[ej.id];
    if (s.estado === 'curso') { s.tocada = new Date().toISOString(); d.descansoActivo = null; if (L.pendientes(s).length) iniciarDescanso(s, ej); }
    else s.omitido = L.textoOmitido(s);
  });
  avisar(estado.error ? 'La serie está en pantalla, pero no se pudo guardar en el dispositivo' : bajo ? 'Serie guardada, por debajo del rango. Si perdiste el control, descansa más o baja la carga.' : '');
  pintar(true);
}
function escribir(campo, valor) {
  const a = actual(); if (!a) return;
  const ed = editando(a.s, a.ej);
  if (ed) ed.v[campo] = valor;
  else cambiar(() => { const b = a.s.borradores[a.ej.id] ||= {}; if (valor === '') delete b[campo]; else b[campo] = valor; if (!Object.keys(b).length) delete a.s.borradores[a.ej.id]; });
}

// ---------- Acciones ----------
const lunesInicio = f => (L.diaSemana(f) > 4 ? L.sumarDias(L.lunesDe(f), 7) : L.lunesDe(f));
const acciones = {
  cerrar, volver: () => { if (ui.pasos > 1) history.back(); else location.hash = '#/hoy'; },
  'accion-mensaje': () => { const f = ui.deshacer; mensaje.textContent = ''; ui.deshacer = null; f?.(); },
  exportar, csv: () => entregar(`mamadon-series-${L.hoy()}.csv`, L.csv(D()), 'text/csv'),
  'bajar-ilegible': () => entregar(`mamadon-original-${L.hoy()}.txt`, estado.ilegible, 'text/plain'),
  importar: () => $('#archivo').click(),
  'confirmar-importar': () => {
    const c = ui.copia; if (!c) return; cerrar(); ui.copia = null;
    if (almacen.reemplazar(c)) { ui.abiertas = null; ui.cicloVer = null; ui.edicion = null; ui.medidas = null; location.hash = '#/hoy'; pintar(true); avisar('Copia restaurada'); }
    else { pintar(); avisar('No se pudo restaurar. Tus datos anteriores siguen aquí.'); }
  },
  actualizar: () => { ui.aplicando = true; ui.sw?.waiting?.postMessage('aplicar'); },
  instalar: async () => {
    if (ui.instalar) { const p = ui.instalar; ui.instalar = null; p.prompt(); await p.userChoice; return; }
    abrir('Agregar a inicio', `${pasos(esIos() ? PASOS_IOS : /Android/.test(navigator.userAgent) ? PASOS_ANDROID : ['Abre esta página en el celular, con Safari en iPhone o Chrome en Android.', 'Usa «Agregar a Inicio» o «Instalar app» en el menú del navegador.'])}${esIos() ? NOTA_IOS : ''}${cancelar('Cerrar')}`);
  },
  iniciar: e => {
    const q = idPartes(e.dataset.id); if (!q) return;
    if (!q.sesion && q.vigente) cambiar(d => L.crearSesion(d, q.semana, q.dia));
    navigator.storage?.persist?.().catch(() => {});
    location.replace(`#/entrenar/${q.id}`);
  },
  ir: e => { const a = actual(); if (!a) return; ui.edicion = null; cambiar(() => { a.s.pos = Number(e.dataset.pos); if (a.s.estado === 'curso') a.s.tocada = new Date().toISOString(); }); const h = `#/entrenar/${a.id}`; if (location.hash === h) pintar(true); else location.hash = h; },
  guardar: guardarSerie,
  copiar: e => { const a = actual(), v = { ...valores(a.s, a.ej) }; for (const c of ['kg', 'reps']) escribir(`${c}_${e.dataset.a}`, v[`${c}_${e.dataset.de}`] || ''); pintar(); },
  'repetir-serie': () => { const a = actual(), l = a.s.series[a.ej.id], v = formDe(l[l.length - 1]); for (const [k, x] of Object.entries(v)) if (k !== 'rir' && k !== 'nota') escribir(k, x); pintar(); },
  rir: e => { const a = actual(), v = valores(a.s, a.ej); escribir('rir', v.rir === e.dataset.v ? '' : e.dataset.v); pintar(); },
  ritmo: e => { const a = actual(), r = Number(e.dataset.v), ed = editando(a.s, a.ej); if (ed) ed.ritmo = r; else cambiar(() => { a.s.ritmos[a.ej.id] = r; }); pintar(); },
  agarre: e => { const a = actual(), ed = editando(a.s, a.ej); if (ed) ed.agarre = e.dataset.v; else cambiar(() => { a.s.agarres[a.ej.id] = e.dataset.v; delete a.s.metas[a.ej.id]; }); pintar(); },
  editar: e => { const a = actual(), i = Number(e.dataset.i), x = a.s.series[a.ej.id][i]; ui.edicion = { sesion: a.id, ej: a.ej.id, i, v: { ...formVacio(), ...formDe(x) }, ritmo: x.ritmo, agarre: x.agarre }; pintar(true); },
  'cancelar-edicion': () => { ui.edicion = null; pintar(true); },
  'deshacer-serie': () => {
    const a = actual(), { i } = ui.edicion, x = a.s.series[a.ej.id][i], id = a.id, ej = a.ej.id;
    cambiar(d => { a.s.series[ej].splice(i, 1); if (!a.s.series[ej].length) delete a.s.series[ej]; if (d.descansoActivo?.sesion === id) d.descansoActivo = null; if (a.s.estado === 'terminada') a.s.omitido = L.textoOmitido(a.s); });
    ui.edicion = null; pintar(true);
    avisar(`Serie ${i + 1} eliminada`, 'Restaurar', () => {
      const s = D().sesiones[id]; if (!s || L.hechas(s, ej) >= L.seriesPlan(ejercicioPorId(ej), s.semana, s) || (s.series[ej] || []).some(y => y.id === x.id)) return avisar('Ya hay otra serie en su lugar');
      cambiar(() => { (s.series[ej] ||= []).splice(i, 0, x); if (s.estado === 'terminada') s.omitido = L.textoOmitido(s); }); pintar();
    });
  },
  'corregir-ultima': () => { const a = actual(), t = D().descansoActivo, e = ejercicioPorId(t.ejercicio); cambiar(() => { t.mini = true; a.s.pos = e.pos; }); const i = L.hechas(a.s, e.id) - 1; if (i < 0) return pintar(true); acciones.editar({ dataset: { i } }); },
  'ver-descanso': () => { const t = D().descansoActivo; ui.edicion = null; if (!t) return pintar(true); if (restante(t) <= 0) return quitarDescanso(); cambiar(() => { t.mini = false; }); pintar(true); },
  pausar: () => { cambiar(d => { const t = d.descansoActivo; if (t && t.pausa == null) { t.pausa = Math.max(0, restante(t)); t.termina = null; } }); pintar(); },
  reanudar: () => { cambiar(d => { const t = d.descansoActivo; if (t && t.pausa != null) { t.termina = Date.now() + t.pausa * 1000; t.pausa = null; } }); pintar(); },
  sumar: () => { cambiar(d => { const t = d.descansoActivo; if (!t) return; if (t.pausa != null) t.pausa += 15; else t.termina = Math.max(t.termina, Date.now()) + 15000; t.total += 15; }); latido(); },
  omitir: quitarDescanso, seguir: quitarDescanso,
  'ajustar-descanso': () => {
    const t = D().descansoActivo, k = ejercicioPorId(t.ejercicio).descanso, x = DESCANSOS[k];
    abrir('Ajustar descanso', `<p class="gris">Para ejercicios de tipo ${x.nombre.toLowerCase()}. Se aplica ahora y en los próximos.</p><div class="lista">${Array.from({ length: (x.max - x.min) / 15 + 1 }, (_, i) => x.min + 15 * i).map(v => `<label class="fila"><input type="radio" name="des" value="${v}" ${D().ajustes.descanso[k] === v ? 'checked' : ''}><span class="tnum">${L.reloj(v)} min</span></label>`).join('')}</div>${principal('fijar-descanso', 'Usar este descanso', `data-k="${k}"`)}${cancelar()}`);
  },
  'fijar-descanso': e => {
    const v = Number(hoja.querySelector('[name=des]:checked')?.value); cerrar(); if (!v) return;
    cambiar(d => { d.ajustes.descanso[e.dataset.k] = v; const t = d.descansoActivo; if (!t) return; const pasado = t.total - restante(t), q = Math.max(0, v - pasado); t.total = v; if (t.pausa != null) t.pausa = q; else t.termina = Date.now() + q * 1000; });
    pintar();
  },
  extra: e => { const a = actual(); cambiar(() => { a.s.extraPantorrilla = e.dataset.v === '1'; }); pintar(); },
  lado: () => { cambiar(d => { d.ajustes.primerLado = d.ajustes.primerLado === 'der' ? 'izq' : 'der'; }); pintar(); },
  'primer-lado': e => { cambiar(d => { d.ajustes.primerLado = e.dataset.v; }); pintar(); },
  meta: () => {
    const a = actual(), g = L.sugerir(D(), a.s, a.ej); if (!g.meta) return;
    const u = a.ej.unidad === 'recorridos' ? 'recorridos' : 'repeticiones', t = m => `${m.kg != null ? L.nKg(m.kg) + ' kg × ' : ''}${m.reps.join(', ')} ${u}`;
    const igual = JSON.stringify(g.meta) === JSON.stringify(g.mantener) && !g.pideCarga;
    abrir('Meta para hoy', `<p>${g.texto}</p>${g.pideCarga ? `<div class="campo"><label for="meta-kg">Nueva carga, kg${g.meta.kg != null ? ` (antes ${L.nKg(g.meta.kg)})` : ''}</label><input id="meta-kg" inputmode="decimal" autocomplete="off"></div><p class="error" id="error-hoja" role="alert"></p>` : ''}
      ${principal('fijar-meta', g.pideCarga ? 'Usar esta carga' : `Usar ${t(g.meta)}`, 'data-v="meta"')}${igual ? '' : boton('fijar-meta', `Mantener ${t(g.mantener)}`, 'data-v="mantener"')}${cancelar()}`);
  },
  'fijar-meta': e => {
    const a = actual(), g = L.sugerir(D(), a.s, a.ej), m = { ...g[e.dataset.v] };
    if (e.dataset.v === 'meta' && g.pideCarga) {
      const k = L.leerDecimal($('#meta-kg').value);
      if (k === null || Number.isNaN(k) || k <= (m.kg || 0) || k > 1000) { $('#error-hoja').textContent = m.kg != null ? `Escribe una carga mayor que ${L.nKg(m.kg)} kg, o mantén la actual.` : 'Escribe la carga en kg.'; return; }
      m.kg = k;
    }
    m.texto = e.dataset.v === 'meta' && g.tipo === 'variante' ? 'Prueba con los pies elevados.' : '';
    cambiar(() => { a.s.metas[a.ej.id] = m; }); cerrar(); pintar();
  },
  fatiga: () => {
    const a = actual(), n = L.seriesPlan(a.ej, a.s.semana, a.s), puede = n > Math.max(1, L.hechas(a.s, a.ej.id));
    abrir('Si la fatiga afecta la técnica', `<p>Detén la serie y descansa. Guarda solo las repeticiones que controlaste.</p><ul class="lista"><li><button type="button" class="fila" data-acto="por-fatiga" data-v="mantener">Mantener la carga<span></span></button></li>${puede ? `<li><button type="button" class="fila" data-acto="por-fatiga" data-v="quitar"><span>Quitar una serie<small>Quedan ${n - 1} de ${a.ej.nombre.toLowerCase()} hoy</small></span></button></li>` : ''}${a.vigente ? '<li><button type="button" class="fila" data-acto="por-fatiga" data-v="semana"><span>Repetir la semana<small>Crea un intento nuevo y conserva este</small></span></button></li>' : ''}</ul>${cancelar()}`);
  },
  'por-fatiga': e => {
    const a = actual(), v = e.dataset.v;
    cambiar(() => { a.s.fatiga[a.ej.id] = true; if (v === 'quitar') a.s.menos[a.ej.id] = (a.s.menos[a.ej.id] || 0) + 1; });
    if (v === 'semana') return acciones.repetir({ dataset: { semana: a.semana } });
    cerrar(); avisar(v === 'quitar' ? 'Serie quitada de esta sesión' : 'Anotado. La próxima meta mantendrá la carga'); pintar();
  },
  terminar: () => {
    const a = actual(); if (!a) return; const om = L.textoOmitido(a.s);
    if (!om.length) return acciones['confirmar-terminar']();
    abrir('Quedan pendientes', `<p>Si terminas ahora, esto queda como omitido:</p><ul class="lista">${om.map(x => `<li class="fila">${esc(x)}</li>`).join('')}</ul>${principal('cerrar', 'Seguir entrenando')}${boton('confirmar-terminar', 'Terminar con lo registrado')}`);
  },
  'confirmar-terminar': () => { const a = actual(); if (!a) return; cerrar(); ui.edicion = null; cambiar(d => L.terminar(d, a.id)); location.replace(`#/resumen/${a.id}`); },
  'listo-correccion': e => { ui.edicion = null; location.hash = `#/sesion/${e.dataset.id}`; },
  descartar: e => { abrir('Descartar sesión', `<p>Se borran las ${L.seriesHechas(D().sesiones[e.dataset.id])} series registradas en esta sesión. No se puede deshacer.</p>${principal('cerrar', 'Conservar')}${boton('confirmar-descartar', 'Descartar', `data-id="${e.dataset.id}"`)}`); },
  'confirmar-descartar': e => { cerrar(); cambiar(d => { delete d.sesiones[e.dataset.id]; if (d.descansoActivo?.sesion === e.dataset.id) d.descansoActivo = null; }); ui.edicion = null; location.hash = '#/hoy'; pintar(); },
  'elegir-inicio': () => {
    const h = L.hoy(), i = L.diaSemana(h);
    abrir('Elegir inicio', `<div class="campo"><label for="ini-fecha">Fecha de inicio</label><input type="date" id="ini-fecha" value="${h}" min="${h}"></div><fieldset><legend>Primera sesión</legend><div class="lista">${DIAS.map((x, j) => `<label class="fila"><input type="radio" name="ini" value="${x.id}" ${j === (i > 4 ? 0 : i) ? 'checked' : ''}><span>${x.nombre}<small>${x.dia}</small></span></label>`).join('')}</div></fieldset><p class="error" id="error-hoja" role="alert"></p>${principal('fijar-inicio', 'Guardar inicio')}${cancelar()}`);
  },
  'fijar-inicio': () => {
    const f = $('#ini-fecha').value, dia = hoja.querySelector('[name=ini]:checked').value;
    if (!almacen.esFecha(f) || f < L.hoy()) { $('#error-hoja').textContent = 'Elige una fecha de hoy en adelante.'; return; }
    cambiar(d => { const c = L.cicloActual(d); c.inicio = f; c.ancla = { semana: 1, lunes: lunesInicio(f) }; if (L.fechaPrevista(c, 1, dia) !== f) c.mover[L.claveMover(c, 1, dia)] = f; });
    cerrar(); pintar(true);
  },
  'cambiar-hoy': () => {
    const d = D(), a = L.agendaDe(d), c = a.ciclo, l = [];
    for (const w of [a.semana - 1, a.semana]) if (w >= 1) for (const x of DIAS) { const s = L.sesionDe(d, c, w, x.id); if (s?.estado !== 'terminada') l.push([w, x, s]); }
    abrir('Cambiar la sesión de hoy', l.length ? `<ul class="lista">${l.map(([w, x, s]) => `<li><button type="button" class="fila" data-acto="poner-hoy" data-semana="${w}" data-dia="${x.id}"><span>${x.nombre}<small>Semana ${w} · ${x.dia}</small></span><span>${ESTADOS[s?.estado || 'pendiente'].join(' ')}</span></button></li>`).join('')}</ul>${cancelar()}` : `<p>No quedan sesiones pendientes en esta semana. Elige otra desde Plan.</p>${cancelar('Cerrar')}`);
  },
  'poner-hoy': e => {
    const w = Number(e.dataset.semana), dia = e.dataset.dia, h = L.hoy(); cerrar();
    cambiar(d => {
      const c = L.cicloActual(d), s = L.sesionDe(d, c, w, dia);
      if (s) { s.tocada = new Date().toISOString(); return; }
      // Solo una sesión elegida por día: las demás vuelven a su fecha.
      for (const [k, v] of Object.entries(c.mover)) if (v === h) delete c.mover[k];
      c.mover[L.claveMover(c, w, dia)] = h;
    });
    const otra = L.agendaDe(D()); pintar(true);
    if (otra.motivo === 'curso' && otra.principal.dia !== dia) avisar('Primero termina o descarta la sesión en curso');
  },
  reprogramar: e => {
    const q = idPartes(e.dataset.id), f = L.fechaPrevista(q.ciclo, q.semana, q.dia), h = L.hoy();
    abrir('Reprogramar', `<p>${diaPorId(q.dia).nombre}, semana ${q.semana}</p><div class="campo"><label for="rep-fecha">Nueva fecha</label><input type="date" id="rep-fecha" min="${h}" value="${f && f >= h ? f : h}"></div><p class="error" id="error-hoja" role="alert"></p>${principal('fijar-fecha', 'Guardar fecha', `data-id="${q.id}"`)}${q.ciclo.mover[L.claveMover(q.ciclo, q.semana, q.dia)] ? boton('quitar-fecha', 'Volver a la fecha del plan', `data-id="${q.id}"`) : ''}${cancelar()}`);
  },
  'fijar-fecha': e => {
    const q = idPartes(e.dataset.id), f = $('#rep-fecha').value;
    if (!almacen.esFecha(f) || f < L.hoy()) { $('#error-hoja').textContent = 'Elige una fecha de hoy en adelante.'; return; }
    cambiar(() => { q.ciclo.mover[L.claveMover(q.ciclo, q.semana, q.dia)] = f; }); cerrar(); pintar(); avisar(`Quedó para el ${L.fechaLarga(f)}`);
  },
  'quitar-fecha': e => { const q = idPartes(e.dataset.id); cambiar(() => { delete q.ciclo.mover[L.claveMover(q.ciclo, q.semana, q.dia)]; }); cerrar(); pintar(); },
  'usar-semana': e => { const w = e.dataset.semana, f = lunesInicio(L.hoy()); abrir(`Usar la semana ${w}`, `<p>La semana ${w} queda en el calendario desde el ${L.fechaLarga(f)}. Tus registros no cambian.</p>${principal('fijar-semana', 'Usar esta semana', `data-semana="${w}"`)}${cancelar()}`); },
  'fijar-semana': e => { cambiar(d => { const c = L.cicloActual(d); c.ancla = { semana: Number(e.dataset.semana), lunes: lunesInicio(L.hoy()) }; if (!c.inicio || c.inicio > L.hoy()) c.inicio = L.hoy(); }); cerrar(); ui.abiertas = null; pintar(true); },
  repetir: e => {
    const w = Number(e.dataset.semana), c = L.cicloActual(D()), n = L.intentoDe(c, w), h = L.hoy(), prox = L.sumarDias(L.lunesDe(h), 7), curso = DIAS.some(x => L.sesionDe(D(), c, w, x.id)?.estado === 'curso');
    abrir(`Repetir la semana ${w}`, `<p>Se crea el intento ${n + 1}. El intento ${n} se conserva.${curso ? ' La sesión en curso se cierra con lo registrado.' : ''}</p><fieldset><legend>Empieza</legend><div class="lista">${L.diaSemana(h) < 5 ? `<label class="fila"><input type="radio" name="rep" value="${L.lunesDe(h)}" checked><span>Esta semana</span></label>` : ''}<label class="fila"><input type="radio" name="rep" value="${prox}" ${L.diaSemana(h) > 4 ? 'checked' : ''}><span>El ${L.fechaLarga(prox)}</span></label></div></fieldset>${principal('confirmar-repetir', 'Crear intento', `data-semana="${w}"`)}${cancelar()}`);
  },
  'confirmar-repetir': e => {
    const w = Number(e.dataset.semana), lunes = hoja.querySelector('[name=rep]:checked').value;
    cambiar(d => { const c = L.cicloActual(d); for (const x of DIAS) { const s = L.sesionDe(d, c, w, x.id); if (s?.estado === 'curso') L.terminar(d, s.id); } L.repetirSemana(d, w, lunes); });
    cerrar(); ui.edicion = null; ui.abiertas = null; location.hash = '#/plan'; pintar(true); avisar(`Semana ${w}, intento nuevo`);
  },
  'nuevo-ciclo': () => { const n = D().ciclo + 1; abrir('Iniciar otro ciclo', `<p>El ciclo ${n} empieza desde la semana 1. El historial del ciclo ${n - 1} se conserva y puedes consultarlo en Plan y Progreso.</p>${principal('confirmar-ciclo', `Iniciar ciclo ${n}`)}${cancelar()}`); },
  'confirmar-ciclo': () => {
    cambiar(d => { const c = L.cicloActual(d); for (const s of Object.values(d.sesiones)) if (s.ciclo === c.n && s.estado === 'curso') L.terminar(d, s.id); c.cerrado = new Date().toISOString(); d.ciclos.push(almacen.nuevoCiclo(c.n + 1)); d.ciclo = c.n + 1; });
    cerrar(); ui.cicloVer = null; ui.abiertas = null; ui.filtro.ciclo = ''; location.hash = '#/hoy'; pintar(true);
  },
  filtro: e => { ui.filtro[e.dataset.k] = e.dataset.v; pintar(); },
  'abrir-medida': e => { ui.medidas = null; ui.filtro.semana = e.dataset.v; pintar(true); },
  'guardar-medidas': () => {
    const sem = ui.filtro.semana || L.lunesDe(L.hoy()), peso = L.leerDecimal($('#m-peso').value), cintura = L.leerDecimal($('#m-cintura').value), nota = $('#m-nota').value.trim();
    if (Number.isNaN(peso) || (peso !== null && (peso < 20 || peso > 400))) return mostrarError('m-peso', 'Escribe el peso en kg, por ejemplo 70,5.');
    if (Number.isNaN(cintura) || (cintura !== null && (cintura < 30 || cintura > 300))) return mostrarError('m-cintura', 'Escribe la cintura en cm, por ejemplo 80,5.');
    if (peso === null && cintura === null && !nota && !D().medidas[sem]) return mostrarError('m-peso', 'Escribe al menos un dato.');
    cambiar(d => { if (peso === null && cintura === null && !nota) delete d.medidas[sem]; else d.medidas[sem] = { peso, cintura, nota }; });
    ui.medidas = null; document.activeElement?.blur(); pintar(); avisar('Semana guardada');
  }
};
const cambios = {
  abdomen: e => { const a = actual(); cambiar(() => { a.s.abdomen = e.checked; if (a.s.estado === 'curso') a.s.tocada = new Date().toISOString(); else a.s.omitido = L.textoOmitido(a.s); }); pintar(); },
  descanso: e => { cambiar(d => { d.ajustes.descanso[e.dataset.k] = Number(e.value); }); },
  filtro: e => { ui.filtro[e.dataset.k] = e.value; if (e.dataset.k === 'ejercicio') ui.filtro.ritmo = ''; pintar(); },
  'ciclo-ver': e => { ui.cicloVer = Number(e.value); ui.abiertas = null; pintar(); },
  'semana-medida': e => { if (almacen.esFecha(e.value) && e.value <= L.hoy()) { ui.filtro.semana = L.lunesDe(e.value); ui.medidas = null; pintar(); } }
};

document.addEventListener('click', e => { const b = e.target.closest('[data-acto]'); if (b) acciones[b.dataset.acto]?.(b); });
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.dataset.cambio) return cambios[t.dataset.cambio](t);
  if (t.id === 'archivo' && t.files[0]) {
    const f = t.files[0];
    try {
      if (f.size > 20e6) throw new almacen.ErrorCopia('El archivo es demasiado grande para ser una copia de Mamadon.');
      const c = almacen.leerCopia(await f.text()), n = x => `${L.plural(Object.keys(x.sesiones).length, 'sesión', 'sesiones')} y ${L.plural(Object.values(x.sesiones).reduce((a, s) => a + L.seriesHechas(s), 0), 'serie', 'series')}`;
      ui.copia = c;
      abrir('Restaurar copia', `<p>La copia tiene ${n(c)}.</p><p>Reemplaza lo que hay en este dispositivo: ${n(D())}.</p>${principal('confirmar-importar', 'Reemplazar mis datos')}<div class="acciones">${boton('exportar', 'Descargar lo actual')}${boton('cerrar', 'Cancelar')}</div>`);
    } catch (x) { abrir('No se pudo restaurar', `<p>${esc(x instanceof almacen.ErrorCopia ? x.message : 'No se pudo leer el archivo.')}</p><p>Tus datos siguen intactos.</p>${cancelar('Cerrar')}`); }
    t.value = '';
  }
});
document.addEventListener('input', e => {
  const t = e.target, x = t.dataset;
  if (x.campo) { escribir(x.campo, t.value); t.removeAttribute('aria-invalid'); }
  else if (x.notaSesion) cambiar(d => { d.sesiones[x.notaSesion].nota = t.value; });
  else if (x.ref) cambiar(d => { d.referencias[x.ref] = t.value; });
  else if (x.medida) { t.removeAttribute('aria-invalid'); ui.medidas = { sem: ui.filtro.semana || L.lunesDe(L.hoy()), v: { peso: $('#m-peso').value, cintura: $('#m-cintura').value, nota: $('#m-nota').value } }; }
  if (estado.error) pintarAvisos();
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || !e.target.matches?.('input[data-campo]')) return;
  e.preventDefault();
  const l = [...vista.querySelectorAll('input[data-campo]')], i = l.indexOf(e.target);
  if (l[i + 1]) l[i + 1].focus(); else e.target.blur();
});
document.addEventListener('toggle', e => { const k = e.target.dataset?.abierta; if (k && ui.abiertas) ui.abiertas[e.target.open ? 'add' : 'delete'](k); }, true);
hoja.addEventListener('click', e => { if (e.target === hoja) { const r = hoja.getBoundingClientRect(); if (e.clientY < r.top) cerrar(); } });
hoja.addEventListener('close', () => { ui.copia = hoja.open ? ui.copia : null; });
activarGraficas(vista);

// El teclado de iOS no cambia el alto de la página: se ajusta el contenedor al área visible.
const vv = window.visualViewport;
const acomodar = () => {
  const tapado = vv && innerHeight - vv.height > 120 && vv.scale === 1;
  document.body.classList.toggle('teclado', !!tapado);
  if (tapado) { document.body.style.setProperty('--alto', `${vv.height}px`); scrollTo(0, 0); }
};
vv?.addEventListener('resize', acomodar);
document.addEventListener('focusin', e => { if (e.target.matches('input:not([type=checkbox]):not([type=radio]), textarea')) setTimeout(() => { if (document.activeElement === e.target) e.target.scrollIntoView({ block: 'center' }); }, 300); });

// ---------- Rutas ----------
function pintar(arriba) {
  const [v, a, b] = (location.hash.replace(/^#\/?/, '') || 'hoy').split('/'), ruta = [v, a, b].filter(Boolean).join('/');
  const nueva = ruta !== ui.ruta, foco = document.activeElement, y = vista.scrollTop;
  const marca = foco && vista.contains(foco) ? (foco.id ? `#${CSS.escape(foco.id)}` : foco.dataset.acto ? `[data-acto="${foco.dataset.acto}"]${foco.dataset.v != null ? `[data-v="${foco.dataset.v}"]` : ''}${foco.dataset.k ? `[data-k="${foco.dataset.k}"]` : ''}` : '') : '';
  if (nueva) ui.edicion = ui.edicion && ruta === `entrenar/${ui.edicion.sesion}` ? ui.edicion : null;
  ui.ruta = ruta;
  const f = { hoy: verHoy, plan: verPlan, progreso: () => verProgreso(a), sesion: () => verSesion(a), previa: () => verPrevia(a), entrenar: () => verEntrenar(a, b), resumen: () => verResumen(a), ciclo: () => verCiclo(Number(a)), ajustes: verAjustes }[v] || perdido;
  const r = f() || {};
  const nav = r.nav === undefined ? '' : `<nav aria-label="Secciones">${[['hoy', 'Hoy'], ['plan', 'Plan'], ['progreso', 'Progreso']].map(([k, t]) => `<a href="#/${k}" ${r.nav === k ? 'aria-current="page"' : ''}>${t}</a>`).join('')}</nav>`;
  pie.innerHTML = (r.pie || '') + nav;
  pintarAvisos();
  if (nueva || arriba) { vista.scrollTop = 0; if (ui.listo) vista.querySelector('h1')?.focus({ preventScroll: true }); }
  else { vista.scrollTop = y; if (marca) vista.querySelector(marca)?.focus({ preventScroll: true }); }
  document.title = `${vista.querySelector('h1')?.textContent || 'Hoy'} · Mamadon`;
  ui.listo = true;
}
ui.pasos = 0;
addEventListener('hashchange', () => { ui.pasos++; cerrar(); pintar(); });
addEventListener('storage', e => { if (e.key === almacen.CLAVE) { almacen.cargar(); ui.edicion = null; pintar(); } });
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ui.instalar = e; });
addEventListener('appinstalled', () => { ui.instalar = null; pintar(); });
// Si la app queda abierta de un día para otro, «Hoy» se pone al día al volver.
let ultimoDia = L.hoy();
document.addEventListener('visibilitychange', () => { if (!document.hidden && L.hoy() !== ultimoDia) { ultimoDia = L.hoy(); if (/^(hoy|plan)/.test(ui.ruta)) pintar(); } });

almacen.cargar();
if (!estado.error) {
  // Prueba de escritura sin tocar los registros.
  try { localStorage.setItem('mamadon:prueba', '1'); localStorage.removeItem('mamadon:prueba'); }
  catch { estado.error = 'Este navegador no permite guardar datos. Lo que registres se perderá al cerrar.'; }
}
pintar();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (ui.aplicando) location.reload(); });
  navigator.serviceWorker.register('./sw.js', { scope: './' }).then(r => {
    ui.sw = r;
    const alDia = () => { pintarAvisos(); if (ui.ruta === 'ajustes' && !document.activeElement?.matches('input, textarea, select')) pintar(); };
    const seguir = w => w?.addEventListener('statechange', alDia);
    seguir(r.installing); r.addEventListener('updatefound', () => seguir(r.installing)); alDia();
  }).catch(() => {});
}
