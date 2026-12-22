/* ============================================================
   APP — arranque y navegación
   ------------------------------------------------------------
   Hay dos mundos que no se mezclan:

   EDITOR      grid, resumen, ajustes. Es tu app.
   COMPRADOR   checklist y ticket. Es la de quien va al súper.

   Se entra en comprador por un enlace #c=... o porque hay una
   compra a medias guardada. Se sale al cerrar el ticket.
   ============================================================ */

import { estado, suscribir, necesidadDe, reconstruirCatalogo, totalArticulos, cargarLista, vaciar,
         fijarVista, seleccionados } from './estado.js?v=42';
import { compraActual, crearCompra, descartarCompra,
         suscribirCompra, fijarTienda as fijarTiendaCompra } from './compra.js?v=42';
import { suscribirPrecios, cuantosPreciosHay, aprenderDeTicket }
  from './precios.js?v=42';
import { CATALOGO_VERSION } from '../datos/catalogo.js?v=42';
import { leerHash, enlace, codificar } from './url.js?v=42';
import { vigilarIconos } from './iconos.js?v=42';
import { iniciarTema, fijarTema, temaActual, TEMAS, fijarAcentoTienda } from './tema.js?v=42';
import { iniciarGrid, pintarGrid, fijarBusqueda } from './ui/grid.js?v=42';
import { iniciarResumen, pintarResumen } from './ui/resumen.js?v=42';
import { iniciarComprador, pintarComprador, pintarTicket,
         fijarTicketVisible } from './ui/comprador.js?v=42';
import { iniciarFicha, cerrarFicha } from './ui/ficha.js?v=42';
import { iniciarGastos, pintarGastos, reiniciarGastos } from './ui/gastos.js?v=42';
import { iniciarAdmin, pintarAdmin, reiniciarAdmin } from './ui/admin.js?v=42';
import { iniciarPanelPrecios, pintarPanel, reiniciarPanelPrecios }
  from './ui/precios-panel.js?v=42';
import { iniciarVistaTiendas, pintarTiendas, reiniciarTiendas }
  from './ui/tiendas.js?v=42';
import { suscribirTiendas, reconstruirTiendas, TIENDAS, TIENDA_POR_ID } from './tiendas.js?v=42';
import { guardarYa, noSeGuarda, rescates, borrarRescates } from './almacen.js?v=42';
import { cantidadLegible } from './unidades.js?v=42';
import { abrirEdicionTicket } from './ui/gastos.js?v=42';
import { iniciarImportar, pintarImportar, reiniciarImportar }
  from './ui/importar.js?v=42';
import { iniciarRecordatorios, pintarRecordatorios, reiniciarRecordatorios }
  from './ui/recordatorios.js?v=42';
import { programar, avisosPerdidos, recordatorios, estadoPermiso }
  from './recordatorios.js?v=42';
import { suscribirReposicion, limpiarUrgenciasHuerfanas, sugerencias }
  from './reposicion.js?v=42';
import { iniciarVistaListas, pintarListas, reiniciarListas }
  from './ui/listas.js?v=42';
import { listaActiva, listas, cambiarA, otrasConCosas, suscribirListas }
  from './listas.js?v=42';
import { iniciarCesta, pintarCesta, reiniciarCesta } from './ui/cesta.js?v=42';
import { iniciarDieta, pintarDieta, reiniciarDieta, abrirEnDieta } from './ui/dieta.js?v=42';
import { suscribirRecetas, resumenDieta, cargarPaquetesIncluidos } from './recetas.js?v=42';
import { RECETAS_NOVIEMBRE } from '../datos/recetas-noviembre.js?v=42';
import { copiaTexto, csvTickets, csvPrecios, descargar, nombreArchivo,
         validarCopia, fusionar, limpiarTodo, cuantoHay, suscribirDatos,
         borrarHistorialTickets }
  from './datos-io.js?v=42';
import { suscribirCatalogo, estadoCatalogo } from './catalogo-edit.js?v=42';
import { suscribirGastos, ticketPorId, resumenGasto,
         pendientesSugeridos } from './gastos.js?v=42';
import { iniciarAjustesGemini, pintarBloqueGemini } from './ui/escaner.js?v=42';
import { abrirHistorial, iniciarHistorial, pintarHistorial } from './ui/historial.js?v=42';
import { iniciarProductos, pintarProductos } from './ui/productos.js?v=42';
import { iniciarBienvenida, mostrarBienvenidaSiToca } from './ui/bienvenida.js?v=42';
import { iniciarDespensa, pintarDespensa, reiniciarDespensa } from './ui/despensa.js?v=42';
import { anotarPrimerUso, personas, fijarPersonas, copiaHecha, ultimaCopia } from './hogar.js?v=42';
import { textoHace as textoHaceCocina } from './cocina.js?v=42';
import { iniciarHoy, pintarHoy, reiniciarHoy } from './ui/hoy.js?v=42';
import { iniciarMenu, pintarMenu, reiniciarMenu, fechaDelMenu } from './ui/menu.js?v=42';
import { abrirReceta, iniciarReceta, pintarReceta } from './ui/receta.js?v=42';
import { iniciarAcaba, mostrarAcaba } from './ui/acaba.js?v=42';
import { vigilarFotosDeReceta } from './ui/receta-comun.js?v=42';
import { suscribirDespensa } from './despensa.js?v=42';
import { suscribirMenu } from './menu.js?v=42';
import { abrirRuta, iniciarRuta, pintarRuta } from './ui/ruta.js?v=42';
import { iniciarTienda, pintarTienda, prepararTienda, tiendaElegida } from './ui/tienda.js?v=42';
import { diaLocal, $, euros, tap, esc } from './util.js?v=42';
import { cargarFotos, fotosParaCopia } from './fotos.js?v=42';
import { mantenerDespierta } from './despierta.js?v=42';
import { abrirCompletar } from './ui/completar.js?v=42';
import { cuantosPorCompletar } from './recetas.js?v=42';

/* Sello de versión. Lo cambia versionar.py junto con las rutas,
   así que ver aquí un número viejo significa que el navegador está
   usando archivos antiguos. */
export const VERSION_APP = '42';

let vistaActual = 'hoy';
let modo = 'editor';

/* ---------- navegación ---------- */

/* En el supermercado, la app toma el color de la tienda elegida:
   solo cambia el acento, el resto del sistema visual no se toca. */
function aplicarTemaTienda() {
  let id = null;
  if (vistaActual === 'comprador') id = compraActual()?.tienda;
  else if (vistaActual === 'tienda') id = tiendaElegida();     // se tiñe al elegir
  fijarAcentoTienda(id ? TIENDA_POR_ID[id]?.color : null);
}

/* Las subpantallas se ven bajo la pestaña de la que cuelgan */
const PESTANA_DE = { receta: 'menu', dieta: 'menu', despensa: 'hoy' };
/* Dónde tiene sentido el botón «Se acaba» de la barra */
const CON_FAB = new Set(['hoy', 'menu', 'receta', 'grid', 'resumen', 'dieta']);

function repintar(vista) {
  if (vista === 'hoy')       pintarHoy();
  if (vista === 'menu')      pintarMenu();
  if (vista === 'receta')    pintarReceta();
  if (vista === 'resumen')   pintarResumen();
  if (vista === 'gastos')    pintarGastos();
  if (vista === 'ajustes')   pintarAjustes();
  if (vista === 'admin')     pintarAdmin();
  if (vista === 'precios')   pintarPanel();
  if (vista === 'tiendas')   pintarTiendas();
  if (vista === 'importar')  pintarImportar();
  if (vista === 'recordatorios') pintarRecordatorios();
  if (vista === 'listas')        pintarListas();
  if (vista === 'cesta')         pintarCesta();
  if (vista === 'historial')     pintarHistorial();
  if (vista === 'productos')     pintarProductos();
  if (vista === 'despensa')      pintarDespensa();
  if (vista === 'ruta')          pintarRuta();
  if (vista === 'tienda')        pintarTienda();
  if (vista === 'dieta')         pintarDieta();
  if (vista === 'comprador') pintarComprador();
  if (vista === 'ticket')    pintarTicket($('#v-ticket'));
}

function ir(vista) {
  vistaActual = vista;
  aplicarTemaTienda();
  cerrarFicha();

  for (const nodo of document.querySelectorAll('.vista')) {
    nodo.hidden = nodo.dataset.vista !== vista;
  }
  for (const btn of document.querySelectorAll('.nav-btn')) {
    btn.dataset.ir === (PESTANA_DE[vista] || vista)
      ? btn.setAttribute('aria-current', 'page')
      : btn.removeAttribute('aria-current');
  }

  $('#herramientas').hidden = vista !== 'grid';
  $('#cmp-pie').hidden = vista !== 'comprador';

  const titulos = {
    hoy: 'Hoy', menu: 'Menú', receta: 'Receta',
    grid: 'Productos', resumen: 'Mi lista', gastos: 'Gastos',
    ajustes: 'Ajustes', admin: 'Catálogo', precios: 'Precios',
    tiendas: 'Supermercados', importar: 'Importar',
    recordatorios: 'Recordatorios', listas: 'Listas',
    cesta: 'Dónde comprar', dieta: 'Dieta', historial: 'Histórico de precios', productos: 'Productos', despensa: 'En casa', ruta: 'Rutas de tienda', tienda: 'Elegir tienda',
    comprador: 'En el supermercado', ticket: 'Ticket'
  };
  pintarBarra(vista, titulos[vista] || '');

  const nodo = document.querySelector(`.vista[data-vista="${vista}"]`);
  if (nodo) nodo.scrollTop = 0;

  mantenerDespierta(vista === 'comprador');    // la receta lo pide ella sola en los pasos
  repintar(vista);
  mostrarAcaba(CON_FAB.has(vista));

  /* Salir cancela cualquier borrador a medias */
  if (vista !== 'despensa') reiniciarDespensa();
  if (vista !== 'hoy')    reiniciarHoy();
  if (vista !== 'menu')   reiniciarMenu();
  if (vista !== 'gastos') reiniciarGastos();
  if (vista !== 'admin')   reiniciarAdmin();
  if (vista !== 'precios') reiniciarPanelPrecios();
  if (vista !== 'tiendas')  reiniciarTiendas();
  if (vista !== 'importar')      reiniciarImportar();
  if (vista !== 'recordatorios') reiniciarRecordatorios();
  if (vista !== 'listas')        reiniciarListas();
  if (vista !== 'cesta')         reiniciarCesta();
  if (vista !== 'dieta')         reiniciarDieta();
}

document.addEventListener('ir', e => ir(e.detail));

/* En Productos y Mi lista la barra enseña qué lista es y deja
   saltar a otra; en el resto, el título de la pantalla */
function pintarBarra(vista, titulo) {
  const nodo = $('#titulo-barra');
  const enLista = vista === 'grid' || vista === 'resumen';

  if (!enLista || modo === 'comprador') {
    nodo.innerHTML = titulo;
    nodo.removeAttribute('data-lista');
    return;
  }

  const l = listaActiva();
  const varias = listas().length > 1;
  nodo.dataset.lista = 'true';
  nodo.innerHTML = `
    <button class="barra-lista" id="barra-listas"
            aria-label="Cambiar de lista">
      <i aria-hidden="true">${esc(l.emoji)}</i>
      <span>${esc(l.nombre)}</span>
      ${varias ? '<b aria-hidden="true">▾</b>' : ''}
    </button>`;
}

/* ---------- aviso flotante ---------- */

let avisoTimer;
function aviso(texto) {
  const nodo = $('#aviso');
  nodo.textContent = texto;
  nodo.hidden = false;
  clearTimeout(avisoTimer);
  /* Los largos se quedan más rato: da tiempo a leerlos */
  avisoTimer = setTimeout(() => { nodo.hidden = true; }, Math.min(7000, Math.max(2400, String(texto).length * 65)));
}
document.addEventListener('aviso', e => aviso(e.detail));

/* ---------- aviso con un botón ---------- */

let accionTimer, accionPendiente = null;

function avisoConAccion({ texto, accion, alHacer }) {
  const nodo = $('#aviso-accion');
  accionPendiente = alHacer;
  nodo.innerHTML = `
    <span>${esc(texto)}</span>
    <button data-hacer>${accion}</button>
    <button class="aviso-x" data-cerrar aria-label="Cerrar">×</button>`;
  nodo.hidden = false;
  clearTimeout(accionTimer);
  accionTimer = setTimeout(cerrarAccion, 7000);
}

function cerrarAccion() {
  $('#aviso-accion').hidden = true;
  accionPendiente = null;
}

$('#aviso-accion').addEventListener('click', e => {
  if (e.target.closest('[data-hacer]')) {
    const fn = accionPendiente;
    cerrarAccion();
    fn?.();
    return;
  }
  if (e.target.closest('[data-cerrar]')) cerrarAccion();
});

document.addEventListener('abrir-aviso-accion', e => avisoConAccion(e.detail));

/* ---------- hoja inferior ---------- */

function abrirHoja(titulo, opciones) {
  $('#hoja-titulo').textContent = titulo;
  $('#hoja-cuerpo').innerHTML = opciones.map((o, i) => `
    <button class="hoja-opcion ${o.peligro ? 'peligro' : ''} ${o.principal ? 'principal' : ''}" ${o.marcada === undefined ? '' : `aria-pressed="${!!o.marcada}"`} data-op="${i}">
      <span>${esc(o.texto)}${o.nota ? `<small>${esc(o.nota)}</small>` : ''}</span>
    </button>`).join('');

  $('#hoja-cuerpo').onclick = e => {
    const btn = e.target.closest('[data-op]');
    if (!btn) return;
    /* `sigue`: la hoja se queda abierta (se va marcando de una en una) */
    const o = opciones[Number(btn.dataset.op)];
    if (!o.sigue) cerrarHoja();
    o.accion?.();
  };
  $('#hoja-fondo').hidden = false;
}

function cerrarHoja() { $('#hoja-fondo').hidden = true; }

$('#hoja-fondo').addEventListener('click', e => {
  if (e.target.id === 'hoja-fondo') cerrarHoja();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') cerrarHoja();
});
document.addEventListener('abrir-hoja', e =>
  abrirHoja(e.detail.titulo, e.detail.opciones));

/* ------------------------------------------------------------
   LOS DATOS, A SALVO

   Una franja fija arriba, que no se va sola, cuando algo de lo que
   haces no se está guardando o cuando hubo que apartar datos dañados.
   ------------------------------------------------------------ */
function pintarAlerta() {
  const nodo = $('#alerta-datos');
  const apartado = rescates();
  if (noSeGuarda()) {
    nodo.innerHTML = `
      <div><b>No se está guardando nada</b>
        <small>El navegador no deja escribir, casi siempre por falta de espacio. Haz una copia antes de cerrar la app y libera sitio en el móvil.</small></div>
      <button data-alerta="copia">Hacer copia</button>
      <button data-alerta="reintentar">Probar otra vez</button>`;
  } else if (apartado.length) {
    nodo.innerHTML = `
      <div><b>Tus datos guardados estaban dañados</b>
        <small>No se han borrado: están apartados. Descárgalos por si se pueden recuperar.</small></div>
      <button data-alerta="descargar">Descargar</button>
      <button data-alerta="descartar">Descartar</button>`;
  } else { nodo.hidden = true; nodo.innerHTML = ''; return; }
  nodo.hidden = false;
}

$('#alerta-datos').addEventListener('click', e => {
  const que = e.target.closest('[data-alerta]')?.dataset.alerta;
  if (que === 'copia') exportarTodo();
  if (que === 'reintentar') { aviso(guardarYa() ? 'Guardado: ya funciona' : 'Sigue sin poder guardarse'); pintarAlerta(); }
  if (que === 'descargar') {
    rescates().forEach((r, i) => descargar(nombreArchivo('txt').replace('.txt', `-apartado-${i + 1}.txt`), r.texto, 'text/plain'));
    aviso('Descargado. Guárdalo antes de descartarlo');
  }
  if (que === 'descartar') {
    abrirHoja('¿Descartar los datos dañados?', [
      { texto: 'Descartarlos', nota: 'No hay vuelta atrás. Descárgalos antes si te importan', peligro: true,
        accion: () => { borrarRescates(); pintarAlerta(); } },
      { texto: 'Cancelar' }
    ]);
  }
});
document.addEventListener('almacen-estado', pintarAlerta);

/* Otra ventana ha guardado cambios: se ven aquí sin recargar */
document.addEventListener('almacen-externo', () => {
  reconstruirTiendas();
  reconstruirCatalogo();
  refrescar();
  if (document.querySelector('.vista:not([hidden])')?.contains(document.activeElement)
      && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) return;   // no se borra lo que se está escribiendo
  if (vistaActual === 'comprador' && !compraActual()) { salirComprador(); return; }
  repintar(vistaActual);
});

/* ---------- portapapeles ---------- */

async function copiar(texto, mensaje) {
  try {
    await navigator.clipboard.writeText(texto);
    aviso(mensaje);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = texto;
    ta.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    aviso(mensaje);
  }
}
document.addEventListener('copiar', e => copiar(e.detail.texto, e.detail.mensaje));

document.addEventListener('descargar-archivo', e => {
  descargar(e.detail.nombre, e.detail.contenido);
  aviso('Archivo descargado');
});

/* ---------- compartir la lista ---------- */

/* Cuánto pide el menú de cada producto de la lista: { id: «600 g» } */
function loQuePide() {
  return Object.fromEntries(seleccionados().map(x => [x.producto.id, necesidadDe(x.producto.id)])
    .filter(([, n]) => n).map(([id, n]) => [id, cantidadLegible(n.cant, n.unidad)]));
}

function textoPlano() {
  const pide = loQuePide();
  const lineas = seleccionados().map(({ producto, cantidad }) =>
    `· ${producto.n}${cantidad > 1 ? ` ×${cantidad}` : ''}${pide[producto.id] ? ` (${pide[producto.id]})` : ''}`);
  for (const l of estado.libres) lineas.push(`· ${l}`);
  return `LISTA DE COMPRA\n\n${lineas.join('\n')}`;
}

function abrirCompartir() {
  if (!totalArticulos()) { aviso('La lista está vacía'); return; }

  const nombre = listaActiva()?.nombre || '';
  const paraComprar = enlace(estado.lista, estado.libres, 'c', estado.urgencia, nombre);
  const paraEditar  = enlace(estado.lista, estado.libres, 'l', estado.urgencia, nombre);
  const opciones = [];

  if (navigator.share) {
    opciones.push({
      texto: 'Enviar para que la compren',
      nota: 'Se abre en modo supermercado, con checklist',
      accion: () => navigator.share({
        title: 'Tasty',
        text: 'Esto es lo que hay que comprar:',
        url: paraComprar
      }).catch(() => {})
    });
  }

  opciones.push(
    { texto: 'Copiar enlace de compra',
      nota: 'Checklist, precios y ticket al terminar',
      accion: () => copiar(paraComprar, 'Enlace copiado') },
    { texto: 'Copiar enlace editable',
      nota: 'Abre la lista para seguir modificándola',
      accion: () => copiar(paraEditar, 'Enlace copiado') },
    { texto: 'Copiar como texto',
      nota: 'Lista escrita, sin enlace',
      accion: () => copiar(textoPlano(), 'Texto copiado') },
    { texto: 'Vaciar la lista', peligro: true,
      accion: () => { vaciar(); aviso('Lista vaciada'); ir('grid'); } }
  );

  abrirHoja('Compartir', opciones);
}

document.addEventListener('abrir-compartir', abrirCompartir);

/* ---------- compartir el ticket ---------- */

document.addEventListener('compartir-ticket', e => {
  const { texto, json } = e.detail;
  const opciones = [];

  if (navigator.share) {
    opciones.push({
      texto: 'Enviar el ticket',
      nota: 'Se abre el menú del móvil',
      accion: () => navigator.share({ title: 'Ticket de compra', text: texto })
        .catch(() => {})
    });
  }
  opciones.push(
    { texto: 'Copiar como texto',
      nota: 'Legible, para mandar por mensaje',
      accion: () => copiar(texto, 'Ticket copiado') },
    { texto: 'Copiar datos para la app',
      nota: 'Para pegarlo en el control de gastos',
      accion: () => copiar(json, 'Datos copiados') }
  );

  abrirHoja('Enviar ticket', opciones);
});

/* ---------- entrar y salir del modo comprador ---------- */

function entrarComprador() {
  modo = 'comprador';
  document.body.dataset.modo = 'comprador';
  /* Sin tienda elegida se pregunta primero dónde se va a comprar */
  const c = compraActual();
  if (c && !c.tienda && !c.tiendaTexto) { prepararTienda(); ir('tienda'); return; }
  ir('comprador');
}

function salirComprador() {
  modo = 'editor';
  delete document.body.dataset.modo;
  ir('grid');
}

document.addEventListener('salir-comprador', salirComprador);

/* "Ver lista para comprar": entra en modo comprador con la lista
   actual, sin tener que abrir un enlace. Útil cuando el que va a
   comprar eres tú mismo. */
document.addEventListener('ver-como-comprador', () => {
  if (!totalArticulos()) { aviso('La lista está vacía'); return; }

  const firma = codificar(estado.lista, estado.libres, estado.urgencia);
  const enCurso = compraActual();

  if (enCurso && enCurso.firma === firma) { entrarComprador(); return; }

  if (enCurso) {
    abrirHoja('Tienes una compra a medias', [
      { texto: 'Empezar con la lista de ahora',
        nota: 'Se descarta lo marcado en la anterior',
        peligro: true,
        accion: () => {
          crearCompra(estado.lista, estado.libres, firma,
                      estado.urgencia, listaActiva()?.nombre || '', loQuePide());
          entrarComprador();
        } },
      { texto: 'Seguir con la que tenía',
        accion: () => entrarComprador() }
    ]);
    return;
  }

  crearCompra(estado.lista, estado.libres, firma,
              estado.urgencia, listaActiva()?.nombre || '', loQuePide());
  entrarComprador();
});

document.addEventListener('editar-ticket', e => {
  ir('gastos');
  if (!abrirEdicionTicket(e.detail)) aviso('Esa compra ya no está');
});

document.addEventListener('ver-ticket', e => {
  const t = ticketPorId(e.detail);
  if (!t) return;
  fijarTicketVisible(t);
  ir('ticket');
});

/* ---------- ajustes ---------- */

/* Qué apartados plegados están abiertos, para no cerrarlos al repintar */
const ajustesAbiertos = new Set();

function fila(id, texto, dato = '') {
  return `<button class="aj-fila" id="${id}"><span>${esc(texto)}</span>${dato !== '' ? `<em>${esc(dato)}</em>` : ''}<i aria-hidden="true">›</i></button>`;
}
function plegable(id, titulo, cuerpo) {
  return `<details class="aj-bloque aj-mas" data-aj-mas="${id}" ${ajustesAbiertos.has(id) ? 'open' : ''}>
      <summary>${esc(titulo)}</summary>${cuerpo}</details>`;
}

function pintarAjustes() {
  const cat = estadoCatalogo();
  const avisos = recordatorios().filter(r => r.activo).length;
  const huecos = cuantosPorCompletar();

  $('#v-ajustes').innerHTML = `
    <div class="res-cab"><h1>Ajustes</h1></div>

    <div class="aj-bloque">
      <h2>Tu hogar</h2>
      <div class="aj-dato"><span>Personas en casa</span>
        <span class="res-pasos"><button id="aj-pers-menos" aria-label="Una persona menos">−</button><span>${personas()}</span><button id="aj-pers-mas" aria-label="Una persona más">+</button></span></div>
      <p class="ga-nota">El menú y las cantidades de la compra se calculan para ${personas() === 1 ? 'una persona' : `${personas()} personas`}.</p>
    </div>

    <div class="aj-bloque" id="aj-gemini"></div>

    <div class="aj-bloque aj-filas">
      <h2>Compra</h2>
      ${fila('aj-tiendas', 'Supermercados', TIENDAS.filter(t => t.activa).length)}
      ${fila('aj-rutas', 'Orden de los pasillos')}
      ${fila('aj-productos', 'Buscar productos y precios')}
      ${fila('aj-precios', 'Apuntar precios', cuantosPreciosHay() || '')}
    </div>

    <div class="aj-bloque aj-filas">
      <h2>Cocina</h2>
      ${fila('aj-despensa', 'Lo que hay en casa')}
      ${fila('aj-dieta', 'Recetas', resumenDieta().total || '')}
      ${huecos ? fila('aj-completar', 'Completar cantidades de recetas', huecos) : ''}
      ${fila('aj-recordatorios', 'Recordatorios', avisos || '')}
    </div>

    <div class="aj-bloque">
      <h2>Aspecto</h2>
      <div class="cmp-tiendas" role="group" aria-label="Tema">
        ${TEMAS.map(t => `
          <button data-set-tema="${esc(t.id)}"
                  aria-pressed="${temaActual() === t.id}">${esc(t.nombre)}</button>`).join('')}
      </div>
    </div>

    <div class="aj-bloque aj-filas">
      <h2>Copia de seguridad</h2>
      <p>Todo vive en este dispositivo. Si lo pierdes o cambias de móvil, solo
      podrás recuperarlo con una copia.</p>
      ${fila('aj-exportar', 'Hacer una copia', ultimaCopia() ? `última: ${textoHaceCocina(diaLocal(ultimaCopia()))}` : 'nunca')}
      ${fila('aj-importar', 'Recuperar o juntar una copia')}
      ${fila('aj-csv', 'Descargar en Excel o CSV')}
    </div>

    ${plegable('borrar', 'Borrar datos', `
      <button class="btn-secundario aj-peligro" id="aj-borrar-tickets">Borrar historial de tickets</button>
      <button class="btn-secundario aj-peligro" id="aj-limpiar">Borrar todo</button>`)}

    ${plegable('avanzado', 'Avanzado y solución de problemas', `
      <div class="aj-filas">
        ${fila('aj-admin', 'Editar catálogo', cat.sinCambios ? '' : `${cat.nuevos + cat.editados} cambios tuyos`)}
        ${fila('aj-bienvenida', 'Repetir la configuración inicial')}
        ${fila('aj-reparar', 'Borrar caché y recargar')}
      </div>
      <p class="ga-nota">Borrar la caché sirve si la app no responde o se queda en una versión antigua.
      No toca tus datos.</p>
      <div class="aj-dato"><span>Versión de la app</span><span>${VERSION_APP}</span></div>
      <div class="aj-dato"><span>Versión del catálogo</span><span>${CATALOGO_VERSION}</span></div>
      <div class="aj-dato"><span>Formato de los datos</span><span>${estado.schema}</span></div>
      <div class="aj-dato"><span>Productos activos</span><span>${cat.activos}</span></div>
      <div class="aj-dato"><span>Compras registradas</span><span>${resumenGasto().historico}</span></div>`)}`;
  pintarBloqueGemini();
}

$('#v-ajustes').addEventListener('toggle', e => {
  const k = e.target.dataset?.ajMas;
  if (k) e.target.open ? ajustesAbiertos.add(k) : ajustesAbiertos.delete(k);
}, true);

$('#v-ajustes').addEventListener('click', e => {
  if (e.target.closest('#aj-pers-menos')) { tap(); fijarPersonas(personas() - 1); pintarAjustes(); return; }
  if (e.target.closest('#aj-pers-mas')) { tap(); fijarPersonas(personas() + 1); pintarAjustes(); return; }
  if (e.target.closest('#aj-bienvenida')) { tap(); document.dispatchEvent(new CustomEvent('abrir-bienvenida')); return; }
  if (e.target.closest('#aj-despensa')) { tap(); ir('despensa'); return; }
  if (e.target.closest('#aj-productos')) { tap(); ir('productos'); return; }
  if (e.target.closest('#aj-rutas')) { tap(); document.dispatchEvent(new CustomEvent('abrir-ruta', { detail: { volver: 'ajustes' } })); return; }
  if (e.target.closest('#aj-admin'))   { tap(); ir('admin');   return; }
  if (e.target.closest('#aj-precios')) { tap(); ir('precios'); return; }
  if (e.target.closest('#aj-tiendas')) { tap(); ir('tiendas'); return; }
  if (e.target.closest('#aj-recordatorios')) { tap(); ir('recordatorios'); return; }
  if (e.target.closest('#aj-completar')) { tap(); abrirCompletar(null, pintarAjustes); return; }
  if (e.target.closest('#aj-dieta')) { tap(); ir('dieta'); return; }
  if (e.target.closest('#aj-exportar')) { exportarTodo(); return; }
  if (e.target.closest('#aj-csv'))      { menuCSV(); return; }
  if (e.target.closest('#aj-importar')) { ir('importar'); return; }
  if (e.target.closest('#aj-borrar-tickets')) { confirmarBorradoTickets(); return; }
  if (e.target.closest('#aj-limpiar'))  { confirmarBorrado(); return; }
  if (e.target.closest('#aj-reparar'))  { repararCache(); return; }

  const t = e.target.closest('[data-set-tema]');
  if (t) { tap(); fijarTema(t.dataset.setTema); pintarAjustes(); return; }

});

/* ---------- copia de datos ---------- */

/* El archivo lleva también las fotos de tus recetas. La fecha de la copia
   se apunta solo cuando ya se ha descargado. */
async function descargarCopia(mensaje) {
  let texto = copiaTexto(), nota = '';
  try {
    const fotos = await fotosParaCopia();
    if (fotos) texto = JSON.stringify({ ...JSON.parse(texto), fotos });
  } catch { nota = ' · las fotos de recetas no se han podido incluir'; }
  descargar(nombreArchivo('json'), texto);
  copiaHecha();
  aviso(mensaje + nota);
}

function exportarTodo() {
  const texto = copiaTexto();
  abrirHoja('Exportar todo', [
    { texto: 'Descargar archivo',
      nota: `${cuantoHay().tickets} compras · ${cuantoHay().precios} precios`,
      accion: () => descargarCopia('Archivo descargado') },
    { texto: 'Copiar al portapapeles',
      nota: 'Para pegarlo en otro dispositivo, sin las fotos de recetas',
      accion: () => { copiar(texto, 'Copia hecha'); copiaHecha(); } }
  ]);
}

function menuCSV() {
  abrirHoja('Descargar tabla', [
    { texto: 'Compras y productos',
      nota: 'Una fila por producto comprado, con fecha y tienda',
      accion: () => {
        descargar(nombreArchivo('csv').replace('.csv', '-compras.csv'),
                  csvTickets(), 'text/csv');
        aviso('Tabla descargada');
      } },
    { texto: 'Precios por supermercado',
      nota: 'Toda la base de precios',
      accion: () => {
        descargar(nombreArchivo('csv').replace('.csv', '-precios.csv'),
                  csvPrecios(), 'text/csv');
        aviso('Tabla descargada');
      } }
  ]);
}

/* Nunca se ofrece borrar sin poner delante el botón de exportar */
function confirmarBorradoTickets() {
  const hay = cuantoHay();
  if (!hay.tickets) { aviso('No hay tickets que borrar'); return; }

  abrirHoja('Borrar el historial de tickets', [
    { texto: 'Exportar una copia primero',
      nota: `${hay.tickets} compras · ${euros(hay.gasto)}`,
      accion: () => descargarCopia('Copia descargada · ya puedes borrar el historial') },
    { texto: `Borrar ${hay.tickets} ${hay.tickets === 1 ? 'ticket' : 'tickets'}`,
      nota: 'No hay vuelta atrás. Se conservan los precios actuales, las listas, las recetas y los enlaces recordados.',
      peligro: true,
      accion: () => {
        const r = borrarHistorialTickets();
        aviso(`Historial borrado · ${r.tickets} ${r.tickets === 1 ? 'ticket' : 'tickets'}`);
      } },
    { texto: 'Cancelar' }
  ]);
}

function confirmarBorrado() {
  const hay = cuantoHay();

  abrirHoja('Antes de borrar', [
    { texto: 'Exportar primero',
      nota: `${hay.tickets} compras y ${euros(hay.gasto)} de historial`,
      accion: () => descargarCopia('Exportado · ahora ya puedes borrar') },
    { texto: 'Borrar todo sin exportar',
      nota: 'No hay vuelta atrás',
      peligro: true,
      accion: () => segundaConfirmacion(hay) }
  ]);
}

function segundaConfirmacion(hay) {
  abrirHoja('¿Seguro?', [
    { texto: 'Sí, borrar definitivamente',
      nota: `Se pierden ${hay.tickets} compras, ${hay.precios} precios, ` +
            `${hay.productos} productos y ${hay.tiendas} tiendas tuyas`,
      peligro: true,
      accion: () => limpiarTodo() },
    { texto: 'Cancelar' }
  ]);
}

/* Borra la caché y el service worker sin tocar los datos del
   usuario, que viven en otro sitio */
async function repararCache() {
  aviso('Limpiando…');
  try {
    if (window.caches) {
      const claves = await caches.keys();
      await Promise.all(claves.map(k => caches.delete(k)));
    }
    if (navigator.serviceWorker) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map(r => r.unregister()));
    }
  } catch (e) {
    console.warn('No se pudo limpiar del todo', e);
  }
  location.reload();
}

/* ---------- enganches del shell ---------- */

$('.nav').addEventListener('click', e => {
  const btn = e.target.closest('.nav-btn');
  if (!btn) return;
  tap();

  /* Tocar la pestaña en la que ya estás vuelve al principio de
     esa sección, como en cualquier app. Si no, quedarse dentro
     de una subpantalla obliga a buscar el botón de volver. */
  if (btn.dataset.ir === vistaActual) {
    reiniciarDieta();
    reiniciarGastos();
    reiniciarAdmin();
  }
  ir(btn.dataset.ir);
});

$('#buscar').addEventListener('input', e => fijarBusqueda(e.target.value));
$('#limpiar').addEventListener('click', () => { fijarBusqueda(''); $('#buscar').focus(); });

$('.conmutador').addEventListener('click', e => {
  const btn = e.target.closest('button');
  if (btn) { tap(); fijarVista(btn.dataset.vistaGrid); }
});

$('#titulo-barra').addEventListener('click', e => {
  if (e.target.closest('#barra-listas')) { tap(); menuListas(); }
});

/* Salto rápido entre listas, con lo que tiene cada una */
function menuListas() {
  const activa = listaActiva();
  const opciones = listas().map(l => ({
    texto: `${l.emoji} ${l.nombre}${l.id === activa.id ? ' ·' : ''}`,
    nota: l.id === activa.id
      ? 'Es la que estás usando'
      : `${cuantosEn(l)} ${cuantosEn(l) === 1 ? 'cosa' : 'cosas'}`,
    accion: () => {
      if (cambiarA(l.id)) { refrescar(); ir('grid'); aviso(`En «${l.nombre}»`); }
    }
  }));

  opciones.push({
    texto: 'Gestionar listas',
    nota: 'Crear, renombrar, vaciar o borrar',
    accion: () => ir('listas')
  });

  abrirHoja('Tus listas', opciones);
}

function cuantosEn(l) {
  const productos = Object.values(l.lista || {}).reduce((a, b) => a + b, 0);
  return productos + (l.libres?.length || 0);
}

$('#menu').addEventListener('click', () => {
  if (modo === 'comprador') {
    abrirHoja('Opciones', [
      { texto: 'Abandonar la compra',
        nota: 'Se pierde lo marcado hasta ahora',
        peligro: true,
        accion: () => {
          descartarCompra(); salirComprador(); aviso('Compra descartada');
        } },
      { texto: 'Seguir comprando' }
    ]);
  } else {
    abrirCompartir();
  }
});

/* ---------- redibujado ---------- */

function refrescar() {
  limpiarUrgenciasHuerfanas();
  const total = totalArticulos();
  const cont = $('#contador');
  cont.textContent = total;
  cont.dataset.vacio = total === 0;

  for (const btn of document.querySelectorAll('.conmutador button')) {
    btn.setAttribute('aria-pressed', btn.dataset.vistaGrid === estado.ajustes.vista);
  }

  marcarDieta();
  if (modo === 'comprador') return;
  pintarGrid();
  if (vistaActual === 'resumen') pintarResumen();
  if (vistaActual === 'ajustes') pintarAjustes();
}

suscribir(refrescar);
suscribirCompra(() => { aplicarTemaTienda(); if (vistaActual === 'comprador') pintarComprador(); });

/* Un precio nuevo cambia el presupuesto del resumen y la
   agrupación por tienda, así que hay que repintar */
/* Lo que cambia el plan se refleja en las pantallas de cocina */
function repintarCocina() {
  if (vistaActual === 'hoy')    pintarHoy();
  if (vistaActual === 'menu')   pintarMenu();
  if (vistaActual === 'receta') pintarReceta();
}
suscribirDespensa(() => { repintarCocina(); if (vistaActual === 'despensa') pintarDespensa(); if (vistaActual === 'productos') pintarProductos(); });
suscribirMenu(repintarCocina);

suscribirRecetas(() => {
  repintarCocina();
  marcarDieta();
  if (vistaActual === 'dieta')   pintarDieta();
  if (vistaActual === 'ajustes') pintarAjustes();
});

/* Punto naranja en la pestaña de Dieta cuando falta algo por
   comprar para las recetas activas */
function marcarDieta() {
  const punto = document.getElementById('punto-dieta');
  if (punto) punto.hidden = resumenDieta().faltan === 0;
}

suscribirListas(() => {
  if (vistaActual === 'listas') pintarListas();
  refrescar();
});

suscribirReposicion(() => {
  if (vistaActual === 'grid')    pintarGrid();
  if (vistaActual === 'resumen') pintarResumen();
});

suscribirDatos(() => {
  refrescar();
  if (vistaActual === 'importar') pintarImportar();
});

suscribirTiendas(() => {
  if (vistaActual === 'tiendas')  pintarTiendas();
  if (vistaActual === 'ajustes')  pintarAjustes();
  if (vistaActual === 'precios')  pintarPanel();
});

suscribirPrecios(() => {
  if (vistaActual === 'resumen')   pintarResumen();
  if (vistaActual === 'ajustes')   pintarAjustes();
  if (vistaActual === 'comprador') pintarComprador();
  if (vistaActual === 'cesta')     pintarCesta();
  if (vistaActual === 'productos') pintarProductos();
});

/* Editar el catálogo cambia el grid, el resumen y los ajustes */
suscribirCatalogo(() => {
  if (vistaActual === 'admin')   pintarAdmin();
  if (vistaActual === 'ajustes') pintarAjustes();
  if (vistaActual === 'grid')    pintarGrid();
  if (vistaActual === 'resumen') pintarResumen();
});

suscribirGastos(() => {
  marcarPendientes();
  if (vistaActual === 'gastos')  pintarGastos();
  if (vistaActual === 'ajustes') pintarAjustes();
});

/* Punto naranja en la pestaña de Gastos cuando hay productos
   repitiéndose sin catalogar */
function marcarPendientes() {
  const btn = document.querySelector('[data-ir="gastos"] .nav-punto');
  if (btn) btn.hidden = pendientesSugeridos().length === 0;
}

/* ---------- arranque ---------- */

function arrancar() {
  /* Las recetas que vienen con la app se cargan solas la primera vez */
  cargarPaquetesIncluidos([{ id: 'noviembre-2026', paquete: RECETAS_NOVIEMBRE }]);
  iniciarTema();
  pintarAlerta();
  anotarPrimerUso();
  vigilarIconos(document);
  iniciarGrid($('#v-grid'));
  iniciarResumen($('#v-resumen'));
  iniciarComprador($('#v-comprador'), $('#cmp-pie'));
  iniciarFicha($('#ficha-fondo'), $('#ficha-cuerpo'));
  iniciarGastos($('#v-gastos'));
  iniciarAdmin($('#v-admin'));
  iniciarPanelPrecios($('#v-precios'));
  iniciarVistaTiendas($('#v-tiendas'));
  iniciarImportar($('#v-importar'));
  iniciarAjustesGemini();
  iniciarHistorial($('#v-historial'), vista => ir(vista));
  iniciarProductos($('#v-productos'));
  iniciarDespensa($('#v-despensa'), { alVolver: () => ir('hoy') });
  iniciarRuta($('#v-ruta'), vista => ir(vista));
  vigilarFotosDeReceta();
  cargarFotos().then(n => { if (n && ['hoy', 'menu', 'receta'].includes(vistaActual)) repintar(vistaActual); });
  iniciarAcaba();
  iniciarBienvenida();
  const verReceta = (origen) => (id, raciones, opciones = {}) => { abrirReceta(id, origen, { raciones, ...opciones }); ir('receta'); };
  iniciarHoy($('#v-hoy'), { alMenu: () => ir('menu'), alVerReceta: verReceta('hoy'), alDespensa: () => ir('despensa') });
  iniciarMenu($('#v-menu'), { alRecetas: () => ir('dieta'), alVerReceta: verReceta('menu'), alResumen: () => ir('resumen') });
  iniciarReceta($('#v-receta'), {
    alVolver: v => ir(v === 'hoy' || v === 'menu' ? v : 'menu'),
    alEditar: id => { abrirEnDieta(id); ir('dieta'); },
    alMenu: f => { fechaDelMenu(f); ir('menu'); }
  });
  iniciarTienda($('#v-tienda'), {
    alCambiar: () => aplicarTemaTienda(),
    alEmpezar: id => { fijarTiendaCompra(id); ir('comprador'); },
    alOtroSitio: () => ir('comprador'),
    alEditarRutas: id => document.dispatchEvent(new CustomEvent('abrir-ruta', { detail: { tienda: id, volver: 'tienda' } })),
    alSalir: () => salirComprador()
  });
  document.addEventListener('elegir-tienda', () => { prepararTienda(); ir('tienda'); });
  document.addEventListener('exportar-copia', () => exportarTodo());
  document.addEventListener('abrir-ruta', e => {
    abrirRuta(e.detail?.tienda, e.detail?.volver || (vistaActual === 'ruta' ? 'ajustes' : vistaActual));
    ir('ruta');
  });
  document.addEventListener('abrir-historial', e => {
    abrirHistorial(e.detail, vistaActual === 'historial' ? 'grid' : vistaActual);
    ir('historial');
  });

  /* Pide al navegador que no borre los datos si el móvil se queda sin
     espacio (en la PWA instalada suele concederlo sin preguntar). */
  try { navigator.storage?.persist?.(); } catch { /* sin soporte */ }
  document.addEventListener('ir-vista', e => ir(e.detail));
  iniciarRecordatorios($('#v-recordatorios'));
  iniciarVistaListas($('#v-listas'));
  iniciarCesta($('#v-cesta'));
  iniciarDieta($('#v-dieta'));

  const url = leerHash();
  const traeAlgo = Object.keys(url.lista).length || url.libres.length;
  const enCurso = compraActual();

  /* CASO 1 · llega un enlace para ir a comprar */
  if (url.modo === 'comprador' && traeAlgo) {
    history.replaceState(null, '', location.pathname);

    if (enCurso && enCurso.firma === url.firma) {
      /* El mismo enlace otra vez: se retoma donde estaba */
      refrescar();
      entrarComprador();
      aviso('Compra retomada');
      return;
    }

    if (enCurso) {
      /* Enlace distinto con una compra a medias. Nunca se tira
         el progreso sin preguntar. */
      refrescar();
      entrarComprador();
      abrirHoja('Ha llegado otra lista', [
        { texto: 'Empezar la lista nueva',
          nota: 'Se descarta lo marcado en la anterior',
          peligro: true,
          accion: () => {
            crearCompra(url.lista, url.libres, url.firma,
                        url.urgencias, url.nombre);
            pintarComprador();
            aviso('Lista nueva cargada');
          } },
        { texto: 'Seguir con la que tenía a medias' }
      ]);
      return;
    }

    crearCompra(url.lista, url.libres, url.firma, url.urgencias, url.nombre);
    refrescar();
    entrarComprador();
    aviso('Lista recibida');
    return;
  }

  /* CASO 2 · sin enlace pero con una compra sin terminar.
     Es cerrar la app en mitad del súper y volver a abrirla. */
  if (!traeAlgo && enCurso) {
    refrescar();
    entrarComprador();
    return;
  }

  /* CASO 3 · llega una lista para editar */
  if (traeAlgo) {
    const descartados = cargarLista(url.lista, url.libres);
    if (Object.keys(url.urgencias || {}).length) {
      estado.urgencia = { ...estado.urgencia, ...url.urgencias };
    }
    history.replaceState(null, '', location.pathname);
    refrescar();
    ir('resumen');
    aviso(descartados
      ? `Lista recibida · ${descartados} sin reconocer`
      : 'Lista recibida');
    return;
  }

  /* CASO 4 · arranque normal */
  refrescar();
  marcarPendientes();
  marcarDieta();
  ir('hoy');                  // la pantalla de inicio es «Qué toca hoy»
  mostrarBienvenidaSiToca();  // solo si la app está sin estrenar
  revisarRecordatorios();
}

/* ---------- recordatorios ---------- */

function revisarRecordatorios() {
  if (estadoPermiso() !== 'granted') return;

  programar();

  /* Red de seguridad de las notificaciones locales: si el móvil
     descargó la app justo cuando tocaba el aviso, se recupera al
     volver a abrirla. */
  const perdidos = avisosPerdidos();
  if (!perdidos.length) return;

  const r = perdidos[0].recordatorio;
  if (r.tipo === 'cocinar') {
    abrirHoja(r.texto, [
      { texto: 'Ver qué toca hoy', accion: () => ir('hoy') },
      { texto: 'Ahora no' }
    ]);
    return;
  }
  abrirHoja(r.texto, [
    { texto: 'Ir a comprar',
      nota: `${totalArticulos()} cosas en la lista`,
      accion: () => document.dispatchEvent(new CustomEvent('ver-como-comprador')) },
    { texto: 'Ver la lista primero', accion: () => ir('resumen') },
    { texto: 'Ahora no' }
  ]);
}

/* El service worker avisa cuando se toca una notificación */
navigator.serviceWorker?.addEventListener?.('message', e => {
  if (e.data?.tipo === 'abrir-hoy') { ir('hoy'); return; }
  if (e.data?.tipo === 'abrir-comprador') {
    document.dispatchEvent(new CustomEvent('ver-como-comprador'));
  }
});

arrancar();

/* Le dice a la red de seguridad del <head> que todo ha ido bien */
window.dispatchEvent(new Event('lista-lista'));

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
