/**
 * Análisis transitorio: evolución en el tiempo de v(t) e i(t) desde t = 0 hasta tFinal.
 *
 * Método: Euler hacia atrás (backward Euler). El tiempo se divide en pasos de tamaño Δt y,
 * en cada paso, el circuito se resuelve como un circuito RESISTIVO (con el mismo MnaSystem
 * y el mismo solveLinearSystem del DC). Para lograrlo, cada componente con memoria se
 * reemplaza por un modelo equivalente que depende del estado del paso anterior:
 *
 *   R → conductancia 1/R
 *   C → conductancia g = C/Δt  en paralelo con una fuente de corriente g·vPrev
 *       (sale de i = C·(v − vPrev)/Δt, la derivada aproximada con el paso anterior)
 *   L → conductancia g = Δt/L  en paralelo con una fuente de corriente iPrev
 *       (sale de i = iPrev + (Δt/L)·v)
 *   V → fuente de voltaje (rama extra), igual que en DC
 *   I → fuente de corriente
 *
 * Condiciones iniciales (ARQUITECTURA.md §1): capacitores descargados (0 V), inductores
 * sin corriente (0 A) y las fuentes se encienden en t = 0.
 *
 * Solo admite fuentes DC. Una fuente AC (VAC) no tiene sentido aquí: el transitorio
 * parte de cero con fuentes constantes.
 */
import { MnaSystem } from '../solver/mna.js';
import { solveLinearSystem } from '../solver/linear.js';

/** Máximo de pasos: con más, el navegador se queda pensando demasiado tiempo. */
export const MAX_STEPS = 20000;

/**
 * Para el instante t = 0 se resuelve un paso "infinitamente corto" (Δt · este factor):
 * el capacitor se comporta como una fuente de su voltaje inicial (0 V) y el inductor como
 * un circuito abierto (0 A). Así se obtiene el estado justo después de encender las fuentes.
 */
const INITIAL_STEP_FACTOR = 1e-6;

/** Fracción del valor máximo de una magnitud por debajo de la cual su valor en t = 0 se toma como 0. */
const ROUNDOFF_RATIO = 1e-6;

/**
 * @param {{nodeCount: number, components: Array}} netlist  ver ARQUITECTURA.md §5.3
 * @param {number} dt      paso de tiempo en segundos (mayor que 0)
 * @param {number} tFinal  tiempo final en segundos (mayor o igual que dt)
 * @returns {{mode: 'transient', time: number[],
 *            nodeVoltages: number[][],          // [nodo][paso], con el paso 0 en t = 0
 *            currents: Object<string, number[]>}} // [id][paso], de n1 hacia n2
 */
export function solveTransient(netlist, dt, tFinal) {
  const { nodeCount, components } = netlist;
  validateInputs(components, dt, tFinal);

  // Igual que en dc.js: las fuentes de voltaje necesitan una rama extra.
  const branchOf = new Map();
  for (const comp of components) {
    if (comp.type === 'V') branchOf.set(comp.id, branchOf.size);
  }

  // Memoria de cada componente: C guarda su voltaje anterior, L su corriente anterior.
  const state = {};
  for (const comp of components) state[comp.id] = 0;

  const steps = Math.round(tFinal / dt);
  const time = [0];
  const nodeVoltages = Array.from({ length: nodeCount }, () => []);
  const currents = {};
  for (const comp of components) currents[comp.id] = [];

  const record = ({ voltages, componentCurrents }) => {
    voltages.forEach((v, node) => nodeVoltages[node].push(v));
    for (const comp of components) currents[comp.id].push(componentCurrents[comp.id]);
  };

  // t = 0: el estado inicial (sin actualizar la memoria: sigue en cero).
  record(solveStep(netlist, branchOf, dt * INITIAL_STEP_FACTOR, state));

  // t = Δt, 2Δt, ... Se calcula como k·Δt (y no sumando Δt) para no acumular error de redondeo.
  for (let k = 1; k <= steps; k++) {
    const step = solveStep(netlist, branchOf, dt, state);
    record(step);
    time.push(k * dt);

    // La solución de este paso es la memoria del siguiente.
    for (const comp of components) {
      if (comp.type === 'C') {
        state[comp.id] = step.voltages[comp.n1] - step.voltages[comp.n2];
      } else if (comp.type === 'L') {
        state[comp.id] = step.componentCurrents[comp.id];
      }
    }
  }

  // El paso minúsculo del instante t = 0 deja restos de redondeo (1.2e-8 V donde debería haber 0 V).
  nodeVoltages.forEach(zeroRoundoffAtStart);
  Object.values(currents).forEach(zeroRoundoffAtStart);

  return { mode: 'transient', time, nodeVoltages, currents };
}

/**
 * Si el valor en t = 0 es mucho menor que lo que alcanza la misma magnitud durante la
 * simulación, es un resto de redondeo y se toma como 0.
 */
function zeroRoundoffAtStart(series) {
  const scale = series.slice(1).reduce((max, value) => Math.max(max, Math.abs(value)), 0);
  if (Math.abs(series[0]) < ROUNDOFF_RATIO * scale) series[0] = 0;
}

/** Resuelve un paso de tiempo: arma el sistema con los modelos equivalentes y lo resuelve. */
function solveStep(netlist, branchOf, dt, state) {
  const { nodeCount, components } = netlist;
  const system = new MnaSystem(nodeCount, branchOf.size);

  for (const comp of components) {
    const { n1, n2, value } = comp;
    switch (comp.type) {
      case 'R':
        system.addConductance(n1, n2, 1 / value);
        break;
      case 'C': {
        const g = value / dt;
        system.addConductance(n1, n2, g);
        // La fuente g·vPrev inyecta corriente en n1 (de ahí el orden n2 → n1).
        system.addCurrentSource(n2, n1, g * state[comp.id]);
        break;
      }
      case 'L': {
        const g = dt / value;
        system.addConductance(n1, n2, g);
        system.addCurrentSource(n1, n2, state[comp.id]);
        break;
      }
      case 'V':
        system.addVoltageSource(n1, n2, value, branchOf.get(comp.id));
        break;
      case 'I':
        system.addCurrentSource(n1, n2, value);
        break;
      default:
        throw new Error(`Tipo de componente no soportado en el transitorio: "${comp.type}" (${comp.id})`);
    }
  }

  const x = solveLinearSystem(system.A, system.b);
  const voltages = system.nodeVoltagesFrom(x);

  const componentCurrents = {};
  for (const comp of components) {
    const voltage = voltages[comp.n1] - voltages[comp.n2];
    switch (comp.type) {
      case 'R': componentCurrents[comp.id] = voltage / comp.value; break;
      case 'C': componentCurrents[comp.id] = (comp.value / dt) * (voltage - state[comp.id]); break;
      case 'L': componentCurrents[comp.id] = state[comp.id] + (dt / comp.value) * voltage; break;
      case 'I': componentCurrents[comp.id] = comp.value; break;
      default: componentCurrents[comp.id] = system.branchCurrentFrom(x, branchOf.get(comp.id)); // V
    }
  }

  return { voltages, componentCurrents };
}

function validateInputs(components, dt, tFinal) {
  if (!Number.isFinite(dt) || dt <= 0) {
    throw new RangeError('El paso de tiempo Δt debe ser un número mayor que 0.');
  }
  if (!Number.isFinite(tFinal) || tFinal <= 0) {
    throw new RangeError('El tiempo final debe ser un número mayor que 0.');
  }
  if (dt > tFinal) {
    throw new RangeError('El paso Δt no puede ser mayor que el tiempo final.');
  }
  const steps = Math.round(tFinal / dt);
  if (steps > MAX_STEPS) {
    throw new RangeError(
      `Con ese Δt la simulación necesita ${steps} pasos (el máximo es ${MAX_STEPS}). ` +
      'Aumenta Δt o reduce el tiempo final.'
    );
  }
  for (const comp of components) {
    if (comp.type === 'VAC') {
      throw new Error(
        `El transitorio solo admite fuentes DC. Reemplaza la fuente AC (${comp.id}) por una fuente DC.`
      );
    }
    if (['R', 'C', 'L'].includes(comp.type) && !(comp.value > 0)) {
      throw new RangeError(`El valor de ${comp.id} debe ser mayor que 0.`);
    }
  }
}
