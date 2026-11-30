# 0019. Frontend: personal

- **Estado:** Implementada
- **Fecha:** 2026-11-30
- **Relacionado:** [Spec 0018](0018-api-personal.md) (`/staff`), [Spec 0017](0017-web-planes.md) (mismo patrón de lista y formulario)

## Objetivo

Que el admin o el dueño inviten a una persona nueva, le cambien el rol o la den de baja desde la app. La API ya existe (spec 0018).

## Quién puede hacer qué

| | `ADMIN` | `DUENO` | `RECEPCION` |
|---|:-:|:-:|:-:|
| Ve la sección **Personal** | ✅ | ✅ | ❌ (*"No tienes permiso…"*) |
| Invita y edita | ✅ | ✅, sin tocar a los `ADMIN` | ❌ |

`ROLES_PERSONAL` en una constante. La pantalla **refleja** las reglas de la API para no ofrecer lo que va a fallar; la API sigue siendo quien las hace cumplir.

## Rutas

| Ruta | Qué muestra |
|---|---|
| `/personal` | La lista, con **Invitar** |
| `/personal/nuevo` | El formulario de invitación |
| `/personal/:id/editar` | El formulario de edición |

## La lista

`GET /staff`: activos primero. Cada persona muestra nombre, email, rol (*Administración*, *Dueño*, *Recepción*) y, si está dada de baja, *"Dado de baja"* (atenuado). La persona con sesión lleva la etiqueta *"Tú"*.

**Editar** aparece en todas las filas, **excepto** cuando un `DUENO` ve a un `ADMIN` (no puede cambiarlo).

## Invitar

| Campo | Detalle |
|---|---|
| **Nombre** | Hasta 80 caracteres |
| **Correo** | `type="email"`. Ahí llega la invitación |
| **Rol** | `<select>`. El `DUENO` solo ve *Dueño* y *Recepción* |

Debajo: *"Le llegará un correo para que elija su contraseña."*

- Validación en el navegador: nombre y correo no vacíos.
- Mientras se envía: *"Enviando invitación…"*, deshabilitado.
- **`201`:** invalida `["personal"]`, regresa a la lista y muestra *"Invitación enviada a <correo>."*.
- **Errores** (conserva lo capturado):

| Respuesta | Se muestra |
|---|---|
| `400` | Junto a su campo |
| `409` | *"Ese correo ya tiene una cuenta."* (el mensaje de la API) |
| `502` | *"No pudimos enviar la invitación. Inténtalo en unos minutos."* |
| `403` | *"No tienes permiso para hacer este cambio."* |
| Red o `5xx` | *"No pudimos enviar la invitación. Revisa tu conexión e inténtalo de nuevo."* |

## Editar

| Campo | Detalle |
|---|---|
| **Nombre** | Hasta 80 caracteres |
| **Rol** | `<select>` (mismas opciones que al invitar) |
| **Puede entrar al sistema** | Casilla. Desmarcarla da de baja a la persona: pierde el acceso en su siguiente clic, y sus cobros siguen mostrando su nombre |

El correo se muestra pero **no se edita** (spec 0018).

**Si es tu propio perfil**, rol y casilla aparecen deshabilitados con la nota *"No puedes cambiar tu propio rol ni darte de baja."*: solo puedes cambiar tu nombre.

- `PATCH` **solo con lo que cambió**; sin cambios, regresa sin mandar nada.
- **`200`:** invalida `["personal"]` y regresa con *"Cambios guardados."*. Si cambiaste **tu propio nombre**, también se invalida `["me"]`, para que la cabecera lo muestre.
- **Errores:** `400` junto al campo; `409` y `403` con el mensaje de la API (*"El gimnasio necesita al menos un administrador activo."*) o el genérico de permiso; `404` *"Esta persona no existe."*; red: genérico.

## Cómo se implementa

- `consultaPersonal(api)` (`queryOptions`, llave `["personal"]`) para la lista y la edición.
- Funciones puras en `personal/formulario.ts`: `rolesQuePuedeDar(rol)`, `puedeEditar(yo, miembro)`, `armarCambiosMiembro`, `faltantesInvitacion`.
- La lista reutiliza los estilos de la lista de planes, que pasan a `componentes/Lista.module.css`.

## Casos de prueba

| # | Caso | Esperado |
|---|---|---|
| 1 | `RECEPCION` | No ve **Personal**; en `/personal`, *"No tienes permiso…"* |
| 2 | `ADMIN` | Ve a todos con email, rol, *"Dado de baja"* y *"Tú"*; **Editar** en todas |
| 3 | `DUENO` | No ve **Editar** en los `ADMIN`; al invitar no ve el rol *Administración* |
| 4 | Invitar | `POST /staff` con nombre, correo y rol; vuelve con *"Invitación enviada a …"* |
| 5 | Invitar vacío | Mensajes y ningún `POST` |
| 6 | `409` al invitar | *"Ese correo ya tiene una cuenta."* |
| 7 | `502` al invitar | Mensaje de "inténtalo en unos minutos" |
| 8 | Editar el rol de otro | `PATCH { rol }` |
| 9 | Dar de baja | `PATCH { activo: false }` |
| 10 | Tu propio perfil | Rol y casilla deshabilitados, con la nota |
| 11 | `409` del último admin | El mensaje de la API |
| 12 | Editar sin cambios | Ningún `PATCH`; regresa |

## Decisiones

- **Sin "reenviar invitación"** (spec 0018): mientras tanto, la persona usa *"¿Olvidaste tu contraseña?"* en el login.
