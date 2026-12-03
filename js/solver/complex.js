/**
 * Números complejos para el análisis AC (fasores).
 *
 * Un complejo se guarda en forma rectangular:  z = re + j·im
 *   - re: parte real
 *   - im: parte imaginaria
 *
 * También se puede leer en forma polar:  z = magnitud ∠ fase
 *   - magnitud = √(re² + im²)
 *   - fase     = atan2(im, re), en grados
 *
 * Los objetos Complex son inmutables: cada operación devuelve un complejo NUEVO
 * y no modifica los originales.
 */
export class Complex {
  /**
   * @param {number} re parte real
   * @param {number} im parte imaginaria
   */
  constructor(re = 0, im = 0) {
    this.re = re;
    this.im = im;
    Object.freeze(this);
  }

  /** Crea un complejo a partir de su forma polar (fase en grados). Ej.: 10∠30° */
  static fromPolar(magnitude, phaseDegrees = 0) {
    const rad = (phaseDegrees * Math.PI) / 180;
    return new Complex(magnitude * Math.cos(rad), magnitude * Math.sin(rad));
  }

  /** (a + jb) + (c + jd) = (a + c) + j(b + d) */
  add(other) {
    return new Complex(this.re + other.re, this.im + other.im);
  }

  /** (a + jb) − (c + jd) = (a − c) + j(b − d) */
  sub(other) {
    return new Complex(this.re - other.re, this.im - other.im);
  }

  /** (a + jb)(c + jd) = (ac − bd) + j(ad + bc)   (porque j² = −1) */
  mul(other) {
    return new Complex(
      this.re * other.re - this.im * other.im,
      this.re * other.im + this.im * other.re,
    );
  }

  /**
   * (a + jb) / (c + jd): se multiplica arriba y abajo por el conjugado (c − jd)
   * para que el denominador quede real: c² + d².
   */
  div(other) {
    const den = other.re * other.re + other.im * other.im;
    if (den === 0) throw new RangeError('División entre el complejo cero.');
    return new Complex(
      (this.re * other.re + this.im * other.im) / den,
      (this.im * other.re - this.re * other.im) / den,
    );
  }

  /** −(a + jb) */
  neg() {
    return new Complex(-this.re, -this.im);
  }

  /** Conjugado: a + jb → a − jb */
  conj() {
    return new Complex(this.re, -this.im);
  }

  /** Magnitud (módulo): √(a² + b²) */
  abs() {
    return Math.hypot(this.re, this.im);
  }

  /** Fase (argumento) en grados, entre −180° y 180°. */
  phase() {
    return (Math.atan2(this.im, this.re) * 180) / Math.PI;
  }

  /** Texto legible, útil para depurar: "3 + j4" */
  toString() {
    const sign = this.im < 0 ? '−' : '+';
    return `${this.re} ${sign} j${Math.abs(this.im)}`;
  }
}

/** Constantes de uso frecuente. */
Complex.ZERO = new Complex(0, 0);
Complex.ONE = new Complex(1, 0);
Complex.J = new Complex(0, 1);
