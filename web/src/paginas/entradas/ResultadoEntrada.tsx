// La tarjeta con el resultado del último registro (spec 0024): color + ícono + texto, nunca solo el color.
import { Link } from "react-router";
import { describirEntrada, type Tono } from "../../asistencias/entrada";
import type { ResultadoEntrada } from "../../asistencias/tipos";
import { Icono, type NombreIcono } from "../../componentes/Icono";
import ui from "../../componentes/ui.module.css";
import css from "../Entradas.module.css";

const ICONO: Record<Tono, NombreIcono> = {
  activo: "activo",
  porVencer: "porVencer",
  vencido: "vencido",
  sinMembresia: "sinMembresia",
  neutro: "porVencer", // "ya entró a las 7:15": un reloj
  error: "vencido",
};

export function ResultadoEntradaTarjeta({ resultado }: { resultado: ResultadoEntrada }) {
  const { tono, titulo, detalle, cobrarA } = describirEntrada(resultado);
  return (
    <div className={css.tarjeta} data-tono={tono}>
      <Icono nombre={ICONO[tono]} className={css.tarjetaIcono} />
      <div className={css.tarjetaTexto}>
        <p className={css.tarjetaTitulo}>{titulo}</p>
        {detalle && <p className={css.tarjetaDetalle}>{detalle}</p>}
      </div>
      {cobrarA && (
        <Link to={`/clientes/${cobrarA}/cobrar`} className={`${ui.boton} ${css.cobrar}`}>
          Cobrar ahora
        </Link>
      )}
    </div>
  );
}
