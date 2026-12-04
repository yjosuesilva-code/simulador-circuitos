
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { Circuit } from '../js/model/circuit.js';
import { parseValue } from '../js/model/units.js';
import { validateCircuit } from '../js/model/validation.js';

import {
  validateFile,
  serializeCircuit,
  parseCircuit,
  loadCircuit
} from '../js/model/storage.js';

import { solveDC } from '../js/solver/dc.js';
import { solveAC } from '../js/solver/ac.js';

let correctas = 0;
let fallidas = 0;

async function prueba(nombre, funcion) {
  try {
    await funcion();
    correctas++;
    console.log(`OK: ${nombre}`);
  } catch (error) {
    fallidas++;
    console.error(`ERROR: ${nombre}`);
    console.error(`  ${error.message}`);
  }
}

function aproximadamente(actual, esperado, tolerancia = 1e-8) {
  assert.ok(
    Math.abs(actual - esperado) <= tolerancia,
    `Esperado: ${esperado}, obtenido: ${actual}`
  );
}

function leerEjemplo(nombre) {
  const url = new URL(
    `../examples/${nombre}.json`,
    import.meta.url
  );

  return parseCircuit(readFileSync(url, 'utf8'));
}

function crearDivisor() {
  return new Circuit(leerEjemplo('divisor-voltaje'));
}

console.log('\n===== PRUEBAS DE UNIDADES =====\n');

await prueba('Interpretar 4.7k', () => {
  assert.equal(parseValue('4.7k'), 4700);
});

await prueba('Interpretar 10u', () => {
  aproximadamente(parseValue('10u'), 0.00001, 1e-12);
});

await prueba('Interpretar 100m', () => {
  aproximadamente(parseValue('100m'), 0.1);
});

await prueba('Interpretar 2M', () => {
  assert.equal(parseValue('2M'), 2000000);
});

await prueba('Interpretar notacion cientifica', () => {
  assert.equal(parseValue('1e3'), 1000);
});

await prueba('Rechazar texto invalido', () => {
  assert.ok(Number.isNaN(parseValue('4kabc')));
});

await prueba('Rechazar valor vacio', () => {
  assert.ok(Number.isNaN(parseValue('')));
});

console.log('\n===== PRUEBAS DEL MODELO =====\n');

await prueba('Actualizar resistencia', () => {
  const circuito = crearDivisor();

  assert.equal(circuito.updateValue('R2', 4000), true);
  assert.equal(circuito.getComponent('R2').value, 4000);
});

await prueba('Rechazar valor negativo', () => {
  const circuito = crearDivisor();

  assert.equal(circuito.updateValue('R2', -100), false);
  assert.equal(circuito.getComponent('R2').value, 2000);
});

await prueba('Rechazar valor cero', () => {
  const circuito = crearDivisor();

  assert.equal(circuito.updateValue('R2', 0), false);
});

await prueba('Rechazar NaN', () => {
  const circuito = crearDivisor();

  assert.equal(circuito.updateValue('R2', NaN), false);
});

await prueba('Rechazar Infinity', () => {
  const circuito = crearDivisor();

  assert.equal(circuito.updateValue('R2', Infinity), false);
});

await prueba('Rechazar componente inexistente', () => {
  const circuito = crearDivisor();

  assert.equal(circuito.updateValue('R99', 1000), false);
});

await prueba('Deshacer cambio de valor', () => {
  const circuito = crearDivisor();

  circuito.updateValue('R2', 4000);
  circuito.undo();

  assert.equal(circuito.getComponent('R2').value, 2000);
});

await prueba('Rehacer cambio de valor', () => {
  const circuito = crearDivisor();

  circuito.updateValue('R2', 4000);
  circuito.undo();
  circuito.redo();

  assert.equal(circuito.getComponent('R2').value, 4000);
});

await prueba('Notificar cambio de valor', () => {
  const circuito = crearDivisor();

  let notificaciones = 0;

  circuito.onChange(() => notificaciones++);
  circuito.updateValue('R2', 4000);

  assert.equal(notificaciones, 1);
});

await prueba('Crear circuito nuevo', () => {
  const circuito = crearDivisor();

  circuito.replaceCircuit({
    components: [],
    wires: []
  });

  assert.equal(circuito.components.length, 0);
  assert.equal(circuito.wires.length, 0);
});

await prueba('Recuperar circuito anterior', () => {
  const circuito = crearDivisor();
  const original = circuito.snapshot();

  circuito.replaceCircuit({
    components: [],
    wires: []
  });

  circuito.undo();

  assert.deepEqual(circuito.snapshot(), original);
});

console.log('\n===== VALIDACIONES ELECTRICAS =====\n');

await prueba('Aceptar circuito valido', () => {
  const circuito = crearDivisor();

  assert.doesNotThrow(() => {
    validateCircuit(circuito.toModel());
  });
});

await prueba('Rechazar circuito vacio', () => {
  const circuito = new Circuit();

  assert.throws(() => {
    validateCircuit(circuito.toModel());
  }, /agrega componentes/i);
});

await prueba('Detectar ausencia de tierra', () => {
  const data = leerEjemplo('divisor-voltaje');

  data.components = data.components.filter(
    c => c.type !== 'GND'
  );

  const circuito = new Circuit(data);

  assert.throws(() => {
    validateCircuit(circuito.toModel());
  }, /tierra/i);
});

await prueba('Detectar valor invalido', () => {
  const data = leerEjemplo('divisor-voltaje');

  data.components.find(c => c.id === 'R1').value = NaN;

  const circuito = new Circuit(data);

  assert.throws(() => {
    validateCircuit(circuito.toModel());
  }, /valor/i);
});

await prueba('Detectar componente aislado', () => {
  const data = leerEjemplo('divisor-voltaje');

  data.components.push({
    id: 'R99',
    type: 'R',
    value: 1000,
    x: 600,
    y: 400,
    rotation: 0
  });

  const circuito = new Circuit(data);

  assert.throws(() => {
    validateCircuit(circuito.toModel());
  }, /aislado/i);
});

await prueba('Detectar terminal desconectado', () => {
  const data = leerEjemplo('divisor-voltaje');

  data.wires = data.wires.filter(
    w => w.id !== 'W1'
  );

  const circuito = new Circuit(data);

  assert.throws(() => {
    validateCircuit(circuito.toModel());
  }, /terminal sin conectar/i);
});

console.log('\n===== ALMACENAMIENTO Y SEGURIDAD =====\n');

await prueba('Serializar y recuperar circuito', () => {
  const circuito = crearDivisor();

  const json = serializeCircuit(circuito);
  const recuperado = new Circuit(parseCircuit(json));

  assert.deepEqual(
    recuperado.snapshot(),
    circuito.snapshot()
  );
});

await prueba('Rechazar JSON mal formado', () => {
  assert.throws(() => {
    parseCircuit('{archivo incorrecto}');
  });
});

await prueba('Rechazar estructura incompleta', () => {
  assert.throws(() => {
    validateFile({ components: [] });
  });
});

await prueba('Rechazar componente desconocido', () => {
  const data = leerEjemplo('divisor-voltaje');

  data.components[0].type = 'INVALIDO';

  assert.throws(() => validateFile(data));
});

await prueba('Rechazar identificadores duplicados', () => {
  const data = leerEjemplo('divisor-voltaje');

  data.components.push({
    ...data.components[0]
  });

  assert.throws(() => validateFile(data));
});

await prueba('Rechazar rotacion incorrecta', () => {
  const data = leerEjemplo('divisor-voltaje');

  data.components[0].rotation = 45;

  assert.throws(() => validateFile(data));
});

await prueba('Rechazar coordenadas invalidas', () => {
  const data = leerEjemplo('divisor-voltaje');

  data.components[0].x = Infinity;

  assert.throws(() => validateFile(data));
});

await prueba('Rechazar valores negativos en JSON', () => {
  const data = leerEjemplo('divisor-voltaje');

  data.components[0].value = -10;

  assert.throws(() => validateFile(data));
});

await prueba('Rechazar cable diagonal', () => {
  const data = leerEjemplo('divisor-voltaje');

  data.wires[0].to.x += 20;

  assert.throws(() => validateFile(data));
});

await prueba('Rechazar cable de longitud cero', () => {
  const data = leerEjemplo('divisor-voltaje');

  data.wires[0].to = {
    ...data.wires[0].from
  };

  assert.throws(() => validateFile(data));
});

await prueba('Eliminar propiedades no autorizadas', () => {
  const data = leerEjemplo('divisor-voltaje');

  data.components[0].extra = 'dato externo';

  const limpio = validateFile(data);

  assert.equal(
    Object.hasOwn(limpio.components[0], 'extra'),
    false
  );
});

await prueba('Rechazar archivo superior a 2 MB', async () => {
  await assert.rejects(
    () => loadCircuit({
      size: 2 * 1024 * 1024 + 1
    }),
    /2 MB/i
  );
});

await prueba('Cargar archivo JSON valido', async () => {
  const circuito = crearDivisor();
  const json = serializeCircuit(circuito);

  const archivo = new Blob([json], {
    type: 'application/json'
  });

  const recuperado = new Circuit(
    await loadCircuit(archivo)
  );

  assert.deepEqual(
    recuperado.snapshot(),
    circuito.snapshot()
  );
});

console.log('\n===== SIMULACIONES DC =====\n');

const casosDC = [
  ['divisor-voltaje', 'V1', 0.004],
  ['resistencias-serie', 'V1', 0.002],
  ['resistencias-paralelo', 'V1', 0.018],
  ['circuito-mixto', 'V1', 0.006],
  ['puente-wheatstone', 'V1', 0.010]
];

for (const [archivo, fuente, esperado] of casosDC) {
  await prueba(`Simular ${archivo}`, () => {
    const circuito = new Circuit(leerEjemplo(archivo));

    const netlist = validateCircuit(
      circuito.toModel()
    );

    const resultado = solveDC(netlist);

    aproximadamente(
      Math.abs(resultado.currents[fuente]),
      esperado
    );
  });
}

console.log('\n===== SIMULACIONES AC =====\n');

const frecuencia = 1000 / (2 * Math.PI);

const casosAC = [
  ['filtro-rc-ac', 0.01 / Math.sqrt(2)],
  ['filtro-rc-pasa-altos', 0.01 / Math.sqrt(2)],
  ['circuito-rl', 0.1 / Math.sqrt(2)],
  ['circuito-rlc', 0.1]
];

for (const [archivo, esperado] of casosAC) {
  await prueba(`Simular ${archivo}`, () => {
    const circuito = new Circuit(leerEjemplo(archivo));

    const netlist = validateCircuit(
      circuito.toModel()
    );

    const resultado = solveAC(netlist, frecuencia);

    aproximadamente(
      resultado.currents.VAC1.mag,
      esperado
    );
  });
}

console.log('\n==============================');
console.log('RESULTADOS FINALES');
console.log('==============================');
console.log(`Correctas: ${correctas}`);
console.log(`Fallidas: ${fallidas}`);
console.log(`Total: ${correctas + fallidas}`);

if (fallidas === 0) {
  console.log('TODAS LAS PRUEBAS SUPERADAS');
} else {
  console.log('EXISTEN PRUEBAS FALLIDAS');
  process.exitCode = 1;
}

