# 0015. Frontend: editar datos del cliente

- **Estado:** Implementada
- **Fecha:** 2026-11-29
- **Relacionado:** [Spec 0004](0004-api-clientes.md) (`PATCH /clientes/:id`), [Spec 0011](0011-web-ficha-cobro.md), [Spec 0012](0012-web-alta-cliente.md)

## Objetivo

Que recepción corrija los datos de un cliente (un teléfono mal capturado, un email nuevo, el contacto de emergencia) sin SQL. La API ya lo permite (`PATCH /clientes/:id`); falta la pantalla.

## Quién puede hacer qué

Los tres roles editan clientes (spec 0004).

## Rutas

| Ruta | Qué muestra |
|---|---|
| `/clientes/:id/editar` | El formulario con los datos actuales |

Se entra con **Editar datos**, junto al título *Datos* de la ficha.

## El formulario

Los **mismos campos que el alta** (spec 0012), ya llenos con lo que tiene el cliente, más **Fecha de inscripción** (la API la acepta y a veces hay que corregirla). Mismo componente, mismas etiquetas y límites: si mañana cambia un campo, cambia en las dos pantallas.

- "Más datos" empieza **abierto** si el cliente tiene algún dato opcional; si no, plegado como en el alta.
- Se valida en el navegador solo que los obligatorios (nombre, apellidos, teléfono y fecha de inscripción) no queden vacíos. Lo demás lo valida la API.

### Lo que se manda: solo lo que cambió

`PATCH` distingue entre **no mandar** un campo (no cambia) y mandar **`null`** (se borra). El formulario compara lo capturado (sin espacios de más) con lo original:

| Caso | Se manda |
|---|---|
| Un campo no cambió | Nada de ese campo |
| Un obligatorio cambió | Su nuevo valor |
| Un opcional cambió a otro texto | Su nuevo valor |
| Un opcional se vació | `null` (se borra) |
| Cambió cualquiera de los tres datos del contacto de emergencia | El contacto **completo** (la API lo reemplaza entero), con `null` en los vacíos; o `contactoEmergencia: null` si los tres quedaron vacíos |

**Si no cambió nada, no se manda nada**: *Guardar* regresa a la ficha. La API respondería `400` a un body vacío.

### Al guardar

- Mientras se envía: *"Guardando…"*, deshabilitado. Un doble clic no manda dos `PATCH`.
- **`200`:** se invalidan `["cliente", id]` (la ficha) y `["clientes"]` (la lista y el dashboard: el teléfono o el nombre cambian ahí también). Lleva a la ficha con `replace` (*Atrás* no reabre el formulario) y muestra *"Datos actualizados."* (`role="status"`).
- **Si falla** (el formulario conserva lo capturado):

| Respuesta | Se muestra |
|---|---|
| `400` con `detalles` | Cada mensaje junto a su campo; si es de un campo plegado, "Más datos" se abre |
| `409` | *"Ya hay otro cliente con ese teléfono."* + **Ver su ficha** |
| `404` | *"Este cliente ya no existe."* |
| Red o `5xx` | *"No pudimos guardar los cambios. Revisa tu conexión e inténtalo de nuevo."* |

- **Cancelar** regresa a la ficha sin mandar nada.

### Al abrir

Usa **la misma consulta que la ficha** (`["cliente", id]`): si vienes de la ficha, el formulario aparece lleno al instante. Mientras carga, *"Cargando…"*; si el cliente no existe, *"Este cliente no existe"* con enlace a Clientes; si falla la red, **Reintentar**.

## Cómo se implementa

- Los campos del alta salen a un componente `CamposCliente`, y el estado del formulario (campos, "falta este dato", "Más datos") a un hook `useFormularioCliente`. Alta y edición los comparten.
- `consultaCliente(api, id)` (`queryOptions`) la usan la ficha y la edición: misma llave, misma caché.
- Funciones puras en `clientes/edicion.ts`, probadas sin React:
  - `camposDe(cliente)`: del cliente de la API a los textos del formulario (`null` → `""`).
  - `armarCambios(antes, ahora)`: el cuerpo del `PATCH` según la tabla de arriba. `{}` si no cambió nada.
- El cliente de la API gana `patch()`.

## Casos de prueba

| # | Caso | Esperado |
|---|---|---|
| 1 | La ficha tiene **Editar datos** | Lleva a `/clientes/:id/editar` |
| 2 | Abrir la edición | Campos llenos con los datos actuales; "Más datos" abierto si hay opcionales |
| 3 | Guardar sin cambios | Ningún `PATCH`; regresa a la ficha |
| 4 | Cambiar solo el teléfono | `PATCH` con `{ telefono }` y nada más |
| 5 | Vaciar el email | `PATCH` con `{ email: null }` |
| 6 | Cambiar el parentesco del contacto | Manda el contacto completo |
| 7 | Vaciar un obligatorio | Mensaje junto al campo y ningún `PATCH` |
| 8 | Éxito | Va a la ficha, muestra *"Datos actualizados."* y vuelve a pedir la ficha |
| 9 | `409` | Mensaje con **Ver su ficha**; conserva lo capturado |
| 10 | `400` en `email` | Mensaje junto a *Email* |
| 11 | Error de red | Mensaje genérico; conserva lo capturado |
| 12 | Cancelar | Regresa a la ficha sin `PATCH` |
| 13 | Cliente que no existe | *"Este cliente no existe"* |
| 14 | `armarCambios` | Cada fila de la tabla de "Lo que se manda" |

## Decisiones

- **Página propia, no edición "en línea" en la ficha.** Es el mismo formulario que el alta y se prueba igual; en el celular, un formulario a pantalla completa es más cómodo que campos que se abren dentro de la ficha.
- **Sin "dar de baja" ni borrar clientes.** La API no tiene `DELETE` a propósito (spec 0004): la supresión de datos llega con la spec de consentimientos (LFPDPPP).
