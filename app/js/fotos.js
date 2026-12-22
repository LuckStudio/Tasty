/* ============================================================
   FOTOS DE TUS RECETAS
   ------------------------------------------------------------
   Las que haces o eliges tú. Van en IndexedDB, no en localStorage: una
   sola foto ocuparía el sitio de todos los demás datos. Se guardan
   reducidas (unos 100 KB) y nunca salen del dispositivo, salvo en la
   copia de seguridad que descargas tú.
   ============================================================ */

const BASE = 'tasty_fotos', ALMACEN = 'recetas', ANCHO = 1200;
const ID = /^[a-z0-9_-]{1,60}$/i;
const urls = new Map();              // id de receta -> URL para pintarla

const promesa = r => new Promise((si, no) => { r.onsuccess = () => si(r.result); r.onerror = () => no(r.error); });

function abrir() {
  const r = indexedDB.open(BASE, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(ALMACEN);
  return promesa(r);
}

async function con(modo, fn) {
  const db = await abrir();
  try {
    const t = db.transaction(ALMACEN, modo);
    const fin = new Promise((si, no) => { t.oncomplete = si; t.onerror = t.onabort = () => no(t.error); });
    const res = await fn(t.objectStore(ALMACEN));
    await fin;                       // guardada de verdad, no solo pedida
    return res;
  } finally { db.close(); }
}

function apuntar(id, blob) {
  if (urls.has(id)) URL.revokeObjectURL(urls.get(id));
  blob ? urls.set(id, URL.createObjectURL(blob)) : urls.delete(id);
}

export const fotoDe = id => urls.get(id) || null;

async function todas() {
  return con('readonly', async s => {
    const [ids, blobs] = await Promise.all([promesa(s.getAllKeys()), promesa(s.getAll())]);
    return ids.map((id, i) => [id, blobs[i]]);
  });
}

/* Al arrancar. Si el navegador no deja, la app sigue con los iconos. */
export async function cargarFotos() {
  try {
    for (const [id, b] of await todas()) if (b instanceof Blob) apuntar(id, b);
    return urls.size;
  } catch { return 0; }
}

async function reducir(archivo) {
  const url = URL.createObjectURL(archivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const f = Math.min(1, ANCHO / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * f));
    c.height = Math.max(1, Math.round(img.naturalHeight * f));
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    const b = await new Promise(si => c.toBlob(si, 'image/jpeg', 0.8));
    if (!b) throw new Error('vacía');
    return b;
  } finally { URL.revokeObjectURL(url); }
}

export async function guardarFoto(id, archivo) {
  let b;
  try { b = await reducir(archivo); }
  catch { return { ok: false, error: 'No se ha podido abrir esa imagen.' }; }
  try { await con('readwrite', s => promesa(s.put(b, id))); }
  catch { return { ok: false, error: 'No se ha podido guardar la foto: puede que falte espacio.' }; }
  apuntar(id, b);
  return { ok: true };
}

export async function quitarFoto(id) {
  apuntar(id, null);
  try { await con('readwrite', s => promesa(s.delete(id))); } catch { /* no estaba */ }
}

/* ---------- copia de seguridad ---------- */

const aTexto = b => new Promise((si, no) => {
  const r = new FileReader();
  r.onload = () => si(r.result); r.onerror = () => no(r.error);
  r.readAsDataURL(b);
});

/* { id: 'data:image/jpeg;base64,…' }, o null si no hay ninguna */
export async function fotosParaCopia() {
  if (!urls.size) return null;
  const o = {};
  for (const [id, b] of await todas()) o[id] = await aTexto(b);
  return o;
}

/* Solo entran imágenes JPEG y se vuelven a dibujar al reducirlas */
export async function restaurarFotos(fotos) {
  let n = 0;
  for (const [id, t] of Object.entries(fotos || {}).slice(0, 300)) {
    if (!ID.test(id) || typeof t !== 'string') continue;
    const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(t);
    if (!m) continue;
    let datos;
    try { datos = Uint8Array.from(atob(m[1]), c => c.charCodeAt(0)); } catch { continue; }
    if ((await guardarFoto(id, new Blob([datos], { type: 'image/jpeg' }))).ok) n++;
  }
  return n;
}

export function borrarFotos() {
  for (const id of [...urls.keys()]) apuntar(id, null);
  return new Promise(si => {
    try {
      const r = indexedDB.deleteDatabase(BASE);
      r.onsuccess = r.onerror = r.onblocked = () => si();
    } catch { si(); }
  });
}
