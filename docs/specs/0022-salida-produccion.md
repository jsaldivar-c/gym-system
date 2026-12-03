# 0022. Salida a producción

- **Estado:** Implementada
- **Fecha:** 2026-12-02
- **Relacionado:** [ADR 0005](../adr/0005-autenticacion-y-seguridad.md), [Spec 0001](0001-api-health.md) (health), [Spec 0020](0020-web-contrasena.md) (correos)

## Objetivo

Publicar el sistema en internet para que un gimnasio real lo use:

| Pieza | Dónde | Por qué |
|---|---|---|
| Web (`web/`) | **Vercel** | Sirve archivos estáticos desde servidores cerca del usuario; gratis para este tamaño |
| API (`api/`) | **Render** | Corre Node siempre encendido; se configura con `render.yaml` |
| BD y login | **Supabase** (ya existe) | Sin cambios |
| Correos (invitar, recuperar) | **Resend** como SMTP de Supabase | El correo incluido en Supabase manda muy pocos por hora y solo al equipo del proyecto |

Cada merge a `main` publica las dos piezas solas.

## Cambios en el código

### `trust proxy` (API)

En Render, la petición llega a la API **a través de un proxy**. Sin configurarlo, Express ve la IP del proxy en todas las peticiones y el límite de 300 peticiones / 15 min (ADR 0005) se comparte entre **todo el gimnasio**.

- Nueva variable `TRUST_PROXY` (entero ≥ 0, por omisión `0`). Render usa `1`.
- `app.set("trust proxy", n)`: Express toma la IP real de `X-Forwarded-For`, **solo** de los últimos `n` saltos.
- Nunca `true`: confiaría en toda la cabecera y cualquiera podría inventarse una IP para saltarse el límite.
- Un valor inválido (`true`, `-1`, `1.5`) detiene el arranque, igual que una variable que falta.

### CORS `maxAge` (API)

Las peticiones con token hacen antes una petición `OPTIONS` ("preflight") para pedir permiso. Con `maxAge: 600` el navegador recuerda el permiso 10 minutos: la mitad de viajes a la API.

### Archivos de despliegue

- **`render.yaml`** (raíz): el servicio de la API como código. Construye con `npm ci && npx prisma migrate deploy && npm run build`: las migraciones corren primero, y si fallan el despliegue se detiene y sigue viva la versión anterior. Health check en `/health`.
- **`web/vercel.json`**: todas las rutas sirven `index.html` (sin esto, recargar en `/clientes/123` daría 404, porque ese archivo no existe: la ruta la resuelve React Router en el navegador). Más cabeceras básicas de seguridad.

## Pasos manuales (en orden)

> Ningún secreto va en el chat ni en Git: cada uno se pega directo en el panel del servicio.

### 1. API en Render

1. Crear cuenta en render.com **con GitHub** y dar acceso al repositorio `gym-system`.
2. **New → Blueprint** → elegir el repositorio. Render lee `render.yaml`.
3. Llenar las variables marcadas como secretas (los valores de `api/.env`):
   `DATABASE_URL`, `DIRECT_URL`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`.
   `WEB_ORIGIN`: poner temporalmente `http://localhost:5173` (se corrige en el paso 3).
4. **Apply**. Esperar el primer despliegue y abrir `https://<tu-api>.onrender.com/health/ready`: debe decir `"database":"ok"`.

### 2. Web en Vercel

1. Crear cuenta en vercel.com con GitHub → **Add New → Project** → `gym-system`.
2. **Root Directory:** `web`. Vercel detecta Vite solo.
3. Variables de entorno: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (los de `web/.env`) y `VITE_API_URL` = la URL de Render del paso 1, **sin** `/` al final.
4. **Deploy**. Anotar la URL (`https://<algo>.vercel.app`).

### 3. Conectar las piezas

1. En Render, cambiar `WEB_ORIGIN` a la URL de Vercel (sin `/` final). Render vuelve a desplegar.
2. En Supabase → **Authentication → URL Configuration**:
   - **Site URL:** la URL de Vercel.
   - **Redirect URLs:** agregar `https://<tu-web>.vercel.app/definir-contrasena` (y dejar la de localhost para desarrollo).

### 4. Correos con Resend

1. Cuenta en resend.com. Para mandar a cualquier correo hace falta **un dominio propio** verificado (registros DNS que Resend indica). Sin dominio solo puede mandar a tu propio correo: sirve para probar.
2. Crear una API key de Resend.
3. Supabase → **Project Settings → Authentication → SMTP Settings** → activar *Custom SMTP*: host `smtp.resend.com`, puerto `465`, usuario `resend`, contraseña = la API key de Resend, remitente `no-responder@tu-dominio`.

### 5. Probar en producción

- Entrar con tu cuenta, recargar en `/clientes` (no debe dar 404), cambiar el tema.
- Recuperar contraseña de punta a punta (spec 0020) con la URL de producción.

## Decisiones pendientes (no bloquean el despliegue)

| Tema | Situación | Recomendación |
|---|---|---|
| **Plan de Render** | El gratuito duerme tras 15 min sin uso: la primera petición tarda ~1 min | Plan *Starter* (~7 USD/mes) cuando un gimnasio la use a diario |
| **Respaldos** | El plan gratuito de Supabase no da respaldos descargables; los datos incluyen salud (datos sensibles) | Supabase *Pro* (respaldos diarios) antes de cargar clientes reales. No guardar volcados en GitHub |
| **Dominio** | `*.vercel.app` y `*.onrender.com` funcionan | Un dominio propio da confianza y lo pide Resend |
| **CSP** | Sin Content-Security-Policy todavía | Spec propia: hay que listar Supabase, la API y Google Fonts |

## Casos de prueba (`api/tests/produccion.test.ts`)

1. Con `TRUST_PROXY=1`, dos IPs distintas en `X-Forwarded-For` tienen contadores separados.
2. Sin proxy de confianza, `X-Forwarded-For` se ignora: inventar una IP no da otro contador.
3. El preflight de CORS responde `Access-Control-Max-Age: 600` al origen permitido.
4. `TRUST_PROXY` vale 0 si no se define.
5. `TRUST_PROXY=1` se lee como 1.
6. `true`, `-1` y `1.5` detienen el arranque con un error claro.
