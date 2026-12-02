// El tema claro u oscuro (spec 0021). Vive en <html data-tema="...">: el CSS de tokens.css
// cambia los valores de las variables y ningún componente se entera.
// index.html ya puso el tema inicial antes de pintar; aquí solo se lee y se cambia.
import { useState } from "react";

export type Tema = "claro" | "oscuro";

const LLAVE = "tema";

export function temaActual(): Tema {
  return document.documentElement.dataset.tema === "oscuro" ? "oscuro" : "claro";
}

export function useTema() {
  const [tema, setTema] = useState<Tema>(temaActual);

  function cambiar() {
    const nuevo: Tema = tema === "oscuro" ? "claro" : "oscuro";
    document.documentElement.dataset.tema = nuevo;
    try {
      localStorage.setItem(LLAVE, nuevo); // en modo privado puede fallar: el tema cambia igual, solo no se recuerda
    } catch {
      /* sin almacenamiento */
    }
    setTema(nuevo);
  }

  return { tema, cambiar };
}
