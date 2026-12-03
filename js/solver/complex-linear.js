/**
 * Eliminación de Gauss con pivoteo parcial para sistemas A·x = b con NÚMEROS COMPLEJOS.
 *
 * Es el mismo algoritmo de linear.js (que trabaja con números reales), pero cada
 * operación usa los métodos de Complex:
 *   a − b  →  a.sub(b)      a · b  →  a.mul(b)      a / b  →  a.div(b)
 *   |a|    →  a.abs()       (para escoger el pivote)
 *
 * Se dejó en un archivo aparte para no tocar el solver DC, que ya funciona.
 */
import { Complex } from './complex.js';
import { SingularMatrixError } from './linear.js';

/** Por debajo de esta magnitud un pivote se considera cero (igual que en linear.js). */
const PIVOT_TOLERANCE = 1e-20;

/**
 * @param {Complex[][]} A  matriz cuadrada n×n (no se modifica)
 * @param {Complex[]}   b  vector de términos independientes (no se modifica)
 * @returns {Complex[]} vector solución x
 * @throws {SingularMatrixError} si el sistema no tiene solución única
 */
export function solveComplexLinearSystem(A, b) {
  const n = b.length;

  // Matriz aumentada [A | b]. Se copia para no alterar los datos de quien llama.
  const M = A.map((row, i) => [...row, b[i]]);

  // 1. Eliminación hacia adelante: deja ceros debajo de la diagonal.
  for (let col = 0; col < n; col++) {
    const pivotRow = findPivotRow(M, col);

    if (M[pivotRow][col].abs() < PIVOT_TOLERANCE) {
      throw new SingularMatrixError(
        'El sistema AC no tiene solución única. Revisa que no haya fuentes de voltaje en ' +
        'paralelo o en lazo cerrado, ni partes del circuito sin conexión a tierra.'
      );
    }

    swapRows(M, col, pivotRow);

    for (let row = col + 1; row < n; row++) {
      const factor = M[row][col].div(M[col][col]);
      if (factor.re === 0 && factor.im === 0) continue;
      for (let c = col; c <= n; c++) {
        M[row][c] = M[row][c].sub(factor.mul(M[col][c]));
      }
    }
  }

  // 2. Sustitución hacia atrás: despeja desde la última incógnita hasta la primera.
  const x = new Array(n).fill(Complex.ZERO);
  for (let row = n - 1; row >= 0; row--) {
    let sum = M[row][n];
    for (let c = row + 1; c < n; c++) {
      sum = sum.sub(M[row][c].mul(x[c]));
    }
    x[row] = sum.div(M[row][row]);
  }

  return x;
}

/** Fila con el pivote de mayor magnitud en la columna `col` (desde la diagonal hacia abajo). */
function findPivotRow(M, col) {
  let best = col;
  for (let row = col + 1; row < M.length; row++) {
    if (M[row][col].abs() > M[best][col].abs()) best = row;
  }
  return best;
}

function swapRows(M, i, j) {
  if (i !== j) [M[i], M[j]] = [M[j], M[i]];
}
