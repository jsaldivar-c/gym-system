# 0012. Frontend: alta de cliente

- **Estado:** Implementada
- **Fecha:** 2026-11-29
- **Relacionado:** [Spec 0004](0004-api-clientes.md), [Spec 0010](0010-web-lista-clientes.md), [Spec 0011](0011-web-ficha-cobro.md), [Brief: alta rápida](../brief.md#5-pantallas-del-mvp)

## Objetivo

Que recepción inscriba a una persona nueva desde la app, sin SQL ni Postman. El brief pide un **alta rápida**: lo mínimo para registrarla y cobrarle en el mismo momento, en el mostrador.

El flujo queda: **Nuevo cliente → nombre y teléfono → Registrar → Confirmar cobro**. El alta lleva directo al cobro de la spec 0011, así que no hace falta otro formulario de pago.

## Quién puede hacer qué

Los tres roles dan de alta clientes (spec 0004).

## Rutas

| Ruta | Qué muestra |
|---|---|
| `/clientes/nuevo` | El formulario de alta |

Se entra con el botón **Nuevo cliente** de la lista (`/clientes`).

## El formulario

### Siempre visibles (obligatorios)

| Campo | Detalle |
|---|---|
| **Nombre(s)** | Hasta 80 caracteres |
| **Apellidos** | Hasta 80 caracteres |
| **Teléfono** | Teclado de teléfono en el celular (`type="tel"`). Acepta cualquier formato común: `(55) 1234-5678`, `55 1234 5678`, `+52…`. La API lo normaliza a 10 dígitos |

### "Más datos (opcional)", plegados

Para que el alta rápida se vea rápida, los opcionales van en un `<details>` cerrado:

| Campo | Detalle |
|---|---|
| **Email** | `type="email"`, hasta 254 caracteres |
| **Fecha de nacimiento** | `type="date"` (texto `YYYY-MM-DD`, sin zona horaria) |
| **Contacto de emergencia** | Nombre, parentesco y teléfono |
| **Notas** | Hasta 500 caracteres. Junto al campo: *"No anotes datos de salud (lesiones, enfermedades)."* (spec 0004: la fase 1 no tiene el consentimiento que la ley pide para eso) |

**No** se pide la fecha de inscripción: la API pone "hoy" en la zona horaria del gimnasio. Capturar clientes viejos de la libreta llega con la importación de datos.

### Lo que se manda

`POST /clientes` con `nombres`, `apellidos` y `telefono`, más **solo** los opcionales que tengan texto (sin espacios al inicio ni al final). `contactoEmergencia` solo va si al menos uno de sus tres campos tiene texto.

### Validación en el navegador

Antes de mandar, solo se revisa que los tres obligatorios no estén vacíos: *"Escribe el nombre"*, *"Escribe los apellidos"*, *"Escribe el teléfono"*. Todo lo demás (formato del teléfono, del email, fechas) lo valida la API, que es la fuente de verdad. Así las reglas viven en un solo lugar.

Se usa `noValidate` en el `<form>`: los mensajes los pone la app, en español y junto a cada campo, no las burbujas del navegador.

### Al registrar

- Mientras se envía, el botón dice *"Registrando…"* y está deshabilitado. **Nunca se crea dos veces por un doble clic.**
- **Si sale bien (`201`):**
  - Se **invalida** `["clientes"]` en la caché, para que la lista lo incluya.
  - Lleva a `/clientes/<id>/cobrar` (con `replace`: *Atrás* no reabre el alta) y muestra *"Cliente registrado. Ahora cobra su primera membresía."* (`role="status"`).
  - Si recepción no quiere cobrar ahora, **Cancelar** del cobro lleva a la ficha. El cliente ya existe, *Sin membresía*.
- **Si falla:**

| Respuesta | Se muestra |
|---|---|
| `400` con `detalles` | Cada mensaje junto a su campo. `contactoEmergencia.telefono` va junto al teléfono del contacto. Si el error es de un campo plegado, el `<details>` se abre |
| `409` | *"Ya hay un cliente con ese teléfono."* + enlace **Ver su ficha** (`/clientes/<clienteId>`), para no crear un duplicado |
| Red o `5xx` | *"No pudimos registrar al cliente. Revisa tu conexión e inténtalo de nuevo."* |

  En todos los casos el formulario conserva lo capturado.

- **Cancelar** regresa a la lista sin mandar nada.

## Cómo se implementa

- Página `AltaCliente` con `useMutation` (el mismo patrón que el cobro).
- Una función pura `armarCuerpo(campos)` arma el `POST`: limpia espacios y quita vacíos. Se prueba sin React.
- La ruta `clientes/nuevo` va junto a `clientes/:id`. React Router prefiere el segmento fijo (`nuevo`) sobre el dinámico (`:id`), así que no se confunden.
- La ficha lee `location.state.creado` para mostrar el aviso de "Cliente registrado".

## Casos de prueba

| # | Caso | Esperado |
|---|---|---|
| 1 | La lista tiene **Nuevo cliente** | Lleva a `/clientes/nuevo` |
| 2 | Abrir el alta | Nombre, apellidos y teléfono visibles; los opcionales plegados |
| 3 | Registrar vacío | Los tres mensajes de obligatorio y ningún `POST` |
| 4 | Registrar con solo obligatorios | `POST` con `nombres`, `apellidos`, `telefono`, sin opcionales vacíos |
| 5 | Con opcionales | Manda email, fecha, notas y `contactoEmergencia` con lo capturado, sin espacios de más |
| 6 | Éxito | Va a `/clientes/<id>/cobrar`, muestra el aviso y vuelve a pedir la lista |
| 7 | Doble clic | Un solo `POST` |
| 8 | `400` en `telefono` | El mensaje junto a *Teléfono* |
| 9 | `400` en `contactoEmergencia.telefono` | Abre "Más datos" y muestra el mensaje junto al teléfono del contacto |
| 10 | `409` | Mensaje y enlace a la ficha existente; conserva lo capturado |
| 11 | Error de red | Mensaje genérico; conserva lo capturado |
| 12 | Cancelar | Regresa a `/clientes` sin `POST` |
| 13 | `armarCuerpo` | Limpia espacios, quita vacíos y omite `contactoEmergencia` vacío |

## Decisiones

- **El plan y el pago no van en el mismo formulario**, aunque el brief lo sugiere. Se reusa el cobro de la spec 0011, que ya está probado, y la API sigue con dos pasos claros (crear cliente, crear membresía). Para recepción son dos pantallas seguidas sin buscar nada: el efecto es el mismo.
- **Sin editar datos** todavía: llega en otra spec, con `PATCH /clientes/:id`.
