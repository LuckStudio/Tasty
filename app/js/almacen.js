/* ============================================================
   ALMACÉN — persistencia en el navegador
   ------------------------------------------------------------
   Todo lo que el usuario cambia en su dispositivo vive aquí,
   como una capa encima del catálogo horneado en /datos/.

   ESQUEMA (versión 1)
     listas       todas las listas guardadas (casa, oficina…)
     listaActiva  cuál se está editando ahora
     lista        copia de trabajo de la lista activa
     libres       productos escritos a mano  [ "queso azul", ... ]
     preciosLocal precios editados en el móvil
     prefTienda   dónde comprar cada producto, en orden:
                  el primero es el preferido, los siguientes
                  son el plan B
     catalogoLocal ediciones y altas de productos hechas aquí
     tickets      compras finalizadas            (Fase 4)
     pendientes   productos sin catalogar
     periodicidad cada cuántos días se compra cada producto
     sustitutos   qué productos son equivalentes entre sí
     marcas       exigencias de marca por producto
     recetas      dieta: qué se cocina y con qué
     urgencia     fecha límite de un producto de la lista
     necesita     cuánto pide el menú de cada producto, por lista
     recordatorios avisos programados de hacer la compra
     ajustes      preferencias de la app

   Al subir SCHEMA se ejecutan las migraciones necesarias para
   no perder datos de versiones anteriores.
   ============================================================ */

const CLAVE  = 'luckstudio_compra';
const SCHEMA = 11;

/* Toda instalación arranca con una lista, aunque nunca se
   creen más. Así el resto del código no tiene que distinguir
   entre "sin listas" y "con listas". */
export const LISTA_INICIAL = {
  id: 'l0', nombre: 'La compra', emoji: '🛒',
  lista: {}, libres: [], urgencia: {}
};

const INICIAL = {
  schema: SCHEMA,
  listas: [structuredClone(LISTA_INICIAL)],
  listaActiva: 'l0',
  lista: {},
  libres: [],
  compra: null,
  preciosLocal: {},
  prefTienda: {},
  catalogoLocal: { ediciones: {}, nuevos: [] },
  tiendasLocal: { propias: [], ediciones: {} },
  tickets: [],
  pendientes: [],
  periodicidad: {},
  sustitutos: {},
  marcas: {},
  recetas: [],
  urgencia: {},
  sugerenciasFuera: {},
  recordatorios: [],
  rutas: {},
  alias: {},
  despensa: {},
  menu: {},
  bloques: {},
  cocinadas: {},
  necesita: {},
  ajustes: { vista: 'frecuencia', agrupar: 'categoria' }
};

function migrar(datos) {
  /* Cada bloque transforma una versión del esquema en la
     siguiente. Nunca se borra nada del usuario. */
  if (datos.schema < 2) {
    /* v2 añade la capa de precios y las tiendas preferidas.
       Las claves nuevas ya vienen del objeto INICIAL, así que
       aquí solo hay que dejar constancia del salto. */
    datos.schema = 2;
  }
  if (datos.schema < 3) {
    /* v3 añade la capa editable del catálogo */
    if (!datos.catalogoLocal) datos.catalogoLocal = { ediciones: {}, nuevos: [] };
    datos.schema = 3;
  }
  if (datos.schema < 4) {
    /* v4: la preferencia de tienda pasa de ser una sola a ser
       una lista ordenada (preferida + plan B). Lo que había se
       convierte en una lista de un elemento. */
    for (const [id, valor] of Object.entries(datos.prefTienda || {})) {
      if (valor == null) delete datos.prefTienda[id];
      else if (!Array.isArray(valor)) datos.prefTienda[id] = [valor];
    }
    if (!datos.tiendasLocal) datos.tiendasLocal = { propias: [], ediciones: {} };
    datos.schema = 4;
  }
  if (datos.schema < 5) {
    /* v5: reposición inteligente. Solo hay que asegurar que las
       claves nuevas existen; los valores se van llenando solos. */
    datos.periodicidad ??= {};
    datos.urgencia ??= {};
    datos.sugerenciasFuera ??= {};
    datos.recordatorios ??= [];
    datos.schema = 5;
  }
  if (datos.schema < 6) {
    /* v6: varias listas. Lo que había pasa a ser la primera,
       para no perder nada de lo que estuviera a medias. */
    datos.listas = [{
      ...structuredClone(LISTA_INICIAL),
      lista: datos.lista || {},
      libres: datos.libres || [],
      urgencia: datos.urgencia || {}
    }];
    datos.listaActiva = 'l0';
    datos.schema = 6;
  }
  if (datos.schema < 7) {
    /* v7: decisión de compra. Equivalencias entre productos y
       exigencias de marca. */
    datos.sustitutos ??= {};
    datos.marcas ??= {};
    datos.schema = 7;
  }
  if (datos.schema < 8) {
    /* v8: dieta y recetas */
    datos.recetas ??= [];
    datos.schema = 8;
  }
  if (datos.schema < 9) {
    /* v9: secciones de supermercado y memoria de equivalencias de
       ticket. Los productos no necesitan migración: su sección sale
       de su categoría hasta que el usuario la cambie (campo `s` en
       la capa editable) y el peso medio (`pu`) es opcional. */
    datos.rutas ??= {};
    datos.alias ??= {};
    datos.schema = 9;
  }
  if (datos.schema < 10) {
    /* v10: despensa (existencias), menú semanal y bloques de cocina.
       Todo empieza vacío: nada de lo anterior cambia. */
    datos.despensa ??= {};
    datos.menu ??= {};
    datos.bloques ??= {};
    datos.schema = 10;
  }
  if (datos.schema < 11) {
    /* v11: cuándo se cocinó cada receta por última vez */
    datos.cocinadas ??= {};
    datos.schema = 11;
  }
  datos.schema = SCHEMA;
  return datos;
}

/* ------------------------------------------------------------
   LEER SIN PERDER NADA

   Si lo guardado no se entiende (un corte a mitad de escritura, un
   navegador que lo estropea), se aparta tal cual en otra clave ANTES
   de empezar de cero. Así siempre queda algo que recuperar.
   ------------------------------------------------------------ */
const RESCATE = CLAVE + '_rescate_';

function apartar(bruto) {
  const clave = RESCATE + Date.now();
  try { localStorage.setItem(clave, bruto); }
  catch {
    /* No cabe dos veces: se mueve en lugar de copiarse */
    try { localStorage.removeItem(CLAVE); localStorage.setItem(clave, bruto); }
    catch { try { localStorage.setItem(CLAVE, bruto); } catch { /* sin sitio */ } }
  }
}

const tipo = v => Array.isArray(v) ? 'lista' : v === null ? 'nada' : typeof v;

/* Convierte lo guardado en datos usables. `roto` dice si hubo que
   sustituir alguna parte que no tenía la forma que debía. */
function interpretar(bruto) {
  const leido = JSON.parse(bruto);
  if (tipo(leido) !== 'object') throw new Error('No son los datos de la app');
  const d = { ...structuredClone(INICIAL), ...leido };
  let roto = false;
  for (const [k, v] of Object.entries(INICIAL)) {
    if (v !== null && tipo(d[k]) !== tipo(v)) { d[k] = structuredClone(v); roto = true; }
  }
  return { datos: migrar(d), roto };
}

let visto = null;        // lo último que se sabe que hay guardado
let cerrado = false;     // tras borrar todo no se vuelve a escribir

function leer() {
  let bruto = null;
  try { bruto = localStorage.getItem(CLAVE); } catch { /* sin almacenamiento */ }
  visto = bruto;
  if (!bruto) return structuredClone(INICIAL);
  try {
    const r = interpretar(bruto);
    if (r.roto) apartar(bruto);
    return r.datos;
  } catch (e) {
    console.warn('No se pudo leer el almacén: se aparta y se empieza de cero.', e);
    apartar(bruto);
    return structuredClone(INICIAL);
  }
}

/* IMPORTANTE: un único objeto para toda la app.
   Si cada módulo cargase su propia copia, el último en guardar
   pisaría los cambios de los demás. */
export const datos = leer();

/* ---------- lo apartado ---------- */

export function rescates() {
  try {
    return Object.keys(localStorage).filter(k => k.startsWith(RESCATE)).sort()
      .map(clave => ({ clave, fecha: Number(clave.slice(RESCATE.length)), texto: localStorage.getItem(clave) }));
  } catch { return []; }
}
export function borrarRescates() {
  for (const r of rescates()) localStorage.removeItem(r.clave);
}

/* ------------------------------------------------------------
   LA APP ABIERTA EN DOS VENTANAS

   Cada ventana tiene su copia en memoria. Antes de escribir se mira si
   otra ha guardado algo entretanto y, si es así, se juntan los cambios
   de las dos partiendo de lo último que ambas conocían.

     base     lo último que esta ventana leyó o escribió
     mio      lo que tiene ahora
     suyo     lo que ha guardado la otra
   ------------------------------------------------------------ */
const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const tiene = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);

/* Con qué se reconoce cada elemento de una lista: su id, su clave o,
   en las de textos, el propio texto. null si no hay forma fiable. */
function claveDeLista(...listas) {
  const todos = listas.flat();
  if (todos.every(x => typeof x === 'string' || typeof x === 'number')) return x => String(x);
  for (const c of ['id', 'clave']) {
    if (todos.every(x => x && typeof x === 'object' && x[c] != null)
        && listas.every(l => new Set(l.map(x => x[c])).size === l.length)) return x => String(x[c]);
  }
  return null;
}

export function juntar(base, mio, suyo) {
  if (igual(mio, suyo) || igual(suyo, base)) return mio;
  if (igual(mio, base)) return suyo;

  if (tipo(mio) === 'lista' && tipo(suyo) === 'lista') {
    const b = tipo(base) === 'lista' ? base : [];
    const k = claveDeLista(b, mio, suyo);
    if (!k) return mio;
    const mapa = l => new Map(l.map(x => [k(x), x]));
    const B = mapa(b), M = mapa(mio), S = mapa(suyo), sale = [];
    for (const [c, x] of M) {
      if (S.has(c)) sale.push(juntar(B.get(c), x, S.get(c)));
      else if (!B.has(c) || !igual(B.get(c), x)) sale.push(x);     // nuevo o cambiado aquí
    }
    for (const [c, x] of S) {
      if (!M.has(c) && (!B.has(c) || !igual(B.get(c), x))) sale.push(x);
    }
    return sale;
  }

  if (tipo(mio) === 'object' && tipo(suyo) === 'object') {
    const b = tipo(base) === 'object' ? base : {}, sale = {};
    for (const k of new Set([...Object.keys(mio), ...Object.keys(suyo)])) {
      const enB = tiene(b, k);
      if (tiene(mio, k) && tiene(suyo, k)) sale[k] = juntar(enB ? b[k] : undefined, mio[k], suyo[k]);
      else {
        const v = tiene(mio, k) ? mio[k] : suyo[k];
        if (!enB || !igual(b[k], v)) sale[k] = v;                  // si no, la otra parte lo quitó
      }
    }
    return sale;
  }
  return mio;
}

/* La copia de trabajo y la lista activa son lo mismo */
function volcarListaActiva() {
  const l = (datos.listas || []).find(x => x.id === datos.listaActiva);
  if (l) { l.lista = datos.lista; l.libres = datos.libres; l.urgencia = datos.urgencia; }
}

/* Mete en memoria lo que ha guardado otra ventana. */
function absorber(bruto) {
  let suyo, base;
  try {
    suyo = interpretar(bruto).datos;
    base = visto ? interpretar(visto).datos : structuredClone(INICIAL);
  } catch { return false; }

  volcarListaActiva();
  const activa = datos.listaActiva;        // cada ventana sigue en su lista
  const nuevo = juntar(base, structuredClone(datos), suyo);
  for (const k of Object.keys(datos)) if (!tiene(nuevo, k)) delete datos[k];
  Object.assign(datos, nuevo);

  const l = datos.listas.find(x => x.id === activa) || datos.listas[0];
  if (l) {
    datos.listaActiva = l.id;
    datos.lista = l.lista || {}; datos.libres = l.libres || []; datos.urgencia = l.urgencia || {};
  }
  visto = bruto;
  return true;
}

function avisarApp(nombre, detail) {
  if (typeof document === 'undefined') return;
  setTimeout(() => document.dispatchEvent(new CustomEvent(nombre, { detail })), 0);
}

/* ---------- guardar ---------- */

let pendienteGuardar = null;
let fallando = false;
export const noSeGuarda = () => fallando;

export function guardar() {
  /* Se agrupa en una sola escritura por frame para no castigar
     el almacenamiento cuando se tocan muchos botones seguidos */
  clearTimeout(pendienteGuardar);
  pendienteGuardar = setTimeout(guardarYa, 120);
}

export function guardarYa() {
  clearTimeout(pendienteGuardar);
  pendienteGuardar = null;
  if (cerrado) return false;
  try {
    const hay = localStorage.getItem(CLAVE);
    if (hay && hay !== visto && absorber(hay)) avisarApp('almacen-externo');
    const texto = JSON.stringify(datos);
    if (texto !== hay) localStorage.setItem(CLAVE, texto);
    visto = texto;
    if (fallando) { fallando = false; avisarApp('almacen-estado'); }
    return true;
  } catch (e) {
    console.error('No se ha podido guardar.', e);
    if (!fallando) { fallando = true; avisarApp('almacen-estado'); }
    return false;
  }
}

/* Al volver a la app puede que otra ventana haya cambiado algo */
function ponerseAlDia() {
  if (cerrado) return;
  try {
    const hay = localStorage.getItem(CLAVE);
    if (hay && hay !== visto && absorber(hay)) avisarApp('almacen-externo');
  } catch { /* sin almacenamiento */ }
}

if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('storage', e => {
    if (e.key !== CLAVE && e.key !== null) return;
    if (e.newValue === null) {
      /* En otra ventana se ha borrado todo: esta no lo resucita */
      cerrado = true;
      location.reload();
      return;
    }
    ponerseAlDia();
  });
  /* Cerrar la app justo después de tocar algo no pierde el cambio */
  window.addEventListener('pagehide', () => { if (pendienteGuardar) guardarYa(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { if (pendienteGuardar) guardarYa(); }
    else ponerseAlDia();
  });
}

export function borrarTodo() {
  cerrado = true;
  clearTimeout(pendienteGuardar);
  pendienteGuardar = null;
  localStorage.removeItem(CLAVE);
  borrarRescates();
}
