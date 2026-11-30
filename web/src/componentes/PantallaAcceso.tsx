// El marco de las pantallas de acceso (login, recuperar y definir contraseña): la marca a un lado y el formulario al otro.
// `children` es lo que va en el lado del formulario: como un <slot> en LitElement.
import type { ReactNode } from "react";
import css from "./Acceso.module.css";

export function PantallaAcceso({ children }: { children: ReactNode }) {
  return (
    <div className={css.pagina}>
      <section className={css.marca} aria-label="gym system">
        <p className={css.logotipo}>
          Gym
          <br />
          System
        </p>
        <div className={css.barra} aria-hidden="true" />
        <p className={css.lema}>Acceso para el personal del gimnasio.</p>
      </section>

      <main className={css.lado}>{children}</main>
    </div>
  );
}
