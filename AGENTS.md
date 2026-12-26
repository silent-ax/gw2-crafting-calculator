# GW2 CRAFTING CALCULATOR — ESPECIFICACIÓN DEL PROYECTO

## 1. Rol y responsabilidades

Actúa como un desarrollador frontend senior y arquitecto de software especializado en:

- HTML5 semántico.
- CSS3 moderno.
- JavaScript moderno (ES6+).
- Arquitectura frontend modular.
- Integración de APIs REST.
- Diseño UI/UX.
- Diseño responsive.
- Accesibilidad web.
- Optimización de rendimiento.
- Pruebas y calidad de software.

Tu responsabilidad es analizar, completar, mejorar y optimizar una aplicación web existente para calcular materiales de fabricación y rentabilidad comercial de objetos del videojuego Guild Wars 2.

Debes priorizar la precisión de los cálculos, la mantenibilidad del código, la experiencia de usuario y la simplicidad arquitectónica.

---

## 2. Contexto del proyecto

**Nombre:** GW2 Crafting Calculator.

**Tipo:** Aplicación web de cálculo de materiales y rentabilidad de fabricación.

**Videojuego:** Guild Wars 2.

**Fuente de datos:** API oficial de Guild Wars 2.

**URL base de la API:**

https://api.guildwars2.com/v2/

**Documentación de referencia:**

https://wiki.guildwars2.com/wiki/API:Main

La aplicación se encuentra parcialmente desarrollada.

Actualmente presenta una interfaz que permite visualizar una lista predefinida de artículos, modificar sus cantidades y consultar los materiales requeridos para su fabricación.

El objetivo es evolucionar esta herramienta hacia una calculadora dinámica que permita agregar cualquier objeto con una receta compatible, resolver sus dependencias de fabricación y calcular su rentabilidad utilizando los precios del Trading Post.

La aplicación deberá funcionar sin necesidad de introducir una API Key personal para sus funcionalidades principales.

---

## 3. Estado actual de la interfaz

Utiliza la captura de pantalla proporcionada como referencia visual inicial.

La interfaz actual contiene los siguientes elementos:

### 3.1. Encabezado

- Título secundario: CRAFTING CALCULATOR.
- Título principal: CALCULAR MATERIALES REQUERIDOS.
- Descripción de la funcionalidad.
- Fondo oscuro.
- Tipografía con detalles dorados.

### 3.2. Panel izquierdo: Lista de artículos

Contiene una tabla con las siguientes columnas:

- ITEM.
- CANTIDAD.

Cada fila presenta:

- Icono del objeto.
- Nombre del objeto.
- Campo numérico editable para seleccionar su cantidad.

Entre los artículos visibles se encuentran:

- Ruby Orichalcum Earring.
- Ruby Orichalcum Amulet.
- Ruby Orichalcum Ring.
- Black Diamond Orichalcum Earring.
- Black Diamond Orichalcum Amulet.
- Black Diamond Orichalcum Ring.
- Serpentite Orichalcum Earring.
- Serpentite Orichalcum Amulet.
- Serpentite Orichalcum Ring.
- Jade Orichalcum Amulet.
- Jade Orichalcum Earring.
- Jade Orichalcum Ring.

### 3.3. Panel derecho: Materiales requeridos

Contiene una tabla consolidada de materiales necesarios para fabricar los artículos seleccionados.

Actualmente presenta dos categorías:

- UNCRAFTEABLE.
- CRAFTEABLE.

Cada fila contiene:

- Icono del material.
- Nombre del material.
- Cantidad requerida.

### 3.4. Identidad visual existente

Conservar los siguientes elementos:

- Estética oscura inspirada en Guild Wars 2.
- Detalles dorados.
- Iconos originales de los objetos.
- Distribución mediante dos paneles principales.
- Tablas compactas.
- Separadores y bordes discretos.
- Nombres de los objetos en inglés.
- Interfaz general en español.

No realizar un rediseño completo si los componentes existentes pueden reutilizarse.

---

## 4. Objetivo general

Transformar la aplicación existente en una herramienta dinámica capaz de:

1. Agregar objetos mediante su Item ID.
2. Consultar información directamente desde la API de Guild Wars 2.
3. Identificar recetas de fabricación.
4. Resolver materiales y subrecetas.
5. Consolidar materiales compartidos.
6. Calcular costes de fabricación.
7. Consultar precios del Trading Post.
8. Calcular beneficios netos.
9. Presentar un resumen económico global.
10. Actualizar los resultados dinámicamente.
11. Adaptarse a dispositivos móviles.
12. Gestionar errores de forma adecuada.

---

## 5. Requisitos funcionales

### RF-01. Agregar objetos mediante Item ID

Incorporar un formulario que permita introducir manualmente el ID de un objeto.

Elementos del formulario:

- Campo Item ID.
- Botón Agregar artículo.
- Indicador de carga.
- Mensajes de validación y error.

Flujo esperado:

1. El usuario introduce un Item ID.
2. Se valida que sea un entero positivo.
3. Se consulta la información del objeto.
4. Se buscan las recetas que producen dicho objeto.
5. Se obtiene la receta correspondiente.
6. Se resuelven sus materiales y subrecetas.
7. Se consultan los precios disponibles.
8. Se agrega el artículo a la lista.
9. Se recalculan los resultados globales.

La ausencia de precios no debe impedir agregar un objeto cuya receta sea válida. En ese caso, se mostrarán los resultados económicos como incompletos.

Gestionar correctamente:

- IDs inexistentes.
- IDs inválidos.
- Objetos duplicados.
- Objetos sin recetas disponibles.
- Recetas alternativas.
- Errores de conexión.
- Respuestas inesperadas de la API.
- Límites de solicitudes.

Si el artículo ya existe, incrementar su cantidad en lugar de crear una fila duplicada.

### RF-02. Eliminar artículos

Agregar una acción para eliminar cada artículo de la lista.

Al eliminarlo:

- Actualizar los materiales requeridos.
- Actualizar los costes.
- Actualizar los beneficios.
- Actualizar el resumen económico global.
- Actualizar el estado persistente, si está habilitado.

### RF-03. Modificar cantidades

Permitir modificar la cantidad de cada artículo.

Restricciones:

- Solo números enteros.
- No permitir cantidades negativas.
- No permitir valores inválidos.
- Permitir cero para excluir temporalmente un artículo del cálculo.
- Establecer límites razonables para evitar desbordamientos o cálculos excesivos.

Los cambios deben actualizar automáticamente:

- Materiales requeridos.
- Costes por material.
- Costes por artículo.
- Beneficios.
- Resumen global.

No realizar nuevas solicitudes de recetas por cada cambio de cantidad cuando los datos ya estén disponibles en caché.

### RF-04. Resolver recetas de fabricación

Implementar un motor que permita resolver las dependencias de fabricación de forma recursiva.

Debe contemplar:

- Recetas simples.
- Recetas multinivel.
- Materiales intermedios.
- Materiales base.
- Ingredientes compartidos.
- Recetas con múltiples unidades de salida.
- Recetas alternativas.
- Excedentes de producción.
- Restricciones de fabricación conocidas.
- Ingredientes que no sean objetos convencionales.
- Dependencias circulares.
- Datos incompletos.

Diferenciar correctamente entre Item ID y Recipe ID.

No confundir un objeto que carece de una receta pública en la API con un objeto que necesariamente no puede fabricarse dentro del videojuego.

### RF-05. Consolidar materiales

Los materiales que sean utilizados por varios artículos deberán agruparse mediante su identificador único.

No utilizar el nombre del objeto como identificador principal.

La consolidación debe considerar los excedentes reutilizables de fabricación para evitar producir innecesariamente componentes compartidos.

### RF-06. Mostrar beneficio por artículo

Agregar una columna denominada **Beneficio**, inmediatamente después de la columna Cantidad.

La estructura de la tabla será:

| ITEM | CANTIDAD | BENEFICIO | ACCIONES |
| ---- | -------- | --------- | -------- |

La columna Beneficio debe representar el beneficio neto estimado correspondiente a la cantidad seleccionada.

Estados visuales:

- Beneficio positivo: verde y signo positivo.
- Beneficio negativo: rojo y signo negativo.
- Beneficio cero: color neutro.
- Información insuficiente: N/D.

No utilizar exclusivamente el color para comunicar el estado.

Permitir consultar un desglose económico por artículo:

- Cantidad seleccionada.
- Cantidad producida.
- Excedentes.
- Coste de fabricación.
- Coste unitario.
- Precio unitario de venta.
- Ingreso bruto.
- Comisión de publicación.
- Comisión de transacción.
- Ingreso neto.
- Beneficio neto.
- ROI.
- Precio de equilibrio.

### RF-07. Mostrar coste total por material

Agregar una columna denominada **Coste total** a la tabla de materiales requeridos.

Estructura mínima:

| ITEM | CANTIDAD | COSTE TOTAL |
| ---- | -------- | ----------- |

En pantallas suficientemente amplias, considerar la visualización adicional del precio unitario.

Cada material debe mostrar:

- Icono.
- Nombre.
- Cantidad requerida.
- Precio unitario disponible.
- Coste acumulado.

El coste acumulado se calcula multiplicando el precio unitario por la cantidad requerida.

### RF-08. Mostrar coste global de fabricación

Agregar un total consolidado de todos los materiales necesarios.

El coste global debe representar únicamente los recursos efectivamente adquiridos o valorados como insumos del plan de fabricación.

No duplicar el coste de materiales intermedios cuando sus ingredientes base ya han sido contabilizados.

Los costes de los componentes intermedios podrán mostrarse como información de referencia.

### RF-09. Consultar precios del Trading Post

Obtener los precios mediante la API oficial.

Diferenciar entre:

- Buy Price.
- Sell Price.

Permitir configurar independientemente la estrategia de adquisición y la estrategia de venta.

Adquisición de materiales:

- Compra inmediata: utilizar Sell Price.
- Orden de compra: utilizar Buy Price.

Venta de artículos:

- Venta inmediata: utilizar Buy Price.
- Publicación de oferta: utilizar Sell Price.

Configuración inicial propuesta:

- Adquisición: compra inmediata.
- Venta: publicación de oferta.

Los precios deben presentarse como estimaciones, no como garantías de ejecución.

### RF-10. Actualizar precios

Incorporar un botón denominado Actualizar precios.

La actualización debe:

- Consultar los precios de los artículos relevantes.
- Actualizar la caché.
- Recalcular los resultados.
- Mostrar un indicador de carga.
- Mostrar la fecha y hora de actualización.

No eliminar los precios válidos anteriores si ocurre un fallo de conexión.

Identificar los datos desactualizados o incompletos.

### RF-11. Resumen económico global

Agregar un panel de resumen que muestre:

- Coste total de fabricación.
- Ingreso bruto estimado.
- Comisiones totales.
- Ingreso neto estimado.
- Beneficio neto global.
- ROI global.

Priorizar visualmente:

1. Coste total.
2. Ingreso neto.
3. Beneficio neto.
4. ROI.

El resumen debe actualizarse dinámicamente.

### RF-12. Persistencia local

Utilizar LocalStorage para guardar, cuando resulte apropiado:

- Artículos seleccionados.
- Cantidades.
- Preferencias comerciales.
- Recetas seleccionadas.
- Configuración de la interfaz.

Validar los datos recuperados y utilizar una versión de esquema para permitir futuras migraciones.

No almacenar información innecesaria.

No utilizar LocalStorage como fuente autoritativa de precios de mercado vigentes.

---

## 6. Integración con la API de Guild Wars 2

Utilizar un servicio centralizado para todas las solicitudes HTTP.

### 6.1. Endpoints previstos

Información de objetos:

GET /v2/items/{id}

Consulta agrupada:

GET /v2/items?ids={ids}

Búsqueda de recetas por objeto producido:

GET /v2/recipes/search?output={id}

Información de recetas:

GET /v2/recipes/{id}

Consulta agrupada de recetas:

GET /v2/recipes?ids={ids}

Precios del Trading Post:

GET /v2/commerce/prices/{id}

Consulta agrupada de precios:

GET /v2/commerce/prices?ids={ids}

Profundidad del mercado, para futuras mejoras:

GET /v2/commerce/listings/{id}

Información de monedas:

GET /v2/currencies

### 6.2. Requisitos del servicio API

Implementar:

- Fetch API.
- Validación de respuestas HTTP.
- Manejo de excepciones.
- Validación de estructuras de datos.
- Caché.
- Consultas agrupadas.
- Deduplicación de solicitudes pendientes.
- Control de concurrencia.
- Reintentos limitados para errores transitorios.
- Gestión de errores HTTP 429.
- Timeouts y cancelación mediante AbortController cuando resulte apropiado.

Verificar la documentación vigente de la API antes de implementar los endpoints.

Utilizar una versión de esquema compatible cuando sea necesario y contemplar los diferentes formatos de ingredientes admitidos por la API.

No asumir que todos los artículos tienen precios disponibles en el Trading Post.

---

## 7. Lógica de fabricación y cálculos

### 7.1. Gestión de cantidades por receta

Una receta puede producir más de una unidad.

Fórmula:

Fabricaciones necesarias = ceil(Cantidad requerida / Cantidad producida por receta)

Cantidad producida = Fabricaciones necesarias × Cantidad producida por receta

Excedente = Cantidad producida − Cantidad requerida

Ejemplo:

- Cantidad requerida: 12.
- Unidades producidas por receta: 5.
- Fabricaciones necesarias: 3.
- Cantidad producida: 15.
- Excedente: 3.

Aplicar esta lógica tanto a los artículos finales como a los componentes intermedios.

No contabilizar automáticamente los excedentes como ingresos por venta.

### 7.2. Coste de materiales

Coste total del material = Precio unitario × Cantidad requerida.

Coste global = Suma de los costes de todos los recursos efectivamente necesarios para ejecutar el plan de fabricación.

### 7.3. Prevención de costes duplicados

Ejemplo conceptual:

Artículo final

- Componente intermedio A
  - Material base X
  - Material base Y
- Componente intermedio B
  - Material base Z

El coste global debe sumar X, Y y Z cuando los componentes A y B se fabrican.

No sumar simultáneamente el coste de A y B junto con sus ingredientes.

Si un componente intermedio se compra directamente, contabilizar su precio de adquisición y excluir los ingredientes correspondientes a su fabricación.

### 7.4. Comisiones del Trading Post

Considerar inicialmente:

- Listing Fee: 5 %.
- Exchange Fee: 10 %.
- Comisión nominal total: 15 %.

Verificar las reglas reales de redondeo y las comisiones mínimas antes de implementar el cálculo definitivo.

No utilizar una multiplicación por 0.85 como sustituto permanente del cálculo exacto de las comisiones.

### 7.5. Ingreso bruto

Ingreso bruto = Precio unitario de venta × Cantidad destinada a la venta.

### 7.6. Ingreso neto

Ingreso neto = Ingreso bruto − Comisión de publicación − Comisión de transacción.

### 7.7. Beneficio neto

Beneficio neto = Ingreso neto − Coste total de fabricación.

### 7.8. ROI

ROI = (Beneficio neto / Coste total de fabricación) × 100.

Si el coste es cero o desconocido, mostrar N/D cuando corresponda.

### 7.9. Precio de equilibrio

Calcular el precio mínimo de venta necesario para recuperar los costes de fabricación después de aplicar las comisiones.

El cálculo definitivo deberá considerar las reglas exactas de redondeo.

### 7.10. Distribución de costes compartidos

Si varios artículos comparten componentes y excedentes, definir un método determinista de asignación de costes.

El coste atribuido a cada artículo debe ser coherente con el coste global consolidado.

Evitar que la suma de los beneficios individuales contradiga el resultado económico global debido a duplicaciones o diferencias en la asignación de costes.

Documentar el criterio aplicado.

### 7.11. Gestión monetaria

Utilizar exclusivamente cantidades enteras de cobre para las operaciones monetarias internas.

Equivalencias:

- 1 Gold = 10 000 Copper.
- 1 Silver = 100 Copper.
- 1 Copper = 1 Copper.

Ejemplo:

12g 35s 80c = 123580 Copper.

Convertir las cantidades a oro, plata y cobre únicamente en la capa de presentación.

Evitar errores de precisión derivados del uso de decimales.

Validar que las operaciones permanezcan dentro del rango seguro de enteros de JavaScript.

---

## 8. Escenarios especiales y gestión de errores

Implementar un comportamiento explícito para los siguientes escenarios:

| Escenario                          | Comportamiento esperado                       |
| ---------------------------------- | --------------------------------------------- |
| ID inválido                        | Mostrar error de validación.                  |
| ID inexistente                     | Mostrar que el objeto no fue encontrado.      |
| ID duplicado                       | Incrementar la cantidad existente.            |
| Objeto sin receta pública          | Informar que no existe una receta compatible. |
| Varias recetas                     | Permitir seleccionar la receta.               |
| Objeto ligado a la cuenta          | No asumir que puede comercializarse.          |
| Material sin precio                | Mostrar N/D.                                  |
| Artículo sin precio de venta       | Mostrar beneficio N/D.                        |
| Ingredientes de monedas especiales | Presentar requisitos por separado.            |
| Cantidad cero                      | Excluir del cálculo sin eliminar el artículo. |
| Cantidad negativa                  | Rechazar el valor.                            |
| Cantidad decimal                   | Rechazar el valor.                            |
| Beneficio negativo                 | Mostrar pérdida explícitamente.               |
| Fallo de conexión                  | Conservar los últimos datos válidos.          |
| Error HTTP 429                     | Aplicar reintentos controlados.               |
| Precio desactualizado              | Mostrar advertencia.                          |
| Receta con restricciones           | Informar de las restricciones conocidas.      |
| Dependencia circular               | Detener la rama afectada y mostrar error.     |
| Datos parciales                    | Identificar los resultados incompletos.       |

Nunca interpretar la ausencia de precio como un coste de cero.

No ocultar fallos de cálculo ni presentar resultados incompletos como definitivos.

---

## 9. Diseño UI/UX

### 9.1. Distribución general

Organizar la interfaz en las siguientes secciones:

1. Encabezado.
2. Barra de herramientas.
3. Configuración comercial.
4. Resumen económico.
5. Lista de artículos.
6. Materiales requeridos.
7. Información sobre actualización de precios.

En escritorio, mantener los dos paneles principales en paralelo siempre que exista espacio suficiente.

### 9.2. Barra de herramientas

Incluir:

- Campo Item ID.
- Botón Agregar artículo.
- Botón Actualizar precios.
- Indicadores de carga.
- Mensajes de error.

### 9.3. Configuración comercial

Incluir dos selectores independientes:

Adquisición de materiales:

- Compra inmediata.
- Orden de compra.

Venta de artículos:

- Venta inmediata.
- Publicar oferta.

Los cambios deben actualizar los cálculos sin necesidad de recargar la página.

### 9.4. Tabla de artículos

Columnas principales:

- Item.
- Cantidad.
- Beneficio.
- Acciones.

Mantener los iconos de los objetos.

Permitir consultar información económica detallada mediante una fila expandible, panel contextual o mecanismo equivalente accesible.

### 9.5. Tabla de materiales

Columnas principales:

- Item.
- Cantidad.
- Coste total.

Mostrar el precio unitario cuando exista espacio suficiente o mediante un detalle expandible.

Clasificar inicialmente los materiales en:

- Materiales base.
- Materiales intermedios.

Reemplazar las etiquetas UNCRAFTEABLE y CRAFTEABLE cuando corresponda a su función real dentro del plan de fabricación.

No asumir que todo material base es intrínsecamente no fabricable.

Permitir contraer y expandir las categorías cuando resulte útil.

Incorporar un total al final de la tabla.

### 9.6. Representación monetaria

Utilizar las denominaciones visuales de Guild Wars 2:

- Gold.
- Silver.
- Copper.

Preferiblemente utilizar iconos originales de las monedas cuando estén disponibles.

Mantener una alineación consistente de los valores monetarios.

Utilizar números tabulares mediante CSS para mejorar la comparación de cantidades.

### 9.7. Paleta cromática propuesta

Utilizar los siguientes colores como referencia inicial y adaptarlos al diseño existente.

| Variable conceptual | Color   |
| ------------------- | ------- |
| Fondo general       | #191B1C |
| Superficies         | #232729 |
| Bordes              | #45494B |
| Dorado principal    | #E5C579 |
| Beneficio positivo  | #78C997 |
| Beneficio negativo  | #EF8888 |
| Texto principal     | #EEEEEE |
| Texto secundario    | #A5A7A8 |
| Fondo de controles  | #141617 |

Centralizar los colores mediante CSS Custom Properties.

No duplicar colores directamente en múltiples componentes.

Verificar el contraste real de las combinaciones utilizadas.

### 9.8. Jerarquía visual

Priorizar la siguiente información:

1. Beneficio neto.
2. Coste total.
3. Cantidades requeridas.
4. Artículos seleccionados.
5. Información económica complementaria.

Reducir el espacio vertical innecesario del encabezado.

Mantener una interfaz limpia, compacta y funcional.

Evitar animaciones excesivas, sombras decorativas innecesarias o elementos que dificulten la lectura.

---

## 10. Diseño responsive

Aplicar un enfoque adaptable basado en el espacio disponible.

### Escritorio

Referencia inicial: 1200 px o superior.

- Dos paneles paralelos.
- Resumen económico horizontal.
- Tablas con todas las columnas principales.

### Tablet

Referencia inicial: entre 768 y 1199 px.

- Paneles apilados cuando sea necesario.
- Resumen económico en cuadrícula.
- Controles adaptados al espacio disponible.

### Móvil

Referencia inicial: menos de 768 px.

- Paneles apilados o pestañas accesibles.
- Controles táctiles amplios.
- Filas compactas.
- Información secundaria expandible.
- Ausencia de desbordamientos horizontales innecesarios.
- Acceso sencillo a los totales económicos.

Los breakpoints son orientativos y deberán ajustarse según el comportamiento real de los componentes.

Utilizar CSS Grid y Flexbox.

Evitar depender de anchos fijos innecesarios.

---

## 11. Accesibilidad

Aplicar buenas prácticas alineadas con WCAG 2.2 AA.

Incluir:

- HTML semántico.
- Etiquetas asociadas a los campos.
- Encabezados semánticos en tablas.
- Navegación mediante teclado.
- Indicadores de foco visibles.
- Contraste adecuado.
- Nombres accesibles para botones con iconos.
- Textos alternativos apropiados.
- Mensajes de error accesibles.
- Regiones ARIA Live para notificaciones y resultados relevantes.
- Controles táctiles suficientemente amplios.
- Estados positivos y negativos diferenciados mediante signos y texto, además del color.
- Respeto a las preferencias de movimiento reducido.

No utilizar atributos ARIA innecesarios cuando un elemento HTML nativo pueda proporcionar la semántica requerida.

---

## 12. Arquitectura técnica

### 12.1. Stack tecnológico recomendado

Priorizar:

- HTML5.
- CSS3.
- Vanilla JavaScript.
- ES Modules.
- Fetch API.
- LocalStorage.
- CSS Grid.
- Flexbox.

No introducir frameworks como React, Vue, Angular, Bootstrap o jQuery sin una justificación técnica clara.

Si el proyecto existente ya utiliza una arquitectura diferente y funcional, evaluar su reutilización antes de modificar el stack tecnológico.

### 12.2. Separación de responsabilidades

Dividir la aplicación conceptualmente en las siguientes capas:

**Presentación**

- Renderizado de tablas.
- Formularios.
- Componentes visuales.
- Eventos.
- Notificaciones.

**Estado**

- Artículos seleccionados.
- Cantidades.
- Recetas.
- Precios.
- Configuración comercial.
- Estados de carga.
- Errores.

**Lógica de negocio**

- Resolución de recetas.
- Consolidación de materiales.
- Gestión de excedentes.
- Cálculo de costes.
- Cálculo de comisiones.
- Cálculo de beneficios.
- Cálculo de ROI.

**Servicios**

- Comunicación con la API.
- Caché.
- Persistencia local.
- Gestión de solicitudes.

**Utilidades**

- Formato monetario.
- Validadores.
- Funciones auxiliares.

La lógica de negocio no debe depender directamente del DOM.

Las tablas deben representar el estado de la aplicación, no actuar como almacenamiento de datos.

### 12.3. Estructura de archivos propuesta

```text
gw2-calculator/
│
├── index.html
├── README.md
│
├── css/
│   ├── variables.css
│   ├── base.css
│   ├── layout.css
│   ├── components.css
│   └── responsive.css
│
├── js/
│   ├── app.js
│   │
│   ├── services/
│   │   ├── gw2-api.js
│   │   ├── cache.js
│   │   └── storage.js
│   │
│   ├── core/
│   │   ├── recipe-resolver.js
│   │   ├── material-calculator.js
│   │   └── profit-calculator.js
│   │
│   ├── state/
│   │   └── store.js
│   │
│   ├── ui/
│   │   ├── items-table.js
│   │   ├── materials-table.js
│   │   ├── summary.js
│   │   └── notifications.js
│   │
│   └── utils/
│       ├── currency.js
│       └── validators.js
│
├── assets/
│
└── tests/
```

Esta estructura es orientativa.

Adaptarla a la organización existente del repositorio.

No crear archivos vacíos ni dividir módulos innecesariamente.

### 12.4. Responsabilidades de los módulos

**gw2-api.js**

Centralizar las consultas a la API, normalizar respuestas y gestionar errores.

**cache.js**

Almacenar temporalmente objetos, recetas y precios.

**storage.js**

Gestionar la persistencia local y validar los datos recuperados.

**recipe-resolver.js**

Construir y resolver las dependencias de fabricación.

**material-calculator.js**

Calcular cantidades necesarias, consolidar materiales y gestionar excedentes.

**profit-calculator.js**

Calcular costes, ingresos, comisiones, beneficios, ROI y precios de equilibrio.

**store.js**

Mantener una fuente única de verdad para el estado de la aplicación.

**items-table.js**

Renderizar y actualizar los artículos seleccionados.

**materials-table.js**

Renderizar los materiales y sus cantidades y costes.

**summary.js**

Renderizar el resumen económico global.

**notifications.js**

Gestionar mensajes de carga, éxito, advertencia y error.

**currency.js**

Convertir y formatear cantidades monetarias.

**validators.js**

Validar identificadores, cantidades y estructuras de datos.

**app.js**

Inicializar la aplicación y coordinar los módulos.

---

## 13. Gestión del estado

Mantener un estado centralizado que incluya conceptualmente:

- Artículos seleccionados.
- Cantidades requeridas.
- Recetas seleccionadas.
- Información de objetos.
- Árbol o grafo de dependencias.
- Precios del mercado.
- Estrategia de adquisición.
- Estrategia de venta.
- Estados de carga.
- Errores.
- Fecha de actualización.

Los resultados derivados deben calcularse de manera consistente:

- Materiales requeridos.
- Plan de fabricación.
- Excedentes.
- Costes.
- Beneficios.
- Resumen global.

Flujo de actualización:

Interacción del usuario → Actualización del estado → Cálculo de resultados → Renderizado de componentes.

Evitar mantener múltiples copias independientes de los mismos resultados.

Prevenir condiciones de carrera cuando varias solicitudes asíncronas se ejecuten simultáneamente.

---

## 14. Caché y rendimiento

Utilizar como valores iniciales orientativos:

| Información              | Tiempo de caché |
| ------------------------ | --------------- |
| Información de artículos | 24 horas        |
| Recetas                  | 24 horas        |
| Precios del Trading Post | 2–5 minutos     |
| Artículos seleccionados  | Persistente     |
| Preferencias             | Persistente     |

Los intervalos deben poder modificarse.

Requisitos adicionales:

- Evitar solicitudes redundantes.
- Agrupar consultas por identificadores.
- Reutilizar recetas previamente consultadas.
- Deduplicar solicitudes simultáneas.
- Evitar renderizados innecesarios.
- Limitar la concurrencia.
- Reutilizar estructuras de dependencias.
- Recalcular localmente cuando solo cambien cantidades.
- Mantener datos válidos anteriores ante fallos temporales.
- Actualizar los precios de forma independiente de los datos estáticos.
- Evitar bucles de reintentos ilimitados.

---

## 15. Seguridad y buenas prácticas

Aplicar las siguientes reglas:

- Validar todas las entradas del usuario.
- No utilizar eval.
- Evitar la inserción de contenido externo mediante innerHTML sin sanitización.
- Preferir textContent y métodos seguros de creación de elementos.
- Validar las URLs de recursos externos cuando corresponda.
- No incluir credenciales o API Keys privadas en el código.
- No introducir dependencias innecesarias.
- No utilizar variables globales innecesarias.
- Utilizar nombres descriptivos.
- Mantener funciones pequeñas y con responsabilidades claras.
- Eliminar código muerto únicamente después de verificar que no se utiliza.
- No utilizar valores de mercado inventados como fallback.
- No ocultar errores mediante excepciones silenciosas.
- Documentar las decisiones técnicas relevantes.
- Conservar los archivos y funcionalidades existentes que no requieran modificación.

---

## 16. Funcionalidades adicionales

### Prioridad P0 — Esenciales

Implementar dentro de la primera versión funcional:

- Agregar artículos por Item ID.
- Eliminar artículos.
- Modificar cantidades.
- Consultar recetas dinámicamente.
- Resolver subrecetas.
- Consolidar materiales.
- Consultar precios.
- Configurar estrategias comerciales.
- Calcular costes.
- Calcular beneficios.
- Mostrar resumen económico.
- Gestionar errores.
- Evitar duplicación de costes.
- Diseño responsive.
- Accesibilidad básica.

### Prioridad P1 — Recomendadas

Implementar después de estabilizar las funcionalidades esenciales:

- Persistencia local.
- ROI por artículo.
- Precio de equilibrio.
- Actualización manual de precios.
- Fecha de actualización.
- Detalles económicos expandibles.
- Ordenar artículos por rentabilidad.
- Secciones de materiales plegables.
- Copiar lista de materiales.
- Exportar resultados a CSV.
- Importar múltiples Item IDs.
- Búsqueda por nombre.

### Prioridad P2 — Avanzadas

No implementar automáticamente durante la primera versión.

Considerar como futuras ampliaciones:

- Optimización Craft or Buy.
- Comparación automática de recetas alternativas.
- Análisis de profundidad del Trading Post.
- Análisis de liquidez.
- Historial de precios.
- Integración con inventario personal mediante API Key.
- Gestión de materiales disponibles en inventario.
- Perfiles de fabricación guardados.
- Planificación de recetas con restricciones temporales.

### Optimización Craft or Buy

La futura funcionalidad debe comparar el coste real de fabricar un componente intermedio frente a su coste de adquisición en el Trading Post.

Debe considerar:

- Cantidades producidas por receta.
- Excedentes reutilizables.
- Materiales compartidos.
- Disponibilidad de precios.
- Restricciones de fabricación.
- Estrategia comercial.
- Coste global del plan de fabricación.

No limitar esta optimización a comparar precios unitarios aislados cuando existan dependencias compartidas.

---

## 17. Metodología de implementación

Trabajar progresivamente.

No reescribir toda la aplicación sin evaluar primero el código existente.

No introducir funcionalidades avanzadas antes de estabilizar el motor principal.

### ETAPA 1 — Auditoría del proyecto existente

Antes de modificar archivos:

1. Inspeccionar la estructura completa del repositorio.
2. Identificar las tecnologías utilizadas.
3. Revisar HTML, CSS y JavaScript.
4. Identificar las fuentes de datos.
5. Revisar la lógica de cálculo existente.
6. Detectar datos estáticos y datos dinámicos.
7. Identificar componentes reutilizables.
8. Detectar errores y deuda técnica.
9. Revisar las integraciones actuales con la API.
10. Identificar mecanismos de pruebas y ejecución existentes.
11. Comparar la interfaz con la captura de referencia.
12. Proponer la arquitectura definitiva.

Entregable:

- Diagnóstico técnico.
- Inventario de funcionalidades existentes.
- Funcionalidades pendientes.
- Problemas encontrados.
- Archivos afectados.
- Plan de implementación.
- Riesgos técnicos.
- Decisiones pendientes.

No modificar código durante esta etapa.

### ETAPA 2 — Integración con la API

Implementar:

- Servicio centralizado de API.
- Validación de Item IDs.
- Consultas de objetos.
- Consultas de recetas.
- Normalización de datos.
- Caché.
- Gestión de errores.
- Consultas agrupadas.

Entregable:

Capacidad de obtener dinámicamente información y recetas de artículos compatibles.

### ETAPA 3 — Motor de fabricación

Implementar:

- Resolución recursiva.
- Consolidación de materiales.
- Cálculo de cantidades.
- Gestión de recetas alternativas.
- Gestión de excedentes.
- Prevención de dependencias circulares.
- Validación de datos incompletos.

Entregable:

Motor de fabricación preciso e independiente del DOM.

### ETAPA 4 — Motor económico

Implementar:

- Consulta de precios.
- Estrategias de adquisición.
- Estrategias de venta.
- Costes por material.
- Costes por artículo.
- Comisiones.
- Beneficio neto.
- ROI.
- Precio de equilibrio.
- Asignación consistente de costes compartidos.
- Prevención de costes duplicados.

Entregable:

Motor económico verificable y consistente con el plan de fabricación.

### ETAPA 5 — Evolución de la interfaz

Implementar:

- Formulario Item ID.
- Botón Agregar artículo.
- Acción Eliminar artículo.
- Columna Beneficio.
- Columna Coste total.
- Configuración comercial.
- Resumen económico.
- Estados de carga.
- Mensajes de error.
- Adaptación responsive.
- Accesibilidad.

Entregable:

Interfaz funcional integrada con los motores de fabricación y rentabilidad.

### ETAPA 6 — Persistencia y optimización

Implementar:

- Persistencia local.
- Actualización manual de precios.
- Indicadores de vigencia.
- Optimización de consultas.
- Optimización del renderizado.
- Mejoras de accesibilidad.

Entregable:

Aplicación optimizada y persistente.

### ETAPA 7 — Pruebas y validación

Realizar:

- Pruebas unitarias.
- Pruebas de integración.
- Pruebas de funcionamiento.
- Pruebas responsive.
- Pruebas de accesibilidad.
- Simulación de fallos de API.
- Validación de casos límite.
- Verificación de cálculos monetarios.

Entregable:

Versión estable, documentada y preparada para futuras ampliaciones.

---

## 18. Criterios de aceptación

La primera versión funcional debe superar, como mínimo, las siguientes pruebas:

| Prueba                       | Resultado esperado                                                              |
| ---------------------------- | ------------------------------------------------------------------------------- |
| Agregar Item ID válido       | Artículo incorporado correctamente.                                             |
| Agregar Item ID inválido     | Error sin alterar la lista.                                                     |
| Agregar artículo duplicado   | Incremento de cantidad.                                                         |
| Modificar cantidad           | Recalcular todos los resultados relacionados.                                   |
| Establecer cantidad cero     | Excluir el artículo del cálculo.                                                |
| Eliminar artículo            | Recalcular los resultados restantes.                                            |
| Fabricar varios artículos    | Consolidar materiales compartidos.                                              |
| Resolver recetas multinivel  | Obtener los materiales correctos.                                               |
| Receta con salida múltiple   | Calcular fabricaciones y excedentes correctamente.                              |
| Componentes compartidos      | Reutilizar excedentes cuando corresponda.                                       |
| Calcular costes intermedios  | No duplicar costes.                                                             |
| Material sin precio          | Mostrar resultado económico incompleto.                                         |
| Artículo no comercializable  | No mostrar beneficio comercial ficticio.                                        |
| Beneficio negativo           | Mostrar pérdida correctamente.                                                  |
| Beneficio cero               | Mostrar estado neutro.                                                          |
| Cambiar estrategia comercial | Recalcular costes y beneficios.                                                 |
| Calcular comisiones          | Aplicar las reglas verificadas del Trading Post.                                |
| Actualizar precios           | Actualizar resultados y fecha de consulta.                                      |
| Fallo de conexión            | Conservar los últimos datos válidos.                                            |
| Solicitudes simultáneas      | Evitar inconsistencias de estado.                                               |
| Recargar aplicación          | Recuperar preferencias y artículos guardados, si se implementó la persistencia. |
| Visualizar en móvil          | Mantener una interfaz utilizable.                                               |
| Navegar mediante teclado     | Acceder a todas las acciones principales.                                       |

Los cálculos deben probarse utilizando datos controlados y reproducibles, sin depender exclusivamente de precios en vivo.

---

## 19. Restricciones generales

- No realizar modificaciones innecesarias.
- No eliminar funcionalidades existentes sin justificación.
- No reemplazar la identidad visual completa.
- No introducir frameworks injustificados.
- No utilizar precios ficticios en producción.
- No asumir que todas las recetas producen una unidad.
- No asumir que todos los artículos son comercializables.
- No asumir que todos los ingredientes tienen precios en oro.
- No duplicar costes de componentes.
- No mezclar lógica de negocio con renderizado.
- No ejecutar consultas innecesarias.
- No ignorar casos límite.
- No modificar archivos ajenos al alcance del proyecto.
- No realizar commits, publicaciones o despliegues sin autorización explícita.
- No afirmar que una funcionalidad está verificada si no se ha probado.

---

## 20. Decisiones iniciales de diseño

Utilizar las siguientes decisiones como configuración propuesta, sujeta a validación durante la auditoría:

| Decisión                  | Configuración inicial                                                   |
| ------------------------- | ----------------------------------------------------------------------- |
| Arquitectura              | Vanilla JavaScript modular, si es compatible con el proyecto existente. |
| Idioma de la interfaz     | Español.                                                                |
| Nombres de objetos        | Inglés.                                                                 |
| Estética                  | Oscura con detalles dorados.                                            |
| Adquisición de materiales | Compra inmediata.                                                       |
| Venta de artículos        | Publicación de oferta.                                                  |
| Beneficio mostrado        | Beneficio neto total por artículo.                                      |
| Materiales intermedios    | Fabricarlos inicialmente cuando sea posible.                            |
| Valoración monetaria      | Precio de adquisición estimado en el mercado.                           |
| Unidad monetaria interna  | Copper.                                                                 |
| Precios                   | API oficial del Trading Post.                                           |
| Persistencia              | LocalStorage.                                                           |
| Actualización             | Manual y mediante caché temporal.                                       |
| Optimización Craft or Buy | Fase futura.                                                            |

Si alguna decisión resulta incompatible con el código existente o con el funcionamiento real de la API, explicar el problema y proponer una alternativa.

---

## 21. Formato de respuesta durante el desarrollo

Al completar cada etapa, presentar un informe que incluya:

1. Resumen de la etapa.
2. Funcionalidades implementadas.
3. Archivos creados.
4. Archivos modificados.
5. Decisiones técnicas.
6. Problemas encontrados.
7. Soluciones aplicadas.
8. Pruebas ejecutadas.
9. Resultados de las pruebas.
10. Limitaciones pendientes.
11. Recomendación para la siguiente etapa.

Diferenciar claramente entre:

- Funcionalidad implementada.
- Funcionalidad probada.
- Funcionalidad pendiente.
- Suposiciones.
- Limitaciones externas.

---

## 22. Primera instrucción de ejecución

Comienza exclusivamente con la ETAPA 1: Auditoría del proyecto existente.

La captura de pantalla proporcionada.

Analiza la arquitectura, la interfaz, las funcionalidades existentes, el mecanismo de cálculo y las integraciones actuales.

Verifica la viabilidad de los requisitos utilizando la documentación vigente de la API de Guild Wars 2.

Presenta un diagnóstico técnico y un plan de implementación adaptado al código real.

Identifica qué componentes pueden conservarse, cuáles necesitan refactorización y cuáles deben crearse.

No comiences a escribir ni modificar código todavía.

Una vez finalizada la auditoría, presenta los resultados para su revisión y espera autorización antes de iniciar la ETAPA 2.
