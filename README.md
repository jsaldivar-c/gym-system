# gym-system

Sistema de gestión para gimnasios: clientes, membresías, pagos y vencimientos. Empieza con un solo gimnasio y está diseñado para crecer a varios.

## Estado del proyecto

| Fase | Contenido | Estado |
|---|---|---|
| 0 | Documentación, ADRs, repositorio, CI | ✅ Completa |
| 1 | Base de datos (Supabase + Prisma) | ✅ Completa |
| 1 | API (Express + TypeScript) | ✅ MVP completo (specs 0001–0008) |
| 1 | Frontend (React + Vite) | ✅ Completo: clientes, cobros, ingresos, planes, personal, contraseñas y tema claro/oscuro (specs [0009](docs/specs/0009-web-base-login.md) a [0021](docs/specs/0021-web-rediseno.md)) |
| 1 | Producción (Vercel + Render) | ✅ Publicado ([spec 0022](docs/specs/0022-salida-produccion.md)) |
| 1 | Registro de entradas (check-in) | ✅ API y pantalla de recepción con número de cliente ([spec 0023](docs/specs/0023-api-asistencias.md) y [0024](docs/specs/0024-web-entradas.md)) |
| 1b–4 | Email diario, inventario, notificaciones, seguimiento | ⏳ Ver [brief](docs/brief.md#4-alcance-por-fases) |

## Producción

| Pieza | Dónde | Se publica |
|---|---|---|
| Web | Vercel (raíz `web/`, rutas en [`web/vercel.json`](web/vercel.json)) | Sola, en cada merge a `main` |
| API | Render (configurada en [`render.yaml`](render.yaml)) | Sola, en cada merge a `main`; corre `prisma migrate deploy` antes de compilar |
| BD, login y correos | Supabase | — |

- Las variables secretas se pegan en el panel de cada servicio, nunca en Git. La lista y los pasos completos están en la [spec 0022](docs/specs/0022-salida-produccion.md).
- La API de Render en plan gratuito se duerme tras 15 min sin uso: la primera petición tarda ~1 min.
- Para comprobar la API publicada: `GET <url-de-render>/health/ready` → `{"status":"ok","checks":{"database":"ok"}}`.

## Estructura

```
gym-system/
├─ web/                Frontend: React + Vite + TypeScript
│  ├─ src/
│  │  ├─ auth/             AuthClient (interfaz) y su versión con Supabase
│  │  ├─ api/              Cliente de la API (token + ApiError)
│  │  ├─ sesion/           SesionProvider y useSesion: quién eres y con qué rol
│  │  ├─ componentes/      Estructura (barra lateral + menú del celular), íconos y piezas de UI
│  │  ├─ paginas/          Una por ruta
│  │  ├─ estilos/          Tokens de diseño (temas claro y oscuro) y estilos base
│  │  ├─ App.tsx           Rutas y proveedores, con sus dependencias inyectadas
│  │  └─ main.tsx          Punto de entrada: Supabase, API y BrowserRouter reales
│  ├─ tests/               Vitest + Testing Library (auth y fetch falsos)
│  └─ vercel.json          Rutas de la SPA y cabeceras en producción
├─ api/                Backend: Node + Express + TypeScript + Prisma
│  ├─ prisma/
│  │  ├─ schema.prisma     Modelo de datos (fuente de verdad del código)
│  │  ├─ migrations/       Migraciones versionadas (Prisma + SQL manual)
│  │  └─ sql/              Scripts de verificación
│  ├─ src/
│  │  ├─ routes/           URL + método → controlador
│  │  ├─ controllers/      HTTP: lee la petición y responde
│  │  ├─ services/         Reglas de negocio (sin Express ni Prisma)
│  │  ├─ repositories/     Consultas con Prisma (siempre filtran por gimnasio)
│  │  ├─ schemas/          Validación de entrada con Zod
│  │  ├─ middlewares/      requireAuth, requireRole, 404 y errores
│  │  ├─ errors.ts         Errores de dominio → 400, 404 y 409
│  │  ├─ auth/             Verificación del JWT de Supabase, roles y AuthError
│  │  ├─ types/            Tipos que extienden los de Express (req.auth)
│  │  ├─ app.ts            Arma Express con sus dependencias (lo usan los tests)
│  │  └─ server.ts         Punto de entrada: env, Prisma y puerto
│  ├─ tests/               Tests con Vitest + Supertest (fakes/ = repositorios en memoria)
│  │  └─ integration/      Tests de los repositorios reales contra un Postgres de prueba
│  └─ prisma.config.ts     Configuración del CLI de Prisma 7
├─ render.yaml         Blueprint de Render: la API en producción
├─ docs/               Brief, modelo de datos, ADRs, guía de aprendizaje e investigación
└─ .github/            Plantilla de PR, CI y Dependabot
```

## Documentación

- [Brief del proyecto](docs/brief.md): visión, usuarios, roles, fases y reglas de negocio
- [Modelo de datos](docs/modelo-datos.md): diagrama ER, diccionario y vista de estado
- [Specs (qué hace cada función)](docs/specs/README.md)
- [Decisiones de arquitectura (ADRs)](docs/adr/README.md)
- [Guía de aprendizaje](docs/aprendizaje.md)
- [Benchmark de software de gimnasios](docs/reports/Software%20de%20gestión%20de%20gimnasios.md)

## Requisitos

- Node.js 22 o superior
- Un proyecto de [Supabase](https://supabase.com) (plan Free para desarrollo)
- GitHub CLI (`gh`) para el flujo de PRs (opcional)
- Docker Desktop, solo para los tests de integración

## Puesta en marcha

### 1. Base de datos en Supabase

1. Crea un proyecto **solo para desarrollo** (por ejemplo `gym-system-dev`):
   - **Data API:** apagada. Solo la API del proyecto accede a los datos.
   - **Automatic RLS:** encendido.
   - **GitHub:** sin conectar. Las migraciones las maneja Prisma.
2. Guarda la contraseña de la BD en tu gestor de contraseñas.

### 2. Variables de entorno

```bash
cd api
npm install
cp .env.example .env
```

Llena `api/.env` con los datos de **Supabase → Connect**:

| Variable | Origen | Uso |
|---|---|---|
| `DATABASE_URL` | Transaction pooler (puerto 6543) + `?pgbouncer=true` | La app en tiempo de ejecución |
| `DIRECT_URL` | Session pooler (puerto 5432) | Migraciones de Prisma |
| `SUPABASE_URL` | URL del proyecto | Verificación de JWT (Auth) |
| `SUPABASE_SECRET_KEY` | **Project Settings → API Keys → Secret keys** (`sb_secret_…`) | Invitar personal y otras acciones de administrador ([spec 0018](docs/specs/0018-api-personal.md)). Se salta la seguridad de Supabase: solo aquí |
| `WEB_ORIGIN` | URL del frontend (`http://localhost:5173` en desarrollo) | CORS |
| `PORT` | Opcional (por defecto `3000`; en Render no se pone) | Puerto de la API |
| `TRUST_PROXY` | Opcional: `0` en local, `1` en Render | Para leer la IP real detrás del proxy del hosting ([spec 0022](docs/specs/0022-salida-produccion.md)) |

> `.env` está en `.gitignore`. **Nunca** se sube al repositorio.
> Si la contraseña tiene caracteres especiales (`@ # / ? : %`), hay que codificarlos en la URL (por ejemplo, `@` → `%40`).

### 3. Migraciones

```bash
npx prisma migrate dev      # desarrollo: aplica las migraciones pendientes
npx prisma migrate status   # ver qué migraciones están aplicadas
npx prisma migrate deploy   # producción/CI: solo aplica, nunca genera
```

### 4. Verificar las reglas de la BD

Pega [`api/prisma/sql/verificar-reglas.sql`](api/prisma/sql/verificar-reglas.sql) en **Supabase → SQL Editor** y ejecútalo. Debe terminar con el error intencional `REPORTE … 16 OK, 0 fallos`. Ese error revierte todos los datos de prueba.

### 5. Arrancar la API

```bash
cd api
npm run dev        # desarrollo: recarga al guardar
npm test           # tests unitarios (no necesitan BD)
npm run typecheck  # revisar tipos
npm run build      # compilar a dist/
npm start          # correr lo compilado
```

Comprueba que funciona ([spec 0001](docs/specs/0001-api-health.md)):
- `GET http://localhost:3000/health` → `200` si el proceso está vivo.
- `GET http://localhost:3000/health/ready` → `200` si además la BD responde; `503` si no (el motivo sale en la consola del servidor).
- `GET http://localhost:3000/me` → `401` sin token. Con el token de un usuario de staff, devuelve su perfil ([spec 0002](docs/specs/0002-api-autenticacion.md)).

> Si `/health/ready` da `503` con *"tenant/user … not found"* en la consola, el proyecto de Supabase está pausado (el plan Free los pausa tras días sin uso): reactívalo desde el panel de Supabase.

### 6. Tests de integración (opcional en local, obligatorios en la CI)

`npm test` usa repositorios falsos en memoria. Los tests de `api/tests/integration/` prueban los repositorios **reales** de Prisma (filtro por gimnasio, índices únicos, bitácora y transacciones) contra un Postgres 17 desechable en Docker. Nunca tocan Supabase.

```bash
cd api
npm run db:test:up         # enciende el Postgres de prueba (puerto 54329), con Docker Desktop abierto
npm run test:integration   # genera el cliente, vacía la BD, aplica las migraciones y corre los tests
npm run db:test:down       # apaga el contenedor (los datos se pierden, a propósito)
```

- Cada corrida empieza desde una BD vacía y aplica las migraciones con `prisma migrate deploy`, así que también comprueba que las migraciones funcionan en un Postgres limpio.
- La BD sale de `TEST_DATABASE_URL` (por defecto, el contenedor de `api/docker-compose.test.yml`). Por seguridad, el setup se niega a correr si apunta a algo que no sea `localhost`.
- En la CI, el mismo Postgres lo levanta un *service container* del job `API · validar esquema Prisma`.

### 7. Arrancar el frontend

```bash
cd web
npm install
cp .env.example .env   # llena VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY y VITE_API_URL
npm run dev            # http://localhost:5173 (el único origen que acepta la API por CORS)
npm test               # tests de componentes (no necesitan Supabase ni la API)
npm run typecheck && npm run lint && npm run build
```

> Todo lo que empieza con `VITE_` termina dentro del JavaScript que descarga el navegador. En `web/.env` solo van valores **públicos**: nunca la `service_role key` ni la `DATABASE_URL`.
> Para entrar necesitas un usuario de Supabase Auth con su fila en `perfiles_staff` (ver la prueba manual de la [spec 0002](docs/specs/0002-api-autenticacion.md)). Después, el resto del personal se invita desde la pantalla **Personal**.
> Para probar invitaciones y recuperación de contraseña en local, agrega `http://localhost:5173/definir-contrasena` en **Supabase → Authentication → URL Configuration → Redirect URLs** ([spec 0020](docs/specs/0020-web-contrasena.md)).

## Cambios al modelo de datos

1. Edita `api/prisma/schema.prisma`.
2. `npx prisma migrate dev --name descripcion --create-only` genera el SQL **sin aplicarlo**.
3. Revisa el `migration.sql` generado.
4. `npx prisma migrate dev` lo aplica.
5. Haz commit del esquema **y** la migración juntos, y actualiza `docs/modelo-datos.md`.

Reglas:
- **Una migración aplicada nunca se edita ni se borra.** Los cambios van en una migración nueva.
- Lo que Prisma no expresa (`CHECK`, vistas, triggers, permisos) va en una migración vacía (`--create-only`) escrita a mano.

## Flujo de trabajo

`main` está protegida: todo cambio entra por Pull Request con la CI en verde y la rama al día.

1. `git switch main && git pull`
2. `git switch -c tipo/descripcion-corta` (`feat/`, `fix/`, `docs/`, `chore/`)
3. Commits con [Conventional Commits](https://www.conventionalcommits.org/es/): `feat(api): ...`, `docs: ...`
4. `git push -u origin tipo/descripcion-corta`
5. `gh pr create --base main --fill`
6. Cuando la CI pase: **Squash and merge** y borrar la rama
7. `git switch main && git pull && git branch -D tipo/descripcion-corta`

### Dependencias (Dependabot)

Dependabot abre PRs semanales. Antes de integrarlos:
- **PATCH y MINOR:** aceptar si la CI pasa.
- **MAJOR:** leer el changelog buscando *breaking changes* que afecten nuestro uso.
- Si el PR está atrasado: `gh pr update-branch <n> --rebase` → `gh pr checks <n> --watch` → `gh pr merge <n> --squash --delete-branch`.
- Si cambia `package-lock.json`, ejecutar `npm install` después del `git pull`.
