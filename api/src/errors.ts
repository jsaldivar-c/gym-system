// Errores de dominio: los servicios los lanzan y el errorHandler los traduce a HTTP.
// Así un servicio dice "no existe" sin saber que eso es un 404 (no depende de Express).

export interface DetalleValidacion {
  campo: string;
  mensaje: string;
}

/** 400: los datos de entrada no cumplen el contrato. */
export class ValidationError extends Error {
  constructor(readonly detalles: DetalleValidacion[]) {
    super("Datos inválidos");
    this.name = "ValidationError";
  }
}

/** 404: no existe, o es de otro gimnasio (para el usuario es lo mismo). */
export class NotFoundError extends Error {
  constructor(recurso: string) {
    super(`${recurso} no encontrado`);
    this.name = "NotFoundError";
  }
}

/** 502: un servicio del que dependemos (Supabase Auth) falló. El detalle va al log, no a la respuesta. */
export class ServicioExternoError extends Error {
  constructor(readonly detalle: string) {
    super("Falló un servicio externo");
    this.name = "ServicioExternoError";
  }
}

/** 403 desde un servicio: la regla de negocio no lo permite a este rol (p. ej. un DUENO tocando a un ADMIN). */
export class ForbiddenError extends Error {
  constructor(motivo: string) {
    super(motivo);
    this.name = "ForbiddenError";
  }
}

/**
 * 409: choca con algo que ya existe (p. ej. un nombre único). El mensaje se muestra al usuario.
 * `extra` agrega campos a la respuesta, como el id del registro con el que choca.
 */
export class ConflictError extends Error {
  constructor(
    mensaje: string,
    readonly extra: Record<string, string> = {},
  ) {
    super(mensaje);
    this.name = "ConflictError";
  }
}
