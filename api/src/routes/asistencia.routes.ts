// Asistencias (spec 0023). Los tres roles registran, ven y corrigen entradas: es el trabajo de recepción.
import { Router, type RequestHandler } from "express";
import { createAsistenciaController } from "../controllers/asistencia.controller.js";
import type { AsistenciaService } from "../services/asistencia.service.js";

/** Datos de clientes: ningún navegador ni proxy debe guardarlos. Va antes de requireAuth (aplica a los 401). */
const sinCache: RequestHandler = (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
};

/** POST /clientes/:clienteId/asistencias: registrar la entrada de un cliente. */
export function createRegistroAsistenciaRouter(service: AsistenciaService, requireAuth: RequestHandler, ahora?: () => Date): Router {
  const controller = createAsistenciaController(service, ahora);
  // mergeParams: sin esto, este router no vería el :clienteId de la ruta donde se monta.
  const router = Router({ mergeParams: true });
  router.use(sinCache, requireAuth);
  router.post("/", controller.registrar);
  return router;
}

/** GET /asistencias (las del día) y DELETE /asistencias/:id (corregir un error de hoy). */
export function createAsistenciaRouter(service: AsistenciaService, requireAuth: RequestHandler, ahora?: () => Date): Router {
  const controller = createAsistenciaController(service, ahora);
  const router = Router();
  router.use(sinCache, requireAuth);
  router.get("/", controller.listar);
  router.delete("/:id", controller.borrar);
  return router;
}
