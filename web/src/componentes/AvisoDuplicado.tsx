// El aviso del 409 de clientes (spec 0004): el teléfono ya es de otro cliente.
// Lo usan el alta (spec 0012) y la edición (spec 0015). Si el error no es un 409, no muestra nada.
import { Link } from "react-router";
import { ApiError } from "../api/api-client";
import css from "./FormularioCliente.module.css";
import ui from "./ui.module.css";

export function AvisoDuplicado({ error, texto }: { error: unknown; texto: string }) {
  if (!(error instanceof ApiError && error.status === 409)) return null;
  // La API manda el id del cliente que ya tiene ese teléfono: así se abre su ficha en vez de duplicarlo.
  const id = (error.cuerpo as { clienteId?: unknown } | null)?.clienteId;

  return (
    <div className={ui.aviso} role="alert">
      <span>
        {texto}{" "}
        {typeof id === "string" && (
          <Link to={`/clientes/${id}`} className={css.enlaceAviso}>
            Ver su ficha
          </Link>
        )}
      </span>
    </div>
  );
}
