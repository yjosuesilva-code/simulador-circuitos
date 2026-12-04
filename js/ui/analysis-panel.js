/**
 * Panel de análisis: pestañas DC / AC / Transitorio y las opciones de cada una.
 *
 * Cada pestaña es un <button data-mode="..."> y cada bloque de opciones un
 * <div data-options="..."> con el mismo modo. Solo se ve el bloque del modo activo.
 * Para agregar un modo nuevo basta con agregar su pestaña, su bloque de opciones en
 * index.html y un caso en readOptions().
 */
import { parseValue } from '../model/units.js';

const MODE_LABELS = { dc: 'DC', ac: 'AC', transient: 'Transitorio' };

/**
 * Dato mal escrito por el usuario (no es un fallo del programa): se muestra el mensaje
 * en pantalla, pero no se registra como error en la consola.
 */
export class InputError extends Error {
  constructor(message) {
    super(message);
    this.name = 'InputError';
  }
}

export class AnalysisPanel {
  /**
   * @param {object} deps
   * @param {HTMLElement} deps.tabs     contenedor de las pestañas [data-mode]
   * @param {HTMLElement} deps.options  contenedor de los bloques [data-options]
   * @param {(mode: string, label: string) => void} [deps.onModeChange] se llama al cambiar
   *        de pestaña (no al crear el panel)
   */
  constructor({ tabs, options, onModeChange = () => {} }) {
    this.tabs = tabs;
    this.options = options;
    this.onModeChange = () => {}; // silencioso mientras se configura el estado inicial
    this.setMode('dc');
    this.onModeChange = onModeChange;

    for (const tab of tabs.querySelectorAll('[data-mode]')) {
      tab.addEventListener('click', () => {
        if (!tab.disabled && tab.dataset.mode !== this.mode) this.setMode(tab.dataset.mode);
      });
    }
  }

  get label() {
    return MODE_LABELS[this.mode];
  }

  setMode(mode) {
    this.mode = mode;
    for (const tab of this.tabs.querySelectorAll('[data-mode]')) {
      const active = tab.dataset.mode === mode;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', String(active));
    }
    for (const block of this.options.querySelectorAll('[data-options]')) {
      block.hidden = block.dataset.options !== mode;
    }
    this.onModeChange(mode, this.label);
  }

  /**
   * Opciones del modo activo, ya validadas.
   * @throws {InputError} con un mensaje para el usuario si una opción no es válida
   */
  readOptions() {
    if (this.mode === 'ac') return { frequency: this.readFrequency() };
    if (this.mode === 'transient') return this.readTransient();
    return {};
  }

  /**
   * Tiempo final y paso Δt del transitorio, en segundos. Acepta prefijos: "5m" = 5 ms, "1u" = 1 µs.
   * (Que no haya demasiados pasos lo valida solveTransient.)
   */
  readTransient() {
    const tFinal = this.readPositive('#tr-tfinal', 'El tiempo final');
    const dt = this.readPositive('#tr-dt', 'El paso Δt');
    if (dt > tFinal) {
      throw new InputError('El paso Δt no puede ser mayor que el tiempo final.');
    }
    return { dt, tFinal };
  }

  /** Lee un número mayor que 0 de un campo de texto (con prefijos) y lo marca en rojo si no lo es. */
  readPositive(selector, name) {
    const input = this.options.querySelector(selector);
    const value = parseValue(input.value);
    const valid = Number.isFinite(value) && value > 0;
    input.classList.toggle('is-invalid', !valid);
    if (!valid) {
      throw new InputError(`${name} "${input.value}" no es válido. Escribe un número mayor que 0, por ejemplo 5m o 1u.`);
    }
    return value;
  }

  /** Acepta prefijos: "60", "1k", "2.5k" → Hz. */
  readFrequency() {
    const input = this.options.querySelector('#ac-frequency');
    const frequency = parseValue(input.value);
    const valid = Number.isFinite(frequency) && frequency > 0;
    input.classList.toggle('is-invalid', !valid);
    if (!valid) {
      throw new InputError(`La frecuencia "${input.value}" no es válida. Escribe un número mayor que 0, por ejemplo 60 o 1k.`);
    }
    return frequency;
  }
}
