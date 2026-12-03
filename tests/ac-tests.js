/**
 * Pruebas del motor AC (P3). Cada caso compara lo que calcula el programa con un
 * resultado hecho a mano.
 *
 * Se ven en el navegador abriendo tests/pruebas-ac.html con Live Server.
 * No dependen del editor ni de la página principal: solo usan js/solver/.
 */
import { Complex } from '../js/solver/complex.js';
import { solveComplexLinearSystem } from '../js/solver/complex-linear.js';
import { solveAC, solveACPhasors } from '../js/solver/ac.js';

/** Tolerancia relativa: 0.1 % (los valores a mano se redondean a 4 cifras). */
const TOLERANCE = 1e-3;

/** ω = 1000 rad/s → f = 1000 / 2π ≈ 159.15 Hz. Con este ω las reactancias dan números redondos. */
const F_1000 = 1000 / (2 * Math.PI);

const close = (got, expected, scale = Math.abs(expected)) =>
  Math.abs(got - expected) <= TOLERANCE * Math.max(scale, 1e-3);

/** Compara un complejo con el esperado (re, im). */
function checkComplex(name, got, re, im) {
  const scale = Math.hypot(re, im);
  return {
    name,
    expected: `${re} + j(${im})`,
    got: `${round(got.re)} + j(${round(got.im)})`,
    ok: close(got.re, re, scale) && close(got.im, im, scale),
  };
}

/**
 * Diferencia entre dos ángulos llevada al rango (−180°, 180°]. Así +180° y −180°,
 * que son el mismo ángulo, dan diferencia 0 en vez de 360.
 */
const angleDiff = (a, b) => ((((a - b) % 360) + 540) % 360) - 180;

/** Compara un fasor {mag, phase} con el esperado (magnitud ∠ fase°). */
function checkPhasor(name, got, mag, phase, unit) {
  const phaseOk = mag === 0 || Math.abs(angleDiff(got.phase, phase)) < 0.1;
  return {
    name,
    expected: `${mag} ${unit} ∠ ${phase}°`,
    got: `${round(got.mag)} ${unit} ∠ ${got.mag < 1e-6 ? 0 : round(got.phase, 2)}°`,
    ok: close(got.mag, mag) && phaseOk,
  };
}

/** Fasor de voltaje entre dos nodos, V(a) − V(b), como { mag, phase }. */
function voltageBetween(netlist, a, b) {
  const { phasors } = solveACPhasors(netlist, F_1000);
  const v = phasors[a].sub(phasors[b]);
  return { mag: v.abs(), phase: v.phase() };
}

/** Redondea para mostrar. Los restos de redondeo (como 2e-15) se muestran como 0. */
const round = (value, decimals = 4) =>
  (Math.abs(value) < 1e-6 ? 0 : Number(value.toPrecision(decimals + 1))).toString();

// ─────────────────────────────────────────────────────────────────────────────
// 1. Clase Complex
// ─────────────────────────────────────────────────────────────────────────────
function complexTests() {
  const a = new Complex(2, 3);
  const b = new Complex(1, -1);
  const z = new Complex(3, 4);
  return [
    checkComplex('(2 + j3) + (1 − j1) = 3 + j2', a.add(b), 3, 2),
    checkComplex('(2 + j3) − (1 − j1) = 1 + j4', a.sub(b), 1, 4),
    checkComplex('(2 + j3)(1 − j1) = 5 + j1', a.mul(b), 5, 1),
    checkComplex('(2 + j3) / (1 − j1) = −0.5 + j2.5', a.div(b), -0.5, 2.5),
    checkComplex('j · j = −1', Complex.J.mul(Complex.J), -1, 0),
    { name: '|3 + j4| = 5', expected: '5', got: round(z.abs()), ok: close(z.abs(), 5) },
    { name: 'fase(3 + j4) = 53.13°', expected: '53.13°', got: `${round(z.phase())}°`, ok: close(z.phase(), 53.1301) },
    checkComplex('10∠30° = 8.660 + j5', Complex.fromPolar(10, 30), 8.660254, 5),
  ];
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. Gauss con complejos: sistema 2×2 resuelto a mano
//      (1 + j)·x1 +       x2 = 1 + j2
//            x1 + (1 − j)·x2 = 2 + j
//    Solución: x1 = 1, x2 = j
// ─────────────────────────────────────────────────────────────────────────────
function linearTests() {
  const A = [
    [new Complex(1, 1), new Complex(1, 0)],
    [new Complex(1, 0), new Complex(1, -1)],
  ];
  const b = [new Complex(1, 2), new Complex(2, 1)];
  const [x1, x2] = solveComplexLinearSystem(A, b);
  return [
    checkComplex('x1 = 1', x1, 1, 0),
    checkComplex('x2 = j', x2, 0, 1),
  ];
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. Circuitos. Nodos: 0 = tierra, 1 = + de la fuente, 2 = punto medio.
//    Fuente 10 V ∠ 0°, ω = 1000 rad/s.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * RC serie: R = 1 kΩ, C = 1 µF → X_C = 1/(ωC) = 1 kΩ
 *   Z = 1000 − j1000 = 1414.2 ∠ −45° Ω
 *   I = 10 / 1414.2∠−45° = 7.071 mA ∠ 45°
 *   V_C = I · (−j1000) = 7.071 V ∠ −45°
 */
function rcTests() {
  const netlist = {
    nodeCount: 3,
    components: [
      { id: 'V1', type: 'VAC', n1: 1, n2: 0, value: 10, phase: 0 },
      { id: 'R1', type: 'R', n1: 1, n2: 2, value: 1000 },
      { id: 'C1', type: 'C', n1: 2, n2: 0, value: 1e-6 },
    ],
  };
  const r = solveAC(netlist, F_1000);
  return [
    checkPhasor('Corriente por R1', r.currents.R1, 0.007071, 45, 'A'),
    checkPhasor('Voltaje en C1 (nodo 2)', r.nodeVoltages[2], 7.071, -45, 'V'),
    checkPhasor('Corriente de la fuente (entrega → signo opuesto)', r.currents.V1, 0.007071, -135, 'A'),
  ];
}

/**
 * RL serie: R = 100 Ω, L = 0.1 H → X_L = ωL = 100 Ω
 *   Z = 100 + j100 = 141.42 ∠ 45° Ω
 *   I = 10 / 141.42∠45° = 70.71 mA ∠ −45°
 *   V_L = I · (j100) = 7.071 V ∠ 45°
 */
function rlTests() {
  const netlist = {
    nodeCount: 3,
    components: [
      { id: 'V1', type: 'VAC', n1: 1, n2: 0, value: 10, phase: 0 },
      { id: 'R1', type: 'R', n1: 1, n2: 2, value: 100 },
      { id: 'L1', type: 'L', n1: 2, n2: 0, value: 0.1 },
    ],
  };
  const r = solveAC(netlist, F_1000);
  return [
    checkPhasor('Corriente por L1', r.currents.L1, 0.07071, -45, 'A'),
    checkPhasor('Voltaje en L1 (nodo 2)', r.nodeVoltages[2], 7.071, 45, 'V'),
  ];
}

/**
 * RLC serie en resonancia: R = 100 Ω, L = 0.1 H, C = 10 µF
 *   X_L = ωL = 100 Ω,  X_C = 1/(ωC) = 100 Ω  → se cancelan
 *   Z = 100 Ω  → I = 10/100 = 0.1 A ∠ 0°
 *   V_L = 0.1 · j100 = 10 V ∠ 90°      V_C = 0.1 · (−j100) = 10 V ∠ −90°
 * Nodos: 1 = +fuente, 2 = entre R y L, 3 = entre L y C.
 */
function rlcTests() {
  const netlist = {
    nodeCount: 4,
    components: [
      { id: 'V1', type: 'VAC', n1: 1, n2: 0, value: 10, phase: 0 },
      { id: 'R1', type: 'R', n1: 1, n2: 2, value: 100 },
      { id: 'L1', type: 'L', n1: 2, n2: 3, value: 0.1 },
      { id: 'C1', type: 'C', n1: 3, n2: 0, value: 10e-6 },
    ],
  };
  const r = solveAC(netlist, F_1000);
  return [
    checkPhasor('Corriente del circuito', r.currents.R1, 0.1, 0, 'A'),
    checkPhasor('Voltaje en C1 (nodo 3)', r.nodeVoltages[3], 10, -90, 'V'),
    checkPhasor('Corriente por L1 = por C1', r.currents.C1, 0.1, 0, 'A'),
    // En resonancia L y C juntos se comportan como un corto: V_L + V_C = 0,
    // así que el nodo 2 queda en 0 V y R1 recibe los 10 V completos de la fuente.
    checkPhasor('Nodo 2: L y C juntos se cancelan', r.nodeVoltages[2], 0, 0, 'V'),
    checkPhasor('Voltaje en L1 (nodo 2 − nodo 3)', voltageBetween(netlist, 2, 3), 10, 90, 'V'),
  ];
}

/**
 * Casos especiales:
 *   - Fuente con fase: 10 V ∠ 30° sobre una R → el nodo queda en 10 V ∠ 30°.
 *   - Fuente DC (V) en AC se vuelve corto: con R1 = R2 = 1 kΩ en serie y la fuente DC
 *     entre el nodo 2 y tierra, el nodo 2 queda en 0 V.
 *   - Fuente de corriente DC (I) en AC es abierta: no cambia nada.
 */
function specialTests() {
  const withPhase = solveAC({
    nodeCount: 2,
    components: [
      { id: 'V1', type: 'VAC', n1: 1, n2: 0, value: 10, phase: 30 },
      { id: 'R1', type: 'R', n1: 1, n2: 0, value: 1000 },
    ],
  }, 60);

  const withDcSources = solveAC({
    nodeCount: 3,
    components: [
      { id: 'V1', type: 'VAC', n1: 1, n2: 0, value: 10, phase: 0 },
      { id: 'R1', type: 'R', n1: 1, n2: 2, value: 1000 },
      { id: 'V2', type: 'V', n1: 2, n2: 0, value: 5 },
      { id: 'I1', type: 'I', n1: 1, n2: 0, value: 0.5 },
    ],
  }, 60);

  let errorMessage = 'no lanzó error';
  try {
    solveAC({ nodeCount: 2, components: [] }, 0);
  } catch (error) {
    errorMessage = error.message;
  }

  return [
    checkPhasor('Fuente 10 V ∠ 30° (nodo 1)', withPhase.nodeVoltages[1], 10, 30, 'V'),
    checkPhasor('Fuente DC → corto: nodo 2', withDcSources.nodeVoltages[2], 0, 0, 'V'),
    checkPhasor('Fuente DC → corto: corriente por R1', withDcSources.currents.R1, 0.01, 0, 'A'),
    checkPhasor('Fuente de corriente DC → abierta', withDcSources.currents.I1, 0, 0, 'A'),
    {
      name: 'Frecuencia 0 Hz → mensaje de error',
      expected: 'error',
      got: errorMessage,
      ok: errorMessage.includes('frecuencia'),
    },
  ];
}

/** Ejecuta todo y devuelve los grupos con sus resultados. */
export function runAllTests() {
  const groups = [
    ['Clase Complex', complexTests],
    ['Gauss con complejos (sistema 2×2)', linearTests],
    ['RC serie (R = 1 kΩ, C = 1 µF, ω = 1000 rad/s)', rcTests],
    ['RL serie (R = 100 Ω, L = 0.1 H, ω = 1000 rad/s)', rlTests],
    ['RLC serie en resonancia (100 Ω, 0.1 H, 10 µF)', rlcTests],
    ['Casos especiales', specialTests],
  ];
  return groups.map(([title, fn]) => {
    try {
      return { title, results: fn() };
    } catch (error) {
      return { title, results: [{ name: 'Error al ejecutar', expected: '—', got: error.message, ok: false }] };
    }
  });
}
