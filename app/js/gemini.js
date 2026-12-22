/* ============================================================
   GEMINI — acceso a la API con el modelo siempre al día (M9)
   ------------------------------------------------------------
   Esta app no tiene servidor, así que la llamada sale directa
   del dispositivo a Google. Por eso:

   · LA CLAVE LA PONE EL USUARIO en Ajustes y vive solo en este
     dispositivo (localStorage). Nunca va en el código, ni en el
     repositorio, ni en las copias de datos que se exportan.
   · Es una clave para uso privado del hogar. Si algún día la app
     se hace pública o con cuentas, la llamada tendrá que pasar a
     un servidor (ver docs/PLAN-DE-DESARROLLO.md).

   EL MODELO SE ELIGE SOLO, SIN DAR POR HECHOS LOS NOMBRES
     1. Se pide a Google el listado de modelos (se renueva cada 24 h).
     2. Se descartan solo los que NO sirven para leer una foto (voz,
        generar imágenes, embeddings...). Cualquier otro nombre nuevo
        se acepta: Google dejó de usar solo «flash» y «pro».
     3. La versión más reciente primero; a igual versión, estable
        antes que preview y ligeros antes que grandes.
     4. No se confía en la lista: se PRUEBA. Si un modelo es de pago,
        no existe o está saturado, se apunta y se pasa al siguiente,
        y no se vuelve a perder tiempo con él durante un rato.
   Se puede forzar un modelo a mano desde Ajustes, sin necesidad.
   ============================================================ */

const API = 'https://generativelanguage.googleapis.com/v1beta';

const K_CLAVE  = 'tasty_gemini_clave';
const K_MANUAL = 'tasty_gemini_modelo_manual';
const K_CACHE  = 'tasty_gemini_modelos';
const K_ULTIMO = 'tasty_gemini_ultimo_usado';
const K_PAUSA  = 'tasty_gemini_en_pausa';      // { modelo: hasta cuándo no probarlo }

export const CACHE_MS = 24 * 60 * 60 * 1000;

const HORA = 60 * 60 * 1000;
const ESPERA_MS = 60 * 1000;          // un modelo que no contesta en 1 min, se deja
const MAX_INTENTOS = 12;

/* ---------- almacenamiento seguro (puede fallar en privado) ---------- */

function leer(k) { try { return localStorage.getItem(k); } catch { return null; } }
function escribir(k, v) { try { localStorage.setItem(k, v); } catch { /* sin espacio o bloqueado */ } }
function quitar(k) { try { localStorage.removeItem(k); } catch { /* nada */ } }

/* ---------- clave ---------- */

export function hayClave() { return !!leer(K_CLAVE); }

/* Para enseñar al usuario sin revelarla entera */
export function claveEnmascarada() {
  const c = leer(K_CLAVE);
  return c ? '••••••••' + c.slice(-4) : '';
}

/* Lo pegado puede traer comillas, espacios o un «CLAVE=» delante. Google ha
   cambiado el formato de las claves más de una vez (AIza..., AQ....): se
   comprueba que parezca una clave, no que empiece por algo concreto. */
export function limpiarClave(texto) {
  const t = String(texto || '').trim().replace(/^[A-Za-z_ ]+\s*[=:]\s*/, '').replace(/^["'`]+|["'`,;]+$/g, '').trim();
  return /^[A-Za-z0-9_.\-]{20,}$/.test(t) ? t : null;
}

export function guardarClave(texto) {
  const limpia = limpiarClave(texto);
  if (!limpia) {
    return { ok: false, error: 'Eso no parece una clave de Gemini. Cópiala entera, sin espacios.' };
  }
  escribir(K_CLAVE, limpia);
  quitar(K_CACHE); quitar(K_PAUSA); quitar(K_ULTIMO);     // otra clave puede ver otros modelos
  return { ok: true };
}

export function borrarClave() {
  quitar(K_CLAVE);
  quitar(K_CACHE);
  quitar(K_ULTIMO);
  quitar(K_PAUSA);
  quitar(K_MANUAL);
}

/* ---------- ajuste manual y último modelo usado ---------- */

export function modeloManual() { return leer(K_MANUAL) || ''; }
export function fijarModeloManual(nombre) {
  nombre ? escribir(K_MANUAL, nombre) : quitar(K_MANUAL);
}
export function ultimoModeloUsado() { return leer(K_ULTIMO) || ''; }

/* ---------- elegir modelos (función pura, probada aparte) ---------- */

/* Lo que no lee fotos o no es de uso general, en cualquier parte del nombre */
const EXCLUIDOS = /(embedding|aqa|tts|image|imagen|veo|live|audio|native|robotics|computer|learnlm|exp|thinking|vision|nano|omni|transcribe|translate|research|customtools|dialog)/;

/* Solo es una preferencia para ordenar: un nombre que no esté aquí se
   prueba igual, antes que los «pro» (que suelen ser de pago). */
const TIER = { 'flash': 0, 'hydrogen': 0, 'flash-lite': 1, 'pro': 3 };
const TIER_NUEVO = 2;

/* models/gemini-2.5-flash-lite  ->  { version: 2.5, tier: 'flash-lite', estable: true } */
export function analizarModelo(m) {
  const nombre = String(m.name || '').replace(/^models\//, '');
  if (!Array.isArray(m.supportedGenerationMethods)
      || !m.supportedGenerationMethods.includes('generateContent')) return null;
  if (EXCLUIDOS.test(nombre)) return null;

  /* «gemini-flash-latest»: Google lo apunta al que toque. Va el último, de
     red de seguridad por si un día cambian los nombres con número. */
  if (/^gemini-.*latest$/.test(nombre)) {
    return { nombre, version: 0, tier: nombre.slice(7, -7), estable: true, sufijo: '' };
  }

  const r = /^gemini-(\d+(?:\.\d+)?)-([a-z]+(?:-lite)?)(?:-(.+))?$/.exec(nombre);
  if (!r) return null;

  const sufijo = r[3] || '';
  /* Un sufijo con fecha (-001, -09-2025) sigue siendo estable;
     "preview" no */
  const estable = !/preview/.test(sufijo);
  return { nombre, version: parseFloat(r[1]), tier: r[2], estable, sufijo };
}

export function ordenarModelos(lista) {
  const validos = (lista || []).map(analizarModelo).filter(Boolean);
  validos.sort((a, b) =>
    b.version - a.version
    || (b.estable - a.estable)
    || ((TIER[a.tier] ?? TIER_NUEVO) - (TIER[b.tier] ?? TIER_NUEVO))
    || a.sufijo.length - b.sufijo.length          // el nombre más corto = el principal
    || a.nombre.localeCompare(b.nombre));

  /* Sin repetidos (varias fechas del mismo modelo) */
  const vistos = new Set();
  const salida = [];
  for (const m of validos) {
    const k = `${m.version}-${m.tier}-${m.estable}`;
    if (vistos.has(k)) continue;
    vistos.add(k);
    salida.push(m.nombre);
  }
  return salida;
}

/* ---------- errores ---------- */

export class ErrorGemini extends Error {
  constructor(codigo, mensaje, estado) {
    super(mensaje);
    this.codigo = codigo;       // sin-clave | clave | cuota | red | respuesta | modelos | modelo
    this.estado = estado;
  }
}

function errorDeEstado(estado, cuerpo) {
  const detalle = cuerpo?.error?.message || '';
  if (estado === 401 || ((estado === 400 || estado === 403) && /API.?key/i.test(detalle))) {
    return new ErrorGemini('clave', 'Google ha rechazado la clave. Cópiala otra vez entera o crea una nueva.', estado);
  }
  if (estado === 429) {
    const e = new ErrorGemini('cuota', 'Se ha agotado el uso gratuito de Gemini por ahora. Prueba en un rato.', estado);
    /* «limit: 0» = ese modelo no entra en la capa gratuita: no es cuestión de esperar */
    e.sinCapaGratis = /limit:\s*0\b/.test(detalle);
    return e;
  }
  if (estado === 403 || estado === 404) {
    return new ErrorGemini('modelo', 'Tu clave no tiene acceso a ese modelo de Gemini.', estado);
  }
  if (estado >= 500) return new ErrorGemini('respuesta', 'Gemini está saturado ahora mismo.', estado);
  return new ErrorGemini('respuesta', `Gemini respondió con un error (${estado}). ${detalle}`.trim(), estado);
}

async function llamar(url, opciones) {
  const corte = new AbortController();
  const reloj = setTimeout(() => corte.abort(), ESPERA_MS);
  let res, cuerpo = null;
  try {
    res = await fetch(url, { ...opciones, signal: corte.signal });
    try { cuerpo = await res.json(); } catch (e) { if (corte.signal.aborted) throw e; /* sin cuerpo */ }
  } catch {
    if (corte.signal.aborted) throw new ErrorGemini('respuesta', 'Gemini tarda demasiado en contestar.', 504);
    throw new ErrorGemini('red', 'No hay conexión con Gemini. Comprueba internet.');
  } finally { clearTimeout(reloj); }
  if (!res.ok) throw errorDeEstado(res.status, cuerpo);
  return cuerpo;
}

/* ---------- listado de modelos con caché ---------- */

export async function modelosDisponibles({ refrescar = false } = {}) {
  const clave = leer(K_CLAVE);
  if (!clave) throw new ErrorGemini('sin-clave', 'Falta la clave de Gemini. Añádela en Ajustes.');

  if (!refrescar) {
    try {
      const c = JSON.parse(leer(K_CACHE) || 'null');
      if (c && Array.isArray(c.modelos) && c.modelos.length
          && Date.now() - c.t < CACHE_MS) return c.modelos;
    } catch { /* caché corrupta: se ignora */ }
  }

  const todos = [];
  let pagina = '';
  for (let i = 0; i < 5; i++) {           // tope de seguridad
    const cuerpo = await llamar(
      `${API}/models?pageSize=1000${pagina ? '&pageToken=' + encodeURIComponent(pagina) : ''}`,
      { headers: { 'x-goog-api-key': clave } });
    todos.push(...(cuerpo.models || []));
    pagina = cuerpo.nextPageToken;
    if (!pagina) break;
  }

  const modelos = ordenarModelos(todos);
  /* Quien fijó un modelo a mano no se queda atrapado si Google lo retira */
  const manual = modeloManual();
  if (manual && !todos.some(m => m.name === 'models/' + manual)) fijarModeloManual('');
  if (!modelos.length) {
    throw new ErrorGemini('modelos', 'Google no ha devuelto ningún modelo compatible.');
  }
  escribir(K_CACHE, JSON.stringify({ t: Date.now(), modelos }));
  return modelos;
}

/* Lo que hay en caché, sin llamar a la red (para pintar Ajustes) */
export function modelosEnCache() {
  try {
    const c = JSON.parse(leer(K_CACHE) || 'null');
    return c && Array.isArray(c.modelos) ? c.modelos : [];
  } catch { return []; }
}

/* ---------- modelos en pausa ---------- */

function pausas() {
  try {
    const p = JSON.parse(leer(K_PAUSA) || '{}') || {};
    return Object.fromEntries(Object.entries(p).filter(([, hasta]) => hasta > Date.now()));
  } catch { return {}; }
}

function pausar(modelo, e) {
  const ms = e.codigo === 'modelo' || e.sinCapaGratis ? 7 * 24 * HORA     // no es para esta clave
    : e.codigo === 'cuota' ? HORA
    : e.estado >= 500 ? 5 * 60 * 1000 : 0;
  if (ms) escribir(K_PAUSA, JSON.stringify({ ...pausas(), [modelo]: Date.now() + ms }));
}

/* ---------- generar contenido ---------- */

/* partes: [{ text } | { inlineData: { mimeType, data } }]
   esquema: responseSchema de Gemini para forzar JSON
   Devuelve { texto, modelo }. */
export async function generar({ partes, esquema }) {
  const clave = leer(K_CLAVE);
  if (!clave) throw new ErrorGemini('sin-clave', 'Falta la clave de Gemini. Añádela en Ajustes.');

  /* Orden de intentos: el manual (si lo hay), luego los automáticos */
  let auto = [], fallo = null;
  try { auto = await modelosDisponibles(); } catch (e) { fallo = e; }
  if (fallo?.codigo === 'clave' || fallo?.codigo === 'red') throw fallo;
  const manual = modeloManual();              // tras el listado: puede haberse retirado
  if (fallo && !manual) throw fallo;          // con uno manual se intenta igualmente

  const parados = pausas();
  const libres = auto.filter(m => m !== manual && !(m in parados));
  /* Si todos están en pausa se prueban igual: peor es no intentarlo */
  const candidatos = [...(manual ? [manual] : []),
    ...(libres.length || manual ? libres : auto)].slice(0, MAX_INTENTOS);

  let error = null;
  for (const modelo of candidatos) {
    try {
      const cuerpo = await llamar(`${API}/models/${modelo}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': clave },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: partes }],
          ...(esquema ? { generationConfig: { responseMimeType: 'application/json', responseSchema: esquema } } : {})
        })
      });

      /* Los modelos que «piensan» pueden devolver también su razonamiento */
      const texto = cuerpo?.candidates?.[0]?.content?.parts
        ?.filter(p => !p.thought).map(p => p.text || '').join('') || '';
      if (!texto) {
        const motivo = cuerpo?.promptFeedback?.blockReason || cuerpo?.candidates?.[0]?.finishReason;
        throw new ErrorGemini('respuesta', `Gemini no devolvió texto${motivo ? ' (' + motivo + ')' : ''}.`, 200);
      }
      escribir(K_ULTIMO, modelo);
      return { texto, modelo };
    } catch (e) {
      /* La clave mala o la falta de red no se arreglan cambiando de modelo */
      if (e.codigo === 'clave' || e.codigo === 'red') throw e;
      pausar(modelo, e);
      /* Se cuenta el motivo más útil: «sin cuota» antes que «ese no es tuyo» */
      if (!error || error.codigo === 'modelo') error = e;
    }
  }
  throw error || new ErrorGemini('modelos', 'No hay ningún modelo disponible.');
}

/* Comprobación al poner la clave: con una IMAGEN de verdad, para dar por
   bueno solo un modelo que sepa leer fotos. */
export async function probar(imagen) {
  const { modelo } = await generar({ partes: [
    { text: 'Responde solo con la palabra: ok' }, ...(imagen ? [{ inlineData: imagen }] : [])] });
  return { modelo };
}

/* Todo lo que pasa al pegar la clave. Una clave que Google rechaza no se
   queda guardada ni machaca la que ya funcionaba. */
export async function activarClave(texto, imagen) {
  const anterior = leer(K_CLAVE);
  const g = guardarClave(texto);
  if (!g.ok) return g;
  try {
    return { ok: true, ...(await probar(imagen)) };
  } catch (e) {
    if (e.codigo === 'clave') {
      borrarClave();
      if (anterior) escribir(K_CLAVE, anterior);
      return { ok: false, error: e.message };
    }
    /* Sin internet o sin cuota ahora mismo: la clave puede ser buena */
    return { ok: true, pendiente: e.message };
  }
}

/* gemini-3.8-flash -> «Gemini 3.8 Flash» */
export function nombreBonito(modelo) {
  return String(modelo || '').split('-').map(p => p.charAt(0).toUpperCase() + p.slice(1)).join(' ');
}
