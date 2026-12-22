/* ============================================================
   DE TEXTO DE TICKET A ARTÍCULOS
   ------------------------------------------------------------
   El lector del móvil (js/lector-movil.js) solo devuelve texto,
   línea a línea. Aquí se entiende ese texto: qué líneas son
   artículos, cuáles son pesos, descuentos, total o fecha.

   Funciones puras, sin navegador: se prueban en tests/.
   Devuelve la MISMA forma que se le pide a Gemini, para que el
   resto del recorrido (normalizarLectura) sea idéntico.

   Regla de oro: lo que no se lee con claridad no se inventa. Las
   líneas con nombre pero sin precio legible salen en sinPrecio
   para avisar al usuario.
   ============================================================ */

import { normalizar } from './util.js?v=41';

const r2 = n => Math.round(n * 100) / 100;
const num = s => parseFloat(String(s).replace(/\s/g, '').replace(',', '.'));

/* Importe al final de línea: «3,45», «1,99 A», «-0,50», «0,50-», «1.90 €».
   Tras el importe solo se admite una marca corta de IVA. */
const IMPORTE_FINAL = /(?:^|[\s(])(-?\s?\d{1,4}\s?[.,]\s?\d{2})(?:\d(?=\s[A-Z]\s*$))?\s?(-)?\s*(?:€|EUR)?\s*(?:[A-Z]|\s\d|\*{1,2})?\s*$/;
const PESO = /(\d{1,2}[.,]\d{2,3})\s*k[g9]\b\s*[xX*@]?\s*(?:(\d{1,3}[.,]\d{2})\s*(?:€|E|EUR|e|∈)?\s*[\/|]?\s*k?[g9]?)?/i;

const FIN = /^\W*(?:\d+\s*art\w*\.?\s*)?(?:sub\s?)?t[o0]ta[l1i]\b|total a pagar|importe total|total compra/;
const DESCUENTO = /\b(desc|dto|\w*cuento|dcto|ahorro|cupon|promo\w*|oferta|rebaja)\b/;
const RUIDO = /\b(iva|base imponible|cuota|tarjeta|tarj|efectivo|cambio|entregado|devoluc\w*|telefono|tel|tlf|nif|cif|c\.i\.f|factura|fecha|hora|caja|cajero|operacion|autoriz\w*|gracias|importe|descripcion|producto|precio|eur|puntos|www|http|p\.v\.p|supermercados|avda|avenida|calle)\b|^c\/|^\W*op\b/;

/* Quita lo que el lector añade en los bordes: puntos, barras, guiones */
const limpiar = s => s.replace(/[|_~«»“”—=<>{}\[\]\\]/g, ' ')
  .replace(/^[\s.,:;'`´°\-]+/, '').replace(/\s+/g, ' ').trim();

const letras = s => (s.match(/\p{L}/gu) || []).length;

export function leerFecha(texto) {
  const re = /(?:^|[^\d])(\d{1,2})\s?[\/.\-]\s?(\d{1,2})\s?[\/.,\-]\s?(20\d{2}|\d{2})(?!\d)/g;
  for (const m of String(texto).matchAll(re)) {
    const d = +m[1], mes = +m[2], a = m[3].length === 2 ? 2000 + +m[3] : +m[3];
    if (d < 1 || d > 31 || mes < 1 || mes > 12 || a < 2015) continue;
    const f = new Date(Date.UTC(a, mes - 1, d));
    if (f.getUTCDate() !== d || f.getTime() > Date.now() + 86400000) continue;
    return f.toISOString().slice(0, 10);
  }
  return null;
}

/* La cadena se busca por palabra entera entre las tiendas conocidas,
   solo en la cabecera: «dia» también es una palabra normal. */
function leerTienda(lineas, tiendas) {
  const cabecera = lineas.slice(0, 8).map(l => normalizar(l));
  const nombres = [...tiendas].sort((a, b) => b.length - a.length);
  for (const l of cabecera) {
    if (/\b(buen|gracias)\b/.test(l)) continue;
    const pal = l.split(/[^a-z0-9ñ]+/);
    const t = nombres.find(n => {
      const q = normalizar(n);
      return q.includes(' ') ? l.includes(q) : pal.includes(q);
    });
    if (t) return t;
  }
  return null;
}

export function interpretarTicket(texto, { tiendas = [] } = {}) {
  const filas = String(texto || '').split(/\r?\n/).map(limpiar).filter(Boolean);
  const salida = { tienda: leerTienda(filas, tiendas), fecha: leerFecha(texto), total: null, lineas: [], sinPrecio: [] };

  let sinImporte = null;       // nombre a la espera de su línea de peso o cantidad
  let cantSiguiente = null;    // «2 x ( 0,79 )» suelto, antes del nombre
  const soltar = () => { if (sinImporte && salida.lineas.length) salida.sinPrecio.push(sinImporte); sinImporte = null; };

  for (const fila of filas) {
    const n = normalizar(fila);

    /* --- total: a partir de aquí ya no hay artículos --- */
    if (FIN.test(n)) {
      const m = fila.match(IMPORTE_FINAL);
      if (salida.lineas.length) {
        if (m && num(m[1]) > 0) salida.total = r2(num(m[1]));
        if (/sub\s?t[o0]tal/.test(n)) continue;
        break;
      }
      continue;
    }

    const m = fila.match(IMPORTE_FINAL);
    const importe = m ? r2(num(m[1]) * (m[2] ? -1 : 1)) : null;
    const antes = m ? fila.slice(0, m.index).trim() : fila;

    /* --- línea de peso: «0,545 kg  3,49 €/kg  1,90» --- */
    const w = fila.match(PESO);
    if (w && letras(fila.slice(0, w.index)) < 3) {
      const kg = num(w[1]), pk = w[2] ? num(w[2]) : null;
      /* «0,545 kg 3,49 €/kg» sin importe: se calcula con lo impreso */
      const total = importe != null && importe !== pk ? importe : pk ? r2(kg * pk) : importe;
      const ult = salida.lineas[salida.lineas.length - 1];
      if (sinImporte && total != null) {
        salida.lineas.push({ texto: sinImporte, cant: 1, importe: total, peso_kg: kg, precio_kg: pk });
        sinImporte = null;
      } else if (ult && !ult.peso_kg && pk && Math.abs(kg * pk - ult.importe) < 0.03) {
        ult.peso_kg = kg; ult.precio_kg = pk;
      }
      continue;
    }

    /* --- cantidad suelta: «2 x ( 0,79 )  1,58» --- */
    const q = fila.match(/^(\d{1,2})\s*(?:ud\w*\.?)?\s*[xX*]\s*\(?\s*(\d{1,3}[.,]\d{2})\s*\)?\s*(.*)$/);
    if (q && letras(q[3]) < 3) {
      const cant = +q[1], total = r2(cant * num(q[2]));
      if (sinImporte) { salida.lineas.push({ texto: sinImporte, cant, importe: total }); sinImporte = null; }
      else cantSiguiente = { cant, total };
      continue;
    }

    /* --- descuentos: se restan del artículo anterior --- */
    const ult = salida.lineas[salida.lineas.length - 1];
    if (importe != null && (importe < 0 || DESCUENTO.test(n))) {
      const resta = Math.abs(importe);
      if (ult && resta < ult.importe) ult.importe = r2(ult.importe - resta);
      continue;
    }

    if (RUIDO.test(n)) { soltar(); continue; }

    if (importe == null) {
      soltar();
      /* Un nombre sin precio: puede venir el peso debajo, o ser ilegible */
      const nombre = limpiar(fila.replace(/^\d{1,2}\s+(?=\p{L})/u, ''));
      if (letras(nombre) >= 4) sinImporte = nombre;
      continue;
    }

    const linea = articulo(antes, importe);
    if (!linea) continue;
    soltar();
    if (cantSiguiente && Math.abs(cantSiguiente.total - importe) < 0.02) linea.cant = cantSiguiente.cant;
    cantSiguiente = null;
    salida.lineas.push(linea);
  }
  return salida;
}

/* «2 LECHE SEMI 0,88» + 1,76 -> { LECHE SEMI, cant 2 }. Una cantidad solo
   se acepta si cantidad × precio unitario da el importe: así «4 QUESOS»
   sigue siendo un nombre y un número mal leído no se cuela. */
function articulo(antes, importe) {
  let nombre = antes, cant = 1;

  const medio = nombre.match(/^(.*?)\s+(\d{1,2})\s*(?:ud\w*\.?|u\.?)?\s*[xX*]?\s*(\d{1,3}[.,]\d{2})\s*(?:€)?$/)
    || null;
  const inverso = nombre.match(/^(.*?)\s+(\d{1,3}[.,]\d{2})\s*[xX*]\s*(\d{1,2})$/);
  const inicial = nombre.match(/^(\d{1,2})\s+(.*?)\s+(\d{1,3}[.,]\d{2})\s*(?:€)?$/);
  /* «1,39 x 2 2,78» leído como «1,39 x 22,78»: la cantidad pegada al importe */
  const pegado = nombre.match(/^(.*?)\s+(\d{1,3}[.,]\d{2})\s*[xX*]$/);
  if (pegado) {
    const t = importe.toFixed(2), c = +t[0], resto = +t.slice(1);
    if (c > 1 && Math.abs(c * num(pegado[2]) - resto) < 0.02) return articulo(`${pegado[1]} ${pegado[2]} x ${c}`, resto);
  }
  const cuadra = (c, u) => c > 0 && Math.abs(c * num(u) - importe) < 0.02;

  if (inverso && cuadra(+inverso[3], inverso[2])) { nombre = inverso[1]; cant = +inverso[3]; }
  else if (inicial && cuadra(+inicial[1], inicial[3])) { nombre = inicial[2]; cant = +inicial[1]; }
  else if (medio && cuadra(+medio[2], medio[3])) { nombre = medio[1]; cant = +medio[2]; }
  else nombre = nombre.replace(/\s+\d{1,3}[.,]\d{2}\s*€?$/, '');   // unitario que no cuadra: fuera del nombre

  nombre = limpiar(nombre.replace(/^1\s+(?=\p{L})/u, '').replace(/^\p{L}\s+(?=\p{L}{3})/u, ''));
  return letras(nombre) >= 3 ? { texto: nombre, cant, importe } : null;
}

/* ---------- varias fotos y varias lecturas ---------- */

const suma = l => r2(l.lineas.reduce((a, x) => a + x.importe, 0));
export const cuadraLectura = l => l.total != null && l.lineas.length > 0 && Math.abs(suma(l) - l.total) < 0.02;

/* De dos lecturas de la misma foto, ¿cuál es mejor? Manda que la suma dé el
   total impreso; después, haber entendido más artículos. */
export function puntuar(l) {
  return (cuadraLectura(l) ? 1000 : 0) + l.lineas.length * 2 - l.sinPrecio.length
    + (l.total != null ? 3 : 0) + (l.fecha ? 1 : 0) + (l.tienda ? 1 : 0);
}

/* Varias lecturas de la MISMA foto que por separado no cuadran: suelen
   fallar en precios distintos. Se prueba a combinar los precios leídos y
   solo se acepta si la suma da exactamente el total impreso. */
export function conciliar(lecturas) {
  const base = [...lecturas].sort((a, b) => puntuar(b) - puntuar(a))[0];
  if (!base || cuadraLectura(base) || !base.lineas.length) return base;
  const clave = x => normalizar(x.texto).replace(/[^a-z]/g, '').slice(0, 5);

  const opciones = base.lineas.map((l, i) => {
    const o = [l];
    for (const otra of lecturas) {
      if (otra === base) continue;
      const x = otra.lineas.find(y => clave(y) === clave(l))
        || (otra.lineas.length === base.lineas.length ? otra.lineas[i] : null);
      if (x && !o.some(y => y.importe === x.importe)) o.push(x);
    }
    return o;
  });
  if (opciones.reduce((a, o) => a * o.length, 1) > 20000) return base;

  for (const total of new Set([base.total, ...lecturas.map(l => l.total)].filter(t => t != null))) {
    const meta = Math.round(total * 100), elegidas = [];
    const probar = (i, queda) => {
      if (i === opciones.length) return queda === 0;
      return opciones[i].some(x => { elegidas[i] = x; return probar(i + 1, queda - Math.round(x.importe * 100)); });
    };
    if (probar(0, meta)) {
      return { ...base, total, lineas: base.lineas.map((l, i) => ({ ...elegidas[i], texto: l.texto })) };
    }
  }
  return base;
}

/* Un ticket largo en varias fotos: se unen en orden, sin repetir las líneas
   que salen al final de una foto y al principio de la siguiente. */
export function unirLecturas(partes) {
  const clave = x => `${normalizar(x.texto).replace(/[^a-z0-9]/g, '').slice(0, 6)}|${x.importe}`;
  const r = { tienda: null, fecha: null, total: null, lineas: [], sinPrecio: [] };
  for (const p of partes) {
    let solape = 0;
    for (let k = Math.min(r.lineas.length, p.lineas.length); k > 0; k--) {
      if (r.lineas.slice(-k).every((x, i) => clave(x) === clave(p.lineas[i]))) { solape = k; break; }
    }
    r.lineas.push(...p.lineas.slice(solape));
    r.sinPrecio.push(...p.sinPrecio);
    r.tienda ??= p.tienda; r.fecha ??= p.fecha; r.total = p.total ?? r.total;
  }
  return r;
}
