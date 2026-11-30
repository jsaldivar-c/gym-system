# 0014. Frontend: dashboard (Inicio)

- **Estado:** Implementada
- **Fecha:** 2026-11-29
- **Relacionado:** [Spec 0006](0006-api-estado-clientes.md), [Spec 0010](0010-web-lista-clientes.md), [Spec 0013](0013-web-ingresos.md), [Brief: pantallas](../brief.md#5-pantallas-del-mvp)

## Objetivo

Que quien abre el sistema por la mañana sepa **en dos segundos cómo está el gimnasio**: cuántos clientes están al corriente, a cuántos hay que avisarles que se les acaba la membresía y cuántos ya deben. Es la pantalla 1 del brief: *"tarjetas de activos, por vencer, vencidos e ingresos del mes. Cada número abre su lista filtrada."* Reemplaza el texto provisional de **Inicio**.

## Quién puede hacer qué

| Rol | Ve |
|---|---|
| `RECEPCION` | Las tarjetas de clientes |
| `ADMIN`, `DUENO` | Las tarjetas de clientes **y** los ingresos del mes |

El dinero se oculta a recepción igual que la pestaña **Ingresos** (spec 0009). La seguridad real sigue en la API: `GET /reportes/ingresos` responde `403` a recepción.

## Ruta: `/`

### Lo que se ve

1. **Saludo y fecha:** *"Hola, Ana"* y debajo *"domingo, 29 de noviembre"*, con la fecha del dispositivo (como "Hoy" en la spec 0013).
2. **Tarjetas de clientes**, una por estado, en el orden en que se atienden:

   | Tarjeta | Número | Pista | Enlace |
   |---|---|---|---|
   | 🔴 **Vencidos** | `12` | *"Ya deben su membresía"* | `/clientes?estado=VENCIDO` |
   | 🟡 **Por vencer** | `6` | *"Avísales antes de que venza"* | `/clientes?estado=POR_VENCER` |
   | 🟢 **Activos** | `85` | *"Al corriente"* | `/clientes?estado=ACTIVO` |
   | ⚪ **Sin membresía** | `3` | *"Registrados que nunca han pagado"* | `/clientes?estado=SIN_MEMBRESIA` |

   - **Toda la tarjeta es el enlace** (área grande, cómoda en el celular). Su nombre accesible dice el número y el estado: *"12 vencidos"*.
   - Los colores son los del semáforo (spec 0010), con el mismo "disco". **El color nunca va solo**: siempre la palabra y la pista.
   - Vencidos y Por vencer van primero porque son **los que piden una acción hoy**.
   - **Sin membresía** se incluye aunque el brief no la nombra: es la cuarta parte del semáforo y son clientes que se registraron y nunca pagaron (como un alta a la que le faltó el cobro).
3. **Total de clientes**, debajo: *"106 clientes en total · Ver todos"* → `/clientes`.
4. **Ingresos del mes** (solo `ADMIN` y `DUENO`): *"$15,500.00 · 31 pagos este mes"* con un enlace **Ver ingresos** → `/ingresos`.

### Estados de la pantalla

| Situación | Se muestra |
|---|---|
| Cargando | Cada tarjeta muestra *"…"* en lugar del número, y la sección se marca `aria-busy` |
| Un conteo falla (red o `5xx`) | *"No pudimos cargar los números."* + **Reintentar**, que vuelve a pedir **solo** lo que falló |
| Los ingresos fallan | La tarjeta de ingresos dice *"No pudimos cargar los ingresos."* + **Reintentar**. Las tarjetas de clientes no se afectan |
| Gimnasio sin clientes | Todo en `0` y, en vez del total, *"Aún no hay clientes."* + **Registrar cliente** → `/clientes/nuevo` |

## Cómo se implementa

### Los números: cuatro peticiones que ya existen, sin tocar la API

`GET /clientes?estado=VENCIDO&porPagina=1` ya responde `meta.total` = cuántos vencidos hay en total (spec 0006), aunque solo traiga un cliente. Se piden los cuatro estados **en paralelo** con `useQueries`, y el total es su suma (cada cliente tiene exactamente un estado).

**Por qué no un endpoint nuevo (`GET /reportes/resumen`) por ahora:** con los volúmenes de un gimnasio (cientos de clientes) cuatro peticiones pequeñas son instantáneas, y no hay código nuevo en la API que probar y mantener. Si algún día pesa, un endpoint que cuente los cuatro en una sola consulta (`GROUP BY estado`) lo reemplaza sin cambiar la pantalla: solo cambia la función que trae los números.

### La caché hace que los números se mantengan al día solos

- Las llaves son `["clientes", "conteo", estado]`. Como empiezan con `["clientes"]`, **el alta (spec 0012) y el cobro (spec 0011), que ya invalidan `["clientes"]`, también actualizan el dashboard**, sin escribir nada más.
- Los ingresos usan **la misma llave que la pantalla de Ingresos con "Este mes"**: `["ingresos", { desde: null, hasta: null }]`. Abrir Ingresos después del dashboard muestra los datos al instante, y al revés: es una sola entrada en la caché.

### Funciones puras

En `src/inicio/resumen.ts`, probadas sin React: el orden y los textos de las tarjetas, `contarEstado(n, estado)` (*"1 vencido"* / *"12 vencidos"*) y `fechaDeHoy(ahora)` (*"domingo, 29 de noviembre"*).

## Casos de prueba

| # | Caso | Esperado |
|---|---|---|
| 1 | Abrir `/` | Cuatro `GET /clientes?estado=…&porPagina=1`; cada tarjeta muestra su número, su palabra y su pista |
| 2 | Orden de las tarjetas | Vencidos, Por vencer, Activos, Sin membresía |
| 3 | Cada tarjeta enlaza a su lista | `href="/clientes?estado=VENCIDO"`, etc.; nombre accesible *"12 vencidos"* |
| 4 | Total | La suma de los cuatro: *"106 clientes en total"* con enlace a `/clientes` |
| 5 | Singular | *"1 vencido"*, *"1 cliente en total"* |
| 6 | Sin clientes | Todo en `0` y *"Aún no hay clientes."* con enlace a `/clientes/nuevo` |
| 7 | Un conteo falla | Mensaje + **Reintentar**; al reintentar solo se vuelve a pedir el que falló |
| 8 | `RECEPCION` | No ve ingresos y **no** se pide `GET /reportes/ingresos` |
| 9 | `DUENO` / `ADMIN` | Ve *"$15,500.00"* y *"31 pagos"*, con enlace a `/ingresos`; la petición va sin parámetros (este mes) |
| 10 | Los ingresos fallan | Su mensaje + **Reintentar**; las tarjetas de clientes siguen visibles |
| 11 | Caché compartida | Después de cargar el dashboard, la entrada `["ingresos", { desde: null, hasta: null }]` ya tiene los datos que usará Ingresos |
| 12 | Un alta o un cobro | Los conteos quedan invalidados (llaves bajo `["clientes"]`) |
| 13 | `fechaDeHoy` | La fecha local del dispositivo, en español |

## Decisiones

- **Sin lista de "a quién llamar hoy"** en el dashboard: la tarjeta *Por vencer* ya lleva a esa lista, y la ficha tiene el botón de WhatsApp. Si recepción la pide, llega en otra spec (necesitaría ordenar por días restantes en la API).
- **Sin gráficas** todavía, por la misma razón que en la spec 0013: primero datos reales, luego decidir qué conviene graficar.
- **Sin actualización automática cada X minutos.** Los números se refrescan al abrir la pantalla, al volver a la pestaña y después de un alta o un cobro, que es cuando cambian.
