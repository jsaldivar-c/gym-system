# 0017. Frontend: planes

- **Estado:** Implementada
- **Fecha:** 2026-11-30
- **Relacionado:** [Spec 0003](0003-api-planes.md) (`/planes`), [Spec 0011](0011-web-ficha-cobro.md) (el cobro usa los planes activos)

## Objetivo

Que el dueño cree planes y cambie precios sin SQL ("Mensual sube a $550", "Agregamos el Trimestral"). La API ya existe (spec 0003); falta la pantalla.

## Quién puede hacer qué

| | `ADMIN` | `DUENO` | `RECEPCION` |
|---|:-:|:-:|:-:|
| Ve la sección **Planes** y la usa | ✅ | ✅ | ❌ (*"No tienes permiso…"*, como en Ingresos) |

`ROLES_PLANES` en una sola constante. Recepción sigue viendo los planes activos donde los necesita: en el cobro.

## Rutas

| Ruta | Qué muestra |
|---|---|
| `/planes` | La lista de planes, con **Nuevo plan** |
| `/planes/nuevo` | El formulario vacío |
| `/planes/:id/editar` | El formulario lleno |

Mismo patrón que clientes (lista → formulario en su propia ruta): *Atrás* funciona y cada pantalla se prueba sola.

## La lista

`GET /planes?incluirInactivos=true` (aquí sí interesan los inactivos), en el orden de la API (duración y nombre).

| Columna | Ejemplo |
|---|---|
| Plan | Mensual |
| Duración | *1 mes* / *3 meses* |
| Precio | *$550.00* |
| Estado | *Activo* o *Inactivo* (el inactivo, atenuado) |
| | **Editar** |

Sin planes: *"Aún no hay planes. Crea el primero para poder cobrar."*

## El formulario

| Campo | Detalle |
|---|---|
| **Nombre** | Hasta 60 caracteres |
| **Precio** | Texto con teclado decimal (`inputMode="decimal"`). Acepta `550`, `550.5`, `$1,500.00`: se quitan `$`, comas y espacios antes de mandarlo. El dinero viaja como texto (spec 0003) |
| **Duración** | Un `<select>` de 1 a 24 meses: no hay forma de escribir una duración inválida |
| **Disponible para nuevas membresías** | Casilla, **solo al editar** (un plan nace activo). Desmarcarla desactiva el plan: deja de ofrecerse en el cobro, pero el historial lo sigue mostrando |

Al editar, junto al precio: *"Cambiar el precio no cambia lo que ya pagaron tus clientes."*

### Al guardar

- **Nuevo:** `POST /planes` con `{ nombre, precio, duracionMeses }`.
- **Editar:** `PATCH /planes/:id` **solo con lo que cambió** (como en la spec 0015). `"550"` y `"550.00"` son el mismo precio: no cuenta como cambio. Si no cambió nada, regresa a la lista sin mandar nada.
- Validación en el navegador: nombre y precio no vacíos (*"Escribe el nombre"*, *"Escribe el precio"*). El formato del precio lo valida la API.
- Mientras se envía: *"Guardando…"*, deshabilitado.
- **Éxito:** se invalida `["planes"]` (esta lista **y** los planes del cobro), regresa a `/planes` y muestra *"Plan creado."* o *"Plan actualizado."*.
- **Errores** (conserva lo capturado):

| Respuesta | Se muestra |
|---|---|
| `400` con `detalles` | Junto a su campo |
| `409` | El `mensaje` de la API (*"Ya existe un plan llamado "Mensual""*) |
| `404` (editar) | *"Este plan no existe."* |
| Red o `5xx` | *"No pudimos guardar el plan. Revisa tu conexión e inténtalo de nuevo."* |

## Cómo se implementa

- `consultaPlanes(api)` (`queryOptions`, llave `["planes", "todos"]`): la usan la lista y la edición (que busca el plan ahí, sin otra petición si ya está en caché).
- Funciones puras en `planes/formulario.ts`: `limpiarPrecio`, `mismoPrecio`, `camposDePlan`, `armarCambiosPlan`, `faltantesPlan`, `duracionTexto`.
- Una página `FormularioPlan` para crear y editar (la diferencia es si hay `:id`).

## Casos de prueba

| # | Caso | Esperado |
|---|---|---|
| 1 | `RECEPCION` | No ve **Planes** en la navegación; en `/planes`, *"No tienes permiso…"* |
| 2 | `DUENO` | Ve la lista con inactivos, duración y precio formateados |
| 3 | Sin planes | El mensaje para crear el primero |
| 4 | Crear | `POST` con el precio limpio (`$1,500` → `"1500"`) y la duración como número; vuelve a la lista con *"Plan creado."* |
| 5 | Crear vacío | Mensajes de nombre y precio; ningún `POST` |
| 6 | `409` al crear | El mensaje de la API |
| 7 | Editar solo el precio | `PATCH { precio }` y nada más |
| 8 | Desactivar | `PATCH { activo: false }` |
| 9 | Editar sin cambios (o `550` → `550.00`) | Ningún `PATCH`; regresa a la lista |
| 10 | Éxito al editar | *"Plan actualizado."* y se vuelve a pedir la lista |
| 11 | `400` en `precio` | El mensaje junto a *Precio* |
| 12 | Plan que no existe | *"Este plan no existe."* |
| 13 | Funciones puras | `limpiarPrecio`, `mismoPrecio`, `armarCambiosPlan`, `duracionTexto` |

## Decisiones

- **Sin borrar planes** (spec 0003): se desactivan.
- **El precio no se formatea mientras se escribe.** Un campo que mueve el cursor o agrega comas al teclear es molesto y propenso a errores. Se limpia al guardar y se muestra formateado en la lista.
