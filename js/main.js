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
import {
  validateCircuit,
  ValidationError
} from './model/validation.js';
import { solveDC } from './solver/dc.js';
import { solveAC } from './solver/ac.js';
import { solveTransient } from './transient/transient.js';
import { AnalysisPanel, InputError } from './ui/analysis-panel.js';
import { renderDCResults, renderACResults, renderTransientResults, renderError } from './ui/results.js';
import { PropertiesPanel } from './ui/properties.js';
import {
  validateFile,
  saveCircuit,
  loadCircuit
} from './model/storage.js';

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
  newButton: document.getElementById('btn-new'),
saveButton: document.getElementById('btn-save'),
loadButton: document.getElementById('btn-load'),
fileInput: document.getElementById('file-input'),
exampleSelect: document.getElementById('example-select'),
  
};

const resultsHint = (label) =>
  `<p class="text-body-secondary mb-0">Pulsa <strong>Simular ${label}</strong> para ver los resultados.</p>`;


async function loadExample(url) {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(
      `No se pudo cargar ${url} (HTTP ${response.status})`
    );
  }

  const data = await response.json();

  return validateFile(data);
}


/** Ejecuta el análisis de la pestaña activa sobre el circuito actual. */
function simulate(circuit, panel) {
  try {
    const analysis = ANALYSES[panel.mode];

    const options = panel.readOptions();

    const netlist = validateCircuit(
      circuit.toModel()
    );

    analysis.render(
      dom.results,
      netlist,
      analysis.solve(netlist, options)
    );

  } catch (error) {

    if (!(error instanceof InputError) &&
        !(error instanceof ValidationError)) {

      console.error(error);
    }

    renderError(dom.results, error);
  }
}

/** Eliminar: con cualquier selección. Rotar: solo componentes (la tierra no rota). */
function updateSelectionButtons(selection) {
  dom.deleteButton.disabled = !selection;
  dom.rotateButton.disabled = selection?.kind !== 'component' || selection.item.type === 'GND';
}


function setupStorage(circuit, editor, panel) {


function configureAnalysis(data) {
  const hasAC = data.components.some(
    component => component.type === 'VAC'
  );

  if (hasAC) {
    panel.setMode('ac');

    const frequencyInput = document.getElementById('ac-frequency');

    frequencyInput.value = '159.15';
    frequencyInput.classList.remove('is-invalid');
  } else {
    panel.setMode('dc');
  }
}

  
function applyCircuit(data) {
  editor.select(null);

  circuit.replaceCircuit({
    components: data.components,
    wires: data.wires
  });

  dom.circuitName.textContent = data.name ?? 'Mi circuito';
  editor.fitView(); // que el circuito cargado se vea completo

  configureAnalysis(data);
}


  function setBusy(busy) {
    dom.newButton.disabled = busy;
    dom.saveButton.disabled = busy;
    dom.loadButton.disabled = busy;
    dom.exampleSelect.disabled = busy;
  }

  dom.newButton.addEventListener('click', () => {

    const confirmed = window.confirm(
      '¿Deseas crear un circuito nuevo?'
    );

    if (!confirmed) return;

    applyCircuit({
      name: 'Nuevo circuito',
      components: [],
      wires: []
    });
  });

  dom.saveButton.addEventListener('click', () => {

    try {
      saveCircuit(circuit);

    } catch (error) {
      renderError(dom.results, error);
    }
  });

  dom.loadButton.addEventListener('click', () => {

    dom.fileInput.click();
  });

  dom.fileInput.addEventListener('change', async () => {

    const file = dom.fileInput.files[0];

    if (!file) return;

    setBusy(true);

    try {
      const data = await loadCircuit(file);

      applyCircuit(data);

    } catch (error) {
      renderError(dom.results, error);

    } finally {
      dom.fileInput.value = '';
      setBusy(false);
    }
  });

  dom.exampleSelect.addEventListener('change', async () => {

    const url = dom.exampleSelect.value;

    if (!url) return;

    setBusy(true);

    try {
      const data = await loadExample(url);

      applyCircuit(data);

    } catch (error) {
      renderError(dom.results, error);

    } finally {
      dom.exampleSelect.value = '';
      setBusy(false);
    }
  });

  setBusy(false);
}


async function init() {
  try {
    const json = await loadExample(EXAMPLE_URL);
    dom.circuitName.textContent = json.name ?? 'Circuito';

    
const circuit = new Circuit(json);
const canvas = new CircuitCanvas(dom.svg);

const properties = new PropertiesPanel(circuit);

const editor = new EditorController({
  circuit,
  canvas,
  toolbar: dom.toolbar,

  onSelectionChange: (selection) => {
    updateSelectionButtons(selection);
    properties.setSelection(selection);
  },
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

    // Lupa: el botón del medio muestra el % de zoom y, al tocarlo, ajusta la vista al circuito.
    const zoomLevel = document.getElementById('zoom-level');
    canvas.onViewChange = (percent) => { zoomLevel.textContent = `${percent} %`; };
    document.getElementById('btn-zoom-in').addEventListener('click', () => editor.zoomIn());
    document.getElementById('btn-zoom-out').addEventListener('click', () => editor.zoomOut());
    document.getElementById('btn-zoom-fit').addEventListener('click', () => editor.fitView());
    editor.fitView();
    setupStorage(circuit, editor, panel);

    dom.simulateButton.disabled = false;
  } catch (error) {
    console.error(error);
    renderError(dom.results, error);
  }
}

init();
