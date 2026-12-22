/* ============================================================
   PROPONER LA SEMANA
   ------------------------------------------------------------
   Rellena los huecos vacíos del menú con tus recetas. Solo propone: no
   guarda nada hasta que se acepta (ver ui/menu.js).

   Cómo elige, de más a menos peso:
     · que se repita lo menos posible en la semana y nunca dos días
       seguidos si hay alternativa
     · que no se haya cocinado hace poco
     · que aproveche lo que hay en casa, y antes lo que se acaba
     · que esté marcada con el corazón
     · un poco de azar, para que «Otra propuesta» sea distinta
   ============================================================ */

import { recetas } from './recetas.js?v=42';
import { consolidar, recetasDeFranja, diaDe, cabeEnFranja, sumarDias, aFecha, fechaISO } from './menu.js?v=42';
import { ultimaVezCocinada } from './cocina.js?v=42';
import { personas } from './hogar.js?v=42';

/* Qué parte de sus ingredientes hay en casa (0 a 1) y cuántos se acaban */
function aprovecha(receta) {
  const l = consolidar([{ receta, raciones: personas() }]).filter(x => x.id && !x.basico);
  if (!l.length) return { hay: 0, acaban: 0 };
  const hay = l.filter(x => x.estado === 'hay' || x.estado === 'acaba').length;
  return { hay: hay / l.length, acaban: l.filter(x => x.estado === 'acaba').length };
}

/* Las que rotan ahora; si de un momento del día no hay ninguna activa, todas */
export function candidatas(franja) {
  const lista = recetas().filter(r => cabeEnFranja(r, franja));
  const activas = lista.filter(r => r.activa);
  return activas.length ? activas : lista;
}

/* A partir de qué hora ya no tiene sentido planificar algo para hoy */
const HASTA = { desayuno: 11, comida: 16, merienda: 19, cena: 23 };

/* Huecos sin nada, ni «fuera». Sin `desde`, de ahora en adelante: por la
   tarde ya no se propone el desayuno de hoy. */
export function huecos(dias, franjas, desde = null, ahora = new Date()) {
  const hoy = fechaISO(ahora);
  const tarde = (f, s) => !desde && f === hoy && ahora.getHours() >= HASTA[s];
  return dias.filter(f => f >= (desde || hoy)).flatMap(f => franjas
    .filter(s => !tarde(f, s) && !diaDe(f).fuera[s] && !diaDe(f)[s].length)
    .map(s => ({ fecha: f, franja: s })));
}

/* Devuelve [{ fecha, franja, id }]. `azar` se puede fijar en las pruebas. */
export function proponerSemana(dias, franjas, { desde = null, azar = Math.random } = {}) {
  const propuesta = [];
  const libres = huecos(dias, franjas, desde);

  for (const franja of franjas) {
    const lista = candidatas(franja).map(r => ({ r, ...aprovecha(r) }));
    if (!lista.length) continue;

    const puestas = new Map();                   // día -> recetas de esta franja
    for (const f of [sumarDias(dias[0], -1), ...dias, sumarDias(dias[6], 1)]) {
      puestas.set(f, recetasDeFranja(f, franja).map(x => x.receta.id));
    }
    const veces = id => dias.reduce((a, f) => a + puestas.get(f).filter(x => x === id).length, 0);

    for (const h of libres.filter(x => x.franja === franja)) {
      const pega = id => [sumarDias(h.fecha, -1), sumarDias(h.fecha, 1)].some(f => puestas.get(f)?.includes(id));
      const nota = ({ r, hay, acaban }) => {
        const ult = ultimaVezCocinada(r.id);
        const dia = ult ? Math.round((aFecha(h.fecha) - aFecha(ult)) / 86400000) : 99;
        return -20 * veces(r.id) - (pega(r.id) ? 30 : 0)
          - (dia >= 0 && dia < 8 ? 5 * (1 - dia / 8) : 0)
          + 4 * hay + Math.min(2, acaban) + (r.favorita ? 2 : 0) + 3 * azar();
      };
      const mejor = lista.map(x => ({ id: x.r.id, p: nota(x) })).sort((a, b) => b.p - a.p)[0];
      puestas.get(h.fecha).push(mejor.id);
      propuesta.push({ ...h, id: mejor.id });
    }
  }
  return propuesta;
}
