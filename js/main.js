/**
 * Punto de entrada: conecta las capas.
 *
 *   Circuit (modelo) ◄──── EditorController ◄──── mouse / teclado
 *        │  onChange           │
 *        │                     └──► CircuitCanvas (dibujo)
 *        └──toModel──► buildNetlist ──► ANALYSES[modo] ──► tabla de resultados
 *                                          ▲
 *                     AnalysisPanel ───────┘ (pestaña activa + sus opciones)
 *
 * Este archivo solo coordina; no contiene lógica de dibujo ni de cálculo.
 */
import { Circuit } from './model/circuit.js';
import { CircuitCanvas } from './editor/canvas.js';
import { EditorController } from './editor/interaction.js';
import { buildNetlist } from './model/netlist.js';
import { solveDC } from './solver/dc.js';
import { solveAC } from './solver/ac.js';
import { solveTransient } from './transient/transient.js';
import { AnalysisPanel, InputError } from './ui/analysis-panel.js';
import { renderDCResults, renderACResults, renderTransientResults, renderError } from './ui/results.js';

// Circuito de ejemplo: por defecto el divisor de voltaje. Se puede elegir otro con
// ?ejemplo=nombre en la dirección (ej.: index.html?ejemplo=rc-transitorio carga examples/rc-transitorio.json).
const exampleName = new URLSearchParams(location.search).get('ejemplo') ?? 'divisor-voltaje';
const EXAMPLE_URL = `examples/${encodeURIComponent(exampleName)}.json`;

/**
 * Cada análisis = cómo resolver + cómo mostrar. Agregar uno es agregar una entrada aquí;
 * simulate() no cambia.
 */
const ANALYSES = {
  dc: { solve: (netlist) => solveDC(netlist), render: renderDCResults },
  ac: { solve: (netlist, options) => solveAC(netlist, options.frequency), render: renderACResults },
  transient: { solve: (netlist, options) => solveTransient(netlist, options.dt, options.tFinal), render: renderTransientResults },
};

const dom = {
  svg: document.getElementById('circuit-canvas'),
  toolbar: document.getElementById('toolbar'),
  results: document.getElementById('results'),
  circuitName: document.getElementById('circuit-name'),
  simulateButton: document.getElementById('btn-simulate'),
  rotateButton: document.getElementById('btn-rotate'),
  deleteButton: document.getElementById('btn-delete'),
  undoButton: document.getElementById('btn-undo'),
  redoButton: document.getElementById('btn-redo'),
  analysisTabs: document.getElementById('analysis-tabs'),
  analysisOptions: document.getElementById('analysis-options'),
};

const resultsHint = (label) =>
  `<p class="text-body-secondary mb-0">Pulsa <strong>Simular ${label}</strong> para ver los resultados.</p>`;

async function loadExample(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`No se pudo cargar ${url} (HTTP ${response.status})`);
  return response.json();
}

/** Ejecuta el análisis de la pestaña activa sobre el circuito actual. */
function simulate(circuit, panel) {
  try {
    const analysis = ANALYSES[panel.mode];
    const options = panel.readOptions();
    const netlist = buildNetlist(circuit.toModel());
    analysis.render(dom.results, netlist, analysis.solve(netlist, options));
  } catch (error) {
    if (!(error instanceof InputError)) console.error(error); // un dato mal escrito no es un fallo
    renderError(dom.results, error);
  }
}

/** Eliminar: con cualquier selección. Rotar: solo componentes (la tierra no rota). */
function updateSelectionButtons(selection) {
  dom.deleteButton.disabled = !selection;
  dom.rotateButton.disabled = selection?.kind !== 'component' || selection.item.type === 'GND';
}

async function init() {
  try {
    const json = await loadExample(EXAMPLE_URL);
    dom.circuitName.textContent = json.name ?? 'Circuito';

    const circuit = new Circuit(json);
    const canvas = new CircuitCanvas(dom.svg);
    const editor = new EditorController({
      circuit, canvas, toolbar: dom.toolbar, onSelectionChange: updateSelectionButtons,
    });

    // Al cambiar de pestaña, los resultados del otro análisis dejan de mostrarse.
    const panel = new AnalysisPanel({
      tabs: dom.analysisTabs,
      options: dom.analysisOptions,
      onModeChange: (mode, label) => {
        dom.simulateButton.textContent = `▶ Simular ${label}`;
        dom.results.innerHTML = resultsHint(label);
      },
    });

    circuit.onChange(() => {
      // Si el circuito cambia, los resultados mostrados ya no corresponden.
      dom.results.innerHTML = resultsHint(panel.label);
      dom.undoButton.disabled = !circuit.canUndo;
      dom.redoButton.disabled = !circuit.canRedo;
    });

    dom.simulateButton.addEventListener('click', () => simulate(circuit, panel));
    // Enter en el campo de frecuencia también simula.
    dom.analysisOptions.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') simulate(circuit, panel);
    });
    dom.rotateButton.addEventListener('click', () => editor.rotateSelected());
    dom.deleteButton.addEventListener('click', () => editor.deleteSelected());
    dom.undoButton.addEventListener('click', () => editor.undo());
    dom.redoButton.addEventListener('click', () => editor.redo());
    dom.simulateButton.disabled = false;
  } catch (error) {
    console.error(error);
    renderError(dom.results, error);
  }
}

init();
