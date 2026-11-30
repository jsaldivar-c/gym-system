// Controlador de /staff (spec 0018): valida con Zod, llama al servicio y responde.
import type { Request, Response } from "express";
import { validar } from "../lib/validation.js";
import { getAuth } from "../middlewares/require-auth.js";
import { actualizarPersonalSchema, invitarSchema } from "../schemas/personal.schema.js";
import type { PersonalService } from "../services/personal.service.js";

export function createPersonalController(service: PersonalService) {
  return {
    async listar(req: Request, res: Response) {
      res.json({ data: await service.listar(getAuth(req)) });
    },

    async invitar(req: Request, res: Response) {
      const datos = validar(invitarSchema, req.body);
      const miembro = await service.invitar(getAuth(req), datos);
      res.status(201).location(`/staff/${miembro.id}`).json(miembro);
    },

    async actualizar(req: Request<{ id: string }>, res: Response) {
      const datos = validar(actualizarPersonalSchema, req.body);
      res.json(await service.actualizar(getAuth(req), req.params.id, datos));
    },
  };
}
