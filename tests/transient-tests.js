/**
 * Pruebas del análisis transitorio (P4). Cada caso compara lo que calcula el programa
 * con la solución analítica (la fórmula de la ecuación diferencial, hecha a mano).
 *
 * Se ven en el navegador abriendo tests/pruebas-transitorio.html con un servidor local.
 * No dependen del editor ni de la página principal: solo usan js/transient/.
 */
import { solveTransient, MAX_STEPS } from '../js/transient/transient.js';

const DT = 1e-6;       // 1 µs → 1000 pasos por constante de tiempo τ = 1 ms
const T_FINAL = 5e-3;  // 5 τ

/** Circuito RC serie: 12 V, R = 1 kΩ, C = 1 µF → τ = RC = 1 ms. Nodos: 1 = fuente, 2 = entre R y C. */
const RC = {
  nodeCount: 3,
  components: [
    { id: 'V1', type: 'V', n1: 1, n2: 0, value: 12 },
    { id: 'R1', type: 'R', n1: 1, n2: 2, value: 1000 },
    { id: 'C1', type: 'C', n1: 2, n2: 0, value: 1e-6 },
  ],
};

/** Circuito RL serie: 12 V, R = 1 kΩ, L = 1 H → τ = L/R = 1 ms. */
const RL = {
  nodeCount: 3,
  components: [
    { id: 'V1', type: 'V', n1: 1, n2: 0, value: 12 },
    { id: 'R1', type: 'R', n1: 1, n2: 2, value: 1000 },
    { id: 'L1', type: 'L', n1: 2, n2: 0, value: 1 },
  ],
};

const round = (value, digits = 5) => (Math.abs(value) < 1e-12 ? 0 : Number(value.toPrecision(digits)));

/** Compara un valor calculado con el esperado, con una tolerancia absoluta. */
function check(name, got, expected, tolerance, unit) {
  return {
    name,
    expected: `${round(expected)} ${unit}`,
    got: `${round(got)} ${unit}`,
    ok: Math.abs(got - expected) <= tolerance,
  };
}

/** Valor de una serie en el instante t (los pasos están separados por DT). */
const at = (series, t) => series[Math.round(t / DT)];

/** Mayor diferencia entre la curva calculada y la fórmula, sobre todos los pasos. */
function maxError(time, values, formula) {
  let worst = 0;
  time.forEach((t, k) => {
    worst = Math.max(worst, Math.abs(values[k] - formula(t)));
  });
  return worst;
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. RC serie:  v_C(t) = V·(1 − e^(−t/RC)),   i(t) = (V/R)·e^(−t/RC)
// ─────────────────────────────────────────────────────────────────────────────
function rcTests() {
  const r = solveTransient(RC, DT, T_FINAL);
  const vC = r.nodeVoltages[2];
  const tau = 1e-3;
  const analyticV = (t) => 12 * (1 - Math.exp(-t / tau));
  const analyticI = (t) => 0.012 * Math.exp(-t / tau);
  return [
    check('v_C en t = 0 (capacitor descargado)', at(vC, 0), 0, 1e-6, 'V'),
    check('v_C en t = τ = 1 ms  (12·(1 − e⁻¹))', at(vC, 1e-3), analyticV(1e-3), 5e-3, 'V'),
    check('v_C en t = 2τ = 2 ms (12·(1 − e⁻²))', at(vC, 2e-3), analyticV(2e-3), 5e-3, 'V'),
    check('v_C en t = 5τ = 5 ms (12·(1 − e⁻⁵))', at(vC, 5e-3), analyticV(5e-3), 5e-3, 'V'),
    check('Error máximo de v_C en los 5000 pasos', maxError(r.time, vC, analyticV), 0, 5e-3, 'V'),
    check('Corriente en t = 0 (V/R, el capacitor es un corto)', at(r.currents.R1, 0), 0.012, 1e-6, 'A'),
    check('Corriente en t = τ (V/R·e⁻¹)', at(r.currents.R1, 1e-3), analyticI(1e-3), 4e-6, 'A'),
    check('Error máximo de la corriente en los 5000 pasos', maxError(r.time, r.currents.R1, analyticI), 0, 4e-6, 'A'),
    check('Serie: corriente de R1 = corriente de C1 (t = 2 ms)', at(r.currents.C1, 2e-3), at(r.currents.R1, 2e-3), 1e-9, 'A'),
  ];
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. RL serie:  i(t) = (V/R)·(1 − e^(−t/τ)),   v_L(t) = V·e^(−t/τ)
// ─────────────────────────────────────────────────────────────────────────────
function rlTests() {
  const r = solveTransient(RL, DT, T_FINAL);
  const iL = r.currents.L1;
  const tau = 1e-3;
  const analyticI = (t) => 0.012 * (1 - Math.exp(-t / tau));
  const analyticV = (t) => 12 * Math.exp(-t / tau);
  return [
    check('i_L en t = 0 (inductor sin corriente)', at(iL, 0), 0, 1e-9, 'A'),
    check('i_L en t = τ = 1 ms  (12 mA·(1 − e⁻¹))', at(iL, 1e-3), analyticI(1e-3), 5e-6, 'A'),
    check('i_L en t = 5τ = 5 ms (12 mA·(1 − e⁻⁵))', at(iL, 5e-3), analyticI(5e-3), 5e-6, 'A'),
    check('Error máximo de i_L en los 5000 pasos', maxError(r.time, iL, analyticI), 0, 5e-6, 'A'),
    check('v_L en t = 0 (el inductor es un abierto: todo el voltaje)', at(r.nodeVoltages[2], 0), 12, 1e-3, 'V'),
    check('v_L en t = τ (12·e⁻¹)', at(r.nodeVoltages[2], 1e-3), analyticV(1e-3), 5e-3, 'V'),
  ];
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. Fuente de corriente sobre R ∥ C:  v(t) = I·R·(1 − e^(−t/RC))
//    Comprueba el sentido de la fuente de corriente (de n1 a n2 por dentro).
// ─────────────────────────────────────────────────────────────────────────────
function currentSourceTests() {
  const netlist = {
    nodeCount: 2,
    components: [
      { id: 'I1', type: 'I', n1: 0, n2: 1, value: 0.001 },   // inyecta 1 mA en el nodo 1
      { id: 'R1', type: 'R', n1: 1, n2: 0, value: 1000 },
      { id: 'C1', type: 'C', n1: 1, n2: 0, value: 1e-6 },
    ],
  };
  const r = solveTransient(netlist, DT, T_FINAL);
  const analytic = (t) => 1 * (1 - Math.exp(-t / 1e-3));
  return [
    check('v en t = 0', at(r.nodeVoltages[1], 0), 0, 1e-6, 'V'),
    check('v en t = τ (1 V·(1 − e⁻¹))', at(r.nodeVoltages[1], 1e-3), analytic(1e-3), 1e-3, 'V'),
    check('v en t = 5τ (casi 1 V = I·R)', at(r.nodeVoltages[1], 5e-3), analytic(5e-3), 1e-3, 'V'),
  ];
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. Solo resistencias: divisor de voltaje 12 V, 1 kΩ y 2 kΩ. No hay "transitorio":
//    el resultado es el del DC en todos los instantes.
// ─────────────────────────────────────────────────────────────────────────────
function resistiveTests() {
  const netlist = {
    nodeCount: 3,
    components: [
      { id: 'V1', type: 'V', n1: 1, n2: 0, value: 12 },
      { id: 'R1', type: 'R', n1: 1, n2: 2, value: 1000 },
      { id: 'R2', type: 'R', n1: 2, n2: 0, value: 2000 },
    ],
  };
  const r = solveTransient(netlist, DT, 1e-5);
  const last = r.time.length - 1;
  return [
    check('Voltaje del nodo 2 en t = 0 (12·2k/3k)', r.nodeVoltages[2][0], 8, 1e-6, 'V'),
    check('Voltaje del nodo 2 en el último paso', r.nodeVoltages[2][last], 8, 1e-6, 'V'),
    check('Corriente de R1 (12 V / 3 kΩ)', r.currents.R1[last], 0.004, 1e-9, 'A'),
    check('Corriente de V1 (entrega → signo negativo)', r.currents.V1[last], -0.004, 1e-9, 'A'),
  ];
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. Convergencia: Euler hacia atrás es de primer orden, así que al dividir Δt entre 10
//    el error también debe bajar unas 10 veces.
// ─────────────────────────────────────────────────────────────────────────────
function convergenceTests() {
  const analytic = (t) => 12 * (1 - Math.exp(-t / 1e-3));
  const errorWith = (dt) => {
    const r = solveTransient(RC, dt, T_FINAL);
    return maxError(r.time, r.nodeVoltages[2], analytic);
  };
  const coarse = errorWith(1e-5);
  const fine = errorWith(1e-6);
  const ratio = coarse / fine;
  return [
    { name: 'Error con Δt = 10 µs', expected: '≈ 22 mV', got: `${round(coarse * 1000, 3)} mV`, ok: coarse > 1e-2 && coarse < 4e-2 },
    { name: 'Error con Δt = 1 µs', expected: '≈ 2.2 mV', got: `${round(fine * 1000, 3)} mV`, ok: fine > 1e-3 && fine < 4e-3 },
    { name: 'Al achicar Δt 10 veces, el error baja ≈ 10 veces', expected: 'entre 8 y 12', got: round(ratio, 3).toString(), ok: ratio > 8 && ratio < 12 },
  ];
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. Casos especiales: entradas inválidas deben dar un mensaje claro
// ─────────────────────────────────────────────────────────────────────────────
function messageOf(fn) {
  try {
    fn();
  } catch (error) {
    return error.message;
  }
  return 'no lanzó error';
}

function specialTests() {
  const withAc = {
    nodeCount: 2,
    components: [
      { id: 'VAC1', type: 'VAC', n1: 1, n2: 0, value: 10, phase: 0 },
      { id: 'R1', type: 'R', n1: 1, n2: 0, value: 100 },
    ],
  };
  const cases = [
    ['Fuente AC → error: solo admite fuentes DC', () => solveTransient(withAc, DT, 1e-3), 'DC'],
    ['Δt = 0 → error', () => solveTransient(RC, 0, 1e-3), 'Δt'],
    ['Δt mayor que el tiempo final → error', () => solveTransient(RC, 1e-3, 1e-6), 'mayor'],
    [`Más de ${MAX_STEPS} pasos → error`, () => solveTransient(RC, 1e-9, 1e-3), 'máximo'],
    ['Capacitor de 0 F → error', () => solveTransient({ nodeCount: 2, components: [{ id: 'C1', type: 'C', n1: 1, n2: 0, value: 0 }] }, DT, 1e-3), 'C1'],
  ];
  return cases.map(([name, fn, mustInclude]) => {
    const message = messageOf(fn);
    return { name, expected: `mensaje con "${mustInclude}"`, got: message, ok: message.includes(mustInclude) };
  });
}

/** Ejecuta todo y devuelve los grupos con sus resultados (mismo formato que las pruebas AC). */
export function runAllTests() {
  const groups = [
    ['RC serie (12 V, R = 1 kΩ, C = 1 µF, τ = 1 ms, Δt = 1 µs)', rcTests],
    ['RL serie (12 V, R = 1 kΩ, L = 1 H, τ = 1 ms, Δt = 1 µs)', rlTests],
    ['Fuente de corriente sobre R ∥ C (1 mA, 1 kΩ, 1 µF)', currentSourceTests],
    ['Solo resistencias (divisor de voltaje)', resistiveTests],
    ['Convergencia de Euler hacia atrás (primer orden)', convergenceTests],
    ['Casos especiales (entradas inválidas)', specialTests],
  ];
  return groups.map(([title, fn]) => {
    try {
      return { title, results: fn() };
    } catch (error) {
      return { title, results: [{ name: 'Error al ejecutar', expected: '—', got: error.message, ok: false }] };
    }
  });
}
