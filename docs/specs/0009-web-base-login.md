# 0009. Frontend: base, inicio de sesión y estructura

- **Estado:** Implementada
- **Fecha:** 2026-11-28
- **Relacionado:** [ADR 0002](../adr/0002-react-vite-sobre-nextjs.md), [ADR 0005](../adr/0005-autenticacion-y-seguridad.md), [Spec 0002](0002-api-autenticacion.md), [Brief: pantallas](../brief.md#5-pantallas-del-mvp)

## Objetivo

Crear `web/` y dejar listo el **esqueleto** sobre el que se construirán las pantallas del MVP:

1. El staff **inicia sesión** con su correo y contraseña (Supabase Auth).
2. La app pide su perfil a la API (`GET /me`) y muestra **quién es, de qué gimnasio y con qué rol**.
3. Una **estructura** con cabecera y navegación. Las rutas privadas no se ven sin sesión, y *Ingresos* solo aparece para `ADMIN` y `DUENO`.
4. **Cerrar sesión.**

Las pantallas de clientes, cobro e ingresos llegan en las specs siguientes. Aquí solo son marcadores ("Próximamente").

## Stack de `web/`

| Pieza | Elección | Por qué |
|---|---|---|
| Proyecto | Vite + React 19 + TypeScript | [ADR 0002](../adr/0002-react-vite-sobre-nextjs.md) |
| Rutas | React Router (modo librería: `<BrowserRouter>` y `<Routes>`) | Es el más usado y el más parecido a lo que enseña el curso |
| Datos del servidor | TanStack Query | Caché, reintentos y estados de carga sin reinventarlos con `useEffect` |
| Login | `@supabase/supabase-js` | Supabase guarda y **renueva** el token solo |
| Estilos | CSS Modules + variables CSS (tokens) | Estilos con alcance por componente, como `static styles` en LitElement, sin aprender otro lenguaje |
| Fuentes | `@fontsource` (archivos propios, no Google Fonts) | No avisamos a terceros cada vez que alguien abre la app |
| Tests | Vitest + Testing Library + jsdom | Los mismos que la API; se prueba lo que **ve y hace el usuario** |

## Variables de entorno (`web/.env`)

| Variable | Ejemplo | Notas |
|---|---|---|
| `VITE_SUPABASE_URL` | `https://xyz.supabase.co` | Pública |
| `VITE_SUPABASE_ANON_KEY` | `sb_publishable_…` | **Pública** a propósito: RLS bloquea todo para `anon` ([ADR 0005](../adr/0005-autenticacion-y-seguridad.md)) |
| `VITE_API_URL` | `http://localhost:3000` | La API |

> ⚠️ Todo lo que empieza con `VITE_` **termina dentro del JavaScript que descarga el navegador**. Nunca va aquí la `service_role key` ni la `DATABASE_URL`.

Si falta alguna, la app muestra un mensaje claro en lugar de una pantalla en blanco.

## Flujo de sesión

```
Abrir la app ──▶ ¿hay sesión de Supabase?
   no ──▶ /login
   sí ──▶ GET /me con Authorization: Bearer <token>
            200 ──▶ estructura con el perfil
            401 ──▶ cerrar sesión ──▶ /login
            403 ──▶ "Tu usuario no tiene acceso a este gimnasio" + botón Cerrar sesión
            red/5xx ──▶ "No pudimos conectar con el servidor" + botón Reintentar
```

- El token **nunca** se guarda a mano (ni en `localStorage` propio, ni en el estado de React, ni en la URL). Se le pide a Supabase justo antes de cada petición, y Supabase lo renueva cuando está por vencer.
- El perfil vive en la caché de TanStack Query con la llave `["me"]`. Al cerrar sesión **se borra toda la caché**, para que el siguiente usuario de la misma tablet no vea datos del anterior.
- Si el usuario entra a una ruta privada sin sesión, después del login regresa a esa ruta.

## Pantallas

### `/login`

- Campos: **Correo** (`type=email`, `autocomplete=username`) y **Contraseña** (`autocomplete=current-password`). Botón **Entrar**.
- Mientras se envía: el botón dice "Entrando…" y está deshabilitado (evita el doble envío).
- Credenciales incorrectas → *"Correo o contraseña incorrectos."* El mismo mensaje en todos los casos: no revelamos si el correo existe.
- Error de red → *"No pudimos conectar. Revisa tu internet e inténtalo de nuevo."*
- Los errores se anuncian a los lectores de pantalla (`role="alert"`).
- Con sesión activa, `/login` redirige a `/`.

### Estructura (rutas privadas)

- **Cabecera:** nombre del gimnasio, nombre del usuario, su rol (*Administración*, *Dueño*, *Recepción*) y **Cerrar sesión**.
- **Navegación:** *Inicio* (`/`), *Clientes* (`/clientes`) e *Ingresos* (`/ingresos`, solo `ADMIN` y `DUENO`). La sección actual se marca con `aria-current="page"`.
- `/ingresos` con rol `RECEPCION` (escribiendo la URL a mano) → *"No tienes permiso para ver esta sección."* La API también responde 403: el frontend **solo oculta**, la seguridad real está en la API.
- Ruta desconocida → *"Esta página no existe"* con un enlace a Inicio.

## Cómo se implementa

Igual que `createApp(deps)` en la API, la app recibe sus dependencias desde fuera:

```tsx
<App auth={authSupabase} api={apiReal} />   // main.tsx
<App auth={authFalso} api={apiFalsa} />     // tests
```

- **`AuthClient`**: una interfaz pequeña (`obtenerToken`, `alCambiar`, `entrar`, `salir`). La implementación real envuelve a Supabase y los tests usan una falsa. **Ningún componente importa Supabase directamente.**
- **`ApiClient`**: hace `fetch` a `VITE_API_URL`, agrega el token y convierte las respuestas que no son 2xx en un `ApiError` con su `status`.
- **`SesionProvider`**: un Context que expone `{ estado, perfil, salir }`. `estado` es `"cargando" | "sin-sesion" | "con-perfil" | "sin-acceso" | "error"`.

## Diseño

- **Tipografía:** *Barlow Condensed* para títulos y la marca (la letra de los letreros y marcadores de gimnasio) y *Atkinson Hyperlegible* para el texto (hecha para leerse rápido, incluso de lejos o con poca vista).
- **Color:** un gris azulado de "piso de hule" (`#1D2731`) para la cabecera, fondo aluminio claro y un azul de disco olímpico (`#2447A8`) como acento. **Verde, ámbar y rojo quedan reservados para el semáforo**: ningún botón ni adorno los usa, así nunca se confunden con un estado.
- **Firma:** una franja con el **moleteado** de una barra olímpica (la textura rayada del agarre) bajo la cabecera y en el panel del login.
- Funciona en celular, tablet y escritorio. El foco del teclado siempre es visible y se respeta `prefers-reduced-motion`.

## Casos de prueba

| # | Caso | Esperado |
|---|---|---|
| 1 | Sin sesión, abrir `/` | Se muestra el login |
| 2 | Login correcto | Llama a `entrar` con correo y contraseña; aparece la estructura con el nombre del gimnasio y del usuario |
| 3 | Credenciales incorrectas | *"Correo o contraseña incorrectos."* con `role="alert"`; sigue en el login |
| 4 | Error de red al entrar | Mensaje de conexión |
| 5 | Mientras entra | Botón deshabilitado con "Entrando…" |
| 6 | Con sesión, `GET /me` 200 | Estructura con el perfil; la petición lleva `Authorization: Bearer <token>` |
| 7 | `GET /me` 401 | Cierra la sesión y muestra el login |
| 8 | `GET /me` 403 | *"Tu usuario no tiene acceso…"* con Cerrar sesión |
| 9 | `GET /me` falla por red | Mensaje y botón Reintentar, que vuelve a pedir el perfil |
| 10 | `RECEPCION` | No ve *Ingresos* en la navegación; en `/ingresos` ve *"No tienes permiso…"* |
| 11 | `DUENO` y `ADMIN` | Ven *Ingresos* |
| 12 | Cerrar sesión | Llama a `salir`, borra la caché y muestra el login |
| 13 | Sin sesión, abrir `/clientes` y entrar | Termina en `/clientes` |
| 14 | Con sesión, abrir `/login` | Redirige a `/` |
| 15 | Ruta desconocida | *"Esta página no existe"* |
| 16 | `ApiClient` | Usa la URL base, agrega el token y lanza `ApiError` con el `status` en las respuestas que no son 2xx |
| 17 | Falta una variable de entorno | `leerConfig` lanza un error que nombra la variable |

## CI

Un job nuevo, **"Web · tipos, tests y build"**, que corre `npm ci`, `lint`, `typecheck`, `test` y `build` dentro de `web/`. El job de la API **no cambia de nombre** (es el check requerido).

## Decisiones

- **Sin registro ni "olvidé mi contraseña"** por ahora. El admin crea a los usuarios en Supabase. La recuperación llega con la gestión de staff.
- **Sin modo oscuro** en esta spec: los tokens ya están en variables CSS, así que agregarlo después es solo redefinirlas.
