// La forma de los datos tal como los manda la API (specs 0004 y 0006).

export const ESTADOS = ["ACTIVO", "POR_VENCER", "VENCIDO", "SIN_MEMBRESIA"] as const;
export type Estado = (typeof ESTADOS)[number];

export interface EstadoCliente {
  estado: Estado;
  /** Negativo si ya venció (-5 = venció hace 5 días). null con SIN_MEMBRESIA. */
  diasRestantes: number | null;
  fechaFin: string | null;
  membresiaId: string | null;
}

export interface Cliente {
  id: string;
  /** Número corto por gimnasio (#42) para anotarlo en la tarjeta de papel (spec 0023). */
  numero: number;
  nombres: string;
  apellidos: string;
  telefono: string;
  email: string | null;
  fechaNacimiento: string | null;
  fechaInscripcion: string;
  contactoEmergencia: { nombre: string | null; telefono: string | null; parentesco: string | null } | null;
  notas: string | null;
}

export interface ClienteConEstado extends Cliente {
  estado: EstadoCliente;
}

export interface Pagina<T> {
  data: T[];
  meta: { pagina: number; porPagina: number; total: number };
}

// ─── Membresías, pagos y planes (specs 0003, 0005 y 0007) ───

export const METODOS = ["EFECTIVO", "TARJETA", "TRANSFERENCIA"] as const;
export type MetodoPago = (typeof METODOS)[number];

export interface Pago {
  id: string;
  /** Dinero como texto con 2 decimales ("500.00"), nunca float. */
  monto: string;
  metodo: MetodoPago;
  folio: string | null;
  estado: "VALIDO" | "ANULADO";
  /** Un instante en UTC: "2026-11-27T01:30:00.000Z". */
  fechaPago: string;
  registradoPor: { id: string; nombre: string };
  anulacion: { anuladoEn: string; anuladoPor: { id: string; nombre: string }; motivo: string } | null;
}

export interface Membresia {
  id: string;
  plan: { id: string; nombre: string };
  fechaInicio: string;
  fechaFin: string;
  precioAcordado: string;
  canceladaEn: string | null;
  /** Si cuenta para el estado (no cancelada y con un pago válido). */
  cuenta: boolean;
  pagos: Pago[];
}

export interface Historial {
  estado: EstadoCliente;
  data: Membresia[];
}

export interface Plan {
  id: string;
  nombre: string;
  precio: string;
  duracionMeses: number;
  activo: boolean;
}

// ─── Reporte de ingresos (spec 0008) ───

export interface ResumenIngresos {
  /** Dinero como texto con 2 decimales. */
  total: string;
  pagos: number;
}

export interface ReporteIngresos extends ResumenIngresos {
  /** El periodo que usó la API (completa los valores por defecto). */
  desde: string;
  hasta: string;
  /** Siempre los tres métodos, en orden, aunque alguno esté en "0.00". */
  porMetodo: (ResumenIngresos & { metodo: MetodoPago })[];
  /** Solo los días con pagos válidos, del más viejo al más nuevo. */
  porDia: (ResumenIngresos & { fecha: string })[];
  anulados: ResumenIngresos;
}
