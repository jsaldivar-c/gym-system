# 0021. Frontend: rediseño, barra lateral y tema oscuro

- **Estado:** Implementada
- **Fecha:** 2026-12-02
- **Relacionado:** [Spec 0009](0009-web-base-login.md) (tokens y estructura), [Spec 0014](0014-web-dashboard.md) (tarjetas del inicio)

## Objetivo

Que la app se vea moderna sin perder su identidad (el hule del piso, el azul del disco olímpico y el moleteado de la barra). El dueño eligió:

- **Los dos temas, con selector:** claro por defecto si el sistema operativo está en claro, y oscuro si está en oscuro. La persona puede cambiarlo.
- **Barra lateral** con íconos, en lugar de las pestañas de arriba.

## Tema claro y oscuro

- Todos los colores siguen viviendo en `estilos/tokens.css`. El tema oscuro **solo redefine las variables** bajo `<html data-tema="oscuro">`: ningún componente sabe en qué tema está.
- Nombres por **función**, no por color: `--fondo`, `--superficie`, `--enfasis`/`--sobre-enfasis`, `--marca`/`--sobre-marca`, `--acento`/`--sobre-acento`, `--acento-suave`, `--error-fuerte`, `--sombra`, `--sombra-alta`, `--radio-l`. Desaparecen `--hule`, `--aluminio` y `--tinta-clara`.
- En oscuro los colores suben de brillo (acento, semáforo, error) para mantener el contraste AA.
- **Sin parpadeo:** un `<script>` pequeño en `index.html` pone `data-tema` antes de pintar. Si la persona eligió antes, usa lo guardado (`localStorage["tema"]`); si no, `prefers-color-scheme`.
- **Selector:** botón en la barra lateral, *"Tema oscuro"* / *"Tema claro"* (dice a qué cambia). Si no se puede guardar (modo privado), el tema cambia igual.

## Barra lateral

| Parte | Contenido |
|---|---|
| Arriba | Nombre del gimnasio + el moleteado |
| Centro | Secciones con ícono (`nav` "Secciones"); las mismas reglas de rol de antes |
| Abajo | Selector de tema, avatar con iniciales + nombre + rol, **Cerrar sesión** |

- La sección actual se marca con un **tramo de barra moleteada** a la izquierda (la firma de la app, ahora como indicador).
- **Celular (< 60rem):** barra de arriba con el botón **Menú** (☰, `aria-expanded`, `aria-controls`). La lateral se desliza encima con un velo. Se cierra con Escape, tocando el velo o eligiendo una sección. Cerrada, queda con `visibility: hidden`: fuera del tabulador y del lector de pantalla.
- Íconos SVG propios en `componentes/Icono.tsx` (sin librería), siempre `aria-hidden`.

## Superficies

- Esquinas más redondas (`--radio` 10px, `--radio-l` 16px en tarjetas) y **sombra suave** en lugar de bordes gruesos de 2px.
- **Inicio:** cada tarjeta de estado lleva un ícono en un disco del color del estado y un tinte de ese color de fondo (más fuerte en oscuro). *Sin membresía* queda neutra. 2×2 en celular y tablet; 4 en fila cuando la sección mide ≥ 46rem (*container query*: con la barra lateral, el ancho de la ventana ya no dice cuánto espacio hay).
- **Ingresos del mes:** tarjeta con un degradado suave del acento.
- El semáforo sigue **reservado** para el estado de los clientes.

## Casos de prueba

| # | Caso | Esperado |
|---|---|---|
| 1 | Barra lateral | Gimnasio, secciones (el nombre del enlace es solo el texto) y la persona |
| 2 | Botón **Menú** | `aria-expanded` cambia; Escape lo cierra |
| 3 | Elegir una sección con el menú abierto | Se cierra |
| 4 | Cambiar el tema | `<html data-tema>` y `localStorage` cambian, de ida y vuelta |
| 5 | La página abrió en oscuro | El botón ofrece *"Tema claro"* |
| 6 | Iniciales | "Ana María López" → "AL" |
