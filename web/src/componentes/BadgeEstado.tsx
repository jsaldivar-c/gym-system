// El semáforo: color + palabra + detalle. El color NUNCA va solo (daltonismo, reflejos en la pantalla).
import { detalleEstado, ETIQUETA_ESTADO } from "../clientes/formato";
import type { EstadoCliente } from "../clientes/tipos";
import css from "./BadgeEstado.module.css";

const CLASE = {
  ACTIVO: css.activo,
  POR_VENCER: css.porVencer,
  VENCIDO: css.vencido,
  SIN_MEMBRESIA: css.sinMembresia,
};

export function BadgeEstado({ estado }: { estado: EstadoCliente }) {
  return (
    <span className={css.estado}>
      <span className={`${css.badge} ${CLASE[estado.estado]}`}>{ETIQUETA_ESTADO[estado.estado]}</span>
      <span className={css.detalle}>{detalleEstado(estado)}</span>
    </span>
  );
}
