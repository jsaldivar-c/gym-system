// Arma la app de Express SIN arrancar el servidor ni conectarse a la BD.
// Recibe sus dependencias desde fuera ("inyección de dependencias"): así los tests
// le pasan un servicio falso y no necesitan una base de datos real.
import cors from "cors";
import express, { type Express } from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { createErrorHandler } from "./middlewares/error-handler.js";
import { notFound } from "./middlewares/not-found.js";
import { createRequireAuth } from "./middlewares/require-auth.js";
import { createAsistenciaRouter, createRegistroAsistenciaRouter } from "./routes/asistencia.routes.js";
import { createClienteRouter } from "./routes/cliente.routes.js";
import { createHealthRouter } from "./routes/health.routes.js";
import { createMembresiaRouter } from "./routes/membresia.routes.js";
import { createMeRouter } from "./routes/me.routes.js";
import { createPagoRouter } from "./routes/pago.routes.js";
import { createPersonalRouter } from "./routes/personal.routes.js";
import { createPlanRouter } from "./routes/plan.routes.js";
import { createReporteRouter } from "./routes/reporte.routes.js";
import type { AsistenciaService } from "./services/asistencia.service.js";
import type { AuthService } from "./services/auth.service.js";
import type { ClienteService } from "./services/cliente.service.js";
import type { HealthService } from "./services/health.service.js";
import type { MembresiaService } from "./services/membresia.service.js";
import type { PersonalService } from "./services/personal.service.js";
import type { PlanService } from "./services/plan.service.js";
import type { ReporteService } from "./services/reporte.service.js";

export interface AppDeps {
  healthService: HealthService;
  authService: AuthService;
  planService: PlanService;
  clienteService: ClienteService;
  membresiaService: MembresiaService;
  reporteService: ReporteService;
  personalService: PersonalService;
  asistenciaService: AsistenciaService;
  webOrigin: string;
  /** Proxies de confianza delante de la API (spec 0022). Por omisión 0: nadie. */
  proxies?: number;
  logger?: Pick<Console, "warn" | "error">;
  /** Reloj: los tests lo fijan para controlar qué día es "hoy". */
  ahora?: () => Date;
}

export function createApp({
  healthService,
  authService,
  planService,
  clienteService,
  membresiaService,
  reporteService,
  personalService,
  asistenciaService,
  webOrigin,
  proxies = 0,
  logger = console,
  ahora,
}: AppDeps): Express {
  const requireAuth = createRequireAuth(authService, logger);

  const app = express();

  // ─── Middlewares globales (aplican a TODA la API, health incluido) ───
  app.disable("x-powered-by"); // no anunciar que usamos Express
  // Detrás del proxy del hosting, req.ip sale de X-Forwarded-For (solo de los últimos N saltos de confianza).
  // Nunca "true": cualquiera podría inventar su IP con esa cabecera y saltarse el límite de peticiones.
  app.set("trust proxy", proxies);
  app.use(helmet()); // cabeceras de seguridad
  // Solo el frontend puede llamarnos desde el navegador. maxAge: el navegador recuerda 10 min el permiso
  // (la petición OPTIONS previa) en lugar de pedirlo antes de cada petición con token.
  app.use(cors({ origin: webOrigin, maxAge: 600 }));
  app.use(
    rateLimit({
      windowMs: 15 * 60 * 1000, // ventana de 15 minutos
      limit: 300, // peticiones por IP en esa ventana
      standardHeaders: "draft-8",
      legacyHeaders: false,
    }),
  );
  app.use(express.json({ limit: "100kb" }));

  // ─── Rutas públicas ───
  app.use("/health", createHealthRouter(healthService));

  // ─── Rutas protegidas (cada router pone requireAuth en sus rutas) ───
  app.use("/me", createMeRouter(requireAuth));
  app.use("/planes", createPlanRouter(planService, requireAuth));
  // Antes que /clientes: es más específica y trae su propio requireAuth.
  app.use("/clientes/:clienteId/membresias", createMembresiaRouter(membresiaService, requireAuth, ahora));
  app.use("/clientes/:clienteId/asistencias", createRegistroAsistenciaRouter(asistenciaService, requireAuth, ahora));
  app.use("/clientes", createClienteRouter(clienteService, requireAuth, ahora));
  app.use("/pagos", createPagoRouter(membresiaService, requireAuth));
  app.use("/reportes", createReporteRouter(reporteService, requireAuth, ahora));
  app.use("/staff", createPersonalRouter(personalService, requireAuth));
  app.use("/asistencias", createAsistenciaRouter(asistenciaService, requireAuth, ahora));

  // ─── Al final: 404 y errores ───
  app.use(notFound);
  app.use(createErrorHandler(logger));

  return app;
}
