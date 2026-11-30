# 0018. Usuarios del personal (staff)

- **Estado:** Implementada
- **Fecha:** 2026-11-30
- **Relacionado:** [Spec 0002](0002-api-autenticacion.md), [ADR 0005](../adr/0005-autenticacion-y-seguridad.md), [Brief: usuarios](../brief.md#3-usuarios), [Modelo de datos: `perfiles_staff`](../modelo-datos.md#perfiles_staff)

## Objetivo

Que el gimnasio dé de alta a su personal (una recepcionista nueva), le cambie el rol o lo dé de baja, **sin entrar a Supabase ni escribir SQL**. Hoy cada cuenta se crea a mano en dos lugares: el usuario en Supabase Auth y su fila en `perfiles_staff`.

## Quién puede hacer qué

| Acción | `ADMIN` | `DUENO` | `RECEPCION` |
|---|:-:|:-:|:-:|
| Ver, invitar, cambiar rol, dar de baja | ✅ | ✅ (sin tocar a los `ADMIN`) | ❌ (403) |

El brief lo daba solo a `ADMIN`. Al aprobar esta spec se amplió al dueño: en un gimnasio chico es quien contrata y despide, y no debe depender del admin para eso.

**Límite del dueño:** no puede **dar** el rol `ADMIN`, ni **cambiar ni dar de baja** a alguien que ya es `ADMIN` (`403`). Si pudiera nombrar admin a otra persona, le daría permisos que él mismo no tiene (configuración del gimnasio, exportación de datos). Es la regla de "nadie reparte más de lo que tiene".

## Cómo entra una persona nueva: invitación por correo

```
ADMIN ──POST /staff { nombre, email, rol }──▶ api/
api/  1. Supabase Auth (admin): inviteUserByEmail(email)  → crea el usuario y le manda un correo
      2. INSERT perfiles_staff (id = el del usuario nuevo) + bitácora, en una transacción
      3. si el paso 2 falla, borra el usuario del paso 1 (no deja cuentas a medias)
persona ──abre el enlace del correo──▶ web/ /definir-contrasena ──elige su contraseña──▶ entra
```

**¿Por qué invitación y no una contraseña que pone el admin?** La contraseña solo la conoce su dueño: no viaja por WhatsApp ni queda anotada en un papel. Es el mismo flujo que "¿Olvidaste tu contraseña?" (la pantalla `/definir-contrasena` sirve para los dos), así que se programa una vez.

### La llave de administrador de Supabase

Crear usuarios en Supabase Auth requiere la **secret key** (antes *service_role*). Esa llave **se salta todas las reglas de seguridad** de Supabase, así que:

- Vive **solo** en `api/.env` como `SUPABASE_SECRET_KEY`. Nunca en `web/`, nunca en Git, nunca en un log.
- La usa un único módulo (`src/auth/auth-admin.ts`, con `@supabase/supabase-js`) con dos funciones: `invitar(email)` y `borrar(id)`. El resto de la API no la ve.
- Pasa a ser **obligatoria**: sin ella, la API no arranca (igual que `SUPABASE_URL`).
- En los tests se inyecta un `AuthAdmin` falso: los tests no mandan correos.

### El correo

El servicio de correo que trae Supabase sirve **solo para desarrollo**: tiene un límite muy bajo de envíos por hora. Para producción hace falta un SMTP propio (por ejemplo Resend), que se configura en el panel de Supabase, no en el código. Queda para la spec de *Salida a producción*.

## Contrato

Todas las rutas: `requireAuth` + `requireRole("ADMIN", "DUENO")`, filtrando por el `gimnasioId` de `req.auth`. `Cache-Control: no-store` (datos personales).

### Forma de un miembro del personal

```json
{ "id": "6f1c…", "nombre": "Ana López", "email": "ana@correo.com", "rol": "RECEPCION", "activo": true }
```

`email` vive en `auth.users` (Supabase), no en `perfiles_staff`. Se lee con un `JOIN` a `auth.users` en la misma base de datos: no hace falta llamar a la API de Supabase para listar.

### `GET /staff`

- **`200`:** `{ "data": [ <miembro>, … ] }`, activos primero y luego por nombre. Sin paginación: un gimnasio tiene pocos empleados.

### `POST /staff`

- **Body** (`strictObject`):

| Campo | Reglas |
|---|---|
| `nombre` | 1 a 80 caracteres, sin espacios sobrantes |
| `email` | Email válido, hasta 254; se guarda en minúsculas |
| `rol` | `ADMIN`, `DUENO` o `RECEPCION` |

- **`201`:** `<miembro>` + `Location: /staff/<id>`. El correo de invitación ya salió.
- **`400`:** datos inválidos (`detalles` por campo).
- **`409`:** `{ "error": "Conflict", "mensaje": "Ese correo ya tiene una cuenta." }`. Puede ser de este gimnasio o de otro: **no se dice cuál** (no revelamos quién usa el sistema).
- **`502`:** Supabase no respondió o rechazó la invitación. No se creó nada.

### `PATCH /staff/:id`

- **Body:** cualquier combinación de `nombre`, `rol` y `activo`, con al menos uno. El email no se cambia aquí (en Supabase, cambiar el correo pide confirmarlo desde el correo nuevo).
- **`200`:** `<miembro>` actualizado.
- **`400`**, **`404`** (no existe, es de otro gimnasio o no es UUID), **`409`** (ver reglas).

**Dar de baja = `PATCH { "activo": false }`.** Aplica en la **siguiente petición** de esa persona: `requireAuth` ya rechaza los perfiles inactivos con `403` (spec 0002). No se borra nada: sus pagos y cobros siguen mostrando quién los registró.

### No hay `DELETE`

Igual que planes y clientes.

## Reglas para no quedarse fuera

| Regla | Respuesta | Por qué |
|---|---|---|
| Un `DUENO` invita o asigna el rol `ADMIN`, o cambia a alguien que ya es `ADMIN` | `403` | Nadie reparte más permisos de los que tiene |
| Nadie se cambia **su propio** rol ni se da de baja a sí mismo | `409` *"No puedes cambiar tu propio rol ni darte de baja."* | Un clic equivocado y el admin pierde el acceso |
| El gimnasio siempre conserva **al menos un `ADMIN` activo** | `409` *"El gimnasio necesita al menos un administrador activo."* | Sin admin, nadie puede volver a gestionar el personal |

La segunda regla se revisa **dentro de la transacción**, con un bloqueo de las filas de `ADMIN` del gimnasio (`SELECT … FOR UPDATE`): si dos admins se quitan el rol mutuamente al mismo tiempo, uno de los dos recibe `409`.

## Bitácora

En la misma transacción: `CREAR` / `ACTUALIZAR`, `entidad = "perfiles_staff"`. Guarda `nombre`, `rol` y `activo` (antes y después, solo lo que cambió). **El email no va a la bitácora** ni a los logs.

## Casos de prueba

| # | Caso | Esperado |
|---|---|---|
| 1 | `GET /staff` como `ADMIN` | `200`, solo su gimnasio, con email, activos primero |
| 2 | Cualquier ruta como `RECEPCION` | `403` |
| 2b | `DUENO` invita a una `RECEPCION` | `201` |
| 2c | `DUENO` invita a un `ADMIN`, le da `ADMIN` a alguien o cambia/da de baja a un `ADMIN` | `403` y no cambia nada |
| 3 | `POST` válido | `201`; se llamó a `invitar` con el email en minúsculas; perfil y fila `CREAR` en la bitácora |
| 4 | `POST` con email inválido, nombre vacío, rol inexistente o campo extra (`gimnasioId`) | `400` |
| 5 | `POST` con un email que ya existe | `409` con el mensaje genérico; no se crea perfil |
| 6 | `POST` y Supabase falla | `502`; no se crea perfil |
| 7 | `POST` y falla el INSERT del perfil | Se llama a `borrar` del usuario recién creado; `500` |
| 8 | `PATCH` cambiando el rol de otro | `200`; bitácora con `rol` antes y después |
| 9 | `PATCH { activo: false }` a otro | `200`. Su siguiente petición recibe `403`: eso ya lo prueba la spec 0002 (caso 11) |
| 10 | `PATCH` a sí mismo con `rol` o `activo: false` | `409`; sí puede cambiar su propio `nombre` |
| 11 | Quitar el rol o dar de baja al último `ADMIN` activo | `409` |
| 12 | `PATCH` de alguien de otro gimnasio | `404` y no cambia |
| 13 | `PATCH {}` o con `email` | `400` |
| 14 | Ningún log contiene el email ni la llave | Se revisan las llamadas al logger falso |
| 15 | Integración: dos admins se quitan el rol a la vez | Uno gana y el otro recibe `409` |

## Fuera del alcance

- **Reenviar la invitación** si el correo se perdió o el enlace caducó. Mientras tanto, "¿Olvidaste tu contraseña?" (spec siguiente) sirve para lo mismo.
- **Cambiar el email** de un miembro.
- **Cerrar las sesiones abiertas** al dar de baja: no hace falta, porque cada petición vuelve a revisar el perfil.

## Notas de implementación

- **`auth.users` en los tests de integración.** En Supabase la tabla ya existe; en el Postgres de pruebas, `global-setup.ts` crea una versión mínima (`id`, `email`) para que el `JOIN` se pruebe de verdad.
- **Nuevos errores de dominio:** `ForbiddenError` (403 desde el servicio, para el límite del dueño) y `ServicioExternoError` (502). Los dos escriben el motivo **solo** en el log.
