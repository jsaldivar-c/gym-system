// Tests de la spec 0020 (docs/specs/0020-web-contrasena.md): recuperar y definir contraseña.
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { revisarContrasena } from "../src/auth/contrasena";
import { crearAuthFalso, montar } from "./helpers";

const u = () => userEvent.setup();
const ruta = () => screen.getByTestId("ruta").textContent;

describe("/recuperar", () => {
  it("1. el login tiene «¿Olvidaste tu contraseña?» y lleva a /recuperar", async () => {
    montar();
    await u().click(await screen.findByRole("link", { name: "¿Olvidaste tu contraseña?" }));
    expect(ruta()).toBe("/recuperar");
    expect(screen.getByRole("heading", { name: "Recuperar contraseña" })).toBeInTheDocument();
  });

  it("2. pide el enlace con el correo limpio y muestra SIEMPRE el mensaje genérico", async () => {
    const { auth } = montar({ ruta: "/recuperar" });
    const usuario = u();
    await usuario.type(await screen.findByRole("textbox", { name: "Correo" }), "  ana@gym.test ");
    await usuario.click(screen.getByRole("button", { name: "Enviar enlace" }));

    expect(await screen.findByRole("status")).toHaveTextContent("Si el correo está registrado, te llegará un enlace");
    expect(auth.pedirRecuperacion).toHaveBeenCalledWith("ana@gym.test");
  });

  it("3. correo vacío → «Escribe tu correo» y no pide nada", async () => {
    const { auth } = montar({ ruta: "/recuperar" });
    await u().click(await screen.findByRole("button", { name: "Enviar enlace" }));
    expect(screen.getByText("Escribe tu correo")).toBeInTheDocument();
    expect(auth.pedirRecuperacion).not.toHaveBeenCalled();
  });

  it.each([
    ["limite", "Ya pediste varios enlaces."],
    ["red", "No pudimos conectar."],
  ] as const)("4. %s → su mensaje", async (motivo, mensaje) => {
    montar({ ruta: "/recuperar", auth: crearAuthFalso({ alRecuperar: { ok: false, motivo } }) });
    const usuario = u();
    await usuario.type(await screen.findByRole("textbox", { name: "Correo" }), "ana@gym.test");
    await usuario.click(screen.getByRole("button", { name: "Enviar enlace" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(mensaje);
  });
});

describe("/definir-contrasena", () => {
  const llenar = async (nueva: string, repetida = nueva) => {
    const usuario = u();
    await usuario.type(await screen.findByLabelText(/^Contraseña nueva/), nueva);
    await usuario.type(screen.getByLabelText(/^Repite la contraseña/), repetida);
    await usuario.click(screen.getByRole("button", { name: "Guardar contraseña" }));
  };

  it("5. sin sesión → el enlace ya no sirve, con enlace a /recuperar", async () => {
    montar({ ruta: "/definir-contrasena" });
    expect(await screen.findByRole("alert")).toHaveTextContent("Este enlace ya no sirve");
    expect(screen.getByRole("link", { name: "Pedir un enlace nuevo" })).toHaveAttribute("href", "/recuperar");
  });

  it("5b. el enlace llegó con error (caducado) → mismo aviso, aunque haya sesión", async () => {
    montar({ ruta: "/definir-contrasena", auth: crearAuthFalso({ sesion: true, enlaceFallido: true }) });
    expect(await screen.findByRole("alert")).toHaveTextContent("Este enlace ya no sirve");
  });

  it("6. corta o que no coincide → su mensaje y no llama", async () => {
    const { auth } = montar({ ruta: "/definir-contrasena", auth: crearAuthFalso({ sesion: true }) });
    await llenar("corta");
    expect(screen.getByText("Debe tener al menos 8 caracteres")).toBeInTheDocument();

    await u().clear(screen.getByLabelText(/^Contraseña nueva/));
    await u().clear(screen.getByLabelText(/^Repite la contraseña/));
    await llenar("una frase larga", "una frase larguísima");
    expect(screen.getByText("Las contraseñas no coinciden")).toBeInTheDocument();
    expect(auth.definirContrasena).not.toHaveBeenCalled();
  });

  it("7 y 9. con sesión muestra el formulario (no redirige) y guarda", async () => {
    const { auth } = montar({ ruta: "/definir-contrasena", auth: crearAuthFalso({ sesion: true }) });
    await llenar("una frase larga");

    expect(await screen.findByRole("status")).toHaveTextContent("Listo, tu contraseña quedó guardada.");
    expect(auth.definirContrasena).toHaveBeenCalledWith("una frase larga");
    expect(ruta()).toBe("/definir-contrasena");
    expect(screen.getByRole("link", { name: "Entrar al sistema" })).toHaveAttribute("href", "/");
  });

  it.each([
    ["debil", "Esa contraseña es muy fácil de adivinar."],
    ["repetida", "Debe ser distinta de tu contraseña anterior."],
  ] as const)("8. %s → su mensaje", async (motivo, mensaje) => {
    montar({ ruta: "/definir-contrasena", auth: crearAuthFalso({ sesion: true, alDefinir: { ok: false, motivo } }) });
    await llenar("una frase larga");
    expect(await screen.findByRole("alert")).toHaveTextContent(mensaje);
  });

  it("revisarContrasena", () => {
    expect(revisarContrasena("1234567", "1234567")).toEqual({ nueva: "Debe tener al menos 8 caracteres" });
    expect(revisarContrasena("12345678", "12345679")).toEqual({ repetida: "Las contraseñas no coinciden" });
    expect(revisarContrasena("12345678", "12345678")).toEqual({});
  });
});
