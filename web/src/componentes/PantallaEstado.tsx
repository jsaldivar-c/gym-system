// Pantallas para los estados que no son "todo bien": cargando, sin acceso, error, etc.
import type { ReactNode } from "react";
import ui from "./ui.module.css";

export function PantallaEstado({ titulo, children }: { titulo: string; children?: ReactNode }) {
  return (
    <main className={ui.estado}>
      <h1>{titulo}</h1>
      {children}
    </main>
  );
}

export function PantallaCargando() {
  // role="status": el lector de pantalla anuncia "Cargando…" sin interrumpir.
  return (
    <main className={ui.estado} role="status" aria-live="polite">
      <p>Cargando…</p>
    </main>
  );
}
