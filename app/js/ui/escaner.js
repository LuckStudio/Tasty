/* ============================================================
   AJUSTES DEL LECTOR DE TICKETS
   ------------------------------------------------------------
   Sin tocar nada, los tickets se leen en el propio móvil.
   Quien quiera más precisión pega su clave de Gemini y ya está:
   se comprueba y se elige el modelo sin preguntar nada. El nombre
   del modelo solo aparece en «Opciones avanzadas».
   ============================================================ */

import { hayClave, activarClave, borrarClave, claveEnmascarada, limpiarClave,
         modeloManual, fijarModeloManual, ultimoModeloUsado, nombreBonito,
         modelosEnCache, modelosDisponibles, probar }
  from '../gemini.js?v=41';
import { soloMovil, fijarSoloMovil } from '../escaner.js?v=41';
import { esc, tap, $ } from '../util.js?v=41';

let estadoClave = null;      // { tipo: 'ok'|'error'|'cargando', texto }
let editandoClave = false;
let avanzadoAbierto = false;

const cargando = () => estadoClave?.tipo === 'cargando';

function situacionHTML() {
  if (cargando()) return ['⏳', 'Comprobando la clave…', 'Busco el mejor modelo disponible para ti. Unos segundos.'];
  if (!hayClave()) return ['📱', 'Listo: se lee en tu móvil', 'Gratis, sin clave y la foto no sale de aquí. Con fotos arrugadas o borrosas puede fallar algún precio.'];
  if (soloMovil()) return ['📱', 'Se lee solo en tu móvil', 'La clave está guardada, pero no se usa.'];
  const usado = ultimoModeloUsado();
  return ['✨', 'Listo: se lee con Gemini', `${usado ? `Ahora con ${esc(nombreBonito(usado))}. ` : ''}Siempre se usa el más nuevo que admita tu clave. Si falla, se lee en el móvil.`];
}

export function ajustesGeminiHTML() {
  const tiene = hayClave(), pidiendo = !tiene || editandoClave;
  const manual = modeloManual(), lista = [...new Set([...(manual ? [manual] : []), ...modelosEnCache()])];
  const [ico, titulo, nota] = situacionHTML();

  return `
    <h2>Lector de tickets</h2>
    <div class="lt-estado" role="status"><span aria-hidden="true">${ico}</span>
      <div><b>${titulo}</b><small>${nota}</small></div></div>
    ${estadoClave && !cargando() ? `<p class="ga-nota ${estadoClave.tipo === 'error' ? 'lt-error' : ''}" role="status">${esc(estadoClave.texto)}</p>` : ''}

    ${pidiendo ? `
      <p><b>${tiene ? 'Cambiar la clave' : '¿Quieres que lea mejor? (opcional)'}</b></p>
      <ol class="lt-pasos">
        <li>Abre <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">Google AI Studio</a> con tu cuenta de Google.</li>
        <li>Crea una clave (es gratis) y cópiala.</li>
        <li>Pégala aquí. No hay que elegir nada más.</li>
      </ol>
      <label class="fi-label" style="display:block;margin-top:1rem" for="aj-gem-clave">Tu clave de Gemini</label>
      <input id="aj-gem-clave" class="ga-fecha" type="password" autocomplete="off"
             autocapitalize="off" spellcheck="false" placeholder="Pega aquí la clave" ${cargando() ? 'disabled' : ''}>
      <button class="btn-principal" id="aj-gem-guardar" style="margin-top:0.8rem" ${cargando() ? 'disabled' : ''}>${cargando() ? 'Comprobando…' : 'Activar'}</button>
      ${tiene ? '<button class="btn-secundario" id="aj-gem-cancelar">Cancelar</button>' : ''}
      <p class="ga-nota">La clave se guarda solo en este dispositivo: no va en las copias que exportas.
      Con clave, las fotos de los tickets se envían a Google para leerlas.</p>
    ` : `
      <div class="aj-dato"><span>Clave</span><span>${esc(claveEnmascarada())}</span></div>
      <label class="lt-solo"><input type="checkbox" id="aj-gem-solo" ${soloMovil() ? 'checked' : ''}>
        <span>Leer siempre en el móvil, sin enviar las fotos a Google</span></label>
      <button class="btn-secundario" id="aj-gem-cambiar">Cambiar clave</button>
      <button class="btn-secundario aj-peligro" id="aj-gem-borrar">Quitar clave</button>
      <details class="lt-avanzado" ${avanzadoAbierto ? 'open' : ''}>
        <summary>Opciones avanzadas</summary>
        <label class="fi-label" style="display:block" for="aj-gem-modelo">Modelo</label>
        <select id="aj-gem-modelo" class="ga-fecha">
          <option value="">Automático (recomendado)</option>
          ${lista.map(m => `<option value="${esc(m)}" ${m === manual ? 'selected' : ''}>${esc(nombreBonito(m))}</option>`).join('')}
        </select>
        <button class="btn-secundario" id="aj-gem-probar" ${cargando() ? 'disabled' : ''}>Buscar modelos nuevos y probar</button>
      </details>
    `}`;
}

export function pintarBloqueGemini() {
  const n = $('#aj-gemini');
  if (n) n.innerHTML = ajustesGeminiHTML();
}

/* Una foto mínima con texto: así solo se da por bueno un modelo que lea fotos */
function fotoDePrueba() {
  const c = document.createElement('canvas');
  c.width = 200; c.height = 80;
  const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, 200, 80);
  x.fillStyle = '#000'; x.font = '28px sans-serif'; x.fillText('PAN 1,20', 30, 50);
  return { mimeType: 'image/jpeg', data: c.toDataURL('image/jpeg', 0.8).split(',')[1] };
}

async function activar(texto) {
  if (cargando()) return;
  estadoClave = { tipo: 'cargando' };
  pintarBloqueGemini();
  const r = await activarClave(texto, fotoDePrueba());
  if (!r.ok) estadoClave = { tipo: 'error', texto: r.error };
  else {
    editandoClave = false;
    fijarSoloMovil(false);
    estadoClave = r.pendiente
      ? { tipo: 'error', texto: `Clave guardada, pero no la he podido probar: ${r.pendiente} Mientras tanto se lee en el móvil.` }
      : { tipo: 'ok', texto: 'Clave comprobada. Ya puedes escanear tickets.' };
  }
  pintarBloqueGemini();
}

export function iniciarAjustesGemini() {
  const raiz = $('#v-ajustes');

  raiz.addEventListener('click', async e => {
    const t = e.target;
    if (!t.closest('#aj-gemini')) return;

    if (t.closest('#aj-gem-guardar')) { tap(); activar($('#aj-gem-clave').value); return; }
    if (t.closest('#aj-gem-cambiar'))  { editandoClave = true; estadoClave = null; pintarBloqueGemini(); return; }
    if (t.closest('#aj-gem-cancelar')) { editandoClave = false; estadoClave = null; pintarBloqueGemini(); return; }
    if (t.closest('#aj-gem-borrar')) {
      document.dispatchEvent(new CustomEvent('abrir-hoja', { detail: {
        titulo: 'Quitar la clave de Gemini',
        opciones: [
          { texto: 'Quitar clave', nota: 'Los tickets se leerán en el móvil',
            peligro: true, accion: () => { borrarClave(); estadoClave = null; pintarBloqueGemini(); } },
          { texto: 'Cancelar' }
        ] } }));
      return;
    }
    if (t.closest('#aj-gem-probar') && !cargando()) {
      avanzadoAbierto = true;
      estadoClave = { tipo: 'cargando' };
      pintarBloqueGemini();
      try {
        await modelosDisponibles({ refrescar: true });
        const r = await probar(fotoDePrueba());
        estadoClave = { tipo: 'ok', texto: `Funciona con ${nombreBonito(r.modelo)}.` };
      } catch (err) {
        estadoClave = { tipo: 'error', texto: err.message || 'No ha funcionado.' };
      }
      pintarBloqueGemini();
    }
  });

  /* Pegar una clave entera ya la activa: un paso menos */
  raiz.addEventListener('paste', e => {
    if (e.target.id !== 'aj-gem-clave') return;
    const texto = e.clipboardData?.getData('text') || '';
    if (limpiarClave(texto)) { e.preventDefault(); activar(texto); }
  });

  raiz.addEventListener('change', e => {
    if (e.target.id === 'aj-gem-modelo') { fijarModeloManual(e.target.value); avanzadoAbierto = true; pintarBloqueGemini(); }
    if (e.target.id === 'aj-gem-solo') { fijarSoloMovil(e.target.checked); pintarBloqueGemini(); }
  });
}
