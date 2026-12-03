/**
 * Análisis Nodal Modificado (MNA) con números complejos, para el análisis AC.
 *
 * Es la misma idea de mna.js (ver los comentarios de ese archivo), pero:
 *   - Las entradas de A y b son objetos Complex en vez de números.
 *   - En vez de conductancias (1/R) se estampan ADMITANCIAS (Y = 1/Z):
 *       resistencia → 1/R      capacitor → jωC      inductor → 1/(jωL)
 *
 * Incógnitas (vector x):
 *   - x[0 .. N-2]        → fasores de voltaje de los nodos 1..N-1 (la tierra vale 0)
 *   - x[N-1 .. N-1+M-1]  → fasores de corriente de las M fuentes de voltaje
 */
import { Complex } from './complex.js';
import { GMIN } from './mna.js';

export class ComplexMnaSystem {
  /**
   * @param {number} nodeCount   número total de nodos, incluyendo la tierra (nodo 0)
   * @param {number} branchCount número de ramas extra (fuentes de voltaje)
   */
  constructor(nodeCount, branchCount) {
    this.nodeCount = nodeCount;
    this.branchCount = branchCount;
    this.size = (nodeCount - 1) + branchCount;
    this.A = Array.from({ length: this.size }, () => new Array(this.size).fill(Complex.ZERO));
    this.b = new Array(this.size).fill(Complex.ZERO);

    // Igual que en DC: una admitancia minúscula de cada nodo a tierra evita
    // que la matriz quede sin solución si un nodo queda "flotando".
    const gmin = new Complex(GMIN, 0);
    for (let node = 1; node < nodeCount; node++) {
      this.addAdmittance(node, 0, gmin);
    }
  }

  /** Fila/columna de la matriz que corresponde a un nodo. La tierra no tiene fila. */
  nodeIndex(node) {
    return node - 1;
  }

  /** Fila/columna de la matriz que corresponde a la k-ésima rama extra. */
  branchIndex(k) {
    return (this.nodeCount - 1) + k;
  }

  /** Suma `value` (Complex) a la casilla A[row][col]. */
  addToA(row, col, value) {
    this.A[row][col] = this.A[row][col].add(value);
  }

  /** Suma `value` (Complex) a la casilla b[row]. */
  addToB(row, value) {
    this.b[row] = this.b[row].add(value);
  }

  /**
   * Stamp de una admitancia Y (Complex) entre los nodos n1 y n2.
   *
   *         n1     n2
   *   n1 [  +Y     -Y ]
   *   n2 [  -Y     +Y ]
   */
  addAdmittance(n1, n2, y) {
    const i = this.nodeIndex(n1);
    const j = this.nodeIndex(n2);
    if (n1 !== 0) this.addToA(i, i, y);
    if (n2 !== 0) this.addToA(j, j, y);
    if (n1 !== 0 && n2 !== 0) {
      this.addToA(i, j, y.neg());
      this.addToA(j, i, y.neg());
    }
  }

  /**
   * Stamp de una fuente de voltaje (fasor) V(n1) − V(n2) = voltage, usando la rama extra k.
   * La incógnita de la rama es la corriente que circula por dentro de la fuente de n1 a n2.
   */
  addVoltageSource(n1, n2, voltage, k) {
    const row = this.branchIndex(k);
    if (n1 !== 0) {
      const i = this.nodeIndex(n1);
      this.addToA(i, row, Complex.ONE);
      this.addToA(row, i, Complex.ONE);
    }
    if (n2 !== 0) {
      const j = this.nodeIndex(n2);
      this.addToA(j, row, Complex.ONE.neg());
      this.addToA(row, j, Complex.ONE.neg());
    }
    this.addToB(row, voltage);
  }

  /** Convierte la solución x en fasores de voltaje por nodo (con la tierra en la posición 0). */
  nodeVoltagesFrom(x) {
    const voltages = [Complex.ZERO];
    for (let node = 1; node < this.nodeCount; node++) {
      voltages.push(x[this.nodeIndex(node)]);
    }
    return voltages;
  }

  /** Fasor de corriente de la k-ésima rama extra en la solución x. */
  branchCurrentFrom(x, k) {
    return x[this.branchIndex(k)];
  }
}
