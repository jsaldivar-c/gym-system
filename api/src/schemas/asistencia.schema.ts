// Contrato de entrada de GET /asistencias (spec 0023).
import { z } from "zod";
import { fecha } from "./comunes.js";

/** `?fecha=YYYY-MM-DD`, por defecto hoy (en la zona del gimnasio). No puede ser futura. */
export function esquemaListarAsistencias(hoy: string) {
  return z.object({
    fecha: z.preprocess(
      (v) => (v === "" ? undefined : v), // "?fecha=" = hoy
      fecha((v) => (v > hoy ? "No puede ser una fecha futura" : null)).default(hoy),
    ),
  });
}
