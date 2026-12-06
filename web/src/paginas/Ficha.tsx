// /clientes/:id y /clientes/:id/cobrar: la ficha del cliente y su cobro. Spec 0011.
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useLocation, useParams } from "react-router";
import { ApiError } from "../api/api-client";
import { useApi } from "../api/api-context";
import {
  enlaceWhatsApp,
  ETIQUETA_METODO,
  formatearDinero,
  formatearFecha,
  formatearInstante,
  formatearTelefono,
  mensajeWhatsApp,
  formatearNumero,
  nombreNatural,
} from "../clientes/formato";
import { consultaCliente } from "../clientes/consultas";
import type { Historial, Membresia } from "../clientes/tipos";
import { AnularPago } from "../componentes/AnularPago";
import { BadgeEstado } from "../componentes/BadgeEstado";
import { FormularioCobro } from "../componentes/FormularioCobro";
import ui from "../componentes/ui.module.css";
import { ROLES_ANULAR, useSesion } from "../sesion/sesion-context";
import css from "./Ficha.module.css";

/** Lo que el cobro deja en `location.state` al regresar a la ficha. */
export interface EstadoNavegacion {
  cobrado?: Pick<Membresia, "plan" | "fechaInicio" | "fechaFin">;
  /** El alta (spec 0012) acaba de crear al cliente y lo trae directo al cobro. */
  creado?: boolean;
  /** La edición (spec 0015) acaba de guardar los datos. */
  editado?: boolean;
}

export function Ficha({ cobrando = false }: { cobrando?: boolean }) {
  const { id = "" } = useParams();
  const api = useApi();
  const { perfil } = useSesion();
  const location = useLocation();
  // El pago con el formulario de "Anular" abierto (solo uno a la vez) y si acabamos de anular uno.
  const [anulando, setAnulando] = useState<string | null>(null);
  const [anulado, setAnulado] = useState(false);
  const puedeAnular = !!perfil && ROLES_ANULAR.includes(perfil.rol);

  // Las dos consultas arrancan a la vez (en paralelo), no una después de la otra.
  const cliente = useQuery(consultaCliente(api, id));
  const historial = useQuery({
    queryKey: ["membresias", id],
    queryFn: () => api.get<Historial>(`/clientes/${encodeURIComponent(id)}/membresias`),
  });

  if (cliente.isPending || historial.isPending) {
    return (
      <p className={css.mensaje} role="status">
        Cargando ficha…
      </p>
    );
  }

  const error = cliente.error ?? historial.error;
  if (error) {
    if (error instanceof ApiError && error.status === 404) {
      return (
        <main className={css.mensaje}>
          <h1 className={css.titulo}>Este cliente no existe</h1>
          <Link to="/clientes" className={ui.botonSecundario}>
            Ir a Clientes
          </Link>
        </main>
      );
    }
    return (
      <main className={css.mensaje}>
        <div className={ui.aviso} role="alert">
          No pudimos cargar la ficha.
        </div>
        <button
          type="button"
          className={ui.boton}
          onClick={() => {
            void cliente.refetch();
            void historial.refetch();
          }}
        >
          Reintentar
        </button>
      </main>
    );
  }

  const c = cliente.data!;
  const membresias = historial.data!.data;
  const navegacion = location.state as EstadoNavegacion | null;
  const cobrado = navegacion?.cobrado;
  const whatsapp = enlaceWhatsApp(c.telefono, mensajeWhatsApp(c.nombres, perfil?.gimnasio.nombre ?? "el gimnasio", c.estado));

  return (
    <main className={css.ficha}>
      <Link to="/clientes" className={css.volver}>
        ← Clientes
      </Link>

      <header className={css.cabecera}>
        <div className={css.identidad}>
          <h1 className={css.titulo}>
            {nombreNatural(c)} <span className={css.numero}>{formatearNumero(c.numero)}</span>
          </h1>
          <BadgeEstado estado={c.estado} />
          <p className={css.telefono}>{formatearTelefono(c.telefono)}</p>
        </div>
        {!cobrando && (
          <div className={ui.acciones}>
            <Link to={`/clientes/${c.id}/cobrar`} className={ui.boton}>
              {membresias.length === 0 ? "Cobrar" : "Renovar"}
            </Link>
            <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={ui.botonSecundario}>
              WhatsApp
            </a>
          </div>
        )}
      </header>

      {cobrado && !cobrando && (
        <p className={css.exito} role="status">
          Cobro registrado: {cobrado.plan.nombre} del {formatearFecha(cobrado.fechaInicio)} al {formatearFecha(cobrado.fechaFin)}.
        </p>
      )}

      {navegacion?.editado && !cobrando && (
        <p className={css.exito} role="status">
          Datos actualizados.
        </p>
      )}

      {navegacion?.creado && cobrando && (
        <p className={css.exito} role="status">
          Cliente registrado con el número {formatearNumero(c.numero)}. Anótalo en su tarjeta y cobra su primera membresía.
        </p>
      )}

      {cobrando && <FormularioCobro clienteId={c.id} />}

      <section className={css.seccion} aria-labelledby="titulo-historial">
        <h2 id="titulo-historial">Membresías</h2>
        {anulado && (
          <p className={css.exito} role="status">
            Pago anulado.
          </p>
        )}
        {membresias.length === 0 ? (
          <p className={css.vacio}>Todavía no tiene membresías.</p>
        ) : (
          <ol className={css.historial}>
            {membresias.map((m) => (
              <TarjetaMembresia
                key={m.id}
                membresia={m}
                anular={
                  puedeAnular
                    ? {
                        clienteId: c.id,
                        abierto: anulando,
                        abrir: (pagoId) => {
                          setAnulando(pagoId);
                          setAnulado(false);
                        },
                        cerrar: () => setAnulando(null),
                        listo: () => {
                          setAnulando(null);
                          setAnulado(true);
                        },
                      }
                    : undefined
                }
              />
            ))}
          </ol>
        )}
      </section>

      <section className={css.seccion} aria-labelledby="titulo-datos">
        <div className={css.tituloConAccion}>
          <h2 id="titulo-datos">Datos</h2>
          <Link to={`/clientes/${c.id}/editar`}>Editar datos</Link>
        </div>
        <dl className={css.datos}>
          <Dato nombre="Email" valor={c.email} />
          <Dato nombre="Fecha de nacimiento" valor={c.fechaNacimiento && formatearFecha(c.fechaNacimiento)} />
          <Dato nombre="Inscripción" valor={formatearFecha(c.fechaInscripcion)} />
          <Dato
            nombre="Contacto de emergencia"
            valor={
              c.contactoEmergencia &&
              [
                c.contactoEmergencia.nombre,
                c.contactoEmergencia.parentesco && `(${c.contactoEmergencia.parentesco})`,
                c.contactoEmergencia.telefono && formatearTelefono(c.contactoEmergencia.telefono),
              ]
                .filter(Boolean)
                .join(" ")
            }
          />
          <Dato nombre="Notas" valor={c.notas} />
        </dl>
      </section>
    </main>
  );
}

function Dato({ nombre, valor }: { nombre: string; valor: string | null }) {
  return (
    <div>
      <dt>{nombre}</dt>
      <dd className={valor ? undefined : css.sinDato}>{valor || "Sin registrar"}</dd>
    </div>
  );
}

/** Lo que la tarjeta necesita para anular. `undefined` si el rol no puede (spec 0016). */
interface OpcionesAnular {
  clienteId: string;
  /** El id del pago con el formulario abierto, o null. */
  abierto: string | null;
  abrir: (pagoId: string) => void;
  cerrar: () => void;
  listo: () => void;
}

function TarjetaMembresia({ membresia: m, anular }: { membresia: Membresia; anular?: OpcionesAnular }) {
  return (
    <li className={css.membresia} data-no-cuenta={!m.cuenta || undefined}>
      <p className={css.periodo}>
        <strong>{m.plan.nombre}</strong> · {formatearFecha(m.fechaInicio)} – {formatearFecha(m.fechaFin)}
        {!m.cuenta && <span className={css.noCuenta}>No cuenta</span>}
      </p>
      <ul className={css.pagos}>
        {m.pagos.map((p) => (
          <li key={p.id}>
            <span className={p.anulacion ? css.montoAnulado : css.monto}>{formatearDinero(p.monto)}</span>{" "}
            {ETIQUETA_METODO[p.metodo]}
            {p.folio && ` · folio ${p.folio}`} · {formatearInstante(p.fechaPago)} · cobró {p.registradoPor.nombre}
            {p.anulacion && <span className={css.anulado}>Anulado: {p.anulacion.motivo}</span>}
            {anular && !p.anulacion && anular.abierto !== p.id && (
              <button
                type="button"
                className={css.anular}
                aria-label={`Anular pago de ${formatearDinero(p.monto)}`}
                onClick={() => anular.abrir(p.id)}
              >
                Anular
              </button>
            )}
            {anular && anular.abierto === p.id && (
              <AnularPago pago={p} clienteId={anular.clienteId} onCerrar={anular.cerrar} onAnulado={anular.listo} />
            )}
          </li>
        ))}
      </ul>
    </li>
  );
}
