/* ============================================================
   UTILIDADES COMPARTIDAS
   ============================================================ */

/* Convierte el nombre de un producto en el nombre de su
   archivo SVG. Minúsculas, sin acentos, espacios como guion
   bajo, sin caracteres raros.
     "Plátanos"         -> platanos
     "Patatas fritas"   -> patatas_fritas
     "Judías verdes"    -> judias_verdes
     "Papel de aluminio"-> papel_de_aluminio            */
export function slug(nombre) {
  return nombre
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')   // quita acentos
    .replace(/ñ/g, 'n')
    .replace(/[^a-z0-9\s-]/g, '')      // fuera símbolos
    .trim()
    .replace(/[\s-]+/g, '_');          // espacios -> _
}

/* Ruta del icono de un producto */
export function rutaIcono(p) {
  return `iconos/${p.c}/${slug(p.n)}.svg`;
}

/* Quita acentos para buscar sin que importen las tildes */
export function normalizar(txt) {
  return txt.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/* Escapa texto para meterlo en HTML o en un atributo. Imprescindible
   con lo que viene de fuera (fotos de tickets leídas por IA). */
export function esc(t) {
  return String(t ?? '').replace(/[&<>"'`]/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' }[c]));
}

/* Limpia CUALQUIER dato que llegue de fuera (ticket importado, copia de
   seguridad, recetas, enlace compartido): recorre todo y cambia los
   caracteres con los que se podría colar código por otros parecidos.
   Es la primera barrera; la segunda es esc() al pintar y la tercera la
   política de seguridad (CSP) de index.html. */
export function limpiarDeFuera(v, nivel = 0) {
  if (typeof v === 'string') {
    return v.replace(/[<>"`]/g, c => ({ '<': '‹', '>': '›', '"': '”', '`': '´' }[c]));
  }
  if (!v || typeof v !== 'object') return v;
  if (nivel > 40) return null;                 // demasiado anidado: no es nuestro
  if (Array.isArray(v)) return v.map(x => limpiarDeFuera(x, nivel + 1));
  const o = {};
  for (const [k, x] of Object.entries(v)) {
    if (k === '__proto__') continue;
    o[limpiarDeFuera(k)] = limpiarDeFuera(x, nivel + 1);
  }
  return o;
}

/* ---------- fechas del usuario ----------
   toISOString() da la hora de Londres: en España, entre las 0:00 y las
   2:00 dice que todavía es ayer. El día y el mes se miran siempre en la
   hora del dispositivo. */
export function diaLocal(cuando = new Date()) {
  if (typeof cuando === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(cuando)) return cuando;
  const d = new Date(cuando);
  if (isNaN(d.getTime())) return String(cuando).slice(0, 10);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export const mesLocal = cuando => diaLocal(cuando).slice(0, 7);

/* Formato de moneda español */
export function euros(n) {
  return new Intl.NumberFormat('es-ES', {
    style: 'currency', currency: 'EUR'
  }).format(n);
}

/* Atajo de selección */
export const $  = (sel, ctx = document) => ctx.querySelector(sel);
export const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];

/* Crea un elemento con clase y contenido opcionales */
export function el(tag, clase, html) {
  const n = document.createElement(tag);
  if (clase) n.className = clase;
  if (html !== undefined) n.innerHTML = html;
  return n;
}

/* ------------------------------------------------------------
   IDENTIFICADORES ÚNICOS

   Date.now() a secas NO vale: dos cosas creadas en el mismo
   milisegundo salen con el mismo id, y a partir de ahí una pisa
   a la otra sin dar ningún error. Pasa de verdad en cuanto algo
   se crea en bucle.

   El contador garantiza que no se repitan aunque se creen mil
   seguidas, y la marca de tiempo mantiene el orden cronológico.
   ------------------------------------------------------------ */
let contador = 0;

export function nuevoId(prefijo = '') {
  contador = (contador + 1) % 1296;      // 36^2, dos caracteres
  return prefijo
    + Date.now().toString(36)
    + contador.toString(36).padStart(2, '0');
}

/* Vibración corta al tocar, si el móvil lo soporta */
export function tap(ms = 8) {
  if (navigator.vibrate) navigator.vibrate(ms);
}
