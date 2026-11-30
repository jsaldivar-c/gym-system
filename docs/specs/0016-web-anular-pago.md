# 0016. Frontend: anular un pago

- **Estado:** Implementada
- **Fecha:** 2026-11-29
- **Relacionado:** [Spec 0007](0007-api-anular-pagos.md) (`POST /pagos/:id/anulacion`), [Spec 0011](0011-web-ficha-cobro.md), [Spec 0013](0013-web-ingresos.md)

## Objetivo

Corregir un cobro equivocado desde la ficha (duplicado, plan o cliente equivocado, cobro de prueba) **sin borrar nada**: el pago queda tachado, con quién lo anuló y por qué. La API ya existe (spec 0007); falta el botón.

## Quién puede hacer qué

| | `ADMIN` | `DUENO` | `RECEPCION` |
|---|:-:|:-:|:-:|
| Ve **Anular** junto a cada pago válido | ✅ | ✅ | ❌ |

Los roles viven en una constante (`ROLES_ANULAR`), como `ROLES_INGRESOS`. Ocultar el botón es comodidad: la seguridad real es el `403` de la API.

## En la ficha

En el historial, cada pago **válido** muestra un botón **Anular** (para los roles de arriba). Al tocarlo, debajo de ese pago se abre un formulario pequeño:

- **Motivo** (obligatorio, hasta 200 caracteres), con un ejemplo: *"Cobro duplicado, plan equivocado…"*.
- Un aviso: *"El pago queda tachado en el historial y deja de contar en los ingresos. No se puede deshacer."*
- **Anular pago** y **Cancelar**.

Solo un pago a la vez puede tener el formulario abierto. Al abrirlo, el foco va al campo *Motivo*.

### Validación en el navegador

Si el motivo está vacío (o solo tiene espacios): *"Escribe el motivo"*, sin mandar nada.

### Al anular

- Mientras se envía: *"Anulando…"*, deshabilitado. Un doble clic no manda dos peticiones.
- **`200`:** la API responde la **membresía** ya actualizada. Se reemplaza en la caché del historial (`["membresias", clienteId]`) sin volver a pedirlo, así que el pago aparece tachado al instante con *"Anulado: <motivo>"*. Además se invalidan:
  - `["cliente", id]`: el semáforo puede cambiar (si era el único pago válido, la membresía deja de contar);
  - `["clientes"]`: la lista y el dashboard;
  - `["ingresos"]`: el reporte y la tarjeta del dashboard.

  Se muestra *"Pago anulado."* (`role="status"`).
- **Si falla** (el formulario sigue abierto con el motivo escrito):

| Respuesta | Se muestra |
|---|---|
| `400` con `detalles` | El mensaje junto a *Motivo* |
| `409` | *"Este pago ya estaba anulado."* y se vuelve a pedir el historial |
| `403` | *"No tienes permiso para anular pagos."* |
| `404` | *"Este pago ya no existe."* |
| Red o `5xx` | *"No pudimos anular el pago. Revisa tu conexión e inténtalo de nuevo."* |

## Cómo se implementa

- Componente `AnularPago` (el botón y su formulario), dentro de `TarjetaMembresia` de la ficha.
- `useMutation` con `api.post<Membresia>(`/pagos/:id/anulacion`, { motivo })`.
- `queryClient.setQueryData(["membresias", clienteId], …)` reemplaza la membresía por `id`.

## Casos de prueba

| # | Caso | Esperado |
|---|---|---|
| 1 | `RECEPCION` | No ve **Anular** |
| 2 | `DUENO` y `ADMIN` | Ven **Anular** en los pagos válidos, no en los anulados |
| 3 | Anular con motivo vacío | *"Escribe el motivo"* y ningún `POST` |
| 4 | Anular con motivo | `POST /pagos/<id>/anulacion` con `{ motivo }` sin espacios de más |
| 5 | Éxito | El pago sale tachado con su motivo, *"Pago anulado."*, el formulario se cierra y se vuelven a pedir la ficha y los ingresos |
| 6 | `409` | Mensaje y se vuelve a pedir el historial |
| 7 | Error de red | Mensaje genérico; conserva el motivo |
| 8 | Cancelar | Cierra el formulario sin `POST` |
| 9 | Doble clic | Un solo `POST` |

## Decisiones

- **Formulario en línea, no una página ni un modal.** El motivo es una línea de texto y el contexto (qué pago, de qué membresía) queda a la vista justo arriba. Un modal accesible es más código (foco atrapado, `Esc`) por poco beneficio.
- **Sin "desanular"** (spec 0007): si fue un error, se cobra de nuevo.
