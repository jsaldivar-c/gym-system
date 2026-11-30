# 0011. Frontend: ficha del cliente y cobro

- **Estado:** Implementada
- **Fecha:** 2026-11-28
- **Relacionado:** [Spec 0004](0004-api-clientes.md), [Spec 0005](0005-api-membresias.md), [Spec 0006](0006-api-estado-clientes.md), [Spec 0010](0010-web-lista-clientes.md), [Brief: pantallas](../brief.md#5-pantallas-del-mvp)

## Objetivo

Cerrar el flujo diario de recepción: **buscar → ver el semáforo → cobrar**. Son tres clics desde la lista: el nombre, **Cobrar** y **Confirmar cobro**.

## Quién puede hacer qué

Los tres roles ven la ficha y cobran (spec 0005). **Anular** un pago (solo `ADMIN` y `DUENO`) llega en la siguiente spec.

## Rutas

| Ruta | Qué muestra |
|---|---|
| `/clientes/:id` | La ficha |
| `/clientes/:id/cobrar` | La ficha con el formulario de cobro abierto arriba |

**¿Por qué una ruta y no una ventana modal?** El botón *Atrás* del navegador (o del celular) cierra el cobro, como espera la gente. Además, no depende de `<dialog>.showModal()`, que jsdom (los tests) no soporta.

## La ficha (`/clientes/:id`)

Pide `GET /clientes/:id` (los datos con `estado`) y `GET /clientes/:id/membresias` (el historial), **en paralelo**.

### Cabecera

- **Nombre** completo: *"Ana López García"*.
- **Badge** del semáforo con su detalle, el mismo componente de la lista.
- **Teléfono** con formato.
- **Acciones:**
  - **Cobrar** si el cliente nunca ha pagado, o **Renovar** si ya tuvo una membresía. Las dos llevan a `/clientes/:id/cobrar`: para la API es la misma operación (spec 0005).
  - **WhatsApp**: un enlace a `https://wa.me/52<teléfono>?text=<mensaje>` que se abre en otra pestaña (o en la app de WhatsApp del celular). El mensaje depende del estado:

| Estado | Mensaje |
|---|---|
| `VENCIDO` | *"Hola Ana, te escribimos de Gym Centro. Tu membresía venció el 20 de noviembre. ¿Quieres renovarla?"* |
| `POR_VENCER` | *"Hola Ana, te escribimos de Gym Centro. Tu membresía vence el 29 de noviembre. ¿Quieres renovarla?"* |
| `ACTIVO` y `SIN_MEMBRESIA` | *"Hola Ana, te escribimos de Gym Centro."* |

- Un enlace **← Clientes** regresa a la lista.

### Datos

Email, fecha de nacimiento, fecha de inscripción, contacto de emergencia y notas. Un dato vacío dice *"Sin registrar"*, para que nadie piense que la pantalla falló. Editar los datos llega en otra spec.

### Historial de membresías

De la más reciente a la más vieja, como las manda la API. Cada una muestra:

- Plan y periodo: *"Mensual · 26 nov 2026 – 25 dic 2026"*.
- Su pago: monto (*"$500.00"*), método, folio si lo tiene, fecha y hora del cobro, y quién cobró (*"cobró Ana López"*).
- Si **no cuenta** (`cuenta: false`): se ve atenuada y con la etiqueta *"No cuenta"*.
- Si el pago está **anulado**: *"Anulado: <motivo>"*.
- Sin membresías: *"Todavía no tiene membresías."*

## El cobro (`/clientes/:id/cobrar`)

| Campo | Detalle |
|---|---|
| **Plan** | Un botón de opción por plan activo (`GET /planes`), con nombre, duración y precio: *"Mensual · 1 mes · $500.00"*. Si solo hay uno, ya viene elegido |
| **Método** | Efectivo (elegido por defecto), Tarjeta o Transferencia |
| **Folio** | Opcional, hasta 40 caracteres: *"Número de recibo o referencia"* |

- **Confirmar cobro** manda `POST /clientes/:id/membresias` con `{ planId, metodo, folio? }`. **No** manda `fechaInicio`: la API decide (el día siguiente al fin de la vigente, o hoy).
- **Cancelar** regresa a la ficha sin cobrar.
- Mientras se envía, el botón dice *"Cobrando…"* y está deshabilitado. **Nunca se cobra dos veces por un doble clic.**
- **Si el cobro sale bien:**
  - Regresa a la ficha (con `replace`: *Atrás* no reabre el formulario).
  - Muestra *"Cobro registrado: Mensual del 26 nov 2026 al 25 dic 2026."* (`role="status"`).
  - Se **invalidan** en la caché la ficha, el historial y **la lista de clientes**, para que el semáforo se actualice en todas partes sin recargar.
- **Si falla:**

| Respuesta | Se muestra |
|---|---|
| `400` con `detalles` | El mensaje junto al campo (por ejemplo, el plan ya no está activo) |
| `409` | El `mensaje` de la API (*"Se encima con la membresía del…"*) |
| Red o `5xx` | *"No pudimos registrar el cobro. Revisa tu conexión e inténtalo de nuevo."* El formulario conserva lo capturado |

- **Sin planes activos:** *"No hay planes activos. Pide al dueño que cree uno."* y no se puede cobrar.

## Errores de la ficha

| Situación | Se muestra |
|---|---|
| `404` (no existe, es de otro gimnasio o el id no es válido) | *"Este cliente no existe"* + enlace a Clientes |
| Red o `5xx` | *"No pudimos cargar la ficha."* + **Reintentar** |

## Formato

- **Dinero:** `"500.00"` → *"$500.00"* (`Intl.NumberFormat` `es-MX`, `MXN`). Solo para mostrar: la API sigue mandando y recibiendo texto, nunca `float`.
- **Fechas de calendario** (`YYYY-MM-DD`): *"26 nov 2026"*, **sin** pasar por la zona horaria del navegador. Un `new Date("2026-11-26")` es medianoche UTC, que en México todavía es el **25**.
- **Fecha del pago** (un instante): *"26 nov 2026, 7:30 p.m."* en la hora del dispositivo, que es la del gimnasio.

## Cómo se implementa

- `useQuery` con las llaves `["cliente", id]`, `["membresias", id]` y `["planes"]`.
- **`useMutation`** para el cobro. En `onSuccess`, `invalidateQueries` de `["cliente", id]`, `["membresias", id]` y `["clientes"]`. Esta última invalida **todas** las páginas y filtros de la lista, porque comparten ese prefijo.
- El `ApiClient` gana `post(ruta, cuerpo)`.

## Casos de prueba

| # | Caso | Esperado |
|---|---|---|
| 1 | Abrir la ficha | Nombre, badge, teléfono, datos e historial |
| 2 | Datos vacíos | *"Sin registrar"* |
| 3 | Historial | Plan, periodo, monto, método, quién cobró; *"No cuenta"* y *"Anulado: motivo"* cuando aplica |
| 4 | Sin membresías | *"Todavía no tiene membresías."* y el botón dice **Cobrar** |
| 5 | Con membresías | El botón dice **Renovar** |
| 6 | WhatsApp | `href` con `52` + teléfono y el mensaje según el estado |
| 7 | Cliente 404 | *"Este cliente no existe"* |
| 8 | Error de red en la ficha | **Reintentar** vuelve a pedir |
| 9 | Abrir el cobro | Planes activos; Efectivo elegido; con un solo plan, ya viene elegido |
| 10 | Confirmar cobro | `POST` con `planId`, `metodo` y `folio`; sin `fechaInicio` |
| 11 | Cobro exitoso | Regresa a la ficha, muestra la confirmación y vuelve a pedir la ficha, el historial y la lista |
| 12 | Doble clic | Un solo `POST` |
| 13 | `409` | Muestra el mensaje de la API y conserva el formulario |
| 14 | `400` en `planId` | El mensaje junto a *Plan* |
| 15 | Error de red | Mensaje genérico; conserva lo capturado |
| 16 | Sin planes activos | Aviso y sin botón de confirmar |
| 17 | Cancelar | Regresa a la ficha sin `POST` |
| 18 | Formatos | Dinero, fecha de calendario sin desfase y mensaje de WhatsApp |

## Decisiones

- **Sin pestañas (Resumen, Pagos, Notas)** por ahora. Con pocos datos, una sola página se lee más rápido que tres pestañas. Si el historial crece mucho, se separa.
- **Sin elegir la fecha de inicio** en el formulario: es lo que la API hace bien sola. Capturar membresías viejas de la libreta llega con la importación de datos.
- **Sin descuentos**: el precio sale del plan (spec 0005).
