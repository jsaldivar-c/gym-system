# 0023. Asistencias (check-in) y número de cliente

- **Estado:** Implementada
- **Fecha:** 2026-12-05
- **Relacionado:** [Spec 0004](0004-api-clientes.md) (clientes), [Spec 0006](0006-api-estado-clientes.md) (semáforo), [brief](../brief.md)

## Objetivo

Reemplazar la revisión a ojo de la tarjeta de papel. Hoy:

1. El cliente toca el timbre, le abren y deja su tarjeta en recepción.
2. **A veces** revisan la fecha al momento, a veces durante el entrenamiento, a veces no.
3. El vencimiento se nota hasta el día que ya venció, y **no queda registro** de quién vino.

Con esta spec, recepción busca al cliente (por nombre o por su **número**), registra su entrada y en ese momento ve su semáforo. La API guarda la asistencia.

Esta spec es solo la API. La pantalla de recepción va en la spec 0024.

## Decisiones del negocio (las tomó el experto del dominio)

| Pregunta | Decisión |
|---|---|
| ¿Un cliente **vencido** puede registrar entrada? | **Sí.** La API registra y responde el estado; la pantalla avisa en rojo con **Cobrar ahora**. Recepción decide, igual que hoy, que abre la puerta a mano |
| ¿Cuándo avisar que está por vencer? | El **mismo criterio del semáforo** (`dias_aviso_vencimiento` del gimnasio, 7 por defecto), para que todo el sistema diga lo mismo |
| ¿Número de cliente? | **Sí**, corto y por gimnasio (`#42`), para anotarlo en la tarjeta de papel. Será lo que lleve el QR después |
| ¿Dos entradas el mismo día? | **No.** La segunda responde que ya entró hoy, a qué hora, y no duplica |

## Número de cliente

- Columna `clientes.numero`: entero ≥ 1, **único por gimnasio** (`UNIQUE (gimnasio_id, numero)`).
- **Nunca** viene en el `POST` ni se cambia con `PATCH` (`strictObject` ya rechaza campos extra con `400`).
- **Cómo se asigna sin choques:** un contador `gimnasios.siguiente_numero_cliente` y un **trigger** `BEFORE INSERT` en `clientes` que hace:
  `UPDATE gimnasios SET siguiente_numero_cliente = siguiente_numero_cliente + 1 WHERE id = NEW.gimnasio_id RETURNING siguiente_numero_cliente - 1 INTO NEW.numero`.
  El `UPDATE` bloquea la fila del gimnasio hasta el final de la transacción: si dos recepcionistas crean un cliente al mismo tiempo, el segundo espera y recibe el siguiente número. Es como el rollo de turnos de la carnicería: cada quien arranca su papelito y nunca salen dos iguales.
- **¿Por qué en la BD y no en la API?** Así *ningún* INSERT se queda sin número: ni la API, ni un script, ni los tests. El trigger ignora el número que venga en el INSERT, y otro trigger impide cambiarlo después.
- **Clientes existentes:** la migración les asigna números por orden de `created_at` (el más antiguo es el `#1`) y deja el contador en el siguiente.
- Los números **no se reutilizan**: si un cliente se bloquea, su número no pasa a otro (la tarjeta de papel podría seguir circulando).
- Aparece en la forma del cliente de todas las respuestas: `"numero": 42`.

### Buscar por número

`GET /clientes?buscar=…` gana un caso:

- `buscar` = `#42` o `42` (solo dígitos, máximo 6) → además de lo de hoy (teléfono que contiene `42`), incluye al cliente con `numero = 42`, **primero** en la lista.
- Con `#` adelante busca **solo** por número: `#42` no trae teléfonos.

## Asistencias

### Tabla `asistencias`

| Columna | Tipo | Notas |
|---|---|---|
| `id` | uuid | |
| `gimnasio_id` | uuid | FK; siempre se filtra por él |
| `cliente_id` | uuid | FK a `clientes` |
| `fecha` | date | El día **en la zona horaria del gimnasio** (una entrada a las 23:30 en CDMX es de ese día, aunque en UTC ya sea mañana) |
| `registrada_en` | timestamptz | Momento exacto |
| `registrada_por` | uuid | FK a `perfiles_staff` |
| `estado_al_entrar` | text | `ACTIVO`, `POR_VENCER`, `VENCIDO` o `SIN_MEMBRESIA`: una foto del semáforo en ese momento |

- `UNIQUE (cliente_id, fecha)`: la BD garantiza una sola entrada por día, aunque lleguen dos clics al mismo tiempo.
- Índice `(gimnasio_id, fecha)` para la lista del día.

> **¿Por qué guardar `estado_al_entrar` si se puede calcular?** Porque el estado cambia: si el cliente paga mañana, hoy "ya no estaba vencido" según los datos nuevos. La foto permite responder después *"¿cuántas veces entró gente vencida este mes?"*. Es el mismo motivo por el que la membresía guarda `precio_acordado` aunque el plan cambie de precio.

### `POST /clientes/:clienteId/asistencias`

- **Roles:** todos.
- **Sin cuerpo.**
- **`201`** (sin `data` alrededor, igual que `POST /clientes/:id/membresias`):
  ```json
  {
    "id": "…",
    "fecha": "2026-12-05",
    "registradaEn": "2026-12-05T13:15:02.000Z",
    "estadoAlEntrar": "POR_VENCER",
    "cliente": { "id": "…", "numero": 42, "nombres": "Ana", "apellidos": "López" },
    "membresia": { "fechaFin": "2026-12-09", "diasRestantes": 4 }
  }
  ```
  `membresia` es `null` si el cliente nunca ha tenido una (`SIN_MEMBRESIA`). Para un vencido, `diasRestantes` es negativo (`-3` = venció hace 3 días).
- **`404`:** el cliente no existe, es de otro gimnasio, está `BLOQUEADO` o el id no es UUID.
- **`409`** `{ "error": "Conflict", "mensaje": "Ya registró su entrada hoy", "codigo": "YA_REGISTRADA", "registradaEn": "…" }` (la forma de siempre de los 409, más el código y la hora): ya hay una asistencia de ese cliente hoy. También si dos peticiones llegan a la vez y la BD rechaza la segunda por el `UNIQUE`.

### `GET /asistencias`

- **Roles:** todos.
- **Query opcional:** `fecha` = `YYYY-MM-DD` (por defecto, hoy en la zona del gimnasio). No puede ser futura (`400`).
- **Orden:** la más reciente primero.
- **`200`:**
  ```json
  {
    "data": [ { "id": "…", "fecha": "2026-12-05", "registradaEn": "…", "estadoAlEntrar": "VENCIDO", "cliente": { "id": "…", "numero": 7, "nombres": "Luis", "apellidos": "Ruiz" } } ],
    "meta": { "fecha": "2026-12-05", "total": 18 }
  }
  ```
  Sin paginación: un día tiene decenas de entradas, no miles.

### `DELETE /asistencias/:id`

Para corregir un error (se registró al cliente equivocado).

- **Roles:** todos.
- Solo asistencias **de hoy**. Una de otro día → `409` `{ "error": "Conflict", "mensaje": "Solo se pueden quitar entradas de hoy", "codigo": "NO_ES_DE_HOY" }`. El historial no se reescribe.
- **`204`** sin cuerpo. **`404`** si no existe, es de otro gimnasio o el id no es UUID.
- Queda en la **bitácora**: `accion = BORRAR`, `entidad = asistencias`, `datos_antes` = la asistencia completa, `actor_id` = quien la quitó.

> Registrar una entrada **no** va a la bitácora: serían cientos de filas al día que solo repiten la tabla `asistencias`, que ya guarda quién y cuándo. Borrar sí, porque es lo que alguien podría usar para esconder algo.

## Reglas de seguridad

- Todo filtra por `req.auth.gimnasioId`; el `gimnasio_id` de la asistencia sale de la sesión, nunca de la URL ni del cuerpo.
- La migración aplica a `asistencias` lo mismo que a las demás tablas: RLS activo sin políticas para `anon` ni `authenticated` (ADR 0005).

## Casos de prueba

| # | Caso | Esperado |
|---|---|---|
| 1 | `POST /clientes` | El cliente nuevo trae `numero` = el siguiente del gimnasio |
| 2 | Dos gimnasios crean clientes | Cada uno lleva su propia numeración (`#1`, `#2`… en ambos) |
| 3 | `POST /clientes` con `numero` en el cuerpo, o `PATCH` con `numero` | `400` |
| 4 | Dos `POST /clientes` en paralelo (integración) | Números distintos y consecutivos |
| 5 | `GET /clientes?buscar=42` | El cliente `#42` primero, luego teléfonos que contienen `42` |
| 6 | `GET /clientes?buscar=%2342` (`#42`) | Solo el cliente `#42` |
| 7 | `POST /clientes/:id/asistencias` de un cliente activo | `201`, `estadoAlEntrar: ACTIVO` y `diasRestantes` |
| 8 | … de un cliente **vencido** | `201` (no bloquea), `estadoAlEntrar: VENCIDO`, `diasRestantes` negativo |
| 9 | … de un cliente sin membresía | `201`, `SIN_MEMBRESIA`, `membresia: null` |
| 10 | Segunda entrada el mismo día | `409` `YA_REGISTRADA` con la hora de la primera |
| 11 | Dos `POST` en paralelo del mismo cliente (integración) | Uno `201` y otro `409`; una sola fila |
| 12 | Entrada a las 23:30 hora de CDMX | `fecha` = ese día, no el siguiente |
| 13 | Cliente de otro gimnasio, bloqueado o id inválido | `404` |
| 14 | `GET /asistencias` | Solo las de hoy y de **su** gimnasio, la más reciente primero |
| 15 | `GET /asistencias?fecha=2026-12-01` | Las de ese día; con fecha futura o inválida, `400` |
| 16 | `DELETE /asistencias/:id` de hoy | `204`, se puede volver a registrar, y queda en la bitácora |
| 17 | `DELETE` de una de ayer | `409` `NO_ES_DE_HOY` |
| 18 | `DELETE` de otro gimnasio o id inválido | `404` |
| 19 | Cualquier endpoint sin token | `401` |

Los casos están en `api/tests/asistencias.test.ts` (unitarios) y en `api/tests/integration/asistencia.repository.test.ts` y `cliente.repository.test.ts` (contra Postgres: trigger, UNIQUE y carreras).

## Fuera del alcance

- La pantalla de recepción (spec 0024).
- QR y lector de códigos (después; usarán el `numero`).
- Reportes de asistencia (quién lleva días sin venir, horas pico): llegan cuando haya datos.
- Registro de salida.
