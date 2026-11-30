// /staff (spec 0018). Solo ADMIN y DUENO; lo que un DUENO no puede hacer lo decide el servicio.
import { Router, type RequestHandler } from "express";
import { createPersonalController } from "../controllers/personal.controller.js";
import { requireRole } from "../middlewares/require-auth.js";
import type { PersonalService } from "../services/personal.service.js";

export function createPersonalRouter(service: PersonalService, requireAuth: RequestHandler): Router {
  const controller = createPersonalController(service);
  const router = Router();

  router.use(requireAuth, requireRole("ADMIN", "DUENO"));
  // Datos personales (emails): que ningún navegador ni proxy los guarde.
  router.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });

  router.get("/", controller.listar);
  router.post("/", controller.invitar);
  router.patch("/:id", controller.actualizar);
  // Sin DELETE: dar de baja es PATCH { "activo": false }.

  return router;
}
