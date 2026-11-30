// Una etiqueta con su campo, una ayuda opcional y su error. La usan todos los formularios.
// El <label> envuelve al input: no hace falta `id` para que el lector de pantalla los relacione.
import type { ReactNode } from "react";
import css from "./Formulario.module.css";

export function Campo({ etiqueta, error, ayuda, children }: { etiqueta: string; error?: string; ayuda?: string; children: ReactNode }) {
  return (
    <label className={css.campo} data-con-error={error ? true : undefined}>
      <span>{etiqueta}</span>
      {children}
      {ayuda && <span className={css.ayuda}>{ayuda}</span>}
      {error && <span className={css.error}>{error}</span>}
    </label>
  );
}
