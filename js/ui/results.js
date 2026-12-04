/**
 * Presentación de resultados en tablas (Bootstrap).
 *
 * Resultados DC, AC y transitorio (tabla de valores y gráfica con Chart.js).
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

/** Gráfica que se está mostrando. Se destruye antes de crear otra (Chart.js lo exige para reusar el canvas). */
let currentChart = null;

/**
 * Resultados del transitorio: una gráfica (Chart.js) donde se elige qué graficar, y una
 * tabla con el valor inicial y final de cada magnitud.
 *
 * @param {HTMLElement} container
 * @param {{components: Array}} netlist
 * @param {{time: number[], nodeVoltages: number[][], currents: Object<string, number[]>}} result
 */
export function renderTransientResults(container, netlist, result) {
  currentChart?.destroy();
  currentChart = null;

  const { time, nodeVoltages, currents } = result;
  const last = time.length - 1;

  // Todo lo que se puede graficar: el voltaje de cada nodo (menos la tierra) y la corriente de cada componente.
  const series = [];
  for (let node = 1; node < nodeVoltages.length; node++) {
    series.push({ label: `Voltaje del nodo ${node}`, unit: 'V', values: nodeVoltages[node] });
  }
  for (const comp of netlist.components) {
    series.push({ label: `Corriente de ${comp.id}`, unit: 'A', values: currents[comp.id] });
  }

  // Por defecto, el voltaje del último nodo (en un RC serie es el del capacitor).
  const defaultIndex = Math.max(0, nodeVoltages.length - 2);

  const options = series
    .map((s, i) => `<option value="${i}"${i === defaultIndex ? ' selected' : ''}>${escapeHtml(s.label)}</option>`)
    .join('');

  const rows = series
    .map((s) => `
      <tr>
        <td>${escapeHtml(s.label)}</td>
        <td class="text-end font-monospace text-nowrap">${formatValue(s.values[0], s.unit)}</td>
        <td class="text-end font-monospace text-nowrap">${formatValue(s.values[last], s.unit)}</td>
      </tr>`)
    .join('');

  const dt = time[1] - time[0];
  const chartAvailable = typeof Chart !== 'undefined';

  container.innerHTML = `
    <p class="small text-body-secondary mb-3">
      Hasta <strong class="font-monospace">${formatValue(time[last], 's')}</strong>
      en pasos de <strong class="font-monospace">${formatValue(dt, 's')}</strong>
      (${last} pasos, Euler hacia atrás). Condiciones iniciales: capacitores a 0 V e inductores a 0 A.
    </p>

    <label for="tr-series" class="form-label small fw-semibold mb-1">Graficar</label>
    <select id="tr-series" class="form-select form-select-sm mb-2">${options}</select>
    ${chartAvailable
      ? '<div class="tr-chart-box"><canvas id="tr-chart" aria-label="Gráfica del transitorio"></canvas></div>'
      : `<div class="alert alert-warning py-2 small">
           No se pudo cargar Chart.js (revisa la conexión a Internet), así que no hay gráfica.
           La tabla de abajo sí se calcula.
         </div>`}

    <h3 class="h6 text-uppercase text-body-secondary mt-3">Valores inicial y final</h3>
    <div class="table-responsive">
      <table class="table table-sm align-middle mb-0">
        <thead>
          <tr><th>Magnitud</th><th class="text-end">En t = 0</th><th class="text-end">En t = ${formatValue(time[last], 's')}</th></tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    <p class="small text-body-secondary mt-2 mb-0">
      Corriente positiva: circula de n1 a n2 por dentro del componente.
    </p>`;

  if (!chartAvailable) return;
  const select = container.querySelector('#tr-series');
  const canvas = container.querySelector('#tr-chart');
  const draw = () => drawChart(canvas, time, series[Number(select.value)]);
  select.addEventListener('change', draw);
  draw();
}

/** Dibuja una curva v(t) o i(t). El eje X es el tiempo, con unidades SI (ms, µs...). */
function drawChart(canvas, time, serie) {
  currentChart?.destroy();
  currentChart = new Chart(canvas, {
    type: 'line',
    data: {
      datasets: [{
        label: serie.label,
        data: time.map((t, k) => ({ x: t, y: serie.values[k] })),
        borderColor: '#0d6efd',
        borderWidth: 2,
        pointRadius: 0, // son miles de puntos: se ve como una línea continua
      }],
    },
    options: {
      animation: false,
      responsive: true,
      maintainAspectRatio: false,
      parsing: false, // los datos ya vienen como {x, y}
      interaction: { mode: 'nearest', axis: 'x', intersect: false },
      scales: {
        x: {
          type: 'linear',
          title: { display: true, text: 'Tiempo' },
          ticks: { callback: (t) => formatValue(t, 's', 3) },
        },
        y: {
          title: { display: true, text: serie.unit === 'V' ? 'Voltaje' : 'Corriente' },
          ticks: { callback: (v) => formatValue(v, serie.unit, 3) },
        },
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            title: (items) => `t = ${formatValue(items[0].parsed.x, 's')}`,
            label: (item) => `${serie.label}: ${formatValue(item.parsed.y, serie.unit)}`,
          },
        },
      },
    },
  });
}

export function renderError(container, error) {
  container.innerHTML = `
    <div class="alert alert-danger mb-0" role="alert">
      <strong>No se pudo simular.</strong><br>${escapeHtml(error.message)}
    </div>`;
}
