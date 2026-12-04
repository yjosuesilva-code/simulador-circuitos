
# P2 - Modelo, propiedades y archivos

## 1. Introducción

El módulo P2 del proyecto simulador de circuitos eléctricos
se encarga de la administración del modelo de datos, la
edición de propiedades de los componentes, la validación
de circuitos y la gestión de archivos JSON.

Su implementación permite integrar el editor gráfico con
los algoritmos de simulación DC y AC, garantizando que los
datos cumplan las validaciones establecidas antes de ser
procesados.

## 2. Objetivo general

Implementar las funcionalidades de administración,
validación, edición y almacenamiento de circuitos
eléctricos dentro del simulador.

## 3. Objetivos específicos

- Extender el modelo de datos Circuit.
- Implementar un panel de propiedades de componentes.
- Interpretar valores con prefijos del Sistema Internacional.
- Validar los circuitos antes de realizar simulaciones.
- Implementar el almacenamiento y recuperación mediante JSON.
- Validar la estructura de archivos externos.
- Incorporar una biblioteca de circuitos eléctricos.
- Configurar automáticamente el análisis DC o AC.
- Implementar pruebas automatizadas de regresión.

## 4. Tecnologías utilizadas

| Tecnología | Aplicación |
|---|---|
| JavaScript ES Modules | Lógica y organización modular |
| HTML5 | Interfaz de usuario |
| Bootstrap | Elementos visuales |
| JSON | Almacenamiento de circuitos |
| Node.js | Ejecución de pruebas automatizadas |
| Git | Control de versiones |
| GitHub | Colaboración y almacenamiento remoto |

## 5. Estructura de archivos

```text
simulador-circuitos/
├── docs/
│   └── P2-MODELO-PROPIEDADES.md
├── examples/
│   ├── divisor-voltaje.json
│   ├── resistencias-serie.json
│   ├── resistencias-paralelo.json
│   ├── circuito-mixto.json
│   ├── puente-wheatstone.json
│   ├── filtro-rc-ac.json
│   ├── filtro-rc-pasa-altos.json
│   ├── circuito-rl.json
│   └── circuito-rlc.json
├── js/
│   ├── model/
│   │   ├── circuit.js
│   │   ├── netlist.js
│   │   ├── units.js
│   │   ├── validation.js
│   │   └── storage.js
│   ├── ui/
│   │   └── properties.js
│   └── main.js
├── tests/
│   └── model-tests.js
├── generar-ejemplos.mjs
└── index.html
```

## 6. Arquitectura del módulo

```mermaid
flowchart TD
    A[Usuario] --> B[Editor gráfico]
    B --> C[Panel de propiedades]
    C --> D[Modelo Circuit]
    B --> D
    D --> E[Validación eléctrica]
    E --> F[Netlist]
    F --> G[Simulador DC]
    F --> H[Simulador AC]
    G --> I[Resultados]
    H --> I
    D --> J[Almacenamiento JSON]
    J --> K[Archivo externo]
    K --> L[Validación de estructura]
    L --> D
    M[Biblioteca de ejemplos] --> L
```

## 7. Extensión del modelo Circuit

Archivo: `js/model/circuit.js`.

El modelo Circuit administra los componentes, cables,
eventos de actualización y el historial de modificaciones.

### 7.1. Método updateValue()

Permite actualizar el valor de un componente eléctrico.

```javascript
circuit.updateValue('R2', 4000);
```

Características:

- Comprueba que el componente exista.
- Impide modificar el valor de GND.
- Rechaza valores no finitos.
- Rechaza valores menores o iguales a cero.
- Registra el estado anterior cuando existe un cambio.
- Notifica la modificación a los elementos de la interfaz.

### 7.2. Método replaceCircuit()

Permite reemplazar los componentes y cables del circuito
actual por una nueva estructura.

```javascript
circuit.replaceCircuit({
  components: [],
  wires: []
});
```

Se utiliza al crear un circuito nuevo, cargar un archivo
JSON o seleccionar un ejemplo de la biblioteca.

### 7.3. Historial de modificaciones

Las modificaciones del modelo pueden recuperarse mediante:

- `undo()`: deshacer una modificación.
- `redo()`: rehacer una modificación.
- `snapshot()`: obtener una copia del estado.
- `restore()`: restaurar un estado anterior.
- `record()`: registrar el estado en el historial.
- `notify()`: informar los cambios a los observadores.

## 8. Panel de propiedades

Archivo: `js/ui/properties.js`.

La clase PropertiesPanel administra la visualización y
edición de los valores de los componentes seleccionados.

| Método | Responsabilidad |
|---|---|
| constructor() | Inicializar los elementos del panel |
| setSelection() | Mostrar el componente seleccionado |
| applyValue() | Interpretar y aplicar el nuevo valor |
| showMessage() | Mostrar mensajes de éxito o error |

El panel se integra con el editor mediante el evento
`onSelectionChange`.

Cuando se modifica un valor correctamente, el modelo
notifica el cambio y la interfaz actualiza su estado.

### 8.1. Prefijos del Sistema Internacional

El módulo `js/model/units.js` permite interpretar valores
escritos mediante prefijos.

| Entrada | Valor numérico |
|---|---:|
| 4.7k | 4700 |
| 10u | 0.00001 |
| 100m | 0.1 |
| 2M | 2000000 |
| 1e3 | 1000 |

Los valores se almacenan utilizando las unidades base
correspondientes a cada componente.

## 9. Validaciones eléctricas

Archivo: `js/model/validation.js`.

La función `validateCircuit()` comprueba las condiciones
del circuito antes de ejecutar los algoritmos de simulación.

| Validación | Finalidad |
|---|---|
| Circuito vacío | Detectar ausencia de componentes eléctricos |
| Tierra GND | Comprobar la referencia eléctrica |
| Tipo de componente | Rechazar tipos desconocidos |
| Valor numérico | Detectar valores inválidos |
| Valor positivo | Rechazar valores menores o iguales a cero |
| Terminal desconectado | Detectar conexiones incompletas |
| Componente aislado | Detectar elementos sin conexión |
| Red desconectada | Detectar partes sin conexión a tierra |

Cuando una validación falla, se genera un objeto
ValidationError con un mensaje descriptivo.

Si las validaciones son satisfactorias, se devuelve
la netlist que será utilizada por el simulador.

Estas comprobaciones no garantizan por sí solas que
todos los circuitos sean matemáticamente resolubles.

## 10. Almacenamiento de circuitos

Archivo: `js/model/storage.js`.

Este módulo permite guardar, recuperar y validar
circuitos mediante archivos JSON.

| Función | Responsabilidad |
|---|---|
| validateFile() | Validar y reconstruir la estructura |
| serializeCircuit() | Convertir el circuito en texto JSON |
| parseCircuit() | Interpretar y validar texto JSON |
| saveCircuit() | Descargar el archivo JSON |
| loadCircuit() | Leer y validar un archivo seleccionado |

### 10.1. Estructura JSON

```json
{
  "name": "Mi circuito",
  "description": "",
  "components": [
    {
      "id": "R1",
      "type": "R",
      "x": 200,
      "y": 120,
      "rotation": 0,
      "value": 1000
    }
  ],
  "wires": []
}
```

El ejemplo anterior representa una estructura de archivo
válida, aunque no constituye un circuito completo para
realizar una simulación.

### 10.2. Seguridad de archivos externos

Los archivos externos se consideran datos no confiables.

Antes de utilizarlos, el sistema comprueba:

- Sintaxis JSON válida.
- Existencia de los arreglos components y wires.
- Tipos de componentes reconocidos.
- Identificadores válidos y no repetidos.
- Coordenadas numéricas finitas.
- Rotaciones de 0, 90, 180 o 270 grados.
- Valores eléctricos finitos y positivos.
- Fases numéricas válidas en fuentes VAC.
- Cables horizontales o verticales.
- Cables con longitud diferente de cero.
- Tamaño máximo de archivo de 2 MiB.

Las propiedades adicionales no reconocidas se descartan
al reconstruir los componentes y cables.

Estas medidas reducen los riesgos asociados con archivos
incorrectos, pero no constituyen una auditoría integral
de seguridad.

## 11. Biblioteca de circuitos

El simulador dispone de nueve ejemplos preconfigurados.

### 11.1. Corriente continua

| Circuito | Resultado esperado |
|---|---|
| Divisor de voltaje | Corriente total de 4 mA |
| Resistencias en serie | Corriente total de 2 mA |
| Resistencias en paralelo | Corriente total de 18 mA |
| Circuito mixto | Corriente total de 6 mA |
| Puente de Wheatstone | Puntos medios de 5 V en magnitud |

### 11.2. Corriente alterna

Resultados aproximados a una frecuencia de 159.15 Hz.

| Circuito | Magnitud de corriente |
|---|---:|
| Filtro RC pasa bajos | 7.071 mA |
| Filtro RC pasa altos | 7.071 mA |
| Circuito RL | 70.71 mA |
| Circuito RLC | 100 mA |

### 11.3. Generador de ejemplos

El archivo `generar-ejemplos.mjs` contiene la lógica
utilizada para generar los siete ejemplos adicionales.

```bash
node generar-ejemplos.mjs
```

El generador evita sobrescribir archivos existentes.
Por esta razón, debe ejecutarse únicamente cuando los
archivos que pretende generar no existan.

## 12. Selección automática del análisis

Archivo: `js/main.js`.

La función configureAnalysis() determina el modo de
análisis cuando se carga o reemplaza un circuito.

```mermaid
flowchart TD
    A[Cargar circuito] --> B{Contiene fuente VAC}
    B -->|Sí| C[Activar AC]
    B -->|No| D[Activar DC]
    C --> E[Configurar 159.15 Hz]
    E --> F[Listo para simular]
    D --> F
```

La frecuencia predeterminada puede modificarse
manualmente desde el panel de análisis.

## 13. Pruebas automatizadas

Archivo: `tests/model-tests.js`.

Las pruebas utilizan el módulo nativo de Node.js:

```javascript
import assert from 'node:assert/strict';
```

### 13.1. Ejecución

Desde la raíz del proyecto:

```bash
node tests/model-tests.js
```

No se requieren dependencias externas.

### 13.2. Resultados

| Categoría | Pruebas | Correctas |
|---|---:|---:|
| Unidades y prefijos | 7 | 7 |
| Modelo e historial | 11 | 11 |
| Validaciones eléctricas | 6 | 6 |
| Almacenamiento y seguridad | 13 | 13 |
| Simulaciones DC | 5 | 5 |
| Simulaciones AC | 4 | 4 |
| Total | 46 | 46 |

Resultado reportado durante las pruebas locales:

```text
Correctas: 46
Fallidas: 0
Total: 46
TODAS LAS PRUEBAS SUPERADAS
```

### 13.3. Pruebas manuales

También se realizaron pruebas de integración en el
navegador.

| Categoría | Correctas | Total |
|---|---:|---:|
| Biblioteca de circuitos | 12 | 12 |
| Selección automática DC/AC | 15 | 15 |
| Total | 27 | 27 |

## 14. Instrucciones de uso

### Editar componentes

1. Seleccionar un componente eléctrico.
2. Escribir el nuevo valor en el panel de propiedades.
3. Aplicar el cambio.
4. Ejecutar la simulación.

### Guardar un circuito

1. Construir o modificar un circuito.
2. Pulsar el botón Guardar.
3. Conservar el archivo JSON descargado.

### Cargar un circuito

1. Pulsar el botón Cargar.
2. Seleccionar un archivo JSON.
3. Esperar la validación y recuperación del circuito.
4. Ejecutar la simulación.

### Crear un circuito nuevo

1. Pulsar el botón Nuevo.
2. Confirmar la operación.
3. Agregar los componentes necesarios.

### Seleccionar un ejemplo

1. Abrir el selector de ejemplos.
2. Elegir el circuito deseado.
3. Verificar el modo de análisis.
4. Pulsar Simular.

## 15. Control de versiones

Rama de desarrollo: `juan`.

| Commit | Descripción |
|---|---|
| 22d251e | Actualización de valores |
| b1a2117 | Panel de propiedades |
| 4dbc571 | Validaciones antes de simular |
| 29355ab | Almacenamiento JSON |
| f62d28b | Biblioteca y análisis automático |
| e95adc2 | Pruebas automatizadas |

## 16. Limitaciones y mejoras futuras

- Guardar la frecuencia personalizada dentro del JSON.
- Conservar el nombre y la descripción al volver a guardar.
- Incorporar los metadatos al historial de modificaciones.
- Permitir editar la fase de las fuentes VAC.
- Mejorar las validaciones geométricas de archivos externos.
- Evaluar la detección automática del modo en circuitos mixtos.
- Ampliar la biblioteca de ejemplos.
- Incorporar pruebas automatizadas de interfaz.
- Integrar las funcionalidades de análisis transitorio
  cuando el módulo correspondiente esté disponible.

## 17. Conclusión

La implementación del módulo P2 proporciona al simulador
las herramientas necesarias para administrar, modificar,
validar, guardar y recuperar circuitos eléctricos.

La incorporación de una biblioteca de nueve ejemplos
facilita el aprendizaje y la comprobación de los
algoritmos de simulación.

Las 46 pruebas automatizadas y las pruebas manuales
reportadas permiten verificar las funcionalidades
desarrolladas y proporcionan una base para detectar
regresiones durante futuras modificaciones.

La organización modular facilita la integración con
los demás componentes del proyecto y su mantenimiento.
