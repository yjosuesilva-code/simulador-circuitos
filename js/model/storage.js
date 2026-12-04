
const VALID_TYPES = new Set([
  'R', 'C', 'L', 'V', 'VAC', 'I', 'GND'
]);

const VALID_ROTATIONS = [0, 90, 180, 270];

function isObject(value) {
  return value !== null &&
         typeof value === 'object' &&
         !Array.isArray(value);
}

function isPoint(point) {
  return isObject(point) &&
         Number.isFinite(point.x) &&
         Number.isFinite(point.y);
}

export function validateFile(data) {

  if (!isObject(data)) {
    throw new Error('ERROR: archivo JSON inválido.');
  }

  if (!Array.isArray(data.components) ||
      !Array.isArray(data.wires)) {
    throw new Error(
      'ERROR: faltan los componentes o cables.'
    );
  }

  const ids = new Set();

  const components = data.components.map(c => {

    if (!isObject(c)) {
      throw new Error('ERROR: componente inválido.');
    }

    if (!VALID_TYPES.has(c.type)) {
      throw new Error('ERROR: tipo de componente desconocido.');
    }

    if (typeof c.id !== 'string' ||
        !new RegExp(`^${c.type}[1-9]\\d*$`).test(c.id) ||
        !Number.isSafeInteger(Number(c.id.slice(c.type.length))) ||
        ids.has(c.id)) {
      throw new Error('ERROR: identificador de componente inválido o repetido.');
    }

    ids.add(c.id);

    if (!isPoint(c)) {
      throw new Error(
        `ERROR: posición inválida en ${c.id}.`
      );
    }

    const rotation = c.rotation ?? 0;

    if (!VALID_ROTATIONS.includes(rotation)) {
      throw new Error(
        `ERROR: rotación inválida en ${c.id}.`
      );
    }

    const component = {
      id: c.id,
      type: c.type,
      x: c.x,
      y: c.y,
      rotation
    };

    if (c.type !== 'GND') {

      if (!Number.isFinite(c.value) || c.value <= 0) {
        throw new Error(
          `ERROR: valor inválido en ${c.id}.`
        );
      }

      component.value = c.value;
    }

    if (c.type === 'VAC') {

      const phase = c.phase ?? 0;

      if (!Number.isFinite(phase)) {
        throw new Error(
          `ERROR: fase inválida en ${c.id}.`
        );
      }

      component.phase = phase;
    }

    return component;
  });

  const wires = data.wires.map(w => {

    if (!isObject(w)) {
      throw new Error('ERROR: cable inválido.');
    }

    if (typeof w.id !== 'string' ||
        !/^W[1-9]\d*$/.test(w.id) ||
        !Number.isSafeInteger(Number(w.id.slice(1))) ||
        ids.has(w.id)) {
      throw new Error(
        'ERROR: identificador de cable inválido o repetido.'
      );
    }

    ids.add(w.id);

    if (!isPoint(w.from) || !isPoint(w.to)) {
      throw new Error(
        `ERROR: coordenadas inválidas en ${w.id}.`
      );
    }

    if (w.from.x === w.to.x &&
        w.from.y === w.to.y) {
      throw new Error(
        `ERROR: ${w.id} tiene longitud cero.`
      );
    }

    if (w.from.x !== w.to.x &&
        w.from.y !== w.to.y) {
      throw new Error(
        `ERROR: ${w.id} es un cable diagonal.`
      );
    }

    return {
      id: w.id,
      from: { x: w.from.x, y: w.from.y },
      to: { x: w.to.x, y: w.to.y }
    };
  });

  return {
    name: typeof data.name === 'string'
      ? data.name
      : 'Mi circuito',

    description: typeof data.description === 'string'
      ? data.description
      : '',

    components,
    wires
  };
}

export function serializeCircuit(
  circuit,
  name = 'Mi circuito'
) {

  const state = circuit.snapshot();

  const data = validateFile({
    name,
    components: state.components,
    wires: state.wires
  });

  return JSON.stringify(data, null, 2);
}

export function parseCircuit(text) {

  let data;

  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(
      'ERROR: el archivo no contiene un JSON válido.'
    );
  }

  return validateFile(data);
}

export function saveCircuit(circuit) {

  const json = serializeCircuit(circuit);

  const blob = new Blob([json], {
    type: 'application/json'
  });

  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');

  link.href = url;
  link.download = 'mi-circuito.json';

  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function loadCircuit(file) {

  if (!file) {
    throw new Error('ERROR: selecciona un archivo.');
  }

  if (file.size > 2 * 1024 * 1024) {
    throw new Error(
      'ERROR: el archivo supera los 2 MB.'
    );
  }

  const text = await file.text();

  return parseCircuit(text);
}
