// El periodo del reporte de ingresos (spec 0013). Vive en la URL: ?desde=AAAA-MM-DD&hasta=AAAA-MM-DD.
// Funciones puras: "hoy" se recibe como parámetro para que los tests no dependan del reloj.

export interface Periodo {
  /** null = que la API use su valor por defecto. */
  desde: string | null;
  hasta: string | null;
}

export const ESTE_MES: Periodo = { desde: null, hasta: null };

const FORMATO = /^(\d{4})-(\d{2})-(\d{2})$/;

/** ¿Es una fecha real "AAAA-MM-DD"? ("2026-02-30" no lo es). */
export function esFecha(texto: string): boolean {
  const m = FORMATO.exec(texto);
  if (!m) return false;
  const [a, mes, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const fecha = new Date(Date.UTC(a, mes - 1, d));
  return fecha.getUTCFullYear() === a && fecha.getUTCMonth() === mes - 1 && fecha.getUTCDate() === d;
}

/** Lee la URL tolerando basura: una fecha inválida se ignora (mejor "Este mes" que un error). */
export function leerPeriodo(params: URLSearchParams): Periodo {
  const leer = (clave: string) => {
    const valor = params.get(clave);
    return valor && esFecha(valor) ? valor : null;
  };
  return { desde: leer("desde"), hasta: leer("hasta") };
}

/** La URL (y la query de la API): solo lo que no es null. */
export function aParams({ desde, hasta }: Periodo): URLSearchParams {
  const params = new URLSearchParams();
  if (desde) params.set("desde", desde);
  if (hasta) params.set("hasta", hasta);
  return params;
}

const dosDigitos = (n: number) => String(n).padStart(2, "0");

/**
 * La fecha de HOY en el dispositivo, como "AAAA-MM-DD".
 * Ojo: `new Date().toISOString()` da la fecha en UTC; a las 7 p. m. en Ciudad de México ya sería mañana.
 */
export function hoyLocal(ahora = new Date()): string {
  return `${ahora.getFullYear()}-${dosDigitos(ahora.getMonth() + 1)}-${dosDigitos(ahora.getDate())}`;
}

/** Suma (o resta) días a "AAAA-MM-DD" con aritmética UTC: sin horarios de verano ni zonas de por medio. */
export function sumarDias(fecha: string, dias: number): string {
  const [a, m, d] = fecha.split("-").map(Number);
  const resultado = new Date(Date.UTC(a!, m! - 1, d! + dias));
  return resultado.toISOString().slice(0, 10); // aquí sí: la fecha ya está en UTC a propósito
}

export type Atajo = "ESTE_MES" | "HOY" | "SIETE_DIAS" | "MES_PASADO";

export const ETIQUETA_ATAJO: Record<Atajo, string> = {
  ESTE_MES: "Este mes",
  HOY: "Hoy",
  SIETE_DIAS: "Últimos 7 días",
  MES_PASADO: "Mes pasado",
};

export const ATAJOS = Object.keys(ETIQUETA_ATAJO) as Atajo[];

/** El periodo de cada atajo, a partir de "hoy". */
export function periodoDe(atajo: Atajo, hoy: string): Periodo {
  switch (atajo) {
    case "ESTE_MES":
      return ESTE_MES;
    case "HOY":
      return { desde: hoy, hasta: hoy };
    case "SIETE_DIAS":
      return { desde: sumarDias(hoy, -6), hasta: hoy }; // hoy cuenta: 7 días en total
    case "MES_PASADO": {
      const primeroDeEsteMes = `${hoy.slice(0, 8)}01`;
      const ultimoDelPasado = sumarDias(primeroDeEsteMes, -1); // el día anterior al 1: 31 dic, 28 feb…
      return { desde: `${ultimoDelPasado.slice(0, 8)}01`, hasta: ultimoDelPasado };
    }
  }
}

/** ¿Qué atajo corresponde a este periodo? null si es uno a la medida. */
export function atajoDe(periodo: Periodo, hoy: string): Atajo | null {
  return ATAJOS.find((a) => {
    const p = periodoDe(a, hoy);
    return p.desde === periodo.desde && p.hasta === periodo.hasta;
  }) ?? null;
}

/** Qué porcentaje del total es `parte`, redondeado. Con centavos enteros para no arrastrar errores de float. */
export function porcentaje(parte: string, total: string): number | null {
  const centavos = (x: string) => Math.round(Number(x) * 100);
  const t = centavos(total);
  return t === 0 ? null : Math.round((centavos(parte) * 100) / t);
}
