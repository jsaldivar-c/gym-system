# 0020. Frontend: recuperar y definir contraseña

- **Estado:** Implementada
- **Fecha:** 2026-11-30
- **Relacionado:** [Spec 0009](0009-web-base-login.md) (login), [Spec 0018](0018-api-personal.md) (invitaciones), [ADR 0005](../adr/0005-autenticacion-y-seguridad.md)

## Objetivo

Dos flujos que terminan en **la misma pantalla**:

1. **"¿Olvidaste tu contraseña?"** El personal pide un enlace por correo y elige una contraseña nueva.
2. **Invitación** (spec 0018). La persona nueva abre el enlace del correo y elige su primera contraseña.

Supabase Auth hace lo difícil (genera el enlace, lo firma, lo caduca y manda el correo). No toca la API: todo pasa entre el navegador y Supabase.

## Rutas (públicas, fuera de las rutas privadas)

| Ruta | Qué muestra |
|---|---|
| `/recuperar` | Pedir el enlace |
| `/definir-contrasena` | Elegir la contraseña (a donde llevan los dos correos) |

El login gana el enlace **¿Olvidaste tu contraseña?** → `/recuperar`.

## `/recuperar`

- Campo **Correo** y botón **Enviar enlace**.
- Llama a `resetPasswordForEmail(correo, { redirectTo: <origen>/definir-contrasena })`.
- **Siempre** el mismo mensaje, exista o no el correo: *"Si el correo está registrado, te llegará un enlace para elegir una contraseña nueva. Revisa también la carpeta de spam."* Así nadie puede usar esta pantalla para averiguar quién tiene cuenta (*enumeración de usuarios*).
- Errores que sí se dicen (no revelan nada):
  - Demasiados intentos (`429`): *"Ya pediste varios enlaces. Espera unos minutos e inténtalo de nuevo."*
  - Red: *"No pudimos conectar. Revisa tu internet e inténtalo de nuevo."*
- Enlace **← Volver a iniciar sesión**.

## `/definir-contrasena`

Al abrir el enlace del correo, Supabase pone en la URL un token de un solo uso. La librería de Supabase lo lee, abre la sesión y lo borra de la URL. Entonces:

| Situación | Se muestra |
|---|---|
| Se está leyendo el enlace | *"Cargando…"* |
| El enlace venía con error (caducó o ya se usó) o no hay sesión | *"Este enlace ya no sirve: caducó o ya se usó."* + **Pedir un enlace nuevo** (`/recuperar`) |
| Hay sesión | El formulario |

### El formulario

| Campo | Regla en el navegador |
|---|---|
| **Contraseña nueva** | Al menos **8** caracteres (*"Debe tener al menos 8 caracteres"*) |
| **Repite la contraseña** | Igual a la primera (*"Las contraseñas no coinciden"*) |

Los dos con `type="password"` y `autoComplete="new-password"`, para que el gestor de contraseñas ofrezca generar una.

- **Guardar contraseña** → `updateUser({ password })`. Mientras: *"Guardando…"*, deshabilitado.
- **Éxito:** *"Listo, tu contraseña quedó guardada."* + **Entrar al sistema** (`/`). La sesión ya está abierta.
- **Errores de Supabase:**

| Error | Se muestra |
|---|---|
| `weak_password` | *"Esa contraseña es muy fácil de adivinar. Prueba con una más larga."* |
| `same_password` | *"Debe ser distinta de tu contraseña anterior."* |
| La sesión venció mientras tanto | El aviso del enlace que ya no sirve |
| Red | *"No pudimos conectar. Revisa tu internet e inténtalo de nuevo."* |

## Cambios en `AuthClient`

Las pantallas siguen sin importar Supabase. La interfaz gana:

- `pedirRecuperacion(correo)` → `{ ok: true } | { ok: false, motivo: "limite" | "red" }`
- `definirContrasena(nueva)` → `{ ok: true } | { ok: false, motivo: "debil" | "repetida" | "sin-sesion" | "red" }`
- `enlaceFallido()` → `true` si la URL con la que se abrió la app traía un error de Supabase (enlace caducado o usado)

Los tests usan el `AuthClient` falso, igual que con el login.

## Configuración en Supabase (una vez, en el panel)

**Authentication → URL Configuration → Redirect URLs:** agregar `http://localhost:5173/definir-contrasena` (y la URL de producción al publicar). Supabase solo redirige a direcciones de esa lista: así un atacante no puede mandar un enlace "real" que lleve a su sitio.

## Casos de prueba

| # | Caso | Esperado |
|---|---|---|
| 1 | El login tiene **¿Olvidaste tu contraseña?** | Lleva a `/recuperar` |
| 2 | Pedir el enlace | Llama a `pedirRecuperacion` con el correo sin espacios; muestra el mensaje genérico |
| 3 | Correo vacío | *"Escribe tu correo"*; no llama |
| 4 | Límite de envíos / red | Su mensaje |
| 5 | `/definir-contrasena` sin sesión o con enlace fallido | *"Este enlace ya no sirve…"* con enlace a `/recuperar` |
| 6 | Contraseña corta o que no coincide | Su mensaje; no llama |
| 7 | Guardar | Llama a `definirContrasena`; muestra el éxito con **Entrar al sistema** |
| 8 | `weak_password` / `same_password` | Su mensaje |
| 9 | `/definir-contrasena` no redirige al inicio aunque haya sesión | El formulario se muestra (a diferencia de `/login`) |

## Decisiones

- **Mínimo de 8 caracteres en el navegador.** Supabase acepta 6 por defecto. El mínimo real se puede subir en el panel (*Authentication → Providers → Email*); el del navegador es para avisar antes de enviar.
- **Sin medidor de fuerza.** Sin una librería pesada, un medidor mentiría; `weak_password` de Supabase cubre lo grave.
