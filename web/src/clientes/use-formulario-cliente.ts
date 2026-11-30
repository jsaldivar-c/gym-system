// El estado de un formulario de cliente, compartido por el alta (spec 0012) y la edición (spec 0015).
// Un hook propio es solo una función que usa otros hooks: así las dos pantallas no repiten esta lógica.
import { useState } from "react";
import { detallesDe } from "../api/api-client";
import type { CamposAlta } from "./alta";

export type CambiarCampo<T> = (campo: keyof T) => (e: { target: { value: string } }) => void;

export function useFormularioCliente<T extends CamposAlta>(inicial: () => T, { masDatosAbierto = false } = {}) {
  // Un solo objeto con todo el formulario: cambiar un campo es `cambiar("email")`.
  const [campos, setCampos] = useState<T>(inicial);
  // Los errores de "falta este dato", calculados al intentar guardar.
  const [faltan, setFaltan] = useState<Partial<Record<keyof T, string>>>({});
  // "Más datos" es controlado: se abre solo si la API marca un error ahí dentro.
  const [masDatos, setMasDatos] = useState(masDatosAbierto);

  const cambiar: CambiarCampo<T> = (campo) => (e) => {
    setCampos((anteriores) => ({ ...anteriores, [campo]: e.target.value }));
    // En cuanto escribe, el "Escribe el nombre" de ese campo ya no aplica.
    setFaltan((anteriores) => {
      if (!(campo in anteriores)) return anteriores;
      const resto = { ...anteriores };
      delete resto[campo];
      return resto;
    });
  };

  /** El error de un campo: primero "falta", luego lo que dijo la API en su 400. */
  const errorDe = (campoApi: string, errorApi: unknown) =>
    faltan[campoApi as keyof T] ?? detallesDe(errorApi).find((d) => d.campo === campoApi)?.mensaje;

  return { campos, cambiar, faltan, setFaltan, masDatos, setMasDatos, errorDe };
}
