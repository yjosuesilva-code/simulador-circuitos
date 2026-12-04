
import { buildNetlist } from './netlist.js';

const VALID_TYPES = new Set([
  'R', 'C', 'L', 'V', 'VAC', 'I', 'GND'
]);

export class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ValidationError';
  }
}

export function validateCircuit(model) {

  const components = model.components;

  const electrical = components.filter(
    c => c.type !== 'GND'
  );

  if (electrical.length === 0) {
    throw new ValidationError(
      'ERROR: agrega componentes al circuito.'
    );
  }

  if (!components.some(c => c.type === 'GND')) {
    throw new ValidationError(
      'ERROR: el circuito no tiene tierra (GND).'
    );
  }

  for (const component of components) {

    if (!VALID_TYPES.has(component.type)) {
      throw new ValidationError(
        `ERROR: tipo desconocido en ${component.id}.`
      );
    }

    if (component.type === 'GND') {
      continue;
    }

    if (!Number.isFinite(component.value)) {
      throw new ValidationError(
        `ERROR: ${component.id} tiene un valor inválido.`
      );
    }

    if (component.value <= 0) {
      throw new ValidationError(
        `ERROR: el valor de ${component.id} debe ser mayor que cero.`
      );
    }
  }

  const netlist = buildNetlist(model);

  const nodeUsage = new Map();

  for (const component of netlist.components) {

    const nodes = new Set([
      component.n1,
      component.n2
    ]);

    for (const node of nodes) {
      nodeUsage.set(
        node,
        (nodeUsage.get(node) ?? 0) + 1
      );
    }
  }

  for (const component of netlist.components) {

    const loose1 =
      component.n1 !== 0 &&
      nodeUsage.get(component.n1) === 1;

    const loose2 =
      component.n2 !== 0 &&
      nodeUsage.get(component.n2) === 1;

    if (loose1 && loose2) {
      throw new ValidationError(
        `ERROR: ${component.id} está aislado del circuito.`
      );
    }

    if (loose1 || loose2) {
      throw new ValidationError(
        `ERROR: ${component.id} tiene un terminal sin conectar.`
      );
    }
  }

  const visited = new Set([0]);
  const pending = [0];

  while (pending.length > 0) {

    const node = pending.pop();

    for (const component of netlist.components) {

      let neighbor;

      if (component.n1 === node) {
        neighbor = component.n2;
      } else if (component.n2 === node) {
        neighbor = component.n1;
      } else {
        continue;
      }

      if (!visited.has(neighbor)) {
        visited.add(neighbor);
        pending.push(neighbor);
      }
    }
  }

  for (const component of netlist.components) {

    if (!visited.has(component.n1) ||
        !visited.has(component.n2)) {

      throw new ValidationError(
        `ERROR: ${component.id} pertenece a una parte del circuito desconectada de tierra.`
      );
    }
  }

  return netlist;
}
