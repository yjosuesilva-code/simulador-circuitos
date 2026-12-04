
import { parseValue, UNIT_BY_TYPE } from '../model/units.js';

export class PropertiesPanel {

  constructor(circuit) {
    this.circuit = circuit;
    this.selectedId = null;

    this.empty = document.getElementById('properties-empty');
    this.form = document.getElementById('properties-form');
    this.id = document.getElementById('property-id');
    this.value = document.getElementById('property-value');
    this.unit = document.getElementById('property-unit');
    this.message = document.getElementById('property-message');

    this.form.addEventListener('submit', (event) => {
      event.preventDefault();
      this.applyValue();
    });
  }

  setSelection(selection) {
    this.message.textContent = '';

    if (!selection ||
        selection.kind !== 'component' ||
        selection.item.type === 'GND') {

      this.selectedId = null;
      this.form.hidden = true;
      this.empty.hidden = false;
      return;
    }

    const component = selection.item;

    this.selectedId = component.id;
    this.empty.hidden = true;
    this.form.hidden = false;

    this.id.textContent = component.id;
    this.value.value = String(component.value);
    this.unit.textContent = UNIT_BY_TYPE[component.type] ?? '';
  }

  applyValue() {
    if (!this.selectedId) {
      return;
    }

    const newValue = parseValue(this.value.value);

    if (!Number.isFinite(newValue)) {
      this.showMessage('ERROR: escribe un valor válido.', true);
      return;
    }

    const updated = this.circuit.updateValue(
      this.selectedId,
      newValue
    );

    if (!updated) {
      this.showMessage('ERROR: valor no permitido.', true);
      return;
    }

    this.value.value = String(newValue);
    this.value.blur();

    this.showMessage('Valor actualizado correctamente.', false);
  }

  showMessage(text, isError) {
    this.message.textContent = text;

    this.message.className = isError
      ? 'small mt-2 text-danger'
      : 'small mt-2 text-success';
  }
}
