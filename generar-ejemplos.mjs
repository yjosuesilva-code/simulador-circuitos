
import { mkdirSync, writeFileSync } from 'node:fs';

mkdirSync('examples', { recursive: true });

function componente(id, type, value, x, y, rotation = 0) {
  const c = { id, type, x, y, rotation };

  if (type !== 'GND') c.value = value;
  if (type === 'VAC') c.phase = 0;

  return c;
}

function crearCircuito(archivo, name, description, components, rutas) {
  const wires = [];

  for (const ruta of rutas) {
    for (let i = 0; i < ruta.length - 1; i++) {
      const [x1, y1] = ruta[i];
      const [x2, y2] = ruta[i + 1];

      wires.push({
        id: `W${wires.length + 1}`,
        from: { x: x1, y: y1 },
        to: { x: x2, y: y2 }
      });
    }
  }

  const circuito = {
    name,
    description,
    components,
    wires
  };

  writeFileSync(
    `examples/${archivo}.json`,
    JSON.stringify(circuito, null, 2) + '\n',
    { flag: 'wx' }
  );

  console.log(`Creado: examples/${archivo}.json`);
}

crearCircuito(
  'resistencias-serie',
  'Resistencias en serie',
  'Fuente de 12 V. R1 = 1k, R2 = 2k y R3 = 3k. Corriente esperada: 2 mA.',
  [
    componente('V1', 'V', 12, 100, 200, 90),
    componente('R1', 'R', 1000, 200, 120),
    componente('R2', 'R', 2000, 360, 120),
    componente('R3', 'R', 3000, 460, 200, 90),
    componente('GND1', 'GND', null, 280, 300)
  ],
  [
    [[100,160],[100,120],[160,120]],
    [[240,120],[320,120]],
    [[400,120],[460,120],[460,160]],
    [[460,240],[460,280],[280,280]],
    [[280,280],[100,280],[100,240]],
    [[280,280],[280,300]]
  ]
);

crearCircuito(
  'resistencias-paralelo',
  'Resistencias en paralelo',
  'Fuente de 12 V. R1 = 1k y R2 = 2k. Corriente total esperada: 18 mA.',
  [
    componente('V1', 'V', 12, 100, 200, 90),
    componente('R1', 'R', 1000, 260, 200, 90),
    componente('R2', 'R', 2000, 420, 200, 90),
    componente('GND1', 'GND', null, 260, 300)
  ],
  [
    [[100,160],[100,120],[260,120],[420,120],[420,160]],
    [[260,120],[260,160]],
    [[100,240],[100,280],[260,280],[420,280],[420,240]],
    [[260,240],[260,280]],
    [[260,280],[260,300]]
  ]
);

crearCircuito(
  'circuito-mixto',
  'Circuito mixto',
  'R1 = 1k en serie con R2 = 2k y R3 = 2k en paralelo. Fuente de 12 V.',
  [
    componente('V1', 'V', 12, 100, 200, 90),
    componente('R1', 'R', 1000, 200, 120),
    componente('R2', 'R', 2000, 340, 200, 90),
    componente('R3', 'R', 2000, 500, 200, 90),
    componente('GND1', 'GND', null, 340, 300)
  ],
  [
    [[100,160],[100,120],[160,120]],
    [[240,120],[340,120],[500,120],[500,160]],
    [[340,120],[340,160]],
    [[100,240],[100,280],[340,280],[500,280],[500,240]],
    [[340,240],[340,280]],
    [[340,280],[340,300]]
  ]
);

crearCircuito(
  'puente-wheatstone',
  'Puente de Wheatstone',
  'Puente equilibrado con cuatro resistencias de 1k y fuente de 10 V. Los puntos medios tienen 5 V.',
  [
    componente('V1', 'V', 10, 100, 260, 90),
    componente('R1', 'R', 1000, 260, 180, 90),
    componente('R2', 'R', 1000, 260, 340, 90),
    componente('R3', 'R', 1000, 460, 180, 90),
    componente('R4', 'R', 1000, 460, 340, 90),
    componente('GND1', 'GND', null, 260, 440)
  ],
  [
    [[100,220],[100,100],[260,100],[460,100],[460,140]],
    [[260,100],[260,140]],
    [[260,220],[260,300]],
    [[460,220],[460,300]],
    [[100,300],[100,420],[260,420],[460,420],[460,380]],
    [[260,380],[260,420]],
    [[260,420],[260,440]]
  ]
);

crearCircuito(
  'filtro-rc-pasa-altos',
  'Filtro RC pasa altos (AC)',
  'Fuente AC de 10 V, C1 = 1uF y R1 = 1k. Frecuencia de corte: 159.15 Hz.',
  [
    componente('VAC1', 'VAC', 10, 100, 200, 90),
    componente('C1', 'C', 1e-6, 200, 120),
    componente('R1', 'R', 1000, 300, 200, 90),
    componente('GND1', 'GND', null, 200, 300)
  ],
  [
    [[100,160],[100,120],[160,120]],
    [[240,120],[300,120],[300,160]],
    [[100,240],[100,280],[200,280],[300,280],[300,240]],
    [[200,280],[200,300]]
  ]
);

crearCircuito(
  'circuito-rl',
  'Circuito RL en serie (AC)',
  'Fuente AC de 10 V, R1 = 100 ohm y L1 = 100 mH.',
  [
    componente('VAC1', 'VAC', 10, 100, 200, 90),
    componente('R1', 'R', 100, 200, 120),
    componente('L1', 'L', 0.1, 300, 200, 90),
    componente('GND1', 'GND', null, 200, 300)
  ],
  [
    [[100,160],[100,120],[160,120]],
    [[240,120],[300,120],[300,160]],
    [[100,240],[100,280],[200,280],[300,280],[300,240]],
    [[200,280],[200,300]]
  ]
);

crearCircuito(
  'circuito-rlc',
  'Circuito RLC en serie (AC)',
  'Fuente AC de 10 V, R1 = 100 ohm, L1 = 100 mH y C1 = 10uF. Resonancia: 159.15 Hz.',
  [
    componente('VAC1', 'VAC', 10, 100, 200, 90),
    componente('R1', 'R', 100, 200, 120),
    componente('L1', 'L', 0.1, 360, 120),
    componente('C1', 'C', 10e-6, 460, 200, 90),
    componente('GND1', 'GND', null, 280, 300)
  ],
  [
    [[100,160],[100,120],[160,120]],
    [[240,120],[320,120]],
    [[400,120],[460,120],[460,160]],
    [[460,240],[460,280],[280,280]],
    [[280,280],[100,280],[100,240]],
    [[280,280],[280,300]]
  ]
);

console.log('\nBiblioteca de ejemplos generada.');
