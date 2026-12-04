/**
 * Interacción del editor: mouse, toque y teclado → operaciones sobre el Circuit.
 *
 * Flujo: el usuario hace algo → EditorController llama a un método del Circuit →
 * el Circuit avisa que cambió (onChange) → el controlador redibuja el lienzo.
 * El controlador nunca modifica el dibujo directamente.
 *
 * Se usan Pointer Events (pointerdown/move/up) en vez de mouse events porque
 * funcionan igual con mouse, pantalla táctil y lápiz.
 *
 * Qué hace un clic según dónde cae (en este orden de prioridad):
 *   terminal / punto de conexión → trazar un cable (arrastrando hasta el destino)
 *   componente                   → seleccionar y mover
 *   cable                        → seleccionar
 *   zona vacía                   → quitar la selección y, si se arrastra, mover la vista
 *   dos dedos                    → pellizcar para zoom (rueda del mouse en computador)
 *
 * Atajos: R = rotar · Supr/Retroceso = eliminar · Esc = quitar selección o cancelar cable
 *         Ctrl+Z = deshacer · Ctrl+Y o Ctrl+Shift+Z = rehacer · + / − = zoom · 0 = ver todo
 */
import { GRID_SIZE, HALF_LENGTH } from './geometry.js';
import { SHEET_WIDTH, SHEET_HEIGHT } from './canvas.js';

/** Ajusta un valor a la línea de cuadrícula más cercana. */
const snap = (value) => Math.round(value / GRID_SIZE) * GRID_SIZE;

/** Distancia mínima al borde, para que ningún componente quede fuera del lienzo. */
const EDGE_MARGIN = HALF_LENGTH;

/** Píxeles que puede moverse el dedo en un toque sin que se convierta en arrastre. */
const TAP_TOLERANCE = 8;

/** Cuánto acerca o aleja cada clic en los botones de lupa (o las teclas + y −). */
const ZOOM_STEP = 1.25;

/**
 * Si el foco está en un campo de texto (p. ej. la frecuencia AC), se lo quita.
 * Necesario porque los pointerdown del editor usan preventDefault(), que impide que el
 * clic mueva el foco: sin esto, el foco se queda en el campo y los atajos (R, Supr,
 * Ctrl+Z) quedan desactivados sin que el usuario sepa por qué.
 */
function releaseTextFocus() {
  const active = document.activeElement;
  if (active?.matches?.('input, textarea, select, [contenteditable]')) active.blur();
}

export class EditorController {
  /**
   * @param {object} deps
   * @param {import('../model/circuit.js').Circuit} deps.circuit
   * @param {import('./canvas.js').CircuitCanvas} deps.canvas
   * @param {HTMLElement} deps.toolbar contenedor con botones [data-type]
   * @param {(selection: {kind: 'component'|'wire', item: object}|null) => void} [deps.onSelectionChange]
   */
  constructor({ circuit, canvas, toolbar, onSelectionChange = () => {} }) {
    this.circuit = circuit;
    this.canvas = canvas;
    this.toolbar = toolbar;
    this.onSelectionChange = onSelectionChange;

    /** id del componente o cable seleccionado (los id no se repiten entre ambos: R1, W1…) */
    this.selectedId = null;
    /** Arrastre en curso: null | {mode:'move'} | {mode:'place'} | {mode:'wire'} */
    this.drag = null;

    this.bindCanvasEvents();
    this.bindToolbarEvents();
    this.bindKeyboard();
    circuit.onChange(() => this.handleCircuitChange());
    this.render();
  }

  /**
   * Tras cualquier cambio: redibujar y refrescar la selección. Después de deshacer,
   * lo seleccionado puede haber dejado de existir (p. ej. se deshizo su creación).
   */
  handleCircuitChange() {
    if (this.selectedId && !this.getSelection()) this.selectedId = null;
    this.render();
    this.onSelectionChange(this.getSelection());
  }

  undo() {
    this.cancelDrag();
    this.circuit.undo();
  }

  redo() {
    this.cancelDrag();
    this.circuit.redo();
  }

  // ---------- Acciones públicas (también las usan los botones Rotar/Eliminar) ----------

  rotateSelected() {
    if (this.selectedId) this.circuit.rotateComponent(this.selectedId);
  }

  deleteSelected() {
    const selection = this.getSelection();
    if (!selection) return;
    this.select(null);
    if (selection.kind === 'wire') this.circuit.removeWire(selection.item.id);
    else this.circuit.removeComponent(selection.item.id);
  }

  select(id) {
    if (this.selectedId === id) return;
    this.selectedId = id;
    this.render();
    this.onSelectionChange(this.getSelection());
  }

  /** @returns {{kind: 'component'|'wire', item: object}|null} */
  getSelection() {
    if (!this.selectedId) return null;
    const component = this.circuit.getComponent(this.selectedId);
    if (component) return { kind: 'component', item: component };
    const wire = this.circuit.getWire(this.selectedId);
    return wire ? { kind: 'wire', item: wire } : null;
  }

  render() {
    // Mientras se arrastra, si el componente queda encima de otro se marca en rojo:
    // al soltarlo ahí volverá a su posición original.
    let invalidId = null;
    if (this.drag?.mode === 'move') {
      const component = this.circuit.getComponent(this.drag.id);
      if (component && this.circuit.overlaps(component)) invalidId = component.id;
    }
    this.canvas.render(this.circuit.toModel(), { selectedId: this.selectedId, invalidId });
  }

  // ---------- Eventos del lienzo: mover componentes y trazar cables ----------

  bindCanvasEvents() {
    const svg = this.canvas.svg;
    /** Punteros apoyados sobre el lienzo (mouse o dedos): id → posición en pantalla. */
    this.pointers = new Map();

    svg.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return; // solo botón principal
      releaseTextFocus();
      this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      svg.setPointerCapture(event.pointerId);
      event.preventDefault();

      // Segundo dedo: lo que se estuviera haciendo se cancela y empieza el pellizco (zoom).
      if (this.pointers.size === 2) {
        this.cancelDrag();
        this.startPinch();
        return;
      }
      if (this.pointers.size > 2) return;

      const terminal = event.target.closest('.terminal');
      const componentEl = event.target.closest('.layer-components .component');
      const wireEl = event.target.closest('.wire-group');

      if (terminal) {
        this.startWire({ x: Number(terminal.dataset.x), y: Number(terminal.dataset.y) });
      } else if (componentEl) {
        this.startMove(componentEl.dataset.id, event);
      } else if (wireEl) {
        this.select(wireEl.dataset.id); // los cables se seleccionan pero no se arrastran
      } else {
        // Zona vacía: deselecciona y, si se arrastra, mueve la vista (como una mano).
        this.select(null);
        this.drag = { mode: 'pan', last: { x: event.clientX, y: event.clientY } };
      }
    });

    svg.addEventListener('pointermove', (event) => {
      if (this.pointers.has(event.pointerId)) {
        this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      }
      if (this.drag?.mode === 'pinch') { this.continuePinch(); return; }
      if (this.drag?.mode === 'pan') { this.continuePan(event); return; }

      const point = this.canvas.toSvgPoint(event.clientX, event.clientY);
      if (this.drag?.mode === 'move') this.continueMove(point);
      else if (this.drag?.mode === 'wire') this.continueWire(point);
    });

    const release = (event) => {
      this.pointers.delete(event.pointerId);
      if (svg.hasPointerCapture(event.pointerId)) svg.releasePointerCapture(event.pointerId);
      if (event.type === 'pointercancel') { this.cancelDrag(); return; }

      if (this.drag?.mode === 'wire') this.finishWire();
      else if (this.drag?.mode === 'move') this.finishMove();
      else if (this.drag?.mode === 'pan' || this.drag?.mode === 'pinch') this.drag = null;
    };
    svg.addEventListener('pointerup', release);
    svg.addEventListener('pointercancel', release);

    // Rueda del mouse (o pellizco en el touchpad): zoom centrado en el cursor.
    svg.addEventListener('wheel', (event) => {
      event.preventDefault();
      const factor = Math.exp(-event.deltaY * 0.0015);
      this.canvas.zoomAt(factor, this.canvas.toSvgPoint(event.clientX, event.clientY));
    }, { passive: false });
  }

  // --- Mover la vista y zoom ---

  continuePan(event) {
    const k = this.canvas.unitsPerPixel();
    this.canvas.panBy(-(event.clientX - this.drag.last.x) * k, -(event.clientY - this.drag.last.y) * k);
    this.drag.last = { x: event.clientX, y: event.clientY };
  }

  /** Distancia entre los dos dedos y punto medio, en píxeles de pantalla. */
  pinchGeometry() {
    const [a, b] = [...this.pointers.values()];
    return { distance: Math.hypot(a.x - b.x, a.y - b.y), middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
  }

  startPinch() {
    this.drag = { mode: 'pinch', ...this.pinchGeometry() };
  }

  continuePinch() {
    if (this.pointers.size < 2) return;
    const { distance, middle } = this.pinchGeometry();
    // Separar los dedos acerca; además, mover los dos dedos juntos desplaza la vista.
    const k = this.canvas.unitsPerPixel();
    this.canvas.panBy(-(middle.x - this.drag.middle.x) * k, -(middle.y - this.drag.middle.y) * k);
    if (this.drag.distance > 0) {
      this.canvas.zoomAt(distance / this.drag.distance, this.canvas.toSvgPoint(middle.x, middle.y));
    }
    this.drag.distance = distance;
    this.drag.middle = middle;
  }

  zoomIn() { this.canvas.zoomAt(ZOOM_STEP); }

  zoomOut() { this.canvas.zoomAt(1 / ZOOM_STEP); }

  /** Muestra el circuito completo. */
  fitView() { this.canvas.fitToContent(this.circuit.toModel()); }

  /** Cancela cualquier arrastre en curso. Si se estaba moviendo un componente, vuelve a su lugar. */
  cancelDrag() {
    const wasMoving = this.drag?.mode === 'move';
    this.drag = null;
    this.canvas.hideGhost();
    if (wasMoving && this.circuit.dragState) {
      // Se fuerza la posición original y se termina: endDrag la detecta como "sin cambios".
      const original = this.circuit.dragState.base.components.find((c) => c.id === this.circuit.dragState.id);
      this.circuit.dragTo(original.x, original.y);
      this.circuit.endDrag();
    }
  }

  // --- Mover ---

  startMove(id, event) {
    const component = this.circuit.getComponent(id);
    this.select(id);
    // Se guarda la distancia entre el puntero y el centro del componente para
    // que no "salte" al centro del cursor cuando empiece a moverse.
    const point = this.canvas.toSvgPoint(event.clientX, event.clientY);
    this.drag = { mode: 'move', id, dx: point.x - component.x, dy: point.y - component.y };
    this.circuit.startDrag(id);
  }

  continueMove(point) {
    const { x, y } = this.clampToCanvas({ x: snap(point.x - this.drag.dx), y: snap(point.y - this.drag.dy) });
    this.circuit.dragTo(x, y);
  }

  finishMove() {
    this.drag = null;
    this.circuit.endDrag(); // si quedó encimado, el modelo lo devuelve a su lugar
  }

  // --- Trazar cables ---

  startWire(start) {
    this.select(null);
    // verticalFirst: orientación del primer tramo de la L. Se decide con el primer
    // movimiento claro del usuario (como en KiCad): si arranca hacia abajo, el
    // cable baja primero; si arranca hacia un lado, avanza primero en horizontal.
    this.drag = { mode: 'wire', start, end: start, verticalFirst: null };
  }

  continueWire(point) {
    const { start } = this.drag;
    const end = this.clampToCanvas({ x: snap(point.x), y: snap(point.y) }, 0);
    const dx = Math.abs(end.x - start.x);
    const dy = Math.abs(end.y - start.y);

    if (dx === 0 && dy === 0) this.drag.verticalFirst = null;      // volvió al inicio: se decide de nuevo
    else if (this.drag.verticalFirst === null) this.drag.verticalFirst = dy > dx;

    this.drag.end = end;
    this.canvas.showWirePreview(this.wirePath());
  }

  finishWire() {
    const points = this.wirePath();
    this.cancelDrag();
    this.circuit.addWirePath(points); // si inicio = fin no crea nada
  }

  /** Puntos del cable en L: [inicio, codo, fin]. Si están alineados, el codo coincide y se descarta. */
  wirePath() {
    const { start, end, verticalFirst } = this.drag;
    const elbow = verticalFirst ? { x: start.x, y: end.y } : { x: end.x, y: start.y };
    return [start, elbow, end];
  }

  // ---------- Agregar componentes desde la barra ----------

  bindToolbarEvents() {
    for (const button of this.toolbar.querySelectorAll('[data-type]')) {
      const type = button.dataset.type;

      button.addEventListener('pointerdown', (event) => {
        if (event.button !== 0) return;
        releaseTextFocus();
        this.drag = { mode: 'place', type, target: null, moved: false, startX: event.clientX, startY: event.clientY };
        button.setPointerCapture(event.pointerId);
        event.preventDefault();
      });

      button.addEventListener('pointermove', (event) => {
        if (this.drag?.mode !== 'place') return;
        // Con el dedo, un toque casi siempre mueve el puntero unos píxeles: solo cuenta
        // como arrastre si se aleja más de TAP_TOLERANCE; si no, sigue siendo un toque.
        if (!this.drag.moved) {
          const distance = Math.hypot(event.clientX - this.drag.startX, event.clientY - this.drag.startY);
          if (distance <= TAP_TOLERANCE) return;
          this.drag.moved = true;
        }
        const point = this.canvas.toSvgPoint(event.clientX, event.clientY);
        if (this.canvas.contains(point)) {
          // La vista previa se muestra donde realmente quedará: el lugar libre más cercano.
          this.drag.target = this.nearestFreeSpot(type, { x: snap(point.x), y: snap(point.y) });
          this.canvas.showGhost({ id: '', type, rotation: 0, ...this.drag.target });
        } else {
          this.drag.target = null;
          this.canvas.hideGhost();
        }
      });

      button.addEventListener('pointerup', () => {
        if (this.drag?.mode !== 'place') return;
        const { target, moved } = this.drag;
        this.drag = null;
        this.canvas.hideGhost();

        if (target) this.place(type, target);                   // soltado sobre el lienzo
        else if (!moved) this.place(type, this.freeSpot(type)); // clic simple
        // soltado fuera del lienzo: se cancela
      });

      button.addEventListener('pointercancel', () => {
        this.drag = null;
        this.canvas.hideGhost();
      });

      // Accesibilidad: con teclado (Tab + Enter) no hay eventos de puntero, solo "click".
      // event.detail === 0 significa que el click no vino del mouse.
      button.addEventListener('click', (event) => {
        if (event.detail === 0) this.place(type, this.freeSpot(type));
      });
    }
  }

  place(type, { x, y }) {
    const component = this.circuit.addComponent(type, x, y);
    this.select(component.id);
  }

  /** Lugar libre más cercano al centro de lo que se ve (para el toque o clic simple en la barra). */
  freeSpot(type) {
    const center = this.canvas.viewCenter(); // centro de lo que se está viendo
    return this.nearestFreeSpot(type, { x: snap(center.x), y: snap(center.y) });
  }

  /**
   * Busca en "anillos" cada vez más grandes alrededor del punto deseado el primer lugar
   * de la cuadrícula donde el componente no se encime con otro. Dentro de cada anillo
   * se prueban primero los puntos más cercanos.
   */
  nearestFreeSpot(type, desired) {
    const MAX_RINGS = 15;
    for (let ring = 0; ring <= MAX_RINGS; ring++) {
      const candidates = [];
      for (let dx = -ring; dx <= ring; dx++) {
        for (let dy = -ring; dy <= ring; dy++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue; // solo el borde del anillo
          candidates.push(this.clampToCanvas({ x: desired.x + dx * GRID_SIZE, y: desired.y + dy * GRID_SIZE }));
        }
      }
      candidates.sort((a, b) =>
        Math.hypot(a.x - desired.x, a.y - desired.y) - Math.hypot(b.x - desired.x, b.y - desired.y));
      const free = candidates.find((p) => this.circuit.isFree(type, p.x, p.y));
      if (free) return free;
    }
    return desired; // lienzo lleno: se acepta encimado antes que perder el componente
  }

  /** Limita un punto al área del lienzo, dejando `margin` px libres en el borde. */
  clampToCanvas({ x, y }, margin = EDGE_MARGIN) {
    return {
      x: Math.min(Math.max(x, margin), SHEET_WIDTH - margin),
      y: Math.min(Math.max(y, margin), SHEET_HEIGHT - margin),
    };
  }

  // ---------- Teclado ----------

  bindKeyboard() {
    document.addEventListener('keydown', (event) => {
      // No interferir cuando el usuario escribe en un campo de texto.
      if (event.target.closest('input, textarea, select, [contenteditable]')) return;
      // Deshacer / rehacer (Cmd en Mac, Ctrl en Windows/Linux)
      if (event.ctrlKey || event.metaKey) {
        const key = event.key.toLowerCase();
        if (key === 'z' && !event.shiftKey) { event.preventDefault(); this.undo(); }
        else if (key === 'y' || (key === 'z' && event.shiftKey)) { event.preventDefault(); this.redo(); }
        return;
      }
      // Zoom con el teclado: + acerca, − aleja, 0 muestra todo el circuito.
      if (event.key === '+' || event.key === '=') { this.zoomIn(); return; }
      if (event.key === '-') { this.zoomOut(); return; }
      if (event.key === '0') { this.fitView(); return; }

      if (event.key === 'Escape' && this.drag) {
        this.cancelDrag(); // cancelar el cable o el movimiento en curso
        return;
      }
      if (!this.selectedId) return;

      switch (event.key) {
        case 'r':
        case 'R':
          this.rotateSelected();
          break;
        case 'Delete':
        case 'Backspace':
          event.preventDefault(); // Retroceso no debe navegar hacia atrás
          this.deleteSelected();
          break;
        case 'Escape':
          this.select(null);
          break;
        default:
      }
    });
  }
}
