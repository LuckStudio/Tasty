/* ============================================================
   PANTALLA ENCENDIDA
   Al seguir los pasos de una receta o comprar, el móvil no se apaga:
   con las manos sucias o el carro no apetece desbloquearlo.
   Al salir de esas pantallas vuelve a comportarse como siempre.
   ============================================================ */

let quiero = false, cierre = null, pidiendo = false;

export const sePuedeMantener = () => typeof navigator !== 'undefined' && !!navigator.wakeLock;

async function pedir() {
  if (!quiero || cierre || pidiendo || !sePuedeMantener() || document.visibilityState !== 'visible') return;
  pidiendo = true;
  try {
    const c = await navigator.wakeLock.request('screen');
    c.addEventListener('release', () => { if (cierre === c) cierre = null; });
    cierre = c;
  } catch { /* batería baja o sin permiso: se apaga como siempre */ }
  pidiendo = false;
  if (!quiero) soltar();
}

function soltar() {
  const c = cierre; cierre = null;
  c?.release?.().catch(() => {});
}

export function mantenerDespierta(si) {
  quiero = !!si;
  quiero ? pedir() : soltar();
}

/* El sistema la suelta al cambiar de app: se vuelve a pedir al volver */
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => pedir());
}
