# 02. Pantalla de Cocina y Kitchen Display System (KDS)

## 1. Descripcion General
El modulo KDS ubicado en `frontend/src/features/kitchen/` y renderizado en `src/app/(dashboard)/kitchen/page.tsx` proporciona una interfaz interactiva de despacho para los maestros asadores y personal de cocina.

## 2. Componentes del Modulo

```
src/features/kitchen/
├── components/
│   ├── KitchenView.tsx            # Contenedor maestro KDS, selector de sucursal y conexion
│   └── KitchenTicketCard.tsx      # Tarjeta de comanda individual con semaforo y acciones
├── hooks/
│   └── useKitchenOrders.ts        # Logica SignalR, polling de respaldo y avance de estados
└── lib/
    └── sound.ts                   # Sintetizador nativo Web Audio API (chime sin dependencias)
```

## 3. Comportamiento Operativo y Reglas FIFO

1. **Orden de Despacho Estricto (FIFO):**
   Las comandas se ordenan de izquierda a derecha y de arriba hacia abajo segun `CreatedAt ASC`. La comanda mas antigua siempre aparece en primer lugar para garantizar tiempos justos de atencion.

2. **Columnas del Tablero Kanban:**
   * **En Espera (Confirmados):** Comandas recien ingresadas al sistema (`status === OrderStatus.Confirmed`).
   * **En Preparacion (Horno):** Comandas que el cocinero ha tomado para produccion activa (`status === OrderStatus.InKitchen`).
   * **Listos para Despacho:** Pedidos empaquetados esperando entrega a repartidor o cliente (`status === OrderStatus.ReadyForDelivery`).

3. **Semaforo Visual de Tiempos y Codigo de Pedido:**
   * Cada tarjeta (`KitchenTicketCard.tsx`) muestra el numero secuencial legible (`OrderNumber`, ej. `#1001`) sincronizado con la vista de seguimiento del cliente y la app del repartidor, evitando depender de prefijos UUID.
   * El cronometro se actualiza cada 30 segundos formateando automaticamente en minutos (`m`), horas (`h m`) o dias (`d h`) segun corresponda:
     - **Verde (`< 15 min`):** Tiempo optimo de coccion y despacho.
     - **Ambar (`15 - 25 min`):** Tiempo limite de tolerancia en cocina.
     - **Rojo (`> 25 min`):** Alerta critica por retraso.

4. **Modo Directo de Mostrador y Validacion de Transferencias:**
   * En comercios o sucursales con `EnableKitchenWorkflow = false` (ej. `la-granjita`), el tablero opera como **Despacho de Mostrador** con dos columnas (`Pedidos Recibidos` y `Listos para Despacho`), omitiendo la etapa intermedia de horno.
   * Las ordenes con metodo de pago `BankTransfer` llegan a la seccion **Transferencias por Validar** incluyendo `CustomerPhone` en `KitchenOrderTicketDto`, un enlace directo a **WhatsApp** con mensaje prellenado (numero de pedido y monto) para solicitar el comprobante y el boton **Confirmar** para aprobar tanto pagos ya validados como pedidos cuyo comprobante se presentara al recibir. Una vez confirmadas, las tarjetas muestran `Pago: Transferencia / Deuna`.

## 4. Alerta Sonora con Web Audio API

Para evitar archivos `.mp3` pesados o dependencias bloqueadas por politicas de navegadores, el sistema sintetiza dos frecuencias audibles puras directamente en el chip de audio mediante `KitchenAudioAlert`:
* Oscilador 1: Onda senoidal a 587.33 Hz (Re5).
* Oscilador 2: Onda triangular con modulacion hacia 1174.66 Hz (Re6).
* Duracion total: 450 milisegundos con decaimiento exponencial suave.

---

## Navegacion de Documentacion
* **Anterior:** [01. Estructura de Rutas y Route Groups en Frontend](./01-estructura-route-groups.md)
* **Siguiente:** [03. Herramienta Movil del Repartidor y Telemetria GPS](./03-pantalla-repartidor-gps.md)
* **Indice General:** [README Principal](../../README.md)
