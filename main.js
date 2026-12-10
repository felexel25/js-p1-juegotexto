// TARSIS — JUEGO DE TEXTO
// Felix Llerena — 2024

// ═══════════════════════════════════════════
// VARIABLES DEL SISTEMA
// ═══════════════════════════════════════════

let estadoPrograma = "PRE-JUEGO"; // PRE-JUEGO | JUEGO | POST-JUEGO | GAME-OVER
let textoEntrada   = "";
let cadenaTemporal = "";

let elLineas, elTextoEntrada, elEstadoTraje;
let elSistemas, elObjetivos, elScanCounter;
let scanCount = 0;

// ═══════════════════════════════════════════
// VARIABLES DEL JUEGO
// ═══════════════════════════════════════════

let posicion    = "???";
let movimientos = 0;
let sala        = "";

// Oxígeno — se reduce por comandos, no por tiempo
let oxigeno            = 30;
let comandosParaO2     = 0;
const COMANDOS_POR_MIN = 3; // cada 3 comandos = -1 min de oxígeno
let oxigenoActivo      = false;

// Timer para despertar (ticks)
let ticksInconsciente  = 0;
const TICKS_DESPERTAR  = 1500; // ~90 segundos reales

// Flags narrativos
const f = {
  sistemaModificado:   false,
  mensajeRecibido:     false,
  naveRobada:          false,
  camarasRevisadas:    false,
  computadoraVista:    false,
  comunicacionesVistas:false,
  registroRevisado:    false,
  maquinasVisitadas:   false,
  sistemaDrones:       false,
  señalEnviada:        false,
  soporteActivado:     false,
  explosion:           false,
  inconsciente:        false,
  despierto:           false,
  misionTerminada:     false,
  esperandoConfirm:    null,
};

// ═══════════════════════════════════════════
// MAPA
// ═══════════════════════════════════════════

const CONEXIONES = {
  "ESCOTILLA":           ["PASILLO-CENTRAL"],
  "PASILLO-CENTRAL":     ["ESCOTILLA", "SALA-MANTENIMIENTO", "SALA-CONTROL", "SALA-MEDICA"],
  "SALA-MANTENIMIENTO":  ["PASILLO-CENTRAL", "SALA-MAQUINAS"],
  "SALA-MAQUINAS":       ["SALA-MANTENIMIENTO"],
  "SALA-CONTROL":        ["PASILLO-CENTRAL", "SALA-COMPUTO"],
  "SALA-COMPUTO":        ["SALA-CONTROL"],
  "SALA-MEDICA":         ["PASILLO-CENTRAL"],
};

const NOMBRES_SALA = {
  "ESCOTILLA":           "Escotilla de Acceso",
  "PASILLO-CENTRAL":     "Pasillo Central",
  "SALA-MANTENIMIENTO":  "Sala de Mantenimiento",
  "SALA-MAQUINAS":       "Sala de Máquinas",
  "SALA-CONTROL":        "Sala de Control",
  "SALA-COMPUTO":        "Sala de Cómputo",
  "SALA-MEDICA":         "Sala Médica",
};

const ALIAS_SALA = {
  "ESCOTILLA":        "ESCOTILLA",
  "ACCESO":           "ESCOTILLA",
  "PASILLO":          "PASILLO-CENTRAL",
  "CENTRAL":          "PASILLO-CENTRAL",
  "MANTENIMIENTO":    "SALA-MANTENIMIENTO",
  "MAQUINAS":         "SALA-MAQUINAS",
  "MÁQUINAS":         "SALA-MAQUINAS",
  "MAQUINA":          "SALA-MAQUINAS",
  "PROPULSION":       "SALA-MAQUINAS",
  "CONTROL":          "SALA-CONTROL",
  "COMPUTO":          "SALA-COMPUTO",
  "COMPUTADORAS":     "SALA-COMPUTO",
  "MEDICA":           "SALA-MEDICA",
  "MÉDICA":           "SALA-MEDICA",
};

// ═══════════════════════════════════════════
// INIT
// ═══════════════════════════════════════════

document.addEventListener("DOMContentLoaded", () => {
  elLineas       = document.getElementById("lineas");
  elTextoEntrada = document.getElementById("texto-entrada");
  elEstadoTraje  = document.getElementById("estado-traje");
  elSistemas     = document.getElementById("panel-sistemas");
  elObjetivos    = document.getElementById("panel-objetivos");
  elScanCounter  = document.getElementById("scan-counter");

  document.addEventListener("keydown", manejarTeclado);
  mostrarBienvenida();
  actualizarPaneles();
  setInterval(tick, 60);
  setInterval(() => {
    scanCount++;
    if (elScanCounter) elScanCounter.textContent = String(scanCount).padStart(6, "0");
  }, 100);
  setInterval(actualizarPaneles, 600);
});

// ═══════════════════════════════════════════
// TECLADO
// ═══════════════════════════════════════════

function manejarTeclado(e) {
  if (e.ctrlKey || e.altKey || e.metaKey) return;

  if (e.key === "Enter") {
    e.preventDefault();
    const cmd = textoEntrada.trim();
    if (cmd === "") return;

    movimientos++;
    limpiarPantalla();
    agregarLinea("> " + cmd, "input");
    agregarLinea("", "vacia");
    procesarComando(cmd.toUpperCase());
    contarO2PorComando();
    cadenaTemporal = textoEntrada;
    textoEntrada = "";
    actualizarEntrada();
    return;
  }

  if (e.key === "Backspace") {
    e.preventDefault();
    textoEntrada = textoEntrada.slice(0, -1);
    actualizarEntrada();
    return;
  }

  if (e.key === "ArrowUp" || e.key === "ArrowRight") {
    e.preventDefault();
    textoEntrada = cadenaTemporal;
    actualizarEntrada();
    return;
  }

  if (e.key.length === 1 && textoEntrada.length < 40) {
    textoEntrada += e.key.toUpperCase();
    actualizarEntrada();
  }
}

function actualizarEntrada() {
  elTextoEntrada.textContent = textoEntrada;
}

// ═══════════════════════════════════════════
// OXÍGENO POR COMANDOS
// ═══════════════════════════════════════════

function contarO2PorComando() {
  if (!oxigenoActivo || f.inconsciente || f.despierto || estadoPrograma !== "JUEGO") return;

  comandosParaO2++;
  if (comandosParaO2 >= COMANDOS_POR_MIN) {
    comandosParaO2 = 0;
    oxigeno = Math.max(0, oxigeno - 1);
    actualizarEstado();
    if (oxigeno === 0) {
      setTimeout(gameOver, 100);
    }
  }
}

// ═══════════════════════════════════════════
// TICK — solo para el timer de despertar
// ═══════════════════════════════════════════

function tick() {
  if (f.inconsciente && !f.despierto) {
    ticksInconsciente++;
    if (ticksInconsciente >= TICKS_DESPERTAR) {
      ticksInconsciente = 0;
      eventoDespertar();
    }
  }
}

// ═══════════════════════════════════════════
// HUD
// ═══════════════════════════════════════════

function actualizarEstado() {
  const o2txt = oxigenoActivo ? `O₂: ${oxigeno} MIN` : "O₂: --";
  let modo = "STAND-BY";
  if (estadoPrograma === "JUEGO") {
    if (f.misionTerminada)       modo = "POST-MISIÓN";
    else if (f.inconsciente)     modo = "INCAPACITADO";
    else if (f.explosion)        modo = "CRÍTICO";
    else if (f.señalEnviada)     modo = "RESCATE ACTIVO";
    else if (f.mensajeRecibido)  modo = "EMERGENCIA";
    else                         modo = "OPERADOR";
  } else if (estadoPrograma === "GAME-OVER") {
    modo = "SISTEMA CAÍDO";
  }
  elEstadoTraje.textContent = `${o2txt} | MOV: ${movimientos} | MODO: ${modo}`;
  elEstadoTraje.classList.remove("advertencia", "peligro");
  if (estadoPrograma === "GAME-OVER" || (oxigenoActivo && oxigeno <= 5))
    elEstadoTraje.classList.add("peligro");
  else if (oxigenoActivo && oxigeno <= 15)
    elEstadoTraje.classList.add("advertencia");
}

// ═══════════════════════════════════════════
// PANTALLA
// ═══════════════════════════════════════════

function limpiarPantalla() {
  elLineas.innerHTML = "";
}

function agregarLinea(texto, tipo = "normal") {
  const div = document.createElement("div");
  div.className = `linea linea-${tipo}`;
  div.textContent = tipo === "vacia" ? "\u00a0" : texto;
  elLineas.appendChild(div);
}

function agregarSep() {
  agregarLinea("────────────────────────────────────────────────────", "separador");
}

function agregarSepDoble() {
  agregarLinea("════════════════════════════════════════════════════", "separador");
}

// ═══════════════════════════════════════════
// PANTALLA DE INICIO — sin repetir título
// ═══════════════════════════════════════════

function mostrarBienvenida() {
  limpiarPantalla();
  agregarLinea("[SYS] Inicializando protocolo de acceso...", "dim");
  agregarLinea("[SYS] Verificando credenciales de operador... OK", "dim");
  agregarLinea("[SYS] Cargando perfil de misión...", "dim");
  agregarLinea("", "vacia");
  agregarLinea("[MISIÓN] Revisión de parámetros — Visita #5", "sistema");
  agregarLinea("[DEST]   Estación Tarsis · Sector Ceres-Marte · UA: 1.8", "sistema");
  agregarLinea("[OPER]   [CLASIFICADO]", "sistema");
  agregarLinea("[ESTADO] LISTO", "sistema");
  agregarLinea("", "vacia");
  agregarSep();
  agregarLinea("", "vacia");
  agregarLinea("  Escribe JUGAR para iniciar la misión.", "normal");
  agregarLinea("  Escribe AYUDA  para ver los comandos.", "normal");
  agregarLinea("", "vacia");
}

// ═══════════════════════════════════════════
// PROCESADOR DE COMANDOS
// ═══════════════════════════════════════════

function procesarComando(cmd) {
  const partes  = cmd.split(" ");
  const primero = partes[0];
  const resto   = partes.slice(1).join(" ");

  // — Confirmaciones pendientes —
  if (f.esperandoConfirm) {
    manejarConfirmacion(cmd);
    return;
  }

  // — Inconsciente —
  if (f.inconsciente && !f.despierto) {
    agregarLinea("...", "dim");
    agregarLinea("", "vacia");
    agregarLinea("El tiempo no existe.", "dim");
    return;
  }

  // — Comandos siempre disponibles —
  if (cmd === "JUGAR" || cmd === "JUEGO" || cmd === "INICIO") { cmdJugar(); return; }
  if (cmd === "AYUDA" || cmd === "HELP" || cmd === "?")        { cmdAyuda(); return; }
  if (primero === "SALIR")                                      { cmdSalir(); return; }

  // — Solo en JUEGO —
  if (estadoPrograma !== "JUEGO") {
    agregarLinea("[SYS] Sin misión activa. Escribe JUGAR.", "sistema");
    return;
  }

  if (cmd === "MIRAR" || cmd === "VER" || cmd === "OBSERVAR" || cmd === "L")    { cmdMirar(); return; }
  if (primero === "IR" || primero === "MOVER" || primero === "CAMINAR")          { cmdIr(resto); return; }
  if (primero === "EXAMINAR" || primero === "INSPECCIONAR" || primero === "EX")  { cmdExaminar(resto); return; }
  if (primero === "USAR" || primero === "ACTIVAR")                               { cmdUsarActivar(primero, resto); return; }
  if (primero === "BUSCAR" || cmd === "BUSCAR")                                  { cmdBuscar(); return; }
  if (primero === "PENSAR" || cmd === "PENSAR" || cmd === "REFLEXIONAR")         { cmdPensar(); return; }

  if (cmd === "REVISAR TRAJE" || cmd === "TRAJE" || cmd === "INVENTARIO" ||
      cmd === "REVISAR" || cmd === "STATUS")                                     { cmdRevisarTraje(); return; }

  if (cmd === "ENVIAR SEÑAL" || cmd === "SEÑAL" || cmd === "EMERGENCIA" || cmd === "SOS") {
    cmdEnviarSenial(); return;
  }
  if (cmd === "GRABAR" || cmd === "GRABAR MENSAJE") { cmdGrabar(); return; }

  // Alias extras
  if (cmd === "NORTE" || cmd === "N") { cmdIr("PASILLO"); return; }
  if (cmd === "VOLVER")               { cmdIr(salaAnterior()); return; }

  agregarLinea("[SYS] Comando no reconocido.", "dim");
  agregarLinea("Escribe AYUDA para ver la lista de comandos.", "dim");
}

function manejarConfirmacion(cmd) {
  const c = f.esperandoConfirm;
  if (cmd === "SI") {
    f.esperandoConfirm = null;
    if (c === "soporte") { activarSoporteVital(); return; }
    if (c === "salir")   { resetearJuego(); return; }
    if (c === "grabar")  { grabarMensajeFinal(); return; }
  }
  if (cmd === "NO") {
    f.esperandoConfirm = null;
    if (c === "soporte") { agregarLinea("Retiras la mano del panel. La duda sigue ahí.", "normal"); return; }
    if (c === "salir")   { agregarLinea("Sigues en la estación.", "normal"); return; }
    if (c === "grabar")  { agregarLinea("Cancelas la grabación. Quizás después.", "normal"); return; }
  }
  agregarLinea("Responde SI o NO.", "advertencia");
}

function salaAnterior() {
  const conexiones = CONEXIONES[sala] || [];
  return conexiones[0] ? ALIAS_SALA[NOMBRES_SALA[conexiones[0]]] || conexiones[0] : "";
}

// ═══════════════════════════════════════════
// COMANDO: JUGAR
// ═══════════════════════════════════════════

function cmdJugar() {
  if (estadoPrograma === "JUEGO") {
    agregarLinea("[SYS] Misión en curso.", "sistema");
    return;
  }
  estadoPrograma = "JUEGO";
  sala = "ESCOTILLA";
  posicion = NOMBRES_SALA[sala];
  actualizarEstado();

  agregarLinea("[MISIÓN INICIADA]", "sistema");
  agregarSep();
  agregarLinea("", "vacia");
  agregarLinea("Llegas a Tarsis por quinta vez.", "normal");
  agregarLinea("La estructura se recorta contra el vacío, sus dos anillos", "normal");
  agregarLinea("captan la luz solar con el mismo efecto hipnotizante de siempre.", "normal");
  agregarLinea("", "vacia");
  agregarLinea("El protocolo de enganche tarda siete minutos.", "normal");
  agregarLinea("Cuando la escotilla se abre, ajustas el traje y entras.", "normal");
  agregarLinea("", "vacia");
  agregarLinea("Algo está mal.", "advertencia");
  agregarLinea("Hay polvo en las instalaciones.", "advertencia");
  agregarLinea("Tarsis es totalmente automatizada. No debería haber polvo.", "advertencia");
  agregarLinea("", "vacia");
  agregarLinea("Escribe MIRAR para observar tu entorno.", "dim");
}

// ═══════════════════════════════════════════
// COMANDO: AYUDA
// ═══════════════════════════════════════════

function cmdAyuda() {
  agregarLinea("[SYS] MANUAL DE OPERADOR — COMANDOS DISPONIBLES", "sistema");
  agregarSep();
  agregarLinea("", "vacia");
  agregarLinea("  MIRAR / VER          Observar la sala actual", "normal");
  agregarLinea("  IR [sala]            Moverse a otra sala", "normal");
  agregarLinea("  EXAMINAR [objeto]    Inspeccionar algo en detalle", "normal");
  agregarLinea("  BUSCAR               Buscar en la sala actual", "normal");
  agregarLinea("  USAR [objeto]        Interactuar con un elemento", "normal");
  agregarLinea("  ACTIVAR [sistema]    Activar un sistema", "normal");
  agregarLinea("  PENSAR               Reflexionar sobre la situación", "normal");
  agregarLinea("  REVISAR TRAJE        Estado del traje y registro", "normal");
  agregarLinea("  ENVIAR SEÑAL         Transmitir señal de emergencia", "normal");
  agregarLinea("  GRABAR               Grabar mensaje de misión", "normal");
  agregarLinea("  SALIR                Abandonar la partida", "normal");
  agregarLinea("", "vacia");
  agregarLinea("[SYS] SALAS:", "sistema");
  agregarLinea("  ESCOTILLA · PASILLO · MANTENIMIENTO · MAQUINAS", "dim");
  agregarLinea("  CONTROL · COMPUTO · MEDICA", "dim");
  agregarLinea("", "vacia");
}

// ═══════════════════════════════════════════
// COMANDO: SALIR
// ═══════════════════════════════════════════

function cmdSalir() {
  if (estadoPrograma !== "JUEGO") { resetearJuego(); return; }
  agregarLinea("¿Abandonar la misión? Perderás el progreso. (SI / NO)", "advertencia");
  f.esperandoConfirm = "salir";
}

// ═══════════════════════════════════════════
// COMANDO: MIRAR
// ═══════════════════════════════════════════

function cmdMirar() {
  switch (sala) {

    case "ESCOTILLA":
      agregarLinea("— Escotilla de Acceso —", "sistema");
      agregarSep();
      agregarLinea("", "vacia");
      agregarLinea("El túnel de conexión está iluminado con luces tenues.", "normal");
      agregarLinea("El módulo de enganche de tu nave está asegurado al acoplador.", "normal");
      agregarLinea("A través del visor puedes ver los anillos de la estación girar.", "normal");
      agregarLinea("La puerta interna conduce al pasillo central.", "normal");
      agregarLinea("", "vacia");
      agregarLinea("  [ IR PASILLO ] para avanzar hacia la estación.", "dim");
      break;

    case "PASILLO-CENTRAL":
      agregarLinea("— Pasillo Central —", "sistema");
      agregarSep();
      agregarLinea("", "vacia");
      agregarLinea("La columna vertebral de Tarsis.", "normal");
      agregarLinea("Iluminación de emergencia: amarilla, tenue.", "advertencia");
      if (!f.sistemaModificado) {
        agregarLinea("El polvo es visible en el suelo y en los paneles laterales.", "advertencia");
        agregarLinea("No debería estar aquí.", "advertencia");
      } else {
        agregarLinea("El polvo en el suelo tiene pisadas. Alguien estuvo aquí.", "advertencia");
      }
      agregarLinea("", "vacia");
      agregarLinea("  Al NORTE: Sala de Control · Sala de Cómputo.", "dim");
      agregarLinea("  Al SUR:   Sala de Mantenimiento · Sala Médica.", "dim");
      agregarLinea("  Al ESTE:  Escotilla de Acceso.", "dim");
      agregarLinea("", "vacia");
      agregarLinea("  [ IR MANTENIMIENTO ] [ IR CONTROL ] [ IR MEDICA ] [ IR ESCOTILLA ]", "dim");
      break;

    case "SALA-MANTENIMIENTO":
      if (!f.sistemaModificado) {
        agregarLinea("— Sala de Mantenimiento [ALERTA] —", "advertencia");
        agregarSep();
        agregarLinea("", "vacia");
        agregarLinea("La sala se ilumina en amarillo al entrar. Signo de advertencia.", "advertencia");
        agregarLinea("Las pantallas de diagnóstico están APAGADAS.", "advertencia");
        agregarLinea("", "vacia");
        agregarLinea("Intentas reiniciar el sistema de diagnóstico.", "normal");
        agregarLinea("Tu traje recibe un error inmediato:", "normal");
        agregarLinea("", "vacia");
        agregarLinea("  > Sistema interno:  DESCONECTADO", "peligro");
        agregarLinea("  > Sistema externo:  MODIFICADO", "peligro");
        agregarLinea("  > Diagnóstico:      NO DISPONIBLE", "peligro");
        agregarLinea("", "vacia");
        agregarLinea("No puedes saber qué modificaciones se hicieron.", "normal");
        agregarLinea("Alguien intervino los sistemas físicamente.", "advertencia");
        f.sistemaModificado = true;
      } else {
        agregarLinea("— Sala de Mantenimiento —", "sistema");
        agregarSep();
        agregarLinea("", "vacia");
        agregarLinea("Las pantallas siguen apagadas.", "advertencia");
        agregarLinea("El sistema externo marca: MODIFICADO.", "advertencia");
        if (f.sistemaDrones) {
          agregarLinea("", "vacia");
          agregarLinea("El subsistema de drones sigue activo.", "sistema");
          if (!f.señalEnviada) agregarLinea("  [ ENVIAR SEÑAL ] para transmitir la emergencia.", "dim");
          else                 agregarLinea("Señal enviada. El equipo de rescate está en camino.", "normal");
        } else if (f.mensajeRecibido) {
          agregarLinea("", "vacia");
          agregarLinea("Cables del sistema desconectados físicamente.", "normal");
          agregarLinea("  [ EXAMINAR CABLES ] · [ BUSCAR ] · [ IR MAQUINAS ]", "dim");
        }
      }
      break;

    case "SALA-MAQUINAS":
      agregarLinea("— Sala de Máquinas —", "sistema");
      agregarSep();
      agregarLinea("", "vacia");
      if (!f.maquinasVisitadas) {
        agregarLinea("La sala de propulsión y sistemas auxiliares.", "normal");
        agregarLinea("El generador principal zumba suavemente.", "normal");
        agregarLinea("Un gran panel ocupa la pared norte: propulsión y energía.", "normal");
        agregarLinea("", "vacia");
        agregarLinea("Algo llama tu atención.", "advertencia");
        agregarLinea("Hay un panel secundario que no corresponde al sistema de propulsión.", "advertencia");
        agregarLinea("Está cubierto con el logo de la compañía.", "normal");
        agregarLinea("Un indicador parpadea: ACCESO NIVEL 1 REQUERIDO.", "dim");
        agregarLinea("", "vacia");
        agregarLinea("  [ EXAMINAR PANEL ] para inspeccionarlo.", "dim");
        f.maquinasVisitadas = true;
      } else {
        agregarLinea("La sala de propulsión. El generador zumba.", "normal");
        if (!f.sistemaDrones) {
          agregarLinea("El panel secundario sigue parpadeando.", "advertencia");
          agregarLinea("  [ USAR PANEL ] o [ ACTIVAR DRONES ] para activarlo.", "dim");
        } else {
          agregarLinea("El subsistema de drones está activo desde este panel.", "sistema");
          if (!f.señalEnviada) agregarLinea("  [ ENVIAR SEÑAL ] para transmitir.", "dim");
        }
      }
      break;

    case "SALA-CONTROL":
      if (!f.mensajeRecibido) {
        agregarLinea("— Sala de Control —", "sistema");
        agregarSep();
        agregarLinea("", "vacia");
        agregarLinea("Docenas de pantallas. Solo una está encendida.", "normal");
        agregarLinea("La única luz en la sala.", "normal");
        agregarLinea("Te acercas para leer qué muestra...", "normal");
        agregarLinea("", "vacia");
        eventoMensajeAudio();
      } else {
        agregarLinea("— Sala de Control —", "sistema");
        agregarSep();
        agregarLinea("", "vacia");
        agregarLinea("Las pantallas muestran parámetros operacionales.", "normal");
        if (!f.camarasRevisadas) {
          agregarLinea("Una transmite cámaras en tiempo real.", "normal");
          agregarLinea("  [ EXAMINAR PANTALLAS ] para revisar las cámaras.", "dim");
        } else {
          agregarLinea("Las cámaras muestran la estación en tiempo real.", "normal");
        }
        if (!f.comunicacionesVistas) {
          agregarLinea("  [ EXAMINAR COMUNICACIONES ] para revisar el estado de comms.", "dim");
        } else {
          agregarLinea("Todas las comunicaciones externas: DESHABILITADAS.", "peligro");
        }
        if (f.señalEnviada && !f.soporteActivado) {
          agregarLinea("", "vacia");
          agregarLinea("El panel de soporte vital de emergencia está aquí.", "advertencia");
          agregarLinea("  [ USAR PANEL ] o [ ACTIVAR SOPORTE ]", "dim");
        }
        if (f.soporteActivado) {
          agregarLinea("", "vacia");
          agregarLinea("Los controles están destruidos por la explosión.", "peligro");
        }
      }
      break;

    case "SALA-COMPUTO":
      agregarLinea("— Sala de Cómputo —", "sistema");
      agregarSep();
      agregarLinea("", "vacia");
      agregarLinea("Racks de computadoras especializadas en cálculos lumínicos.", "normal");
      if (!f.computadoraVista) {
        agregarLinea("", "vacia");
        agregarLinea("Espera.", "advertencia");
        agregarLinea("Falta una computadora. Un rack está vacío.", "advertencia");
        agregarLinea("Los cables cuelgan, cortados.", "normal");
        f.computadoraVista = true;
      } else {
        agregarLinea("Un rack vacío. Los cables colgando.", "advertencia");
      }
      agregarLinea("", "vacia");
      agregarLinea("  [ EXAMINAR RACK ] · [ EXAMINAR CABLES ]", "dim");
      agregarLinea("  [ IR CONTROL ] para volver.", "dim");
      break;

    case "SALA-MEDICA":
      agregarLinea("— Sala Médica —", "sistema");
      agregarSep();
      agregarLinea("", "vacia");
      if (!f.explosion) {
        agregarLinea("La sala está en total desorden.", "advertencia");
        agregarLinea("Instrumental médico esparcido por el suelo.", "normal");
        agregarLinea("Hay marcas de quemaduras en el suelo y en los laterales.", "advertencia");
        if (f.camarasRevisadas) {
          agregarLinea("", "vacia");
          agregarLinea("Aquí fue donde él se curó. Lo viste en las grabaciones.", "normal");
        }
        agregarLinea("", "vacia");
        agregarLinea("  [ EXAMINAR QUEMADURAS ] · [ EXAMINAR SUEROS ]", "dim");
      } else if (f.inconsciente) {
        agregarLinea("...", "dim");
      } else if (f.despierto) {
        agregarLinea("La sala está ordenada. Como si nunca hubiera pasado nada.", "normal");
        agregarLinea("", "vacia");
        agregarLinea("Tus heridas están mejor de lo que deberían.", "advertencia");
        agregarLinea("Las alertas médicas del traje han cesado.", "sistema");
        agregarLinea("[TRAJE] Enlace con nave: REESTABLECIDO", "sistema");
        agregarLinea("", "vacia");
        agregarLinea("  [ IR PASILLO ] → [ IR ESCOTILLA ] para verificar.", "dim");
      }
      break;

    default:
      agregarLinea("No reconoces este lugar.", "dim");
  }
}

// ═══════════════════════════════════════════
// COMANDO: IR
// ═══════════════════════════════════════════

function cmdIr(destino) {
  if (!destino) {
    agregarLinea("'¿Ir a dónde?' Indica una sala.", "dim");
    agregarLinea("  PASILLO · MANTENIMIENTO · MAQUINAS · CONTROL · COMPUTO · MEDICA · ESCOTILLA", "dim");
    return;
  }

  const idDestino = ALIAS_SALA[destino];
  if (!idDestino) {
    agregarLinea("No reconoces ese lugar.", "dim");
    return;
  }

  const conexiones = CONEXIONES[sala] || [];
  if (!conexiones.includes(idDestino)) {
    agregarLinea("No puedes ir allí directamente desde aquí.", "dim");
    const posibles = conexiones.map(c => NOMBRES_SALA[c]).join(", ");
    if (posibles) agregarLinea(`Desde aquí puedes ir a: ${posibles}.`, "dim");
    return;
  }

  if (f.inconsciente && !f.despierto) {
    agregarLinea("...", "dim");
    return;
  }

  sala = idDestino;
  posicion = NOMBRES_SALA[sala];
  actualizarEstado();

  agregarLinea("", "vacia");
  cmdMirar();

  // Trigger sala médica post-explosión
  if (f.explosion && !f.inconsciente && sala === "SALA-MEDICA") {
    setTimeout(eventoLlegarSalaMedica, 1200);
  }
}

// ═══════════════════════════════════════════
// COMANDO: EXAMINAR
// ═══════════════════════════════════════════

function cmdExaminar(objetivo) {
  if (!objetivo) {
    agregarLinea("'¿Examinar qué?' Especifica un objeto.", "dim");
    return;
  }

  // — PANTALLAS / CÁMARAS —
  if (objetivo.includes("PANTALLA") || objetivo.includes("MONITOR") ||
      objetivo.includes("CAMARA") || objetivo.includes("CÁMARA")) {
    if (sala !== "SALA-CONTROL") { agregarLinea("No hay pantallas relevantes aquí.", "dim"); return; }
    if (!f.mensajeRecibido) { eventoMensajeAudio(); return; }
    agregarLinea("— Cámaras de Tarsis —", "sistema");
    agregarSep();
    agregarLinea("", "vacia");
    agregarLinea("Golpeas el tablero. Las pantallas cambian a feed en vivo.", "normal");
    agregarLinea("", "vacia");
    agregarLinea("  CAM-1  Pasillo Central:    sin actividad.", "normal");
    agregarLinea("  CAM-2  Sala Mantenimiento: sin actividad.", "normal");
    agregarLinea("  CAM-3  Sala Médica:        [ALERTA] DESORDEN SEVERO", "advertencia");
    agregarLinea("  CAM-4  Sala de Cómputo:    [ALERTA] RACK VACÍO", "advertencia");
    agregarLinea("", "vacia");
    agregarLinea("Retrocedes la grabación de la sala médica...", "normal");
    agregarLinea("Un hombre entra. Traje con quemaduras graves.", "peligro");
    agregarLinea("Saca instrumental médico. Se cura.", "normal");
    agregarLinea("Sale. No hay imagen de hacia dónde.", "normal");
    agregarLinea("", "vacia");
    agregarLinea("Él robó tu nave.", "peligro");
    f.camarasRevisadas = true;
    f.computadoraVista = true;
    return;
  }

  // — COMUNICACIONES —
  if (objetivo.includes("COMUNICACION") || objetivo.includes("COMUNICACIÓN") ||
      objetivo.includes("COMM") || objetivo.includes("RADIO")) {
    if (sala !== "SALA-CONTROL") { agregarLinea("El panel de comunicaciones está en la sala de control.", "dim"); return; }
    if (!f.mensajeRecibido) { agregarLinea("Primero deberías revisar las pantallas.", "dim"); return; }
    agregarLinea("— Comunicaciones Externas —", "sistema");
    agregarSep();
    agregarLinea("", "vacia");
    agregarLinea("Verificas el panel de comunicaciones.", "normal");
    agregarLinea("", "vacia");
    agregarLinea("  Canal 1 (Compañía):     DESHABILITADO", "peligro");
    agregarLinea("  Canal 2 (Emergencia):   DESHABILITADO", "peligro");
    agregarLinea("  Canal 3 (Nave):         SIN SEÑAL", "peligro");
    agregarLinea("  Transmisión autónoma:   BLOQUEADA", "peligro");
    agregarLinea("", "vacia");
    agregarLinea("No es un fallo. Alguien las cortó manualmente.", "advertencia");
    agregarLinea("Ningún mensaje llegará a la compañía por estas vías.", "advertencia");
    agregarLinea("", "vacia");
    agregarLinea("Necesitas otro canal. Piensa.", "dim");
    f.comunicacionesVistas = true;
    return;
  }

  // — MENSAJE / AUDIO —
  if (objetivo.includes("MENSAJE") || objetivo.includes("AUDIO") || objetivo.includes("VOZ")) {
    if (!f.mensajeRecibido) { agregarLinea("No has recibido ningún mensaje todavía.", "dim"); return; }
    agregarLinea("— Mensaje de Audio [TRANSCRIPCIÓN] —", "sistema");
    agregarSep();
    agregarLinea("", "vacia");
    agregarLinea("  'Si estás escuchando esto, soy tú.'", "advertencia");
    agregarLinea("  'No sé cómo explicarlo.'", "advertencia");
    agregarLinea("  'Pero NO actives el soporte vital.'", "advertencia");
    agregarLinea("  'Confía en mí. Por favor.'", "advertencia");
    agregarLinea("", "vacia");
    agregarLinea("La voz es la tuya. Sin duda.", "normal");
    agregarLinea("El traje verificó el patrón vocal. Coincidencia: 100%.", "normal");
    return;
  }

  // — REGISTRO / LOG —
  if (objetivo.includes("REGISTRO") || objetivo.includes("LOG") || objetivo.includes("BITACORA") ||
      objetivo.includes("BITÁCORA")) {
    cmdRevisarTraje();
    return;
  }

  // — CABLES (mantenimiento) —
  if (objetivo.includes("CABLE")) {
    if (sala === "SALA-MANTENIMIENTO") {
      agregarLinea("— Cables del Sistema —", "sistema");
      agregarSep();
      agregarLinea("", "vacia");
      agregarLinea("Los cables del sistema interno están desconectados.", "normal");
      agregarLinea("No arrancados. Cortados. Con una herramienta.", "advertencia");
      agregarLinea("Trabajo limpio y deliberado.", "advertencia");
      agregarLinea("", "vacia");
      agregarLinea("Esto no fue un accidente.", "peligro");
      agregarLinea("Alguien sabía exactamente qué cables cortar.", "peligro");
      return;
    }
    if (sala === "SALA-COMPUTO") {
      agregarLinea("— Cables del Rack —", "sistema");
      agregarSep();
      agregarLinea("", "vacia");
      agregarLinea("Fibra óptica y alimentación.", "normal");
      agregarLinea("Cortados limpiamente. Herramienta especializada.", "advertencia");
      agregarLinea("El log del rack indica que la computadora fue removida hace", "normal");
      agregarLinea("aproximadamente 72 horas. Antes de tu llegada.", "advertencia");
      return;
    }
    agregarLinea("No hay cables relevantes aquí.", "dim");
    return;
  }

  // — RACK / COMPUTADORAS (sala cómputo) —
  if (objetivo.includes("RACK") || objetivo.includes("COMPUTADORA") || objetivo.includes("SERVIDOR")) {
    if (sala !== "SALA-COMPUTO") { agregarLinea("No hay racks aquí.", "dim"); return; }
    agregarLinea("— Rack Vacío —", "sistema");
    agregarSep();
    agregarLinea("", "vacia");
    agregarLinea("El hueco es de una computadora especializada.", "normal");
    agregarLinea("Según el etiquetado del rack:", "normal");
    agregarLinea("  UNIDAD C-04 — Cálculo de trayectorias lumínicas.", "dim");
    agregarLinea("", "vacia");
    agregarLinea("Las trayectorias lumínicas se usan para...", "normal");
    agregarLinea("...calcular la posición de una nave en el espacio.", "advertencia");
    agregarLinea("", "vacia");
    agregarLinea("Alguien no quiere que localices la tuya.", "peligro");
    return;
  }

  // — QUEMADURAS (sala médica) —
  if (objetivo.includes("QUEMADURA") || objetivo.includes("MARCA")) {
    if (sala !== "SALA-MEDICA") { agregarLinea("No hay quemaduras que examinar aquí.", "dim"); return; }
    agregarLinea("— Marcas de Quemaduras —", "sistema");
    agregarSep();
    agregarLinea("", "vacia");
    agregarLinea("Quemaduras de alta temperatura en el suelo y las paredes.", "normal");
    agregarLinea("Compatibles con una explosión de carga dirigida.", "advertencia");
    agregarLinea("", "vacia");
    agregarLinea("Este hombre no llegó a Tarsis por accidente.", "normal");
    agregarLinea("Llegó herido. Desde un enfrentamiento.", "advertencia");
    agregarLinea("Llegó con un plan.", "peligro");
    return;
  }

  // — SUEROS (sala médica) —
  if (objetivo.includes("SUERO") || objetivo.includes("MEDICINA") || objetivo.includes("ARMARIO")) {
    if (sala !== "SALA-MEDICA") { agregarLinea("No hay sueros aquí.", "dim"); return; }
    agregarLinea("— Armario Médico —", "sistema");
    agregarSep();
    agregarLinea("", "vacia");
    agregarLinea("Varios frascos de suero estándar.", "normal");
    agregarLinea("Y tres ampollas de suero acelerante.", "advertencia");
    agregarLinea("Estimulan la curación natural a cinco veces la velocidad normal.", "normal");
    agregarLinea("", "vacia");
    if (f.explosion) {
      agregarLinea("Los tomas. Toda dosis disponible.", "normal");
    } else {
      agregarLinea("Uso no recomendado sin trauma activo.", "dim");
    }
    return;
  }

  // — PANEL (máquinas) —
  if (objetivo.includes("PANEL") || objetivo.includes("SECUNDARIO")) {
    if (sala === "SALA-MAQUINAS") {
      agregarLinea("— Panel Secundario —", "sistema");
      agregarSep();
      agregarLinea("", "vacia");
      agregarLinea("No es del sistema de propulsión.", "normal");
      agregarLinea("Logo de la compañía: sello de nivel 1.", "normal");
      agregarLinea("Indicadores de estado:", "normal");
      agregarLinea("  > Energía:       NOMINAL", "normal");
      agregarLinea("  > Subsistema:    INACTIVO", "advertencia");
      agregarLinea("  > Acceso:        NIVEL 1", "dim");
      agregarLinea("", "vacia");
      agregarLinea("La política de la compañía es ocultar el sistema de defensa", "normal");
      agregarLinea("dentro del sistema de propulsión.", "normal");
      agregarLinea("Tú tienes acceso nivel 3. Los drones requieren nivel 1.", "normal");
      agregarLinea("Pero el saboteador usó nivel 3 en tu traje.", "advertencia");
      agregarLinea("No pudo acceder a esto.", "sistema");
      agregarLinea("", "vacia");
      agregarLinea("  [ USAR PANEL ] o [ ACTIVAR DRONES ] para intentarlo.", "dim");
      return;
    }
    if (sala === "SALA-MANTENIMIENTO") {
      agregarLinea("Panel de diagnóstico estándar. Apagado.", "normal");
      if (f.mensajeRecibido) agregarLinea("La sala de máquinas está al fondo. [ IR MAQUINAS ]", "dim");
      return;
    }
    if (sala === "SALA-CONTROL") {
      agregarLinea("— Panel Principal de Tarsis —", "sistema");
      agregarSep();
      agregarLinea("", "vacia");
      agregarLinea("Múltiples subsistemas visibles.", "normal");
      if (f.señalEnviada && !f.soporteActivado) {
        agregarLinea("  > SOPORTE VITAL: DISPONIBLE", "advertencia");
        agregarLinea("", "vacia");
        agregarLinea("El acceso al soporte vital de emergencia está aquí.", "normal");
        agregarLinea("Varios indicadores parpadean en el módulo.", "advertencia");
        agregarLinea("Algo en ellos no parece bien.", "advertencia");
        agregarLinea("  [ USAR PANEL ] para activar el soporte vital.", "dim");
      } else if (!f.señalEnviada) {
        agregarLinea("  > SOPORTE VITAL: DISPONIBLE", "dim");
        agregarLinea("  > COMUNICACIONES: BLOQUEADAS", "peligro");
        agregarLinea("", "vacia");
        agregarLinea("Podrías activar el soporte vital, pero aún no has enviado", "normal");
        agregarLinea("ningún aviso a la compañía.", "normal");
      }
      return;
    }
    agregarLinea("No hay un panel relevante aquí.", "dim");
    return;
  }

  // — POLVO —
  if (objetivo.includes("POLVO") || objetivo.includes("SUELO")) {
    agregarLinea("— Análisis de Residuos —", "sistema");
    agregarSep();
    agregarLinea("", "vacia");
    agregarLinea("Pasas el dedo. El traje analiza automáticamente.", "normal");
    agregarLinea("", "vacia");
    agregarLinea("  [TRAJE] Análisis: No es polvo orgánico.", "advertencia");
    agregarLinea("  [TRAJE] Compuesto: Lubricante sintético degradado.", "advertencia");
    agregarLinea("", "vacia");
    agregarLinea("Lubricante de traje espacial.", "normal");
    agregarLinea("Alguien estuvo aquí. Con un traje que tenía fugas.", "advertencia");
    return;
  }

  // — ANILLOS / VENTANA (escotilla) —
  if (objetivo.includes("ANILLO") || objetivo.includes("VENTANA") || objetivo.includes("VISOR")) {
    agregarLinea("— Vista Exterior —", "sistema");
    agregarSep();
    agregarLinea("", "vacia");
    if (sala === "ESCOTILLA") {
      agregarLinea("Los dos anillos de Tarsis giran lentamente.", "normal");
      agregarLinea("Captan la luz solar. El mismo efecto hipnotizante de siempre.", "normal");
      if (f.naveRobada) {
        agregarLinea("", "vacia");
        agregarLinea("Tu nave no está donde debería estar.", "peligro");
        agregarLinea("El módulo de enganche está vacío.", "peligro");
      }
    } else {
      agregarLinea("No tienes vista al exterior desde aquí.", "dim");
    }
    return;
  }

  agregarLinea("No encuentras nada significativo sobre eso.", "dim");
  agregarLinea("Prueba con: PANTALLAS · CABLES · RACK · QUEMADURAS · PANEL · POLVO · COMUNICACIONES", "dim");
}

// ═══════════════════════════════════════════
// COMANDO: BUSCAR
// ═══════════════════════════════════════════

function cmdBuscar() {
  agregarLinea("— Búsqueda Exhaustiva —", "sistema");
  agregarSep();
  agregarLinea("", "vacia");

  switch (sala) {
    case "ESCOTILLA":
      agregarLinea("Revisas meticulosamente el túnel de acceso.", "normal");
      agregarLinea("Nada fuera de lo ordinario aquí.", "normal");
      agregarLinea("El desorden empieza al entrar en el pasillo.", "dim");
      break;

    case "PASILLO-CENTRAL":
      agregarLinea("Examinas las paredes y el suelo.", "normal");
      agregarLinea("Las pisadas en el polvo tienen dirección.", "advertencia");
      agregarLinea("Vienen de la sala de mantenimiento y van hacia la sala médica.", "advertencia");
      agregarLinea("Después... desaparecen. Como si el rastro fuera borrado.", "advertencia");
      agregarLinea("", "vacia");
      agregarLinea("También notas: los sellos de seguridad de dos puertas", "normal");
      agregarLinea("tienen marcas de herramienta. Forzados y recolocados.", "normal");
      break;

    case "SALA-MANTENIMIENTO":
      agregarLinea("Revisas cada panel y cada rincón.", "normal");
      if (!f.maquinasVisitadas && f.mensajeRecibido) {
        agregarLinea("", "vacia");
        agregarLinea("Al fondo de la sala hay una puerta parcialmente oculta.", "advertencia");
        agregarLinea("La sala de máquinas. Normalmente no es parte del circuito estándar.", "normal");
        agregarLinea("Pero si la compañía oculta los sistemas de defensa...", "normal");
        agregarLinea("", "vacia");
        agregarLinea("  [ IR MAQUINAS ] para acceder a la sala de máquinas.", "dim");
      } else if (!f.mensajeRecibido) {
        agregarLinea("El sistema está modificado. No puedes hacer gran cosa ahora.", "normal");
        agregarLinea("Necesitas entender qué está pasando.", "dim");
      } else {
        agregarLinea("Ya conoces la sala. La sala de máquinas está al fondo.", "dim");
      }
      break;

    case "SALA-MAQUINAS":
      if (!f.sistemaDrones) {
        agregarLinea("Examinas cada rincón.", "normal");
        agregarLinea("El panel secundario tiene una ranura de identidad biométrica.", "advertencia");
        agregarLinea("Tu perfil de operador podría ser suficiente.", "normal");
        agregarLinea("El nivel 1 es interno — no externo como el traje del saboteador.", "normal");
        agregarLinea("", "vacia");
        agregarLinea("  [ USAR PANEL ] para intentarlo.", "dim");
      } else {
        agregarLinea("Ya has activado el subsistema de drones.", "normal");
      }
      break;

    case "SALA-CONTROL":
      agregarLinea("Revisas cada terminal con cuidado.", "normal");
      if (!f.comunicacionesVistas) {
        agregarLinea("El panel de comunicaciones está en el lateral izquierdo.", "advertencia");
        agregarLinea("  [ EXAMINAR COMUNICACIONES ] para verificar el estado.", "dim");
      }
      if (!f.camarasRevisadas) {
        agregarLinea("Una pantalla transmite cámaras en tiempo real.", "advertencia");
        agregarLinea("  [ EXAMINAR PANTALLAS ] para revisar las grabaciones.", "dim");
      }
      if (f.comunicacionesVistas && f.camarasRevisadas) {
        agregarLinea("Ya has revisado todo lo relevante aquí.", "dim");
        agregarLinea("La solución debe estar en otra sala.", "normal");
      }
      break;

    case "SALA-COMPUTO":
      agregarLinea("Revisas el log del sistema de la sala.", "normal");
      agregarLinea("", "vacia");
      agregarLinea("Último acceso a unidad C-04: operador externo, credencial falsa.", "advertencia");
      agregarLinea("Timestamp: 71 horas antes de tu llegada.", "advertencia");
      agregarLinea("Esto fue planeado con anticipación.", "peligro");
      break;

    case "SALA-MEDICA":
      if (!f.explosion) {
        agregarLinea("Revisas la sala cuidadosamente.", "normal");
        agregarLinea("Hay restos de antiséptico y vendaje usado en el suelo.", "normal");
        agregarLinea("Las heridas del saboteador eran graves.", "advertencia");
        agregarLinea("Sobrevivió. Actuó. Y se fue.", "normal");
        agregarLinea("", "vacia");
        agregarLinea("La camilla tiene manchas de sangre secas.", "advertencia");
      } else {
        agregarLinea("No tienes fuerzas para buscar con detalle.", "peligro");
      }
      break;

    default:
      agregarLinea("Buscas pero no encuentras nada relevante.", "dim");
  }
}

// ═══════════════════════════════════════════
// COMANDO: PENSAR
// ═══════════════════════════════════════════

function cmdPensar() {
  agregarLinea("— Reflexión —", "sistema");
  agregarSep();
  agregarLinea("", "vacia");

  if (!f.mensajeRecibido) {
    if (!f.sistemaModificado) {
      agregarLinea("El polvo no debería estar aquí.", "normal");
      agregarLinea("Tarsis es automatizada. Sin personal. Sin polvo.", "normal");
      agregarLinea("Esto viola todos los protocolos.", "advertencia");
      agregarLinea("Necesitas ir a la sala de mantenimiento.", "dim");
    } else {
      agregarLinea("El sistema externo fue modificado.", "normal");
      agregarLinea("El interno desconectado físicamente.", "normal");
      agregarLinea("Esto requirió acceso físico a la estación.", "advertencia");
      agregarLinea("Alguien estuvo aquí antes que tú.", "peligro");
      agregarLinea("La sala de control podría tener más información.", "dim");
    }
    return;
  }

  if (!f.señalEnviada) {
    if (!f.camarasRevisadas) {
      agregarLinea("Treinta minutos de oxígeno.", "peligro");
      agregarLinea("La nave robada enviaría una señal de emergencia automática...", "normal");
      agregarLinea("...pero nunca llegó. El saboteador tomó el control del traje.", "peligro");
      agregarLinea("Las comunicaciones deben estar cortadas.", "advertencia");
      agregarLinea("Necesitas entender con qué cuentas. Revisa las cámaras.", "dim");
    } else if (!f.comunicacionesVistas) {
      agregarLinea("El saboteador en las cámaras. El rack vacío.", "normal");
      agregarLinea("Alguien planeó esto con cuidado.", "normal");
      agregarLinea("Las comunicaciones deben estar intervenidas.", "advertencia");
      agregarLinea("  [ EXAMINAR COMUNICACIONES ] para confirmarlo.", "dim");
    } else {
      agregarLinea("Comunicaciones: cortadas. Canal directo: imposible.", "peligro");
      agregarLinea("", "vacia");
      agregarLinea("La compañía tiene tres sistemas de defensa:", "normal");
      agregarLinea("  Personal · Esquemáticos · Drones", "normal");
      agregarLinea("", "vacia");
      agregarLinea("Para Tarsis: personal descartado, esquemáticos dudosos.", "normal");
      agregarLinea("Drones: sistema cerrado, acceso nivel 1.", "advertencia");
      agregarLinea("El saboteador operó con nivel 3. No pudo tocar los drones.", "sistema");
      agregarLinea("", "vacia");
      agregarLinea("Los drones pueden enviar el mensaje.", "sistema");
      agregarLinea("La compañía oculta el sistema de defensa como el de propulsión.", "normal");
      agregarLinea("  [ IR MANTENIMIENTO ] → [ IR MAQUINAS ]", "dim");
    }
    return;
  }

  if (f.señalEnviada && !f.soporteActivado) {
    agregarLinea("La señal fue enviada. El rescate viene.", "normal");
    agregarLinea(`Pero el oxígeno: ${oxigeno} minutos.`, oxigeno <= 10 ? "peligro" : "advertencia");
    agregarLinea("", "vacia");
    agregarLinea("El soporte vital puede durar días.", "normal");
    agregarLinea("Pero el mensaje dijo: 'NO actives el soporte vital.'", "advertencia");
    agregarLinea("", "vacia");
    agregarLinea("¿Una trampa del saboteador? ¿O una advertencia real?", "advertencia");
    agregarLinea("La voz era la tuya. El patrón vocal: 100% coincidencia.", "normal");
    agregarLinea("", "vacia");
    agregarLinea("No puedes confiar en el soporte vital.", "advertencia");
    agregarLinea("Pero no puedes sobrevivir sin él.", "peligro");
    agregarLinea("", "vacia");
    agregarLinea("La elección es tuya.", "dim");
    return;
  }

  if (f.despierto) {
    agregarLinea("Tus heridas deberían ser mortales.", "normal");
    agregarLinea("No lo son.", "advertencia");
    agregarLinea("La nave está allí.", "normal");
    agregarLinea("El mensaje decía 'confía en mí'.", "advertencia");
    agregarLinea("", "vacia");
    agregarLinea("Ahora entiendes.", "dim");
    return;
  }

  agregarLinea("Tu mente está procesando demasiadas cosas a la vez.", "normal");
  agregarLinea("Concéntrate en lo más urgente.", "dim");
}

// ═══════════════════════════════════════════
// COMANDO: USAR / ACTIVAR
// ═══════════════════════════════════════════

function cmdUsarActivar(accion, objetivo) {
  if (!objetivo) {
    agregarLinea(`'¿${accion === "USAR" ? "Usar" : "Activar"} qué?'`, "dim");
    return;
  }

  // DRONES
  if (objetivo.includes("DRON") || objetivo.includes("DRONE") || objetivo.includes("DEFENSA")) {
    if (sala !== "SALA-MAQUINAS") { agregarLinea("El subsistema de drones está en la sala de máquinas.", "dim"); return; }
    if (!f.mensajeRecibido) { agregarLinea("No tienes razón para buscar ese sistema todavía.", "dim"); return; }
    if (f.sistemaDrones) {
      agregarLinea("El subsistema ya está activo.", "sistema");
      if (!f.señalEnviada) agregarLinea("  [ ENVIAR SEÑAL ]", "dim");
      return;
    }
    activarDrones();
    return;
  }

  // PANEL — contexto según sala
  if (objetivo.includes("PANEL") || objetivo === "") {
    if (sala === "SALA-MAQUINAS") {
      if (!f.mensajeRecibido) { agregarLinea("No tienes razón para activar este sistema todavía.", "dim"); return; }
      if (f.sistemaDrones) {
        agregarLinea("Ya está activo.", "sistema");
        if (!f.señalEnviada) agregarLinea("  [ ENVIAR SEÑAL ]", "dim");
        return;
      }
      activarDrones();
      return;
    }
    if (sala === "SALA-CONTROL") {
      if (!f.señalEnviada) {
        agregarLinea("Aún no. Primero envía un mensaje de emergencia.", "dim");
        agregarLinea("De otro modo nadie sabrá dónde estás.", "dim");
        return;
      }
      if (f.soporteActivado) {
        agregarLinea("El sistema ya fue activado. El resultado lo conoces.", "peligro");
        return;
      }
      pedirConfirmacionSoporte();
      return;
    }
  }

  // SOPORTE VITAL
  if (objetivo.includes("SOPORTE") || objetivo.includes("VITAL") ||
      objetivo.includes("OXIGENO") || objetivo.includes("OXÍGENO")) {
    if (sala !== "SALA-CONTROL") { agregarLinea("El sistema de soporte vital está en la sala de control.", "dim"); return; }
    if (!f.señalEnviada) { agregarLinea("Primero envía la señal de emergencia.", "dim"); return; }
    if (f.soporteActivado) { agregarLinea("El sistema ya fue activado. El resultado lo conoces.", "peligro"); return; }
    pedirConfirmacionSoporte();
    return;
  }

  agregarLinea("No puedes usar eso aquí de esa forma.", "dim");
}

function pedirConfirmacionSoporte() {
  agregarLinea("— Sistema de Soporte Vital de Emergencia —", "sistema");
  agregarSep();
  agregarLinea("", "vacia");
  agregarLinea("El panel responde. Acceso disponible.", "normal");
  agregarLinea("Puedes dirigir todos los recursos a esta sala.", "normal");
  agregarLinea("", "vacia");
  agregarLinea("Pero recuerdas el mensaje:", "advertencia");
  agregarLinea("  'NO actives el soporte vital. Confía en mí.'", "advertencia");
  agregarLinea("", "vacia");
  agregarLinea("¿Activar el soporte vital de emergencia? (SI / NO)", "peligro");
  f.esperandoConfirm = "soporte";
}

// ═══════════════════════════════════════════
// COMANDO: REVISAR TRAJE
// ═══════════════════════════════════════════

function cmdRevisarTraje() {
  agregarLinea("— Estado del Traje —", "sistema");
  agregarSep();
  agregarLinea("", "vacia");

  const o2txt = oxigenoActivo ? `${oxigeno} minutos` : "Nominal";
  const o2tipo = oxigeno <= 5 ? "peligro" : oxigeno <= 15 ? "advertencia" : "normal";
  agregarLinea(`  Oxígeno:      ${o2txt}`, o2tipo);

  if (f.explosion && !f.despierto) {
    agregarLinea("  Estado físico: CRÍTICO — hemorragias internas", "peligro");
    agregarLinea("  Sedante:       ACTIVO", "advertencia");
    agregarLinea("  Adrenalina:    ACTIVA", "advertencia");
  } else if (f.despierto) {
    agregarLinea("  Estado físico: Recuperado [ANOMALÍA DETECTADA]", "advertencia");
  } else {
    agregarLinea("  Estado físico: Nominal", "normal");
  }

  agregarLinea("", "vacia");
  agregarLinea("  — Registro —", "sistema");
  agregarLinea("", "vacia");

  if (!f.mensajeRecibido) {
    agregarLinea("  Última entrada: Enganche completado. Sin anomalías.", "dim");
    f.registroRevisado = true;
  } else {
    agregarLinea("  [ENTRADA] Tanque O₂ secundario: EXPULSADO", "peligro");
    agregarLinea("  [ENTRADA] Nave: DESACOPLADA — no detectada en radio", "peligro");
    agregarLinea("  [ENTRADA] Acceso externo al sistema del traje: DETECTADO", "peligro");
    agregarLinea("  [ENTRADA] Patrón vocal del mensaje — Coincidencia: 100%", "advertencia");
    agregarLinea("", "vacia");
    agregarLinea("  [TRANSCRIPCIÓN]:", "sistema");
    agregarLinea("  'Si estás escuchando esto, soy tú. No sé cómo explicarlo,", "advertencia");
    agregarLinea("   pero NO actives el soporte vital. Confía en mí. Por favor.'", "advertencia");
    f.registroRevisado = true;
  }

  if (f.señalEnviada) {
    agregarLinea("", "vacia");
    agregarLinea("  [INFO] Señal de emergencia: ENVIADA Y CONFIRMADA", "sistema");
    agregarLinea("  Equipo de rescate en tránsito hacia Tarsis.", "normal");
  }
}

// ═══════════════════════════════════════════
// COMANDO: ENVIAR SEÑAL
// ═══════════════════════════════════════════

function cmdEnviarSenial() {
  if (!f.sistemaDrones) {
    agregarLinea("[SYS] Sin subsistema de comunicaciones activo.", "peligro");
    agregarLinea("", "vacia");
    agregarLinea("Las comunicaciones estándar están bloqueadas.", "normal");
    agregarLinea("Necesitas activar el subsistema de drones primero.", "normal");
    if (sala !== "SALA-MAQUINAS") agregarLinea("  [ IR MANTENIMIENTO ] → [ IR MAQUINAS ]", "dim");
    else agregarLinea("  [ USAR PANEL ] para activar el subsistema.", "dim");
    return;
  }
  if (f.señalEnviada) {
    agregarLinea("Señal de emergencia ya enviada.", "sistema");
    agregarLinea("Confirmación recibida. El rescate está en camino.", "normal");
    return;
  }

  agregarLinea("— Transmisión de Emergencia —", "sistema");
  agregarSep();
  agregarLinea("", "vacia");
  agregarLinea("Enlazando con la red de la compañía a través de los drones...", "normal");
  agregarLinea("Transmitiendo posición, estado y código de operador...", "normal");
  agregarLinea("", "vacia");
  agregarLinea("  [COMPAÑÍA] Señal recibida.", "sistema");
  agregarLinea("  [COMPAÑÍA] Confirmando identidad... VERIFICADO.", "sistema");
  agregarLinea("  [COMPAÑÍA] Escuadrón desplegado para localizar tu nave.", "sistema");
  agregarLinea("  [COMPAÑÍA] Equipo de rescate en tránsito hacia Tarsis.", "sistema");
  agregarLinea("  [COMPAÑÍA] ETA aproximado: 26 horas.", "sistema");
  agregarLinea("", "vacia");
  agregarLinea("Sientes un alivio enorme.", "normal");
  agregarLinea(`Tu oxígeno: ${oxigeno} minutos.`, oxigeno <= 10 ? "peligro" : "advertencia");
  agregarLinea("", "vacia");
  agregarLinea("Necesitas el soporte vital para aguantar 26 horas.", "normal");
  agregarLinea("Pero el mensaje dijo que no lo actives.", "advertencia");
  agregarLinea("", "vacia");
  agregarLinea("  [ IR CONTROL ] → [ USAR PANEL ] para el soporte vital.", "dim");
  agregarLinea("  [ PENSAR ] para reflexionar sobre la situación.", "dim");

  f.señalEnviada = true;
}

// ═══════════════════════════════════════════
// COMANDO: GRABAR
// ═══════════════════════════════════════════

function cmdGrabar() {
  if (f.misionTerminada) { agregarLinea("El mensaje ya fue grabado.", "dim"); return; }

  if (sala === "ESCOTILLA" && f.despierto) {
    agregarLinea("[TRAJE] Misión terminada. ¿Desea grabar un mensaje?", "sistema");
    agregarLinea("", "vacia");
    agregarLinea("¿Grabar el mensaje? (SI / NO)", "normal");
    f.esperandoConfirm = "grabar";
  } else {
    agregarLinea("No es el momento de grabar.", "dim");
    if (f.despierto && sala !== "ESCOTILLA") {
      agregarLinea("Ve a la escotilla primero.", "dim");
    }
  }
}

// ═══════════════════════════════════════════
// EVENTOS NARRATIVOS
// ═══════════════════════════════════════════

function eventoMensajeAudio() {
  if (f.mensajeRecibido) return;

  agregarLinea("— [ALERTA DE SISTEMA] —", "peligro");
  agregarSep();
  agregarLinea("", "vacia");
  agregarLinea("La sala se ilumina en rojo.", "peligro");
  agregarLinea("Un mensaje llega al sistema de tu traje.", "peligro");
  agregarLinea("Activa el control maestro.", "normal");
  agregarLinea("Se reproduce un audio.", "normal");
  agregarLinea("", "vacia");
  agregarLinea("Al mismo tiempo...", "normal");
  agregarLinea("...uno de tus tanques de oxígeno es expulsado.", "peligro");
  agregarLinea("", "vacia");
  agregarLinea("[MENSAJE TRANSCRITO]", "sistema");
  agregarLinea("", "vacia");
  agregarLinea("  'Si estás escuchando esto, soy tú.'", "advertencia");
  agregarLinea("  'No sé cómo explicarlo.'", "advertencia");
  agregarLinea("  'Pero NO actives el soporte vital.'", "advertencia");
  agregarLinea("  'Confía en mí. Por favor.'", "advertencia");
  agregarLinea("", "vacia");
  agregarLinea("El tanque sale disparado. Se vacía.", "peligro");
  agregarLinea("[TRAJE] OXÍGENO RESTANTE: 30 MINUTOS", "peligro");
  agregarLinea("", "vacia");
  agregarLinea("Las pantallas se encienden. Parámetros operacionales.", "normal");
  agregarLinea("Una de ellas te congela la sangre:", "normal");
  agregarLinea("TU NAVE NO ESTÁ ACOPLADA A TARSIS.", "peligro");
  agregarLinea("", "vacia");
  agregarLinea("Tienes menos de treinta minutos.", "peligro");
  agregarLinea("  [ EXAMINAR PANTALLAS ] · [ PENSAR ] · [ REVISAR TRAJE ]", "dim");

  f.mensajeRecibido = true;
  f.naveRobada = true;
  oxigenoActivo = true;
  oxigeno = 30;
  comandosParaO2 = 0;
  actualizarEstado();
}

function activarDrones() {
  agregarLinea("— Subsistema de Defensa: Drones —", "sistema");
  agregarSep();
  agregarLinea("", "vacia");
  agregarLinea("Introduces tu clave de identidad biométrica.", "normal");
  agregarLinea("El sistema verifica. Acceso nivel 1 — interno.", "normal");
  agregarLinea("El saboteador no tuvo acceso a esto.", "sistema");
  agregarLinea("", "vacia");
  agregarLinea("Varios intentos de inicialización.", "normal");
  agregarLinea("El subsistema arranca.", "normal");
  agregarLinea("", "vacia");
  agregarLinea("[DRONES] SUBSISTEMA ACTIVO", "sistema");
  agregarLinea("[DRONES] Los drones no te detectan como ente hostil.", "sistema");
  agregarLinea("[DRONES] Enlace con red de la compañía: DISPONIBLE", "sistema");
  agregarLinea("", "vacia");
  agregarLinea("  [ ENVIAR SEÑAL ] para transmitir el mensaje de emergencia.", "dim");
  f.sistemaDrones = true;
}

function activarSoporteVital() {
  agregarLinea("— Activando Soporte Vital —", "peligro");
  agregarSep();
  agregarLinea("", "vacia");
  agregarLinea("Navegas por los controles.", "normal");
  agregarLinea("Diriges todos los recursos del sistema a esta sala.", "normal");
  agregarLinea("Lo activas.", "normal");
  agregarLinea("", "vacia");
  agregarLinea("La sala comienza a llenarse de oxígeno.", "normal");
  agregarLinea("El traje abre una ranura dorsal para reabastecerse.", "normal");
  agregarLinea("Sientes alivio...", "normal");

  setTimeout(() => {
    limpiarPantalla();
    agregarLinea("...hasta que escuchas el chispeo de un cortocircuito.", "advertencia");
    agregarLinea("", "vacia");

    setTimeout(() => {
      limpiarPantalla();
      agregarLinea("████  LA SALA EXPLOTA.  ████████████████████", "peligro");
      agregarLinea("", "vacia");
      agregarLinea("La onda de presión te lanza contra la pared.", "peligro");
      agregarLinea("Todos los sistemas del traje marcan ROJO.", "peligro");
      agregarLinea("Tarsis activa la supresión de incendios. El fuego cesa.", "normal");
      agregarLinea("", "vacia");
      agregarLinea("El traje llenó un 15% del tanque antes de la explosión.", "advertencia");
      agregarLinea("Tienes hemorragias internas.", "peligro");
      agregarLinea("Debes llegar a la sala médica.", "peligro");
      agregarLinea("", "vacia");
      agregarLinea("[TRAJE] Sedante administrado.", "sistema");
      agregarLinea("[TRAJE] Adrenalina administrada. Mantente consciente.", "sistema");
      agregarLinea("", "vacia");
      agregarLinea("Con lo que te queda, te arrastras.", "normal");
      agregarLinea("  [ IR PASILLO ] → [ IR MEDICA ]", "dim");

      f.soporteActivado = true;
      f.explosion = true;
      oxigeno = Math.min(15, oxigeno + 3);
      actualizarEstado();
    }, 2000);
  }, 2500);
}

function eventoLlegarSalaMedica() {
  if (!f.explosion || f.inconsciente) return;

  setTimeout(() => {
    limpiarPantalla();
    agregarLinea("— Sala Médica —", "sistema");
    agregarSep();
    agregarLinea("", "vacia");
    agregarLinea("Para tu sorpresa... la sala está totalmente ordenada.", "normal");
    agregarLinea("", "vacia");
    agregarLinea("Entras. Tu estado hace caer instrumentos del soporte.", "normal");
    agregarLinea("Te tambaleas. Te sostienes del armario médico.", "normal");
    agregarLinea("Los sueros acelerantes están allí.", "normal");
    agregarLinea("Los tomas. Toda dosis disponible.", "normal");
    agregarLinea("", "vacia");
    agregarLinea("Te recuestas en la camilla.", "dim");
    agregarLinea("", "vacia");
    agregarLinea("Y pierdes el conocimiento.", "dim");
    agregarLinea("", "vacia");
    agregarLinea("...", "dim");

    f.inconsciente = true;
    ticksInconsciente = 0;
    oxigenoActivo = false;
    actualizarEstado();
  }, 800);
}

function eventoDespertar() {
  limpiarPantalla();
  agregarLinea("— [TRAJE] DESCARGA DE EMERGENCIA —", "peligro");
  agregarSep();
  agregarLinea("", "vacia");
  agregarLinea("Te despiertas.", "normal");
  agregarLinea("", "vacia");
  agregarLinea("Las alertas médicas han cesado.", "sistema");
  agregarLinea("Tus heridas están mejor de lo que deberían.", "advertencia");
  agregarLinea("Mucho mejor.", "advertencia");
  agregarLinea("", "vacia");
  agregarLinea("[TRAJE] ALERTA: enlace con nave reestablecido.", "sistema");
  agregarLinea("[TARSIS] Múltiples alertas de sistema en espera.", "sistema");
  agregarLinea("", "vacia");
  agregarLinea("Tu nave... está acoplada a la escotilla.", "normal");
  agregarLinea("", "vacia");
  agregarLinea("No entiendes cómo.", "dim");
  agregarLinea("", "vacia");
  agregarLinea("  [ IR PASILLO ] → [ IR ESCOTILLA ]", "dim");

  f.despierto = true;
  f.inconsciente = false;
  sala = "SALA-MEDICA";
  posicion = NOMBRES_SALA[sala];
  actualizarEstado();
}

function grabarMensajeFinal() {
  f.misionTerminada = true;
  estadoPrograma = "POST-JUEGO";

  limpiarPantalla();
  agregarLinea("— Registro de Misión —", "sistema");
  agregarSep();
  agregarLinea("", "vacia");
  agregarLinea("Miras los anillos de Tarsis girar a través de la escotilla.", "normal");
  agregarLinea("El mismo efecto hipnotizante que viste al llegar.", "normal");
  agregarLinea("", "vacia");
  agregarLinea("El mensaje decía 'confía en mí'.", "advertencia");
  agregarLinea("Y confiaste. Aunque no entendías por qué.", "normal");
  agregarLinea("", "vacia");
  agregarLinea("Ahora lo entiendes.", "dim");
  agregarLinea("", "vacia");
  agregarLinea("Seleccionas: SÍ.", "normal");
  agregarLinea("", "vacia");
  agregarSepDoble();
  agregarLinea("  FIN DE MISIÓN — TARSIS", "sistema");
  agregarSepDoble();
  agregarLinea("", "vacia");
  agregarLinea(`  Movimientos realizados: ${movimientos}`, "dim");
  agregarLinea("", "vacia");
  agregarLinea("  Escribe SALIR para terminar.", "dim");
}

// ═══════════════════════════════════════════
// GAME OVER
// ═══════════════════════════════════════════

function gameOver() {
  estadoPrograma = "GAME-OVER";
  oxigenoActivo = false;
  limpiarPantalla();
  agregarSepDoble();
  agregarLinea("  SIN OXÍGENO.", "peligro");
  agregarSepDoble();
  agregarLinea("", "vacia");
  agregarLinea("El traje marca cero.", "dim");
  agregarLinea("El silencio llega despacio.", "dim");
  agregarLinea("Los anillos de Tarsis siguen girando.", "dim");
  agregarLinea("Indiferentes.", "dim");
  agregarLinea("", "vacia");
  agregarLinea("  Escribe JUGAR para intentarlo de nuevo.", "normal");
}

// ═══════════════════════════════════════════
// RESET
// ═══════════════════════════════════════════

function resetearJuego() {
  estadoPrograma = "PRE-JUEGO";
  sala = "";
  posicion = "???";
  movimientos = 0;
  oxigeno = 30;
  comandosParaO2 = 0;
  ticksInconsciente = 0;
  oxigenoActivo = false;
  textoEntrada = "";
  cadenaTemporal = "";

  Object.keys(f).forEach(k => { f[k] = (f[k] === null) ? null : false; });
  f.esperandoConfirm = null;

  elEstadoTraje.classList.remove("advertencia", "peligro");
  actualizarEstado();
  mostrarBienvenida();
  actualizarPaneles();
}

// ═══════════════════════════════════════════
// PANELES LATERALES
// ═══════════════════════════════════════════

function actualizarPaneles() {
  actualizarMapa();
  actualizarSistemas();
  actualizarObjetivos();
}

// ─── MAPA ───────────────────────────────────

function actualizarMapa() {
  const adyacentes = CONEXIONES[sala] || [];

  function claseRoom(id) {
    if (sala === id)               return "sala-activa";
    if (adyacentes.includes(id))   return "sala-accesible";
    return "sala-inactiva";
  }

  const ids = {
    mESC: "ESCOTILLA",
    mPAS: "PASILLO-CENTRAL",
    mMED: "SALA-MEDICA",
    mMNT: "SALA-MANTENIMIENTO",
    mCTL: "SALA-CONTROL",
    mMQN: "SALA-MAQUINAS",
    mCPT: "SALA-COMPUTO",
  };

  Object.entries(ids).forEach(([domId, salaId]) => {
    const el = document.getElementById(domId);
    if (el) el.className = claseRoom(salaId);
  });
}

// ─── SISTEMAS ───────────────────────────────

function actualizarSistemas() {
  if (!elSistemas) return;

  // Barra O2
  const pct = oxigenoActivo ? oxigeno / 30 : 1;
  const filled = Math.round(pct * 8);
  const empty  = 8 - filled;
  const barClass = !oxigenoActivo ? "ok" : oxigeno <= 5 ? "err" : oxigeno <= 15 ? "warn" : "ok";
  const barTxt   = "█".repeat(filled) + "░".repeat(empty);
  const o2Label  = oxigenoActivo ? `${oxigeno}m` : "--";

  // Sistemas
  const commsVal  = !f.comunicacionesVistas ? ["DESG", "off"]
                  : ["BLOQ", "err"];
  const dronesVal = f.sistemaDrones  ? ["ACTV", "ok"]
                  : f.mensajeRecibido ? ["INAC", "warn"]
                  : ["INAC", "off"];
  const soporteVal = f.explosion     ? ["DAÑADO", "err"]
                   : f.soporteActivado ? ["ACTV", "ok"]
                   : f.señalEnviada  ? ["DISP", "warn"]
                   : ["INAC", "off"];

  elSistemas.innerHTML = `
<div class="o2-barra-wrap">
  <div class="o2-label">O&#8322; [<span class="o2-barra ${barClass}">${barTxt}</span>] ${o2Label}</div>
</div>
<div style="border-top:1px solid var(--verde-oscuro);margin-bottom:4px;"></div>
<div class="sys-linea"><span class="sys-etiqueta">COMMS</span><span class="sys-val-${commsVal[1]}">[${commsVal[0]}]</span></div>
<div class="sys-linea"><span class="sys-etiqueta">DRONES</span><span class="sys-val-${dronesVal[1]}">[${dronesVal[0]}]</span></div>
<div class="sys-linea"><span class="sys-etiqueta">SOPORTE</span><span class="sys-val-${soporteVal[1]}">[${soporteVal[0]}]</span></div>`;
}

// ─── OBJETIVOS ───────────────────────────────

function actualizarObjetivos() {
  if (!elObjetivos) return;

  const objetivos = [
    { texto: "Evaluar anomalías",    done: f.sistemaModificado },
    { texto: "Entender situación",   done: f.mensajeRecibido },
    { texto: "Revisar cámaras",      done: f.camarasRevisadas },
    { texto: "Verificar comms",      done: f.comunicacionesVistas },
    { texto: "Activar drones",       done: f.sistemaDrones },
    { texto: "Enviar señal",         done: f.señalEnviada },
    { texto: "Soporte vital",        done: f.soporteActivado },
    { texto: "Sala médica",          done: f.inconsciente || f.despierto },
    { texto: "Verificar nave",       done: f.despierto },
    { texto: "Registrar misión",     done: f.misionTerminada },
  ];

  elObjetivos.innerHTML = objetivos.map(o => {
    const ic = o.done ? "◼" : "◻";
    const ic_cls  = o.done ? "obj-icono-done"  : "obj-icono-pending";
    const txt_cls = o.done ? "obj-texto-done"  : "obj-texto-pending";
    return `<div class="obj-linea"><span class="${ic_cls}">${ic}</span><span class="${txt_cls}">${o.texto}</span></div>`;
  }).join("");
}
