// /login: correo y contraseña contra Supabase Auth.
// Es un formulario "controlado": React guarda lo que se escribe en el estado
// (como una @state en LitElement) y el input muestra ese estado.
import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation } from "react-router";
import css from "../componentes/Acceso.module.css";
import { PantallaAcceso } from "../componentes/PantallaAcceso";
import { PantallaCargando } from "../componentes/PantallaEstado";
import ui from "../componentes/ui.module.css";
import { useSesion } from "../sesion/sesion-context";

const MENSAJES = {
  credenciales: "Correo o contraseña incorrectos.",
  red: "No pudimos conectar. Revisa tu internet e inténtalo de nuevo.",
};

export function Login() {
  const { estado, entrar } = useSesion();
  const location = useLocation();
  const [correo, setCorreo] = useState("");
  const [contrasena, setContrasena] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<keyof typeof MENSAJES | null>(null);

  if (estado === "cargando" && !enviando) return <PantallaCargando />;
  if (estado !== "sin-sesion" && estado !== "cargando") {
    // Ya hay sesión: regresamos a donde quería ir (o a Inicio).
    const destino = (location.state as { desde?: string } | null)?.desde ?? "/";
    return <Navigate to={destino} replace />;
  }

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault(); // sin esto, el navegador recargaría la página
    setEnviando(true);
    setError(null);
    const resultado = await entrar(correo.trim(), contrasena);
    if (!resultado.ok) {
      setError(resultado.motivo);
      setEnviando(false);
    }
    // Si salió bien, no hacemos nada: Supabase avisa que hay sesión y el <Navigate> de arriba nos lleva.
  }

  return (
    <PantallaAcceso>
      <form className={css.formulario} onSubmit={enviar}>
        <h1 className={css.titulo}>Iniciar sesión</h1>

        {error && (
          <div className={ui.aviso} role="alert">
            {MENSAJES[error]}
          </div>
        )}

        <label className={css.campo}>
          <span>Correo</span>
          <input
            type="email"
            name="correo"
            autoComplete="username"
            required
            value={correo}
            onChange={(e) => setCorreo(e.target.value)}
          />
        </label>

        <label className={css.campo}>
          <span>Contraseña</span>
          <input
            type="password"
            name="contrasena"
            autoComplete="current-password"
            required
            value={contrasena}
            onChange={(e) => setContrasena(e.target.value)}
          />
        </label>

        <button type="submit" className={ui.boton} disabled={enviando}>
          {enviando ? "Entrando…" : "Entrar"}
        </button>
        <Link to="/recuperar" className={css.enlace}>
          ¿Olvidaste tu contraseña?
        </Link>
      </form>
    </PantallaAcceso>
  );
}
