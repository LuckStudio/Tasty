/* ============================================================
   COMPLETAR CANTIDADES
   ------------------------------------------------------------
   Hay ingredientes que en la receta vienen sin cantidad. Sin ella no se
   puede calcular la compra ni descontar de la despensa. Aquí se
   rellenan todos seguidos; la app no se inventa ninguno.
   ============================================================ */

import { recetas, recetaPorId, porCompletar, completarIngrediente, nombreIngrediente } from '../recetas.js?v=42';
import { POR_ID } from '../estado.js?v=42';
import { convertir } from '../unidades.js?v=42';
import { esc, tap } from '../util.js?v=42';

let fondo = null, soloReceta = null, alCerrar = null;

function montar() {
  if (fondo) return;
  fondo = document.createElement('div');
  fondo.className = 'hoja-fondo';
  fondo.id = 'completar-fondo';
  fondo.hidden = true;
  fondo.style.zIndex = 55;
  document.body.appendChild(fondo);
  fondo.addEventListener('click', e => {
    const t = e.target;
    if (t.closest('#cp-cerrar')) { cerrar(); return; }     // tocar fuera no cierra: se perdería lo escrito
    if (t.closest('#cp-guardar')) { tap(); guardar(false); return; }
    if (t.closest('#cp-gusto')) { tap(); guardar(true); }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !fondo.hidden) cerrar(); });
}

/* Sin receta: las de todas */
export function abrirCompletar(idReceta = null, terminado = null) {
  montar();
  soloReceta = idReceta; alCerrar = terminado;
  pintar();
  fondo.hidden = false;
}

function cerrar() {
  fondo.hidden = true;
  fondo.innerHTML = '';
  alCerrar?.();
}

function guardar(restoAlGusto) {
  let n = 0;
  /* De atrás adelante no hace falta: los ingredientes no cambian de sitio */
  for (const fila of fondo.querySelectorAll('[data-cp]')) {
    const [id, i] = fila.dataset.cp.split('|');
    const cant = fila.querySelector('input').value.trim();
    const unidad = fila.querySelector('select').value;
    if (cant) { if (completarIngrediente(id, +i, { cant, unidad })) n++; }
    else if (restoAlGusto) completarIngrediente(id, +i, { alGusto: true });
  }
  document.dispatchEvent(new CustomEvent('aviso', { detail: n
    ? `${n} ${n === 1 ? 'cantidad guardada' : 'cantidades guardadas'}` : restoAlGusto ? 'Se quedan al gusto' : 'No has escrito ninguna cantidad' }));
  if (n || restoAlGusto) cerrar();
}

/* Las verduras se piensan por piezas si se sabe lo que pesa una */
function unidadHabitual(ing) {
  const p = POR_ID[ing.id];
  if (!p) return 'g';
  if (p.u === 'ud' || convertir(1, 'ud', 'g', p) != null) return 'ud';
  return p.u === 'l' ? 'ml' : 'g';
}

function pintar() {
  const lista = (soloReceta ? [recetaPorId(soloReceta)].filter(Boolean) : recetas())
    .map(r => ({ r, faltan: porCompletar(r) })).filter(x => x.faltan.length);

  fondo.innerHTML = `
    <div class="hoja ac-hoja cp-hoja" role="dialog" aria-modal="true" aria-label="Completar cantidades">
      <div class="ac-cab"><h2>Completar cantidades</h2><button class="rv-atras" id="cp-cerrar" aria-label="Cerrar">×</button></div>
      <p class="ga-nota">Escribe lo que lleva <b>una persona</b>. Vale media unidad (0,5). Lo que dejes vacío se queda como está.</p>
      ${lista.map(({ r, faltan }) => `
        <section class="cp-receta"><h3>${esc(r.nombre)}</h3>
          ${faltan.map(({ ing, i }) => {
            const u = unidadHabitual(ing), n = esc(nombreIngrediente(ing));
            return `<div class="cp-fila" data-cp="${esc(r.id)}|${i}"><span>${n}</span>
              <input type="text" inputmode="decimal" placeholder="—" autocomplete="off" aria-label="Cantidad de ${n}">
              <select aria-label="Unidad de ${n}">${[['ud', 'ud'], ['g', 'g'], ['ml', 'ml']].map(([v, t]) =>
                `<option value="${v}" ${v === u ? 'selected' : ''}>${t}</option>`).join('')}</select></div>`;
          }).join('')}</section>`).join('') || '<p class="ga-nota" style="padding:1rem 0">No falta ninguna cantidad.</p>'}
      ${lista.length ? `<div class="cp-pie"><button class="btn-principal" id="cp-guardar">Guardar</button>
        <button class="rv-link" id="cp-gusto">Guardar y dejar el resto al gusto</button></div>` : ''}
    </div>`;
}
