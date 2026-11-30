# 0010. Frontend: lista de clientes con semáforo

- **Estado:** Implementada
- **Fecha:** 2026-11-28
- **Relacionado:** [Spec 0004](0004-api-clientes.md), [Spec 0006](0006-api-estado-clientes.md), [Spec 0009](0009-web-base-login.md), [Brief: pantallas](../brief.md#5-pantallas-del-mvp)

## Objetivo

La pantalla que recepción usa todo el día: **buscar a un cliente y ver en dos segundos si está al corriente**. También sirve para sacar la lista de *vencidos* y llamarles.

## Quién puede hacer qué

Los tres roles (`ADMIN`, `DUENO` y `RECEPCION`) ven la lista, igual que en la API.

## Ruta: `/clientes`

### Lo que se ve

| Pieza | Detalle |
|---|---|
| **Buscador** | Un campo *"Buscar por nombre o teléfono"*. Busca solo, 300 ms después de dejar de escribir (*debounce*): no hace falta un botón ni se manda una petición por cada tecla |
| **Filtro por estado** | *Todos · Activos · Por vencer · Vencidos · Sin membresía*. El actual se marca con `aria-current` |
| **Total** | *"137 clientes"* (o *"1 cliente"*), y cuenta solo lo que pasa los filtros |
| **Lista** | En tablet y escritorio, una **tabla** con *Cliente*, *Teléfono* y *Estado*. En el celular, **tarjetas**. Es el mismo HTML con distinto CSS |
| **Paginación** | *"Página 2 de 7"* con *Anterior* y *Siguiente*. 20 clientes por página |

### El badge del estado (semáforo)

| `estado` | Badge | Detalle (`diasRestantes`) |
|---|---|---|
| `ACTIVO` | 🟢 **Activo** | *"Vence en 20 días"* |
| `POR_VENCER` | 🟡 **Por vencer** | *"Vence hoy"*, *"Vence mañana"*, *"Vence en 3 días"* |
| `VENCIDO` | 🔴 **Vencido** | *"Venció ayer"*, *"Venció hace 5 días"* |
| `SIN_MEMBRESIA` | ⚪ **Sin membresía** | *"Nunca ha pagado"* |

- **El color nunca va solo**: siempre lo acompañan la palabra y el detalle. Así funciona para personas daltónicas y en una pantalla con reflejo.
- Solo aquí se usan `--estado-activo`, `--estado-por-vencer` y `--estado-vencido` (spec 0009).

### Formato

- **Nombre:** *"López García, Ana"*, porque la lista va ordenada por apellidos.
- **Teléfono:** *"(55) 1234-5678"*. La API guarda los 10 dígitos y la pantalla les da formato.

### Los filtros viven en la URL

`/clientes?buscar=lopez&estado=VENCIDO&pagina=2`

- **Recargar** la página o usar **Atrás** conserva la búsqueda.
- El dueño puede **mandar el enlace** de "los vencidos".
- Cambiar la búsqueda o el estado regresa a la página 1.
- Escribir en el buscador **no** llena el historial: se usa `replace`, no una entrada por cada tecla.
- Una URL con valores inválidos (`?estado=OTRO`, `?pagina=abc`, `?pagina=-1`) **no** rompe la pantalla: el valor inválido se ignora (sin filtro, página 1) y nunca llega un 400 de la API.

### Estados de la pantalla

| Situación | Se muestra |
|---|---|
| Primera carga | *"Cargando clientes…"* (`role="status"`) |
| Cambio de página o de filtro | Se **queda** la lista anterior, un poco atenuada, hasta que llega la nueva (sin parpadeo) |
| El gimnasio no tiene clientes | *"Aún no hay clientes registrados."* |
| La búsqueda o el filtro no encuentran nada | *"Nadie coincide con la búsqueda."* + **Quitar filtros** |
| Página más allá del final (`?pagina=99`) | *"Esta página ya no tiene clientes."* + **Ir a la página 1** |
| Error de red o 5xx | *"No pudimos cargar los clientes."* + **Reintentar** |
| 401 | Lo maneja la sesión (spec 0009): regresa al login |

### Ficha

Cada nombre es un enlace a `/clientes/:id`. La ficha llega en la siguiente spec: por ahora esa ruta muestra *"Próximamente"*.

## Cómo se implementa

- `useSearchParams` de React Router lee y escribe los filtros. **La URL es la fuente de verdad**: no hay un `useState` duplicado de los filtros, salvo el texto que se está escribiendo (para el *debounce*).
- `useQuery({ queryKey: ["clientes", filtros] })`: cada combinación de filtros tiene su propia entrada en la caché. Regresar a la página anterior es instantáneo.
- `placeholderData: keepPreviousData`: mientras llega la página nueva, se sigue mostrando la anterior.
- Funciones puras y probadas por separado: `leerFiltros(params)`, `formatearTelefono`, `textoEstado` y `nombreCompleto`.

## Casos de prueba

| # | Caso | Esperado |
|---|---|---|
| 1 | Abrir `/clientes` | Pide `GET /clientes?pagina=1&porPagina=20`; muestra nombres, teléfonos con formato y badges |
| 2 | Badge y detalle de cada estado | Según la tabla del semáforo, con singular y plural, *hoy*, *mañana* y *ayer* |
| 3 | Escribir en el buscador | Una sola petición con `buscar` al dejar de escribir; la URL cambia a `?buscar=…` |
| 4 | Elegir *Vencidos* | Pide `estado=VENCIDO`; la URL lo refleja; el filtro tiene `aria-current` |
| 5 | Abrir `/clientes?estado=VENCIDO&buscar=lop&pagina=2` | La petición lleva los tres; el buscador muestra *lop* |
| 6 | Valores inválidos en la URL | Se ignoran; la petición no los lleva |
| 7 | *Siguiente* / *Anterior* | Cambian `pagina`; en la primera página no hay *Anterior* y en la última no hay *Siguiente* |
| 8 | Cambiar el filtro estando en la página 3 | Regresa a la página 1 |
| 9 | Total | *"1 cliente"* / *"137 clientes"* |
| 10 | Sin clientes | *"Aún no hay clientes registrados."* |
| 11 | Sin resultados con filtros | *"Nadie coincide…"*; **Quitar filtros** limpia la URL |
| 12 | Página más allá del final | *"Esta página ya no tiene clientes."* con enlace a la página 1 |
| 13 | Error del servidor | Mensaje + **Reintentar**, que vuelve a pedir |
| 14 | El nombre enlaza a la ficha | `href="/clientes/<id>"` |
| 15 | `formatearTelefono` | `5512345678` → `(55) 1234-5678`; un valor raro se muestra tal cual |

## Decisiones

- **Sin botón de WhatsApp en la lista.** Va en la ficha (spec siguiente), donde se ve el contexto antes de escribirle a alguien.
- **Sin ordenar por columna.** La API ordena por apellidos; ordenar por *días restantes* llegará si recepción lo pide (el filtro *Por vencer* ya cubre el caso principal).
- **20 por página**, sin selector: menos decisiones en pantalla.
