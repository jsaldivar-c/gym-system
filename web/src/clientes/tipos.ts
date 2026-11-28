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
