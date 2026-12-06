// Punto de entrada: aquí SÍ se conecta todo lo real (env, Prisma, Supabase, puerto).
import { createApp } from "./app.js";
import { createSupabaseAuthAdmin } from "./auth/auth-admin.js";
import { createTokenVerifier, remoteKeys, supabaseAuthUrls } from "./auth/token-verifier.js";
import { loadEnv } from "./config/env.js";
import { createPrismaClient } from "./lib/prisma.js";
import { createClienteRepository } from "./repositories/cliente.repository.js";
import { createMembresiaRepository } from "./repositories/membresia.repository.js";
import { createHealthRepository } from "./repositories/health.repository.js";
import { createPerfilStaffRepository } from "./repositories/perfil-staff.repository.js";
import { createPersonalRepository } from "./repositories/personal.repository.js";
import { createPlanRepository } from "./repositories/plan.repository.js";
import { createAsistenciaRepository } from "./repositories/asistencia.repository.js";
import { createAsistenciaService } from "./services/asistencia.service.js";
import { createAuthService } from "./services/auth.service.js";
import { createClienteService } from "./services/cliente.service.js";
import { createHealthService } from "./services/health.service.js";
import { createMembresiaService } from "./services/membresia.service.js";
import { createPersonalService } from "./services/personal.service.js";
import { createPlanService } from "./services/plan.service.js";
import { createReporteRepository } from "./repositories/reporte.repository.js";
import { createReporteService } from "./services/reporte.service.js";

const env = loadEnv();
const prisma = createPrismaClient(env.databaseUrl);
const planRepository = createPlanRepository(prisma);
const clienteRepository = createClienteRepository(prisma);
const { issuer, jwksUrl } = supabaseAuthUrls(env.supabaseUrl);

const app = createApp({
  healthService: createHealthService(createHealthRepository(prisma)),
  authService: createAuthService({
    verifyToken: createTokenVerifier({ keys: remoteKeys(jwksUrl), issuer }),
    perfilRepository: createPerfilStaffRepository(prisma),
  }),
  planService: createPlanService(planRepository),
  clienteService: createClienteService(clienteRepository),
  membresiaService: createMembresiaService({
    membresias: createMembresiaRepository(prisma),
    planes: planRepository,
    clientes: clienteRepository,
  }),
  reporteService: createReporteService(createReporteRepository(prisma)),
  personalService: createPersonalService({
    repo: createPersonalRepository(prisma),
    authAdmin: createSupabaseAuthAdmin({
      supabaseUrl: env.supabaseUrl,
      secretKey: env.supabaseSecretKey,
      // El enlace del correo lleva a la pantalla donde la persona elige su contraseña.
      redirigirA: `${env.webOrigin}/definir-contrasena`,
    }),
  }),
  asistenciaService: createAsistenciaService(createAsistenciaRepository(prisma)),
  webOrigin: env.webOrigin,
  proxies: env.proxies,
});

const server = app.listen(env.port, () => {
  console.log(`API escuchando en http://localhost:${env.port}`);
});

// Apagado ordenado: deja terminar las peticiones en curso y cierra las conexiones a la BD.
function shutdown(signal: string) {
  console.log(`${signal} recibido, cerrando...`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
