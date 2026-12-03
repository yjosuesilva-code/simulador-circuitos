/**
 * Presentación de resultados en tablas (Bootstrap).
 *
 * Resultados DC y AC. Pendiente para P4: transitorio (gráficas).
 */
import { formatValue } from '../model/units.js';
import { Complex } from '../solver/complex.js';

/**
 * Escapa texto antes de insertarlo con innerHTML. Los id vienen de archivos JSON que
 * el usuario puede cargar; sin esto, un id como "<img onerror=...>" ejecutaría código (XSS).
 */
const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (ch) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
));

const TYPE_NAMES = {
  R: 'Resistencia', C: 'Capacitor', L: 'Inductor',
  V: 'Fuente DC', VAC: 'Fuente AC', I: 'Fuente de corriente',
};

/**
 * @param {HTMLElement} container
 * @param {{components: Array}} netlist
 * @param {{nodeVoltages: number[], currents: Object}} result
 */
export function renderDCResults(container, netlist, result) {
  const { nodeVoltages, currents } = result;

  const nodeRows = nodeVoltages
    .map((v, node) => `
      <tr>
        <td>${node === 0 ? '0 <span class="text-body-secondary">(tierra)</span>' : node}</td>
        <td class="text-end font-monospace">${formatValue(v, 'V')}</td>
      </tr>`)
    .join('');

  let totalPower = 0;
  let largestPower = 0;
  const componentRows = netlist.components
    .map((c) => {
      const voltage = nodeVoltages[c.n1] - nodeVoltages[c.n2];
      const current = currents[c.id];
      const power = voltage * current;
      totalPower += power;
      largestPower = Math.max(largestPower, Math.abs(power));
      return `
        <tr>
          <td><strong>${escapeHtml(c.id)}</strong><br><small class="text-body-secondary">${TYPE_NAMES[c.type] ?? escapeHtml(c.type)}</small></td>
          <td class="text-center font-monospace">${c.n1}→${c.n2}</td>
          <td class="text-end font-monospace">${formatValue(voltage, 'V')}</td>
          <td class="text-end font-monospace">${formatValue(current, 'A')}</td>
          <td class="text-end font-monospace ${power < -1e-12 ? 'text-success' : ''}">${formatValue(power, 'W')}</td>
        </tr>`;
    })
    .join('');

  // La suma no da exactamente 0 porque las conductancias GMIN (mna.js) disipan unos
  // picovatios. Si es despreciable frente a las potencias del circuito, se muestra 0.
  const powerBalance = Math.abs(totalPower) < 1e-6 * largestPower ? 0 : totalPower;

  container.innerHTML = `
    <h3 class="h6 text-uppercase text-body-secondary mt-1">Voltaje en los nodos</h3>
    <table class="table table-sm align-middle mb-4">
      <thead><tr><th>Nodo</th><th class="text-end">Voltaje</th></tr></thead>
      <tbody>${nodeRows}</tbody>
    </table>

    <h3 class="h6 text-uppercase text-body-secondary">Componentes</h3>
    <div class="table-responsive">
      <table class="table table-sm align-middle">
        <thead>
          <tr>
            <th>Componente</th><th class="text-center">Nodos</th>
            <th class="text-end">Voltaje</th><th class="text-end">Corriente</th><th class="text-end">Potencia</th>
          </tr>
        </thead>
        <tbody>${componentRows}</tbody>
        <tfoot>
          <tr class="table-light">
            <td colspan="4" class="text-end"><small>Suma de potencias (debe ser 0)</small></td>
            <td class="text-end font-monospace">${formatValue(powerBalance, 'W')}</td>
          </tr>
        </tfoot>
      </table>
    </div>
    <p class="small text-body-secondary mb-0">
      Corriente positiva: circula de n1 a n2 por dentro del componente.
      Potencia negativa (en verde): el componente entrega energía.
    </p>`;
}

/** Fasor como texto: "7.071 V ∠ −45.0°". Si la magnitud es 0, la fase no tiene sentido y se omite. */
function formatPhasor({ mag, phase }, unit) {
  if (mag === 0) return formatValue(0, unit);
  // Se redondea ANTES de decidir el signo: una fase de −0.00001° debe verse como 0.0°, no −0.0°.
  const rounded = Number(phase.toFixed(1));
  const sign = rounded < 0 ? '−' : '';
  return `${formatValue(mag, unit)} ∠ ${sign}${Math.abs(rounded).toFixed(1)}°`;
}

/** Celda de tabla con el fasor en dos líneas: magnitud arriba y fase debajo (cabe en columnas angostas). */
function phasorCell({ mag, phase }, unit) {
  const [magnitude, angle] = formatPhasor({ mag, phase }, unit).split(' ∠ ');
  const angleLine = angle ? `<br><small class="text-body-secondary">∠ ${angle}</small>` : '';
  return `<td class="text-end font-monospace text-nowrap">${magnitude}${angleLine}</td>`;
}

/**
 * Resultados AC: magnitud ∠ fase de cada nodo y de cada componente.
 *
 * Los valores son de PICO (amplitud), porque la fuente AC se define por su amplitud.
 * La potencia activa promedio con fasores de pico es P = ½ · Re(V · I*), donde I* es el
 * conjugado de I. Igual que en DC, la suma de P de todos los componentes debe dar 0.
 *
 * @param {HTMLElement} container
 * @param {{components: Array}} netlist
 * @param {{frequency: number, nodeVoltages: {mag, phase}[], currents: Object}} result
 */
export function renderACResults(container, netlist, result) {
  const { frequency, nodeVoltages, currents } = result;
  // Se pasa a forma rectangular para poder restar voltajes: V = V(n1) − V(n2).
  const phasors = nodeVoltages.map(({ mag, phase }) => Complex.fromPolar(mag, phase));
  const hasAcSource = netlist.components.some((c) => c.type === 'VAC');

  const nodeRows = nodeVoltages
    .map((v, node) => `
      <tr>
        <td>${node === 0 ? '0 <span class="text-body-secondary">(tierra)</span>' : node}</td>
        <td class="text-end font-monospace">${formatPhasor(v, 'V')}</td>
      </tr>`)
    .join('');

  let totalPower = 0;
  let largestPower = 0;
  const componentRows = netlist.components
    .map((c) => {
      const voltage = phasors[c.n1].sub(phasors[c.n2]);
      const current = Complex.fromPolar(currents[c.id].mag, currents[c.id].phase);
      const power = 0.5 * voltage.mul(current.conj()).re;
      totalPower += power;
      largestPower = Math.max(largestPower, Math.abs(power));
      const voltagePolar = { mag: voltage.abs() < 1e-12 ? 0 : voltage.abs(), phase: voltage.phase() };
      return `
        <tr>
          <td><strong>${escapeHtml(c.id)}</strong><br><small class="text-body-secondary">${TYPE_NAMES[c.type] ?? escapeHtml(c.type)}</small></td>
          <td class="text-center font-monospace text-nowrap">${c.n1}→${c.n2}</td>
          ${phasorCell(voltagePolar, 'V')}
          ${phasorCell(currents[c.id], 'A')}
          <td class="text-end font-monospace text-nowrap ${power < -1e-12 ? 'text-success' : ''}">${formatValue(power, 'W')}</td>
        </tr>`;
    })
    .join('');

  // Igual que en DC: las admitancias GMIN disipan picovatios; si es despreciable, se muestra 0.
  const powerBalance = Math.abs(totalPower) < 1e-6 * largestPower ? 0 : totalPower;

  const warning = hasAcSource ? '' : `
    <div class="alert alert-warning py-2 small">
      El circuito no tiene ninguna <strong>fuente AC</strong>: en el análisis AC las fuentes DC
      valen 0, así que todos los resultados son 0.
    </div>`;

  container.innerHTML = `
    ${warning}
    <p class="small text-body-secondary mb-3">
      Frecuencia: <strong class="font-monospace">${formatValue(frequency, 'Hz')}</strong>
      (ω = ${formatValue(2 * Math.PI * frequency, 'rad/s')}) · valores de pico (amplitud)
    </p>

    <h3 class="h6 text-uppercase text-body-secondary">Voltaje en los nodos</h3>
    <table class="table table-sm align-middle mb-4">
      <thead><tr><th>Nodo</th><th class="text-end">Magnitud ∠ fase</th></tr></thead>
      <tbody>${nodeRows}</tbody>
    </table>

    <h3 class="h6 text-uppercase text-body-secondary">Componentes</h3>
    <div class="table-responsive">
      <table class="table table-sm align-middle">
        <thead>
          <tr>
            <th>Componente</th><th class="text-center">Nodos</th>
            <th class="text-end">Voltaje</th><th class="text-end">Corriente</th><th class="text-end text-nowrap">P activa</th>
          </tr>
        </thead>
        <tbody>${componentRows}</tbody>
        <tfoot>
          <tr class="table-light">
            <td colspan="4" class="text-end"><small>Suma de potencias activas (debe ser 0)</small></td>
            <td class="text-end font-monospace">${formatValue(powerBalance, 'W')}</td>
          </tr>
        </tfoot>
      </table>
    </div>
    <p class="small text-body-secondary mb-0">
      La fase se mide respecto a la fuente con fase 0°. Capacitores e inductores tienen P = 0:
      no consumen energía en promedio, solo la almacenan y la devuelven.
    </p>`;
}

export function renderError(container, error) {
  container.innerHTML = `
    <div class="alert alert-danger mb-0" role="alert">
      <strong>No se pudo simular.</strong><br>${escapeHtml(error.message)}
    </div>`;
}
