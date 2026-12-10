// TARSIS — lógica e historia del juego.
// No toca el DOM: recibe una orden en texto y devuelve bloques de líneas.
// Así se puede jugar en el navegador (interfaz.js) y probar en Node (test/partidas.test.js).
(function (global) {
  'use strict';

  /* ───────── Mundo ───────── */

  const SALAS = {
    ESCOTILLA:     { nombre: 'Escotilla de acceso',   salidas: ['PASILLO'] },
    PASILLO:       { nombre: 'Pasillo central',       salidas: ['ESCOTILLA', 'MANTENIMIENTO', 'CONTROL'] },
    MANTENIMIENTO: { nombre: 'Sala de mantenimiento', salidas: ['PASILLO', 'MAQUINAS', 'MEDICA'] },
    MAQUINAS:      { nombre: 'Sala de máquinas',      salidas: ['MANTENIMIENTO'] },
    CONTROL:       { nombre: 'Sala de control',       salidas: ['PASILLO', 'COMPUTO'] },
    COMPUTO:       { nombre: 'Sala de cómputo',       salidas: ['CONTROL'] },
    MEDICA:        { nombre: 'Sala médica',           salidas: ['MANTENIMIENTO'] },
  };

  const ALIAS_SALA = {
    ESCOTILLA: 'ESCOTILLA', ACCESO: 'ESCOTILLA', NAVE: 'ESCOTILLA', ESC: 'ESCOTILLA',
    PASILLO: 'PASILLO', CENTRAL: 'PASILLO', PAS: 'PASILLO',
    MANTENIMIENTO: 'MANTENIMIENTO', MNT: 'MANTENIMIENTO',
    MAQUINAS: 'MAQUINAS', MAQUINA: 'MAQUINAS', PROPULSION: 'MAQUINAS', MQN: 'MAQUINAS',
    CONTROL: 'CONTROL', CTL: 'CONTROL',
    COMPUTO: 'COMPUTO', COMPUTADORAS: 'COMPUTO', CPT: 'COMPUTO',
    MEDICA: 'MEDICA', ENFERMERIA: 'MEDICA', MED: 'MEDICA',
  };

  // Las siete pistas que señalan quién es el saboteador.
  const PISTAS = {
    polvo:      'El «polvo» es lubricante de un traje OPR-7. Tu modelo.',
    pisadas:    'Las pisadas son de tu talla y con tu mismo patrón de suela.',
    quemaduras: 'Las quemaduras son de una explosión en una sala saturada de oxígeno.',
    camilla:    'En la camilla alguien rayó «··19 · confía». Es tu letra.',
    grabacion:  'El hombre de las cámaras lleva tu número de operador: OPR-2217.',
    credencial: 'La computadora se retiró con una credencial nivel 3. La tuya.',
    mensaje:    'El mensaje se grabó en tu propio traje, con fecha de dentro de tres días.',
  };
  const TOTAL_PISTAS = Object.keys(PISTAS).length;

  const FINALES = {
    asfixia:  'Silencio',
    deriva:   'A la deriva',
    paradoja: 'Paradoja',
    circulo:  'El círculo',
    verdad:   'En el lugar donde brillan las estrellas',
  };

  const CODIGO = '7319';
  const O2_INICIAL = 30;
  const O2_TRAS_EXPLOSION = 5;
  // Cada acción que cambia algo cuesta un minuto. Mirar, pensar y consultar el traje no cuestan.
  const COSTE = { IR: 1, EXAMINAR: 1, BUSCAR: 1, USAR: 1, CODIGO: 1, SENAL: 1 };

  const VERBOS = {
    JUGAR: 'JUGAR', EMPEZAR: 'JUGAR', INICIAR: 'JUGAR',
    AYUDA: 'AYUDA', HELP: 'AYUDA', '?': 'AYUDA', COMANDOS: 'AYUDA',
    MIRAR: 'MIRAR', VER: 'MIRAR', OBSERVAR: 'MIRAR', L: 'MIRAR',
    IR: 'IR', VOY: 'IR', ENTRAR: 'IR', CAMINAR: 'IR', MOVER: 'IR', VOLVER: 'IR',
    EXAMINAR: 'EXAMINAR', EX: 'EXAMINAR', X: 'EXAMINAR', INSPECCIONAR: 'EXAMINAR', REVISAR: 'EXAMINAR', LEER: 'EXAMINAR', AMPLIAR: 'EXAMINAR',
    BUSCAR: 'BUSCAR', REGISTRAR: 'BUSCAR',
    USAR: 'USAR', ACTIVAR: 'USAR', ENCENDER: 'USAR', TOCAR: 'USAR',
    CODIGO: 'CODIGO', CLAVE: 'CODIGO', INTRODUCIR: 'CODIGO',
    SENAL: 'SENAL', ENVIAR: 'SENAL', SOS: 'SENAL', TRANSMITIR: 'SENAL',
    PENSAR: 'PENSAR', REFLEXIONAR: 'PENSAR', PISTA: 'PENSAR',
    TRAJE: 'TRAJE', ESTADO: 'TRAJE', STATUS: 'TRAJE', INVENTARIO: 'TRAJE', I: 'TRAJE',
    PISTAS: 'PISTAS', NOTAS: 'PISTAS',
    PERFUSION: 'PERFUSION',
    GRABAR: 'GRABAR',
    SALIR: 'SALIR', REINICIAR: 'SALIR',
    SI: 'SI', NO: 'NO',
  };
  const RELLENO = new Set(['EL', 'LA', 'LOS', 'LAS', 'AL', 'A', 'DE', 'DEL', 'UN', 'UNA', 'HACIA', 'EN', 'CON', 'SALA', 'MI']);

  /* ───────── Utilidades ───────── */

  const normalizar = (t) =>
    t.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9?\s]/g, ' ').trim().split(/\s+/).filter(Boolean);

  const contiene = (obj, ...claves) => claves.some((c) => obj.includes(c));

  function estadoInicial() {
    return {
      fase: 'inicio', // inicio | llegada | emergencia | herido | despierto | fin
      sala: null,
      o2: O2_INICIAL,
      acciones: 0,
      pistas: new Set(),
      confirmar: null, // 'soporte' | 'perfusion' | 'grabar' | 'salir'
      esperaCodigo: false,
      final: null,
      f: {
        diagnostico: false, mensaje: false, camaras: false, comms: false, manual: false,
        placa: false, panelVisto: false, drones: false, senal: false, explosion: false, naveVuelta: false,
      },
    };
  }

  /* ───────── Juego ───────── */

  function crearJuego() {
    let s = estadoInicial();
    let bloques, actual;

    // Salida: bloques de líneas; un bloque nuevo implica una pausa en la interfaz.
    // Una línea que continúa una frase sin cerrar se une a la anterior: el texto se
    // escribe en líneas cortas por comodidad, pero la consola ajusta el ancho sola.
    const p = (texto = '', tipo = 'normal') => {
      const prev = actual.lineas[actual.lineas.length - 1];
      const continua = prev && prev.tipo === tipo && tipo !== 'titulo'
        && /^[a-záéíóúñü]/.test(texto) && !/^\s/.test(prev.texto) && !/[.:!?»…)]$/.test(prev.texto);
      if (continua) prev.texto += ' ' + texto;
      else actual.lineas.push({ texto, tipo });
    };
    const vacia = () => p('', 'vacia');
    const titulo = (t) => p(t, 'titulo');
    const pausa = (ms) => { actual = { lineas: [], espera: ms }; bloques.push(actual); };

    function procesar(entrada) {
      bloques = [];
      pausa(0);
      const palabras = normalizar(entrada);
      if (!palabras.length) return bloques;
      if (s.fase === 'fin') {
        if (VERBOS[palabras[0]] === 'JUGAR') { jugar(); return bloques; }
        if (VERBOS[palabras[0]] === 'SALIR') { s = estadoInicial(); portada(); return bloques; }
        p('La misión terminó. Escribe JUGAR para empezar otra o SALIR para volver al inicio.', 'dim');
        return bloques;
      }
      ejecutar(palabras);
      return bloques.filter((b) => b.lineas.length || b.espera);
    }

    function ejecutar(palabras) {
      // Respuesta a una confirmación pendiente.
      if (s.confirmar) {
        const v = VERBOS[palabras[0]];
        if (v === 'SI' || v === 'NO') { responder(v === 'SI'); return; }
        p('Responde SI o NO.', 'aviso');
        return;
      }
      // Código numérico tras usar el panel de drones.
      if (s.esperaCodigo && /^\d+$/.test(palabras[0])) palabras = ['CODIGO', palabras[0]];

      let verbo = VERBOS[palabras[0]];
      let objeto = palabras.slice(1).filter((w) => !RELLENO.has(w));
      // Una sala sola equivale a «IR sala».
      if (!verbo && ALIAS_SALA[palabras[0]]) { verbo = 'IR'; objeto = palabras; }
      if (!verbo) {
        p(`No entiendo «${palabras.join(' ').toLowerCase()}».`, 'dim');
        p('Escribe AYUDA para ver las órdenes.', 'dim');
        return;
      }

      if (verbo === 'JUGAR') return jugar();
      if (verbo === 'AYUDA') return ayuda();
      if (verbo === 'SALIR') return pedir('salir', '¿Abandonar la misión? Se pierde el progreso. (SI / NO)');
      if (s.fase === 'inicio') { p('No hay una misión en curso. Escribe JUGAR.', 'sistema'); return; }

      const obj = objeto.join(' ');
      const acciones = {
        MIRAR: () => mirar(),
        IR: () => ir(obj),
        EXAMINAR: () => examinar(obj),
        BUSCAR: () => buscar(),
        USAR: () => usar(obj),
        CODIGO: () => codigo(objeto[0]),
        SENAL: () => senal(),
        PENSAR: () => pensar(),
        TRAJE: () => traje(),
        PISTAS: () => listaPistas(),
        PERFUSION: () => perfusion(),
        GRABAR: () => grabar(),
        SI: () => p('No hay nada que confirmar.', 'dim'),
        NO: () => p('No hay nada que cancelar.', 'dim'),
      };
      const gastado = acciones[verbo]();
      s.acciones++;
      // El oxígeno solo corre cuando la acción se llevó a cabo (las funciones devuelven true).
      if (gastado === true) consumir(COSTE[verbo] || 0);
    }

    /* ── Oxígeno ── */

    function consumir(min) {
      if (!min || (s.fase !== 'emergencia' && s.fase !== 'herido') || s.final) return;
      s.o2 = Math.max(0, s.o2 - min);
      if (s.o2 === 0) return asfixia();
      if (s.o2 <= 5) p(`[TRAJE] Oxígeno crítico: ${s.o2} min.`, 'peligro');
      else if (s.o2 <= 10 && s.o2 + min > 10) p(`[TRAJE] Oxígeno por debajo de 10 min.`, 'aviso');
    }

    /* ── Órdenes generales ── */

    function jugar() {
      s = estadoInicial();
      s.fase = 'llegada';
      s.sala = 'ESCOTILLA';
      titulo('Llegada');
      p('Llegas a Tarsis por quinta vez. La estación se recorta contra el vacío y sus dos');
      p('anillos captan la luz solar con el mismo efecto hipnotizante de siempre.');
      vacia();
      p('Haces tu reporte de llegada sabiendo que nadie va a responder: Tarsis es');
      p('automática y solo necesita una revisión cada seis a diez meses.');
      vacia();
      p('El protocolo de enganche tarda siete minutos. La escotilla se abre, ajustas el');
      p('traje y entras. A los pocos metros te detienes.');
      vacia();
      p('Hay polvo en las instalaciones. En cinco visitas nunca lo habías visto.', 'aviso');
      vacia();
      p('Escribe MIRAR para observar, o AYUDA si es tu primera misión.', 'dim');
    }

    function ayuda() {
      titulo('Manual de operador');
      p('MIRAR               describe la sala (no gasta oxígeno)');
      p('IR <sala>           muévete a una sala contigua; también basta con su nombre');
      p('EXAMINAR <cosa>     inspecciona algo que veas');
      p('BUSCAR              registra la sala a fondo');
      p('USAR <cosa>         acciona un panel o sistema');
      p('PENSAR              ordena lo que sabes (no gasta oxígeno)');
      p('TRAJE               estado y registro del traje (no gasta oxígeno)');
      p('PISTAS              lo que has descubierto (no gasta oxígeno)');
      p('SALIR               abandona la misión');
      vacia();
      p('Salas: ESCOTILLA · PASILLO · MANTENIMIENTO · MAQUINAS · CONTROL · COMPUTO · MEDICA', 'dim');
      p('Cuando el oxígeno corre, cada acción (moverte, examinar, buscar, usar) gasta 1 min.', 'dim');
      p('Tab autocompleta y las flechas recorren las órdenes anteriores.', 'dim');
    }

    function pedir(clave, pregunta) {
      if (clave === 'salir' && s.fase === 'inicio') { p('No hay misión que abandonar.', 'dim'); return; }
      s.confirmar = clave;
      p(pregunta, clave === 'salir' ? 'aviso' : 'peligro');
    }

    function responder(si) {
      const c = s.confirmar;
      s.confirmar = null;
      if (c === 'salir') {
        if (si) { s = estadoInicial(); portada(); }
        else p('Sigues en la estación.', 'dim');
        return;
      }
      if (c === 'soporte') {
        if (si) return activarSoporte();
        p('Retiras la mano del panel. La voz sigue en tu cabeza.', 'dim');
        return;
      }
      if (c === 'perfusion') {
        if (si) return hacerPerfusion();
        p('Cancelas el procedimiento. El traje vuelve a modo normal.', 'dim');
        return;
      }
      if (c === 'grabar') {
        if (si) return grabarMensaje();
        p('Cierras el aviso. La nave espera acoplada.', 'dim');
      }
    }

    /* ── Mirar ── */

    function mirar() {
      const f = s.f;
      switch (s.sala) {
        case 'ESCOTILLA':
          titulo('Escotilla de acceso');
          if (s.fase === 'despierto') {
            p('Tu nave está acoplada. Las luces del túnel parpadean en verde.');
            p('A través del visor, los anillos de Tarsis siguen girando.');
          } else {
            p('El túnel de enganche, iluminado con luces tenues.');
            if (f.mensaje) p('El acoplador está vacío. Tu nave no está.', 'peligro');
            else p('Al otro lado del acoplador, tu nave. Por el visor se ven los anillos girar.');
          }
          break;
        case 'PASILLO':
          titulo('Pasillo central');
          p('La columna de Tarsis: une el área de mantenimiento con el área de control.');
          p('Una capa fina de polvo cubre el suelo y los paneles. Hay pisadas.', 'aviso');
          break;
        case 'MANTENIMIENTO':
          titulo('Sala de mantenimiento');
          if (!f.diagnostico) {
            f.diagnostico = true;
            p('La sala se ilumina en amarillo al entrar: señal de advertencia.', 'aviso');
            p('Las pantallas de diagnóstico están apagadas. Intentas reiniciarlas y el traje');
            p('recibe un error:');
            vacia();
            p('  Sistema interno:  DESCONECTADO', 'peligro');
            p('  Sistema externo:  MODIFICADO', 'peligro');
            vacia();
            p('Sin diagnóstico no sabes qué cambiaron. La sala de control tendrá respuestas.');
          } else {
            p('Pantallas de diagnóstico apagadas. Cables cortados bajo la consola.');
            p('Una estantería con manuales técnicos. Al fondo, la sala de máquinas; a un lado, el pequeño cuarto médico.');
          }
          break;
        case 'MAQUINAS':
          titulo('Sala de máquinas');
          p('El generador principal zumba. Lleva una placa de identificación atornillada.');
          p('Junto al panel de propulsión hay un panel secundario con el sello de la compañía.');
          if (f.drones) p('El panel secundario muestra: DRONES ACTIVOS.', 'sistema');
          break;
        case 'CONTROL':
          if (!f.mensaje) return eventoMensaje();
          titulo('Sala de control');
          if (f.explosion) {
            p('Lo que queda de la sala: consolas reventadas, paneles negros, olor a ozono.', 'peligro');
          } else {
            p('Todas las pantallas encendidas: parámetros, cámaras, comunicaciones.');
            p('En la consola central, el módulo de soporte vital de emergencia.');
            p('Una puerta lateral da a la sala de cómputo.', 'dim');
          }
          break;
        case 'COMPUTO':
          titulo('Sala de cómputo');
          p('Racks de computadoras dedicadas a cálculos lumínicos.');
          p('Uno de los racks está vacío. Los cables cuelgan, cortados.', 'aviso');
          p('Un terminal de registro parpadea en la pared.');
          break;
        case 'MEDICA':
          titulo('Sala médica');
          p('Una sala pequeña: una camilla, un armario de sueros, el módulo médico.');
          p('Todo está revuelto. Instrumental en el suelo, marcas de quemaduras en las paredes.', 'aviso');
          break;
      }
      salidas();
    }

    function salidas() {
      const nombres = SALAS[s.sala].salidas.map((id) => id.toLowerCase()).join(' · ');
      p(`Salidas: ${nombres}`, 'dim');
    }

    /* ── Ir ── */

    function ir(obj) {
      const destino = ALIAS_SALA[obj.split(' ').find((w) => ALIAS_SALA[w])];
      if (!obj) { p('¿Ir a dónde?', 'dim'); salidas(); return; }
      if (!destino) { p('No conoces ningún lugar con ese nombre en Tarsis.', 'dim'); return; }
      if (destino === s.sala) { p('Ya estás aquí.', 'dim'); return; }
      if (!SALAS[s.sala].salidas.includes(destino)) {
        p(`No hay paso directo desde aquí a ${SALAS[destino].nombre.toLowerCase()}.`, 'dim');
        salidas();
        return;
      }
      s.sala = destino;
      // El mensaje llega al entrar: ese paso todavía no gasta oxígeno.
      if (destino === 'CONTROL' && !s.f.mensaje) { eventoMensaje(); return; }
      if (s.fase === 'herido' && destino === 'MEDICA') { eventoMedica(); return true; }
      if (s.fase === 'despierto' && destino === 'ESCOTILLA') { eventoNave(); return true; }
      mirar();
      return true;
    }

    /* ── Examinar ── */

    function examinar(obj) {
      if (!obj) { p('¿Examinar qué?', 'dim'); return; }
      const f = s.f;
      const sala = s.sala;
      const aqui = (...salas) => salas.includes(sala);

      if (contiene(obj, 'MENSAJE', 'AUDIO', 'VOZ')) {
        if (!f.mensaje) { p('No has recibido ningún mensaje.', 'dim'); return; }
        titulo('Mensaje · metadatos');
        p('  Origen:     canal interno de ESTE traje', 'sistema');
        p('  Voz:        coincidencia con tu patrón vocal 100 %', 'sistema');
        p('  Grabado:    2247.03.17', 'sistema');
        vacia();
        p('Hoy es 14. El mensaje se grabó dentro de tres días.', 'aviso');
        pista('mensaje');
        return true;
      }

      if (contiene(obj, 'POLVO', 'SUELO', 'RESIDUO')) {
        if (!aqui('PASILLO', 'MANTENIMIENTO', 'ESCOTILLA')) { p('Aquí no hay polvo que analizar.', 'dim'); return; }
        titulo('Análisis de residuos');
        p('Pasas el guante por el suelo y el traje analiza la muestra.');
        p('  Compuesto: lubricante sintético degradado', 'sistema');
        p('  Origen probable: juntas de traje OPR-7', 'sistema');
        vacia();
        p('No es polvo. Es lubricante de un traje con fugas. Del mismo modelo que el tuyo.', 'aviso');
        pista('polvo');
        return true;
      }

      if (contiene(obj, 'PISADA', 'HUELLA', 'RASTRO')) {
        if (!aqui('PASILLO')) { p('Aquí no ves pisadas.', 'dim'); return; }
        titulo('Pisadas');
        p('Van de la escotilla hacia mantenimiento, donde está la sala médica, y de ahí a control.');
        p('Comparas una con tu bota: misma talla, mismo patrón de suela.', 'aviso');
        pista('pisadas');
        return true;
      }

      if (contiene(obj, 'QUEMADURA', 'MARCA', 'PARED')) {
        if (!aqui('MEDICA')) { p('Aquí no hay quemaduras.', 'dim'); return; }
        titulo('Marcas de quemaduras');
        p('No son de fuego: son de un traje que ardió. Restos de tejido térmico pegados.');
        p('El traje del herido estuvo en una explosión de oxígeno a presión.', 'aviso');
        pista('quemaduras');
        return true;
      }

      if (contiene(obj, 'CAMILLA', 'CAMA')) {
        if (!aqui('MEDICA')) { p('La camilla está en la sala médica.', 'dim'); return; }
        titulo('Camilla');
        p('Manchas de sangre seca. En el borde metálico, rayado con algo afilado:');
        vacia();
        p('  ··19 · confía', 'voz');
        vacia();
        p('Reconoces la letra antes de admitirlo. Es la tuya.', 'aviso');
        pista('camilla');
        return true;
      }

      if (contiene(obj, 'SUERO', 'ARMARIO', 'MEDICINA')) {
        if (!aqui('MEDICA')) { p('El armario de sueros está en la sala médica.', 'dim'); return; }
        titulo('Armario de sueros');
        p('Sueros estándar y tres ampollas de suero acelerante: multiplican la velocidad');
        p('de curación. Faltan tres más; alguien ya las usó.');
        return true;
      }

      if (contiene(obj, 'PANTALLA', 'CAMARA', 'MONITOR')) {
        if (!aqui('CONTROL') || f.explosion) { p('Aquí no hay pantallas que funcionen.', 'dim'); return; }
        f.camaras = true;
        titulo('Cámaras');
        p('  CAM-1  Pasillo central      sin actividad');
        p('  CAM-2  Mantenimiento        sin actividad');
        p('  CAM-3  Sala médica          [ALERTA] desorden severo', 'aviso');
        p('  CAM-4  Cómputo              [ALERTA] rack vacío', 'aviso');
        vacia();
        p('Retrocedes la grabación de la sala médica. Un hombre entra tambaleándose, con el');
        p('traje quemado. Se cura con lo que encuentra y sale. No se le ve la cara.');
        p('Pensabas que tu nave se había soltado por un fallo. Ahora sabes que se la llevó él.', 'peligro');
        p('Podrías ampliar la grabación.', 'dim');
        return true;
      }

      if (contiene(obj, 'GRABACION', 'HOMBRE', 'IMAGEN', 'VIDEO')) {
        if (!aqui('CONTROL') || !f.camaras || f.explosion) { p('Primero tendrías que ver las cámaras.', 'dim'); return; }
        titulo('Grabación ampliada');
        p('Congelas la imagen y amplías el hombro del traje quemado.');
        p('  OPR-2217', 'voz');
        p('Es tu número de operador.', 'peligro');
        pista('grabacion');
        return true;
      }

      if (contiene(obj, 'COMUNICACION', 'COMMS', 'RADIO', 'ANTENA')) {
        if (!aqui('CONTROL') || f.explosion) { p('El panel de comunicaciones está en la sala de control.', 'dim'); return; }
        f.comms = true;
        titulo('Comunicaciones');
        p('  Canal compañía     DESHABILITADO', 'peligro');
        p('  Canal emergencia   DESHABILITADO', 'peligro');
        p('  Enlace con nave    SIN SEÑAL', 'peligro');
        vacia();
        p('Cortadas a mano, con un código de operador válido. Nadie oirá nada por aquí.');
        p('Tu nave debería avisar sola a la compañía al perder tu traje, pero el registro');
        p('muestra que alguien entró en tu traje y lo impidió.', 'aviso');
        return true;
      }

      if (contiene(obj, 'SOPORTE', 'CONSOLA', 'MODULO') && aqui('CONTROL')) {
        if (f.explosion) { p('El módulo está destruido.', 'peligro'); return; }
        titulo('Soporte vital de emergencia');
        p('Puede dirigir todo el oxígeno de la estación a esta sala: aire para una semana.');
        p('Varios indicadores del módulo parpadean fuera de rango.', 'aviso');
        return true;
      }

      if (contiene(obj, 'RACK', 'COMPUTADORA', 'HUECO')) {
        if (!aqui('COMPUTO')) { p('Los racks están en la sala de cómputo.', 'dim'); return; }
        titulo('Rack vacío');
        p('Etiqueta: UNIDAD C-04 · cálculo de trayectorias lumínicas.');
        p('Sirve para fijar la posición exacta de una nave. O para volver a un punto dado.', 'aviso');
        return true;
      }

      if (contiene(obj, 'TERMINAL', 'REGISTRO', 'LOG')) {
        if (aqui('COMPUTO')) return registroComputo();
        return traje();
      }

      if (contiene(obj, 'CABLE')) {
        if (!aqui('MANTENIMIENTO', 'COMPUTO')) { p('Aquí no hay cables sueltos.', 'dim'); return; }
        p('Cortados con herramienta, limpios. Quien lo hizo conocía la estación al detalle.');
        return true;
      }

      if (contiene(obj, 'MANUAL', 'ESTANTERIA', 'LIBRO', 'PROTOCOLO')) {
        if (!aqui('MANTENIMIENTO')) { p('Los manuales están en la sala de mantenimiento.', 'dim'); return; }
        f.manual = true;
        titulo('Manual de protocolos · Defensa');
        p('«La red de drones de defensa queda oculta en el subsistema de propulsión.');
        p(' En emergencia, su panel admite como clave el código de baliza de la estación,');
        p(' grabado en la placa del generador principal. Requiere acceso nivel 1.»');
        vacia();
        p('Tu acceso es nivel 3, pero el código de baliza cuenta como nivel 1.', 'aviso');
        return true;
      }

      if (contiene(obj, 'PLACA', 'GENERADOR')) {
        if (!aqui('MAQUINAS')) { p('El generador está en la sala de máquinas.', 'dim'); return; }
        f.placa = true;
        titulo('Placa del generador');
        p('  ESTACIÓN TARSIS · BALIZA TRS-73··', 'sistema');
        vacia();
        p('Los dos últimos dígitos están rayados, a propósito. Alguien no quería que se');
        p('leyeran aquí.', 'aviso');
        return true;
      }

      if (contiene(obj, 'PANEL', 'SECUNDARIO', 'DRON', 'SELLO')) {
        if (aqui('MAQUINAS')) {
          titulo('Panel secundario');
          p('Sello de la compañía. «Subsistema de defensa · acceso nivel 1».');
          p(f.drones ? 'Estado: ACTIVO.' : 'Estado: INACTIVO. Pide una clave.', f.drones ? 'sistema' : 'aviso');
          return true;
        }
        if (aqui('CONTROL')) return examinar('SOPORTE');
        p('No hay ningún panel relevante aquí.', 'dim');
        return;
      }

      if (contiene(obj, 'ANILLO', 'VISOR', 'VENTANA', 'NAVE')) {
        if (!aqui('ESCOTILLA')) { p('Desde aquí no hay vista al exterior.', 'dim'); return; }
        p('Los dos anillos giran despacio. Mirarlos mucho rato marea.');
        if (f.mensaje && s.fase !== 'despierto') p('El acoplador está vacío.', 'peligro');
        return true;
      }

      p('No ves nada así que merezca la pena examinar.', 'dim');
    }

    function registroComputo() {
      titulo('Registro de la sala');
      p('  Unidad C-04 retirada hace 71 horas.');
      p('  Credencial: nivel 3 · OPR-2217', 'aviso');
      vacia();
      p('Tu credencial. Hace tres días estabas a millones de kilómetros de aquí.', 'peligro');
      pista('credencial');
      return true;
    }

    /* ── Buscar ── */

    function buscar() {
      switch (s.sala) {
        case 'ESCOTILLA': p('Nada fuera de lo normal en el túnel. El polvo empieza más adentro.'); break;
        case 'PASILLO': p('El polvo guarda pisadas, y los sellos de dos puertas fueron forzados y recolocados.'); break;
        case 'MANTENIMIENTO': p('Entre los manuales técnicos hay uno marcado: «Protocolos · Defensa».'); break;
        case 'MAQUINAS': p('El generador tiene una placa de identificación. El panel secundario pide una clave.'); break;
        case 'CONTROL':
          if (s.f.explosion) { p('Entre los restos no queda nada útil.', 'dim'); break; }
          p('Además de las cámaras está el panel de comunicaciones. Y el soporte vital.');
          break;
        case 'COMPUTO': return registroComputo();
        case 'MEDICA': p('Vendas usadas, antiséptico, sangre seca en la camilla. Algo brilla en su borde.'); break;
      }
      return true;
    }

    /* ── Usar ── */

    function usar(obj) {
      const f = s.f;
      if (!obj) { p('¿Usar qué?', 'dim'); return; }

      if (contiene(obj, 'DRON', 'PANEL', 'DEFENSA', 'SECUNDARIO') && s.sala === 'MAQUINAS') {
        if (!f.mensaje) { p('No tienes motivo para despertar la defensa de la estación.', 'dim'); return; }
        if (f.drones) { p('Los drones ya están activos.', 'sistema'); return; }
        f.panelVisto = true;
        s.esperaCodigo = true;
        p('[DEFENSA] Acceso nivel 1 requerido. Introduzca código de baliza.', 'sistema');
        p('Escribe el código (o CODIGO seguido del número).', 'dim');
        return true;
      }

      if (contiene(obj, 'SOPORTE', 'VITAL', 'OXIGENO', 'PANEL', 'CONSOLA', 'MODULO')) {
        if (s.sala === 'MEDICA') { p('El módulo médico depende del soporte principal, en la sala de control.', 'dim'); return; }
        if (s.sala !== 'CONTROL') { p('El soporte vital de emergencia está en la sala de control.', 'dim'); return; }
        if (f.explosion) { p('No queda nada que activar.', 'peligro'); return; }
        titulo('Soporte vital de emergencia');
        p('El panel responde. Puedes dirigir todo el oxígeno de Tarsis a esta sala.');
        vacia();
        p('  «NO actives el soporte vital. Confía en mí.»', 'voz');
        vacia();
        pedir('soporte', '¿Activar el soporte vital? (SI / NO)');
        return true;
      }

      if (contiene(obj, 'SUERO')) {
        p('No tienes heridas que justifiquen el acelerante.', 'dim');
        return;
      }

      p('No puedes usar eso aquí.', 'dim');
    }

    function codigo(num) {
      if (s.sala !== 'MAQUINAS' || !s.esperaCodigo) { p('No hay nada aquí que pida un código.', 'dim'); return; }
      if (!num) { p('Escribe el código.', 'dim'); return; }
      if (num !== CODIGO) {
        p(`[DEFENSA] Código ${num} rechazado.`, 'peligro');
        return true;
      }
      s.esperaCodigo = false;
      s.f.drones = true;
      titulo('Subsistema de defensa');
      p('[DEFENSA] Código aceptado. Acceso nivel 1.', 'sistema');
      p('[DEFENSA] Red de drones activa. Enlace con la compañía disponible.', 'sistema');
      vacia();
      p('Quien saboteó la estación no pudo tocar esto. O no quiso.', 'aviso');
      return true;
    }

    function senal() {
      if (!s.f.drones) {
        if (s.f.mensaje) p('No tienes ningún canal: las comunicaciones de Tarsis están cortadas.', 'peligro');
        else p('No hay emergencia que comunicar. Por ahora.', 'dim');
        return;
      }
      if (s.f.senal) { p('La señal ya se envió. El rescate está en camino.', 'sistema'); return; }
      if (s.sala !== 'MAQUINAS') { p('El enlace de los drones se controla desde la sala de máquinas.', 'dim'); return; }
      s.f.senal = true;
      titulo('Transmisión de emergencia');
      p('[COMPAÑÍA] Señal recibida. Identidad verificada: OPR-2217.', 'sistema');
      p('[COMPAÑÍA] Escuadrón desplegado para recuperar su nave.', 'sistema');
      p('[COMPAÑÍA] Equipo de rescate en tránsito. Llegada estimada: 26 horas.', 'sistema');
      vacia();
      p(`Te quedan ${s.o2} minutos de oxígeno. Para aguantar 26 horas solo queda el soporte`, 'aviso');
      p('vital de la sala de control. Justo lo que la voz te pidió no tocar.', 'aviso');
      return true;
    }

    /* ── Traje, pistas, pensar ── */

    function traje() {
      titulo('Traje OPR-7 · OPR-2217');
      const activo = s.fase === 'emergencia' || s.fase === 'herido';
      p(`  Oxígeno       ${activo ? s.o2 + ' min' : 'completo'}`, activo && s.o2 <= 10 ? 'peligro' : 'normal');
      p(`  Estado        ${s.fase === 'herido' ? 'CRÍTICO · hemorragia interna' : s.fase === 'despierto' ? 'estable [anomalía]' : 'operativo'}`,
        s.fase === 'herido' ? 'peligro' : 'normal');
      vacia();
      if (!s.f.mensaje) { p('  Registro: enganche completado sin anomalías.', 'dim'); return; }
      p('  Registro:', 'sistema');
      p('  · Tanque de O₂ secundario expulsado', 'peligro');
      p('  · Nave desacoplada, fuera de alcance', 'peligro');
      p('  · Acceso externo a los sistemas del traje', 'peligro');
      if (s.f.senal) p('  · Señal de emergencia enviada y confirmada', 'sistema');
      vacia();
      p('  «Si estás escuchando esto, soy tú. No sé cómo explicarlo,', 'voz');
      p('   pero NO actives el soporte vital. Confía en mí. Por favor.»', 'voz');
      if (s.fase === 'emergencia') {
        vacia();
        p('  Procedimiento disponible: PERFUSION priorizada (riesgo extremo).', 'aviso');
      }
    }

    function listaPistas() {
      titulo(`Pistas · ${s.pistas.size}/${TOTAL_PISTAS}`);
      if (!s.pistas.size) { p('Todavía nada concreto. Examina lo que no encaje.', 'dim'); return; }
      for (const k of s.pistas) p(`· ${PISTAS[k]}`);
    }

    function pista(clave) {
      if (s.pistas.has(clave)) return;
      s.pistas.add(clave);
      p(`[PISTA ${s.pistas.size}/${TOTAL_PISTAS}] ${PISTAS[clave]}`, 'pista');
    }

    // Pistas suaves según el punto de la historia: orientan sin dar la orden exacta.
    function pensar() {
      const f = s.f;
      titulo('Piensas');
      if (s.fase === 'llegada') {
        if (!f.diagnostico) p('Primero, lo de siempre: el diagnóstico en la sala de mantenimiento.');
        else p('Alguien tocó los sistemas a mano. La sala de control debería decirte qué pasó.');
        if (s.pistas.size < 3) p('Y ese polvo… en una estación automática no debería haber nada así.', 'dim');
        return;
      }
      if (s.fase === 'emergencia') {
        if (!f.camaras) p('Treinta minutos. Antes de actuar necesitas saber qué pasó: las cámaras.');
        else if (!f.drones) {
          if (!f.manual) p('Las comunicaciones están muertas. La compañía siempre tiene un plan B para sus estaciones; los manuales de mantenimiento lo dirán.');
          else if (!f.placa) p('El código de baliza está en la placa del generador, en la sala de máquinas.');
          else p('73 y dos dígitos rayados. ¿Quién los rayó, y dejó la otra mitad en algún sitio?');
        } else if (!f.senal) p('Los drones pueden hablar con la compañía. Envía la señal.');
        else {
          p('El rescate tarda 26 horas. Solo el soporte vital da tanto aire.');
          p('O la perfusión del traje, de la que casi nadie sale. La voz era la tuya.', 'aviso');
        }
        return;
      }
      if (s.fase === 'herido') { p('Sangras por dentro. La sala médica. Ahora.', 'peligro'); return; }
      if (s.fase === 'despierto') { p('La nave está en la escotilla. No debería estar ahí.'); }
    }

    /* ── Eventos ── */

    function eventoMensaje() {
      const f = s.f;
      f.mensaje = true;
      s.fase = 'emergencia';
      s.o2 = O2_INICIAL;
      titulo('Sala de control');
      p('De todas las pantallas, solo una está encendida. Te acercas a leerla.');
      pausa(900);
      p('La sala se ilumina en rojo.', 'peligro');
      p('Un mensaje entra en tu traje y toma el control maestro. Se reproduce un audio.', 'peligro');
      pausa(1200);
      p('  «Si estás escuchando esto, soy tú.', 'voz');
      p('   No sé cómo explicarlo, pero NO actives el soporte vital.', 'voz');
      p('   Confía en mí. Por favor.»', 'voz');
      pausa(1400);
      p('Al mismo tiempo, uno de tus tanques de oxígeno sale expulsado del traje y se vacía', 'peligro');
      p('en segundos.', 'peligro');
      p(`[TRAJE] OXÍGENO RESTANTE: ${O2_INICIAL} MINUTOS`, 'peligro');
      pausa(1100);
      p('La sala vuelve a una luz fría y todas las pantallas se encienden.');
      p('Una te hiela la sangre: tu nave ya no está acoplada a Tarsis.', 'peligro');
      vacia();
      p('Desde ahora, cada acción consume oxígeno. Usa PENSAR si no sabes por dónde seguir.', 'dim');
      salidas();
    }

    function activarSoporte() {
      s.f.explosion = true;
      titulo('Soporte vital');
      p('Diriges todos los recursos de Tarsis a la sala de control y lo activas.');
      p('La sala empieza a llenarse de oxígeno. El traje abre una ranura en la espalda para');
      p('reabastecerse. El alivio te recorre el cuerpo…');
      pausa(1800);
      p('…hasta que oyes el chispeo de un cortocircuito.', 'aviso');
      pausa(1400);
      p('LA SALA EXPLOTA.', 'explosion');
      pausa(1200);
      p('La onda te estrella contra la pared. Todos los sistemas del traje se marcan en rojo.', 'peligro');
      p('El traje alcanzó a llenar un 15 % del tanque. Tienes hemorragias internas.', 'peligro');
      p('[TRAJE] Sedante administrado. Adrenalina administrada.', 'sistema');
      vacia();
      p('Tu traje humea. Las juntas pierden lubricante.', 'aviso');
      p('Tienes que llegar a la sala médica.', 'peligro');
      s.fase = 'herido';
      s.o2 = O2_TRAS_EXPLOSION;
      s.sala = 'CONTROL';
    }

    function eventoMedica() {
      titulo('Sala médica');
      p('Te arrastras por el pasillo central dejando un rastro oscuro.');
      p('La sala médica está ordenada. Impecable. Como si nadie la hubiera tocado.', 'aviso');
      p('Tu estado hace caer el instrumental. Te sostienes del armario de los sueros y te');
      p('inyectas las seis ampollas de acelerante.');
      p('Te recuestas en la camilla.');
      pausa(1600);
      p('Pierdes el conocimiento.', 'dim');
      pausa(2600);
      p('…', 'dim');
      pausa(2600);
      p('Una descarga del traje te despierta.', 'aviso');
      p('Las alertas médicas han cesado. Tus heridas están mucho mejor de lo que deberían.');
      vacia();
      if (!s.f.senal) return deriva();
      p('[TRAJE] Enlace con la nave: RESTABLECIDO', 'sistema');
      p('[TARSIS] Nave acoplada en la escotilla de acceso.', 'sistema');
      vacia();
      p('No entiendes cómo, pero tu nave está aquí.');
      s.f.naveVuelta = true;
      s.fase = 'despierto';
      salidas();
    }

    function eventoNave() {
      titulo('Escotilla de acceso');
      p('Tu nave está acoplada, como si nunca se hubiera ido. Al despresurizar el');
      p('compartimento, el traje muestra una sugerencia:');
      vacia();
      p('  «Misión terminada. ¿Desea grabar un mensaje?»', 'sistema');
      vacia();
      pedir('grabar', '¿Grabar el mensaje? (SI / NO)');
    }

    function grabar() {
      if (s.fase === 'despierto' && s.sala === 'ESCOTILLA') return eventoNave();
      p('Ahora no hay nada que grabar.', 'dim');
    }

    function perfusion() {
      if (s.fase !== 'emergencia') { p('El traje no ofrece ese procedimiento ahora.', 'dim'); return; }
      titulo('Perfusión priorizada');
      p('El traje te induce un coma y reduce tu consumo al mínimo. Casi nadie despierta.');
      pedir('perfusion', '¿Iniciar la perfusión? (SI / NO)');
    }

    function hacerPerfusion() {
      titulo('Perfusión priorizada');
      p('Obedeces a la voz. El traje te inyecta el compuesto y el frío sube por tus brazos.');
      pausa(2200);
      if (!s.f.senal) return asfixia(true);
      p('…', 'dim');
      pausa(2400);
      p('Despiertas en la nave de rescate. Te dicen que tuviste suerte: uno de cada cien.');
      p('Nadie encuentra en Tarsis al hombre del traje quemado.');
      p('Tu nave aparece intacta, a la deriva, cerca de los anillos.');
      vacia();
      p('En el registro del traje hay un mensaje con tu voz. Uno que nunca grabaste.', 'aviso');
      terminar('paradoja');
    }

    function grabarMensaje() {
      titulo('Registro de misión');
      p('Miras los anillos de Tarsis girar a través de la escotilla. Los mismos que viste al');
      p('llegar.');
      vacia();
      p('Ahora entiendes por qué el mensaje te pidió que confiaras.');
      pausa(1600);
      p('  «Si estás escuchando esto, soy tú.»', 'voz');
      pausa(1600);
      if (s.pistas.size === TOTAL_PISTAS) {
        p('El polvo era tu traje roto. Las pisadas, las tuyas. El hombre de las cámaras');
        p('llevaba tu número porque eras tú, después de la explosión, curándote en esa');
        p('camilla. Rayaste la clave para que la encontraras. Te llevaste la nave y la');
        p('computadora de trayectorias para volver aquí, a este punto, a esta misión.');
        vacia();
        p('La voz te pidió que no activaras el soporte vital sabiendo que lo harías.');
        p('Porque tú lo hiciste. Porque siempre lo haces.', 'aviso');
        vacia();
        p('Terminas de grabar. Subes a la nave. Pones rumbo a los anillos.');
        terminar('verdad');
      } else {
        p('Grabas el mensaje palabra por palabra, sin saber del todo de dónde te salen.');
        p('Subes a tu nave. Al soltarse el acoplador, los anillos parecen girar al revés.');
        vacia();
        p(`Pistas descubiertas: ${s.pistas.size}/${TOTAL_PISTAS}. En Tarsis queda más por entender.`, 'dim');
        terminar('circulo');
      }
    }

    function deriva() {
      p('[TRAJE] Enlace con la nave: SIN SEÑAL', 'peligro');
      p('[TRAJE] Mensajes de la compañía: ninguno', 'peligro');
      vacia();
      p('Nadie sabe que estás aquí. Nadie va a traer tu nave.');
      p('El soporte de la sala médica te mantendrá con vida una semana.');
      p('Los anillos siguen girando.', 'dim');
      terminar('deriva');
    }

    function asfixia(porPerfusion) {
      if (porPerfusion) {
        p('Nadie envió ninguna señal. El coma es largo y nadie viene a despertarte.', 'dim');
      } else {
        p('[TRAJE] OXÍGENO: 0', 'peligro');
        p('El silencio llega despacio. Los anillos de Tarsis siguen girando, indiferentes.', 'dim');
      }
      terminar('asfixia');
    }

    function terminar(clave) {
      s.final = clave;
      s.fase = 'fin';
      s.confirmar = null;
      pausa(1200);
      p(`FINAL · ${FINALES[clave]}`, 'final');
      p(`Acciones: ${s.acciones + 1}${s.f.mensaje ? ` · Oxígeno restante: ${s.o2} min` : ''}.`, 'dim');
      p('Escribe JUGAR para empezar otra misión o SALIR para volver al inicio.', 'dim');
    }

    /* ── Estado para la interfaz ── */

    function objetivo() {
      const f = s.f;
      if (s.fase === 'inicio') return 'Escribe JUGAR';
      if (s.fase === 'fin') return 'Misión terminada';
      if (s.fase === 'llegada') return f.diagnostico ? 'Ir a la sala de control' : 'Revisar el diagnóstico';
      if (s.fase === 'herido') return 'Llegar a la sala médica';
      if (s.fase === 'despierto') return 'Volver a la escotilla';
      if (!f.drones) return 'Encontrar un canal de comunicación';
      if (!f.senal) return 'Pedir rescate';
      return 'Sobrevivir 26 horas';
    }

    function estado() {
      const f = s.f;
      return {
        fase: s.fase,
        sala: s.sala,
        salidas: s.sala ? SALAS[s.sala].salidas.slice() : [],
        o2: s.fase === 'emergencia' || s.fase === 'herido' ? s.o2 : null,
        o2Max: s.fase === 'herido' ? O2_TRAS_EXPLOSION : O2_INICIAL,
        pistas: s.pistas.size,
        totalPistas: TOTAL_PISTAS,
        objetivo: objetivo(),
        final: s.final,
        confirmar: s.confirmar,
        sistemas: {
          comms: f.comms ? 'cortadas' : f.mensaje ? '???' : 'en espera',
          drones: f.drones ? 'activos' : 'inactivos',
          soporte: f.explosion ? 'destruido' : 'disponible',
          nave: f.naveVuelta || (s.fase !== 'inicio' && !f.mensaje) ? 'acoplada' : f.mensaje ? 'perdida' : '—',
        },
      };
    }

    function bienvenida() {
      bloques = [];
      pausa(0);
      portada();
      return bloques;
    }

    // La pantalla de inicio: al abrir el juego y al salir de una misión.
    function portada() {
      p('TARSIS', 'logo');
      p('Estación de soporte automática · entre Ceres y Marte', 'dim');
      vacia();
      p('[MISIÓN] Revisión de parámetros · visita n.º 5', 'sistema');
      p('[OPERADOR] OPR-2217 · acceso nivel 3', 'sistema');
      vacia();
      p('Escribe JUGAR para iniciar la misión, o AYUDA para ver las órdenes.');
    }

    const vocabulario = () => [...new Set([...Object.keys(VERBOS), ...Object.keys(SALAS)])];

    return { procesar, estado, bienvenida, vocabulario };
  }

  const api = { crearJuego, FINALES, TOTAL_PISTAS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.Tarsis = api;
})(typeof window !== 'undefined' ? window : globalThis);
