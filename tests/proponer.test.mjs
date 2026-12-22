/* Pruebas de la propuesta de semana y de completar cantidades. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { app } from './_app.mjs';

const { datos } = await app('js/almacen.js');
const R = await app('js/recetas.js');
const M = await app('js/menu.js');
const P = await app('js/proponer.js');
const D = await app('js/despensa.js');
const { RECETAS_NOVIEMBRE } = await app('datos/recetas-noviembre.js');
R.cargarPaquetesIncluidos([{ id: 'n', paquete: RECETAS_NOVIEMBRE }]);

const DIAS = M.semana('2026-12-21');
const TODAS = ['desayuno', 'comida', 'merienda', 'cena'];
const limpio = () => { datos.menu = {}; datos.despensa = {}; datos.cocinadas = {}; };

test('rellena todos los huecos, cada receta en su momento y sin guardar nada', () => {
  limpio();
  const p = P.proponerSemana(DIAS, TODAS, { desde: DIAS[0] });
  assert.equal(p.length, 28);
  assert.ok(p.every(x => R.recetaPorId(x.id).comida === x.franja));
  assert.deepEqual(datos.menu, {});
});

test('reparte: nunca dos días seguidos y ninguna se repite de más', () => {
  limpio();
  for (let v = 0; v < 40; v++) {
    const p = P.proponerSemana(DIAS, TODAS, { desde: DIAS[0] });
    for (const s of TODAS) {
      const ids = p.filter(x => x.franja === s).map(x => x.id);
      ids.forEach((id, i) => assert.notEqual(id, ids[i + 1], s));
      const max = Math.max(...ids.map(id => ids.filter(x => x === id).length));
      assert.ok(max <= Math.ceil(7 / P.candidatas(s).length) + 1, `${s}: ${max}`);
    }
  }
});

test('respeta lo que ya está puesto, lo de fuera y los días pasados', () => {
  limpio();
  const cena = P.candidatas('cena')[0];
  M.anadirReceta(DIAS[3], 'cena', cena.id, 2);
  M.marcarFuera(DIAS[4], 'cena');
  const p = P.proponerSemana(DIAS, ['cena'], { desde: DIAS[2] });
  assert.deepEqual(p.map(x => x.fecha), [DIAS[2], DIAS[5], DIAS[6]]);
  assert.notEqual(p[0].id, cena.id);                       // el día de antes de la que ya estaba
});

test('prefiere lo que se puede hacer con lo que hay en casa', () => {
  limpio();
  const r = P.candidatas('cena')[2];
  for (const i of r.ingredientes) if (i.id) D.confirmarHay(i.id);
  let veces = 0;
  for (let v = 0; v < 30; v++) if (P.proponerSemana(DIAS, ['cena'], { desde: DIAS[6], azar: () => (v % 10) / 10 })[0].id === r.id) veces++;
  assert.equal(veces, 30);
});

test('completar cantidades: por persona, sin tocar básicos ni lo dejado al gusto', () => {
  const r = datos.recetas.find(x => R.porCompletar(x).length >= 2);
  const antes = R.cuantosPorCompletar();
  assert.equal(antes, 20);
  const [a, b] = R.porCompletar(r);
  r.raciones = 2;
  assert.equal(R.completarIngrediente(r.id, a.i, { cant: '0,5', unidad: 'ud' }), true);
  assert.equal(r.ingredientes[a.i].cant, 1);
  assert.equal(r.ingredientes[a.i].sinCantidad, undefined);
  assert.equal(M.cantidadEscalada(r.ingredientes[a.i], r, 4), 2);
  r.raciones = 1;
  assert.equal(R.completarIngrediente(r.id, b.i, { cant: 'x', unidad: 'g' }), false);
  R.completarIngrediente(r.id, b.i, { alGusto: true });
  assert.equal(R.cuantosPorCompletar(), antes - 2);
});

test('por la tarde no se propone el desayuno de hoy', () => {
  limpio();
  const h = P.huecos(DIAS, ['desayuno', 'cena'], null, new Date(2026, 11, 27, 18));
  assert.deepEqual(h, [{ fecha: '2026-12-27', franja: 'cena' }]);
});
