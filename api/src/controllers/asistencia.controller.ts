// Controlador de asistencias (spec 0023): lee la petición, calcula "hoy" en la zona del gimnasio y responde.
import type { Request, Response } from "express";
import { hoyEn } from "../lib/fechas.js";
import { validar } from "../lib/validation.js";
import { getAuth } from "../middlewares/require-auth.js";
import { esquemaListarAsistencias } from "../schemas/asistencia.schema.js";
import type { AsistenciaService } from "../services/asistencia.service.js";

/** `ahora` se inyecta para que los tests controlen qué día (y qué hora) es. */
export function createAsistenciaController(service: AsistenciaService, ahora: () => Date = () => new Date()) {
  const hoy = (req: Request) => hoyEn(getAuth(req).zonaHoraria, ahora());

  return {
    async registrar(req: Request<{ clienteId: string }>, res: Response) {
      // Sin cuerpo: la entrada es "ahora", de quien está en sesión. Nada de eso viene del navegador.
      res.status(201).json(await service.registrar(getAuth(req), req.params.clienteId, hoy(req)));
    },

    async listar(req: Request, res: Response) {
      const { fecha } = validar(esquemaListarAsistencias(hoy(req)), req.query);
      const asistencias = await service.listar(getAuth(req), fecha);
      res.json({ data: asistencias, meta: { fecha, total: asistencias.length } });
    },

    async borrar(req: Request<{ id: string }>, res: Response) {
      await service.borrar(getAuth(req), req.params.id, hoy(req));
      res.status(204).end();
    },
  };
}
