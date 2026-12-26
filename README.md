# GW2 Crafting Calculator

Aplicación web para planificar la fabricación en Guild Wars 2 a partir de artículos seleccionados por Item ID. Los nombres de los objetos se consultan en español y los importes se presentan con iconos de oro, plata y cobre.

## Ejecución local

Con Node.js 20 o posterior, ejecuta `npm start` y abre [http://127.0.0.1:8000](http://127.0.0.1:8000/). Puedes probar con el Item ID `50065` (Gift of Blades). La consulta requiere acceso a `api.guildwars2.com`.

Ejecuta `npm test` para verificar el servicio con respuestas simuladas y el motor de fabricación con datos controlados. El proyecto no requiere instalar dependencias ni compilar archivos.

## Alcance actual

Cada artículo admite cantidades enteras de 0 a 10 000. Agregar el mismo Item ID incrementa su cantidad. El plan agrupa la demanda por objeto antes de calcular los lotes. Esto permite compartir la producción de los componentes y deja como excedente únicamente la cantidad que sobra después de cubrir el pedido global.

En **Lista de artículos**, abre **Árbol de fabricación** para decidir cómo obtener cada ingrediente. **Comprar** usa el menor precio de venta y **Pedir** usa la mayor orden de compra. **Craftear** permite desplegar la subreceta y elegir cómo obtener sus ingredientes. El plan consolida las cantidades por objeto y método. Selecciona el nombre del artículo para consultar el desglose económico y la receta.

Cada rama guarda sus propias elecciones. Las ramas sin configurar reciben una sugerencia automática. Las ramas con la misma receta y las mismas decisiones de adquisición pueden compartir un lote. En ese caso, el árbol indica cuándo una cantidad queda cubierta por un lote compartido. El árbol y el plan muestran los iconos de los objetos cuando la API los proporciona.

La receta predeterminada es la de menor ID para cada objeto. Puedes cambiar la receta en el detalle del artículo o en **Recetas de componentes**. Las monedas y las mejoras de clan se muestran como requisitos especiales. Una búsqueda de recetas sin resultados identifica un material base para este plan. Los ciclos, errores de consulta y datos incompletos se muestran como requisitos pendientes. La resolución consulta como máximo 500 IDs de componentes por actualización.

### Selección guardada y actualización de precios

El navegador guarda en LocalStorage los artículos, sus cantidades, las decisiones de cada rama, las recetas elegidas, la estrategia de venta y el filtro del plan. Al recargar, la aplicación vuelve a consultar los datos de los artículos. Si esa consulta falla, la lista guardada sigue disponible para editar o eliminar y se puede reintentar la recuperación.

**Actualizar precios** vuelve a consultar el Trading Post para los artículos y materiales del plan. La fecha se muestra en la hora local del navegador y no cambia cuando se reutiliza la caché. Los precios caducan a los tres minutos y solo se guardan en memoria durante la sesión. Si una consulta falla, la app conserva los últimos precios válidos y avisa de que son anteriores.

### Estimación económica

La sugerencia automática compara la fabricación, la compra inmediata al menor precio de venta y la orden de compra al mayor precio de compra. Las decisiones explícitas de cada rama tienen prioridad al calcular el plan.

Cada combinación se valora con el coste del plan global, incluidos los lotes completos y los materiales que comparten varios componentes. La búsqueda es exhaustiva hasta diez componentes con precio y opción de fabricar o sustituir una subreceta sin resolver. Para planes mayores se comparan fabricar todo y comprar todo lo posible, y se intentan mejoras locales en dos pasadas. Se prefieren planes completos. Si solo hay planes parciales, se escoge el que tenga menos requisitos sin valorar y se conserva el estado N/D para el beneficio afectado.

Para los productos, la venta inmediata usa la mayor orden de compra y la publicación usa el menor precio de venta. Se estima el total al precio unitario de referencia y se supone que se vende la cantidad solicitada. El modelo no simula profundidad, plazos de las órdenes, ventas parciales ni el precio mínimo exigido por el juego para cada objeto.

El cálculo usa cobre entero con `BigInt`. El coste de cada recurso se reparte entre sus consumidores directos según la cantidad utilizada, incluidos los artículos solicitados. Cada reparto entrega los cobres restantes a las mayores fracciones y desempata por ID ascendente. Los consumidores cubren también el coste de sus excedentes, que no generan ingresos. Los materiales sin cotización y los requisitos especiales dejan el coste completo como N/D únicamente para los artículos afectados y para el total global.

La estimación aplica por separado el 5 % de publicación y el 10 % de transacción, con mínimo de un cobre cada uno y redondeo al cobre más cercano, con los medios cobres hacia arriba. Supone ventas en lotes de hasta 250 unidades al mismo precio. El precio de equilibrio usa este mismo modelo. Las tasas están documentadas por [ArenaNet](https://help.guildwars2.com/hc/en-us/articles/222384087-Missing-Gold), los mínimos y el límite por lote en la [wiki de Trading Post](https://wiki.guildwars2.com/wiki/Trading_Post) y el redondeo se basa en [observaciones de la comunidad](https://wiki.guildwars2.com/wiki/Widget_talk:Map_bonus_rewards#TP_Tax_rounding_errors).
