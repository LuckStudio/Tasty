/* ============================================================
   LECTOR DEL MÓVIL — leer tickets sin clave ni internet
   ------------------------------------------------------------
   Usa Tesseract (app/ocr/, licencia libre) DENTRO del navegador:
   gratis, sin límite de usos y la foto no sale del móvil. Se baja
   una sola vez (unos 6 MB) y luego funciona sin conexión.

   Es peor que Gemini con fotos arrugadas o borrosas. Por eso:
     1. la foto se prepara: recortar el papel, quitar la sombra,
        enderezar y subir el contraste
     2. si la suma no da el total impreso, se lee otra vez
        preparada de otra forma y se queda la mejor
   ============================================================ */

import { interpretarTicket, unirLecturas, conciliar, cuadraLectura } from './ticket-texto.js?v=40';

let trabajador = null;       // promesa del worker, para no crearlo dos veces
let alAvanzar = null;

function base() { return new URL('../ocr/', import.meta.url).href.split('?')[0]; }

/* Si el lector se queda colgado (descarga cortada, móvil sin memoria) se
   avisa en vez de esperar para siempre. */
function conLimite(promesa, segundos) {
  let reloj;
  return Promise.race([promesa, new Promise((_, mal) => {
    reloj = setTimeout(() => { trabajador = null; mal(new Error('El lector no responde.')); }, segundos * 1000);
  })]).finally(() => clearTimeout(reloj));
}

async function motor() {
  trabajador ??= (async () => {
    const mod = await import(base() + 'tesseract.esm.min.js');
    const { createWorker } = mod.default || mod;
    const w = await createWorker('spa', 1, {
      workerPath: base() + 'worker.min.js', corePath: base().replace(/\/$/, ''),
      langPath: base().replace(/\/$/, ''), workerBlobURL: false,
      logger: m => alAvanzar?.(m)
    });
    await w.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' });
    return w;
  })();
  try { return await conLimite(trabajador, 180); } catch (e) { trabajador = null; throw e; }
}

/* ---------- preparar la foto ---------- */

const CELDA = 16;

function lienzo(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
}

/* Brillo del papel en cada celda: el valor alto de la zona (la tinta es
   minoría, así que el percentil 85 es papel). */
function brilloDelPapel(gris, w, h) {
  const cw = Math.ceil(w / CELDA), ch = Math.ceil(h / CELDA), b = new Float32Array(cw * ch);
  const v = [];
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    v.length = 0;
    for (let j = y * CELDA; j < Math.min(h, (y + 1) * CELDA); j += 2)
      for (let i = x * CELDA; i < Math.min(w, (x + 1) * CELDA); i += 2) v.push(gris[j * w + i]);
    v.sort((p, q) => p - q);
    b[y * cw + x] = v[Math.floor(v.length * 0.85)] || 0;
  }
  /* se suaviza para que una letra gruesa no cambie el fondo */
  const s = new Float32Array(cw * ch);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    let a = 0, n = 0;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const X = x + i, Y = y + j;
      if (X >= 0 && Y >= 0 && X < cw && Y < ch) { a += b[Y * cw + X]; n++; }
    }
    s[y * cw + x] = a / n;
  }
  return { b, s, cw, ch };
}

/* El papel es la mancha clara más grande. null si no destaca (foto que
   ya es todo ticket): entonces no se recorta nada. */
function buscarPapel({ b, cw, ch }) {
  const orden = [...b].sort((p, q) => p - q);
  const claro = orden[Math.floor(orden.length * 0.95)], oscuro = orden[Math.floor(orden.length * 0.05)];
  if (claro - oscuro < 50) return null;
  const corte = oscuro + (claro - oscuro) * 0.4;
  const visto = new Uint8Array(b.length);
  let mejor = null;
  for (let k = 0; k < b.length; k++) {
    if (visto[k] || b[k] < corte) continue;
    const pila = [k]; visto[k] = 1;
    const r = { n: 0, x0: cw, x1: 0, y0: ch, y1: 0, filas: new Map() };
    while (pila.length) {
      const c = pila.pop(), x = c % cw, y = (c - x) / cw;
      const f = r.filas.get(y);
      if (f) { f[0] = Math.min(f[0], x); f[1] = Math.max(f[1], x); } else r.filas.set(y, [x, x]);
      r.n++; r.x0 = Math.min(r.x0, x); r.x1 = Math.max(r.x1, x); r.y0 = Math.min(r.y0, y); r.y1 = Math.max(r.y1, y);
      for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const X = x + i, Y = y + j, q = Y * cw + X;
        if (X >= 0 && Y >= 0 && X < cw && Y < ch && !visto[q] && b[q] >= corte) { visto[q] = 1; pila.push(q); }
      }
    }
    if (!mejor || r.n > mejor.n) mejor = r;
  }
  if (!mejor || mejor.n < b.length * 0.08) return null;
  /* filas: de dónde a dónde llega el papel en cada fila, para borrar las
     esquinas de mesa que quedan dentro del recorte si está torcido */
  return { filas: mejor.filas, x: mejor.x0 * CELDA, y: mejor.y0 * CELDA,
    w: (mejor.x1 - mejor.x0 + 1) * CELDA, h: (mejor.y1 - mejor.y0 + 1) * CELDA };
}

/* Ángulo del texto: el giro en el que las filas quedan más marcadas */
function inclinacion(gris, w, h) {
  const paso = Math.max(1, Math.round(w / 500)), pts = [];
  for (let y = 0; y < h; y += paso) for (let x = 0; x < w; x += paso)
    if (gris[y * w + x] < 140) pts.push(x / paso, y / paso);
  if (pts.length < 400) return 0;
  const alto = Math.ceil(h / paso), margen = Math.ceil(w / paso);
  const nota = g => {
    const t = Math.tan(g * Math.PI / 180), f = new Float32Array(alto + margen * 2);
    for (let i = 0; i < pts.length; i += 2) f[Math.round(pts[i + 1] - pts[i] * t) + margen]++;
    let s = 0;
    for (let i = 1; i < f.length; i++) s += (f[i] - f[i - 1]) ** 2;
    return s;
  };
  let mejor = 0, max = nota(0) * 1.02;
  for (let g = -12; g <= 12; g += 0.5) { const s = nota(g); if (s > max) { max = s; mejor = g; } }
  for (let g = mejor - 0.4; g <= mejor + 0.4; g += 0.1) { const s = nota(g); if (s > max) { max = s; mejor = g; } }
  return mejor;
}

function aGris(c) {
  const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data;
  const g = new Uint8ClampedArray(c.width * c.height);
  for (let i = 0, k = 0; k < g.length; i += 4, k++) g[k] = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
  return g;
}

/* recortar: quitar la mesa · duro: más contraste · crudo: sin retocar */
export function prepararParaLeer(origen, { recortar = true, duro = false, crudo = false, ancho = 1500 } = {}) {
  let fuente = origen, papel = null, e = 1;
  if (recortar) {
    e = Math.min(1, 1200 / Math.max(origen.width, origen.height));
    const mini = lienzo(origen.width * e, origen.height * e);
    mini.getContext('2d').drawImage(origen, 0, 0, mini.width, mini.height);
    papel = buscarPapel(brilloDelPapel(aGris(mini), mini.width, mini.height));
    if (papel) {
      fuente = lienzo(papel.w / e, papel.h / e);
      fuente.getContext('2d').drawImage(origen, -papel.x / e, -papel.y / e);
    }
  }
  /* Letra ni diminuta ni enorme; con tope de píxeles para no ahogar el móvil */
  const esc = Math.min(ancho / fuente.width, 3, Math.sqrt(9e6 / (fuente.width * fuente.height)));
  const c = lienzo(fuente.width * esc, fuente.height * esc);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(fuente, 0, 0, c.width, c.height);

  /* Lectura «cruda»: la foto tal cual, por si la preparación la estropea */
  if (crudo) return c;

  const { width: w, height: h } = c, gris = aGris(c), { s, cw, ch } = brilloDelPapel(gris, w, h);
  const img = ctx.createImageData(w, h), limpio = new Uint8ClampedArray(w * h);
  const [negro, blanco] = duro ? [0.5, 0.78] : [0.3, 0.92];
  for (let y = 0; y < h; y++) {
    const tramo = papel ? papel.filas.get(Math.floor((papel.y + y * e / esc) / CELDA)) : null;
    const desde = papel ? (tramo ? ((tramo[0] + 1) * CELDA - papel.x) * esc / e : w) : 0;
    const hasta = papel ? (tramo ? (tramo[1] * CELDA - papel.x) * esc / e : 0) : w;
    const fy = Math.max(0, Math.min(ch - 1, y / CELDA - 0.5)), y0 = fy | 0, y1 = Math.min(ch - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = Math.max(0, Math.min(cw - 1, x / CELDA - 0.5)), x0 = fx | 0, x1 = Math.min(cw - 1, x0 + 1), tx = fx - x0;
      const fondo = (s[y0 * cw + x0] * (1 - tx) + s[y0 * cw + x1] * tx) * (1 - ty)
        + (s[y1 * cw + x0] * (1 - tx) + s[y1 * cw + x1] * tx) * ty;
      const k = y * w + x, v = (gris[k] / Math.max(20, fondo) - negro) / (blanco - negro) * 255;
      limpio[k] = x >= desde && x < hasta ? v : 255;      // fuera del papel: blanco
      img.data[k * 4] = img.data[k * 4 + 1] = img.data[k * 4 + 2] = limpio[k];
      img.data[k * 4 + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const g = inclinacion(limpio, w, h);
  if (Math.abs(g) < 0.2) return c;
  const recto = lienzo(w, h), r = recto.getContext('2d');
  r.fillStyle = '#fff'; r.fillRect(0, 0, w, h);
  r.translate(w / 2, h / 2); r.rotate(-g * Math.PI / 180); r.drawImage(c, -w / 2, -h / 2);
  return recto;
}

/* ---------- leer ---------- */

const PASADAS = [{}, { duro: true }, { recortar: false, crudo: true, ancho: 1900 }];

async function leerFoto(w, foto, tiendas, exigirCuadre) {
  const lecturas = [];
  let mejor = null;
  for (const p of PASADAS) {
    const { data } = await conLimite(w.recognize(prepararParaLeer(foto, p)), 90);
    const l = interpretarTicket(data.text, { tiendas });
    lecturas.push(l);
    mejor = conciliar(lecturas);
    if (cuadraLectura(mejor)) break;
    /* Una parte de un ticket largo no puede cuadrar sola: con dos basta */
    if (!exigirCuadre && p.duro) break;
  }
  return mejor;
}

/* archivos: fotos del mismo ticket en orden. alProgreso(texto) opcional.
   Devuelve la lectura con la misma forma que se pide a Gemini. */
export async function leerEnElMovil(archivos, { tiendas = [], alProgreso } = {}) {
  alAvanzar = m => {
    if (/loading language|loading tesseract core/.test(m.status) && m.progress < 1)
      alProgreso?.('Preparando el lector (solo la primera vez)…');
  };
  const w = await motor();
  const partes = [];
  let i = 0;
  for (const a of archivos) {
    i++;
    alProgreso?.(archivos.length > 1 ? `Leyendo la foto ${i} de ${archivos.length}…` : 'Leyendo el ticket…');
    const foto = await createImageBitmap(a);
    partes.push(await leerFoto(w, foto, tiendas, archivos.length === 1));
    foto.close?.();
  }
  return unirLecturas(partes);
}
