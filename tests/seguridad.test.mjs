/* Que no se pierdan datos ni se cuele código. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';

/* Un localStorage de mentira, puesto ANTES de cargar la app */
let lleno = false;
const caja = {};
globalThis.localStorage = new Proxy({
  getItem: k => (k in caja ? caja[k] : null),
  setItem: (k, v) => { if (lleno) throw new Error('QuotaExceeded'); caja[k] = String(v); },
  removeItem: k => { delete caja[k]; }
}, { ownKeys: () => Object.keys(caja), getOwnPropertyDescriptor: (_, k) => (k in caja ? { value: caja[k], enumerable: true, configurable: true } : undefined) });
const CLAVE = 'luckstudio_compra';
caja[CLAVE] = '{"schema":11,"tickets":[{"id":"t1","fecha"';         // cortado a la mitad

const { app } = await import('./_app.mjs');
const A = await app('js/almacen.js');
const G = await app('js/gastos.js');
const E = await app('js/estado.js');
const M = await app('js/menu.js');
const C = await app('js/cocina.js');
const D = await app('js/despensa.js');
const R = await app('js/recetas.js');
const U = await app('js/util.js');
const URL_ = await app('js/url.js');
const { RECETAS_NOVIEMBRE } = await app('datos/recetas-noviembre.js');
R.cargarPaquetesIncluidos([{ id: 'n', paquete: RECETAS_NOVIEMBRE }]);
const { datos } = A;

test('unos datos dañados se apartan en vez de perderse', () => {
  assert.equal(datos.tickets.length, 0);
  const r = A.rescates();
  assert.equal(r.length, 1);
  assert.match(r[0].texto, /"id":"t1"/);
  A.borrarRescates();
  assert.equal(A.rescates().length, 0);
});

test('si no se puede escribir se sabe, y al volver a poder se guarda', () => {
  const real = console.error; console.error = () => {};
  lleno = true; datos.libres = ['pan'];
  assert.equal(A.guardarYa(), false);
  assert.equal(A.noSeGuarda(), true);
  lleno = false; console.error = real;
  assert.equal(A.guardarYa(), true);
  assert.equal(A.noSeGuarda(), false);
  assert.deepEqual(JSON.parse(caja[CLAVE]).libres, ['pan']);
  datos.libres = [];
});

test('dos ventanas: se conservan los cambios de las dos', () => {
  E.sumar(103, 1); A.guardarYa();
  const otra = JSON.parse(caja[CLAVE]);                 // la otra ventana parte de aquí
  otra.lista[122] = 2; otra.listas[0].lista[122] = 2;
  delete otra.lista[103]; delete otra.listas[0].lista[103];
  otra.tickets.push({ id: 'tb', fecha: '2026-12-01T10:00:00.000Z', total: 5, lineas: [] });
  E.sumar(110, 3);                                      // y esta añade otra cosa
  datos.tickets.push({ id: 'ta', fecha: '2026-12-02T10:00:00.000Z', total: 7, lineas: [] });
  caja[CLAVE] = JSON.stringify(otra);
  A.guardarYa();
  const g = JSON.parse(caja[CLAVE]);
  assert.deepEqual(g.lista, { 110: 3, 122: 2 });
  assert.deepEqual(g.listas[0].lista, { 110: 3, 122: 2 });
  assert.deepEqual(g.tickets.map(t => t.id).sort(), ['ta', 'tb']);
  assert.deepEqual(datos.lista, { 110: 3, 122: 2 });
  datos.tickets = []; E.vaciar();
});

test('dos ventanas en listas distintas no mezclan lo de una en la otra', () => {
  datos.listas = [{ id: 'l0', nombre: 'Casa', emoji: '', lista: { 103: 1 }, libres: [], urgencia: {} },
    { id: 'l1', nombre: 'Playa', emoji: '', lista: { 122: 1 }, libres: [], urgencia: {} }];
  datos.listaActiva = 'l0'; datos.lista = datos.listas[0].lista; A.guardarYa();
  const otra = JSON.parse(caja[CLAVE]);
  otra.listaActiva = 'l1'; otra.lista = { 122: 1, 110: 1 }; otra.listas[1].lista = { 122: 1, 110: 1 };
  E.sumar(301, 1);
  caja[CLAVE] = JSON.stringify(otra);
  A.guardarYa();
  assert.deepEqual(datos.lista, { 103: 1, 301: 1 });
  assert.deepEqual(datos.listas[1].lista, { 110: 1, 122: 1 });
  assert.equal(datos.listaActiva, 'l0');
  datos.listas.splice(1); E.vaciar();
});

test('lo que llega de fuera no puede traer código', () => {
  const mal = '<img src=x onerror="alert(1)">Pan';
  const t = G.validarTicket(JSON.stringify({ v: 1, id: '"><b>', lineas: [{ n: mal, precio: 1 }], noCogidas: [mal] })).ticket;
  assert.doesNotMatch(JSON.stringify([t.id, t.lineas[0].n, t.noCogidas]).replace(/^\[|"/g, ''), /[<>]/);
  assert.doesNotMatch(t.id, /"/);
  const u = URL_.decodificar(URL_.codificar({ 103: 1 }, [mal], {}, 'Casa'));
  assert.doesNotMatch(u.libres[0], /[<>"]/);
  const c = U.limpiarDeFuera(JSON.parse('{"__proto__":{"x":1},"a<b":["\\"<"]}'));
  assert.deepEqual(Object.keys(c), ['a‹b']); assert.equal({}.x, undefined);
});

test('la política de seguridad cubre exactamente los scripts de la página', () => {
  const html = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
  const csp = /Content-Security-Policy" content="([^"]+)"/.exec(html)[1];
  const src = /script-src ([^;]+);/.exec(csp)[1];
  assert.doesNotMatch(src, /unsafe-inline|unsafe-eval'(?!)|\*/);
  for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
    assert.ok(src.includes(`'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`), 'falta pasar versionar.py');
  }
});

test('ningún nombre se pinta sin escapar', () => {
  const dir = new URL('../app/js/ui/', import.meta.url), malos = [];
  for (const f of readdirSync(dir)) {
    readFileSync(new URL(f, dir), 'utf8').split('\n').forEach((l, i) => {
      if (/[<>]/.test(l.replace(/=>/g, '')) && /\$\{[\w.?\[\]]+\.(n|nombre|corto|emoji|tiendaTexto|notas)\}/.test(l)) malos.push(`${f}:${i + 1} ${l.trim()}`);
    });
  }
  assert.deepEqual(malos, []);
});

test('reconoce una compra que ya está guardada', () => {
  datos.tickets = [];
  const lineas = [{ id: 103, n: 'a', precio: 1.2 }, { id: 110, n: 'b', precio: 2 }, { id: 122, n: 'c', precio: 3 }];
  G.crearTicketManual({ tienda: 'mercadona', fecha: '2026-12-10', lineas });
  const p = x => !!G.compraParecida({ tienda: 'mercadona', fecha: '2026-12-10', lineas, ...x });
  assert.equal(p({}), true);
  assert.equal(p({ tienda: null }), true);
  assert.equal(p({ fecha: '2026-12-11' }), false);
  assert.equal(p({ tienda: 'lidl' }), false);
  assert.equal(p({ lineas: lineas.map(l => ({ ...l, precio: l.precio + 0.1 })) }), true);    // mismos productos
  assert.equal(p({ lineas: [{ id: 301, n: 'z', precio: 4 }] }), false);
  datos.tickets = []; datos.despensa = {};
});

test('el día es el del móvil, no el de Londres', () => {
  const tz = process.env.TZ;
  process.env.TZ = 'Europe/Madrid';
  assert.equal(U.diaLocal(new Date('2026-07-31T22:30:00Z')), '2026-08-01');
  assert.equal(U.mesLocal('2026-07-31T22:30:00.000Z'), '2026-08');
  assert.equal(U.diaLocal('2026-12-22'), '2026-12-22');
  if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz;
});

test('lo cocinado sale de «hoy», se puede deshacer y pregunta por lo que no sabe', () => {
  datos.menu = {}; datos.despensa = {}; datos.cocinadas = {};
  const cena = datos.recetas.find(r => r.comida === 'cena'), comida = datos.recetas.find(r => r.comida === 'comida');
  M.anadirReceta('2026-12-22', 'cena', cena.id, 2);
  M.anadirReceta('2026-12-23', 'comida', comida.id, 2);
  const h = M.tocaHoy('2026-12-22');
  assert.equal(h.recetas.length, 2);
  const r = C.terminarDeCocinar([h.recetas[0]], '2026-12-22');
  assert.ok(r.dudosos.length > 0);
  const d = M.tocaHoy('2026-12-22');
  assert.deepEqual([d.recetas.length, d.hechas.length], [1, 1]);
  const pide = M.consolidarSemana(M.semana('2026-12-22')).flatMap(x => x.desglose.map(y => y.receta.id));
  assert.ok(!pide.includes(cena.id));
  M.copiarDia('2026-12-22', '2026-12-29');
  assert.equal(M.tocaHoy('2026-12-29').recetas.length, 1);
  M.marcarCocinado('2026-12-22', 'cena', cena.id, null);
  assert.equal(M.tocaHoy('2026-12-22').hechas.length, 0);
});

test('la lista recuerda cuánto pide el menú y lo olvida al quitar el producto', () => {
  datos.menu = {}; datos.despensa = {}; E.vaciar();
  const r = datos.recetas.find(x => x.ingredientes.some(i => i.id && i.cant > 0 && i.unidad === 'g'));
  M.anadirReceta('2026-12-22', r.comida, r.id, 3);
  M.faltasALaLista(M.consolidarSemana(M.semana('2026-12-22')), { incluirDesconocidos: true });
  const ing = r.ingredientes.find(i => i.id && i.cant > 0 && i.unidad === 'g' && datos.lista[i.id]);
  assert.deepEqual(E.necesidadDe(ing.id), { cant: Math.round(ing.cant * 3 / (r.raciones || 1) * 100) / 100, unidad: 'g' });
  E.quitar(ing.id); E.sumar(ing.id, 1);
  assert.equal(E.necesidadDe(ing.id), null);
  D.confirmarHay(ing.id); E.vaciar();
});
