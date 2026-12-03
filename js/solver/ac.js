/**
 * Análisis AC (régimen sinusoidal permanente, con fasores) a UNA sola frecuencia f.
 *
 * Con ω = 2πf, cada componente se comporta así:
 *   R   → admitancia 1/R               (Z = R)
 *   C   → admitancia jωC               (Z = 1/(jωC))
 *   L   → admitancia 1/(jωL)           (Z = jωL)
 *   VAC → fuente de voltaje con fasor  amplitud ∠ fase
 *   V   → fuente DC: en AC vale 0 V → cortocircuito (fuente de 0 V)
 *   I   → fuente DC: en AC vale 0 A → circuito abierto (no aporta nada)
 *
 * Resultado (ARQUITECTURA.md §5.4): magnitud y fase (en grados) de cada voltaje de
 * nodo y de cada corriente. La corriente es positiva de n1 hacia n2 por dentro del
 * componente, igual que en DC.
 */
import { Complex } from './complex.js';
import { ComplexMnaSystem } from './complex-mna.js';
import { solveComplexLinearSystem } from './complex-linear.js';

/** Tipos que necesitan una rama extra (su corriente es incógnita) en AC. */
const BRANCH_TYPES = new Set(['V', 'VAC']);

/** Por debajo de esta magnitud el fasor se toma como 0 y su fase como 0° (evita fases "basura"). */
const ZERO_MAGNITUDE = 1e-12;

/**
 * @param {{nodeCount: number, components: Array}} netlist  ver ARQUITECTURA.md §5.3
 * @param {number} frequency  frecuencia en Hz (debe ser mayor que 0)
 * @returns {{mode: 'ac', frequency: number,
 *            nodeVoltages: {mag: number, phase: number}[],
 *            currents: Object<string, {mag: number, phase: number}>}}
 */
export function solveAC(netlist, frequency) {
  if (!Number.isFinite(frequency) || frequency <= 0) {
    throw new RangeError('La frecuencia del análisis AC debe ser un número mayor que 0 Hz.');
  }

  const { phasors, currents: currentPhasors } = solveACPhasors(netlist, frequency);

  const currents = {};
  for (const [id, current] of Object.entries(currentPhasors)) {
    currents[id] = toPolar(current);
  }

  return {
    mode: 'ac',
    frequency,
    nodeVoltages: phasors.map(toPolar),
    currents,
  };
}

/**
 * Igual que solveAC, pero devuelve los fasores como objetos Complex (sin pasarlos a
 * magnitud/fase). Útil para las pruebas y para quien necesite hacer más cuentas.
 */
export function solveACPhasors(netlist, frequency) {
  const { nodeCount, components } = netlist;
  const omega = 2 * Math.PI * frequency;

  // Cada componente con rama extra recibe un índice k = 0, 1, 2...
  const branchOf = new Map();
  for (const comp of components) {
    if (BRANCH_TYPES.has(comp.type)) branchOf.set(comp.id, branchOf.size);
  }

  const system = new ComplexMnaSystem(nodeCount, branchOf.size);

  for (const comp of components) {
    const { n1, n2 } = comp;
    switch (comp.type) {
      case 'R':
      case 'C':
      case 'L':
        system.addAdmittance(n1, n2, admittanceOf(comp, omega));
        break;
      case 'VAC':
        system.addVoltageSource(n1, n2, Complex.fromPolar(comp.value, comp.phase ?? 0), branchOf.get(comp.id));
        break;
      case 'V':
        system.addVoltageSource(n1, n2, Complex.ZERO, branchOf.get(comp.id)); // DC → corto en AC
        break;
      case 'I':
        break; // DC → abierto en AC
      default:
        throw new Error(`Tipo de componente no soportado en AC: "${comp.type}" (${comp.id})`);
    }
  }

  const x = solveComplexLinearSystem(system.A, system.b);
  const phasors = system.nodeVoltagesFrom(x);

  const currents = {};
  for (const comp of components) {
    if (BRANCH_TYPES.has(comp.type)) {
      currents[comp.id] = system.branchCurrentFrom(x, branchOf.get(comp.id));
    } else if (comp.type === 'I') {
      currents[comp.id] = Complex.ZERO;
    } else {
      // Ley de Ohm con fasores: I = V · Y, con V = V(n1) − V(n2)
      const voltage = phasors[comp.n1].sub(phasors[comp.n2]);
      currents[comp.id] = voltage.mul(admittanceOf(comp, omega));
    }
  }

  return { phasors, currents };
}

/** Admitancia Y = 1/Z de una R, C o L a la frecuencia angular ω. */
function admittanceOf(comp, omega) {
  if (!(comp.value > 0)) {
    throw new RangeError(`El valor de ${comp.id} debe ser mayor que 0.`);
  }
  switch (comp.type) {
    case 'R': return new Complex(1 / comp.value, 0);              // 1/R
    case 'C': return new Complex(0, omega * comp.value);          // jωC
    case 'L': return new Complex(0, -1 / (omega * comp.value));   // 1/(jωL) = −j/(ωL)
    default: throw new Error(`${comp.id} no tiene admitancia.`);
  }
}

/** Complex → { mag, phase } en grados. */
function toPolar(z) {
  const mag = z.abs();
  if (mag < ZERO_MAGNITUDE) return { mag: 0, phase: 0 };
  return { mag, phase: z.phase() };
}
