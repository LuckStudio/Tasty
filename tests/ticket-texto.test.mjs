/* Pruebas del intérprete de tickets (texto -> artículos), sin navegador.
   Los tickets son inventados, con el formato de cada cadena.
   Ejecutar:  node tests/ticket-texto.test.mjs */
import assert from 'node:assert/strict';
import { app } from './_app.mjs';

const T = await app('js/ticket-texto.js');
const TIENDAS = ['Mercadona', 'Mercado', 'Lidl', 'Dia', 'Carrefour', 'Bonàrea'];
const leer = t => T.interpretarTicket(t, { tiendas: TIENDAS });
const corto = l => l.lineas.map(x => [x.texto, x.importe, x.cant]);

let n = 0;
const test = (nombre, fn) => {
  try { fn(); n++; console.log('  ok  ', nombre); }
  catch (e) { console.error('  FALLA', nombre, '\n', e); process.exitCode = 1; }
};

test('Mercadona: cantidades, peso en la línea de abajo, total y nada del IVA', () => {
  const l = leer(`MERCADONA, S.A.  A-46103834
C/ INVENTADA 12
16/11/2026 19:42  OP: 123456
Descripción     P. Unit  Importe
1 PECHUGA POLLO            3,45
2 LECHE SEMI       0,88    1,76
1 KIWI VERDE
0,545 kg    3,49 €/kg      1,90
TOTAL (€)    7,11
TARJETA BANCARIA  7,11
IVA BASE IMPONIBLE CUOTA
4%  5,00  0,20`);
  assert.equal(l.tienda, 'Mercadona');
  assert.equal(l.fecha, '2026-11-16');
  assert.equal(l.total, 7.11);
  assert.deepEqual(corto(l), [['PECHUGA POLLO', 3.45, 1], ['LECHE SEMI', 1.76, 2], ['KIWI VERDE', 1.9, 1]]);
  assert.equal(l.lineas[2].peso_kg, 0.545);
  assert.equal(l.lineas[2].precio_kg, 3.49);
  assert.equal(T.cuadraLectura(l), true);
});
test('Lidl: marca de IVA, «precio x cantidad» y descuento restado', () => {
  const l = leer(`LIDL SUPERMERCADOS
Tomate frito            0,75 B
Queso fresco batido  1,39 x 2 2,78 A
Atún claro              3,29 B
Desc. Lidl Plus        -0,50
Total  6,32
Fecha: 14.11.26`);
  assert.deepEqual(corto(l), [['Tomate frito', 0.75, 1], ['Queso fresco batido', 2.78, 2], ['Atún claro', 2.79, 1]]);
  assert.equal(l.fecha, '2026-11-14');
  assert.equal(T.cuadraLectura(l), true);
});
test('cantidad pegada al importe: «1,39 x 22,78» son 2 por 2,78', () => {
  assert.deepEqual(corto(leer('Queso batido 1,39 x 22,78 A')), [['Queso batido', 2.78, 2]]);
});
test('Dia y Carrefour: «2 ud» y la cantidad en su propia línea', () => {
  assert.deepEqual(corto(leer('ARROZ REDONDO  2 ud  1,15  2,30')), [['ARROZ REDONDO', 2.3, 2]]);
  assert.deepEqual(corto(leer('2 x ( 0,79 )\nPASTA INTEGRAL 1,58')), [['PASTA INTEGRAL', 1.58, 2]]);
  assert.deepEqual(corto(leer('PAN 1,00\nPASTA INTEGRAL\n2 x 0,79 1,58')), [['PAN', 1, 1], ['PASTA INTEGRAL', 1.58, 2]]);
});
test('un número del nombre no es una cantidad si las cuentas no salen', () => {
  assert.deepEqual(corto(leer('4 QUESOS RALLADO 1,85')), [['4 QUESOS RALLADO', 1.85, 1]]);
});
test('un nombre sin precio legible no se inventa: se avisa', () => {
  const l = leer('PAN 1,00\nZANAHORIA BOLSA\nLECHE 0,90\nTOTAL 2,89');
  assert.deepEqual(corto(l), [['PAN', 1, 1], ['LECHE', 0.9, 1]]);
  assert.deepEqual(l.sinPrecio, ['ZANAHORIA BOLSA']);
  assert.equal(T.cuadraLectura(l), false);
});
test('fechas imposibles o futuras no se dan por buenas', () => {
  assert.equal(T.leerFecha('45/13/2026'), null);
  assert.equal(T.leerFecha('31/02/2025'), null);
  assert.equal(T.leerFecha('01/01/2098'), null);
});
test('«dia» suelto dentro de otra palabra no es la tienda Dia', () => {
  assert.equal(leer('PANADERIA MEDIAVILLA\nPAN 1,00').tienda, null);
});
test('conciliar: junta los precios buenos de dos lecturas solo si dan el total', () => {
  const a = leer('SALMON 5,99\nARROZ 2,38\nAVENA 1,35\nTOTAL 9,64');
  const b = leer('SALMON 5,89\nARROZ 2,30\nAVENA 1,35\nTOTAL 9,64');
  assert.deepEqual(T.conciliar([a, b]).lineas.map(x => x.importe), [5.99, 2.3, 1.35]);
  const c = leer('SALMON 5,89\nARROZ 2,31\nAVENA 1,35\nTOTAL 9,64');
  assert.equal(T.cuadraLectura(T.conciliar([a, c])), false);
});
test('ticket largo en dos fotos: las líneas repetidas del solape cuentan una vez', () => {
  const l = T.unirLecturas([leer('LIDL\nPAN 1,00\nLECHE 0,90\nKIWI 1,75'), leer('LECHE 0,90\nKIWI 1,75\nATUN 3,00\nTOTAL 6,65')]);
  assert.deepEqual(l.lineas.map(x => x.texto), ['PAN', 'LECHE', 'KIWI', 'ATUN']);
  assert.equal(T.cuadraLectura(l), true);
  assert.equal(l.tienda, 'Lidl');
});
test('texto vacío o basura no rompe nada', () => {
  assert.deepEqual(leer('').lineas, []);
  assert.deepEqual(leer('|||\n---\n.,.,').lineas, []);
});

console.log(`\n${n} pruebas correctas${process.exitCode ? ' (hay fallos)' : ''}`);
