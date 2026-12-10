// TARSIS — interfaz: consola, historial de órdenes, autocompletado y paneles.
(() => {
  'use strict';

  const { crearJuego, FINALES } = window.Tarsis;
  const juego = crearJuego();
  const $ = (id) => document.getElementById(id);
  const log = $('log');
  const entrada = $('entrada');
  const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

  const CLAVE_FINALES = 'tarsis.finales';
  const finales = new Set(leerFinales());
  const NOMBRES = {
    ESCOTILLA: 'Escotilla', PASILLO: 'Pasillo central', MEDICA: 'Sala médica', MANTENIMIENTO: 'Mantenimiento',
    MAQUINAS: 'Máquinas', CONTROL: 'Control', COMPUTO: 'Cómputo',
  };

  let ocupado = false;
  const historial = [];
  let posHistorial = 0;

  function leerFinales() {
    try { return JSON.parse(localStorage.getItem(CLAVE_FINALES)) || []; } catch { return []; }
  }

  /* ── Salida ── */

  function linea({ texto, tipo }) {
    const el = document.createElement('div');
    el.className = `l l-${tipo}`;
    el.textContent = tipo === 'vacia' ? ' ' : texto;
    log.append(el);
    log.scrollTop = log.scrollHeight;
  }

  // Los bloques con espera crean pausas dramáticas; las líneas aparecen una a una.
  async function mostrar(bloques) {
    ocupado = true;
    $('pantalla').setAttribute('aria-busy', 'true');
    for (const b of bloques) {
      if (b.espera) {
        if (!reducido) await esperar(b.espera);
        if (b.lineas.length) linea({ texto: '', tipo: 'vacia' });
      }
      for (const l of b.lineas) {
        linea(l);
        if (!reducido && l.tipo !== 'vacia') await esperar(16);
      }
    }
    ocupado = false;
    $('pantalla').removeAttribute('aria-busy');
    actualizar();
  }

  function ordenar(texto) {
    if (ocupado || !texto.trim()) return;
    historial.push(texto);
    posHistorial = historial.length;
    const bloques = juego.procesar(texto);
    // Cada orden limpia la consola: solo queda a la vista su resultado.
    // Al volver a la portada no se repite la orden: se ve la pantalla de inicio tal cual.
    log.replaceChildren();
    if (!bloques.some((b) => b.lineas.some((l) => l.tipo === 'logo'))) linea({ texto: `> ${texto.toUpperCase()}`, tipo: 'eco' });
    mostrar(bloques);
  }

  /* ── Paneles ── */

  // El bloque de estado solo muestra lo que el personaje sabe en cada momento de la historia.
  // Tono del indicador: ok (verde), info (azul), mal (rojo) o neutro (gris).
  function instrumento(e) {
    const s = e.sistemas;
    const tono = (v) => ({ activos: 'ok', acoplada: 'ok', 'operativo': 'ok', reabastecido: 'ok', automática: 'info',
      disponible: 'info', cortadas: 'mal', perdida: 'mal', destruido: 'mal' }[v] || 'neutro');
    const filas = (o) => Object.entries(o).map(([k, v]) => [k, v, tono(v)]);
    switch (e.fase) {
      case 'inicio':
        return { titulo: 'Operador', meta: 'OPR-2217', filas: filas({ Misión: 'revisión', Destino: 'Tarsis', Visita: 'n.º 5', Traje: 'operativo' }) };
      case 'llegada':
        return { titulo: 'Tarsis', meta: 'visita n.º 5', filas: filas({ Estación: 'automática', 'Soporte vital': s.soporte, Nave: s.nave, Traje: 'operativo' }) };
      case 'emergencia':
      case 'herido':
        return { titulo: 'Oxígeno', meta: `${e.o2} min`, celdas: true,
          filas: filas({ Comunicaciones: s.comms, Drones: s.drones, 'Soporte vital': s.soporte, Nave: s.nave }) };
      case 'despierto':
        return { titulo: 'Traje', meta: 'reabastecido', filas: filas({ Drones: s.drones, 'Soporte vital': s.soporte, Nave: s.nave }) };
      default:
        return { titulo: 'Misión', meta: 'terminada', filas: filas({ Pistas: `${e.pistas} de ${e.totalPistas}`, Drones: s.drones, Nave: s.nave }) };
    }
  }

  function actualizar() {
    const e = juego.estado();

    $('mapa-sala').textContent = e.fase === 'inicio' ? 'En aproximación' : NOMBRES[e.sala] || '—';
    $('mapa').dataset.fase = e.fase;
    $('mapa').setAttribute('aria-label', e.fase === 'inicio' ? 'Tu nave en aproximación a Tarsis' : 'Plano de Tarsis');
    // La nave en aproximación es animación SMIL: se pausa si se pidió reducir movimiento.
    if (reducido) $('plano').pauseAnimations();
    // En la aproximación no hay sala actual: aún no has entrado.
    document.querySelectorAll('.plano2d [data-sala]').forEach((g) => {
      g.classList.toggle('aqui', e.fase !== 'inicio' && g.dataset.sala === e.sala);
      g.classList.toggle('contigua', e.fase !== 'inicio' && e.salidas.includes(g.dataset.sala));
    });
    // Pistas: una luz por pista, encendida al descubrirla.
    $('pistas').setAttribute('aria-label', `${e.pistas} de ${e.totalPistas} pistas`);
    $('pistas').innerHTML = Array.from({ length: e.totalPistas }, (_, i) =>
      `<i class="${i < e.pistas ? 'on' : ''}"></i>`).join('');

    const nivel = e.o2 === null ? '' : e.o2 <= 5 ? 'critico' : e.o2 <= 10 ? 'bajo' : '';
    const ins = instrumento(e);
    $('estado-titulo').textContent = ins.titulo;
    $('o2-cifra').textContent = ins.meta;
    $('o2-cifra').dataset.nivel = ins.celdas ? nivel : '';
    $('o2').dataset.nivel = nivel;
    $('o2').hidden = !ins.celdas;
    // Una celda por minuto de oxígeno: se apagan a medida que se gastan.
    $('o2').innerHTML = ins.celdas
      ? Array.from({ length: e.o2Max }, (_, i) => `<i class="${i < e.o2 ? 'on' : ''}"></i>`).join('')
      : '';
    $('sistemas').innerHTML = ins.filas
      .map(([k, v, t]) => `<li data-tono="${t}"><span>${k}</span><b>${v}</b></li>`).join('');

    $('objetivo').textContent = e.objetivo;


    if (e.final && !finales.has(e.final)) {
      finales.add(e.final);
      try { localStorage.setItem(CLAVE_FINALES, JSON.stringify([...finales])); } catch { /* modo privado */ }
    }
    const claves = Object.keys(FINALES);
    $('finales-cuenta').textContent = `${finales.size}/${claves.length}`;
    // Descubiertos con su nombre; los pendientes, solo como rombos.
    $('finales').innerHTML = [
      ...claves.filter((k) => finales.has(k)).map((k) => `<li class="hecho">${FINALES[k]}</li>`),
      ...claves.filter((k) => !finales.has(k)).map(() => '<li aria-label="Final sin descubrir"></li>'),
    ].join('');
  }

  /* ── Entrada ── */

  $('forma').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const v = entrada.value;
    entrada.value = '';
    ordenar(v);
  });

  entrada.addEventListener('keydown', (ev) => {
    if (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') {
      ev.preventDefault();
      posHistorial = Math.max(0, Math.min(historial.length, posHistorial + (ev.key === 'ArrowUp' ? -1 : 1)));
      entrada.value = historial[posHistorial] ?? '';
      return;
    }
    if (ev.key === 'Tab') {
      // Autocompleta la última palabra con el vocabulario del juego.
      const partes = entrada.value.split(' ');
      const ultima = partes.pop().toUpperCase();
      if (!ultima) return;
      const opcion = juego.vocabulario().filter((w) => w.startsWith(ultima)).sort((a, b) => a.length - b.length)[0];
      ev.preventDefault();
      if (opcion) entrada.value = [...partes, opcion].join(' ') + ' ';
    }
  });

  // Un clic en la consola devuelve el foco al campo, salvo que se esté seleccionando texto.
  $('pantalla').addEventListener('click', () => {
    if (!getSelection().toString()) entrada.focus();
  });

  mostrar(juego.bienvenida());
  actualizar();
  entrada.focus();
})();
