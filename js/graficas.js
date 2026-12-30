// Líneas en SVG sin dependencias. La serie elegida va en amarillo; las comparaciones, en gris y discontinuas.
import { fechaCorta, nKg } from './logica.js';
const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const W = 320, H = 190, IZQ = 38, DER = 14, ARR = 26, ABA = 28;

function escala(min, max) {
  if (min === max) { const m = Math.max(1, Math.abs(min) * .1); min -= m; max += m; }
  const bruto = (max - min) / 3, p = 10 ** Math.floor(Math.log10(bruto));
  const paso = [1, 2, 2.5, 5, 10].map(x => x * p).find(x => x >= bruto);
  const a = Math.max(0, Math.floor(min / paso) * paso), marcas = [];
  for (let v = a; v < max + paso; v += paso) { marcas.push(Math.round(v * 100) / 100); if (v >= max) break; }
  return marcas;
}

export function grafica({ titulo, unidad, series, vacio }) {
  const ys = [ARR, (ARR + H - ABA) / 2, H - ABA];
  const rejilla = (y, t = '') => `<line x1="${IZQ}" x2="${W - DER}" y1="${y}" y2="${y}" stroke="var(--linea)"/><text x="${IZQ - 8}" y="${y + 5}" text-anchor="end">${t}</text>`;
  const abre = `<svg class="grafica" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(titulo)}">`;
  const todos = series.flatMap(s => s.puntos);
  if (!todos.length) return `<h2>${esc(titulo)}</h2>${abre}${ys.map(y => rejilla(y)).join('')}</svg><p class="gris">${esc(vacio)}</p>`;
  const claves = [...new Map(todos.map(p => [p.clave, p.fecha])).entries()].sort((a, b) => (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));
  const orden = new Map(claves.map(([k], i) => [k, i])), n = claves.length;
  const x = k => (n === 1 ? (IZQ + W - DER) / 2 : IZQ + 8 + orden.get(k) * (W - DER - IZQ - 16) / (n - 1));
  const m = escala(Math.min(...todos.map(p => p.valor)), Math.max(...todos.map(p => p.valor)));
  const y = v => H - ABA - (v - m[0]) / (m[m.length - 1] - m[0]) * (H - ARR - ABA);
  const dibujo = [...series].sort((a, b) => (a.activa ? 1 : 0) - (b.activa ? 1 : 0)).map(s => {
    const c = s.activa ? 'var(--acento)' : 'var(--gris)';
    const pts = [...s.puntos].sort((a, b) => orden.get(a.clave) - orden.get(b.clave));
    const u = pts[pts.length - 1];
    return `<polyline points="${pts.map(p => `${x(p.clave)},${y(p.valor)}`).join(' ')}" fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" ${s.activa ? '' : 'stroke-dasharray="5 5"'}/>`
      + pts.map(p => `<circle cx="${x(p.clave)}" cy="${y(p.valor)}" r="4.5" fill="${c}" stroke="var(--fondo)" stroke-width="2"/>`).join('')
      + (s.activa && u ? `<text class="fuerte" x="${Math.min(W - 4, x(u.clave) + 4)}" y="${y(u.valor) - 10}" text-anchor="end">${nKg(u.valor)}</text>` : '');
  }).join('');
  const ancho = n === 1 ? W : (W - DER - IZQ) / (n - 1);
  const zonas = claves.map(([k, f]) => {
    const t = `${fechaCorta(f)}: ${series.map(s => { const p = s.puntos.find(q => q.clave === k); return p ? `${series.length > 1 ? s.nombre + ' ' : ''}${nKg(p.valor)} ${unidad}` : ''; }).filter(Boolean).join(' · ')}`;
    return `<rect data-punto="${esc(t)}" data-x="${x(k)}" x="${x(k) - ancho / 2}" y="0" width="${ancho}" height="${H}" fill="transparent"><title>${esc(t)}</title></rect>`;
  }).join('');
  const fin = claves[n - 1][1];
  const leyenda = series.filter(s => s.puntos.length).length > 1 ? `<div class="leyenda">${series.filter(s => s.puntos.length).map(s => `<span><i class="${s.activa ? 'activa' : ''}"></i>${esc(s.nombre)}</span>`).join('')}</div>` : '';
  return `<h2>${esc(titulo)}</h2>${leyenda}<div class="contenedor-grafica">${abre}${m.map(v => rejilla(y(v), nKg(v))).join('')}
    <line class="cruz" y1="${ARR}" y2="${H - ABA}" x1="-9" x2="-9" stroke="var(--gris)"/>${dibujo}
    <text x="${n === 1 ? x(claves[0][0]) : IZQ}" y="${H - 6}" ${n === 1 ? 'text-anchor="middle"' : ''}>${fechaCorta(claves[0][1])}</text>${n > 1 ? `<text x="${W - DER}" y="${H - 6}" text-anchor="end">${fechaCorta(fin)}</text>` : ''}${zonas}</svg>
    <p class="gris lectura" aria-live="polite">${n > 1 ? 'Toca la gráfica para ver cada fecha.' : 'Registra otra sesión para ver la evolución.'}</p></div>`;
}

export function activarGraficas(raiz) {
  const mostrar = e => {
    const z = e.target.closest?.('[data-punto]'); if (!z) return;
    const c = z.closest('.contenedor-grafica'), cruz = c.querySelector('.cruz');
    c.querySelector('.lectura').textContent = z.dataset.punto;
    cruz.setAttribute('x1', z.dataset.x); cruz.setAttribute('x2', z.dataset.x);
  };
  raiz.addEventListener('pointermove', mostrar);
  raiz.addEventListener('click', mostrar);
}
