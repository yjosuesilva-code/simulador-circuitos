/**
 * Lienzo del editor: cuadrícula, cables y componentes.
 *
 * Solo DIBUJA el estado que recibe; no decide nada. La interacción con el mouse
 * está en interaction.js. Separarlos permite cambiar uno sin romper el otro.
 */
import { GRID_SIZE, HALF_LENGTH } from './geometry.js';
import { svgElement, createComponentElement, createLabelElement } from './components.js';

/**
 * Hoja de dibujo (en unidades SVG). El lienzo muestra una ventana de esta hoja:
 * el viewBox del <svg>. Acercar = ventana más pequeña; mover = desplazar la ventana.
 */
export const SHEET_WIDTH = 1500;
export const SHEET_HEIGHT = 1000;

/** Ventana inicial: el tamaño que tenía el lienzo antes del zoom (100 %). */
const DEFAULT_VIEW_WIDTH = 600;
const ASPECT = 3 / 2; // ancho / alto del lienzo
const MIN_VIEW_WIDTH = 150;          // acercamiento máximo: 400 %
const MAX_VIEW_WIDTH = SHEET_WIDTH;  // alejamiento máximo: toda la hoja (40 %)
/** Espacio alrededor del circuito al usar "ver todo". */
const FIT_PADDING = 3 * GRID_SIZE;

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

export class CircuitCanvas {
  /** @param {SVGSVGElement} svg elemento <svg> donde se dibuja */
  constructor(svg) {
    this.svg = svg;
    this.drawGrid();
    this.wireLayer = svgElement('g', { class: 'layer-wires' });
    this.componentLayer = svgElement('g', { class: 'layer-components' });
    this.labelLayer = svgElement('g', { class: 'layer-labels' });
    this.terminalLayer = svgElement('g', { class: 'layer-terminals' });
    this.ghostLayer = svgElement('g', { class: 'layer-ghost' });
    this.svg.append(this.wireLayer, this.componentLayer, this.labelLayer, this.terminalLayer, this.ghostLayer);

    /** Se llama cada vez que cambia la ventana visible (para mostrar el % de zoom). */
    this.onViewChange = () => {};
    this.setView({ x: 0, y: 0, width: DEFAULT_VIEW_WIDTH });
  }

  // ---------- Vista: zoom y desplazamiento ----------

  /**
   * Fija la ventana visible. El ancho se limita entre el zoom máximo y la hoja
   * completa, y la ventana nunca se sale de la hoja.
   */
  setView({ x, y, width }) {
    const w = clamp(width, MIN_VIEW_WIDTH, MAX_VIEW_WIDTH);
    const h = w / ASPECT;
    this.view = {
      x: clamp(x, 0, SHEET_WIDTH - w),
      y: clamp(y, 0, SHEET_HEIGHT - h),
      width: w,
      height: h,
    };
    this.svg.setAttribute('viewBox', `${this.view.x} ${this.view.y} ${w} ${h}`);
    this.onViewChange(this.zoomPercent);
  }

  /** Zoom relativo al tamaño inicial: 100 % = ventana de 600 unidades de ancho. */
  get zoomPercent() {
    return Math.round((DEFAULT_VIEW_WIDTH / this.view.width) * 100);
  }

  /**
   * Acerca (factor > 1) o aleja (factor < 1) dejando fijo el punto `center`
   * (en coordenadas SVG): lo que está bajo el cursor o los dedos no se mueve.
   */
  zoomAt(factor, center = this.viewCenter()) {
    const { x, y, width } = this.view;
    const newWidth = clamp(width / factor, MIN_VIEW_WIDTH, MAX_VIEW_WIDTH);
    const ratio = newWidth / width;
    this.setView({
      x: center.x - (center.x - x) * ratio,
      y: center.y - (center.y - y) * ratio,
      width: newWidth,
    });
  }

  /** Desplaza la ventana en unidades SVG. */
  panBy(dx, dy) {
    this.setView({ x: this.view.x + dx, y: this.view.y + dy, width: this.view.width });
  }

  viewCenter() {
    return { x: this.view.x + this.view.width / 2, y: this.view.y + this.view.height / 2 };
  }

  /** Cuántas unidades SVG equivalen a un píxel de pantalla con el zoom actual. */
  unitsPerPixel() {
    return this.view.width / this.svg.getBoundingClientRect().width;
  }

  /**
   * Ajusta la ventana para que se vea todo el circuito. Nunca acerca más del 100 %:
   * un circuito pequeño se ve a su tamaño normal, centrado.
   * @param {{components: Array, wires: Array}} model
   */
  fitToContent(model) {
    const xs = [];
    const ys = [];
    for (const c of model.components) {
      xs.push(c.x - HALF_LENGTH, c.x + HALF_LENGTH);
      ys.push(c.y - HALF_LENGTH, c.y + HALF_LENGTH);
    }
    for (const w of model.wires) {
      xs.push(w.from.x, w.to.x);
      ys.push(w.from.y, w.to.y);
    }
    if (xs.length === 0) {
      this.setView({ x: 0, y: 0, width: DEFAULT_VIEW_WIDTH });
      return;
    }

    const minX = Math.min(...xs) - FIT_PADDING;
    const maxX = Math.max(...xs) + FIT_PADDING;
    const minY = Math.min(...ys) - FIT_PADDING;
    const maxY = Math.max(...ys) + FIT_PADDING;
    const width = Math.max(maxX - minX, (maxY - minY) * ASPECT, DEFAULT_VIEW_WIDTH);
    this.setView({
      x: (minX + maxX) / 2 - width / 2,
      y: (minY + maxY) / 2 - width / ASPECT / 2,
      width,
    });
  }

  /** Fondo de puntos con <pattern>: se dibuja una sola celda y SVG la repite. */
  drawGrid() {
    const defs = svgElement('defs');
    const pattern = svgElement('pattern', {
      id: 'grid-pattern', width: GRID_SIZE, height: GRID_SIZE, patternUnits: 'userSpaceOnUse',
    });
    pattern.appendChild(svgElement('circle', { cx: 0, cy: 0, r: 1, class: 'grid-dot' }));
    defs.appendChild(pattern);
    // Hoja blanca con la cuadrícula; fuera de ella se ve el fondo gris del <svg>.
    const sheet = { x: 0, y: 0, width: SHEET_WIDTH, height: SHEET_HEIGHT };
    this.svg.append(
      defs,
      svgElement('rect', { class: 'sheet', ...sheet }),
      svgElement('rect', { class: 'grid-background', ...sheet, fill: 'url(#grid-pattern)' }),
    );
  }

  /**
   * Dibuja el circuito completo, reemplazando lo que hubiera.
   * @param {{components: Array, wires: Array}} model CircuitModel con terminales
   * @param {{selectedId?: string|null, invalidId?: string|null}} view estado visual:
   *        qué está seleccionado y qué componente está encimado (se marca en rojo)
   */
  render(model, { selectedId = null, invalidId = null } = {}) {
    this.wireLayer.replaceChildren();
    this.componentLayer.replaceChildren();
    this.labelLayer.replaceChildren();
    this.terminalLayer.replaceChildren();

    for (const wire of model.wires) {
      this.wireLayer.appendChild(this.createWireElement(wire, wire.id === selectedId));
    }

    for (const component of model.components) {
      const selected = component.id === selectedId;
      const invalid = component.id === invalidId;
      this.componentLayer.appendChild(createComponentElement(component, { selected, invalid }));
      const label = createLabelElement(component);
      if (label) this.labelLayer.appendChild(label);
    }

    this.drawConnectionPoints(model);
  }

  /**
   * Cable = línea visible + línea invisible más gruesa (zona de clic), igual que
   * el rectángulo invisible de los componentes.
   */
  createWireElement(wire, selected) {
    const coords = { x1: wire.from.x, y1: wire.from.y, x2: wire.to.x, y2: wire.to.y };
    const group = svgElement('g', { class: `wire-group${selected ? ' selected' : ''}`, 'data-id': wire.id });
    group.append(svgElement('line', { class: 'wire-hit', ...coords }), svgElement('line', { class: 'wire', ...coords }));
    return group;
  }

  /** Vista previa del cable mientras se traza (tramos en forma de L). */
  showWirePreview(points) {
    this.ghostLayer.replaceChildren(svgElement('polyline', {
      class: 'wire-preview', points: points.map((p) => `${p.x},${p.y}`).join(' '),
    }));
  }

  /** Vista previa semitransparente mientras se arrastra un componente desde la barra. */
  showGhost(component) {
    this.ghostLayer.replaceChildren(createComponentElement(component, { ghost: true }));
  }

  hideGhost() {
    this.ghostLayer.replaceChildren();
  }

  /**
   * Dibuja los puntos de conexión según cuántos extremos (cables o terminales) coinciden:
   *   1     → terminal suelto: punto rojo, avisa que algo quedó sin conectar
   *   2     → conexión normal: punto invisible (aparece al pasar el mouse por el lienzo)
   *   3 o + → unión: punto negro, convención de los diagramas para "aquí hay empalme"
   * Todos sirven como inicio para trazar un cable (data-x, data-y).
   */
  drawConnectionPoints(model) {
    const count = new Map();
    const add = (p) => count.set(`${p.x},${p.y}`, (count.get(`${p.x},${p.y}`) ?? 0) + 1);
    model.wires.forEach((w) => { add(w.from); add(w.to); });
    model.components.forEach((c) => c.terminals.forEach(add));

    for (const [key, n] of count) {
      const [x, y] = key.split(',').map(Number);
      if (n >= 3) {
        this.wireLayer.appendChild(svgElement('circle', { class: 'junction', cx: x, cy: y, r: 3.5 }));
      }
      const state = n === 1 ? 'free' : 'connected';
      this.terminalLayer.appendChild(svgElement('circle', {
        class: `terminal ${state}`, cx: x, cy: y, r: 5, 'data-x': x, 'data-y': y,
      }));
    }
  }

  /** Convierte coordenadas de pantalla (evento del mouse) a coordenadas del dibujo SVG. */
  toSvgPoint(clientX, clientY) {
    const point = new DOMPoint(clientX, clientY).matrixTransform(this.svg.getScreenCTM().inverse());
    return { x: point.x, y: point.y };
  }

  /** ¿El punto (en coordenadas SVG) cae dentro del área visible del lienzo? */
  contains({ x, y }) {
    const { x: vx, y: vy, width, height } = this.svg.viewBox.baseVal;
    return x >= vx && x <= vx + width && y >= vy && y <= vy + height;
  }
}
