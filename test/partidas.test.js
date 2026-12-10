// Juega partidas completas y comprueba que cada final es alcanzable y el oxígeno cuadra.
// Uso: node --test test/
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { crearJuego, TOTAL_PISTAS } = require('../tarsis.js');

function jugar(ordenes) {
  const juego = crearJuego();
  const texto = [];
  for (const o of ordenes) {
    for (const b of juego.procesar(o)) for (const l of b.lineas) texto.push(l.texto);
  }
  return { estado: juego.estado(), texto: texto.join('\n') };
}

const LLEGADA_EXPLORADA = [
  'JUGAR', 'IR PASILLO', 'EXAMINAR POLVO', 'EXAMINAR PISADAS', 'MANTENIMIENTO',
  'IR A LA SALA MÉDICA', 'EXAMINAR QUEMADURAS', 'EXAMINAR CAMILLA', 'MANTENIMIENTO',
  'LEER MANUAL', 'MAQUINAS', 'EXAMINAR PLACA', 'MANTENIMIENTO', 'PASILLO',
  'IR CONTROL',
];
const INVESTIGAR = ['EXAMINAR MENSAJE', 'EXAMINAR PANTALLAS', 'AMPLIAR GRABACION', 'COMPUTO', 'BUSCAR', 'CONTROL'];
const PEDIR_RESCATE = ['PASILLO', 'MANTENIMIENTO', 'MAQUINAS', 'USAR PANEL', '7319', 'ENVIAR SEÑAL'];
const VOLVER_A_CONTROL = ['MANTENIMIENTO', 'PASILLO', 'CONTROL'];
const SOPORTE = ['USAR SOPORTE', 'SI'];
const CERRAR_BUCLE = ['PASILLO', 'MANTENIMIENTO', 'MEDICA', 'MANTENIMIENTO', 'PASILLO', 'ESCOTILLA', 'SI'];

test('final verdadero: todas las pistas y el bucle cerrado', () => {
  const { estado, texto } = jugar([...LLEGADA_EXPLORADA, ...INVESTIGAR, ...PEDIR_RESCATE, ...VOLVER_A_CONTROL, ...SOPORTE, ...CERRAR_BUCLE]);
  assert.equal(estado.pistas, TOTAL_PISTAS);
  assert.equal(estado.final, 'verdad', texto.slice(-400));
});

test('el círculo: sin todas las pistas', () => {
  const { estado } = jugar([...LLEGADA_EXPLORADA, ...PEDIR_RESCATE, ...VOLVER_A_CONTROL, ...SOPORTE, ...CERRAR_BUCLE]);
  assert.equal(estado.final, 'circulo');
});

test('herido: el oxígeno tras la explosión alcanza para llegar a la médica con un error', () => {
  const { estado } = jugar(['JUGAR', 'PASILLO', 'CONTROL', ...SOPORTE, 'COMPUTO', 'CONTROL', 'PASILLO', 'MANTENIMIENTO', 'MEDICA']);
  assert.equal(estado.final, 'deriva');
});

test('a la deriva: soporte vital sin pedir rescate', () => {
  const { estado } = jugar(['JUGAR', 'PASILLO', 'CONTROL', ...SOPORTE, 'PASILLO', 'MANTENIMIENTO', 'MEDICA']);
  assert.equal(estado.final, 'deriva');
});

test('paradoja: perfusión tras pedir rescate', () => {
  const { estado } = jugar([...LLEGADA_EXPLORADA, ...PEDIR_RESCATE, 'PERFUSION', 'SI']);
  assert.equal(estado.final, 'paradoja');
});

test('silencio: el oxígeno se agota', () => {
  const vueltas = Array.from({ length: 40 }, (_, i) => (i % 2 ? 'CONTROL' : 'COMPUTO'));
  const { estado } = jugar(['JUGAR', 'PASILLO', 'CONTROL', ...vueltas]);
  assert.equal(estado.final, 'asfixia');
});

test('dificultad: quien llega sin explorar aún puede lograr el final verdadero', () => {
  // Peor orden razonable: todo se descubre después del mensaje, con un viaje de más a máquinas.
  const ruta = [
    'JUGAR', 'PASILLO', 'CONTROL',
    ...INVESTIGAR,
    'PASILLO', 'EXAMINAR POLVO', 'EXAMINAR PISADAS', 'MANTENIMIENTO', 'LEER MANUAL', 'MAQUINAS', 'EXAMINAR PLACA', 'USAR PANEL',
    'MANTENIMIENTO', 'MEDICA', 'EXAMINAR QUEMADURAS', 'EXAMINAR CAMILLA', 'MANTENIMIENTO', 'MAQUINAS',
    '7319', 'ENVIAR SEÑAL', ...VOLVER_A_CONTROL, ...SOPORTE, ...CERRAR_BUCLE,
  ];
  const { estado, texto } = jugar(ruta);
  assert.equal(estado.final, 'verdad', texto.slice(-400));
});

test('las órdenes inválidas, gratuitas y erróneas no gastan oxígeno', () => {
  const juego = crearJuego();
  for (const o of ['JUGAR', 'PASILLO', 'CONTROL']) juego.procesar(o);
  const antes = juego.estado().o2;
  for (const o of ['BAILAR', 'MIRAR', 'PENSAR', 'TRAJE', 'PISTAS', 'AYUDA', 'IR MAQUINAS', 'EXAMINAR NADA']) juego.procesar(o);
  assert.equal(juego.estado().o2, antes);
});

test('el código suelto gasta oxígeno igual que CODIGO <n>', () => {
  const juego = crearJuego();
  for (const o of ['JUGAR', 'PASILLO', 'CONTROL', 'PASILLO', 'MANTENIMIENTO', 'MAQUINAS', 'USAR PANEL']) juego.procesar(o);
  const antes = juego.estado().o2;
  juego.procesar('1234');
  assert.equal(juego.estado().o2, antes - 1);
});

test('salir vuelve a la pantalla de inicio, durante la misión y al terminarla', () => {
  const juego = crearJuego();
  juego.procesar('JUGAR');
  juego.procesar('SALIR');
  const portada = juego.procesar('SI').flatMap((b) => b.lineas.map((l) => l.tipo));
  assert.ok(portada.includes('logo'));
  assert.equal(juego.estado().fase, 'inicio');
  for (const o of ['JUGAR', 'PASILLO', 'CONTROL', 'USAR SOPORTE', 'SI', 'PASILLO', 'MANTENIMIENTO', 'MEDICA']) juego.procesar(o);
  assert.ok(juego.estado().final);
  assert.ok(juego.procesar('SALIR').flatMap((b) => b.lineas.map((l) => l.tipo)).includes('logo'));
  assert.equal(juego.estado().fase, 'inicio');
});
