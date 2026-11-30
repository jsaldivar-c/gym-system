# 0013. Frontend: reporte de ingresos

- **Estado:** Implementada
- **Fecha:** 2026-11-29
- **Relacionado:** [Spec 0008](0008-api-reporte-ingresos.md), [Spec 0009](0009-web-base-login.md), [Brief: usuarios](../brief.md#3-usuarios)

## Objetivo

Que el dueño vea **cuánto entró** en un periodo sin abrir Postman: el total, cuánto fue en efectivo, tarjeta y transferencia, y día por día. Reemplaza el *"Próximamente"* de la pestaña **Ingresos**.

## Quién puede hacer qué

Solo `ADMIN` y `DUENO` (spec 0008). Recepción no ve la pestaña y en `/ingresos` ve *"Sin permiso"* (ya lo hace la spec 0009). La seguridad real sigue en la API (`403`).

## Ruta

`/ingresos?desde=AAAA-MM-DD&hasta=AAAA-MM-DD`

Como en la lista de clientes, **la URL es la fuente de verdad** del periodo: recargar, *Atrás* o compartir el enlace lo conservan. Sin parámetros, es **"Este mes"**: la API usa del día 1 del mes a hoy, en la zona del gimnasio.

## Elegir el periodo

| Atajo | `desde` – `hasta` |
|---|---|
| **Este mes** | Sin parámetros (la API decide) |
| **Hoy** | hoy – hoy |
| **Últimos 7 días** | hoy − 6 – hoy |
| **Mes pasado** | día 1 – último día del mes anterior |

"Hoy" es la fecha del **dispositivo**, que está en el gimnasio (la misma suposición que la spec 0011 usa para la hora del pago). Se calcula como texto `AAAA-MM-DD` con la fecha local, nunca con `toISOString()`, que da la fecha en UTC: a las 7 p. m. en Ciudad de México ya sería mañana.

Además, **Desde** y **Hasta** con `type="date"` y un botón **Ver** para un periodo a la medida. El atajo que coincide con la URL se marca con `aria-current`.

## Lo que se muestra

Pide `GET /reportes/ingresos` con el periodo de la URL.

1. **El periodo** que respondió la API: *"1 nov 2026 – 29 nov 2026"*. Se usa el de la respuesta, no el de la URL, porque es la API la que completa los valores por defecto.
2. **Total**, grande: *"$15,500.00"* y *"31 pagos"*.
3. **Por método**: las tres tarjetas (Efectivo, Tarjeta, Transferencia) con su total, sus pagos y qué porcentaje del total son (*"58 %"*). Con total en cero no se muestra el porcentaje.
4. **Por día**: una tabla con fecha, pagos y total, del día más reciente al más viejo (lo que el dueño quiere ver primero es hoy). Solo trae los días con cobros, como manda la API.
5. **Anulados**, si hubo: *"Anulados en el periodo: $500.00 (1 pago). No se suman al total."*

**Sin cobros en el periodo:** el total en *"$0.00"* y, en lugar de la tabla, *"No hubo cobros en este periodo."*

**El dinero llega como texto** (`"15500.00"`) y solo se formatea para mostrar. El porcentaje sí necesita dividir: se calcula con centavos enteros (`Math.round(Number(x) * 100)`) y se redondea a un entero. Es solo una etiqueta: el total nunca se suma en el navegador.

## Errores

| Situación | Se muestra |
|---|---|
| `400` con `detalles` (rango de más de 366 días, `hasta` antes de `desde`) | El mensaje de la API junto a las fechas, sin perder los atajos |
| Red o `5xx` | *"No pudimos cargar los ingresos."* + **Reintentar** |
| Fechas raras en la URL (`?desde=abc`) | Se ignoran, como en la lista: mejor "Este mes" que un error |

## Cómo se implementa

- `useQuery` con la llave `["ingresos", { desde, hasta }]` y `placeholderData: keepPreviousData`: al cambiar de periodo se sigue viendo el anterior, atenuado, sin parpadeo.
- Funciones puras en `src/ingresos/periodo.ts`: leer el periodo de la URL, la fecha local de hoy y los rangos de los atajos. Se prueban sin React, con un "hoy" fijo.
- **Al volver a la pestaña no se repite una petición que respondió 4xx** (`refetchOnWindowFocus: convieneRefrescarAlVolver`, para toda la app). Por defecto TanStack Query vuelve a pedir todo lo viejo al recuperar el foco; con un rango inválido eso repetía el mismo `400` y la pantalla parpadeaba en *"Cargando…"*. Es la misma regla que `convieneReintentar`: un 4xx no se arregla pidiendo otra vez.
- Un cobro (spec 0011) **no** invalida `["ingresos"]`: cuando el dueño abre la pantalla, TanStack Query vuelve a pedir los datos viejos al montarla, así que no hace falta.

## Casos de prueba

| # | Caso | Esperado |
|---|---|---|
| 1 | Abrir `/ingresos` | `GET /reportes/ingresos` sin parámetros; periodo, total y pagos |
| 2 | Por método | Los tres con total, pagos y porcentaje |
| 3 | Por día | Del más reciente al más viejo |
| 4 | Anulados | El aviso con monto y pagos; sin anulados, no aparece |
| 5 | Sin cobros | `$0.00`, *"No hubo cobros en este periodo."* y sin porcentajes |
| 6 | Atajo **Mes pasado** | La URL y la petición llevan el mes anterior completo |
| 7 | Desde/Hasta + **Ver** | La URL y la petición llevan esas fechas |
| 8 | `400` en `hasta` | El mensaje junto a las fechas |
| 9 | Error de red | Mensaje + **Reintentar** vuelve a pedir |
| 10 | URL con fechas inválidas | Se ignoran (petición sin parámetros) |
| 11 | `hoyLocal` | La fecha local del dispositivo, no la de UTC |
| 12 | Atajos | Rangos correctos, incluido enero → diciembre del año anterior |
| 13 | Volver a la pestaña tras un `4xx` | No se vuelve a pedir; tras un error de red o `5xx`, sí |

## Decisiones

- **Una tabla y no una gráfica**, por ahora. Una tabla se lee igual de bien en el celular y es accesible sin trabajo extra. La gráfica por día llega en otra spec, cuando haya datos reales para decidir qué conviene mostrar.
- **Sin exportar a Excel** todavía: llega con la exportación de datos (ADMIN).
