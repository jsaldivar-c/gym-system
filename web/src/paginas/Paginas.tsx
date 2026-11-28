// Páginas pequeñas: marcadores de las secciones que llegan en las próximas specs y avisos.
import { Link } from "react-router";
import { PantallaEstado } from "../componentes/PantallaEstado";
import ui from "../componentes/ui.module.css";
import { useSesion } from "../sesion/sesion-context";

export function Inicio() {
  const { perfil } = useSesion();
  return (
    <PantallaEstado titulo={`Hola, ${perfil?.nombre.split(" ")[0] ?? ""}`}>
      <p>Aquí verás a los clientes activos, por vencer y vencidos. Llega en la siguiente versión.</p>
    </PantallaEstado>
  );
}

export function Proximamente({ seccion }: { seccion: string }) {
  return (
    <PantallaEstado titulo={seccion}>
      <p>Próximamente.</p>
    </PantallaEstado>
  );
}

export function SinPermiso() {
  return (
    <PantallaEstado titulo="Sin permiso">
      <p>No tienes permiso para ver esta sección.</p>
      <Link to="/" className={ui.botonSecundario}>
        Ir a Inicio
      </Link>
    </PantallaEstado>
  );
}

export function NoEncontrada() {
  return (
    <PantallaEstado titulo="Esta página no existe">
      <p>Revisa la dirección o vuelve al inicio.</p>
      <Link to="/" className={ui.botonSecundario}>
        Ir a Inicio
      </Link>
    </PantallaEstado>
  );
}

export function SinAcceso() {
  const { salir } = useSesion();
  return (
    <PantallaEstado titulo="Sin acceso">
      <p>Tu usuario no tiene acceso a este gimnasio. Pide al administrador que revise tu cuenta.</p>
      <button type="button" className={ui.boton} onClick={() => void salir()}>
        Cerrar sesión
      </button>
    </PantallaEstado>
  );
}

export function ErrorDeConexion() {
  const { reintentar, salir } = useSesion();
  return (
    <PantallaEstado titulo="Sin conexión">
      <p>No pudimos conectar con el servidor. Revisa tu internet e inténtalo de nuevo.</p>
      <div className={ui.acciones}>
        <button type="button" className={ui.boton} onClick={reintentar}>
          Reintentar
        </button>
        <button type="button" className={ui.botonSecundario} onClick={() => void salir()}>
          Cerrar sesión
        </button>
      </div>
    </PantallaEstado>
  );
}

export function ErrorDeConfig({ mensaje }: { mensaje: string }) {
  return (
    <PantallaEstado titulo="Falta configuración">
      <p>{mensaje}</p>
    </PantallaEstado>
  );
}
