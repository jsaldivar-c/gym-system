# 0024. Frontend: entradas (check-in en recepción)

- **Estado:** Implementada
- **Fecha:** 2026-12-06
- **Relacionado:** [Spec 0023](0023-api-asistencias.md) (API de asistencias y número de cliente), [Spec 0010](0010-web-lista-clientes.md) (buscador), [Spec 0011](0011-web-ficha-cobro.md) (cobro)

## Objetivo

La pantalla que reemplaza la revisión de la tarjeta de papel. Hoy el cliente deja su tarjeta y *a veces* alguien revisa la fecha. Con esta pantalla, recepción:

1. Escribe el nombre o el número del cliente (`42`).
2. Registra su entrada con **un clic o Enter**.
3. **En ese momento** ve si está al corriente, por vencer o vencido, y puede cobrar ahí mismo.

En hora pico entran 15–20 personas por hora (una cada 3–4 minutos): registrar a alguien debe tomar **menos de 5 segundos** y dejar la pantalla lista para el siguiente.

## Quién puede usarla

Los tres roles (`RECEPCION`, `ADMIN`, `DUENO`), igual que la API.

## Ruta y menú

- Ruta **`/entradas`**.
- En la barra lateral, **"Entradas"**, justo después de *Inicio*, con un ícono nuevo (una puerta con flecha). Es la pantalla que recepción tendrá abierta todo el día.

## La pantalla

```
┌──────────────────────────────────────────────┐
│ Entradas                       18 hoy        │
│ ┌──────────────────────────────────────────┐ │
│ │ 🔍 Nombre o número del cliente           │ │  ← con el cursor ya puesto
│ └──────────────────────────────────────────┘ │
│   Ana López García  #42  ● Por vencer  [Registrar entrada] │
│   Ana Ruiz          #7   ● Activo      [Registrar entrada] │
│                                              │
│ ┌─ Resultado ─────────────────────────────┐ │
│ │ ✓ Ana López García #42                  │ │
│ │   Por vencer: vence en 4 días (9 dic)   │ │
│ └─────────────────────────────────────────┘ │
│                                              │
│ Entradas de hoy                              │
│ 7:32 a.m.  Luis Ruiz #7   ● Vencido   Quitar │
│ 7:15 a.m.  Ana López #42  ● Por vencer Quitar│
└──────────────────────────────────────────────┘
```

### 1. Buscador

- Un solo campo: *"Nombre o número del cliente"*, con el **foco puesto** al abrir la pantalla.
- Busca solo 300 ms después de dejar de escribir, con el mismo `GET /clientes?buscar=…` de la lista (spec 0010), pero con `porPagina=5`. Si alguien escribe un número, la API pone a ese cliente primero (spec 0023).
- Cada resultado muestra **nombre completo**, **número** (`#42`), el **badge** del semáforo y el botón **Registrar entrada**.
- **Enter** registra al **primer** resultado. Con `#42` o un número exacto, ese primero es el cliente correcto. Así recepción puede trabajar sin mouse: escribe `42` y da Enter.
  - Si Enter llega antes de que termine la búsqueda, se busca en ese momento (sin esperar los 300 ms) y luego se registra al primero.
  - Sin resultados, Enter no hace nada.
- Sin resultados: *"No encontramos a nadie con «xyz». ¿Es nuevo?"* con un enlace a **Nuevo cliente** (`/clientes/nuevo`).
- Los clientes bloqueados no aparecen (la API ya no los manda).

### 2. Resultado del registro

Aparece debajo del buscador (`role="status"`, para que un lector de pantalla lo anuncie) y se queda hasta el siguiente registro. Después de cada registro, **el buscador se limpia y recupera el foco**: queda listo para la siguiente persona.

| Respuesta de la API | Qué se muestra | Color |
|---|---|---|
| `201`, `ACTIVO` | *"Ana López García #42 · Activo: vence el 30 dic (en 24 días)"* | Verde |
| `201`, `POR_VENCER` | *"… Por vencer: vence el 9 dic (en 4 días)"*, y *"vence hoy"* con 0 días | Ámbar |
| `201`, `VENCIDO` | *"… **Vencido**: venció el 3 dic (hace 3 días)"* + botón **Cobrar ahora** | Rojo |
| `201`, `SIN_MEMBRESIA` | *"… Sin membresía: todavía no ha pagado"* + botón **Cobrar ahora** | Gris |
| `409 YA_REGISTRADA` | *"Ana López García ya registró su entrada hoy a las 7:15 a.m."* | Neutro |
| `404` | *"Este cliente ya no está disponible (pudo haber sido bloqueado)."* | Error |
| Red o `5xx` | *"No pudimos registrar la entrada. Revisa tu conexión e inténtalo de nuevo."* **No** se limpia el buscador | Error |

- **Cobrar ahora** lleva a `/clientes/:id/cobrar` (el cobro de la spec 0011). La entrada **ya quedó registrada**: el vencido entra igual, como decidió el dueño, y recepción decide si cobra.
- El color nunca va solo: siempre lo acompañan el texto y el ícono del badge (accesibilidad para quien no distingue colores).
- Mientras se registra, el botón dice *"Registrando…"* y está deshabilitado. **Un doble clic o un doble Enter manda un solo `POST`.** Si aun así llegaran dos, la API responde `409` y se muestra el aviso de "ya registró".

### 3. Entradas de hoy

- `GET /asistencias` (sin `fecha`: la API usa hoy en la zona del gimnasio).
- Título con el total: *"Entradas de hoy · 18"*. También aparece arriba a la derecha (*"18 hoy"*).
- Cada fila: **hora** (*"7:15 a.m."*, en la hora del dispositivo), **nombre** (enlace a la ficha), **número** y el **badge del estado con que entró** (`estadoAlEntrar`). Ese badge **no cambia** si el cliente paga después: es la foto del momento (spec 0023).
- La más reciente arriba, como la manda la API.
- Sin entradas: *"Todavía no entra nadie hoy."*
- **Se actualiza sola** cada 60 segundos y al volver a la pestaña. En el gimnasio puede haber una computadora y una tablet registrando a la vez; así las dos ven la misma lista sin recargar.
- Después de registrar o quitar, se vuelve a pedir en ese momento (`invalidateQueries`).

### 4. Quitar una entrada

Para corregir un error (se registró al cliente equivocado).

- Botón **Quitar** en cada fila. Al darle clic, la fila pregunta ahí mismo: *"¿Quitar la entrada de Ana López?"* con **Sí, quitar** y **No**. Sin ventana modal, igual que en el resto de la app.
- **Sí, quitar** → `DELETE /asistencias/:id`. Al terminar: *"Se quitó la entrada de Ana López."* y la lista se actualiza.
- `409 NO_ES_DE_HOY` (pasó la medianoche con la pantalla abierta): *"Solo se pueden quitar entradas de hoy."* y se vuelve a pedir la lista, que ya será la del nuevo día.
- `404` (alguien más ya la quitó desde otro dispositivo): se vuelve a pedir la lista, sin mensaje de error.
- Red o `5xx`: *"No pudimos quitar la entrada. Inténtalo de nuevo."*

## El número de cliente en el resto de la app

Para que recepción lo anote en la tarjeta de papel:

- **Ficha** (spec 0011): junto al nombre, *"#42"*.
- **Lista de clientes** (spec 0010): junto al nombre de cada cliente.
- **Alta de cliente** (spec 0012): el aviso de éxito dice *"Cliente registrado: Ana López García, número #42. Anótalo en su tarjeta."*
- El tipo `Cliente` del frontend gana `numero: number`.
- El buscador de la lista cambia su texto de ayuda a *"Nombre, teléfono o número"*.

## Formato

- **Número:** siempre con `#` adelante (`#42`), con números tabulares para que se alineen en la lista.
- **Hora** de la entrada (un instante UTC): *"7:15 a.m."* en la hora del dispositivo, la del gimnasio (igual que la fecha de pago, spec 0011).
- **Fechas de calendario** (`fechaFin`): *"9 dic"*, sin pasar por la zona horaria del navegador (ya existe en `clientes/formato.ts`).
- **Días:** *"en 1 día"*, *"en 4 días"*, *"vence hoy"*, *"hace 1 día"*, *"hace 3 días"*.

## Celular y tablet

- Funciona a 375 px de ancho: el botón **Registrar entrada** baja debajo del nombre y ocupa todo el ancho (fácil de tocar, mínimo 44 px de alto).
- En pantallas táctiles el teclado numérico **no** se fuerza: el mismo campo sirve para nombres.
- Se probará en el *preview* de Vercel desde un celular real.

## Cómo se implementa

- Página `paginas/Entradas.tsx` y su `Entradas.module.css`, con las piezas en archivos propios: `BuscadorEntrada`, `ResultadoEntrada` y `ListaEntradas`.
- Lógica sin React en `asistencias/` (como `clientes/` o `ingresos/`): los tipos (`Asistencia`, `AsistenciaRegistrada`) y una función pura `describirEntrada(resultado)` que devuelve el texto, el tono y si lleva **Cobrar ahora**. Se prueba sola, sin pantalla.
- `useQuery(["asistencias", "hoy"])` con `refetchInterval: 60_000`.
- `useMutation` para registrar y para quitar; en `onSettled`, `invalidateQueries(["asistencias"])`.
- El candado contra doble clic es el `isPending` de la mutación, más una bandera síncrona (`useRef`) para el Enter repetido, que puede llegar antes de que React vuelva a pintar.
- El `ApiClient` gana `delete(ruta)`. Las demás llamadas ya existen.
- El `409` de la API trae `codigo` y `registradaEn`: el `ApiError` del cliente debe dejar leer esos campos extra.

> **Analogía con LitElement:** cada pieza (`ListaEntradas`, `ResultadoEntrada`…) es como un componente hijo con sus propiedades. La diferencia es que aquí los datos del servidor no viajan por propiedades de arriba abajo: cada pieza los pide a la caché de TanStack Query con la misma llave (`["asistencias", "hoy"]`), y cuando una mutación invalida esa llave, **todas** se actualizan. Sería como un controlador reactivo compartido en Lit.

## Casos de prueba

| # | Caso | Esperado |
|---|---|---|
| 1 | Abrir `/entradas` | El buscador tiene el foco; se ve la lista de hoy con su total |
| 2 | Menú | "Entradas" aparece después de Inicio para los tres roles |
| 3 | Escribir `ana` | `GET /clientes?buscar=ana&porPagina=5`; resultados con nombre, `#número`, badge y **Registrar entrada** |
| 4 | Clic en **Registrar entrada** | `POST /clientes/:id/asistencias`; resultado en verde; buscador vacío y con foco |
| 5 | Escribir `42` y Enter | Registra al primer resultado |
| 6 | Enter antes de que termine la búsqueda | Busca en ese momento y registra al primero |
| 7 | Cliente por vencer | Ámbar, *"vence el … (en N días)"*; con 0 días, *"vence hoy"* |
| 8 | Cliente vencido | Rojo, *"venció el … (hace N días)"* y **Cobrar ahora** → `/clientes/:id/cobrar` |
| 9 | Sin membresía | *"Sin membresía"* y **Cobrar ahora** |
| 10 | `409 YA_REGISTRADA` | *"… ya registró su entrada hoy a las 7:15 a.m."*; sin duplicar en la lista |
| 11 | Doble clic o doble Enter | Un solo `POST` |
| 12 | Error de red al registrar | Mensaje genérico; el buscador conserva lo escrito |
| 13 | Sin resultados | Mensaje y enlace a **Nuevo cliente** |
| 14 | Lista de hoy | Hora, nombre (enlace), `#número` y badge de `estadoAlEntrar`; la más reciente arriba |
| 15 | Lista vacía | *"Todavía no entra nadie hoy."* |
| 16 | Después de registrar | La lista se vuelve a pedir y el total sube |
| 17 | **Quitar** → **No** | No manda nada |
| 18 | **Quitar** → **Sí, quitar** | `DELETE /asistencias/:id`; mensaje y lista actualizada |
| 19 | Quitar con `409 NO_ES_DE_HOY` | Mensaje y vuelve a pedir la lista |
| 20 | Quitar con `404` | Vuelve a pedir la lista sin mostrar error |
| 21 | `describirEntrada` | Texto, tono y **Cobrar ahora** correctos para los 4 estados, singular/plural y 0 días |
| 22 | Ficha, lista y alta | Muestran `#número`; el alta dice *"Anótalo en su tarjeta"* |

## Fuera del alcance

- **QR** y lector de códigos: llegan después y usarán el mismo `numero`.
- **Ver entradas de otros días** (la API ya acepta `?fecha=`): cuando alguien lo pida.
- Un **KPI de "Entradas hoy"** en Inicio y reportes de asistencia (horas pico, quién lleva días sin venir): cuando haya datos.
- **Modo kiosko** (que el cliente se registre solo en una tablet): requiere pensar en seguridad aparte.
- Imprimir la tarjeta con el número.

## Decisiones

- **Enter registra al primero** en vez de pedir que se elija siempre con el mouse: en hora pico ahorra un paso por persona, y con el número del cliente el primero es siempre el correcto. Con un nombre ambiguo ("Ana"), la persona ve la lista antes de dar Enter.
- **El resultado se queda en pantalla** hasta el siguiente registro (no desaparece a los 3 segundos): recepción puede estar atendiendo y voltear después a ver el color.
- **Sin sonido** por ahora. Es fácil de agregar si el dueño lo pide (por ejemplo, un tono distinto para vencidos).
